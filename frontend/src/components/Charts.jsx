import React, { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, FilterX, ListOrdered, Square, Volume2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import { formatMetricValue, isCurrencyMetric, speakText, stopSpeaking } from "../utils/formatters";

const PALETTE = ["#0E5A3E", "#38BDF8", "#F59E0B", "#147A55", "#6366F1", "#10B981", "#EC4899", "#8B5CF6", "#14B8A6", "#F97316"];

function BilingualTooltip({ active, payload, label, lang, metricName }) {
  if (!active || !payload || !payload.length) return null;
  const showCurr = isCurrencyMetric(metricName);
  return (
    <div className="bg-white border border-amber-200 rounded-xl px-3 py-2 shadow-md text-xs">
      <p className="font-bold text-[#0B3D2E] mb-1">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name} className="text-slate-700">
          {lang === "kn" ? `${entry.name} (ಮೌಲ್ಯ): ` : `${entry.name}: `}
          <strong>
            {showCurr
              ? `₹${Number(entry.value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`
              : Number(entry.value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
          </strong>
        </p>
      ))}
    </div>
  );
}

function EChartsDonut({ items, lang, metricName, selectedItem, onSelectItem }) {
  const chartRef = useRef(null);

  useEffect(() => {
    if (!chartRef.current || !items.length) return undefined;
    const instance = echarts.init(chartRef.current);
    const showCurr = isCurrencyMetric(metricName);
    instance.setOption({
      tooltip: {
        trigger: "item",
        formatter: (params) => {
          const lbl = lang === "kn" ? "ಮೌಲ್ಯ" : metricName || "Value";
          const valStr = showCurr
            ? `₹${Number(params.value).toLocaleString("en-IN")}`
            : Number(params.value).toLocaleString("en-IN");
          return `<strong>${params.data.full_name || params.name}</strong><br/>${lbl}: ${valStr} (${params.percent}%)`;
        },
      },
      color: PALETTE,
      series: [
        {
          name: "Top Items",
          type: "pie",
          radius: ["44%", "72%"],
          animationType: "expansion",
          animationDuration: 700,
          animationEasing: "cubicOut",
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 6, borderColor: "#fff", borderWidth: 2 },
          label: { show: true, formatter: "{b}: {d}%", fontSize: 11 },
          data: items.map((i) => {
            const fullName = i.full_name || i.name;
            const isSelected = selectedItem && selectedItem === fullName;
            return {
              name: i.name,
              full_name: fullName,
              value: i.value,
              itemStyle: selectedItem && !isSelected ? { opacity: 0.35 } : undefined,
            };
          }),
        },
      ],
    });

    const handleClick = (params) => {
      if (!onSelectItem) return;
      const fullName = params?.data?.full_name || params?.name;
      if (fullName) onSelectItem(selectedItem === fullName ? "" : fullName);
    };
    instance.on("click", handleClick);

    const onResize = () => instance.resize();
    window.addEventListener("resize", onResize);
    return () => {
      instance.off("click", handleClick);
      window.removeEventListener("resize", onResize);
      instance.dispose();
    };
  }, [items, lang, metricName, selectedItem, onSelectItem]);

  return <div ref={chartRef} className="w-full h-56 cursor-pointer" />;
}

function RankedLeaderboard({ items, metricName, selectedItem, onSelectItem }) {
  const maxVal = Math.max(...items.map((i) => Number(i.value) || 0), 1);

  return (
    <div className="h-56 overflow-y-auto pr-1 space-y-2">
      {items.map((item, idx) => {
        const fullName = item.full_name || item.name;
        const val = Number(item.value) || 0;
        const widthPct = Math.max(4, Math.round((val / maxVal) * 100));
        const isSelected = selectedItem && selectedItem === fullName;
        const barColor = isSelected ? "#F59E0B" : PALETTE[idx % PALETTE.length];

        return (
          <button
            key={`${fullName}-${idx}`}
            type="button"
            onClick={() => onSelectItem && onSelectItem(selectedItem === fullName ? "" : fullName)}
            className={`w-full text-left rounded-xl p-2 border transition ${
              isSelected
                ? "bg-amber-50 border-amber-400 shadow-sm"
                : selectedItem
                  ? "bg-slate-50/70 border-slate-200 opacity-60 hover:opacity-100"
                  : "bg-[#FFFDF7] border-amber-100 hover:border-[#0E5A3E]"
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs mb-1">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-5 h-5 rounded-md text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                  style={{ backgroundColor: barColor }}
                >
                  #{idx + 1}
                </span>
                <span className="font-semibold text-[#0B3D2E] truncate" title={fullName}>
                  {fullName}
                </span>
              </div>
              <div className="shrink-0 text-right">
                <span className="font-bold text-[#0B3D2E]">{formatMetricValue(val, metricName, 0)}</span>
                <span className="text-[10px] text-slate-500 ml-1">({item.percent}%)</span>
              </div>
            </div>
            <div className="w-full h-1.5 bg-amber-100/70 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${widthPct}%`, backgroundColor: barColor }}
              />
            </div>
          </button>
        );
      })}
    </div>
  );
}

export default function Charts({
  summary,
  numericColumns = [],
  activeMetric = "",
  onMetricChange,
  selectedItem = "",
  onSelectItem,
  focusSection = "",
}) {
  const { lang, showToast, t } = useApp();
  const [period, setPeriod] = useState("Week");
  const [topN, setTopN] = useState(5);
  const [viewMode, setViewMode] = useState("bar");
  const [speakingCard, setSpeakingCard] = useState("");

  useEffect(() => () => stopSpeaking(), []);

  const trendData = useMemo(() => {
    const raw = Array.isArray(summary?.trend) && summary.trend.length ? summary.trend : [summary?.total_sales || 0];
    const mult = period === "Month" ? 4 : period === "Year" ? 12 : 1;
    const isCurr = isCurrencyMetric(activeMetric);
    return raw.map((val, idx) => {
      const primary = Number((Number(val || 0) * mult).toFixed(2));
      const secondary = isCurr ? Number((primary * 0.22).toFixed(2)) : primary;
      return {
        label: period === "Week" ? `D${idx + 1}` : period === "Month" ? `W${idx + 1}` : `M${idx + 1}`,
        Sales: primary,
        ...(isCurr ? { Profit: secondary } : {}),
      };
    });
  }, [summary, period, activeMetric]);

  const allItems = useMemo(() => (Array.isArray(summary?.top_items) ? summary.top_items : []), [summary]);
  const items = useMemo(() => allItems.slice(0, topN), [allItems, topN]);
  const isCurr = isCurrencyMetric(activeMetric);

  const handleExplainCard = (cardKey) => {
    if (speakingCard === cardKey) {
      stopSpeaking();
      setSpeakingCard("");
      return;
    }
    const totalVal = formatMetricValue(summary?.total_sales || 0, activeMetric, 0);
    const top1 = items[0];
    let script = "";
    if (cardKey === "sales") {
      script =
        lang === "kn"
          ? `ಮಾರಾಟ ವಿವರ: ಒಟ್ಟು ${activeMetric} ${totalVal} ಆಗಿದೆ. ${period} ಟ್ರೆಂಡ್ ಚಾರ್ಟ್ ನಿಮ್ಮ ವ್ಯಾಪಾರದ ಏರಿಳಿತವನ್ನು ತೋರಿಸುತ್ತದೆ.`
          : `Sales overview: Total ${activeMetric} is ${totalVal}. The ${period} trend chart shows how your numbers move across records.`;
    } else if (cardKey === "top_items") {
      script = top1
        ? lang === "kn"
          ? `ಹೆಚ್ಚು ಮಾರಾಟವಾದ ವಸ್ತುಗಳಲ್ಲಿ ${top1.full_name || top1.name} ಮೊದಲ ಸ್ಥಾನದಲ್ಲಿದೆ (${top1.percent} ಪ್ರತಿಶತ ಪಾಲು). ಯಾವುದೇ ವಸ್ತುವಿನ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ ವಿವರ ನೋಡಿ.`
          : `In top selling items, ${top1.full_name || top1.name} leads with ${top1.percent} percent share. Click any slice to filter the table below.`
        : "No item breakdown available yet.";
    } else {
      script = top1
        ? lang === "kn"
          ? `ಟಾಪ್ ${items.length} ವಸ್ತುಗಳ ಪಟ್ಟಿಯಲ್ಲಿ ${top1.full_name || top1.name} ಅಗ್ರಸ್ಥಾನದಲ್ಲಿದೆ. ಮೌಲ್ಯ ${formatMetricValue(top1.value, activeMetric, 0)}.`
          : `In the top ${items.length} breakdown, ${top1.full_name || top1.name} is ranked #1 with ${formatMetricValue(top1.value, activeMetric, 0)}.`
        : "No breakdown data available.";
    }
    setSpeakingCard(cardKey);
    speakText(script, {
      langHint: lang === "kn" ? "kn-IN" : "en-IN",
      onEnd: () => setSpeakingCard(""),
      onError: (msg) => {
        setSpeakingCard("");
        showToast(msg, true);
      },
    });
  };

  const ExplainBtn = ({ cardKey }) => (
    <button
      type="button"
      onClick={() => handleExplainCard(cardKey)}
      className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FFF8E7] hover:bg-[#E9F4EA] text-[#0E5A3E] border border-amber-200 transition"
      title={t("explain_voice")}
    >
      {speakingCard === cardKey ? <Square size={10} /> : <Volume2 size={11} />}
      <span>{speakingCard === cardKey ? t("stop_voice") : t("explain_voice")}</span>
    </button>
  );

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

      {/* 3-Column Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* a) 2D Line Chart */}
        <div
          id="chart-sales"
          className={`bg-white card-20 border p-4 shadow-sm transition ${
            focusSection === "sales" ? "border-[#0E5A3E] ring-2 ring-[#0E5A3E]/30" : "border-amber-200/80"
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-bold text-[#0B3D2E]">{t("sales_overview")}</h4>
              <ExplainBtn cardKey="sales" />
            </div>
            <div className="flex gap-1 bg-[#FFF8E7] p-0.5 rounded-lg border border-amber-200">
              {["Week", "Month", "Year"].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriod(p)}
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-md transition ${
                    period === p ? "bg-[#0E5A3E] text-white" : "text-slate-600"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div className="w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3E5C3" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} width={45} />
                <Tooltip content={<BilingualTooltip lang={lang} metricName={activeMetric} />} />
                <Line type="monotone" dataKey="Sales" stroke="#0E5A3E" strokeWidth={2.5} dot={{ r: 3 }} />
                {isCurr ? (
                  <Line type="monotone" dataKey="Profit" stroke="#F59E0B" strokeWidth={2} dot={{ r: 3 }} />
                ) : null}
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* b) Donut Top Items */}
        <div
          id="chart-top-items"
          className={`bg-white card-20 border p-4 shadow-sm transition ${
            focusSection === "top_items" ? "border-[#0E5A3E] ring-2 ring-[#0E5A3E]/30" : "border-amber-200/80"
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <h4 className="text-sm font-bold text-[#0B3D2E]">{t("top_selling_items")}</h4>
            <ExplainBtn cardKey="top_items" />
          </div>
          {items.length ? (
            <EChartsDonut
              items={items}
              lang={lang}
              metricName={activeMetric}
              selectedItem={selectedItem}
              onSelectItem={onSelectItem}
            />
          ) : (
            <p className="text-xs text-slate-400 text-center py-20">{t("upload_empty")}</p>
          )}
        </div>

        {/* c) Interactive Bar Chart OR Ranked Leaderboard */}
        <div
          id="chart-breakdown"
          className={`bg-white card-20 border p-4 shadow-sm transition ${
            focusSection === "breakdown" ? "border-[#0E5A3E] ring-2 ring-[#0E5A3E]/30" : "border-amber-200/80"
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <h4 className="text-sm font-bold text-[#0B3D2E]">
              {viewMode === "rank" ? t("ranked_items") : t("best_days")}
            </h4>
            <ExplainBtn cardKey="breakdown" />
          </div>
          {viewMode === "rank" && items.length > 0 ? (
            <RankedLeaderboard
              items={items}
              metricName={activeMetric}
              selectedItem={selectedItem}
              onSelectItem={onSelectItem}
            />
          ) : (
            <div className="w-full h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={items.length ? items : trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3E5C3" />
                  <XAxis dataKey={items.length ? "name" : "label"} tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} width={45} />
                  <Tooltip content={<BilingualTooltip lang={lang} metricName={activeMetric} />} />
                  <Bar
                    dataKey={items.length ? "value" : "Sales"}
                    radius={[6, 6, 0, 0]}
                    className="cursor-pointer"
                    onClick={(entry) => {
                      if (!onSelectItem || !items.length) return;
                      const fullName = entry?.full_name || entry?.name;
                      if (fullName) onSelectItem(selectedItem === fullName ? "" : fullName);
                    }}
                  >
                    {(items.length ? items : trendData).map((entry, idx) => {
                      const fullName = entry.full_name || entry.name;
                      const isSelected = selectedItem && selectedItem === fullName;
                      const fill = isSelected
                        ? "#F59E0B"
                        : selectedItem
                          ? "#CBD5E1"
                          : PALETTE[idx % PALETTE.length];
                      return <Cell key={`cell-${idx}`} fill={fill} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
