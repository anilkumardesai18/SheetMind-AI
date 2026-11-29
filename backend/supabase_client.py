import os
import re
import traceback
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from supabase import Client, create_client

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

SUPABASE_BUCKET = "sheetmind-files"

_client: Client | None = None


def get_supabase_client() -> Client | None:
    """Return a cached Supabase client if SUPABASE_URL and SUPABASE_KEY are configured."""
    global _client
    if _client is not None:
        return _client

    url = os.getenv("SUPABASE_URL", "").strip()
    key = (os.getenv("SUPABASE_SERVICE_KEY", "") or os.getenv("SUPABASE_KEY", "")).strip()

    if (
        not url
        or not key
        or "your-project-id" in url
        or "your_supabase" in key
    ):
        return None

    _client = create_client(url, key)
    print("Supabase connected")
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
        public_url = client.storage.from_(SUPABASE_BUCKET).get_public_url(storage_path)
        print(f"Uploaded to Supabase Storage: {public_url}")
        return public_url
    except Exception as exc:
        print(f"[Supabase Storage Error] {repr(exc)}\n{traceback.format_exc()}")
        return None


def _insert_adaptive(client: Client, table_name: str, record: dict[str, Any]) -> dict[str, Any] | None:
    """Insert record into Supabase table, dropping unknown columns if PGRST204 occurs."""
    payload = dict(record)
    while payload:
        try:
            res = client.table(table_name).insert(payload).execute()
            row = res.data[0] if (res.data and len(res.data) > 0) else payload
            row_id = row.get("id", "unknown")
            print(f"Saved to Supabase ({table_name}): {row_id}")
            return row
        except Exception as exc:
            msg = str(exc)
            match = re.search(r"Could not find the '([^']+)' column", msg)
            if match and match.group(1) in payload:
                missing_col = match.group(1)
                payload.pop(missing_col, None)
                continue
            print(f"[Supabase {table_name} Insert Error] {repr(exc)}\n{traceback.format_exc()}")
            return None
    return None


def save_upload_metadata(
    filename: str,
    file_url: str | None,
    columns: list[str],
    row_count: int,
    col_count: int,
    summary_json: dict[str, Any] | None = None,
    user_id: str | None = None,
) -> dict[str, Any] | None:
    """Insert upload metadata into the Supabase 'uploads' table."""
    client = get_supabase_client()
    if client is None:
        return None

    merged_summary = dict(summary_json or {})
    merged_summary["columns"] = columns

    record: dict[str, Any] = {
        "filename": filename,
        "file_url": file_url,
        "rows_count": row_count,
        "cols_count": col_count,
        "summary_json": merged_summary,
    }
    if user_id:
        record["user_id"] = user_id
    return _insert_adaptive(client, "uploads", record)


def save_chat_history(
    filename: str,
    question: str,
    answer: str,
    chart_type: str = "none",
    language: str = "en",
    user_id: str | None = None,
) -> dict[str, Any] | None:
    """Insert Q&A record into the Supabase 'chat_history' table."""
    client = get_supabase_client()
    if client is None:
        return None

    record: dict[str, Any] = {
        "filename": filename,
        "question": question,
        "answer": answer,
        "chart_type": chart_type,
        "language": language,
    }
    if user_id:
        record["user_id"] = user_id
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

