import React, { useEffect, useMemo, useState } from "react";
import { BarChart3, FilterX, ListOrdered } from "lucide-react";
import { API_URL, useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { formatMetricValue, isCurrencyMetric, speakText, stopSpeaking } from "../utils/formatters";
import ExecutiveRingsRow from "./ExecutiveRingsRow";
import ExecutiveMiddleGrid from "./ExecutiveMiddleGrid";
import ExecutiveBottomGrid from "./ExecutiveBottomGrid";

export default function Charts({
  summary,
  filename = "",
  activeSheet = "",
  lowItems = [],
  rows = [],
  rowsCount = 0,
  metricStats = null,
  numericColumns = [],
  activeMetric = "",
  onMetricChange,
  selectedItem = "",
  onSelectItem,
  focusSection = "",
}) {
  const { lang, showToast, t } = useApp();
  const { accessToken } = useAuth();
  const [period, setPeriod] = useState("Week");
  const [topN, setTopN] = useState(5);
  const [viewMode, setViewMode] = useState("bar");
  const [speakingCard, setSpeakingCard] = useState("");

  useEffect(() => () => stopSpeaking(), []);

  const trendData = useMemo(() => {
    const raw = Array.isArray(summary?.trend) && summary.trend.length ? summary.trend : [summary?.total_sales || 0];
    const labels = Array.isArray(summary?.trend_labels) ? summary.trend_labels : [];
    const mult = labels.length > 0 ? 1 : period === "Month" ? 4 : period === "Year" ? 12 : 1;
    const isCurr = isCurrencyMetric(activeMetric);
    return raw.map((val, idx) => {
      const primary = Number((Number(val || 0) * mult).toFixed(2));
      const secondary = isCurr ? Number((primary * 0.22).toFixed(2)) : primary;
      const defaultLbl = period === "Week" ? `D${idx + 1}` : period === "Month" ? `W${idx + 1}` : `M${idx + 1}`;
      return {
        label: labels[idx] || defaultLbl,
        Sales: primary,
        ...(isCurr ? { Profit: secondary } : {}),
      };
    });
  }, [summary, period, activeMetric]);

  const allItems = useMemo(() => (Array.isArray(summary?.top_items) ? summary.top_items : []), [summary]);
  const items = useMemo(() => allItems.slice(0, topN), [allItems, topN]);

  const handleExplainCard = async (cardKey) => {
    if (speakingCard === cardKey) {
      stopSpeaking();
      setSpeakingCard("");
      return;
    }

    setSpeakingCard(cardKey);
    let script = "";

    if (filename && accessToken) {
      try {
        const res = await fetch(`${API_URL}/explain-card`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            card_type: cardKey,
            filename,
            sheet_name: activeSheet || null,
            metric: activeMetric || null,
            language: lang,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.explanation) script = data.explanation;
        }
      } catch {
        // fall back to local card-specific summary
      }
    }

    if (!script) {
      const totalVal = formatMetricValue(summary?.total_sales || 0, activeMetric, 0);
      const top1 = items[0];
      const low1 = lowItems[0];
      if (cardKey === "sales") {
        script =
          lang === "kn"
            ? `ಮಾರಾಟ ವಿವರ: ಒಟ್ಟು ${activeMetric} ${totalVal} ಆಗಿದೆ. ${period} ಟ್ರೆಂಡ್ ಚಾರ್ಟ್ ನಿಮ್ಮ ವ್ಯಾಪಾರದ ಏರಿಳಿತವನ್ನು ತೋರಿಸುತ್ತದೆ.`
            : `Sales overview: Total ${activeMetric} is ${totalVal}. The ${period} trend chart shows how your numbers move across records.`;
      } else if (cardKey === "top_items") {
        script = top1
          ? lang === "kn"
            ? `ಹೆಚ್ಚು ಮಾರಾಟವಾದ ವಸ್ತುಗಳಲ್ಲಿ ${top1.full_name || top1.name} ಮೊದಲ ಸ್ಥಾನದಲ್ಲಿದೆ (${top1.percent} ಪ್ರತಿಶತ ಪಾಲು).`
            : `In top selling items, ${top1.full_name || top1.name} leads with ${top1.percent} percent share.`
          : "No top selling item breakdown available yet.";
      } else {
        script = low1
          ? lang === "kn"
            ? `ಕಡಿಮೆ ಮಾರಾಟವಾದ ವಸ್ತುಗಳಲ್ಲಿ ${low1.full_name || low1.name} ಅತ್ಯಂತ ಕಡಿಮೆ ಮೌಲ್ಯ (${formatMetricValue(low1.value, activeMetric, 0)}) ಹೊಂದಿದೆ.`
            : `In slow-moving items, ${low1.full_name || low1.name} has the lowest ${activeMetric} at ${formatMetricValue(low1.value, activeMetric, 0)}.`
          : "No slow-moving item breakdown available.";
      }
    }

    speakText(script, {
      langHint: lang === "kn" ? "kn-IN" : "en-IN",
      onEnd: () => setSpeakingCard(""),
      onError: (msg) => {
        setSpeakingCard("");
        showToast(msg, true);
      },
    });
  };

  return (
    <div className="space-y-4">
      {/* Interactive Controls Bar */}
      <div className="bg-white card-20 border border-amber-200/80 px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {numericColumns.length > 1 && onMetricChange ? (
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B3D2E]">
              <span>{t("metric_label")}:</span>
              <select
                value={activeMetric}
                onChange={(e) => onMetricChange(e.target.value)}
                className="rounded-lg border border-amber-200 bg-[#FFFDF7] px-2.5 py-1 text-xs font-bold text-[#0B3D2E] focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
              >
                {numericColumns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <div className="flex items-center gap-1 bg-[#FFF8E7] p-0.5 rounded-lg border border-amber-200">
            {[3, 5, 10].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setTopN(n)}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-md transition ${
                  topN === n ? "bg-[#0E5A3E] text-white shadow-sm" : "text-slate-600 hover:text-[#0B3D2E]"
                }`}
              >
                Top {n}
              </button>
            ))}
          </div>

          {selectedItem && onSelectItem ? (
            <button
              type="button"
              onClick={() => onSelectItem("")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-[#0B3D2E] border border-amber-300 hover:bg-amber-200 transition"
            >
              <span>
                {t("filtering_by")} {selectedItem}
              </span>
              <FilterX size={13} />
            </button>
          ) : null}
        </div>

        <div className="flex items-center gap-1 bg-[#FFF8E7] p-0.5 rounded-lg border border-amber-200">
          <button
            type="button"
            onClick={() => setViewMode("bar")}
            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-md transition ${
              viewMode === "bar" ? "bg-[#0E5A3E] text-white shadow-sm" : "text-slate-600 hover:text-[#0B3D2E]"
            }`}
          >
            <BarChart3 size={13} />
            <span>{t("view_2d")}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("rank")}
            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-md transition ${
              viewMode === "rank" ? "bg-[#0E5A3E] text-white shadow-sm" : "text-slate-600 hover:text-[#0B3D2E]"
            }`}
          >
            <ListOrdered size={13} />
            <span>{t("view_3d")}</span>
          </button>
        </div>
      </div>

      {/* Top Row: 4 Circular Progress Rings + 1 Speedometer Gauge */}
      <ExecutiveRingsRow
        items={allItems}
        rows={rows}
        activeMetric={activeMetric}
        rowsCount={rowsCount}
      />

      {/* Middle Row: Dual Area + 4 Sparklines (Left) & Center-KPI Donut + Mini Table (Right) */}
      <ExecutiveMiddleGrid
        trendData={trendData}
        items={items}
        totalSales={summary?.total_sales || 0}
        metricStats={metricStats}
        activeMetric={activeMetric}
        period={period}
        onPeriodChange={setPeriod}
        selectedItem={selectedItem}
        onSelectItem={onSelectItem}
        focusSection={focusSection}
        speakingCard={speakingCard}
        onExplainCard={handleExplainCard}
      />

      {/* Bottom Row: Slow-Moving Items Bar Chart / Leaderboard (Left) & Key Benchmarks Timeline (Right) */}
      <ExecutiveBottomGrid
        items={items}
        lowItems={lowItems.slice(0, topN)}
        trendData={trendData}
        metricStats={metricStats}
        rowsCount={rowsCount}
        activeMetric={activeMetric}
        viewMode={viewMode}
        selectedItem={selectedItem}
        onSelectItem={onSelectItem}
        focusSection={focusSection}
        speakingCard={speakingCard}
        onExplainCard={handleExplainCard}
      />
    </div>
  );
}
