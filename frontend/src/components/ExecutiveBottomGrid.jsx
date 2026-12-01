import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Square, Volume2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import { formatMetricValue, isCurrencyMetric } from "../utils/formatters";

const PALETTE = ["#0E5A3E", "#38BDF8", "#F59E0B", "#147A55", "#6366F1", "#10B981", "#EC4899", "#8B5CF6", "#14B8A6", "#F97316"];

function BilingualTooltip({ active, payload, label, lang, metricName }) {
  if (!active || !payload || !payload.length) return null;
  const showCurr = isCurrencyMetric(metricName);
  return (
    <div className="bg-white border border-amber-200 rounded-xl px-3 py-2 shadow-md text-xs">
      <p className="font-bold text-[#0B3D2E] mb-1">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name} className="text-slate-700">
          {lang === "kn" ? `${metricName || entry.name} (ಮೌಲ್ಯ): ` : `${metricName || entry.name}: `}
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

function RankedLeaderboard({ items, metricName, selectedItem, onSelectItem }) {
  const maxVal = Math.max(...items.map((i) => Number(i.value) || 0), 1);

  return (
    <div className="h-60 overflow-y-auto pr-1 space-y-2">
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

export default function ExecutiveBottomGrid({
  items = [],
  lowItems = [],
  trendData = [],
  metricStats = null,
  rowsCount = 0,
  activeMetric = "",
  viewMode = "bar",
  selectedItem = "",
  onSelectItem,
  focusSection = "",
  speakingCard = "",
  onExplainCard,
}) {
  const { lang, t } = useApp();
  const chartItems = lowItems.length > 0 ? lowItems : items;
  const isCurr = isCurrencyMetric(activeMetric);
  const leftTitle =
    lowItems.length > 0
      ? lang === "kn"
        ? "ಕಡಿಮೆ ಮಾರಾಟವಾದ ವಸ್ತುಗಳು"
        : "Slow-Moving / Low Performing Items"
      : viewMode === "rank"
        ? t("ranked_items")
        : t("best_days");

  const top1 = items[0];
  const benchmarks = [
    {
      num: "01",
      title: lang === "kn" ? "ಗರಿಷ್ಠ ದಾಖಲೆ" : "Peak Record",
      val: formatMetricValue(metricStats?.max ?? top1?.value ?? 0, activeMetric, 0),
      sub: top1 ? top1.name : activeMetric,
      filterName: top1 ? top1.full_name || top1.name : "",
    },
    {
      num: "02",
      title: lang === "kn" ? "ಸರಾಸರಿ" : "Average",
      val: formatMetricValue(metricStats?.avg ?? 0, activeMetric, isCurr ? 0 : 1),
      sub: lang === "kn" ? "ಪ್ರತಿ ದಾಖಲೆ" : "Per record",
      filterName: "",
    },
    {
      num: "03",
      title: lang === "kn" ? "ಅಗ್ರ ಪಾಲು" : "Top Share",
      val: top1 ? `${top1.percent}%` : "0%",
      sub: top1 ? top1.name : "-",
      filterName: top1 ? top1.full_name || top1.name : "",
    },
    {
      num: "04",
      title: lang === "kn" ? "ಕನಿಷ್ಠ ದಾಖಲೆ" : "Lowest Record",
      val: formatMetricValue(metricStats?.min ?? lowItems[0]?.value ?? 0, activeMetric, 0),
      sub: lowItems[0] ? lowItems[0].name : activeMetric,
      filterName: lowItems[0] ? lowItems[0].full_name || lowItems[0].name : "",
    },
    {
      num: "05",
      title: lang === "kn" ? "ಒಟ್ಟು ದಾಖಲೆ" : "Total Rows",
      val: String(rowsCount),
      sub: lang === "kn" ? "ಶೀಟ್ ಸಾಲುಗಳು" : "Records in sheet",
      filterName: "",
    },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Left: Slow-Moving Items Bar Chart OR Leaderboard */}
      <div
        id="chart-breakdown"
        className={`bg-white card-20 border p-4 sm:p-5 shadow-sm transition ${
          focusSection === "breakdown" ? "border-[#0E5A3E] ring-2 ring-[#0E5A3E]/30" : "border-amber-200/80"
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h4 className="text-sm font-bold text-[#0B3D2E]">{leftTitle}</h4>
          {onExplainCard ? (
            <button
              type="button"
              onClick={() => onExplainCard("breakdown")}
              className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FFF8E7] hover:bg-[#E9F4EA] text-[#0E5A3E] border border-amber-200 transition"
            >
              {speakingCard === "breakdown" ? <Square size={10} /> : <Volume2 size={11} />}
              <span>{speakingCard === "breakdown" ? t("stop_voice") : t("explain_voice")}</span>
            </button>
          ) : null}
        </div>

        {viewMode === "rank" && chartItems.length > 0 ? (
          <RankedLeaderboard
            items={chartItems}
            metricName={activeMetric}
            selectedItem={selectedItem}
            onSelectItem={onSelectItem}
          />
        ) : (
          <div className="w-full h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartItems.length ? chartItems : trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3E5C3" vertical={false} />
                <XAxis
                  dataKey={chartItems.length ? "name" : "label"}
                  interval={0}
                  height={36}
                  tick={{ fontSize: 10 }}
                  tickFormatter={(v) => (String(v).length > 11 ? `${String(v).slice(0, 10)}…` : v)}
                />
                <YAxis tick={{ fontSize: 10 }} width={45} />
                <Tooltip content={<BilingualTooltip lang={lang} metricName={activeMetric} />} />
                <Bar
                  dataKey={chartItems.length ? "value" : "Sales"}
                  radius={[6, 6, 0, 0]}
                  background={{ fill: "#FBF6EA", radius: 6 }}
                  className="cursor-pointer"
                  onClick={(entry) => {
                    if (!onSelectItem || !chartItems.length) return;
                    const fullName = entry?.full_name || entry?.name;
                    if (fullName) onSelectItem(selectedItem === fullName ? "" : fullName);
                  }}
                >
                  {(chartItems.length ? chartItems : trendData).map((entry, idx) => {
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

      {/* Right: Key Performance Benchmarks Timeline */}
      <div className="bg-white card-20 border border-amber-200/80 p-4 sm:p-5 shadow-sm flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h4 className="text-sm font-bold text-[#0B3D2E]">
            {lang === "kn" ? "ಪ್ರಮುಖ ಕಾರ್ಯಕ್ಷಮತೆ ಮಾನದಂಡಗಳು" : "Key Performance Benchmarks"}
          </h4>
          <span className="text-[10px] text-slate-400">
            {lang === "kn" ? "ಫಿಲ್ಟರ್ ಮಾಡಲು ಕ್ಲಿಕ್ ಮಾಡಿ" : "Click item to filter"}
          </span>
        </div>

        <div className="relative py-6 overflow-x-auto">
          <div className="hidden sm:block absolute left-6 right-6 top-1/2 -translate-y-1/2 h-1 bg-[#E9F4EA] rounded-full" />

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 relative z-10">
            {benchmarks.map((b, idx) => {
              const isSelected = b.filterName && selectedItem === b.filterName;
              const isTop = idx % 2 === 0;
              return (
                <button
                  key={b.num}
                  type="button"
                  onClick={() =>
                    b.filterName && onSelectItem && onSelectItem(selectedItem === b.filterName ? "" : b.filterName)
                  }
                  className={`flex flex-col items-center text-center p-2.5 rounded-xl border transition ${
                    isSelected
                      ? "bg-amber-50 border-amber-400 shadow-sm"
                      : "bg-[#FFFDF7] border-amber-200/80 hover:border-[#0E5A3E]"
                  } ${isTop ? "sm:-translate-y-2" : "sm:translate-y-2"} ${!b.filterName ? "cursor-default" : "cursor-pointer"}`}
                >
                  <span
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full text-white mb-1.5 ${
                      isSelected ? "bg-[#F59E0B]" : "bg-[#0E5A3E]"
                    }`}
                  >
                    {b.num}
                  </span>
                  <span className="text-[11px] font-bold text-[#0B3D2E] line-clamp-1">{b.title}</span>
                  <span className="text-xs font-extrabold text-[#147A55] mt-0.5">{b.val}</span>
                  <span className="text-[10px] text-slate-500 truncate max-w-full" title={b.sub}>
                    {b.sub}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
