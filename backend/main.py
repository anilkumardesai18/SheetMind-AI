import ast
import json
import os
import re
from pathlib import Path
from typing import Any, Literal

import google.generativeai as genai
import pandas as pd
import plotly.graph_objects as go
from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

load_dotenv(BASE_DIR / ".env")

ALLOWED_EXTENSIONS = {".csv", ".xlsx", ".xls"}
MAX_PROMPT_CHARS = 3000
GEMINI_TIMEOUT_SECONDS = 30

# In-memory cache of uploaded DataFrames keyed by sanitized filename
DATAFRAME_CACHE: dict[str, pd.DataFrame] = {}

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

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class AskRequest(BaseModel):
    question: str = Field(..., min_length=1, description="Question in English or Kannada")
    filename: str = Field(..., min_length=1, description="Uploaded filename")


def sanitize_filename(filename: str) -> str:
    """Return a safe basename and reject empty or traversal-like filenames."""
    clean_name = Path(filename).name.strip()
    if not clean_name or clean_name in {".", ".."}:
        raise HTTPException(status_code=400, detail="Invalid filename.")
    return clean_name


def read_dataframe(file_path: Path) -> pd.DataFrame:
    """Load CSV or Excel file into a Pandas DataFrame."""
    ext = file_path.suffix.lower()
    if ext == ".csv":
        return pd.read_csv(file_path)
    if ext in {".xlsx", ".xls"}:
        return pd.read_excel(file_path, engine="openpyxl")
    raise HTTPException(status_code=400, detail="Unsupported file type. Upload .csv, .xlsx, or .xls.")


def get_cached_dataframe(filename: str, file_path: Path) -> pd.DataFrame:
    """Return DataFrame from in-memory cache, or load from disk and cache it."""
    if filename not in DATAFRAME_CACHE:
        DATAFRAME_CACHE[filename] = read_dataframe(file_path)
    return DATAFRAME_CACHE[filename]


def compute_quick_pandas_summary(df: pd.DataFrame, question: str) -> dict[str, Any] | None:
    """For common total/top-item questions, compute aggregates directly with Pandas."""
    q = question.lower()
    keywords = (
        "total", "sum", "top", "highest", "best", "average", "mean", "count",
        "sales", "revenue", "profit", "ಒಟ್ಟು", "ಮಾರಾಟ", "ಗರಿಷ್ಠ", "ಟಾಪ್",
    )
    if not any(kw in q for kw in keywords):
        return None

    numeric_cols = df.select_dtypes(include="number").columns.tolist()
    cat_cols = df.select_dtypes(include=["object", "category", "string"]).columns.tolist()

    result: dict[str, Any] = {"row_count": int(len(df))}
    if numeric_cols:
        # Limit to first 10 numeric columns to keep payload compact on 100+ col sheets
        sums = df[numeric_cols[:10]].sum(numeric_only=True).round(2).to_dict()
        result["numeric_totals"] = to_json_safe(sums)

        # Pick likely value column (sales/amount/total/price/profit or first numeric)
        target_num = next(
            (c for c in numeric_cols if any(k in str(c).lower() for k in ("sale", "amount", "total", "rev", "profit", "qty", "price"))),
            numeric_cols[0],
        )
        if cat_cols:
            target_cat = next(
                (c for c in cat_cols if any(k in str(c).lower() for k in ("item", "product", "name", "category", "shop"))),
                cat_cols[0],
            )
            top_grouped = (
                df.groupby(target_cat, dropna=True)[target_num]
                .sum()
                .sort_values(ascending=False)
                .head(5)
                .round(2)
            )
            result["top_by_" + str(target_cat)] = {
                "metric": str(target_num),
                "items": to_json_safe(top_grouped.to_dict()),
            }
    return result


def build_compact_prompt_context(df: pd.DataFrame, question: str) -> str:
    """Build a compact <=3000 char dataset context (never sending the full DataFrame)."""
    df_trunc = df.head(10)
    col_names = [str(c) for c in df.columns]
    cols_preview = col_names[:40]
    cols_note = f" (showing first 40 of {len(col_names)})" if len(col_names) > 40 else ""

    # 5 sample rows, capped to first 15 columns if wide
    sample_df = df_trunc.head(5).iloc[:, :15]
    sample_rows = json.loads(sample_df.to_json(orient="records", date_format="iso"))

    # Numeric summary via df.describe()
    num_df = df.select_dtypes(include="number").iloc[:, :8]
    numeric_summary = (
        to_json_safe(num_df.describe().loc[["count", "mean", "min", "max"]].round(2).to_dict())
        if not num_df.empty
        else {}
    )

    # Top values for up to 5 categorical columns
    top_values: dict[str, dict[str, int]] = {}
    for col in df.select_dtypes(include=["object", "category", "string"]).columns[:5]:
        vc = df[col].dropna().astype(str).value_counts().head(3)
        top_values[str(col)] = {str(k): int(v) for k, v in vc.items()}

    quick_result = compute_quick_pandas_summary(df, question)

    parts = [
        f"Rows: {df.shape[0]}, Columns ({len(col_names)}{cols_note}): {json.dumps(cols_preview, ensure_ascii=False)}",
        f"5 Sample Rows: {json.dumps(sample_rows, ensure_ascii=False)}",
        f"Numeric Summary: {json.dumps(numeric_summary, ensure_ascii=False)}",
        f"Top Values: {json.dumps(top_values, ensure_ascii=False)}",
    ]
    if quick_result is not None:
        parts.append(f"Precomputed Pandas Result: {json.dumps(quick_result, ensure_ascii=False)}")

    context = "\n".join(parts)
    if len(context) > 1900:
        context = context[:1900] + "..."
    return context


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


def build_plotly_payload(
    chart_type: Literal["bar", "line", "pie", "none"],
    chart_data: dict[str, Any] | None,
    title: str = "",
    x_label: str = "",
    y_label: str = "",
) -> dict[str, Any] | None:
    """Build a Plotly JSON payload using plotly.graph_objects."""
    if chart_type == "none" or not chart_data:
        return None

    fig = go.Figure()

    if chart_type == "bar":
        x = chart_data.get("x") or chart_data.get("labels") or []
        y = chart_data.get("y") or chart_data.get("values") or []
        if not x or not y:
            return None
        fig.add_trace(go.Bar(x=x, y=y, marker_color="#0f766e"))
    elif chart_type == "line":
        x = chart_data.get("x") or chart_data.get("labels") or []
        y = chart_data.get("y") or chart_data.get("values") or []
        if not x or not y:
            return None
        fig.add_trace(go.Scatter(x=x, y=y, mode="lines+markers", line={"color": "#0f766e", "width": 3}))
    elif chart_type == "pie":
        labels = chart_data.get("labels") or chart_data.get("x") or []
        values = chart_data.get("values") or chart_data.get("y") or []
        if not labels or not values:
            return None
        fig.add_trace(go.Pie(labels=labels, values=values, hole=0.35))
    else:
        return None

    fig.update_layout(
        title=title or None,
        xaxis_title=x_label or None if chart_type != "pie" else None,
        yaxis_title=y_label or None if chart_type != "pie" else None,
        margin={"l": 40, "r": 20, "t": 45 if title else 20, "b": 45},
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


@app.get("/")
def health_check() -> dict[str, str]:
    return {"status": "SheetMind-AI is running"}


@app.post("/upload")
async def upload_file(file: UploadFile = File(...)) -> dict[str, Any]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided.")

    safe_name = sanitize_filename(file.filename)
    ext = Path(safe_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file format. Please upload a .csv, .xlsx, or .xls file.",
        )

    dest_path = (UPLOAD_DIR / safe_name).resolve()
    if dest_path.parent != UPLOAD_DIR.resolve():
        raise HTTPException(status_code=400, detail="Invalid file path.")

    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    dest_path.write_bytes(contents)

    try:
        df = read_dataframe(dest_path)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not read file: {exc}") from exc

    DATAFRAME_CACHE[safe_name] = df
    preview_rows = json.loads(df.head(5).to_json(orient="records", date_format="iso"))

    return {
        "filename": safe_name,
        "columns": [str(col) for col in df.columns],
        "first_5_rows": preview_rows,
        "shape": {"rows": int(df.shape[0]), "columns": int(df.shape[1])},
    }


@app.post("/ask")
def ask_question(payload: AskRequest) -> dict[str, Any]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key == "your_google_gemini_api_key_here":
        raise HTTPException(
            status_code=500,
            detail="GEMINI_API_KEY is not configured. Add it to backend/.env.",
        )

    safe_name = sanitize_filename(payload.filename)
    file_path = (UPLOAD_DIR / safe_name).resolve()
    if file_path.parent != UPLOAD_DIR.resolve() or not file_path.exists():
        raise HTTPException(status_code=404, detail=f"File '{safe_name}' not found. Upload it first.")

    df = get_cached_dataframe(safe_name, file_path)
    compact_context = build_compact_prompt_context(df, payload.question)

    prompt = f"""You are SheetMind-AI, a fast data analyst for Tier-2 Indian shopkeepers.
Dataset summary (NOT full data):
{compact_context}

Question (English or Kannada): "{payload.question[:300]}"

Return ONLY valid JSON:
- If "Precomputed Pandas Result" already answers the question, set "pandas_code": "" and directly set "answer" (strictly in the SAME language as the Question above: English if English, Kannada if Kannada) and "chart_data" (optional).
- Otherwise set "pandas_code" using `df` and `pd` (no imports/I/O) assigning `answer` (strictly in the SAME language as the Question above) and `chart_data` (`None` or {{"x":[...],"y":[...]}} for bar/line or {{"labels":[...],"values":[...]}} for pie, max 10 items).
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
    for model_name in ("gemini-3.1-flash-lite", "gemini-2.5-flash", "gemini-2.0-flash"):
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

    plotly_payload = build_plotly_payload(
        chart_type=chart_type,
        chart_data=chart_data,
        title=str(ai_plan.get("chart_title", "")),
        x_label=str(ai_plan.get("x_label", "")),
        y_label=str(ai_plan.get("y_label", "")),
    )

    return {
        "answer": answer,
        "chart_type": chart_type if plotly_payload else "none",
        "data": plotly_payload,
    }

