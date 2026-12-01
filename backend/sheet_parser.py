import re
from pathlib import Path
from typing import Any

import pandas as pd


SUMMARY_ROW_PREFIXES = (
    "total",
    "total sales",
    "total purchases",
    "subtotal",
    "sub total",
    "grand total",
    "cgst",
    "sgst",
    "igst",
    "round off",
    "margin on sales",
    "thank you",
    "edit the blue",
)


def _is_blank(val: Any) -> bool:
    if val is None:
        return True
    if isinstance(val, float) and pd.isna(val):
        return True
    return str(val).strip() == ""


def _is_summary_or_note_row(row_vals: list[Any]) -> bool:
    non_empty = [str(v).strip() for v in row_vals if not _is_blank(v)]
    if not non_empty:
        return True
    first_lower = non_empty[0].lower().rstrip(":")
    if any(first_lower == p or first_lower.startswith(p + " ") for p in SUMMARY_ROW_PREFIXES):
        return True
    # Invoice footer rows like ["Subtotal", "1196"] in rightmost columns
    if len(non_empty) <= 2:
        joined = " ".join(non_empty).lower()
        if any(p in joined for p in ("subtotal", "cgst", "sgst", "grand total", "round off", "total purchases", "total sales", "margin on sales")):
            return True
    return False


def _looks_like_header_row(row_vals: list[Any], next_row_vals: list[Any] | None) -> bool:
    """Heuristic: a header row has >=3 non-empty cells, mostly short non-numeric labels, and isn't a title banner."""
    non_empty = [(idx, str(v).strip()) for idx, v in enumerate(row_vals) if not _is_blank(v)]
    if len(non_empty) < 3:
        return False

    # Reject rows where most cells are pure numbers (that's a data row, not a header)
    numeric_like = 0
    for _, txt in non_empty:
        cleaned = txt.replace(",", "").replace("₹", "").replace("%", "").strip()
        try:
            float(cleaned)
            numeric_like += 1
        except ValueError:
            pass
    if numeric_like > len(non_empty) * 0.4:
        return False

    # Next row should exist and contain data (or at least not be blank)
    if next_row_vals is not None:
        next_non_empty = [v for v in next_row_vals if not _is_blank(v)]
        if len(next_non_empty) < 2:
            return False

    return True


def _clean_section_title(raw_title: str, fallback: str) -> str:
    clean = re.sub(r"\s+", " ", raw_title).strip(" ,–-|")
    if len(clean) > 48:
        clean = clean[:45].rstrip() + "..."
    return clean or fallback


def _extract_tables_from_grid(raw_df: pd.DataFrame, base_name: str) -> list[tuple[str, pd.DataFrame]]:
    """Extract one or more structured DataFrames from a raw headerless grid."""
    if raw_df.empty:
        return []

    raw_df = raw_df.dropna(how="all").dropna(axis=1, how="all").iloc[:5000, :50]
    if raw_df.empty:
        return []

    rows = raw_df.values.tolist()
    n_rows = len(rows)
    header_indices: list[int] = []

    i = 0
    while i < n_rows:
        row_vals = rows[i]
        next_vals = rows[i + 1] if i + 1 < n_rows else None
        if _looks_like_header_row(row_vals, next_vals):
            # Avoid treating consecutive data rows with text columns as new headers:
            # only start a new table if this is the first header OR there was a blank/title/summary gap
            if not header_indices:
                header_indices.append(i)
            else:
                prev_idx = header_indices[-1]
                # Check if at least one blank, summary, or 1-2 cell title row appeared between prev_idx and i
                had_break = any(
                    _is_summary_or_note_row(rows[k]) or sum(1 for v in rows[k] if not _is_blank(v)) <= 2
                    for k in range(prev_idx + 1, i)
                )
                if had_break:
                    header_indices.append(i)
        i += 1

    if not header_indices:
        # Fallback: drop all-empty rows/cols and use row 0
        cleaned = raw_df.dropna(how="all").dropna(axis=1, how="all")
        if cleaned.empty:
            return []
        cleaned.columns = [f"Col_{j+1}" if _is_blank(c) else str(c).strip() for j, c in enumerate(cleaned.iloc[0])]
        return [(base_name, cleaned.iloc[1:].reset_index(drop=True))]

    tables: list[tuple[str, pd.DataFrame]] = []
    for idx_pos, h_idx in enumerate(header_indices):
        end_idx = header_indices[idx_pos + 1] if idx_pos + 1 < len(header_indices) else n_rows

        # Determine section title from preceding 1..4 non-empty short rows
        section_name = base_name if len(header_indices) == 1 else f"{base_name} ({idx_pos + 1})"
        if len(header_indices) > 1 or base_name.lower() in {"sheet1", "data"}:
            prev_limit = header_indices[idx_pos - 1] + 1 if idx_pos > 0 else 0
            for k in range(h_idx - 1, max(prev_limit - 1, h_idx - 5), -1):
                if k < 0:
                    break
                non_empty = [str(v).strip() for v in rows[k] if not _is_blank(v)]
                if 1 <= len(non_empty) <= 2:
                    candidate = non_empty[0]
                    low = candidate.lower()
                    if any(skip in low for skip in ("sample shop", "blue =", "amount =", "rate and gst", "closing =", "thank you", "edit the blue")):
                        continue
                    section_name = _clean_section_title(candidate, section_name)
                    break

        raw_headers = rows[h_idx]
        valid_col_indices = [c_idx for c_idx, h in enumerate(raw_headers) if not _is_blank(h)]
        if not valid_col_indices:
            continue

        headers: list[str] = []
        seen: dict[str, int] = {}
        for c_idx in valid_col_indices:
            h_name = str(raw_headers[c_idx]).strip()
            if h_name in seen:
                seen[h_name] += 1
                h_name = f"{h_name}_{seen[h_name]}"
            else:
                seen[h_name] = 1
            headers.append(h_name)

        data_rows: list[list[Any]] = []
        for r_idx in range(h_idx + 1, end_idx):
            row_vals = rows[r_idx]
            # Stop if we hit title lines for the next stacked table
            non_empty = [v for v in row_vals if not _is_blank(v)]
            if not non_empty:
                continue
            if _is_summary_or_note_row(row_vals):
                continue
            sliced = [row_vals[c_idx] if c_idx < len(row_vals) else None for c_idx in valid_col_indices]
            if sum(1 for v in sliced if not _is_blank(v)) < 2:
                continue
            data_rows.append(sliced)

        if not data_rows:
            continue

        df = pd.DataFrame(data_rows, columns=headers).copy()
        # Auto-convert numeric-looking columns
        for col in df.columns:
            converted = pd.to_numeric(df[col], errors="coerce")
            non_null_orig = df[col].dropna().shape[0]
            if non_null_orig > 0 and converted.notna().sum() >= non_null_orig * 0.7:
                df.loc[:, col] = converted

        tables.append((section_name, df))

    return tables


def parse_workbook_sheets(file_path: Path) -> dict[str, pd.DataFrame]:
    """Parse an Excel or CSV file into a dict of {sheet_or_section_name: DataFrame}."""
    ext = file_path.suffix.lower()
    result: dict[str, pd.DataFrame] = {}

    if ext == ".csv":
        # Read flexibly even when stacked sections have varying column counts
        import csv

        with file_path.open("r", encoding="utf-8-sig", errors="replace", newline="") as f:
            raw_rows = list(csv.reader(f))
        if not raw_rows:
            return {"Sheet1": pd.DataFrame()}
        max_cols = max(len(r) for r in raw_rows)
        padded = [r + [""] * (max_cols - len(r)) for r in raw_rows]
        raw_df = pd.DataFrame(padded)
        tables = _extract_tables_from_grid(raw_df, "Sheet1")
        for name, df in tables:
            unique = name
            suffix = 2
            while unique in result:
                unique = f"{name} ({suffix})"
                suffix += 1
            result[unique] = df
        return result or {"Sheet1": pd.read_csv(file_path)}

    if ext in {".xlsx", ".xls"}:
        xl = pd.ExcelFile(file_path, engine="openpyxl")
        for sname in xl.sheet_names:
            raw_df = pd.read_excel(xl, sheet_name=sname, header=None, nrows=5000)
            tables = _extract_tables_from_grid(raw_df, str(sname))
            for tname, df in tables:
                unique = tname
                suffix = 2
                while unique in result:
                    unique = f"{tname} ({suffix})"
                    suffix += 1
                result[unique] = df
        if not result:
            first = pd.read_excel(file_path, engine="openpyxl")
            return {str(xl.sheet_names[0] if xl.sheet_names else "Sheet1"): first}
        return result

    raise ValueError(f"Unsupported file type: {ext}")


def pick_default_sheet(sheets_map: dict[str, pd.DataFrame], requested: str | None = None) -> str:
    """Return requested sheet if valid, else prioritize sales/register/profit sheets or largest numeric sheet."""
    if requested and requested in sheets_map:
        return requested
    names = list(sheets_map.keys())
    if not names:
        return "Sheet1"

    for keyword in ("sales register", "sales", "bill", "profit", "stock in", "purchase"):
        for n in names:
            if keyword in n.lower() and not sheets_map[n].empty:
                return n

    return max(names, key=lambda n: len(sheets_map[n]))

