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
import { BarChart3, FilterX, ListOrdered } from "lucide-react";
import { useApp } from "../context/AppContext";

const PALETTE = ["#0E5A3E", "#38BDF8", "#F59E0B", "#147A55", "#6366F1", "#10B981", "#EC4899", "#8B5CF6", "#14B8A6", "#F97316"];

function BilingualTooltip({ active, payload, label, lang }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div className="bg-white border border-amber-200 rounded-xl px-3 py-2 shadow-md text-xs">
      <p className="font-bold text-[#0B3D2E] mb-1">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name} className="text-slate-700">
          {lang === "kn" ? `${entry.name} (ಮೌಲ್ಯ): ` : `${entry.name}: `}
          <strong>₹{Number(entry.value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}</strong>
        </p>
      ))}
    </div>
  );
}

function EChartsDonut({ items, lang, selectedItem, onSelectItem }) {
  const chartRef = useRef(null);

  useEffect(() => {
    if (!chartRef.current || !items.length) return undefined;
    const instance = echarts.init(chartRef.current);
    instance.setOption({
      tooltip: {
        trigger: "item",
        formatter: (params) => {
          const lbl = lang === "kn" ? "ಮಾರಾಟ" : "Value";
          return `<strong>${params.data.full_name || params.name}</strong><br/>${lbl}: ₹${Number(params.value).toLocaleString("en-IN")} (${params.percent}%)`;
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
  }, [items, lang, selectedItem, onSelectItem]);

  return <div ref={chartRef} className="w-full h-56 cursor-pointer" />;
}

function RankedLeaderboard({ items, selectedItem, onSelectItem }) {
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
                <span className="font-bold text-[#0B3D2E]">
                  ₹{val.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                </span>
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
}) {
  const { lang, t } = useApp();
  const [period, setPeriod] = useState("Week");
  const [topN, setTopN] = useState(5);
  const [viewMode, setViewMode] = useState("bar");

  const trendData = useMemo(() => {
    const raw = Array.isArray(summary?.trend) && summary.trend.length ? summary.trend : [summary?.total_sales || 0];
    const mult = period === "Month" ? 4 : period === "Year" ? 12 : 1;
    return raw.map((val, idx) => {
      const sales = Number((Number(val || 0) * mult).toFixed(2));
      const profit = Number((sales * 0.22).toFixed(2));
      return {
        label: period === "Week" ? `D${idx + 1}` : period === "Month" ? `W${idx + 1}` : `M${idx + 1}`,
        Sales: sales,
        Profit: profit,
      };
    });
  }, [summary, period]);

  const allItems = useMemo(() => (Array.isArray(summary?.top_items) ? summary.top_items : []), [summary]);
  const items = useMemo(() => allItems.slice(0, topN), [allItems, topN]);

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
        {/* a) 2D Line Chart Sales vs Profit */}
        <div className="bg-white card-20 border border-amber-200/80 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h4 className="text-sm font-bold text-[#0B3D2E]">{t("sales_overview")}</h4>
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
                <Tooltip content={<BilingualTooltip lang={lang} />} />
                <Line type="monotone" dataKey="Sales" stroke="#0E5A3E" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="Profit" stroke="#F59E0B" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* b) Donut Top Items (Click to filter) */}
        <div className="bg-white card-20 border border-amber-200/80 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h4 className="text-sm font-bold text-[#0B3D2E]">{t("top_selling_items")}</h4>
            <span className="text-[10px] text-slate-400">Click slice to filter</span>
          </div>
          {items.length ? (
            <EChartsDonut items={items} lang={lang} selectedItem={selectedItem} onSelectItem={onSelectItem} />
          ) : (
            <p className="text-xs text-slate-400 text-center py-20">{t("upload_empty")}</p>
          )}
        </div>

        {/* c) Interactive Bar Chart OR Ranked Leaderboard */}
        <div className="bg-white card-20 border border-amber-200/80 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h4 className="text-sm font-bold text-[#0B3D2E]">
              {viewMode === "rank" ? t("ranked_items") : t("best_days")}
            </h4>
            <span className="text-[10px] text-slate-400">Click to filter</span>
          </div>
          {viewMode === "rank" && items.length > 0 ? (
            <RankedLeaderboard items={items} selectedItem={selectedItem} onSelectItem={onSelectItem} />
          ) : (
            <div className="w-full h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={items.length ? items : trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#F3E5C3" />
                  <XAxis dataKey={items.length ? "name" : "label"} tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} width={45} />
                  <Tooltip content={<BilingualTooltip lang={lang} />} />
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
