import base64
import json
import math
import os
import re
import traceback
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import HTTPException
from supabase import Client, create_client

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

SUPABASE_BUCKET = "sheetmind-files"

_client: Client | None = None
_client_info: dict[str, str] = {"url": "", "key_source": "none", "key_role": "unknown"}


def _extract_jwt_role(token: str) -> str:
    """Decode JWT payload role claim without verification for diagnostic logging."""
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return "non-jwt"
        padded = parts[1] + "=" * (-len(parts[1]) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded))
        return str(payload.get("role") or "unknown")
    except Exception:
        return "unknown"


def get_supabase_debug_info() -> dict[str, str]:
    """Return non-secret Supabase connection metadata (URL, key var name, JWT role)."""
    get_supabase_client()
    return dict(_client_info)


def get_supabase_client() -> Client | None:
    """Return a cached Supabase client if SUPABASE_URL and SUPABASE_KEY are configured."""
    global _client, _client_info
    if _client is not None:
        return _client

    url = os.getenv("SUPABASE_URL", "").strip()
    service_key = os.getenv("SUPABASE_SERVICE_KEY", "").strip()
    fallback_key = os.getenv("SUPABASE_KEY", "").strip()
    anon_key = os.getenv("SUPABASE_ANON_KEY", "").strip()

    if service_key:
        key = service_key
        key_source = "SUPABASE_SERVICE_KEY"
    elif fallback_key:
        key = fallback_key
        key_source = "SUPABASE_KEY"
    elif anon_key:
        key = anon_key
        key_source = "SUPABASE_ANON_KEY"
    else:
        key = ""
        key_source = "none"

    if (
        not url
        or not key
        or "your-project-id" in url
        or "your_supabase" in key
    ):
        _client_info = {"url": url, "key_source": key_source, "key_role": "missing"}
        return None

    key_role = _extract_jwt_role(key)
    _client_info = {"url": url, "key_source": key_source, "key_role": key_role}
    _client = create_client(url, key)
    print(f"Supabase connected | URL: {url} | KeySource: {key_source} | Role: {key_role}")
    if key_role == "anon":
        print("WARNING: Backend is using ANON key! RLS will block inserts without user session. Use SUPABASE_SERVICE_KEY (service_role).")
    return _client


def upload_file_to_storage(
    filename: str,
    contents: bytes,
    content_type: str = "application/octet-stream",
    user_id: str | None = None,
) -> str | None:
    """Upload file bytes to the Supabase Storage bucket and return its public URL."""
    client = get_supabase_client()
    if client is None:
        return None

    storage_path = f"uploads/{user_id}/{filename}" if user_id else f"uploads/{filename}"
    try:
        client.storage.from_(SUPABASE_BUCKET).upload(
            path=storage_path,
            file=contents,
            file_options={"content-type": content_type, "upsert": "true"},
        )
        try:
            signed = client.storage.from_(SUPABASE_BUCKET).create_signed_url(
                storage_path, 60 * 60 * 24 * 7
            )
            signed_url = (
                signed.get("signedURL")
                or signed.get("signedUrl")
                or signed.get("signed_url")
                if isinstance(signed, dict)
                else None
            )
            if signed_url:
                print(f"Uploaded to Supabase Storage (signed URL): {storage_path}")
                return signed_url
        except Exception as sign_exc:
            print(f"[Supabase Signed URL Fallback] {sign_exc}")

        public_url = client.storage.from_(SUPABASE_BUCKET).get_public_url(storage_path)
        print(f"Uploaded to Supabase Storage: {public_url}")
        return public_url
    except Exception as exc:
        print(f"[Supabase Storage Error] {repr(exc)}\n{traceback.format_exc()}")
        return None


def _sanitize_json_value(val: Any) -> Any:
    """Ensure nested structures are strictly JSON-safe (no NaN/Inf or non-primitives)."""
    if isinstance(val, dict):
        return {str(k): _sanitize_json_value(v) for k, v in val.items()}
    if isinstance(val, (list, tuple)):
        return [_sanitize_json_value(v) for v in val]
    if isinstance(val, float) and (math.isnan(val) or math.isinf(val)):
        return None
    if isinstance(val, (str, int, float, bool)) or val is None:
        return val
    return str(val)


def _insert_adaptive(client: Client, table_name: str, record: dict[str, Any]) -> dict[str, Any]:
    """Insert record into Supabase table, dropping unknown columns on PGRST204, or raising HTTP 500 with real error."""
    payload = dict(record)
    print(f"[{table_name}] Attempting insert with payload:", json.dumps(payload, default=str, ensure_ascii=False))
    while payload:
        try:
            res = client.table(table_name).insert(payload).execute()
            print("INSERT SUCCESS:", res.data)
            row = res.data[0] if (res.data and len(res.data) > 0) else payload
            row_id = row.get("id", "unknown")
            print(f"Saved to Supabase ({table_name}): {row_id}")
            return row
        except Exception as exc:
            msg = str(exc)
            match = re.search(r"Could not find the '([^']+)' column", msg)
            if match and match.group(1) in payload:
                missing_col = match.group(1)
                print(f"[{table_name}] Dropping missing column '{missing_col}' and retrying...")
                payload.pop(missing_col, None)
                continue
            print("INSERT FAILED - PAYLOAD:", payload)
            print("INSERT FAILED - ERROR:", msg)
            print(traceback.format_exc())
            raise HTTPException(
                status_code=500,
                detail=f"DB Insert Failed ({table_name}): {msg} | Payload: {json.dumps(payload, default=str)}",
            ) from exc

    raise HTTPException(
        status_code=500,
        detail=f"DB Insert Failed ({table_name}): All columns were rejected by schema.",
    )


def save_upload_metadata(
    filename: str,
    file_url: str | None,
    columns: list[str],
    row_count: int,
    col_count: int,
    summary_json: dict[str, Any] | None = None,
    user_id: str | None = None,
) -> dict[str, Any]:
    """Insert upload metadata into the Supabase 'uploads' table."""
    client = get_supabase_client()
    if client is None:
        raise HTTPException(
            status_code=500,
            detail="DB Insert Failed: Supabase client is not configured (check SUPABASE_URL and SUPABASE_SERVICE_KEY).",
        )

    merged_summary = dict(summary_json or {})
    merged_summary["columns"] = [str(c) for c in columns]
    safe_summary = _sanitize_json_value(merged_summary)

    record: dict[str, Any] = {
        "filename": filename,
        "file_url": file_url,
        "rows_count": int(row_count),
        "cols_count": int(col_count),
        "summary_json": safe_summary,
    }
    if user_id:
        record["user_id"] = str(user_id)
    return _insert_adaptive(client, "uploads", record)


def update_upload_metadata(
    file_id: str,
    file_url: str | None,
    columns: list[str],
    row_count: int,
    col_count: int,
    summary_json: dict[str, Any] | None = None,
    user_id: str | None = None,
) -> dict[str, Any]:
    """Update an existing upload row after appending rows to its sheet."""
    client = get_supabase_client()
    if client is None:
        raise HTTPException(
            status_code=500,
            detail="DB Update Failed: Supabase client is not configured.",
        )

    merged_summary = dict(summary_json or {})
    merged_summary["columns"] = [str(c) for c in columns]
    safe_summary = _sanitize_json_value(merged_summary)

    payload: dict[str, Any] = {
        "file_url": file_url,
        "rows_count": int(row_count),
        "cols_count": int(col_count),
        "summary_json": safe_summary,
    }
    try:
        q = client.table("uploads").update(payload).eq("id", file_id)
        if user_id:
            q = q.eq("user_id", str(user_id))
        res = q.execute()
        row = res.data[0] if (res.data and len(res.data) > 0) else {"id": file_id, **payload}
        print(f"Updated Supabase upload ({file_id}): rows={row_count}")
        return row
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"DB Update Failed (uploads): {exc}",
        ) from exc


def save_chat_history(
    filename: str,
    question: str,
    answer: str,
    chart_type: str = "none",
    language: str = "en",
    user_id: str | None = None,
) -> dict[str, Any]:
    """Insert Q&A record into the Supabase 'chat_history' table."""
    client = get_supabase_client()
    if client is None:
        raise HTTPException(
            status_code=500,
            detail="DB Insert Failed: Supabase client is not configured (check SUPABASE_URL and SUPABASE_SERVICE_KEY).",
        )

    record: dict[str, Any] = {
        "filename": filename,
        "question": question,
        "answer": answer,
        "chart_type": chart_type,
        "language": language,
    }
    if user_id:
        record["user_id"] = str(user_id)
    return _insert_adaptive(client, "chat_history", record)


def fetch_history(limit: int = 50, user_id: str | None = None) -> dict[str, Any]:
    """Fetch past uploads and chat history from Supabase scoped to user_id (+ legacy NULL rows)."""
    client = get_supabase_client()
    if client is None:
        return {
            "connected": False,
            "uploads": [],
            "chats": [],
            "message": "Supabase is not configured. Add SUPABASE_URL and SUPABASE_KEY to backend/.env.",
        }

    uploads: list[dict[str, Any]] = []
    chats: list[dict[str, Any]] = []
    owner_filter = f"user_id.eq.{user_id},user_id.is.null" if user_id else "user_id.is.null"

    try:
        try:
            u_res = (
                client.table("uploads")
                .select("*")
                .or_(owner_filter)
                .order("created_at", desc=True)
                .limit(limit)
                .execute()
            )
        except Exception:
            u_res = client.table("uploads").select("*").or_(owner_filter).limit(limit).execute()
        uploads = u_res.data or []
    except Exception as exc:
        print(f"[Supabase uploads Select Error] {exc}")

    try:
        try:
            c_res = (
                client.table("chat_history")
                .select("*")
                .or_(owner_filter)
                .order("created_at", desc=True)
                .limit(limit)
                .execute()
            )
        except Exception:
            c_res = client.table("chat_history").select("*").or_(owner_filter).limit(limit).execute()
        chats = c_res.data or []
    except Exception as exc:
        print(f"[Supabase chat_history Select Error] {exc}")

    return {
        "connected": True,
        "uploads": uploads,
        "chats": chats,
    }


def delete_file_record(file_id: str, user_id: str | None = None) -> dict[str, Any]:
    """Delete an upload row, its Supabase Storage object, and related chat_history if user_id matches."""
    client = get_supabase_client()
    if client is None:
        return {"deleted": False, "error": "Supabase is not configured."}

    try:
        res = client.table("uploads").select("*").eq("id", file_id).limit(1).execute()
        rows = res.data or []
        if not rows:
            return {"deleted": False, "error": "File not found."}

        record = rows[0]
        row_user_id = record.get("user_id")
        if user_id and row_user_id != user_id:
            return {"deleted": False, "error": "Not authorized to delete this file.", "status": 403}

        filename = record.get("filename", "")

        if filename:
            storage_path = f"uploads/{row_user_id}/{filename}" if row_user_id else f"uploads/{filename}"
            try:
                client.storage.from_(SUPABASE_BUCKET).remove([storage_path])
            except Exception as exc:
                print(f"[Supabase Storage Delete Warning] {exc}")

            try:
                q = client.table("chat_history").delete().eq("filename", filename)
                if user_id:
                    q = q.eq("user_id", user_id)
                q.execute()
            except Exception as exc:
                print(f"[Supabase chat_history Delete Warning] {exc}")

        del_q = client.table("uploads").delete().eq("id", file_id)
        if user_id:
            del_q = del_q.eq("user_id", user_id)
        del_q.execute()
        print(f"Deleted from Supabase: {file_id} ({filename})")
        return {"deleted": True, "id": file_id, "filename": filename}
    except Exception as exc:
        print(f"[Supabase Delete Error] {exc}")
        return {"deleted": False, "error": str(exc)}


def fetch_file_record(file_id: str, user_id: str | None = None) -> dict[str, Any] | None:
    """Fetch a single upload metadata row by id or filename, verifying user ownership (or legacy NULL)."""
    client = get_supabase_client()
    if client is None:
        return None

    rows: list[dict[str, Any]] = []
    try:
        res = client.table("uploads").select("*").eq("id", file_id).limit(1).execute()
        rows = res.data or []
    except Exception:
        rows = []

    if not rows:
        try:
            owner_filter = f"user_id.eq.{user_id},user_id.is.null" if user_id else "user_id.is.null"
            res = client.table("uploads").select("*").eq("filename", file_id).or_(owner_filter).limit(1).execute()
            rows = res.data or []
        except Exception:
            rows = []

    if not rows:
        return None

    record = rows[0]
    row_uid = record.get("user_id")
    if user_id and row_uid is not None and str(row_uid) != str(user_id):
        raise HTTPException(status_code=403, detail="Not authorized to access this file.")
    return record


def download_file_from_storage(filename: str, row_user_id: str | None = None) -> bytes | None:
    """Download file bytes from Supabase Storage bucket if not present on local disk."""
    client = get_supabase_client()
    if client is None:
        return None

    candidates = []
    if row_user_id:
        candidates.append(f"uploads/{row_user_id}/{filename}")
    candidates.append(f"uploads/{filename}")

    for path in candidates:
        try:
            data = client.storage.from_(SUPABASE_BUCKET).download(path)
            if data:
                return data
        except Exception:
            continue
    return None


