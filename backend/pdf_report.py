from datetime import datetime
from io import BytesIO
from typing import Any

import pandas as pd
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


EMERALD_DARK = colors.HexColor("#0B3D2E")
EMERALD_MID = colors.HexColor("#0E5A3E")
CREAM_BG = colors.HexColor("#FFF8E7")
CREAM_ALT = colors.HexColor("#FFFDF7")
AMBER_BORDER = colors.HexColor("#FDE68A")
TEXT_DARK = colors.HexColor("#152920")
TEXT_MUTED = colors.HexColor("#64748B")


def is_currency_metric(metric_name: str | None) -> bool:
    """Return True if metric represents money/currency rather than quantity/count."""
    m = (metric_name or "").lower()
    if any(k in m for k in ("qty", "quantity", "count", "units", "items", "stock", "nos", "pcs")):
        return False
    return True


def _safe_text(val: Any, max_len: int = 42) -> str:
    """Convert to ASCII-safe Latin text for built-in PDF fonts."""
    s = str(val if val is not None else "")
    s = s.replace("₹", "Rs. ")
    ascii_s = s.encode("latin-1", "replace").decode("latin-1")
    return ascii_s[:max_len] + ("..." if len(ascii_s) > max_len else "")


def _fmt_metric(val: float, is_currency: bool, decimals: int = 2) -> str:
    formatted = f"{val:,.{decimals}f}" if decimals > 0 else f"{val:,.0f}"
    return f"Rs. {formatted}" if is_currency else formatted


def generate_pdf_report(
    filename: str,
    shop_name: str,
    df: pd.DataFrame,
    active_metric: str | None,
    numeric_totals: dict[str, dict[str, float]],
    top_items: list[dict[str, Any]],
) -> bytes:
    """Build a multi-section executive PDF analytics report using ReportLab."""
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
        title=f"SheetMind-AI Report - {filename}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "SMTitle",
        parent=styles["Heading1"],
        fontSize=18,
        leading=22,
        textColor=colors.white,
        spaceAfter=2,
    )
    sub_style = ParagraphStyle(
        "SMSub",
        parent=styles["Normal"],
        fontSize=9,
        leading=12,
        textColor=colors.HexColor("#D1FAE5"),
    )
    section_style = ParagraphStyle(
        "SMSection",
        parent=styles["Heading2"],
        fontSize=12,
        leading=15,
        textColor=EMERALD_DARK,
        spaceBefore=8,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "SMBody",
        parent=styles["Normal"],
        fontSize=9,
        leading=12,
        textColor=TEXT_DARK,
    )

    elements: list[Any] = []
    now_str = datetime.now().strftime("%d %b %Y, %I:%M %p")
    is_curr = is_currency_metric(active_metric)

    # Header Banner
    banner = Table(
        [
            [Paragraph(f"SheetMind-AI Analytics Report", title_style)],
            [Paragraph(f"Shop: {_safe_text(shop_name, 50)}  |  File: {_safe_text(filename, 45)}  |  Generated: {now_str}", sub_style)],
        ],
        colWidths=[178 * mm],
    )
    banner.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), EMERALD_DARK),
                ("TOPPADDING", (0, 0), (-1, 0), 10),
                ("BOTTOMPADDING", (0, -1), (-1, -1), 10),
                ("LEFTPADDING", (0, 0), (-1, -1), 12),
                ("RIGHTPADDING", (0, 0), (-1, -1), 12),
            ]
        )
    )
    elements.append(banner)
    elements.append(Spacer(1, 8))

    # KPI Summary
    stats = numeric_totals.get(active_metric or "", {})
    total_val = float(stats.get("sum", 0.0))
    avg_val = float(stats.get("avg", 0.0))
    rows_count = int(df.shape[0])
    top1 = top_items[0] if top_items else None
    top1_text = f"{_safe_text(top1['full_name'], 22)} ({top1['percent']}%)" if top1 else "-"

    kpi_table = Table(
        [
            [
                f"Total ({_safe_text(active_metric or 'Metric', 18)})",
                "Average / Record",
                "Total Records",
                "Top Performer",
            ],
            [
                _fmt_metric(total_val, is_curr, 2),
                _fmt_metric(avg_val, is_curr, 0),
                str(rows_count),
                top1_text,
            ],
        ],
        colWidths=[44.5 * mm, 44.5 * mm, 40 * mm, 49 * mm],
    )
    kpi_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), CREAM_BG),
                ("BACKGROUND", (0, 1), (-1, 1), colors.white),
                ("TEXTCOLOR", (0, 0), (-1, 0), TEXT_MUTED),
                ("TEXTCOLOR", (0, 1), (-1, 1), EMERALD_DARK),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTNAME", (0, 1), (-1, 1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 8),
                ("FONTSIZE", (0, 1), (-1, 1), 10),
                ("BOX", (0, 0), (-1, -1), 0.75, AMBER_BORDER),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, AMBER_BORDER),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(kpi_table)
    elements.append(Spacer(1, 6))

    # Top Items Table
    if top_items:
        elements.append(Paragraph(f"Top Performing Items ({_safe_text(active_metric or 'Value', 24)})", section_style))
        item_rows = [["#", "Item / Category", "Value", "Share", "Records"]]
        for idx, it in enumerate(top_items[:10], start=1):
            item_rows.append(
                [
                    str(idx),
                    _safe_text(it.get("full_name") or it.get("name"), 36),
                    _fmt_metric(float(it.get("value", 0)), is_curr, 2),
                    f"{it.get('percent', 0)}%",
                    str(it.get("count", "-")),
                ]
            )
        t_items = Table(item_rows, colWidths=[12 * mm, 82 * mm, 36 * mm, 24 * mm, 24 * mm])
        t_items.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), EMERALD_MID),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM_ALT]),
                    ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("ALIGN", (2, 1), (-1, -1), "RIGHT"),
                ]
            )
        )
        elements.append(t_items)
        elements.append(Spacer(1, 6))

    # Numeric Column Stats
    if numeric_totals:
        elements.append(Paragraph("Numeric Column Summary", section_style))
        stat_rows = [["Column", "Sum", "Average", "Min", "Max"]]
        for col, st in list(numeric_totals.items())[:8]:
            col_curr = is_currency_metric(col)
            stat_rows.append(
                [
                    _safe_text(col, 28),
                    _fmt_metric(float(st["sum"]), col_curr, 2),
                    _fmt_metric(float(st["avg"]), col_curr, 2),
                    _fmt_metric(float(st["min"]), col_curr, 2),
                    _fmt_metric(float(st["max"]), col_curr, 2),
                ]
            )
        t_stats = Table(stat_rows, colWidths=[50 * mm, 34 * mm, 34 * mm, 30 * mm, 30 * mm])
        t_stats.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), CREAM_BG),
                    ("TEXTCOLOR", (0, 0), (-1, 0), EMERALD_DARK),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM_ALT]),
                    ("GRID", (0, 0), (-1, -1), 0.4, AMBER_BORDER),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ("ALIGN", (1, 1), (-1, -1), "RIGHT"),
                ]
            )
        )
        elements.append(t_stats)
        elements.append(Spacer(1, 6))

    # Sample Data Rows
    if not df.empty:
        elements.append(Paragraph("Data Preview (First 25 Rows)", section_style))
        preview_cols = [str(c) for c in df.columns[:6]]
        data_rows = [[_safe_text(c, 18) for c in preview_cols]]
        for _, row in df.head(25).iterrows():
            data_rows.append([_safe_text(row.get(c, ""), 22) for c in df.columns[:6]])
        col_w = (178 * mm) / max(len(preview_cols), 1)
        t_data = Table(data_rows, colWidths=[col_w] * len(preview_cols))
        t_data.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), EMERALD_DARK),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, -1), 7.5),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM_ALT]),
                    ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#CBD5E1")),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        elements.append(t_data)

    elements.append(Spacer(1, 10))
    elements.append(Paragraph("Generated by SheetMind-AI — Smart Shopkeeper Data Analyst", body_style))

    doc.build(elements)
    return buf.getvalue()

