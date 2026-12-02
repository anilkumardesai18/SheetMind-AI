import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Download,
  FileDown,
  FileSpreadsheet,
  Layers,
  Search,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import Layout from "../components/Layout";
import PdfLanguageModal from "../components/PdfLanguageModal";
import { API_URL, useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { useFiles } from "../hooks/useFiles";
import { formatMetricValue, isCurrencyMetric } from "../utils/formatters";

const PALETTE = [
  "#0B3D2E",
  "#0E5A3E",
  "#15803D",
  "#D97706",
  "#0284C7",
  "#7C3AED",
  "#DB2777",
  "#059669",
];

function toNum(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const cleaned = v.replace(/[₹$,%\s,]/g, "");
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function findColumn(columns, patterns, exclude = []) {
  const names = (columns || []).map((c) => (typeof c === "string" ? c : c.name)).filter(Boolean);
  for (const pat of patterns) {
    const match = names.find((n) => !exclude.includes(n) && pat.test(n));
    if (match) return match;
  }
  return null;
}

export default function DeepAnalytics() {
  const { session } = useAuth();
  const { lang, shopName, showToast, t } = useApp();
  const { files } = useFiles();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const paramFileId = searchParams.get("file") || "";
  const paramSheet = searchParams.get("sheet") || "";

  const selectedFile = useMemo(() => {
    if (!files.length) return null;
    if (paramFileId) {
      const found = files.find((f) => String(f.file_id) === String(paramFileId));
      if (found) return found;
    }
    return files[0];
  }, [files, paramFileId]);

  const activeFileId = selectedFile?.file_id || paramFileId;

  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retryTick, setRetryTick] = useState(0);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [pdfLangModalOpen, setPdfLangModalOpen] = useState(false);

  const [activeTab, setActiveTab] = useState("overview");
  const [periodFilter, setPeriodFilter] = useState("ALL");
  const [shareView, setShareView] = useState("share"); // 'share' | 'trend'
  const [selectedItemName, setSelectedItemName] = useState("");
  const [matrixSearch, setMatrixSearch] = useState("");
  const [matrixSort, setMatrixSort] = useState("spend_desc");

  useEffect(() => {
    if (!activeFileId || !session?.access_token) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    const sheetQuery = paramSheet ? `?sheet=${encodeURIComponent(paramSheet)}` : "";
    const url = `${API_URL}/files/${encodeURIComponent(activeFileId)}/details${sheetQuery}`;

    const loadDetails = async () => {
      let lastErr = null;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        if (cancelled) return;
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 25000);
        try {
          const res = await fetch(url, {
            headers: { Authorization: `Bearer ${session.access_token}` },
            signal: controller.signal,
          });
          clearTimeout(timer);
          if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            const err = new Error(body.detail || `Failed (${res.status})`);
            if (res.status >= 502 && res.status <= 504 && attempt < 2) {
              lastErr = err;
              await new Promise((r) => setTimeout(r, 2500));
              continue;
            }
            throw err;
          }
          const data = await res.json();
          if (!cancelled) {
            setDetails(data);
            setPeriodFilter("ALL");
            setSelectedItemName("");
          }
          return;
        } catch (err) {
          clearTimeout(timer);
          lastErr = err;
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 2500));
            continue;
          }
        }
      }
      if (!cancelled && lastErr) {
        setError(
          lastErr.name === "AbortError"
            ? "Server is waking up (timeout). Please click Retry."
            : lastErr.message || "Failed to load file details"
        );
      }
    };

    loadDetails().finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [activeFileId, paramSheet, session?.access_token, retryTick]);

  // Detect semantic columns from real dataset
  const schema = useMemo(() => {
    if (!details) return null;
    const cols = details.columns || [];
    const numCols = details.numeric_columns || [];
    const catCols = details.category_columns || [];

    const periodCol = findColumn(cols, [
      /^month$/i,
      /month/i,
      /period/i,
      /date/i,
      /week/i,
      /quarter/i,
    ]);
    const itemCol =
      findColumn(
        cols,
        [/^item(\s*name)?$/i, /product/i, /item/i, /description/i, /sku/i, /name/i],
        periodCol ? [periodCol] : []
      ) ||
      details.active_category ||
      catCols.find((c) => c !== periodCol) ||
      cols.find((c) => c.name !== periodCol)?.name ||
      null;

    const categoryCol = findColumn(
      cols,
      [/category/i, /group/i, /dept/i, /type/i, /section/i],
      [periodCol, itemCol].filter(Boolean)
    );

    const qtyCol = findColumn(numCols, [/^qty$/i, /quantity/i, /units/i, /count/i, /nos/i]);
    const totalCol =
      findColumn(numCols, [/^total$/i, /line.?total/i, /amount/i, /spend/i, /sales/i, /revenue/i]) ||
      details.active_metric ||
      numCols[0] ||
      null;
    const priceCol = findColumn(
      numCols,
      [/^price/i, /unit.?price/i, /rate/i, /unit.?cost/i, /mrp/i],
      totalCol && totalCol !== qtyCol ? [] : []
    );

    return {
      periodCol,
      itemCol,
      categoryCol,
      qtyCol,
      priceCol: priceCol || totalCol,
      totalCol: totalCol || priceCol,
      currency: isCurrencyMetric(totalCol || priceCol || "Spend"),
    };
  }, [details]);

  // Compute full analytics model from details.rows
  const analytics = useMemo(() => {
    if (!details || !schema || !Array.isArray(details.rows) || details.rows.length === 0) {
      return null;
    }
    const { periodCol, itemCol, categoryCol, qtyCol, priceCol, totalCol } = schema;
    const rawRows = details.rows;

    // Normalize rows
    const normalized = rawRows.map((r, idx) => {
      const period = periodCol ? String(r[periodCol] ?? "").trim() || "Unspecified" : "All Data";
      const item = itemCol ? String(r[itemCol] ?? "").trim() || `Row ${idx + 1}` : `Row ${idx + 1}`;
      const category = categoryCol ? String(r[categoryCol] ?? "").trim() || "General" : item;
      const qty = qtyCol ? Math.max(toNum(r[qtyCol]), 0) : 1;
      const rawTotal = totalCol ? toNum(r[totalCol]) : 0;
      const rawPrice = priceCol ? toNum(r[priceCol]) : rawTotal;
      // Compute effective unit price & spend cleanly
      const spend = rawTotal > 0 ? rawTotal : rawPrice * (qty || 1);
      const unitPrice =
        priceCol && priceCol !== totalCol && rawPrice > 0
          ? rawPrice
          : qty > 0
          ? spend / qty
          : spend;
      return { period, item, category, qty: qty || 1, spend, unitPrice };
    });

    const periods = [];
    const periodSet = new Set();
    for (const r of normalized) {
      if (!periodSet.has(r.period)) {
        periodSet.add(r.period);
        periods.push(r.period);
      }
    }
    const hasMultiPeriod = Boolean(periodCol && periods.length > 1);

    const filteredRows =
      periodFilter === "ALL" ? normalized : normalized.filter((r) => r.period === periodFilter);

    const totalSpend = filteredRows.reduce((s, r) => s + r.spend, 0);

    // Period summaries (using all normalized rows for trend chart, or filtered)
    const periodMap = new Map();
    for (const p of periods) {
      periodMap.set(p, { period: p, spend: 0, count: 0, qty: 0, unitPriceSum: 0 });
    }
    for (const r of normalized) {
      const entry = periodMap.get(r.period);
      entry.spend += r.spend;
      entry.count += 1;
      entry.qty += r.qty;
      entry.unitPriceSum += r.unitPrice;
    }
    const periodSummary = periods.map((p, idx) => {
      const cur = periodMap.get(p);
      const prev = idx > 0 ? periodMap.get(periods[idx - 1]) : null;
      const momPct = prev && prev.spend > 0 ? ((cur.spend - prev.spend) / prev.spend) * 100 : null;
      return {
        ...cur,
        avgUnitPrice: cur.count > 0 ? cur.unitPriceSum / cur.count : 0,
        momPct,
      };
    });

    const activePeriodCount = periodFilter === "ALL" ? periods.length || 1 : 1;
    const periodAvg = totalSpend / activePeriodCount;

    const sortedPeriodsBySpend = [...periodSummary].sort((a, b) => b.spend - a.spend);
    const peakPeriod = sortedPeriodsBySpend[0] || { period: "-", spend: 0 };
    const lowPeriod = sortedPeriodsBySpend[sortedPeriodsBySpend.length - 1] || {
      period: "-",
      spend: 0,
    };
    const peakLowDiffPct =
      lowPeriod.spend > 0 ? ((peakPeriod.spend - lowPeriod.spend) / lowPeriod.spend) * 100 : 0;

    // Group by item across all periods (for matrix & inflation) and filtered (for overview)
    const itemMapAll = new Map();
    for (const r of normalized) {
      if (!itemMapAll.has(r.item)) {
        itemMapAll.set(r.item, {
          item: r.item,
          category: r.category,
          totalSpend: 0,
          totalQty: 0,
          occurrences: 0,
          byPeriod: {},
        });
      }
      const rec = itemMapAll.get(r.item);
      rec.totalSpend += r.spend;
      rec.totalQty += r.qty;
      rec.occurrences += 1;
      if (!rec.byPeriod[r.period]) {
        rec.byPeriod[r.period] = { spend: 0, qty: 0, priceSum: 0, n: 0 };
      }
      rec.byPeriod[r.period].spend += r.spend;
      rec.byPeriod[r.period].qty += r.qty;
      rec.byPeriod[r.period].priceSum += r.unitPrice;
      rec.byPeriod[r.period].n += 1;
    }

    const grandTotalAll = normalized.reduce((s, r) => s + r.spend, 0);

    const itemMetrics = Array.from(itemMapAll.values()).map((rec) => {
      const activePeriods = periods.filter((p) => rec.byPeriod[p]);
      const firstP = activePeriods[0];
      const lastP = activePeriods[activePeriods.length - 1];
      const firstPrice =
        firstP && rec.byPeriod[firstP].n > 0
          ? rec.byPeriod[firstP].priceSum / rec.byPeriod[firstP].n
          : 0;
      const lastPrice =
        lastP && rec.byPeriod[lastP].n > 0
          ? rec.byPeriod[lastP].priceSum / rec.byPeriod[lastP].n
          : 0;
      const priceChangePct =
        activePeriods.length >= 2 && firstPrice > 0
          ? ((lastPrice - firstPrice) / firstPrice) * 100
          : 0;

      // Filtered spend for overview charts
      const filteredSpend =
        periodFilter === "ALL"
          ? rec.totalSpend
          : rec.byPeriod[periodFilter]?.spend || 0;
      const filteredQty =
        periodFilter === "ALL" ? rec.totalQty : rec.byPeriod[periodFilter]?.qty || 0;

      return {
        ...rec,
        activePeriodCount: activePeriods.length,
        firstPeriod: firstP,
        lastPeriod: lastP,
        firstPrice,
        lastPrice,
        priceChangePct,
        sharePct: grandTotalAll > 0 ? (rec.totalSpend / grandTotalAll) * 100 : 0,
        filteredSpend,
        filteredQty,
        filteredSharePct: totalSpend > 0 ? (filteredSpend / totalSpend) * 100 : 0,
        avgSpendPerActivePeriod:
          activePeriods.length > 0 ? rec.totalSpend / activePeriods.length : rec.totalSpend,
      };
    });

    // Core inflation (average across recurring items with >= 2 periods)
    const recurringItems = itemMetrics.filter((i) => i.activePeriodCount >= 2 && i.firstPrice > 0);
    const coreInflationPct =
      recurringItems.length > 0
        ? recurringItems.reduce((s, i) => s + i.priceChangePct, 0) / recurringItems.length
        : 0;

    // Breakdown for Share donut (use categoryCol if distinct, else top items)
    const breakdownMap = new Map();
    for (const r of filteredRows) {
      const key = categoryCol ? r.category : r.item;
      breakdownMap.set(key, (breakdownMap.get(key) || 0) + r.spend);
    }
    const sortedBreakdown = Array.from(breakdownMap.entries())
      .map(([name, value]) => ({
        name,
        value,
        pct: totalSpend > 0 ? (value / totalSpend) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value);
    const topBreakdown = sortedBreakdown.slice(0, 6);
    if (sortedBreakdown.length > 6) {
      const restVal = sortedBreakdown.slice(6).reduce((s, x) => s + x.value, 0);
      topBreakdown.push({
        name: lang === "kn" ? "ಇತರೆ" : "Others",
        value: restVal,
        pct: totalSpend > 0 ? (restVal / totalSpend) * 100 : 0,
      });
    }

    // Top items in current filter for Pareto & Bar chart
    const sortedFilteredItems = [...itemMetrics]
      .filter((i) => i.filteredSpend > 0)
      .sort((a, b) => b.filteredSpend - a.filteredSpend);

    let cum = 0;
    const paretoItems = sortedFilteredItems.slice(0, 8).map((item) => {
      cum += item.filteredSpend;
      return {
        name: item.item.length > 16 ? `${item.item.slice(0, 15)}…` : item.item,
        fullName: item.item,
        spend: Number(item.filteredSpend.toFixed(2)),
        cumPct: totalSpend > 0 ? Number(((cum / totalSpend) * 100).toFixed(1)) : 0,
      };
    });

    // Inflation leaderboard (sorted by priceChangePct desc if multi-period, else by unit price)
    const inflationLeaders = hasMultiPeriod
      ? [...recurringItems]
          .sort((a, b) => b.priceChangePct - a.priceChangePct)
          .slice(0, 7)
      : [...itemMetrics]
          .sort((a, b) => b.lastPrice - a.lastPrice)
          .slice(0, 7);

    // Anomaly / Audit Signals
    const auditAlerts = [];
    for (const it of itemMetrics) {
      if (hasMultiPeriod && it.priceChangePct >= 8) {
        auditAlerts.push({
          type: "inflation",
          severity: it.priceChangePct >= 15 ? "high" : "medium",
          item: it.item,
          titleEn: `${it.item}: +${it.priceChangePct.toFixed(1)}% unit price rise`,
          titleKn: `${it.item}: ಘಟಕ ಬೆಲೆ +${it.priceChangePct.toFixed(1)}% ಏರಿಕೆ`,
          detailEn: `Moved from ${formatMetricValue(it.firstPrice, totalCol, 2)} (${it.firstPeriod}) to ${formatMetricValue(it.lastPrice, totalCol, 2)} (${it.lastPeriod}).`,
          detailKn: `${it.firstPeriod} ರಲ್ಲಿ ${formatMetricValue(it.firstPrice, totalCol, 2)} ಇದ್ದ ಬೆಲೆ ${it.lastPeriod} ರಲ್ಲಿ ${formatMetricValue(it.lastPrice, totalCol, 2)} ಆಗಿದೆ.`,
        });
      } else if (hasMultiPeriod && it.priceChangePct <= -8) {
        auditAlerts.push({
          type: "drop",
          severity: "good",
          item: it.item,
          titleEn: `${it.item}: ${it.priceChangePct.toFixed(1)}% price drop`,
          titleKn: `${it.item}: ಬೆಲೆ ${it.priceChangePct.toFixed(1)}% ಇಳಿಕೆ`,
          detailEn: `Unit price decreased from ${formatMetricValue(it.firstPrice, totalCol, 2)} to ${formatMetricValue(it.lastPrice, totalCol, 2)}.`,
          detailKn: `ಬೆಲೆ ${formatMetricValue(it.firstPrice, totalCol, 2)} ರಿಂದ ${formatMetricValue(it.lastPrice, totalCol, 2)} ಗೆ ಇಳಿದಿದೆ.`,
        });
      } else if (hasMultiPeriod && it.activePeriodCount === 1) {
        auditAlerts.push({
          type: "oneoff",
          severity: "info",
          item: it.item,
          titleEn: `${it.item}: Single-period purchase (${it.firstPeriod})`,
          titleKn: `${it.item}: ಕೇವಲ ಒಂದೇ ಅವಧಿಯಲ್ಲಿ (${it.firstPeriod})`,
          detailEn: `Accounted for ${formatMetricValue(it.totalSpend, totalCol, 2)} (${it.sharePct.toFixed(1)}% of total) in ${it.firstPeriod} only.`,
          detailKn: `${it.firstPeriod} ರಲ್ಲಿ ಮಾತ್ರ ${formatMetricValue(it.totalSpend, totalCol, 2)} (${it.sharePct.toFixed(1)}%) ವೆಚ್ಚವಾಗಿದೆ.`,
        });
      }
    }

    return {
      periods,
      hasMultiPeriod,
      totalSpend,
      filteredCount: filteredRows.length,
      periodAvg,
      peakPeriod,
      lowPeriod,
      peakLowDiffPct,
      coreInflationPct,
      recurringCount: recurringItems.length,
      periodSummary,
      itemMetrics,
      topBreakdown,
      sortedFilteredItems,
      paretoItems,
      inflationLeaders,
      auditAlerts: auditAlerts.slice(0, 9),
    };
  }, [details, schema, periodFilter, lang]);

  // Default selected item for Tab 2
  const activeItem = useMemo(() => {
    if (!analytics?.itemMetrics?.length) return null;
    const found = analytics.itemMetrics.find((i) => i.item === selectedItemName);
    return found || [...analytics.itemMetrics].sort((a, b) => b.totalSpend - a.totalSpend)[0];
  }, [analytics, selectedItemName]);

  const activeItemTrajectory = useMemo(() => {
    if (!activeItem || !analytics) return [];
    return analytics.periods.map((p) => {
      const slot = activeItem.byPeriod[p];
      return {
        period: p,
        spend: slot ? Number(slot.spend.toFixed(2)) : 0,
        unitPrice: slot && slot.n > 0 ? Number((slot.priceSum / slot.n).toFixed(2)) : 0,
        qty: slot ? slot.qty : 0,
      };
    });
  }, [activeItem, analytics]);

  const matrixRows = useMemo(() => {
    if (!analytics) return [];
    const q = matrixSearch.trim().toLowerCase();
    let list = analytics.itemMetrics;
    if (q) {
      list = list.filter(
        (r) =>
          r.item.toLowerCase().includes(q) ||
          (r.category && r.category.toLowerCase().includes(q))
      );
    }
    return [...list].sort((a, b) => {
      if (matrixSort === "spend_desc") return b.totalSpend - a.totalSpend;
      if (matrixSort === "inflation_desc") return b.priceChangePct - a.priceChangePct;
      if (matrixSort === "name_asc") return a.item.localeCompare(b.item);
      return 0;
    });
  }, [analytics, matrixSearch, matrixSort]);

  const handleExportMatrixCsv = () => {
    if (!analytics || !matrixRows.length) return;
    const headers = [
      "Item",
      ...analytics.periods,
      "Total Spend",
      "Share %",
      "Price Change %",
    ];
    const lines = [headers.join(",")];
    for (const r of matrixRows) {
      const rowCells = [
        `"${String(r.item).replace(/"/g, '""')}"`,
        ...analytics.periods.map((p) => (r.byPeriod[p]?.spend || 0).toFixed(2)),
        r.totalSpend.toFixed(2),
        r.sharePct.toFixed(1),
        r.priceChangePct.toFixed(1),
      ];
      lines.push(rowCells.join(","));
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(details?.filename || "deep-analytics").replace(/\.[^.]+$/, "")}-matrix.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const metricName = schema?.totalCol || "Spend";

  const handleDownloadPdf = async (reportLang = lang || "en") => {
    if (!activeFileId || !session?.access_token) return;
    setPdfLangModalOpen(false);
    setDownloadingPdf(true);
    try {
      const qs = new URLSearchParams({
        ...(metricName ? { metric: metricName } : {}),
        ...(details?.active_sheet ? { sheet: details.active_sheet } : {}),
        ...(shopName ? { shop_name: shopName } : {}),
        lang: reportLang,
      }).toString();
      const res = await fetch(`${API_URL}/files/${encodeURIComponent(activeFileId)}/report.pdf?${qs}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to generate PDF report");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(details?.filename || "report").replace(/\.[^.]+$/, "")}_report.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("PDF report downloaded!");
    } catch (err) {
      showToast(err.message || "PDF export failed", true);
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <Layout
      title={t("deep_card_badge")}
      subtitle={details?.filename || t("deep_card_title")}
    >
      {/* Top Bar: Back + File Switcher + Tabs */}
      <section className="bg-white card-20 border border-amber-200/80 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Link
              to={`/insights${activeFileId ? `?file=${encodeURIComponent(activeFileId)}` : ""}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FFFDF7] border border-amber-200/80 text-xs font-semibold text-[#0B3D2E] hover:bg-amber-50 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {t("deep_back_reports")}
            </Link>
            {details?.active_sheet ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-[#0E5A3E] text-[11px] font-semibold border border-emerald-200">
                <Layers className="w-3 h-3" />
                {details.active_sheet}
              </span>
            ) : null}
          </div>

          {files.length > 0 ? (
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#0E5A3E]" />
              <select
                value={activeFileId}
                onChange={(e) => {
                  const next = new URLSearchParams();
                  next.set("file", e.target.value);
                  setSearchParams(next);
                  navigate(`/deep-analytics?file=${encodeURIComponent(e.target.value)}`, {
                    replace: true,
                  });
                }}
                className="text-xs font-semibold bg-[#FFFDF7] border border-amber-200/80 rounded-xl px-3 py-1.5 text-[#0B3D2E] max-w-[230px]"
              >
                {files.map((f) => (
                  <option key={f.file_id} value={f.file_id}>
                    {f.filename}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={() => setPdfLangModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0B3D2E] hover:bg-[#0E5A3E] text-white text-xs font-semibold transition-colors shrink-0"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{downloadingPdf ? t("generating_pdf") : t("download_pdf")}</span>
              </button>
            </div>
          ) : null}
        </div>

        {/* 3-Tab Navigation (Reference HTML Pattern) */}
        <div className="flex flex-wrap gap-2 border-t border-amber-100 pt-3">
          {[
            { id: "overview", label: t("deep_tab_overview") },
            { id: "matrix", label: t("deep_tab_matrix") },
            { id: "audit", label: t("deep_tab_audit") },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                activeTab === tab.id
                  ? "bg-[#0B3D2E] text-white shadow-sm"
                  : "bg-[#FFFDF7] text-[#0B3D2E] border border-amber-200/80 hover:bg-amber-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <section className="bg-white card-20 border border-amber-200/80 p-8 text-center space-y-3 animate-pulse">
          <div className="w-8 h-8 border-4 border-[#0B3D2E] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-semibold text-slate-500">
            {lang === "kn" ? "ಆಳವಾದ ವಿಶ್ಲೇಷಣೆ ಸಿದ್ಧವಾಗುತ್ತಿದೆ..." : "Building deep analytics..."}
          </p>
        </section>
      ) : error ? (
        <section className="bg-white card-20 border border-red-200 p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-red-600">{error}</p>
          <button
            type="button"
            onClick={() => setRetryTick((x) => x + 1)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B3D2E] text-white text-xs font-semibold hover:bg-[#0E5A3E] transition-colors"
          >
            {lang === "kn" ? "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ" : "Retry"}
          </button>
        </section>
      ) : !analytics ? (
        <section className="bg-white card-20 border border-amber-200/80 p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-[#0B3D2E]">
            {lang === "kn" ? "ವಿಶ್ಲೇಷಿಸಲು ಡೇಟಾ ಲಭ್ಯವಿಲ್ಲ" : "No tabular rows available to analyze"}
          </p>
          <Link
            to="/files"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E5A3E] text-white text-xs font-semibold"
          >
            {t("tab_upload")}
          </Link>
        </section>
      ) : (
        <>
          {!analytics.hasMultiPeriod && (
            <div className="bg-amber-50/90 border border-amber-200 rounded-2xl px-4 py-2.5 text-xs font-medium text-amber-900">
              {t("deep_no_multi_period")}
            </div>
          )}

          {/* TAB 1: EXECUTIVE OVERVIEW */}
          {activeTab === "overview" && (
            <div className="space-y-5">
              {/* Period Filter Pills */}
              {analytics.hasMultiPeriod && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPeriodFilter("ALL")}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                      periodFilter === "ALL"
                        ? "bg-[#0E5A3E] text-white"
                        : "bg-white border border-amber-200/80 text-[#0B3D2E] hover:bg-amber-50"
                    }`}
                  >
                    {t("deep_filter_all")}
                  </button>
                  {analytics.periods.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPeriodFilter(p)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-all ${
                        periodFilter === p
                          ? "bg-[#0E5A3E] text-white"
                          : "bg-white border border-amber-200/80 text-[#0B3D2E] hover:bg-amber-50"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              )}

              {/* 4 KPI Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white card-20 border border-amber-200/80 p-4 space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>{t("deep_kpi_total")}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-[#0E5A3E] text-[10px] font-bold">
                      {analytics.filteredCount} {lang === "kn" ? "ದಾಖಲೆಗಳು" : "rows"}
                    </span>
                  </div>
                  <div className="text-2xl font-extrabold text-[#0B3D2E]">
                    {formatMetricValue(analytics.totalSpend, metricName, 2)}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {periodFilter === "ALL" ? t("deep_filter_all") : periodFilter}
                  </p>
                </div>

                <div className="bg-white card-20 border border-amber-200/80 p-4 space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>{t("deep_kpi_avg")}</span>
                    <BarChart3 className="w-4 h-4 text-[#0E5A3E]" />
                  </div>
                  <div className="text-2xl font-extrabold text-[#0B3D2E]">
                    {formatMetricValue(analytics.periodAvg, metricName, 2)}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {analytics.periods.length} {lang === "kn" ? "ಅವಧಿಗಳಲ್ಲಿ" : "period(s)"}
                  </p>
                </div>

                <div className="bg-white card-20 border border-amber-200/80 p-4 space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>{t("deep_kpi_inflation")}</span>
                    {analytics.coreInflationPct >= 0 ? (
                      <TrendingUp className="w-4 h-4 text-amber-600" />
                    ) : (
                      <TrendingDown className="w-4 h-4 text-emerald-600" />
                    )}
                  </div>
                  <div className="text-2xl font-extrabold text-[#0B3D2E]">
                    {analytics.hasMultiPeriod
                      ? `${analytics.coreInflationPct >= 0 ? "+" : ""}${analytics.coreInflationPct.toFixed(1)}%`
                      : formatMetricValue(
                          analytics.sortedFilteredItems[0]?.lastPrice || 0,
                          metricName,
                          2
                        )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {analytics.hasMultiPeriod
                      ? `${analytics.recurringCount} ${lang === "kn" ? "ಪುನರಾವರ್ತಿತ ವಸ್ತುಗಳು" : "recurring items"}`
                      : lang === "kn"
                      ? "ಗರಿಷ್ಠ ಘಟಕ ಬೆಲೆ"
                      : "Top item unit price"}
                  </p>
                </div>

                <div className="bg-white card-20 border border-amber-200/80 p-4 space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
                    <span>{t("deep_kpi_variance")}</span>
                    <ArrowUpRight className="w-4 h-4 text-[#0E5A3E]" />
                  </div>
                  <div className="text-2xl font-extrabold text-[#0B3D2E]">
                    {analytics.hasMultiPeriod
                      ? `+${analytics.peakLowDiffPct.toFixed(1)}%`
                      : `${analytics.itemMetrics.length}`}
                  </div>
                  <p className="text-[11px] text-slate-500 truncate">
                    {analytics.hasMultiPeriod
                      ? `${analytics.peakPeriod.period} vs ${analytics.lowPeriod.period}`
                      : lang === "kn"
                      ? "ವಿಭಿನ್ನ ವಸ್ತುಗಳು"
                      : "distinct items"}
                  </p>
                </div>
              </div>

              {/* Row 2: Monthly Trend + Share/Top Items Toggle */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="lg:col-span-7 bg-white card-20 border border-amber-200/80 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#0B3D2E]">{t("deep_monthly_trend")}</h3>
                    <span className="text-[11px] font-semibold text-slate-500">{metricName}</span>
                  </div>
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={analytics.periodSummary}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis dataKey="period" tick={{ fontSize: 11, fill: "#475569" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#475569" }} />
                        <Tooltip
                          formatter={(val) => formatMetricValue(val, metricName, 2)}
                          contentStyle={{ borderRadius: 12, fontSize: 12 }}
                        />
                        <Bar dataKey="spend" name={metricName} radius={[8, 8, 0, 0]} fill="#0E5A3E" />
                        <Line
                          type="monotone"
                          dataKey="spend"
                          stroke="#D97706"
                          strokeWidth={2}
                          dot={{ r: 4 }}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </section>

                <section className="lg:col-span-5 bg-white card-20 border border-amber-200/80 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#0B3D2E]">{t("deep_share_vs_trend")}</h3>
                    <div className="inline-flex rounded-xl bg-[#FFFDF7] border border-amber-200/80 p-0.5">
                      <button
                        type="button"
                        onClick={() => setShareView("share")}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                          shareView === "share" ? "bg-[#0B3D2E] text-white" : "text-[#0B3D2E]"
                        }`}
                      >
                        {t("deep_view_share")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShareView("trend")}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                          shareView === "trend" ? "bg-[#0B3D2E] text-white" : "text-[#0B3D2E]"
                        }`}
                      >
                        {t("deep_view_trend")}
                      </button>
                    </div>
                  </div>

                  <div className="h-[260px] w-full">
                    {shareView === "share" ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={analytics.topBreakdown}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={52}
                            outerRadius={86}
                            paddingAngle={2}
                          >
                            {analytics.topBreakdown.map((entry, i) => (
                              <Cell key={entry.name} fill={PALETTE[i % PALETTE.length]} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(val) => formatMetricValue(val, metricName, 2)}
                            contentStyle={{ borderRadius: 12, fontSize: 12 }}
                          />
                          <Legend wrapperStyle={{ fontSize: 11 }} />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={analytics.sortedFilteredItems.slice(0, 6)}
                          layout="vertical"
                          margin={{ left: 10, right: 16 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                          <XAxis type="number" tick={{ fontSize: 10 }} />
                          <YAxis
                            type="category"
                            dataKey="item"
                            width={100}
                            tick={{ fontSize: 10 }}
                          />
                          <Tooltip
                            formatter={(val) => formatMetricValue(val, metricName, 2)}
                            contentStyle={{ borderRadius: 12, fontSize: 12 }}
                          />
                          <Bar dataKey="filteredSpend" fill="#0B3D2E" radius={[0, 6, 6, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </section>
              </div>

              {/* Row 3: Inflation Leaderboard + Cumulative Pareto */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="lg:col-span-5 bg-white card-20 border border-amber-200/80 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#0B3D2E]">{t("deep_inflation_board")}</h3>
                  <div className="space-y-2.5">
                    {analytics.inflationLeaders.map((item) => {
                      const val = analytics.hasMultiPeriod ? item.priceChangePct : item.lastPrice;
                      const barW = analytics.hasMultiPeriod
                        ? Math.min(Math.max(Math.abs(val) * 3, 8), 100)
                        : 75;
                      return (
                        <div key={item.item} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#0B3D2E] truncate max-w-[180px]">
                              {item.item}
                            </span>
                            <span
                              className={`font-bold ${
                                analytics.hasMultiPeriod
                                  ? val >= 0
                                    ? "text-amber-700"
                                    : "text-emerald-700"
                                  : "text-[#0B3D2E]"
                              }`}
                            >
                              {analytics.hasMultiPeriod
                                ? `${val >= 0 ? "+" : ""}${val.toFixed(1)}%`
                                : formatMetricValue(val, metricName, 2)}
                            </span>
                          </div>
                          <div className="w-full h-2 rounded-full bg-amber-100/80 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                analytics.hasMultiPeriod && val < 0 ? "bg-emerald-500" : "bg-amber-500"
                              }`}
                              style={{ width: `${barW}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="lg:col-span-7 bg-white card-20 border border-amber-200/80 p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#0B3D2E]">{t("deep_pareto_title")}</h3>
                  <div className="h-[250px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={analytics.paretoItems}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                        <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                        <YAxis yAxisId="left" tick={{ fontSize: 10 }} />
                        <YAxis yAxisId="right" orientation="right" domain={[0, 100]} unit="%" tick={{ fontSize: 10 }} />
                        <Tooltip contentStyle={{ borderRadius: 12, fontSize: 12 }} />
                        <Bar yAxisId="left" dataKey="spend" name={metricName} fill="#0E5A3E" radius={[6, 6, 0, 0]} />
                        <Line yAxisId="right" type="monotone" dataKey="cumPct" name="Cumulative %" stroke="#D97706" strokeWidth={2} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>

              {/* Row 4: 3 Executive Callout Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-[#FFFDF7] card-20 border border-amber-200/80 p-4 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-[#0E5A3E]">
                    {lang === "kn" ? "ಪ್ರಮುಖ ವೆಚ್ಚದ ವಸ್ತು" : "Top Spend Driver"}
                  </div>
                  <div className="text-sm font-bold text-[#0B3D2E]">
                    {analytics.sortedFilteredItems[0]?.item || "-"}
                  </div>
                  <p className="text-xs text-slate-600">
                    {formatMetricValue(analytics.sortedFilteredItems[0]?.filteredSpend || 0, metricName, 2)}{" "}
                    ({(analytics.sortedFilteredItems[0]?.filteredSharePct || 0).toFixed(1)}%)
                  </p>
                </div>

                <div className="bg-[#FFFDF7] card-20 border border-amber-200/80 p-4 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
                    {lang === "kn" ? "ಗರಿಷ್ಠ ಬೆಲೆ ಏರಿಕೆ" : "Highest Price Mover"}
                  </div>
                  <div className="text-sm font-bold text-[#0B3D2E]">
                    {analytics.inflationLeaders[0]?.item || "-"}
                  </div>
                  <p className="text-xs text-slate-600">
                    {analytics.hasMultiPeriod
                      ? `${analytics.inflationLeaders[0]?.priceChangePct >= 0 ? "+" : ""}${(analytics.inflationLeaders[0]?.priceChangePct || 0).toFixed(1)}%`
                      : formatMetricValue(analytics.inflationLeaders[0]?.lastPrice || 0, metricName, 2)}
                  </p>
                </div>

                <div className="bg-[#FFFDF7] card-20 border border-amber-200/80 p-4 space-y-1">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-[#0B3D2E]">
                    {lang === "kn" ? "ಗರಿಷ್ಠ ಅವಧಿ" : "Peak Spend Period"}
                  </div>
                  <div className="text-sm font-bold text-[#0B3D2E]">
                    {analytics.peakPeriod.period}
                  </div>
                  <p className="text-xs text-slate-600">
                    {formatMetricValue(analytics.peakPeriod.spend, metricName, 2)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ITEM DEEP DIVE & MATRIX */}
          {activeTab === "matrix" && (
            <div className="space-y-5">
              {/* Item Selector + Quick Pills */}
              <section className="bg-white card-20 border border-amber-200/80 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="text-xs font-bold text-[#0B3D2E]">
                    {t("deep_select_item")}
                  </label>
                  <select
                    value={activeItem?.item || ""}
                    onChange={(e) => setSelectedItemName(e.target.value)}
                    className="text-xs font-semibold bg-[#FFFDF7] border border-amber-200/80 rounded-xl px-3 py-2 text-[#0B3D2E] min-w-[220px]"
                  >
                    {analytics.itemMetrics.map((i) => (
                      <option key={i.item} value={i.item}>
                        {i.item}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[...analytics.itemMetrics]
                    .sort((a, b) => b.totalSpend - a.totalSpend)
                    .slice(0, 6)
                    .map((i) => (
                      <button
                        key={i.item}
                        type="button"
                        onClick={() => setSelectedItemName(i.item)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold transition-colors ${
                          activeItem?.item === i.item
                            ? "bg-[#0B3D2E] text-white"
                            : "bg-[#FFFDF7] border border-amber-200/80 text-[#0B3D2E] hover:bg-amber-50"
                        }`}
                      >
                        {i.item}
                      </button>
                    ))}
                </div>
              </section>

              {/* 4 Item Metric Cards */}
              {activeItem && (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="bg-white card-20 border border-amber-200/80 p-4">
                    <div className="text-xs text-slate-500 font-medium">{t("deep_item_share")}</div>
                    <div className="text-xl font-extrabold text-[#0B3D2E] mt-1">
                      {formatMetricValue(activeItem.totalSpend, metricName, 2)}
                    </div>
                    <div className="text-[11px] text-[#0E5A3E] font-semibold mt-0.5">
                      {activeItem.sharePct.toFixed(1)}% {lang === "kn" ? "ಪಾಲು" : "of total"}
                    </div>
                  </div>
                  <div className="bg-white card-20 border border-amber-200/80 p-4">
                    <div className="text-xs text-slate-500 font-medium">{t("deep_item_price_chg")}</div>
                    <div className="text-xl font-extrabold text-[#0B3D2E] mt-1">
                      {analytics.hasMultiPeriod
                        ? `${activeItem.priceChangePct >= 0 ? "+" : ""}${activeItem.priceChangePct.toFixed(1)}%`
                        : formatMetricValue(activeItem.lastPrice, metricName, 2)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {formatMetricValue(activeItem.firstPrice, metricName, 2)} →{" "}
                      {formatMetricValue(activeItem.lastPrice, metricName, 2)}
                    </div>
                  </div>
                  <div className="bg-white card-20 border border-amber-200/80 p-4">
                    <div className="text-xs text-slate-500 font-medium">{t("deep_item_qty")}</div>
                    <div className="text-xl font-extrabold text-[#0B3D2E] mt-1">
                      {activeItem.totalQty}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {activeItem.activePeriodCount} {lang === "kn" ? "ಅವಧಿಗಳಲ್ಲಿ" : "active period(s)"}
                    </div>
                  </div>
                  <div className="bg-white card-20 border border-amber-200/80 p-4">
                    <div className="text-xs text-slate-500 font-medium">{t("deep_item_avg")}</div>
                    <div className="text-xl font-extrabold text-[#0B3D2E] mt-1">
                      {formatMetricValue(activeItem.avgSpendPerActivePeriod, metricName, 2)}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{activeItem.category}</div>
                  </div>
                </div>
              )}

              {/* Item Trajectory Chart */}
              <section className="bg-white card-20 border border-amber-200/80 p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#0B3D2E]">
                  {t("deep_item_trajectory")} — {activeItem?.item}
                </h3>
                <div className="h-[250px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={activeItemTrajectory}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                      <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(val) => formatMetricValue(val, metricName, 2)}
                        contentStyle={{ borderRadius: 12, fontSize: 12 }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="spend" name={metricName} fill="#0E5A3E" radius={[6, 6, 0, 0]} />
                      <Line
                        type="monotone"
                        dataKey="unitPrice"
                        name={lang === "kn" ? "ಘಟಕ ಬೆಲೆ" : "Unit Price"}
                        stroke="#D97706"
                        strokeWidth={2.5}
                        dot={{ r: 4 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* Master Comparison Matrix Table */}
              <section className="bg-white card-20 border border-amber-200/80 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-[#0B3D2E]">{t("deep_matrix_title")}</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={matrixSearch}
                        onChange={(e) => setMatrixSearch(e.target.value)}
                        placeholder={lang === "kn" ? "ಹುಡುಕಿ..." : "Search item..."}
                        className="pl-8 pr-3 py-1.5 text-xs bg-[#FFFDF7] border border-amber-200/80 rounded-xl text-[#0B3D2E]"
                      />
                    </div>
                    <select
                      value={matrixSort}
                      onChange={(e) => setMatrixSort(e.target.value)}
                      className="text-xs font-semibold bg-[#FFFDF7] border border-amber-200/80 rounded-xl px-2.5 py-1.5 text-[#0B3D2E]"
                    >
                      <option value="spend_desc">{lang === "kn" ? "ಗರಿಷ್ಠ ವೆಚ್ಚ" : "Highest Spend"}</option>
                      <option value="inflation_desc">{lang === "kn" ? "ಗರಿಷ್ಠ ಬೆಲೆ ಏರಿಕೆ" : "Highest Price Change"}</option>
                      <option value="name_asc">{lang === "kn" ? "ಹೆಸರು (A-Z)" : "Name (A-Z)"}</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleExportMatrixCsv}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0E5A3E] text-white text-xs font-semibold hover:bg-[#0B3D2E]"
                    >
                      <Download className="w-3.5 h-3.5" />
                      {t("deep_export_csv")}
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="bg-[#0B3D2E] text-white">
                        <th className="px-3 py-2.5 rounded-tl-xl font-semibold">{t("col_item")}</th>
                        {analytics.periods.map((p) => (
                          <th key={p} className="px-3 py-2.5 font-semibold text-right">
                            {p}
                          </th>
                        ))}
                        <th className="px-3 py-2.5 font-semibold text-right">{t("stat_total")}</th>
                        <th className="px-3 py-2.5 font-semibold text-right">{t("col_share")}</th>
                        <th className="px-3 py-2.5 rounded-tr-xl font-semibold text-right">Δ %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-100">
                      {matrixRows.map((row) => (
                        <tr
                          key={row.item}
                          onClick={() => setSelectedItemName(row.item)}
                          className="hover:bg-amber-50/60 cursor-pointer transition-colors"
                        >
                          <td className="px-3 py-2.5 font-semibold text-[#0B3D2E]">{row.item}</td>
                          {analytics.periods.map((p) => (
                            <td key={p} className="px-3 py-2.5 text-right text-slate-600">
                              {row.byPeriod[p]
                                ? formatMetricValue(row.byPeriod[p].spend, metricName, 2)
                                : "—"}
                            </td>
                          ))}
                          <td className="px-3 py-2.5 text-right font-bold text-[#0B3D2E]">
                            {formatMetricValue(row.totalSpend, metricName, 2)}
                          </td>
                          <td className="px-3 py-2.5 text-right text-slate-600">
                            {row.sharePct.toFixed(1)}%
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold">
                            {analytics.hasMultiPeriod ? (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] ${
                                  row.priceChangePct > 0
                                    ? "bg-amber-100 text-amber-800"
                                    : row.priceChangePct < 0
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {row.priceChangePct >= 0 ? "+" : ""}
                                {row.priceChangePct.toFixed(1)}%
                              </span>
                            ) : (
                              "—"
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* TAB 3: PRICE INFLATION & AUDIT */}
          {activeTab === "audit" && (
            <div className="space-y-5">
              {/* Audit Banner */}
              <section className="bg-gradient-to-r from-[#0B3D2E] to-[#0E5A3E] text-white card-20 p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {t("deep_audit_banner")}
                  </div>
                  <h3 className="text-base sm:text-lg font-extrabold">{details?.filename}</h3>
                  <p className="text-xs text-emerald-100/90">
                    {analytics.periods.length}{" "}
                    {lang === "kn" ? "ಅವಧಿಗಳು" : "period(s)"} • {analytics.itemMetrics.length}{" "}
                    {lang === "kn" ? "ವಸ್ತುಗಳು" : "unique items"} • {analytics.recurringCount}{" "}
                    {lang === "kn" ? "ಪುನರಾವರ್ತಿತ ವಸ್ತುಗಳು" : "recurring items"}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-emerald-200 font-semibold">{t("deep_kpi_total")}</div>
                  <div className="text-2xl font-extrabold">
                    {formatMetricValue(analytics.totalSpend, metricName, 2)}
                  </div>
                </div>
              </section>

              {/* Period Reconciliation Table */}
              <section className="bg-white card-20 border border-amber-200/80 p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#0B3D2E]">{t("deep_audit_summary")}</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="bg-[#FFFDF7] border-b border-amber-200 text-[#0B3D2E]">
                        <th className="px-3 py-2.5 font-bold">{lang === "kn" ? "ಅವಧಿ" : "Period"}</th>
                        <th className="px-3 py-2.5 font-bold text-right">{lang === "kn" ? "ದಾಖಲೆಗಳು" : "Line Items"}</th>
                        <th className="px-3 py-2.5 font-bold text-right">{lang === "kn" ? "ಪ್ರಮಾಣ" : "Total Qty"}</th>
                        <th className="px-3 py-2.5 font-bold text-right">{lang === "kn" ? "ಸರಾಸರಿ ಬೆಲೆ" : "Avg Unit Price"}</th>
                        <th className="px-3 py-2.5 font-bold text-right">{t("stat_total")}</th>
                        <th className="px-3 py-2.5 font-bold text-right">MoM Δ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-100">
                      {analytics.periodSummary.map((p) => (
                        <tr key={p.period} className="hover:bg-amber-50/50">
                          <td className="px-3 py-2.5 font-semibold text-[#0B3D2E]">{p.period}</td>
                          <td className="px-3 py-2.5 text-right text-slate-600">{p.count}</td>
                          <td className="px-3 py-2.5 text-right text-slate-600">{p.qty}</td>
                          <td className="px-3 py-2.5 text-right text-slate-600">
                            {formatMetricValue(p.avgUnitPrice, metricName, 2)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-bold text-[#0B3D2E]">
                            {formatMetricValue(p.spend, metricName, 2)}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold">
                            {p.momPct === null ? (
                              "—"
                            ) : (
                              <span className={p.momPct >= 0 ? "text-amber-700" : "text-emerald-700"}>
                                {p.momPct >= 0 ? "+" : ""}
                                {p.momPct.toFixed(1)}%
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Anomaly & Price-Spike Signal Cards */}
              <section className="space-y-3">
                <h3 className="text-sm font-bold text-[#0B3D2E] flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                  {t("deep_audit_alerts")}
                </h3>
                {analytics.auditAlerts.length === 0 ? (
                  <div className="bg-white card-20 border border-amber-200/80 p-5 text-xs text-slate-600">
                    {lang === "kn"
                      ? "ಯಾವುದೇ ತೀವ್ರ ಬೆಲೆ ಏರಿಕೆ ಅಥವಾ ವ್ಯತ್ಯಾಸ ಕಂಡುಬಂದಿಲ್ಲ."
                      : "No major unit-price spikes or single-period anomalies detected in this dataset."}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {analytics.auditAlerts.map((alert, idx) => (
                      <div
                        key={`${alert.item}-${idx}`}
                        className="bg-white card-20 border border-amber-200/80 p-4 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              alert.severity === "high"
                                ? "bg-red-100 text-red-700"
                                : alert.severity === "medium"
                                ? "bg-amber-100 text-amber-800"
                                : alert.severity === "good"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-sky-100 text-sky-800"
                            }`}
                          >
                            {alert.type}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-[#0B3D2E]">
                          {lang === "kn" ? alert.titleKn : alert.titleEn}
                        </div>
                        <p className="text-[11px] text-slate-600 leading-relaxed">
                          {lang === "kn" ? alert.detailKn : alert.detailEn}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}

      <PdfLanguageModal
        open={pdfLangModalOpen}
        onClose={() => setPdfLangModalOpen(false)}
        onSelect={(chosenLang) => handleDownloadPdf(chosenLang)}
      />
    </Layout>
  );
}
