import React, { useEffect, useRef } from "react";
import * as echarts from "echarts";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Square, Volume2 } from "lucide-react";
import { useApp } from "../context/AppContext";
import { formatMetricValue, isCurrencyMetric } from "../utils/formatters";

const PALETTE = ["#0E5A3E", "#38BDF8", "#F59E0B", "#147A55", "#6366F1", "#10B981", "#EC4899", "#8B5CF6", "#14B8A6", "#F97316"];

function BilingualAreaTooltip({ active, payload, label, lang, metricName }) {
  if (!active || !payload || !payload.length) return null;
  const showCurr = isCurrencyMetric(metricName);
  return (
    <div className="bg-white border border-amber-200 rounded-xl px-3 py-2 shadow-md text-xs">
      <p className="font-bold text-[#0B3D2E] mb-1">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name} className="text-slate-700">
          {entry.name}:{" "}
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

function CenterDonut({ items, lang, metricName, totalSales, selectedItem, onSelectItem }) {
  const chartRef = useRef(null);

  useEffect(() => {
    if (!chartRef.current || !items.length) return undefined;
    const instance = echarts.init(chartRef.current);
    const showCurr = isCurrencyMetric(metricName);
    const centerTotal = showCurr
      ? `₹${Number(totalSales || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`
      : Number(totalSales || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 });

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
      title: {
        text: centerTotal,
        subtext: lang === "kn" ? `${items.length} ವಸ್ತುಗಳು` : `${items.length} items`,
        left: "center",
        top: "38%",
        textStyle: { fontSize: 15, fontWeight: "bold", color: "#0B3D2E" },
        subtextStyle: { fontSize: 10, color: "#64748B" },
      },
      color: PALETTE,
      series: [
        {
          name: "Top Items",
          type: "pie",
          radius: ["54%", "78%"],
          center: ["50%", "50%"],
          animationType: "expansion",
          animationDuration: 700,
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 5, borderColor: "#fff", borderWidth: 2 },
          label: { show: false },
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
  }, [items, lang, metricName, totalSales, selectedItem, onSelectItem]);

  return <div ref={chartRef} className="w-full h-48 cursor-pointer" />;
}

export default function ExecutiveMiddleGrid({
  trendData = [],
  items = [],
  totalSales = 0,
  metricStats = null,
  activeMetric = "",
  period = "Week",
  onPeriodChange,
  selectedItem = "",
  onSelectItem,
  focusSection = "",
  speakingCard = "",
  onExplainCard,
}) {
  const { lang, t } = useApp();
  const isCurr = isCurrencyMetric(activeMetric);

  const avgVal = metricStats?.avg ?? (items.length ? totalSales / items.length : 0);
  const maxVal = metricStats?.max ?? Math.max(...items.map((i) => Number(i.value) || 0), 0);
  const minVal = metricStats?.min ?? Math.min(...items.map((i) => Number(i.value) || 0), 0);

  const sparkSeries = React.useMemo(() => {
    let cum = 0;
    let runMax = 0;
    let runMin = trendData.length ? Number(trendData[0].Sales) || 0 : 0;
    return trendData.map((d) => {
      const v = Number(d.Sales) || 0;
      cum += v;
      runMax = Math.max(runMax, v);
      runMin = Math.min(runMin, v);
      return { label: d.label, total: cum, avg: v, max: runMax, min: runMin };
    });
  }, [trendData]);

  const sparkCards = [
    { key: "total", dataKey: "total", label: t("stat_total"), value: totalSales, color: "#0E5A3E" },
    { key: "avg", dataKey: "avg", label: t("stat_avg"), value: avgVal, color: "#147A55" },
    { key: "max", dataKey: "max", label: t("stat_max"), value: maxVal, color: "#38BDF8" },
    { key: "min", dataKey: "min", label: t("stat_min"), value: minVal, color: "#F59E0B" },
  ];

  const periodLabels =
    lang === "kn"
      ? { Week: "ವಾರ", Month: "ತಿಂಗಳು", Year: "ವರ್ಷ" }
      : { Week: "Week", Month: "Month", Year: "Year" };

  const miniTableItems = items.slice(0, 5);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* Left Wide Panel: Dual Area Trend + 4 Stacked Sparklines */}
      <div
        id="chart-sales"
        className={`xl:col-span-8 bg-white card-20 border p-4 sm:p-5 shadow-sm transition ${
          focusSection === "sales" ? "border-[#0E5A3E] ring-2 ring-[#0E5A3E]/30" : "border-amber-200/80"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <div>
              <h4 className="text-sm sm:text-base font-bold text-[#0B3D2E]">{t("sales_overview")}</h4>
              <p className="text-xs font-extrabold text-[#147A55]">
                {formatMetricValue(totalSales, activeMetric, 2)}{" "}
                <span className="text-[11px] font-normal text-slate-500">({activeMetric})</span>
              </p>
            </div>
            {onExplainCard ? (
              <button
                type="button"
                onClick={() => onExplainCard("sales")}
                className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1 rounded-full bg-[#FFF8E7] hover:bg-[#E9F4EA] text-[#0E5A3E] border border-amber-200 transition"
              >
                {speakingCard === "sales" ? <Square size={10} /> : <Volume2 size={11} />}
                <span>{speakingCard === "sales" ? t("stop_voice") : t("explain_voice")}</span>
              </button>
            ) : null}
          </div>

          <div className="flex gap-1 bg-[#FFF8E7] p-0.5 rounded-lg border border-amber-200">
            {["Week", "Month", "Year"].map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => onPeriodChange(p)}
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-md transition ${
                  period === p ? "bg-[#0E5A3E] text-white" : "text-slate-600 hover:text-[#0B3D2E]"
                }`}
              >
                {periodLabels[p]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* Dual Area Chart */}
          <div className="lg:col-span-7 w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trendData}>
                <defs>
                  <linearGradient id="smGradSales" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0E5A3E" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#0E5A3E" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="smGradProfit" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3E5C3" />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} width={46} />
                <Tooltip content={<BilingualAreaTooltip lang={lang} metricName={activeMetric} />} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area
                  type="monotone"
                  dataKey="Sales"
                  name={isCurr ? t("legend_sales") : activeMetric || t("legend_sales")}
                  stroke="#0E5A3E"
                  strokeWidth={2.5}
                  fill="url(#smGradSales)"
                />
                {isCurr ? (
                  <Area
                    type="monotone"
                    dataKey="Profit"
                    name={t("legend_profit")}
                    stroke="#F59E0B"
                    strokeWidth={2}
                    fill="url(#smGradProfit)"
                  />
                ) : null}
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* 4 Stacked Mini-KPI Sparklines */}
          <div className="lg:col-span-5 space-y-2.5">
            {sparkCards.map((sc) => (
              <div
                key={sc.key}
                className="rounded-xl bg-[#FFFDF7] border border-amber-200/80 px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {sc.label}
                  </p>
                  <p className="text-sm sm:text-base font-extrabold text-[#0B3D2E] truncate">
                    {formatMetricValue(sc.value, activeMetric, isCurr ? 0 : 1)}
                  </p>
                </div>
                <div className="w-24 h-10 shrink-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={sparkSeries}>
                      <Area
                        type="monotone"
                        dataKey={sc.dataKey}
                        stroke={sc.color}
                        strokeWidth={2}
                        fill={sc.color}
                        fillOpacity={0.18}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Panel: Center-Label Donut + Compact Top-5 Mini Table */}
      <div
        id="chart-top-items"
        className={`xl:col-span-4 bg-white card-20 border p-4 sm:p-5 shadow-sm flex flex-col justify-between transition ${
          focusSection === "top_items" ? "border-[#0E5A3E] ring-2 ring-[#0E5A3E]/30" : "border-amber-200/80"
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-1">
          <h4 className="text-sm font-bold text-[#0B3D2E]">{t("top_selling_items")}</h4>
          {onExplainCard ? (
            <button
              type="button"
              onClick={() => onExplainCard("top_items")}
              className="inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-[#FFF8E7] hover:bg-[#E9F4EA] text-[#0E5A3E] border border-amber-200 transition"
            >
              {speakingCard === "top_items" ? <Square size={10} /> : <Volume2 size={11} />}
              <span>{speakingCard === "top_items" ? t("stop_voice") : t("explain_voice")}</span>
            </button>
          ) : null}
        </div>

        {items.length ? (
          <>
            <CenterDonut
              items={items}
              lang={lang}
              metricName={activeMetric}
              totalSales={totalSales}
              selectedItem={selectedItem}
              onSelectItem={onSelectItem}
            />
            <div className="overflow-x-auto border border-amber-200/80 rounded-xl mt-2">
              <table className="min-w-full text-[11px] text-left">
                <thead className="bg-[#0B3D2E] text-white">
                  <tr>
                    <th className="px-2 py-1.5 font-semibold">{t("col_rank")}</th>
                    <th className="px-2 py-1.5 font-semibold">{t("col_item")}</th>
                    <th className="px-2 py-1.5 font-semibold text-right">{t("col_value")}</th>
                    <th className="px-2 py-1.5 font-semibold text-right">{t("col_share")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-amber-100">
                  {miniTableItems.map((it, idx) => {
                    const fullName = it.full_name || it.name;
                    const isSelected = selectedItem && selectedItem === fullName;
                    return (
                      <tr
                        key={`${fullName}-${idx}`}
                        onClick={() => onSelectItem && onSelectItem(selectedItem === fullName ? "" : fullName)}
                        className={`cursor-pointer transition ${
                          isSelected ? "bg-amber-100 font-bold" : "hover:bg-[#FFF8E7]"
                        }`}
                      >
                        <td className="px-2 py-1.5 font-bold text-[#0E5A3E]">{idx + 1}</td>
                        <td className="px-2 py-1.5 text-[#0B3D2E] truncate max-w-[110px]" title={fullName}>
                          {it.name}
                        </td>
                        <td className="px-2 py-1.5 text-right font-semibold text-[#0B3D2E] tabular-nums">
                          {formatMetricValue(it.value, activeMetric, 0)}
                        </td>
                        <td className="px-2 py-1.5 text-right text-slate-600">{it.percent}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className="text-xs text-slate-400 text-center py-20">{t("upload_empty")}</p>
        )}
      </div>
    </div>
  );
}

