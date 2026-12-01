import ast
import base64
import json
import os
import re
import struct
import time
import urllib.request
from pathlib import Path
from typing import Any, Literal

import google.generativeai as genai
import pandas as pd
import plotly.graph_objects as go
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

from pdf_report import generate_pdf_report
from sheet_parser import parse_workbook_sheets, pick_default_sheet

from supabase_client import (
    delete_file_record,
    download_file_from_storage,
    fetch_file_record,
    fetch_history,
    get_supabase_client,
    save_chat_history,
    save_upload_metadata,
    update_upload_metadata,
    upload_file_to_storage,
)

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

load_dotenv(BASE_DIR / ".env")

ALLOWED_EXTENSIONS = {".csv", ".xlsx", ".xls"}
ALLOWED_IMAGE_EXTENSIONS = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".heic": "image/heic",
}
MAX_PROMPT_CHARS = 3000
GEMINI_TIMEOUT_SECONDS = 30

# In-memory cache of uploaded DataFrames and precomputed summaries keyed by filename
DATAFRAME_CACHE: dict[str, pd.DataFrame] = {}
SUMMARY_CACHE: dict[str, dict[str, Any]] = {}
SHEETS_CACHE: dict[str, dict[str, pd.DataFrame]] = {}

SAFE_BUILTINS = {
    "abs": abs,
    "all": all,
    "any": any,
    "bool": bool,
    "dict": dict,
    "enumerate": enumerate,
    "float": float,
    "int": int,
    "len": len,
    "list": list,
    "max": max,
    "min": min,
    "range": range,
    "round": round,
    "set": set,
    "sorted": sorted,
    "str": str,
    "sum": sum,
    "tuple": tuple,
    "zip": zip,
    "True": True,
    "False": False,
    "None": None,
}

BLOCKED_NAMES = {
    "__import__",
    "breakpoint",
    "compile",
    "delattr",
    "dir",
    "eval",
    "exec",
    "getattr",
    "globals",
    "input",
    "locals",
    "open",
    "os",
    "pathlib",
    "setattr",
    "shutil",
    "subprocess",
    "sys",
    "vars",
}

app = FastAPI(title="SheetMind-AI API", version="0.1.0")


@app.on_event("startup")
def on_startup() -> None:
    get_supabase_client()

raw_origins = os.getenv("CORS_ORIGINS", "*").strip()
cors_origins = [o.strip() for o in raw_origins.split(",") if o.strip()] if raw_origins != "*" else ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.api_route("/", methods=["GET", "HEAD"])
def root() -> dict[str, str]:
    return {"status": "ok", "service": "SheetMind-AI"}


@app.api_route("/health", methods=["GET", "HEAD"])
def health() -> dict[str, str]:
    return {"status": "ok"}


def get_current_user(authorization: str | None = Header(default=None)) -> str:
    """Verify Supabase Bearer JWT token and return authenticated user_id."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication required.")

    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Invalid authorization token.")

    client = get_supabase_client()
    if client is None:
        raise HTTPException(status_code=500, detail="Supabase is not configured.")

    try:
        user_res = client.auth.get_user(token)
        user = getattr(user_res, "user", None)
        if not user or not getattr(user, "id", None):
            raise HTTPException(status_code=401, detail="Invalid or expired session.")
        print(f"Token user_id: {user.id}")
        return str(user.id)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired session.") from exc


def get_user_upload_dir(user_id: str) -> Path:
    """Return per-user upload directory inside UPLOAD_DIR."""
    safe_uid = re.sub(r"[^a-zA-Z0-9_-]", "", user_id)
    user_dir = (UPLOAD_DIR / safe_uid).resolve()
    if user_dir.parent != UPLOAD_DIR.resolve():
        raise HTTPException(status_code=400, detail="Invalid user id.")
    user_dir.mkdir(parents=True, exist_ok=True)
    return user_dir


def resolve_user_file_path(safe_name: str, user_id: str) -> tuple[Path, str]:
    """Locate a user's file on local disk or restore it from Supabase Storage if wiped by redeploy."""
    user_dir = get_user_upload_dir(user_id)
    user_path = (user_dir / safe_name).resolve()
    legacy_path = (UPLOAD_DIR / safe_name).resolve()

    if user_path.parent == user_dir and user_path.exists():
        return user_path, f"{user_id}:{safe_name}"
    if legacy_path.parent == UPLOAD_DIR.resolve() and legacy_path.exists():
        return legacy_path, safe_name

    record = fetch_file_record(safe_name, user_id=user_id)
    row_uid = record.get("user_id") if record else user_id
    file_bytes = download_file_from_storage(safe_name, row_user_id=row_uid)
    if not file_bytes and row_uid != user_id:
        file_bytes = download_file_from_storage(safe_name, row_user_id=user_id)

    if file_bytes and user_path.parent == user_dir:
        user_path.write_bytes(file_bytes)
        return user_path, f"{user_id}:{safe_name}"

    raise HTTPException(status_code=404, detail=f"File '{safe_name}' not found. Upload it first.")


class AskRequest(BaseModel):
    question: str = Field(..., min_length=1, description="Question in English or Kannada")
    filename: str = Field(..., min_length=1, description="Uploaded filename")
    language: str | None = Field(default=None, description="Optional UI language ('en' or 'kn')")
    sheet_name: str | None = Field(default=None, description="Optional sheet/page name inside multi-sheet workbooks")


def sanitize_filename(filename: str) -> str:
    """Return a safe basename and reject empty or traversal-like filenames."""
    clean_name = Path(filename).name.strip()
    if not clean_name or clean_name in {".", ".."}:
        raise HTTPException(status_code=400, detail="Invalid filename.")
    return clean_name


def read_dataframe(file_path: Path, sheet_name: str | None = None) -> pd.DataFrame:
    """Load CSV or Excel file (smart multi-sheet & header-aware) into a Pandas DataFrame."""
    ext = file_path.suffix.lower()
    if ext not in {".csv", ".xlsx", ".xls"}:
        raise HTTPException(status_code=400, detail="Unsupported file type. Upload .csv, .xlsx, or .xls.")
    sheets_map = parse_workbook_sheets(file_path)
    chosen = pick_default_sheet(sheets_map, requested=sheet_name)
    return sheets_map[chosen]


def get_cached_sheet_dataframe_and_summary(
    cache_key: str,
    file_path: Path,
    requested_sheet: str | None = None,
) -> tuple[pd.DataFrame, dict[str, Any], list[str], str]:
    """Return DataFrame, summary, all sheet names, and active sheet name for a workbook."""
    if cache_key not in SHEETS_CACHE:
        if len(SHEETS_CACHE) >= 3:
            SHEETS_CACHE.clear()
            DATAFRAME_CACHE.clear()
            SUMMARY_CACHE.clear()
        SHEETS_CACHE[cache_key] = parse_workbook_sheets(file_path)
    sheets_map = SHEETS_CACHE[cache_key]
    sheet_names = list(sheets_map.keys())
    active_sheet = pick_default_sheet(sheets_map, requested=requested_sheet)
    df = sheets_map[active_sheet]
    sheet_cache_key = f"{cache_key}::sheet::{active_sheet}"
    if sheet_cache_key not in SUMMARY_CACHE:
        SUMMARY_CACHE[sheet_cache_key] = compute_dataset_summary(df)
    return df, SUMMARY_CACHE[sheet_cache_key], sheet_names, active_sheet


def compute_dataset_summary(df: pd.DataFrame) -> dict[str, Any]:
    """Compute and return compact summary (columns, dtypes, describe, top 5 values per column)."""
    col_names = [str(c) for c in df.columns]
    dtypes = {str(col): str(dt) for col, dt in df.dtypes.items()}

    num_df = df.select_dtypes(include="number").iloc[:, :12]
    describe_dict = (
        to_json_safe(num_df.describe().loc[["count", "mean", "min", "max"]].round(2).to_dict())
        if not num_df.empty
        else {}
    )

    top_values: dict[str, dict[str, int]] = {}
    for col in df.select_dtypes(include=["object", "category", "string"]).columns[:8]:
        vc = df[col].dropna().astype(str).value_counts().head(5)
        top_values[str(col)] = {str(k): int(v) for k, v in vc.items()}

    sample_df = df.head(5).iloc[:, :15]
    sample_rows = json.loads(sample_df.to_json(orient="records", date_format="iso"))

    return {
        "row_count": int(df.shape[0]),
        "col_count": int(df.shape[1]),
        "columns": col_names,
        "dtypes": dtypes,
        "describe": describe_dict,
        "top_values": top_values,
        "sample_rows": sample_rows,
    }


def get_cached_dataframe_and_summary(filename: str, file_path: Path) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Return DataFrame and summary from in-memory cache, or compute and cache them."""
    if filename not in DATAFRAME_CACHE:
        DATAFRAME_CACHE[filename] = read_dataframe(file_path)
    df = DATAFRAME_CACHE[filename]
    if filename not in SUMMARY_CACHE:
        SUMMARY_CACHE[filename] = compute_dataset_summary(df)
    return df, SUMMARY_CACHE[filename]


def try_pandas_first(df: pd.DataFrame, question: str) -> dict[str, Any] | None:
    """Attempt to answer common shopkeeper queries directly with Pandas (max 10 rows)."""
    q = question.lower()
    keywords = (
        "total", "sum", "top", "highest", "best", "average", "mean", "count",
        "sales", "revenue", "profit", "category", "by ", "how many", "rows",
        "ಒಟ್ಟು", "ಮಾರಾಟ", "ಗರಿಷ್ಠ", "ಟಾಪ್",
    )
    if not any(kw in q for kw in keywords):
        return None

    numeric_cols = df.select_dtypes(include="number").columns.tolist()
    cat_cols = df.select_dtypes(include=["object", "category", "string"]).columns.tolist()

    # Match column names mentioned in the question if possible
    target_num = next((c for c in numeric_cols if str(c).lower() in q), None)
    if target_num is None and numeric_cols:
        target_num = next(
            (c for c in numeric_cols if any(k in str(c).lower() for k in ("sale", "amount", "total", "rev", "profit", "qty", "price"))),
            numeric_cols[0],
        )

    target_cat = next((c for c in cat_cols if str(c).lower() in q), None)
    if target_cat is None and cat_cols:
        target_cat = next(
            (c for c in cat_cols if any(k in str(c).lower() for k in ("item", "product", "name", "category", "shop"))),
            cat_cols[0],
        )

    result: dict[str, Any] = {"row_count": int(len(df))}
    chart_type = "none"
    chart_data: dict[str, Any] | None = None

    if numeric_cols:
        sums = df[numeric_cols[:10]].sum(numeric_only=True).round(2).to_dict()
        result["numeric_totals"] = to_json_safe(sums)

    wants_breakdown = any(kw in q for kw in ("top", "highest", "best", "by ", "category", "ಟಾಪ್", "ಗರಿಷ್ಠ"))
    if wants_breakdown and target_num is not None and target_cat is not None:
        n_match = re.search(r"\btop\s+(\d+)\b", q)
        top_n = min(int(n_match.group(1)) if n_match else 5, 10)
        grouped = (
            df.groupby(target_cat, dropna=True)[target_num]
            .sum()
            .sort_values(ascending=False)
            .head(top_n)
            .round(2)
        )
        rows = [{str(target_cat): str(k), str(target_num): to_json_safe(v)} for k, v in grouped.items()]
        result["rows"] = rows[:10]
        result["metric"] = str(target_num)
        result["group_by"] = str(target_cat)
        chart_type = "bar"
        chart_data = {
            "x": [str(k) for k in grouped.index.tolist()],
            "y": [to_json_safe(v) for v in grouped.values.tolist()],
        }

    return {
        "pandas_result": result,
        "chart_type": chart_type,
        "chart_data": chart_data,
        "chart_title": f"{target_num} by {target_cat}" if chart_type == "bar" else "",
        "x_label": str(target_cat) if chart_type == "bar" else "",
        "y_label": str(target_num) if chart_type == "bar" else "",
    }


def format_cached_summary_for_prompt(summary: dict[str, Any]) -> str:
    """Format cached summary into a compact <=1800 char string (never sending full DataFrame)."""
    cols = summary["columns"]
    cols_preview = cols[:35]
    cols_note = f" (first 35 of {len(cols)})" if len(cols) > 35 else ""
    dtypes_preview = {k: summary["dtypes"][k] for k in cols_preview if k in summary["dtypes"]}

    parts = [
        f"Shape: {summary['row_count']} rows x {summary['col_count']} cols{cols_note}",
        f"Columns & dtypes: {json.dumps(dtypes_preview, ensure_ascii=False)}",
        f"5 Sample Rows: {json.dumps(summary['sample_rows'], ensure_ascii=False)}",
        f"Describe (numeric): {json.dumps(summary['describe'], ensure_ascii=False)}",
        f"Top 5 Values: {json.dumps(summary['top_values'], ensure_ascii=False)}",
    ]
    text = "\n".join(parts)
    return text[:1800] + ("..." if len(text) > 1800 else "")


def to_json_safe(value: Any) -> Any:
    """Recursively convert Pandas/NumPy objects into JSON-serializable Python types."""
    if isinstance(value, dict):
        return {str(k): to_json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [to_json_safe(v) for v in value]
    if isinstance(value, pd.Series):
        return [to_json_safe(v) for v in value.tolist()]
    if hasattr(value, "item"):
        try:
            return value.item()
        except Exception:
            return str(value)
    if pd.isna(value):
        return None
    return value


def validate_ast(code: str) -> None:
    """Reject unsafe constructs in LLM-generated Pandas code."""
    try:
        tree = ast.parse(code, mode="exec")
    except SyntaxError as exc:
        raise ValueError(f"Generated code has syntax error: {exc}") from exc

    for node in ast.walk(tree):
        if isinstance(
            node,
            (
                ast.Import,
                ast.ImportFrom,
                ast.Global,
                ast.Nonlocal,
                ast.FunctionDef,
                ast.AsyncFunctionDef,
                ast.ClassDef,
            ),
        ):
            raise ValueError(f"Disallowed statement in generated code: {type(node).__name__}")
        if isinstance(node, ast.Attribute) and node.attr.startswith("_"):
            raise ValueError(f"Disallowed private attribute access: {node.attr}")
        if isinstance(node, ast.Name) and node.id in BLOCKED_NAMES:
            raise ValueError(f"Disallowed identifier: {node.id}")


def execute_pandas_code(code: str, df: pd.DataFrame) -> tuple[str, dict[str, Any] | None]:
    """Execute validated Pandas code in a restricted namespace."""
    validate_ast(code)
    restricted_globals: dict[str, Any] = {"__builtins__": SAFE_BUILTINS, "pd": pd}
    local_vars: dict[str, Any] = {"df": df.copy()}

    exec(code, restricted_globals, local_vars)

    raw_answer = local_vars.get("answer", local_vars.get("result"))
    if raw_answer is None:
        answer = "Analysis complete."
    elif isinstance(raw_answer, (pd.DataFrame, pd.Series)):
        answer = str(raw_answer.to_string())
    else:
        answer = str(raw_answer)

    chart_data = local_vars.get("chart_data")
    if chart_data is not None and isinstance(chart_data, dict):
        chart_data = to_json_safe(chart_data)
    else:
        chart_data = None

    return answer, chart_data


def shorten_category_label(label: Any, max_len: int = 24) -> str:
    """Take only the last segment after the last '|' and trim if still overly long."""
    text = str(label).strip()
    if "|" in text:
        text = text.rsplit("|", 1)[-1].strip()
    if len(text) > max_len:
        return text[: max_len - 1] + "…"
    return text


def build_plotly_payload(
    chart_type: Literal["bar", "line", "pie", "none"],
    chart_data: dict[str, Any] | None,
    title: str = "",
    x_label: str = "",
    y_label: str = "",
) -> dict[str, Any] | None:
    """Build a Plotly JSON payload with shortened labels, % labels, and full-name hover tooltips."""
    if chart_type == "none" or not chart_data:
        return None

    fig = go.Figure()

    if chart_type == "bar":
        raw_x = chart_data.get("x") or chart_data.get("labels") or []
        y = chart_data.get("y") or chart_data.get("values") or []
        if not raw_x or not y:
            return None
        full_x = [str(item) for item in raw_x]
        short_x = [shorten_category_label(item) for item in full_x]
        numeric_y = [float(v) if isinstance(v, (int, float)) else 0.0 for v in y]
        total = sum(numeric_y)
        pct_labels = [f"{(v / total * 100):.1f}%" if total > 0 else "" for v in numeric_y]
        fig.add_trace(
            go.Bar(
                x=short_x,
                y=y,
                customdata=full_x,
                text=pct_labels,
                textposition="outside",
                cliponaxis=False,
                marker_color="#0f766e",
                hovertemplate="%{customdata}<br>Value: %{y:,.2f} (%{text})<extra></extra>",
            )
        )
    elif chart_type == "line":
        raw_x = chart_data.get("x") or chart_data.get("labels") or []
        y = chart_data.get("y") or chart_data.get("values") or []
        if not raw_x or not y:
            return None
        full_x = [str(item) for item in raw_x]
        short_x = [shorten_category_label(item) for item in full_x]
        fig.add_trace(
            go.Scatter(
                x=short_x,
                y=y,
                customdata=full_x,
                mode="lines+markers",
                line={"color": "#0f766e", "width": 3},
                hovertemplate="%{customdata}<br>Value: %{y:,.2f}<extra></extra>",
            )
        )
    elif chart_type == "pie":
        raw_labels = chart_data.get("labels") or chart_data.get("x") or []
        values = chart_data.get("values") or chart_data.get("y") or []
        if not raw_labels or not values:
            return None
        full_labels = [str(item) for item in raw_labels]
        short_labels = [shorten_category_label(item) for item in full_labels]
        fig.add_trace(
            go.Pie(
                labels=short_labels,
                values=values,
                customdata=full_labels,
                hole=0.35,
                textinfo="label+percent",
                textposition="auto",
                hovertemplate="%{customdata}<br>Value: %{value:,.2f} (%{percent})<extra></extra>",
            )
        )
    else:
        return None

    fig.update_layout(
        title=title or None,
        xaxis_title=x_label or None if chart_type != "pie" else None,
        yaxis_title=y_label or None if chart_type != "pie" else None,
        xaxis={"automargin": True, "tickangle": -25} if chart_type != "pie" else None,
        yaxis={"automargin": True} if chart_type != "pie" else None,
        margin={"l": 45, "r": 25, "t": 55 if title else 30, "b": 60},
        paper_bgcolor="rgba(0,0,0,0)",
        plot_bgcolor="rgba(0,0,0,0)",
        autosize=True,
    )

    return json.loads(fig.to_json())


def parse_gemini_json(text: str) -> dict[str, Any]:
    """Extract and parse JSON from Gemini response text."""
    cleaned = text.strip()
    fence_match = re.search(r"```(?:json)?\s*(.*?)\s*```", cleaned, re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1).strip()
    return json.loads(cleaned)


def compute_ui_insights(df: pd.DataFrame) -> dict[str, Any]:
    """Compute real Sales Overview & Top Selling Items metrics for dashboard cards."""
    numeric_cols = df.select_dtypes(include="number").columns.tolist()
    cat_cols = df.select_dtypes(include=["object", "category", "string"]).columns.tolist()

    if not numeric_cols:
        return {"total_sales": None, "metric_name": "", "top_items": [], "trend": []}

    target_num = next(
        (c for c in numeric_cols if any(k in str(c).lower() for k in ("sale", "amount", "total", "rev", "price", "profit", "discounted"))),
        numeric_cols[0],
    )
    series = pd.to_numeric(df[target_num], errors="coerce").dropna()
    total_sales = round(float(series.sum()), 2) if not series.empty else 0.0

    # Mini trend points (up to 8 buckets)
    trend: list[float] = []
    if len(series) > 0:
        n_buckets = min(8, len(series))
        step = max(1, len(series) // n_buckets)
        for idx in range(0, len(series), step):
            chunk = series.iloc[idx : idx + step]
            trend.append(round(float(chunk.mean()), 2))
            if len(trend) >= 8:
                break

    top_items: list[dict[str, Any]] = []
    if cat_cols:
        target_cat = next(
            (c for c in cat_cols if any(k in str(c).lower() for k in ("item", "product", "name", "category", "shop"))),
            cat_cols[0],
        )
        grouped = (
            df.groupby(target_cat, dropna=True)[target_num]
            .sum()
            .sort_values(ascending=False)
            .head(3)
        )
        denom = float(series.sum()) if float(series.sum()) > 0 else float(grouped.sum())
        for k, v in grouped.items():
            val = float(v)
            pct = round((val / denom) * 100, 1) if denom > 0 else 0.0
            top_items.append(
                {
                    "name": shorten_category_label(k, max_len=20),
                    "full_name": str(k),
                    "value": round(val, 2),
                    "percent": pct,
                }
            )

    return {
        "total_sales": total_sales,
        "metric_name": str(target_num),
        "top_items": top_items,
        "trend": trend,
    }


@app.post("/upload")
async def upload_file(
    file: UploadFile = File(...),
    user_id: str = Depends(get_current_user),
) -> dict[str, Any]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided.")

    safe_name = sanitize_filename(file.filename)
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file format. Please upload a .csv, .xlsx, or .xls file.",
        )

    user_dir = get_user_upload_dir(user_id)
    dest_path = (user_dir / safe_name).resolve()
    if dest_path.parent != user_dir:
        raise HTTPException(status_code=400, detail="Invalid file path.")

    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    dest_path.write_bytes(contents)

    cache_key = f"{user_id}:{safe_name}"
    SHEETS_CACHE.pop(cache_key, None)
    try:
        df, summary, sheet_names, active_sheet = get_cached_sheet_dataframe_and_summary(cache_key, dest_path)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not read file: {exc}") from exc

    DATAFRAME_CACHE[cache_key] = df
    SUMMARY_CACHE[cache_key] = summary
    preview_rows = json.loads(df.head(5).to_json(orient="records", date_format="iso"))
    col_names = [str(col) for col in df.columns]

    insights = compute_ui_insights(df)
    insights["sheets"] = sheet_names
    insights["active_sheet"] = active_sheet
    file_url = upload_file_to_storage(
        filename=safe_name,
        contents=contents,
        content_type=file.content_type or "application/octet-stream",
        user_id=user_id,
    )
    upload_row = save_upload_metadata(
        filename=safe_name,
        file_url=file_url,
        columns=col_names,
        row_count=int(df.shape[0]),
        col_count=int(df.shape[1]),
        summary_json=insights,
        user_id=user_id,
    )
    if upload_row is None:
        raise HTTPException(
            status_code=500,
            detail="Database insert failed. Upload metadata was not saved in database.",
        )
    file_id = str(upload_row.get("id") or safe_name)

    return {
        "file_id": file_id,
        "filename": safe_name,
        "columns": col_names,
        "rows": int(df.shape[0]),
        "first_5_rows": preview_rows,
        "shape": {"rows": int(df.shape[0]), "columns": int(df.shape[1])},
        "file_url": file_url,
        "supabase_saved": upload_row is not None,
        "summary_json": insights,
    }


@app.post("/ask")
def ask_question(
    payload: AskRequest,
    user_id: str = Depends(get_current_user),
) -> dict[str, Any]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your_google_gemini_api_key_here":
        raise HTTPException(
            status_code=500,
            detail="GEMINI_API_KEY is not configured. Add it to backend/.env.",
        )

    safe_name = sanitize_filename(payload.filename)
    file_path, cache_key = resolve_user_file_path(safe_name, user_id)

    start_time = time.perf_counter()
    has_kannada_chars = bool(re.search(r"[\u0C80-\u0CFF]", payload.question))
    detected_lang = "kn" if (has_kannada_chars or payload.language == "kn") else "en"
    lang_instruction = (
        "Answer ONLY in Kannada (ಕನ್ನಡ) using simple, short sentences."
        if detected_lang == "kn"
        else "Answer in clear, concise English."
    )

    df, summary, _, _ = get_cached_sheet_dataframe_and_summary(
        cache_key, file_path, requested_sheet=payload.sheet_name
    )
    summary_text = format_cached_summary_for_prompt(summary)
    pandas_first = try_pandas_first(df, payload.question)

    if pandas_first is not None:
        result_json = json.dumps(pandas_first["pandas_result"], ensure_ascii=False)[:1000]
        prompt = f"""You are SheetMind-AI for Karnataka shopkeeper. If user asks in Kannada, answer ONLY in Kannada (simple, short sentences). If English, answer in English. Always include numbers from data, suggest 1 business tip.
{lang_instruction}

Cached Dataset Summary:
{summary_text}

Pandas Computed Result (max 10 rows):
{result_json}

Question: "{payload.question[:300]}"

Return ONLY valid JSON: {{"answer": "..."}}
"""
    else:
        prompt = f"""You are SheetMind-AI for Karnataka shopkeeper. If user asks in Kannada, answer ONLY in Kannada (simple, short sentences). If English, answer in English. Always include numbers from data, suggest 1 business tip.
{lang_instruction}

Cached Dataset Summary (NOT full data):
{summary_text}

Question: "{payload.question[:300]}"

Return ONLY valid JSON:
- "pandas_code": Safe Pandas code using `df` and `pd` (no imports/I/O) assigning `answer` ({lang_instruction}) and `chart_data` (`None` or {{"x":[...],"y":[...]}} for bar/line or {{"labels":[...],"values":[...]}} for pie, max 10 rows/items).
- "chart_type": "bar" | "line" | "pie" | "none"
- "chart_title": short title in question's language
- "x_label": short label or ""
- "y_label": short label or ""
"""

    if len(prompt) > MAX_PROMPT_CHARS:
        prompt = prompt[:MAX_PROMPT_CHARS]

    genai.configure(api_key=api_key, transport="rest")
    ai_plan = None
    last_exc: Exception | None = None
    for model_name in ("gemini-3.1-flash-lite", "gemini-3.5-flash-lite", "gemini-3.8-flash"):
        try:
            model = genai.GenerativeModel(
                model_name,
                generation_config={"response_mime_type": "application/json"},
            )
            response = model.generate_content(
                prompt,
                request_options={"timeout": GEMINI_TIMEOUT_SECONDS},
            )
            ai_plan = parse_gemini_json(response.text)
            break
        except Exception as exc:
            last_exc = exc

    if ai_plan is None:
        raise HTTPException(status_code=502, detail=f"Gemini API error: {last_exc}") from last_exc

    if pandas_first is not None:
        answer = str(ai_plan.get("answer") or "Analysis complete.")
        chart_type = pandas_first["chart_type"]
        chart_data = pandas_first["chart_data"]
        chart_title = pandas_first["chart_title"]
        x_label = pandas_first["x_label"]
        y_label = pandas_first["y_label"]
    else:
        pandas_code = (ai_plan.get("pandas_code") or "").strip()
        chart_type = ai_plan.get("chart_type", "none")
        if chart_type not in {"bar", "line", "pie", "none"}:
            chart_type = "none"

        if pandas_code:
            try:
                answer, chart_data = execute_pandas_code(pandas_code, df)
            except Exception as exc:
                raise HTTPException(
                    status_code=400,
                    detail=f"Failed to execute analysis on the dataset: {exc}",
                ) from exc
        else:
            answer = str(ai_plan.get("answer") or "Analysis complete.")
            raw_chart = ai_plan.get("chart_data")
            chart_data = to_json_safe(raw_chart) if isinstance(raw_chart, dict) else None

        chart_title = str(ai_plan.get("chart_title", ""))
        x_label = str(ai_plan.get("x_label", ""))
        y_label = str(ai_plan.get("y_label", ""))

    plotly_payload = build_plotly_payload(
        chart_type=chart_type,
        chart_data=chart_data,
        title=chart_title,
        x_label=x_label,
        y_label=y_label,
    )

    elapsed_seconds = round(time.perf_counter() - start_time, 2)
    final_chart_type = chart_type if plotly_payload else "none"

    save_chat_history(
        filename=safe_name,
        question=payload.question,
        answer=answer,
        chart_type=final_chart_type,
        language=detected_lang,
        user_id=user_id,
    )

    return {
        "answer": answer,
        "language": detected_lang,
        "chart_type": final_chart_type,
        "data": plotly_payload,
        "elapsed_seconds": elapsed_seconds,
    }


@app.post("/voice-ask")
async def voice_ask(
    audio: UploadFile = File(...),
    filename: str = Form(...),
    language: str = Form("en"),
    sheet_name: str | None = Form(default=None),
    user_id: str = Depends(get_current_user),
) -> dict[str, Any]:
    """Transcribe an audio question (Kannada or English) and answer via /ask logic."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your_google_gemini_api_key_here":
        raise HTTPException(status_code=500, detail="GEMINI_API_KEY is not configured.")

    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")

    raw_ct = (audio.content_type or "audio/webm").split(";")[0].strip().lower()
    if not raw_ct or raw_ct == "application/octet-stream":
        ext = Path(audio.filename or "").suffix.lower()
        raw_ct = "audio/mp4" if ext in {".mp4", ".m4a"} else "audio/webm"
    mime_type = raw_ct

    genai.configure(api_key=api_key, transport="rest")
    transcript = ""
    last_exc: Exception | None = None
    lang_hint = "Transcribe strictly in Kannada script (ಕನ್ನಡ)." if language == "kn" else "Transcribe in English (or Kannada script if spoken in Kannada)."

    for model_name in ("gemini-2.5-flash", "gemini-3.1-flash-lite", "gemini-2.0-flash"):
        try:
            model = genai.GenerativeModel(
                model_name,
                generation_config={"response_mime_type": "application/json"},
            )
            resp = model.generate_content(
                [
                    f'Transcribe this shopkeeper audio question accurately. {lang_hint} Return ONLY JSON: {{"transcript": "..."}}',
                    {"mime_type": mime_type, "data": audio_bytes},
                ],
                request_options={"timeout": GEMINI_TIMEOUT_SECONDS},
            )
            parsed = parse_gemini_json(resp.text)
            transcript = str(parsed.get("transcript") or "").strip()
            if transcript:
                break
        except Exception as exc:
            last_exc = exc

    if not transcript:
        raise HTTPException(status_code=502, detail=f"Voice transcription failed ({mime_type}): {last_exc}")

    ask_res = ask_question(
        AskRequest(
            question=transcript,
            filename=filename,
            language=language,
            sheet_name=sheet_name or None,
        ),
        user_id=user_id,
    )
    return {
        "transcript": transcript,
        "answer": ask_res["answer"],
        "language": ask_res["language"],
        "chart_type": ask_res["chart_type"],
        "data": ask_res["data"],
        "elapsed_seconds": ask_res["elapsed_seconds"],
    }


@app.get("/history")
def get_history(
    limit: int = 50,
    user_id: str = Depends(get_current_user),
) -> dict[str, Any]:
    """Return past uploads and chat Q&A history from Supabase (sorted newest first)."""
    data = fetch_history(limit=limit, user_id=user_id)
    uploads = []
    for u in data.get("uploads", []):
        item = dict(u)
        item["file_id"] = str(u.get("id") or u.get("filename") or "")
        item["rows"] = u.get("rows_count")
        summary = u.get("summary_json") if isinstance(u.get("summary_json"), dict) else {}
        item["columns"] = summary.get("columns", [])
        uploads.append(item)
    data["uploads"] = uploads
    print(f"[DEBUG GET /history] user_id from token: {user_id}, files found: {len(uploads)}")
    return data


@app.delete("/files/{file_id}")
def delete_file(
    file_id: str,
    user_id: str = Depends(get_current_user),
) -> dict[str, Any]:
    """Delete file metadata, Storage object, and related chat history."""
    result = delete_file_record(file_id, user_id=user_id)
    if not result.get("deleted"):
        err = result.get("error", "File not found.")
        status = int(result.get("status") or (404 if "not found" in err.lower() else 500))
        raise HTTPException(status_code=status, detail=err)

    fname = result.get("filename")
    if fname:
        safe_fname = sanitize_filename(fname)
        DATAFRAME_CACHE.pop(f"{user_id}:{safe_fname}", None)
        SUMMARY_CACHE.pop(f"{user_id}:{safe_fname}", None)
        DATAFRAME_CACHE.pop(safe_fname, None)
        SUMMARY_CACHE.pop(safe_fname, None)
        user_dir = get_user_upload_dir(user_id)
        user_path = (user_dir / safe_fname).resolve()
        if user_path.parent == user_dir and user_path.exists():
            user_path.unlink(missing_ok=True)

    return {"deleted": True, "id": file_id, "filename": fname}


@app.get("/files/{file_id}/details")
def get_file_details(
    file_id: str,
    metric: str | None = None,
    category: str | None = None,
    sheet: str | None = None,
    user_id: str = Depends(get_current_user),
) -> dict[str, Any]:
    """Return interactive analytics details: rows (up to 200), column stats, and top-10 item breakdowns."""
    record = fetch_file_record(file_id, user_id=user_id)
    if not record:
        raise HTTPException(status_code=404, detail="File not found.")

    raw_filename = str(record.get("filename") or file_id)
    safe_name = sanitize_filename(raw_filename)
    file_path, cache_key = resolve_user_file_path(safe_name, user_id)

    df, _, sheet_names, active_sheet = get_cached_sheet_dataframe_and_summary(
        cache_key, file_path, requested_sheet=sheet
    )
    num_cols = [str(c) for c in df.select_dtypes(include="number").columns.tolist()]
    cat_cols = [str(c) for c in df.select_dtypes(include=["object", "category", "string"]).columns.tolist()]

    columns_meta = []
    for col in df.columns:
        cname = str(col)
        ctype = "numeric" if cname in num_cols else "text"
        columns_meta.append({"name": cname, "type": ctype})

    active_metric = metric if (metric and metric in num_cols) else None
    if active_metric is None and num_cols:
        active_metric = next(
            (c for c in num_cols if any(k in c.lower() for k in ("total", "sale", "amount", "rev", "profit", "price", "qty"))),
            num_cols[0],
        )

    active_category = category if (category and category in cat_cols) else None
    if active_category is None and cat_cols:
        active_category = next(
            (c for c in cat_cols if any(k in c.lower() for k in ("item", "product", "name", "category", "shop"))),
            cat_cols[0],
        )

    numeric_totals: dict[str, dict[str, float]] = {}
    for col in num_cols:
        s = pd.to_numeric(df[col], errors="coerce").dropna()
        if not s.empty:
            numeric_totals[col] = {
                "sum": round(float(s.sum()), 2),
                "avg": round(float(s.mean()), 2),
                "min": round(float(s.min()), 2),
                "max": round(float(s.max()), 2),
            }

    top_items: list[dict[str, Any]] = []
    low_items: list[dict[str, Any]] = []
    trend: list[float] = []
    trend_labels: list[str] = []
    if active_metric:
        series = pd.to_numeric(df[active_metric], errors="coerce").dropna()
        month_col = next(
            (c for c in cat_cols if any(k in c.lower() for k in ("month", "date", "period", "week"))),
            None,
        )
        if month_col and df[month_col].dropna().nunique() >= 2:
            # Preserve original order of months/dates as they appear in the sheet
            m_grouped = (
                df.assign(_m=df[month_col].astype(str).str.strip())
                .loc[lambda d: (d["_m"] != "") & (d["_m"].str.lower() != "nan")]
                .groupby("_m", sort=False)[active_metric]
                .sum()
            )
            if len(m_grouped) >= 2:
                for mk, mv in list(m_grouped.items())[:12]:
                    trend_labels.append(shorten_category_label(mk, max_len=14))
                    trend.append(round(float(mv), 2))

        if not trend and len(series) > 0:
            n_buckets = min(12, len(series))
            step = max(1, len(series) // n_buckets)
            for idx in range(0, len(series), step):
                chunk = series.iloc[idx : idx + step]
                trend.append(round(float(chunk.mean()), 2))
                if len(trend) >= 12:
                    break

        if active_category:
            full_grouped = (
                df.groupby(active_category, dropna=True)[active_metric]
                .agg(["sum", "count"])
                .sort_values(by="sum", ascending=False)
            )
            denom = float(series.sum()) if float(series.sum()) > 0 else float(full_grouped["sum"].sum())
            for k, row_data in full_grouped.head(10).iterrows():
                val = float(row_data["sum"])
                cnt = int(row_data["count"])
                pct = round((val / denom) * 100, 1) if denom > 0 else 0.0
                top_items.append(
                    {
                        "name": shorten_category_label(k, max_len=20),
                        "full_name": str(k),
                        "value": round(val, 2),
                        "percent": pct,
                        "count": cnt,
                    }
                )
            # Lowest performing / slow-moving items (ascending order)
            low_grouped = full_grouped.sort_values(by="sum", ascending=True).head(8)
            for k, row_data in low_grouped.iterrows():
                val = float(row_data["sum"])
                cnt = int(row_data["count"])
                pct = round((val / denom) * 100, 1) if denom > 0 else 0.0
                low_items.append(
                    {
                        "name": shorten_category_label(k, max_len=20),
                        "full_name": str(k),
                        "value": round(val, 2),
                        "percent": pct,
                        "count": cnt,
                    }
                )

    preview_rows = json.loads(df.head(200).to_json(orient="records", date_format="iso"))

    return {
        "file_id": str(record.get("id") or safe_name),
        "filename": safe_name,
        "sheets": sheet_names,
        "active_sheet": active_sheet,
        "row_count": int(df.shape[0]),
        "col_count": int(df.shape[1]),
        "columns": columns_meta,
        "numeric_columns": num_cols,
        "category_columns": cat_cols,
        "active_metric": active_metric,
        "active_category": active_category,
        "numeric_totals": numeric_totals,
        "top_items": top_items,
        "low_items": low_items,
        "trend": trend,
        "trend_labels": trend_labels,
        "rows": preview_rows,
    }


@app.get("/files/{file_id}/report.pdf")
def download_pdf_report(
    file_id: str,
    metric: str | None = None,
    sheet: str | None = None,
    shop_name: str = "SheetMind-AI Shop",
    lang: str = "en",
    user_id: str = Depends(get_current_user),
) -> Response:
    """Generate and stream a real executive PDF report using ReportLab."""
    details = get_file_details(file_id=file_id, metric=metric, sheet=sheet, user_id=user_id)
    record = fetch_file_record(file_id, user_id=user_id)
    raw_filename = str((record or {}).get("filename") or details.get("filename") or file_id)
    safe_name = sanitize_filename(raw_filename)
    file_path, cache_key = resolve_user_file_path(safe_name, user_id)
    df, _, _, active_sheet = get_cached_sheet_dataframe_and_summary(
        cache_key, file_path, requested_sheet=sheet
    )

    pdf_bytes = generate_pdf_report(
        filename=f"{safe_name} ({active_sheet})",
        shop_name=shop_name,
        df=df,
        active_metric=details.get("active_metric"),
        numeric_totals=details.get("numeric_totals") or {},
        top_items=details.get("top_items") or [],
        low_items=details.get("low_items") or [],
        bilingual=(lang in ("kn", "bilingual")),
        active_category=details.get("active_category"),
        report_lang=lang,
    )
    pdf_name = f"{Path(safe_name).stem}_report.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{pdf_name}"'},
    )


class SaveExcelRequest(BaseModel):
    filename: str = Field(default="handwritten_bill.xlsx", min_length=1)
    rows: list[dict[str, Any]] = Field(..., min_length=1)


@app.post("/photo-to-excel")
async def photo_to_excel(
    file: UploadFile = File(...),
    user_id: str = Depends(get_current_user),
) -> dict[str, Any]:
    """Extract Date, Item, Qty, Price rows from a handwritten/printed bill image (English or Kannada)."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your_google_gemini_api_key_here":
        raise HTTPException(
            status_code=500,
            detail="GEMINI_API_KEY is not configured. Add it to backend/.env.",
        )

    if not file.filename:
        raise HTTPException(status_code=400, detail="No image file provided.")

    safe_name = sanitize_filename(file.filename)
    ext = Path(safe_name).suffix.lower()
    mime_type = ALLOWED_IMAGE_EXTENSIONS.get(ext) or file.content_type
    if not mime_type or not mime_type.startswith("image/"):
        raise HTTPException(
            status_code=400,
            detail="Unsupported image format. Upload a .jpg, .jpeg, .png, or .webp image.",
        )

    image_bytes = await file.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image is empty.")

    vision_prompt = """You are an OCR assistant for Indian shopkeepers.
Read this photo of a handwritten, printed, or multi-month bill / khata register (English, Kannada / ಕನ್ನಡ, or mixed).
Extract EVERY individual line item into a JSON object with a "rows" array.
CRITICAL RULES:
1. If the image has multiple months, dates, or sections (e.g. July, August, September, October), set "Month" on EVERY row to its section/month name (e.g. "July", "August", "2026-11-01").
2. Do NOT include section totals or grand totals (like "Total 1,505.00" or "4 Months Total Spend") as item rows.
3. If the bill's Price/Amount column already shows the line total for Qty (e.g. Qty=2, Price=90.00), set "Total" to that line amount (90.00) rather than multiplying again.
Each row MUST have these keys:
- "Item Name": item/product name
- "Qty": numeric quantity (default 1 if not shown)
- "Price": numeric price/amount shown (number only, no currency symbol)
- "Total": numeric line total
- "Month": month or date string if visible, or "" if not shown

Return ONLY valid JSON: {"rows": [{"Item Name": "...", "Qty": 1, "Price": 100, "Total": 100, "Month": "July"}]}
"""

    genai.configure(api_key=api_key, transport="rest")
    extracted = None
    last_exc: Exception | None = None
    used_model = "gemini-3.1-flash-lite"

    for model_name in ("gemini-3.1-flash-lite", "gemini-2.5-flash", "gemini-3.8-flash"):
        try:
            model = genai.GenerativeModel(
                model_name,
                generation_config={"response_mime_type": "application/json"},
            )
            response = model.generate_content(
                [
                    vision_prompt,
                    {"mime_type": mime_type, "data": image_bytes},
                ],
                request_options={"timeout": GEMINI_TIMEOUT_SECONDS},
            )
            extracted = parse_gemini_json(response.text)
            used_model = model_name
            break
        except Exception as exc:
            last_exc = exc

    if extracted is None:
        raw_image_url = upload_file_to_storage(
            filename=safe_name,
            contents=image_bytes,
            content_type=mime_type,
            user_id=user_id,
        )
        raise HTTPException(
            status_code=502,
            detail=f"OCR failed ({last_exc}). Raw image saved to Supabase: {raw_image_url}",
        ) from last_exc

    raw_rows = extracted.get("rows") if isinstance(extracted, dict) else extracted
    if not isinstance(raw_rows, list):
        raw_rows = []

    normalized_items = []
    for row in raw_rows:
        if not isinstance(row, dict):
            continue
        item_name = str(row.get("Item Name") or row.get("item_name") or row.get("Item") or "").strip()
        if not item_name or item_name.lower().startswith(("total", "grand total", "subtotal", "4 months total", "monthly average")):
            continue
        qty = pd.to_numeric(row.get("Qty", row.get("qty", 1)), errors="coerce")
        qty_val = float(qty) if pd.notna(qty) else 1.0
        price = pd.to_numeric(row.get("Price", row.get("price", 0)), errors="coerce")
        price_val = float(price) if pd.notna(price) else 0.0
        total = pd.to_numeric(row.get("Total", row.get("total", price_val if price_val else qty_val * price_val)), errors="coerce")
        total_val = float(total) if pd.notna(total) else round(qty_val * price_val, 2)
        month_val = str(row.get("Month") or row.get("month") or row.get("Date") or row.get("date") or "").strip()
        normalized_items.append(
            {
                "item_name": item_name,
                "qty": qty_val,
                "price": price_val,
                "total": total_val,
                "month": month_val,
            }
        )

    return {
        "suggested_filename": f"bill_{Path(safe_name).stem}_{int(time.time())}.xlsx",
        "extracted_items": normalized_items,
        "model_used": used_model,
    }


class OcrItem(BaseModel):
    item_name: str = Field(..., min_length=1)
    qty: float = Field(default=1, ge=0)
    price: float = Field(default=0, ge=0)
    total: float | None = None
    month: str = ""


class SaveOcrExcelRequest(BaseModel):
    filename: str = Field(default="handwritten_bill.xlsx", min_length=1)
    items: list[OcrItem] = Field(..., min_length=1)
    append_to_file_id: str | None = Field(default=None, description="Optional existing file_id to append rows into")


@app.post("/save-ocr-excel")
def save_ocr_excel(
    payload: SaveOcrExcelRequest,
    user_id: str = Depends(get_current_user),
) -> dict[str, Any]:
    """Create .xlsx from edited OCR items (or append to an existing file), upload to Storage, and save metadata."""
    has_months = any((it.month or "").strip() for it in payload.items)
    rows = []
    for it in payload.items:
        if not it.item_name.strip():
            continue
        row_dict: dict[str, Any] = {}
        if has_months:
            row_dict["Month"] = (it.month or "").strip()
        row_dict["Item Name"] = it.item_name.strip()
        row_dict["Qty"] = float(it.qty)
        row_dict["Price"] = float(it.price)
        row_dict["Total"] = float(it.total) if it.total is not None else round(float(it.qty) * float(it.price), 2)
        rows.append(row_dict)
    if not rows:
        raise HTTPException(status_code=400, detail="At least one item with a name is required.")

    new_df = pd.DataFrame(rows)
    user_dir = get_user_upload_dir(user_id)

    if payload.append_to_file_id:
        existing_record = fetch_file_record(payload.append_to_file_id, user_id=user_id)
        if not existing_record:
            raise HTTPException(status_code=404, detail="Target file to append into was not found.")
        safe_name = sanitize_filename(str(existing_record.get("filename") or payload.filename))
        existing_path, _ = resolve_user_file_path(safe_name, user_id)
        existing_df = read_dataframe(existing_path)
        df = pd.concat([existing_df, new_df], ignore_index=True)
        if not safe_name.lower().endswith(".xlsx"):
            safe_name = f"{Path(safe_name).stem}.xlsx"
        dest_path = (user_dir / safe_name).resolve()
        if dest_path.parent != user_dir:
            raise HTTPException(status_code=400, detail="Invalid file path.")
        df.to_excel(dest_path, index=False, engine="openpyxl")
    else:
        safe_name = sanitize_filename(payload.filename)
        if not safe_name.lower().endswith(".xlsx"):
            safe_name = f"{Path(safe_name).stem}.xlsx"
        dest_path = (user_dir / safe_name).resolve()
        if dest_path.parent != user_dir:
            raise HTTPException(status_code=400, detail="Invalid file path.")
        df = new_df
        df.to_excel(dest_path, index=False, engine="openpyxl")
        existing_record = None

    cache_key = f"{user_id}:{safe_name}"
    DATAFRAME_CACHE[cache_key] = df
    SUMMARY_CACHE[cache_key] = compute_dataset_summary(df)
    col_names = [str(c) for c in df.columns]
    insights = compute_ui_insights(df)
    xlsx_bytes = dest_path.read_bytes()

    file_url = upload_file_to_storage(
        filename=safe_name,
        contents=xlsx_bytes,
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        user_id=user_id,
    )

    if existing_record and existing_record.get("id"):
        upload_row = update_upload_metadata(
            file_id=str(existing_record["id"]),
            file_url=file_url,
            columns=col_names,
            row_count=int(df.shape[0]),
            col_count=int(df.shape[1]),
            summary_json=insights,
            user_id=user_id,
        )
        file_id = str(existing_record["id"])
    else:
        upload_row = save_upload_metadata(
            filename=safe_name,
            file_url=file_url,
            columns=col_names,
            row_count=int(df.shape[0]),
            col_count=int(df.shape[1]),
            summary_json=insights,
            user_id=user_id,
        )
        if upload_row is None:
            raise HTTPException(
                status_code=500,
                detail="Database insert failed. Upload metadata was not saved in database.",
            )
        file_id = str(upload_row.get("id") or safe_name)

    return {
        "file_id": file_id,
        "filename": safe_name,
        "file_url": file_url,
        "rows": int(df.shape[0]),
        "columns": col_names,
        "summary_json": insights,
        "supabase_saved": upload_row is not None,
        "appended": bool(existing_record),
    }


@app.post("/sample-sheet")
def create_sample_sheet(user_id: str = Depends(get_current_user)) -> dict[str, Any]:
    """Generate and save a realistic 15-row Karnataka Kirana sample Excel sheet for quick onboarding."""
    sample_rows = [
        {"Date": "2026-11-01", "Item Name": "Sona Masoori Rice (25kg)", "Category": "Grains", "Qty": 4, "Price": 1350, "Total": 5400},
        {"Date": "2026-11-02", "Item Name": "Sunflower Cooking Oil (1L)", "Category": "Oils", "Qty": 18, "Price": 145, "Total": 2610},
        {"Date": "2026-11-03", "Item Name": "Toor Dal (1kg)", "Category": "Pulses", "Qty": 14, "Price": 165, "Total": 2310},
        {"Date": "2026-11-04", "Item Name": "Nandini Ghee (500ml)", "Category": "Dairy", "Qty": 9, "Price": 320, "Total": 2880},
        {"Date": "2026-11-05", "Item Name": "Coorg Filter Coffee Powder", "Category": "Beverages", "Qty": 12, "Price": 220, "Total": 2640},
        {"Date": "2026-11-06", "Item Name": "Sugar (1kg)", "Category": "Essentials", "Qty": 25, "Price": 46, "Total": 1150},
        {"Date": "2026-11-07", "Item Name": "Jaggery / Bella (1kg)", "Category": "Essentials", "Qty": 15, "Price": 68, "Total": 1020},
        {"Date": "2026-11-08", "Item Name": "Byadagi Chilli Powder (500g)", "Category": "Spices", "Qty": 10, "Price": 190, "Total": 1900},
        {"Date": "2026-11-09", "Item Name": "Ragi Flour (2kg)", "Category": "Grains", "Qty": 11, "Price": 110, "Total": 1210},
        {"Date": "2026-11-10", "Item Name": "Tea Powder (500g)", "Category": "Beverages", "Qty": 10, "Price": 180, "Total": 1800},
        {"Date": "2026-11-11", "Item Name": "Besan / Gram Flour (1kg)", "Category": "Pulses", "Qty": 12, "Price": 95, "Total": 1140},
        {"Date": "2026-11-12", "Item Name": "Mustard & Jeera Pack", "Category": "Spices", "Qty": 16, "Price": 75, "Total": 1200},
        {"Date": "2026-11-13", "Item Name": "Parle-G & Biscuits Box", "Category": "Snacks", "Qty": 20, "Price": 50, "Total": 1000},
        {"Date": "2026-11-14", "Item Name": "Bathing Soap Pack (4x)", "Category": "Personal Care", "Qty": 14, "Price": 140, "Total": 1960},
        {"Date": "2026-11-15", "Item Name": "Detergent Powder (1kg)", "Category": "Household", "Qty": 12, "Price": 130, "Total": 1560},
    ]
    safe_name = "karnataka_kirana_sample.xlsx"
    user_dir = get_user_upload_dir(user_id)
    dest_path = (user_dir / safe_name).resolve()

    df = pd.DataFrame(sample_rows)
    df.to_excel(dest_path, index=False, engine="openpyxl")

    cache_key = f"{user_id}:{safe_name}"
    DATAFRAME_CACHE[cache_key] = df
    SUMMARY_CACHE[cache_key] = compute_dataset_summary(df)
    col_names = [str(c) for c in df.columns]
    insights = compute_ui_insights(df)
    xlsx_bytes = dest_path.read_bytes()

    file_url = upload_file_to_storage(
        filename=safe_name,
        contents=xlsx_bytes,
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        user_id=user_id,
    )
    upload_row = save_upload_metadata(
        filename=safe_name,
        file_url=file_url,
        columns=col_names,
        row_count=int(df.shape[0]),
        col_count=int(df.shape[1]),
        summary_json=insights,
        user_id=user_id,
    )
    file_id = str(upload_row.get("id") or safe_name)

    return {
        "file_id": file_id,
        "filename": safe_name,
        "file_url": file_url,
        "rows": int(df.shape[0]),
        "columns": col_names,
        "summary_json": insights,
        "supabase_saved": True,
    }


@app.post("/save-excel")
def save_excel(
    payload: SaveExcelRequest,
    user_id: str = Depends(get_current_user),
) -> dict[str, Any]:
    """Save edited bill rows to an .xlsx file in uploads/ and cache it for Ask AI."""
    safe_name = sanitize_filename(payload.filename)
    if not safe_name.lower().endswith(".xlsx"):
        safe_name = f"{Path(safe_name).stem}.xlsx"

    user_dir = get_user_upload_dir(user_id)
    dest_path = (user_dir / safe_name).resolve()
    if dest_path.parent != user_dir:
        raise HTTPException(status_code=400, detail="Invalid file path.")

    df = pd.DataFrame(payload.rows)
    for col in ("Qty", "Price"):
        if col in df.columns:
            df[col] = pd.to_numeric(df[col], errors="coerce").fillna(0)

    df.to_excel(dest_path, index=False, engine="openpyxl")
    cache_key = f"{user_id}:{safe_name}"
    DATAFRAME_CACHE[cache_key] = df
    SUMMARY_CACHE[cache_key] = compute_dataset_summary(df)
    preview_rows = json.loads(df.head(5).to_json(orient="records", date_format="iso"))
    col_names = [str(col) for col in df.columns]

    insights = compute_ui_insights(df)
    xlsx_bytes = dest_path.read_bytes()
    file_url = upload_file_to_storage(
        filename=safe_name,
        contents=xlsx_bytes,
        content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        user_id=user_id,
    )
    upload_row = save_upload_metadata(
        filename=safe_name,
        file_url=file_url,
        columns=col_names,
        row_count=int(df.shape[0]),
        col_count=int(df.shape[1]),
        summary_json=insights,
        user_id=user_id,
    )
    if upload_row is None:
        raise HTTPException(
            status_code=500,
            detail="Database insert failed. Upload metadata was not saved in database.",
        )
    file_id = str(upload_row.get("id") or safe_name)

    return {
        "file_id": file_id,
        "filename": safe_name,
        "columns": col_names,
        "rows": int(df.shape[0]),
        "first_5_rows": preview_rows,
        "shape": {"rows": int(df.shape[0]), "columns": int(df.shape[1])},
        "file_url": file_url,
        "supabase_saved": upload_row is not None,
        "summary_json": insights,
    }


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2500)
    language: str = Field(default="en")
    voice_name: str = Field(default="Leda")


class ExplainCardRequest(BaseModel):
    card_type: Literal["sales", "top_items", "breakdown"]
    filename: str = Field(..., min_length=1)
    sheet_name: str | None = Field(default=None)
    metric: str | None = Field(default=None)
    language: str = Field(default="en")


def normalize_speech_text(text: str, language: str = "en") -> str:
    """Normalize units & currency symbols so TTS pronounces '1kg' as '1 K G', etc."""
    s = str(text or "").strip()
    is_kn = language == "kn" or bool(re.search(r"[\u0C80-\u0CFF]", s))
    rupee_word = "ರೂಪಾಯಿ " if is_kn else "rupees "
    s = re.sub(r"₹\s*([0-9][0-9,]*(?:\.[0-9]+)?)", lambda m: f"{m.group(1).replace(',', '')} {rupee_word}", s)
    s = re.sub(r"(\d+(?:\.\d+)?)\s*kg\b", r"\1 K G", s, flags=re.IGNORECASE)
    s = re.sub(r"(\d+(?:\.\d+)?)\s*ml\b", r"\1 M L", s, flags=re.IGNORECASE)
    s = re.sub(r"(\d+(?:\.\d+)?)\s*g\b", r"\1 grams", s, flags=re.IGNORECASE)
    s = re.sub(r"(\d+(?:\.\d+)?)\s*pcs\b", r"\1 pieces", s, flags=re.IGNORECASE)
    s = re.sub(r"(\d+(?:\.\d+)?)\s*l\b", r"\1 liters", s, flags=re.IGNORECASE)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def _pcm_to_wav(pcm_bytes: bytes, sample_rate: int = 24000, channels: int = 1, bits_per_sample: int = 16) -> bytes:
    """Wrap raw 16-bit PCM bytes into a standard RIFF WAV container."""
    byte_rate = sample_rate * channels * bits_per_sample // 8
    block_align = channels * bits_per_sample // 8
    data_size = len(pcm_bytes)
    header = struct.pack(
        "<4sI4s4sIHHIIHH4sI",
        b"RIFF",
        36 + data_size,
        b"WAVE",
        b"fmt ",
        16,
        1,
        channels,
        sample_rate,
        byte_rate,
        block_align,
        bits_per_sample,
        b"data",
        data_size,
    )
    return header + pcm_bytes


@app.post("/tts")
def generate_tts_audio(
    payload: TTSRequest,
    user_id: str = Depends(get_current_user),
) -> Response:
    """Synthesize calm female Meditation-Guide voice audio via Gemini TTS (Leda / Aoede)."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your_google_gemini_api_key_here":
        raise HTTPException(status_code=503, detail="GEMINI_API_KEY not configured for TTS.")

    clean_text = normalize_speech_text(payload.text, payload.language)
    style_prefix = (
        "Read calmly and warmly in a gentle meditation guide female voice: "
        if payload.language != "kn"
        else "Read calmly and clearly in natural Kannada using a gentle female guide voice: "
    )

    last_err: Exception | None = None
    for v_name in (payload.voice_name or "Leda", "Aoede"):
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent?key={api_key}"
            body = {
                "contents": [{"parts": [{"text": f"{style_prefix}{clean_text[:1800]}"}]}],
                "generationConfig": {
                    "responseModalities": ["AUDIO"],
                    "speechConfig": {
                        "voiceConfig": {
                            "prebuiltVoiceConfig": {"voiceName": v_name}
                        }
                    },
                },
            }
            req = urllib.request.Request(
                url,
                data=json.dumps(body).encode("utf-8"),
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=6) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            inline = data["candidates"][0]["content"]["parts"][0]["inlineData"]
            raw_bytes = base64.b64decode(inline["data"])
            mime = str(inline.get("mimeType") or "").lower()
            if "wav" in mime:
                wav_bytes = raw_bytes
            else:
                rate_match = re.search(r"rate=(\d+)", mime)
                sr = int(rate_match.group(1)) if rate_match else 24000
                wav_bytes = _pcm_to_wav(raw_bytes, sample_rate=sr)
            return Response(content=wav_bytes, media_type="audio/wav")
        except Exception as exc:
            last_err = exc

    raise HTTPException(status_code=503, detail=f"Gemini TTS unavailable: {last_err}")


@app.post("/explain-card")
def explain_analytics_card(
    payload: ExplainCardRequest,
    user_id: str = Depends(get_current_user),
) -> dict[str, Any]:
    """Use AI + real card data to explain Sales Overview, Top Selling, or Slow-Moving cards in EN or KN."""
    safe_name = sanitize_filename(payload.filename)
    file_path, cache_key = resolve_user_file_path(safe_name, user_id)
    df, _, _, active_sheet = get_cached_sheet_dataframe_and_summary(
        cache_key, file_path, requested_sheet=payload.sheet_name
    )

    num_cols = [str(c) for c in df.select_dtypes(include="number").columns.tolist()]
    cat_cols = [str(c) for c in df.select_dtypes(include=["object", "category", "string"]).columns.tolist()]
    active_metric = payload.metric if (payload.metric and payload.metric in num_cols) else (
        next((c for c in num_cols if any(k in c.lower() for k in ("total", "sale", "amount", "rev", "profit", "price", "qty"))), num_cols[0] if num_cols else None)
    )
    active_category = next((c for c in cat_cols if any(k in c.lower() for k in ("item", "product", "name", "category", "shop"))), cat_cols[0] if cat_cols else None)

    card_facts: dict[str, Any] = {
        "sheet": active_sheet,
        "metric": active_metric or "Value",
        "rows": int(df.shape[0]),
    }
    if active_metric:
        s = pd.to_numeric(df[active_metric], errors="coerce").dropna()
        card_facts["sum"] = round(float(s.sum()), 2) if not s.empty else 0.0
        card_facts["avg"] = round(float(s.mean()), 2) if not s.empty else 0.0
        card_facts["max"] = round(float(s.max()), 2) if not s.empty else 0.0
        card_facts["min"] = round(float(s.min()), 2) if not s.empty else 0.0
        if active_category:
            grouped = df.groupby(active_category, dropna=True)[active_metric].sum().sort_values(ascending=False)
            denom = float(s.sum()) if float(s.sum()) > 0 else float(grouped.sum())
            if payload.card_type == "top_items":
                card_facts["top_items"] = [
                    {"item": str(k), "value": round(float(v), 2), "share_pct": round((float(v) / denom) * 100, 1) if denom > 0 else 0}
                    for k, v in grouped.head(5).items()
                ]
            elif payload.card_type == "breakdown":
                low_grouped = grouped.sort_values(ascending=True).head(5)
                card_facts["slow_moving_items"] = [
                    {"item": str(k), "value": round(float(v), 2), "share_pct": round((float(v) / denom) * 100, 1) if denom > 0 else 0}
                    for k, v in low_grouped.items()
                ]
            else:
                card_facts["top_item"] = str(grouped.index[0]) if len(grouped) > 0 else "-"

    detected_lang = "kn" if payload.language == "kn" else "en"
    lang_rule = (
        "Answer ONLY in simple, natural Kannada (ಕನ್ನಡ) in 2-3 short sentences."
        if detected_lang == "kn"
        else "Answer in clear, warm English in 2-3 short sentences."
    )

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    explanation = ""
    if api_key and api_key != "your_google_gemini_api_key_here":
        genai.configure(api_key=api_key, transport="rest")
        prompt = (
            f"You are SheetMind-AI speaking to a Karnataka shopkeeper.\n"
            f"Explain the '{payload.card_type}' analytics card using ONLY these real numbers:\n"
            f"{json.dumps(card_facts, ensure_ascii=False)}\n"
            f"{lang_rule} Mention the key numbers, item names, and give 1 practical shopkeeper tip.\n"
            f'Return ONLY JSON: {{"explanation": "..."}}'
        )
        for model_name in ("gemini-2.5-flash",):
            try:
                model = genai.GenerativeModel(
                    model_name,
                    generation_config={"response_mime_type": "application/json"},
                )
                resp = model.generate_content(prompt, request_options={"timeout": 5})
                parsed = parse_gemini_json(resp.text)
                explanation = str(parsed.get("explanation") or "").strip()
                if explanation:
                    break
            except Exception:
                continue

    if not explanation:
        # Deterministic data-driven fallback if Gemini is busy
        if payload.card_type == "breakdown" and card_facts.get("slow_moving_items"):
            low1 = card_facts["slow_moving_items"][0]
            explanation = (
                f"ಕಡಿಮೆ ಮಾರಾಟವಾದ ವಸ್ತುಗಳಲ್ಲಿ {low1['item']} ಮೊದಲ ಸ್ಥಾನದಲ್ಲಿದೆ ({low1['value']}). ಇದನ್ನು ಇತರ ವಸ್ತುಗಳೊಂದಿಗೆ ಕಾಂಬೊ ಆಫರ್ ನೀಡಿ."
                if detected_lang == "kn"
                else f"In slow-moving items, {low1['item']} has the lowest {card_facts['metric']} at {low1['value']}. Consider bundling it or adjusting reorder stock."
            )
        elif payload.card_type == "top_items" and card_facts.get("top_items"):
            top1 = card_facts["top_items"][0]
            explanation = (
                f"ಹೆಚ್ಚು ಮಾರಾಟವಾದ ವಸ್ತುಗಳಲ್ಲಿ {top1['item']} ಅಗ್ರಸ್ಥಾನದಲ್ಲಿದೆ ({top1['share_pct']}% ಪಾಲು). ಇದರ ಸ್ಟಾಕ್ ಸದಾ ಲಭ್ಯವಿರಲಿ."
                if detected_lang == "kn"
                else f"In top selling items, {top1['item']} leads with {top1['share_pct']}% share ({top1['value']}). Keep this item well stocked."
            )
        else:
            explanation = (
                f"ಒಟ್ಟು {card_facts['metric']} {card_facts.get('sum', 0)} ಆಗಿದೆ ಮತ್ತು ಸರಾಸರಿ {card_facts.get('avg', 0)} ಇದೆ."
                if detected_lang == "kn"
                else f"Total {card_facts['metric']} is {card_facts.get('sum', 0)} with an average of {card_facts.get('avg', 0)} per record."
            )

    return {"explanation": explanation, "language": detected_lang}


@app.get("/download/{filename}")
def download_excel(filename: str) -> FileResponse:
    """Download a saved Excel file from uploads/."""
    safe_name = sanitize_filename(filename)
    file_path = (UPLOAD_DIR / safe_name).resolve()
    if file_path.parent != UPLOAD_DIR.resolve() or not file_path.exists():
        raise HTTPException(status_code=404, detail="File not found.")
    return FileResponse(
        path=file_path,
        filename=safe_name,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8000))
    uvicorn.run("main:app", host="0.0.0.0", port=port)

