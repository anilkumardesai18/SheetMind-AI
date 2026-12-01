from datetime import datetime
from html import escape
from io import BytesIO
from pathlib import Path
import re
from typing import Any

import pandas as pd
from reportlab.graphics.charts.barcharts import HorizontalBarChart, VerticalBarChart
from reportlab.graphics.charts.legends import Legend
from reportlab.graphics.charts.piecharts import Pie
from reportlab.graphics.shapes import Drawing, Rect, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (
    CondPageBreak,
    Image,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

try:
    from PIL import Image as PILImage, ImageDraw as PILImageDraw, ImageFont as PILImageFont, features as PILFeatures

    _HAS_RAQM = bool(PILFeatures.check("raqm"))
except Exception:
    PILImage = None
    PILImageDraw = None
    PILImageFont = None
    _HAS_RAQM = False


EMERALD_DARK = colors.HexColor("#0B3D2E")
EMERALD_MID = colors.HexColor("#0E5A3E")
EMERALD_LIGHT = colors.HexColor("#ECFDF5")
AMBER_ACCENT = colors.HexColor("#D97706")
AMBER_BRIGHT = colors.HexColor("#F59E0B")
CREAM_BG = colors.HexColor("#FFF8E7")
CREAM_ALT = colors.HexColor("#FFFDF7")
AMBER_BORDER = colors.HexColor("#FDE68A")
SLATE_BORDER = colors.HexColor("#CBD5E1")
TEXT_DARK = colors.HexColor("#152920")
TEXT_MUTED = colors.HexColor("#64748B")
SKY_ACCENT = colors.HexColor("#0284C7")
VIOLET_ACCENT = colors.HexColor("#7C3AED")

CHART_PALETTE = [
    EMERALD_DARK,
    EMERALD_MID,
    colors.HexColor("#15803D"),
    AMBER_ACCENT,
    SKY_ACCENT,
    VIOLET_ACCENT,
    colors.HexColor("#DB2777"),
]

_FONT_PATH = Path(__file__).resolve().parent / "fonts" / "NotoSansKannada.ttf"
_KANNADA_CHECK_RE = re.compile(r"[\u0C80-\u0CFF]")


def is_currency_metric(metric_name: str | None) -> bool:
    """Return True if metric represents money/currency rather than quantity/count."""
    m = (metric_name or "").lower()
    if any(k in m for k in ("qty", "quantity", "count", "units", "items", "stock", "nos", "pcs")):
        return False
    return True


def _safe_text(val: Any, max_len: int = 42) -> str:
    """Convert to ASCII-safe Latin text for ReportLab Drawing canvas labels."""
    s = str(val if val is not None else "")
    s = s.replace("₹", "Rs. ").replace("—", "-").replace("→", "->").replace("Δ", "Delta ")
    ascii_s = s.encode("latin-1", "replace").decode("latin-1")
    return ascii_s[:max_len] + ("..." if len(ascii_s) > max_len else "")


def _fmt_metric(val: float, is_currency: bool, decimals: int = 2) -> str:
    formatted = f"{val:,.{decimals}f}" if decimals > 0 else f"{val:,.0f}"
    return f"Rs. {formatted}" if is_currency else formatted


def _to_num(val: Any) -> float:
    if isinstance(val, (int, float)) and pd.notna(val):
        return float(val)
    if isinstance(val, str):
        cleaned = re.sub(r"[₹$,%\s,]", "", val.strip())
        try:
            return float(cleaned)
        except ValueError:
            return 0.0
    return 0.0


def _find_col(cols: list[str], patterns: list[str], exclude: set[str] | None = None) -> str | None:
    excl = exclude or set()
    for pat in patterns:
        rx = re.compile(pat, re.IGNORECASE)
        for c in cols:
            if c not in excl and rx.search(str(c)):
                return c
    return None


def _rl_color_to_rgba(c: colors.Color) -> tuple[int, int, int, int]:
    return (
        int(round(c.red * 255)),
        int(round(c.green * 255)),
        int(round(c.blue * 255)),
        255,
    )


def _render_kannada_image(
    text: str,
    font_size_pt: float,
    color: colors.Color,
    max_width_pt: float,
    line_spacing: float = 1.35,
) -> Image | None:
    """Render Unicode Kannada/mixed text with HarfBuzz/RAQM shaping into a crisp 3x DPI PNG flowable."""
    if not (_HAS_RAQM and PILImage and PILImageDraw and PILImageFont and _FONT_PATH.exists()):
        return None

    clean_text = str(text).replace("₹", "Rs. ").replace("\u200c", "")
    scale = 3.0
    px_font = max(16, int(round(font_size_pt * scale)))
    max_w_px = max(80, int(round(max_width_pt * scale)))

    try:
        font = PILImageFont.truetype(str(_FONT_PATH), px_font, layout_engine=PILImageFont.Layout.RAQM)
    except Exception:
        return None

    dummy = PILImage.new("RGBA", (10, 10), (0, 0, 0, 0))
    draw = PILImageDraw.Draw(dummy)

    def text_w(s: str) -> float:
        bbox = draw.textbbox((0, 0), s, font=font)
        return float(bbox[2] - bbox[0])

    # Word-wrap paragraphs cleanly
    wrapped_lines: list[str] = []
    for raw_para in clean_text.split("\n"):
        if not raw_para.strip():
            wrapped_lines.append("")
            continue
        words = raw_para.split(" ")
        cur = ""
        for w in words:
            cand = f"{cur} {w}".strip() if cur else w
            if text_w(cand) <= max_w_px:
                cur = cand
            else:
                if cur:
                    wrapped_lines.append(cur)
                cur = w
        if cur:
            wrapped_lines.append(cur)

    if not wrapped_lines:
        return None

    line_h_px = int(round(px_font * line_spacing))
    pad_x = 2
    pad_y = 3
    actual_max_w = max([text_w(ln) for ln in wrapped_lines if ln] or [10.0])
    img_w = min(max_w_px, int(actual_max_w) + pad_x * 2 + 4)
    img_h = max(line_h_px, len(wrapped_lines) * line_h_px + pad_y * 2)

    img = PILImage.new("RGBA", (img_w, img_h), (0, 0, 0, 0))
    d = PILImageDraw.Draw(img)
    rgba = _rl_color_to_rgba(color)

    y = pad_y
    for ln in wrapped_lines:
        if ln:
            d.text((pad_x, y), ln, font=font, fill=rgba)
        y += line_h_px

    buf = BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return Image(buf, width=img_w / scale, height=img_h / scale)


def _flow_text(
    text: str,
    style: ParagraphStyle,
    max_width_pt: float,
) -> Any:
    """Return a crisp RAQM-shaped Image flowable if text has Kannada script, else native Paragraph."""
    s = str(text if text is not None else "")
    if _KANNADA_CHECK_RE.search(s):
        img = _render_kannada_image(
            s,
            font_size_pt=float(style.fontSize or 9.0),
            color=style.textColor or TEXT_DARK,
            max_width_pt=max_width_pt,
        )
        if img is not None:
            return img
    return Paragraph(escape(s.replace("₹", "Rs. ")), style)


def _compute_deep_analytics(
    df: pd.DataFrame,
    active_metric: str | None,
    active_category: str | None = None,
) -> dict[str, Any]:
    """Compute multi-period spend, price inflation, matrix, and audit signals from df."""
    if df is None or df.empty:
        return {
            "has_multi_period": False,
            "periods": [],
            "period_summary": [],
            "item_metrics": [],
            "audit_alerts": [],
            "total_col": active_metric or "Total",
            "qty_col": None,
            "total_qty": 0.0,
            "grand_total": 0.0,
        }

    cols = [str(c) for c in df.columns]
    numeric_cols = [str(c) for c in df.columns if pd.api.types.is_numeric_dtype(df[c])]

    period_col = _find_col(cols, [r"^month$", r"month", r"period", r"date", r"week", r"quarter"])
    item_col = (
        _find_col(cols, [r"^item(\s*name)?$", r"product", r"item", r"description", r"sku", r"name"], {period_col} if period_col else set())
        or (active_category if active_category in cols and active_category != period_col else None)
        or next((c for c in cols if c != period_col and c not in numeric_cols), cols[0])
    )
    qty_col = _find_col(numeric_cols or cols, [r"^qty$", r"quantity", r"units", r"count", r"nos"])
    total_col = (
        _find_col(numeric_cols or cols, [r"^total$", r"line.?total", r"amount", r"spend", r"sales", r"revenue"])
        or _find_col(numeric_cols or cols, [r"^price", r"unit.?price", r"rate", r"unit.?cost", r"mrp"])
        or (active_metric if active_metric in cols else None)
        or (numeric_cols[0] if numeric_cols else None)
    )
    price_col = _find_col(numeric_cols or cols, [r"^price", r"unit.?price", r"rate", r"unit.?cost", r"mrp"]) or total_col

    periods: list[str] = []
    period_set: set[str] = set()
    period_agg: dict[str, dict[str, float]] = {}
    item_agg: dict[str, dict[str, Any]] = {}
    grand_total = 0.0
    total_qty = 0.0

    for idx, row in df.iterrows():
        p = str(row.get(period_col, "")).strip() if period_col else "All Data"
        if not p or p.lower() == "nan":
            p = "Unspecified"
        if p not in period_set:
            period_set.add(p)
            periods.append(p)
            period_agg[p] = {"spend": 0.0, "count": 0, "qty": 0.0, "price_sum": 0.0}

        it = str(row.get(item_col, "")).strip() if item_col else f"Row {idx + 1}"
        if not it or it.lower() == "nan":
            it = f"Row {idx + 1}"

        qty = max(_to_num(row.get(qty_col)) if qty_col else 1.0, 0.0) or 1.0
        raw_total = _to_num(row.get(total_col)) if total_col else 0.0
        raw_price = _to_num(row.get(price_col)) if price_col else raw_total
        spend = raw_total if raw_total > 0 else raw_price * qty
        unit_price = raw_price if (price_col and price_col != total_col and raw_price > 0) else (spend / qty if qty > 0 else spend)

        grand_total += spend
        total_qty += qty
        period_agg[p]["spend"] += spend
        period_agg[p]["count"] += 1
        period_agg[p]["qty"] += qty
        period_agg[p]["price_sum"] += unit_price

        if it not in item_agg:
            item_agg[it] = {"item": it, "total_spend": 0.0, "total_qty": 0.0, "occurrences": 0, "by_period": {}}
        rec = item_agg[it]
        rec["total_spend"] += spend
        rec["total_qty"] += qty
        rec["occurrences"] += 1
        if p not in rec["by_period"]:
            rec["by_period"][p] = {"spend": 0.0, "qty": 0.0, "price_sum": 0.0, "n": 0}
        rec["by_period"][p]["spend"] += spend
        rec["by_period"][p]["qty"] += qty
        rec["by_period"][p]["price_sum"] += unit_price
        rec["by_period"][p]["n"] += 1

    has_multi_period = bool(period_col and len(periods) > 1)

    period_summary: list[dict[str, Any]] = []
    for i, p in enumerate(periods):
        cur = period_agg[p]
        prev_spend = period_agg[periods[i - 1]]["spend"] if i > 0 else 0.0
        mom_pct = ((cur["spend"] - prev_spend) / prev_spend * 100.0) if i > 0 and prev_spend > 0 else None
        period_summary.append(
            {
                "period": p,
                "spend": cur["spend"],
                "count": int(cur["count"]),
                "qty": cur["qty"],
                "avg_unit_price": cur["price_sum"] / cur["count"] if cur["count"] > 0 else 0.0,
                "mom_pct": mom_pct,
            }
        )

    item_metrics: list[dict[str, Any]] = []
    for rec in item_agg.values():
        active_p = [p for p in periods if p in rec["by_period"]]
        first_p = active_p[0] if active_p else None
        last_p = active_p[-1] if active_p else None
        first_price = (rec["by_period"][first_p]["price_sum"] / rec["by_period"][first_p]["n"]) if first_p else 0.0
        last_price = (rec["by_period"][last_p]["price_sum"] / rec["by_period"][last_p]["n"]) if last_p else 0.0
        price_change_pct = ((last_price - first_price) / first_price * 100.0) if len(active_p) >= 2 and first_price > 0 else 0.0
        item_metrics.append(
            {
                **rec,
                "active_periods": len(active_p),
                "first_period": first_p,
                "last_period": last_p,
                "first_price": first_price,
                "last_price": last_price,
                "price_change_pct": price_change_pct,
                "share_pct": (rec["total_spend"] / grand_total * 100.0) if grand_total > 0 else 0.0,
            }
        )

    item_metrics.sort(key=lambda x: x["total_spend"], reverse=True)
    recurring = [i for i in item_metrics if i["active_periods"] >= 2 and i["first_price"] > 0]
    core_inflation_pct = sum(i["price_change_pct"] for i in recurring) / len(recurring) if recurring else 0.0

    inflation_leaders = (
        sorted(recurring, key=lambda x: x["price_change_pct"], reverse=True)[:7]
        if has_multi_period and recurring
        else sorted(item_metrics, key=lambda x: x["last_price"], reverse=True)[:7]
    )

    sorted_periods = sorted(period_summary, key=lambda x: x["spend"], reverse=True)
    peak_period = sorted_periods[0] if sorted_periods else {"period": "-", "spend": 0.0}
    low_period = sorted_periods[-1] if sorted_periods else {"period": "-", "spend": 0.0}
    peak_low_diff_pct = ((peak_period["spend"] - low_period["spend"]) / low_period["spend"] * 100.0) if low_period["spend"] > 0 else 0.0

    audit_alerts: list[dict[str, str]] = []
    if has_multi_period:
        for it in item_metrics:
            if it["price_change_pct"] >= 8.0:
                audit_alerts.append(
                    {
                        "type": "PRICE SPIKE",
                        "type_kn": "ಬೆಲೆ ಏರಿಕೆ",
                        "item": it["item"],
                        "msg": f"+{it['price_change_pct']:.1f}% unit price increase ({it['first_period']} -> {it['last_period']})",
                        "msg_kn": f"{it['first_period']} ರಿಂದ {it['last_period']} ಗೆ ಘಟಕ ಬೆಲೆ +{it['price_change_pct']:.1f}% ಏರಿಕೆ",
                    }
                )
            elif it["price_change_pct"] <= -8.0:
                audit_alerts.append(
                    {
                        "type": "PRICE DROP",
                        "type_kn": "ಬೆಲೆ ಇಳಿಕೆ",
                        "item": it["item"],
                        "msg": f"{it['price_change_pct']:.1f}% unit price drop ({it['first_period']} -> {it['last_period']})",
                        "msg_kn": f"{it['first_period']} ರಿಂದ {it['last_period']} ಗೆ ಬೆಲೆ {it['price_change_pct']:.1f}% ಇಳಿಕೆ",
                    }
                )
            elif it["active_periods"] == 1:
                audit_alerts.append(
                    {
                        "type": "SINGLE PERIOD",
                        "type_kn": "ಒಂದೇ ಅವಧಿ",
                        "item": it["item"],
                        "msg": f"Appeared only in {it['first_period']} ({it['share_pct']:.1f}% share)",
                        "msg_kn": f"ಕೇವಲ {it['first_period']} ಅವಧಿಯಲ್ಲಿ ಮಾತ್ರ ({it['share_pct']:.1f}% ಪಾಲು)",
                    }
                )

    return {
        "has_multi_period": has_multi_period,
        "periods": periods,
        "period_summary": period_summary,
        "item_metrics": item_metrics,
        "recurring_count": len(recurring),
        "core_inflation_pct": core_inflation_pct,
        "inflation_leaders": inflation_leaders,
        "peak_period": peak_period,
        "low_period": low_period,
        "peak_low_diff_pct": peak_low_diff_pct,
        "grand_total": grand_total,
        "total_qty": total_qty,
        "total_col": total_col or active_metric or "Total",
        "qty_col": qty_col,
        "audit_alerts": audit_alerts[:10],
    }


def _build_bar_chart_drawing(
    items: list[dict[str, Any]],
    title: str,
    bar_color: colors.Color,
    width: float = 87 * mm,
    height: float = 52 * mm,
) -> Drawing | None:
    """Create a framed ReportLab vector VerticalBarChart."""
    subset = items[:6]
    if not subset:
        return None
    values = [max(0.0, float(it.get("value") or 0.0)) for it in subset]
    labels = [_safe_text(it.get("name") or it.get("full_name") or "", 10) for it in subset]

    drawing = Drawing(width, height)
    drawing.add(Rect(0, 0, width, height, fillColor=colors.white, strokeColor=SLATE_BORDER, strokeWidth=0.6, rx=4, ry=4))
    drawing.add(String(8, height - 13, title, fontName="Helvetica-Bold", fontSize=8.5, fillColor=EMERALD_DARK))

    bc = VerticalBarChart()
    bc.x = 30
    bc.y = 18
    bc.height = height - 38
    bc.width = width - 40
    bc.data = [values]
    bc.strokeColor = colors.HexColor("#E2E8F0")
    bc.fillColor = CREAM_ALT
    bc.valueAxis.valueMin = 0
    max_v = max(values) if values else 1
    bc.valueAxis.valueMax = max_v * 1.18 if max_v > 0 else 10
    bc.valueAxis.labels.fontSize = 6.5
    bc.valueAxis.labels.fillColor = TEXT_MUTED
    bc.categoryAxis.categoryNames = labels
    bc.categoryAxis.labels.fontSize = 6.2
    bc.categoryAxis.labels.fillColor = TEXT_DARK
    bc.bars[0].fillColor = bar_color
    bc.bars[0].strokeColor = bar_color
    drawing.add(bc)
    return drawing


def _build_period_trend_drawing(
    period_summary: list[dict[str, Any]],
    title: str,
    width: float = 87 * mm,
    height: float = 54 * mm,
) -> Drawing | None:
    """Create a vector bar chart for Period-by-Period Spend Trend."""
    subset = period_summary[:8]
    if not subset:
        return None
    values = [max(0.0, float(p["spend"])) for p in subset]
    labels = [_safe_text(p["period"], 9) for p in subset]

    drawing = Drawing(width, height)
    drawing.add(Rect(0, 0, width, height, fillColor=colors.white, strokeColor=SLATE_BORDER, strokeWidth=0.6, rx=4, ry=4))
    drawing.add(String(8, height - 13, title, fontName="Helvetica-Bold", fontSize=8.5, fillColor=EMERALD_DARK))

    bc = VerticalBarChart()
    bc.x = 30
    bc.y = 18
    bc.height = height - 38
    bc.width = width - 40
    bc.data = [values]
    bc.strokeColor = colors.HexColor("#E2E8F0")
    bc.fillColor = CREAM_ALT
    bc.valueAxis.valueMin = 0
    max_v = max(values) if values else 1
    bc.valueAxis.valueMax = max_v * 1.18 if max_v > 0 else 10
    bc.valueAxis.labels.fontSize = 6.5
    bc.valueAxis.labels.fillColor = TEXT_MUTED
    bc.categoryAxis.categoryNames = labels
    bc.categoryAxis.labels.fontSize = 6.5
    bc.categoryAxis.labels.fillColor = TEXT_DARK
    bc.bars[0].fillColor = EMERALD_DARK
    bc.bars[0].strokeColor = EMERALD_DARK
    drawing.add(bc)
    return drawing


def _build_share_pie_drawing(
    top_items: list[dict[str, Any]],
    title: str,
    width: float = 87 * mm,
    height: float = 54 * mm,
) -> Drawing | None:
    """Create a framed vector Pie chart with legend for Spend Share."""
    subset = [it for it in top_items[:5] if float(it.get("value") or 0) > 0]
    if not subset:
        return None
    values = [float(it["value"]) for it in subset]
    names = [f"{_safe_text(it.get('name') or it.get('full_name'), 14)} ({it.get('percent', 0)}%)" for it in subset]

    drawing = Drawing(width, height)
    drawing.add(Rect(0, 0, width, height, fillColor=colors.white, strokeColor=SLATE_BORDER, strokeWidth=0.6, rx=4, ry=4))
    drawing.add(String(8, height - 13, title, fontName="Helvetica-Bold", fontSize=8.5, fillColor=EMERALD_DARK))

    pie = Pie()
    pie.x = 14
    pie.y = 14
    pie.width = 92
    pie.height = 92
    pie.data = values
    pie.sideLabels = 0
    pie.slices.strokeWidth = 0.5
    pie.slices.strokeColor = colors.white
    for idx in range(len(subset)):
        pie.slices[idx].fillColor = CHART_PALETTE[idx % len(CHART_PALETTE)]
    drawing.add(pie)

    legend = Legend()
    legend.x = 116
    legend.y = height - 28
    legend.dx = 7
    legend.dy = 7
    legend.fontName = "Helvetica"
    legend.fontSize = 6.5
    legend.deltay = 12
    legend.columnMaximum = 6
    legend.colorNamePairs = [(CHART_PALETTE[i % len(CHART_PALETTE)], names[i]) for i in range(len(subset))]
    drawing.add(legend)
    return drawing


def _build_inflation_hbar_drawing(
    leaders: list[dict[str, Any]],
    has_multi_period: bool,
    title: str,
    width: float = 178 * mm,
    height: float = 52 * mm,
) -> Drawing | None:
    """Create a horizontal bar chart showing Price Inflation % or Top Unit Prices."""
    subset = leaders[:6]
    if not subset:
        return None
    values = [float(it["price_change_pct"] if has_multi_period else it["last_price"]) for it in subset]
    labels = [_safe_text(it["item"], 20) for it in subset]

    drawing = Drawing(width, height)
    drawing.add(Rect(0, 0, width, height, fillColor=colors.white, strokeColor=SLATE_BORDER, strokeWidth=0.6, rx=4, ry=4))
    drawing.add(String(8, height - 13, title, fontName="Helvetica-Bold", fontSize=9, fillColor=EMERALD_DARK))

    hbc = HorizontalBarChart()
    hbc.x = 95
    hbc.y = 14
    hbc.height = height - 34
    hbc.width = width - 115
    hbc.strokeColor = colors.HexColor("#E2E8F0")
    hbc.fillColor = CREAM_ALT
    min_v = min(0.0, min(values))
    max_v = max(0.0, max(values))
    hbc.valueAxis.valueMin = min_v * 1.15 if min_v < 0 else 0
    hbc.valueAxis.valueMax = max_v * 1.18 if max_v > 0 else 10
    hbc.valueAxis.labels.fontSize = 7
    hbc.valueAxis.labels.fillColor = TEXT_MUTED
    hbc.categoryAxis.categoryNames = list(reversed(labels))
    hbc.data = [list(reversed(values))]
    hbc.categoryAxis.labels.fontSize = 7
    hbc.categoryAxis.labels.fillColor = TEXT_DARK
    hbc.bars[0].fillColor = AMBER_ACCENT if has_multi_period else SKY_ACCENT
    hbc.bars[0].strokeColor = hbc.bars[0].fillColor
    drawing.add(hbc)
    return drawing


def _draw_page_chrome(canvas: Any, doc: Any) -> None:
    """Draw clean executive header rule on subsequent pages and footer with page number."""
    canvas.saveState()
    page_w, page_h = A4
    if doc.page > 1:
        canvas.setStrokeColor(EMERALD_MID)
        canvas.setLineWidth(1.2)
        canvas.line(16 * mm, page_h - 10 * mm, page_w - 16 * mm, page_h - 10 * mm)
        canvas.setFont("Helvetica-Bold", 7.5)
        canvas.setFillColor(EMERALD_DARK)
        canvas.drawString(16 * mm, page_h - 8.5 * mm, "SheetMind-AI Executive Analytics Report")

    canvas.setStrokeColor(SLATE_BORDER)
    canvas.setLineWidth(0.5)
    canvas.line(16 * mm, 11 * mm, page_w - 16 * mm, 11 * mm)
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(TEXT_MUTED)
    canvas.drawString(16 * mm, 7 * mm, "SheetMind-AI  |  Smart Shopkeeper Business Intelligence")
    canvas.drawRightString(page_w - 16 * mm, 7 * mm, f"Page {doc.page}")
    canvas.restoreState()


def _lbl(report_lang: str, en: str, kn: str) -> str:
    """Pick English, Kannada, or Bilingual label based on report_lang."""
    if report_lang == "kn":
        return kn
    if report_lang == "bilingual":
        return f"{en} / {kn}"
    return en


def generate_pdf_report(
    filename: str,
    shop_name: str,
    df: pd.DataFrame,
    active_metric: str | None,
    numeric_totals: dict[str, dict[str, float]],
    top_items: list[dict[str, Any]],
    low_items: list[dict[str, Any]] | None = None,
    bilingual: bool = True,
    active_category: str | None = None,
    report_lang: str = "en",
) -> bytes:
    """Build a multi-section visualized executive PDF analytics report in English, Kannada, or Bilingual."""
    rlang = report_lang if report_lang in ("en", "kn", "bilingual") else ("bilingual" if bilingual else "en")

    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=16 * mm,
        rightMargin=16 * mm,
        topMargin=14 * mm,
        bottomMargin=15 * mm,
        title=f"SheetMind-AI Report - {filename}",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "SMTitle",
        parent=styles["Heading1"],
        fontSize=15,
        leading=19,
        textColor=colors.white,
        spaceAfter=2,
    )
    sub_style = ParagraphStyle(
        "SMSub",
        parent=styles["Normal"],
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor("#D1FAE5"),
    )
    section_style = ParagraphStyle(
        "SMSection",
        parent=styles["Heading2"],
        fontSize=10.5,
        leading=14,
        textColor=EMERALD_DARK,
        spaceBefore=8,
        spaceAfter=4,
    )
    body_style = ParagraphStyle(
        "SMBody",
        parent=styles["Normal"],
        fontSize=8.6,
        leading=12.6,
        textColor=TEXT_DARK,
    )
    kpi_hdr_style = ParagraphStyle(
        "SMKpiHdr",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=7.5,
        leading=10.5,
        textColor=TEXT_MUTED,
    )
    kpi_val_style = ParagraphStyle(
        "SMKpiVal",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9.0,
        leading=12.0,
        textColor=EMERALD_DARK,
    )
    tbl_hdr_white = ParagraphStyle(
        "SMTblHdrW",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=7.6,
        leading=10.5,
        textColor=colors.white,
    )
    tbl_hdr_dark = ParagraphStyle(
        "SMTblHdrD",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=7.6,
        leading=10.5,
        textColor=EMERALD_DARK,
    )
    tbl_cell = ParagraphStyle(
        "SMTblCell",
        parent=styles["Normal"],
        fontSize=7.8,
        leading=10.5,
        textColor=TEXT_DARK,
    )

    elements: list[Any] = []
    now_str = datetime.now().strftime("%d %b %Y, %I:%M %p")
    deep = _compute_deep_analytics(df, active_metric=active_metric, active_category=active_category)

    # Prefer financial spend metric over Qty for executive dashboard analytics
    fin_metric = active_metric if is_currency_metric(active_metric) else deep["total_col"]
    is_curr = is_currency_metric(fin_metric)

    # Build spend-ranked top & low lists from deep analytics if active_metric was Qty
    spend_top_items = (
        [
            {
                "name": it["item"][:18],
                "full_name": it["item"],
                "value": round(it["total_spend"], 2),
                "percent": round(it["share_pct"], 1),
                "count": it["occurrences"],
            }
            for it in deep["item_metrics"][:10]
        ]
        if (not is_currency_metric(active_metric) and deep["item_metrics"])
        else (top_items or [])
    )
    spend_low_items = (
        [
            {
                "name": it["item"][:18],
                "full_name": it["item"],
                "value": round(it["total_spend"], 2),
                "percent": round(it["share_pct"], 1),
                "count": it["occurrences"],
            }
            for it in sorted(deep["item_metrics"], key=lambda x: x["total_spend"])[:8]
        ]
        if (not is_currency_metric(active_metric) and deep["item_metrics"])
        else (low_items or [])
    )

    # 1. Executive Header Banner
    banner_title = _lbl(
        rlang,
        "SheetMind-AI Executive Analytics Report",
        "SheetMind-AI ವ್ಯಾಪಾರ ವಿಶ್ಲೇಷಣಾ ವರದಿ",
    )
    banner_sub = _lbl(
        rlang,
        f"Shop: {shop_name}  |  File: {filename}  |  Generated: {now_str}",
        f"ಅಂಗಡಿ: {shop_name}  |  ಫೈಲ್: {filename}  |  ದಿನಾಂಕ: {now_str}",
    )
    banner = Table(
        [
            [_flow_text(banner_title, title_style, 170 * mm)],
            [_flow_text(banner_sub, sub_style, 170 * mm)],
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

    # 2. Executive KPI Scorecard (2-tier detailed financial + analytical grid)
    stats = numeric_totals.get(fin_metric or "", {})
    total_val = float(deep["grand_total"] if deep["grand_total"] > 0 else stats.get("sum", 0.0))
    period_avg = total_val / max(len(deep["periods"]), 1)
    rows_count = int(df.shape[0])
    top1 = spend_top_items[0] if spend_top_items else None
    low1 = spend_low_items[0] if spend_low_items else None
    top1_text = f"{str(top1['full_name'])[:20]} ({top1['percent']}%)" if top1 else "-"

    kpi_rows = [
        [
            _flow_text(_lbl(rlang, f"Total ({fin_metric})", f"ಒಟ್ಟು ವೆಚ್ಚ ({fin_metric})"), kpi_hdr_style, 41 * mm),
            _flow_text(_lbl(rlang, "Period Average", "ಅವಧಿ ಸರಾಸರಿ"), kpi_hdr_style, 39 * mm),
            _flow_text(_lbl(rlang, "Peak / Low Period", "ಗರಿಷ್ಠ / ಕನಿಷ್ಠ ಅವಧಿ"), kpi_hdr_style, 41 * mm),
            _flow_text(_lbl(rlang, "Top Driver", "ಅಗ್ರ ವಸ್ತು"), kpi_hdr_style, 43 * mm),
        ],
        [
            _flow_text(_fmt_metric(total_val, is_curr, 2), kpi_val_style, 41 * mm),
            _flow_text(_fmt_metric(period_avg, is_curr, 2), kpi_val_style, 39 * mm),
            _flow_text(
                f"{deep['peak_period']['period']} / {deep['low_period']['period']}"
                if deep["has_multi_period"]
                else f"{_fmt_metric(float(stats.get('max', 0)), is_curr, 0)} / {_fmt_metric(float(stats.get('min', 0)), is_curr, 0)}",
                kpi_val_style,
                41 * mm,
            ),
            _flow_text(top1_text, kpi_val_style, 43 * mm),
        ],
        [
            _flow_text(_lbl(rlang, "Periods & Rows", "ಅವಧಿ ಮತ್ತು ದಾಖಲೆಗಳು"), kpi_hdr_style, 41 * mm),
            _flow_text(_lbl(rlang, "Core Price Inflation", "ಸರಾಸರಿ ಬೆಲೆ ಏರಿಕೆ"), kpi_hdr_style, 39 * mm),
            _flow_text(_lbl(rlang, "Total Quantity", "ಒಟ್ಟು ಪ್ರಮಾಣ"), kpi_hdr_style, 41 * mm),
            _flow_text(_lbl(rlang, "Recurring Items", "ಪುನರಾವರ್ತಿತ ವಸ್ತುಗಳು"), kpi_hdr_style, 43 * mm),
        ],
        [
            _flow_text(f"{len(deep['periods'])} ({rows_count} rows)", kpi_val_style, 41 * mm),
            _flow_text(f"{deep['core_inflation_pct']:+.1f}%" if deep["has_multi_period"] else "-", kpi_val_style, 39 * mm),
            _flow_text(f"{deep['total_qty']:,.0f} units", kpi_val_style, 41 * mm),
            _flow_text(f"{deep['recurring_count']} / {len(deep['item_metrics'])}", kpi_val_style, 43 * mm),
        ],
    ]

    kpi_table = Table(kpi_rows, colWidths=[44.5 * mm, 42 * mm, 44.5 * mm, 47 * mm])
    kpi_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), CREAM_BG),
                ("BACKGROUND", (0, 1), (-1, 1), colors.white),
                ("BACKGROUND", (0, 2), (-1, 2), EMERALD_LIGHT),
                ("BACKGROUND", (0, 3), (-1, 3), colors.white),
                ("BOX", (0, 0), (-1, -1), 0.75, AMBER_BORDER),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, AMBER_BORDER),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(kpi_table)
    elements.append(Spacer(1, 8))

    # 3. AI Business Overview & Suggestions
    top3_share = sum(float(i.get("percent") or 0) for i in spend_top_items[:3])
    top_name = str(top1["full_name"])[:28] if top1 else "N/A"
    low_name = str(low1["full_name"])[:28] if low1 else "N/A"

    en_lines = [
        f"1. Executive Summary: Across {rows_count} records ({len(deep['periods'])} period(s)), total {fin_metric} reached {_fmt_metric(total_val, is_curr, 2)} with a period average of {_fmt_metric(period_avg, is_curr, 2)}.",
        f"2. Spend Concentration: {top_name} leads ({top1['percent'] if top1 else 0}% share), while Top 3 items drive {top3_share:.1f}% of total spend.",
    ]
    kn_lines = [
        f"1. ಸಾರಾಂಶ: ಒಟ್ಟು {rows_count} ದಾಖಲೆಗಳಲ್ಲಿ ({len(deep['periods'])} ಅವಧಿ), ಒಟ್ಟು {fin_metric} {_fmt_metric(total_val, is_curr, 2)} ಹಾಗೂ ಅವಧಿ ಸರಾಸರಿ {_fmt_metric(period_avg, is_curr, 2)} ಆಗಿದೆ.",
        f"2. ಪ್ರಮುಖ ವಸ್ತುಗಳು: {top_name} ({top1['percent'] if top1 else 0}%) ಮುಂಚೂಣಿಯಲ್ಲಿದೆ, ಹಾಗೂ ಟಾಪ್ 3 ವಸ್ತುಗಳು {top3_share:.1f}% ಪಾಲು ಹೊಂದಿವೆ.",
    ]

    if deep["has_multi_period"]:
        top_inf = deep["inflation_leaders"][0] if deep["inflation_leaders"] else None
        inf_str = f"{top_inf['item']} ({top_inf['price_change_pct']:+.1f}%)" if top_inf else "N/A"
        en_lines.append(
            f"3. Period & Price Audit: Peak period was {deep['peak_period']['period']} ({_fmt_metric(deep['peak_period']['spend'], is_curr, 2)}, +{deep['peak_low_diff_pct']:.1f}% above {deep['low_period']['period']}). Avg core price inflation is {deep['core_inflation_pct']:+.1f}%, led by {inf_str}."
        )
        kn_lines.append(
            f"3. ಅವಧಿ ಮತ್ತು ಬೆಲೆ ಆಡಿಟ್: ಗರಿಷ್ಠ ಅವಧಿ {deep['peak_period']['period']} ({_fmt_metric(deep['peak_period']['spend'], is_curr, 2)}). ಸರಾಸರಿ ಬೆಲೆ ಏರಿಕೆ {deep['core_inflation_pct']:+.1f}% ({inf_str})."
        )
    else:
        en_lines.append(
            f"3. Slow-Moving Watchlist: {low_name} recorded the lowest spend ({_fmt_metric(float(low1.get('value', 0)), is_curr, 0) if low1 else '-'}). Consider combo offers or adjusting reorder levels."
        )
        kn_lines.append(
            f"3. ಕಡಿಮೆ ಮಾರಾಟದ ವಸ್ತು: {low_name} ({_fmt_metric(float(low1.get('value', 0)), is_curr, 0) if low1 else '-'}) ಕಡಿಮೆ ಮಾರಾಟ ಕಂಡಿದೆ. ಕಾಂಬೊ ಆಫರ್ ಪರಿಗಣಿಸಿ."
        )

    en_lines.append("4. Actionable Tips: Keep top-3 fast-moving items stocked, negotiate supplier rates on high-inflation items, and monitor monthly bills via SheetMind-AI.")
    kn_lines.append("4. ವ್ಯಾಪಾರ ಸಲಹೆಗಳು: ಟಾಪ್-3 ವೇಗವಾಗಿ ಮಾರಾಟವಾಗುವ ವಸ್ತುಗಳ ಸ್ಟಾಕ್ ಕಾಪಾಡಿ ಮತ್ತು ಹೆಚ್ಚಿನ ಬೆಲೆ ಏರಿಕೆಯ ವಸ್ತುಗಳ ಖರೀದಿ ದರ ಪರಿಶೀಲಿಸಿ.")

    if rlang == "kn":
        overview_text = "\n".join(kn_lines)
    elif rlang == "bilingual":
        overview_text = "\n".join(en_lines + [""] + kn_lines)
    else:
        overview_text = "\n".join(en_lines)

    ai_box = Table([[_flow_text(overview_text, body_style, 170 * mm)]], colWidths=[178 * mm])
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
    elements.append(_flow_text(_lbl(rlang, "AI Executive Overview & Actionable Insights", "AI ವ್ಯಾಪಾರ ಸಾರಾಂಶ ಮತ್ತು ಸಲಹೆಗಳು"), section_style, 176 * mm))
    elements.append(Spacer(1, 2))
    elements.append(ai_box)
    elements.append(Spacer(1, 8))

    # 4. Visualized Charts Row 1: Period Trend + Share Pie
    elements.append(CondPageBreak(65 * mm))
    elements.append(_flow_text(_lbl(rlang, "Visual Analytics Dashboard", "ದೃಶ್ಯ ವಿಶ್ಲೇಷಣಾ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್"), section_style, 176 * mm))
    elements.append(Spacer(1, 3))
    left_chart_1 = (
        _build_period_trend_drawing(deep["period_summary"], "Period-by-Period Spend Trend")
        if deep["has_multi_period"]
        else _build_bar_chart_drawing(spend_top_items, f"Top Performing ({_safe_text(fin_metric, 14)})", EMERALD_MID)
    )
    right_chart_1 = _build_share_pie_drawing(spend_top_items, "Top Share Distribution (%)")
    if left_chart_1 and right_chart_1:
        chart_row_1 = Table([[left_chart_1, right_chart_1]], colWidths=[89 * mm, 89 * mm])
        chart_row_1.setStyle(TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0), ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0)]))
        elements.append(chart_row_1)
        elements.append(Spacer(1, 6))
    elif left_chart_1:
        elements.append(left_chart_1)
        elements.append(Spacer(1, 6))

    # 5. Visualized Charts Row 2: Top Selling vs Slow-Moving
    top_bar = _build_bar_chart_drawing(spend_top_items, f"Top Spend Items ({_safe_text(fin_metric, 12)})", EMERALD_MID)
    low_bar = _build_bar_chart_drawing(spend_low_items, "Slow-Moving / Least Spend Items", AMBER_ACCENT)
    if top_bar and low_bar:
        chart_row_2 = Table([[top_bar, low_bar]], colWidths=[89 * mm, 89 * mm])
        chart_row_2.setStyle(TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0), ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0)]))
        elements.append(chart_row_2)
        elements.append(Spacer(1, 6))
    elif top_bar:
        elements.append(top_bar)
        elements.append(Spacer(1, 6))

    # 6. Price Inflation Leaderboard Chart
    if deep["inflation_leaders"]:
        elements.append(CondPageBreak(58 * mm))
        inf_title = (
            "Price Inflation Leaderboard (% Change Across Periods)"
            if deep["has_multi_period"]
            else f"Highest Unit Price Items ({_safe_text(fin_metric, 16)})"
        )
        inf_chart = _build_inflation_hbar_drawing(deep["inflation_leaders"], deep["has_multi_period"], inf_title)
        if inf_chart:
            elements.append(inf_chart)
            elements.append(Spacer(1, 8))

    # 7. Period Reconciliation Summary, Audit Signals & Master Item Matrix
    if deep["has_multi_period"]:
        elements.append(CondPageBreak(50 * mm))
        elements.append(_flow_text(_lbl(rlang, "Period Reconciliation & Price Audit", "ಅವಧಿವಾರು ಲೆಕ್ಕಪತ್ರ ಮತ್ತು ಬೆಲೆ ಆಡಿಟ್"), section_style, 176 * mm))
        elements.append(Spacer(1, 3))
        p_rows = [
            [
                _flow_text(_lbl(rlang, "Period", "ಅವಧಿ"), tbl_hdr_white, 34 * mm),
                _flow_text(_lbl(rlang, "Rows", "ಸಾಲುಗಳು"), tbl_hdr_white, 18 * mm),
                _flow_text(_lbl(rlang, "Qty", "ಪ್ರಮಾಣ"), tbl_hdr_white, 22 * mm),
                _flow_text(_lbl(rlang, "Avg Price", "ಸರಾಸರಿ ಬೆಲೆ"), tbl_hdr_white, 32 * mm),
                _flow_text(_lbl(rlang, "Total", "ಒಟ್ಟು"), tbl_hdr_white, 34 * mm),
                _flow_text(_lbl(rlang, "MoM %", "ಬದಲಾವಣೆ"), tbl_hdr_white, 24 * mm),
            ]
        ]
        for ps in deep["period_summary"]:
            mom_str = f"{ps['mom_pct']:+.1f}%" if ps["mom_pct"] is not None else "-"
            p_rows.append(
                [
                    _flow_text(ps["period"], tbl_cell, 34 * mm),
                    str(ps["count"]),
                    f"{ps['qty']:,.1f}",
                    _fmt_metric(ps["avg_unit_price"], is_curr, 2),
                    _fmt_metric(ps["spend"], is_curr, 2),
                    mom_str,
                ]
            )
        t_period = Table(p_rows, colWidths=[38 * mm, 20 * mm, 24 * mm, 34 * mm, 36 * mm, 26 * mm])
        t_period.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), EMERALD_DARK),
                    ("FONTSIZE", (0, 0), (-1, -1), 8.0),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM_ALT]),
                    ("GRID", (0, 0), (-1, -1), 0.4, SLATE_BORDER),
                    ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
                    ("ALIGN", (1, 1), (-1, -1), "RIGHT"),
                ]
            )
        )
        elements.append(t_period)
        elements.append(Spacer(1, 6))

        if deep["audit_alerts"]:
            alert_rows = [
                [
                    _flow_text(_lbl(rlang, "Signal", "ಸೂಚನೆ"), tbl_hdr_dark, 28 * mm),
                    _flow_text(_lbl(rlang, "Item", "ವಸ್ತು"), tbl_hdr_dark, 46 * mm),
                    _flow_text(_lbl(rlang, "Observation", "ವಿವರ"), tbl_hdr_dark, 96 * mm),
                ]
            ]
            for al in deep["audit_alerts"]:
                sig = al["type_kn"] if rlang == "kn" else al["type"]
                msg = al["msg_kn"] if rlang == "kn" else al["msg"]
                alert_rows.append(
                    [
                        _flow_text(sig, tbl_cell, 28 * mm),
                        _flow_text(al["item"], tbl_cell, 46 * mm),
                        _flow_text(msg, tbl_cell, 96 * mm),
                    ]
                )
            t_alerts = Table(alert_rows, colWidths=[30 * mm, 48 * mm, 100 * mm])
            t_alerts.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), AMBER_BRIGHT),
                        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM_ALT]),
                        ("GRID", (0, 0), (-1, -1), 0.4, AMBER_BORDER),
                        ("TOPPADDING", (0, 0), (-1, -1), 4),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                    ]
                )
            )
            elements.append(t_alerts)
            elements.append(Spacer(1, 8))

        # Master Item Comparison Matrix (up to 25 items)
        matrix_periods = deep["periods"][:4]
        elements.append(CondPageBreak(55 * mm))
        elements.append(_flow_text(_lbl(rlang, "Master Item Comparison Matrix", "ಸಂಪೂರ್ಣ ವಸ್ತುಗಳ ಹೋಲಿಕೆ ಕೋಷ್ಟಕ"), section_style, 176 * mm))
        elements.append(Spacer(1, 3))
        m_header = (
            [_flow_text(_lbl(rlang, "Item Name", "ವಸ್ತುವಿನ ಹೆಸರು"), tbl_hdr_white, 42 * mm)]
            + [_flow_text(p, tbl_hdr_white, 20 * mm) for p in matrix_periods]
            + [
                _flow_text(_lbl(rlang, "Total", "ಒಟ್ಟು"), tbl_hdr_white, 22 * mm),
                _flow_text(_lbl(rlang, "Share", "ಪಾಲು"), tbl_hdr_white, 14 * mm),
                Paragraph("Delta %", tbl_hdr_white),
            ]
        )
        m_rows = [m_header]
        for it in deep["item_metrics"][:25]:
            m_row: list[Any] = [_flow_text(it["item"], tbl_cell, 42 * mm)]
            for p in matrix_periods:
                slot = it["by_period"].get(p)
                m_row.append(_fmt_metric(slot["spend"], is_curr, 0) if slot else "-")
            m_row.append(_fmt_metric(it["total_spend"], is_curr, 0))
            m_row.append(f"{it['share_pct']:.1f}%")
            m_row.append(f"{it['price_change_pct']:+.1f}%" if it["active_periods"] >= 2 else "-")
            m_rows.append(m_row)

        p_w = (178 * mm - 44 * mm - 24 * mm - 16 * mm - 18 * mm) / max(len(matrix_periods), 1)
        m_widths = [44 * mm] + [p_w] * len(matrix_periods) + [24 * mm, 16 * mm, 18 * mm]
        t_matrix = Table(m_rows, colWidths=m_widths)
        t_matrix.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), EMERALD_MID),
                    ("FONTSIZE", (0, 0), (-1, -1), 7.6),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM_ALT]),
                    ("GRID", (0, 0), (-1, -1), 0.35, SLATE_BORDER),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                    ("ALIGN", (1, 1), (-1, -1), "RIGHT"),
                ]
            )
        )
        elements.append(t_matrix)
        elements.append(Spacer(1, 8))

    # 8. Top Items Table
    if spend_top_items:
        elements.append(CondPageBreak(45 * mm))
        elements.append(_flow_text(_lbl(rlang, f"Top Selling Items ({fin_metric})", f"ಹೆಚ್ಚು ಮಾರಾಟವಾದ ವಸ್ತುಗಳು ({fin_metric})"), section_style, 176 * mm))
        elements.append(Spacer(1, 3))
        item_rows = [
            [
                Paragraph("#", tbl_hdr_white),
                _flow_text(_lbl(rlang, "Item / Category", "ವಸ್ತು / ವಿಭಾಗ"), tbl_hdr_white, 78 * mm),
                _flow_text(_lbl(rlang, "Value", "ಮೌಲ್ಯ"), tbl_hdr_white, 34 * mm),
                _flow_text(_lbl(rlang, "Share", "ಪಾಲು"), tbl_hdr_white, 22 * mm),
                _flow_text(_lbl(rlang, "Records", "ದಾಖಲೆಗಳು"), tbl_hdr_white, 22 * mm),
            ]
        ]
        for idx, it in enumerate(spend_top_items[:10], start=1):
            item_rows.append(
                [
                    str(idx),
                    _flow_text(it.get("full_name") or it.get("name"), tbl_cell, 78 * mm),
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
                    ("FONTSIZE", (0, 0), (-1, -1), 8.2),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM_ALT]),
                    ("GRID", (0, 0), (-1, -1), 0.4, SLATE_BORDER),
                    ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
                    ("ALIGN", (2, 1), (-1, -1), "RIGHT"),
                ]
            )
        )
        elements.append(t_items)
        elements.append(Spacer(1, 6))

    # 9. Least Selling Table
    if spend_low_items:
        elements.append(CondPageBreak(42 * mm))
        elements.append(_flow_text(_lbl(rlang, f"Least Selling Items ({fin_metric})", f"ಕಡಿಮೆ ಮಾರಾಟವಾದ ವಸ್ತುಗಳು ({fin_metric})"), section_style, 176 * mm))
        elements.append(Spacer(1, 3))
        low_rows = [
            [
                Paragraph("#", tbl_hdr_dark),
                _flow_text(_lbl(rlang, "Item / Category", "ವಸ್ತು / ವಿಭಾಗ"), tbl_hdr_dark, 78 * mm),
                _flow_text(_lbl(rlang, "Value", "ಮೌಲ್ಯ"), tbl_hdr_dark, 34 * mm),
                _flow_text(_lbl(rlang, "Share", "ಪಾಲು"), tbl_hdr_dark, 22 * mm),
                _flow_text(_lbl(rlang, "Records", "ದಾಖಲೆಗಳು"), tbl_hdr_dark, 22 * mm),
            ]
        ]
        for idx, it in enumerate(spend_low_items[:8], start=1):
            low_rows.append(
                [
                    str(idx),
                    _flow_text(it.get("full_name") or it.get("name"), tbl_cell, 78 * mm),
                    _fmt_metric(float(it.get("value", 0)), is_curr, 2),
                    f"{it.get('percent', 0)}%",
                    str(it.get("count", "-")),
                ]
            )
        t_low = Table(low_rows, colWidths=[12 * mm, 82 * mm, 36 * mm, 24 * mm, 24 * mm])
        t_low.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), AMBER_BRIGHT),
                    ("FONTSIZE", (0, 0), (-1, -1), 8.2),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM_ALT]),
                    ("GRID", (0, 0), (-1, -1), 0.4, SLATE_BORDER),
                    ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
                    ("ALIGN", (2, 1), (-1, -1), "RIGHT"),
                ]
            )
        )
        elements.append(t_low)
        elements.append(Spacer(1, 6))

    # 10. Numeric Column Stats
    if numeric_totals:
        elements.append(CondPageBreak(40 * mm))
        elements.append(_flow_text(_lbl(rlang, "Numeric Column Summary", "ಸಂಖ್ಯಾ ಕಾಲಮ್ ಸಾರಾಂಶ"), section_style, 176 * mm))
        elements.append(Spacer(1, 3))
        stat_rows = [
            [
                _flow_text(_lbl(rlang, "Column", "ಕಾಲಮ್"), tbl_hdr_dark, 46 * mm),
                _flow_text(_lbl(rlang, "Sum", "ಒಟ್ಟು"), tbl_hdr_dark, 32 * mm),
                _flow_text(_lbl(rlang, "Average", "ಸರಾಸರಿ"), tbl_hdr_dark, 32 * mm),
                _flow_text(_lbl(rlang, "Min", "ಕನಿಷ್ಠ"), tbl_hdr_dark, 28 * mm),
                _flow_text(_lbl(rlang, "Max", "ಗರಿಷ್ಠ"), tbl_hdr_dark, 28 * mm),
            ]
        ]
        for col, st in list(numeric_totals.items())[:8]:
            col_curr = is_currency_metric(col)
            stat_rows.append(
                [
                    _flow_text(col, tbl_cell, 46 * mm),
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
                    ("FONTSIZE", (0, 0), (-1, -1), 8.2),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM_ALT]),
                    ("GRID", (0, 0), (-1, -1), 0.4, AMBER_BORDER),
                    ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
                    ("ALIGN", (1, 1), (-1, -1), "RIGHT"),
                ]
            )
        )
        elements.append(t_stats)
        elements.append(Spacer(1, 6))

    # 11. Sample Data Rows
    if not df.empty:
        elements.append(CondPageBreak(45 * mm))
        elements.append(_flow_text(_lbl(rlang, "Data Preview (First 20 Rows)", "ಡೇಟಾ ಪೂರ್ವವೀಕ್ಷಣೆ (ಮೊದಲ 20 ಸಾಲುಗಳು)"), section_style, 176 * mm))
        elements.append(Spacer(1, 3))
        preview_cols = [str(c) for c in df.columns[:6]]
        col_w = (178 * mm) / max(len(preview_cols), 1)
        data_rows = [[_flow_text(c, tbl_hdr_white, col_w - 4) for c in preview_cols]]
        for _, row in df.head(20).iterrows():
            data_rows.append([_flow_text(row.get(c, ""), tbl_cell, col_w - 4) for c in df.columns[:6]])
        t_data = Table(data_rows, colWidths=[col_w] * len(preview_cols))
        t_data.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), EMERALD_DARK),
                    ("FONTSIZE", (0, 0), (-1, -1), 7.5),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, CREAM_ALT]),
                    ("GRID", (0, 0), (-1, -1), 0.35, SLATE_BORDER),
                    ("TOPPADDING", (0, 0), (-1, -1), 3.8),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 3.8),
                ]
            )
        )
        elements.append(t_data)

    doc.build(elements, onFirstPage=_draw_page_chrome, onLaterPages=_draw_page_chrome)
    return buf.getvalue()
