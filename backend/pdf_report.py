from datetime import datetime
from io import BytesIO
from typing import Any

import pandas as pd
from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics.shapes import Drawing, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


EMERALD_DARK = colors.HexColor("#0B3D2E")
EMERALD_MID = colors.HexColor("#0E5A3E")
AMBER_ACCENT = colors.HexColor("#F59E0B")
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


def _build_bar_chart_drawing(
    items: list[dict[str, Any]],
    title: str,
    bar_color: colors.Color,
    width: float = 178 * mm,
    height: float = 52 * mm,
) -> Drawing | None:
    """Create a ReportLab vector VerticalBarChart for Top or Least performing items."""
    subset = items[:6]
    if not subset:
        return None
    values = [max(0.0, float(it.get("value") or 0.0)) for it in subset]
    labels = [_safe_text(it.get("name") or it.get("full_name") or "", 13) for it in subset]

    drawing = Drawing(width, height)
    drawing.add(String(0, height - 10, title, fontName="Helvetica-Bold", fontSize=10, fillColor=EMERALD_DARK))

    bc = VerticalBarChart()
    bc.x = 32
    bc.y = 18
    bc.height = height - 38
    bc.width = width - 46
    bc.data = [values]
    bc.strokeColor = colors.HexColor("#E2E8F0")
    bc.fillColor = CREAM_ALT
    bc.valueAxis.valueMin = 0
    max_v = max(values) if values else 1
    bc.valueAxis.valueMax = max_v * 1.15 if max_v > 0 else 10
    bc.valueAxis.labels.fontSize = 7
    bc.valueAxis.labels.fillColor = TEXT_MUTED
    bc.categoryAxis.categoryNames = labels
    bc.categoryAxis.labels.fontSize = 7
    bc.categoryAxis.labels.fillColor = TEXT_DARK
    bc.bars[0].fillColor = bar_color
    bc.bars[0].strokeColor = bar_color
    drawing.add(bc)
    return drawing


def generate_pdf_report(
    filename: str,
    shop_name: str,
    df: pd.DataFrame,
    active_metric: str | None,
    numeric_totals: dict[str, dict[str, float]],
    top_items: list[dict[str, Any]],
    low_items: list[dict[str, Any]] | None = None,
    bilingual: bool = True,
) -> bytes:
    """Build a multi-section executive PDF analytics report with vector graphs, top/least tables, and AI overview."""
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
        fontSize=11.5,
        leading=15,
        textColor=EMERALD_DARK,
        spaceBefore=8,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "SMBody",
        parent=styles["Normal"],
        fontSize=9,
        leading=13,
        textColor=TEXT_DARK,
    )

    elements: list[Any] = []
    now_str = datetime.now().strftime("%d %b %Y, %I:%M %p")
    is_curr = is_currency_metric(active_metric)
    low_items = low_items or []

    # Header Banner
    banner = Table(
        [
            [Paragraph("SheetMind-AI Executive Analytics Report (Vyapara Varadi)", title_style)],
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
    max_val = float(stats.get("max", 0.0))
    min_val = float(stats.get("min", 0.0))
    rows_count = int(df.shape[0])
    top1 = top_items[0] if top_items else None
    low1 = low_items[0] if low_items else None
    top1_text = f"{_safe_text(top1['full_name'], 22)} ({top1['percent']}%)" if top1 else "-"

    kpi_table = Table(
        [
            [
                f"Total / Ottu ({_safe_text(active_metric or 'Metric', 14)})",
                "Average / Sarasari",
                "Peak / Lowest",
                "Top Item / Agra Vastu",
            ],
            [
                _fmt_metric(total_val, is_curr, 2),
                _fmt_metric(avg_val, is_curr, 1),
                f"{_fmt_metric(max_val, is_curr, 0)} / {_fmt_metric(min_val, is_curr, 0)}",
                top1_text,
            ],
        ],
        colWidths=[44.5 * mm, 42 * mm, 42.5 * mm, 49 * mm],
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
                ("FONTSIZE", (0, 1), (-1, 1), 9.5),
                ("BOX", (0, 0), (-1, -1), 0.75, AMBER_BORDER),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, AMBER_BORDER),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    elements.append(kpi_table)
    elements.append(Spacer(1, 8))

    # AI Business Overview & Suggestions (Bilingual-Friendly Summary)
    top3_share = sum(float(i.get("percent") or 0) for i in top_items[:3])
    overview_lines = [
        f"<b>1. Summary (English / Kannada Overview):</b> Across <b>{rows_count} records</b>, total <b>{_safe_text(active_metric or 'Sales', 24)}</b> reached <b>{_fmt_metric(total_val, is_curr, 2)}</b> with an average of <b>{_fmt_metric(avg_val, is_curr, 1)}</b> per record.",
        f"<b>2. Top Driver:</b> <b>{_safe_text(top1['full_name'], 30) if top1 else 'N/A'}</b> leads performance ({top1['percent'] if top1 else 0}% share), while the Top 3 items contribute <b>{top3_share:.1f}%</b> of total volume.",
        f"<b>3. Slow-Moving Watchlist:</b> <b>{_safe_text(low1['full_name'], 30) if low1 else 'N/A'}</b> recorded the lowest volume ({_fmt_metric(float(low1.get('value', 0)), is_curr, 0) if low1 else '-'}). Consider combo offers or adjusting reorder quantities.",
        "<b>4. Actionable Shopkeeper Tips (Vyapara Salahegalu):</b> Keep top-3 fast-moving items stocked ahead of weekend peaks, bundle slow-moving stock with high-demand essentials, and track daily bills using SheetMind-AI Snap & Live Voice.",
    ]
    ai_box = Table(
        [[Paragraph("<br/>".join(overview_lines), body_style)]],
        colWidths=[178 * mm],
    )
    ai_box.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), CREAM_BG),
                ("BOX", (0, 0), (-1, -1), 0.75, EMERALD_MID),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    elements.append(Paragraph("AI Business Overview & Suggestions (English + Kannada Summary)", section_style))
    elements.append(ai_box)
    elements.append(Spacer(1, 8))

    # Vector Graphs: Top Selling & Least Selling
    top_chart = _build_bar_chart_drawing(
        top_items,
        f"Graph 1: Top Selling Items ({_safe_text(active_metric or 'Value', 20)})",
        EMERALD_MID,
    )
    if top_chart:
        elements.append(top_chart)
        elements.append(Spacer(1, 6))

    low_chart = _build_bar_chart_drawing(
        low_items,
        f"Graph 2: Slow-Moving / Least Selling Items ({_safe_text(active_metric or 'Value', 20)})",
        AMBER_ACCENT,
    )
    if low_chart:
        elements.append(low_chart)
        elements.append(Spacer(1, 6))

    # Top Items Table
    if top_items:
        elements.append(Paragraph(f"Top Selling Items / Hechhu Maratavada Vastugalu ({_safe_text(active_metric or 'Value', 20)})", section_style))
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

    # Least Selling Table
    if low_items:
        elements.append(Paragraph(f"Least Selling Items / Kadime Maratavada Vastugalu ({_safe_text(active_metric or 'Value', 20)})", section_style))
        low_rows = [["#", "Item / Category", "Value", "Share", "Records"]]
        for idx, it in enumerate(low_items[:8], start=1):
            low_rows.append(
                [
                    str(idx),
                    _safe_text(it.get("full_name") or it.get("name"), 36),
                    _fmt_metric(float(it.get("value", 0)), is_curr, 2),
                    f"{it.get('percent', 0)}%",
                    str(it.get("count", "-")),
                ]
            )
        t_low = Table(low_rows, colWidths=[12 * mm, 82 * mm, 36 * mm, 24 * mm, 24 * mm])
        t_low.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), AMBER_ACCENT),
                    ("TEXTCOLOR", (0, 0), (-1, 0), EMERALD_DARK),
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
        elements.append(t_low)
        elements.append(Spacer(1, 6))

    # Numeric Column Stats
    if numeric_totals:
        elements.append(Paragraph("Numeric Column Summary (Total, Average, Min, Max)", section_style))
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
        elements.append(Paragraph("Data Preview (First 20 Rows)", section_style))
        preview_cols = [str(c) for c in df.columns[:6]]
        data_rows = [[_safe_text(c, 18) for c in preview_cols]]
        for _, row in df.head(20).iterrows():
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
