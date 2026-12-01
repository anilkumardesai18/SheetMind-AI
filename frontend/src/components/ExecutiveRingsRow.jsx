import React, { useEffect, useMemo, useRef } from "react";
import * as echarts from "echarts";
import { useApp } from "../context/AppContext";

function CircularRing({ percent, color }) {
  const pct = Math.max(0, Math.min(100, Number(percent) || 0));
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;

  return (
    <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
      <svg className="w-16 h-16 -rotate-90" viewBox="0 0 64 64">
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke="#F3E5C3"
          strokeWidth="6"
        />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700"
        />
      </svg>
      <span className="absolute text-xs font-extrabold text-[#0B3D2E]">
        {Math.round(pct)}%
      </span>
    </div>
  );
}

function SpeedometerGauge({ score, label }) {
  const chartRef = useRef(null);

  useEffect(() => {
    if (!chartRef.current) return undefined;
    const instance = echarts.init(chartRef.current);
    const clamped = Math.max(0, Math.min(100, Math.round(Number(score) || 0)));

    instance.setOption({
      series: [
        {
          type: "gauge",
          startAngle: 180,
          endAngle: 0,
          center: ["50%", "78%"],
          radius: "105%",
          min: 0,
          max: 100,
          splitNumber: 4,
          axisLine: {
            lineStyle: {
              width: 10,
              color: [
                [0.35, "#EF4444"],
                [0.7, "#F59E0B"],
                [1, "#0E5A3E"],
              ],
            },
          },
          pointer: {
            icon: "path://M12.8,0.7l12,40.1H0.7L12.8,0.7z",
            length: "48%",
            width: 5,
            offsetCenter: [0, "-10%"],
            itemStyle: { color: "#0B3D2E" },
          },
          axisTick: { show: false },
          splitLine: { show: false },
          axisLabel: {
            color: "#64748B",
            fontSize: 8.5,
            distance: -22,
            formatter: (v) => (v === 0 || v === 50 || v === 100 ? `${v}%` : ""),
          },
          title: { show: false },
          detail: {
            valueAnimation: true,
            offsetCenter: [0, "18%"],
            fontSize: 12,
            fontWeight: "bold",
            color: "#0B3D2E",
            formatter: "{value}%",
          },
          data: [{ value: clamped, name: label }],
        },
      ],
    });

    const onResize = () => instance.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      instance.dispose();
    };
  }, [score, label]);

  return <div ref={chartRef} className="w-full h-28" />;
}

export default function ExecutiveRingsRow({ items = [], rows = [], activeMetric = "", rowsCount = 0 }) {
  const { lang, t } = useApp();

  const metrics = useMemo(() => {
    const top1Pct = items[0] ? Number(items[0].percent) || 0 : 0;
    const top3Pct = items
      .slice(0, 3)
      .reduce((acc, it) => acc + (Number(it.percent) || 0), 0);

    let activeRowsPct = 100;
    if (rows.length > 0 && activeMetric) {
      const activeCount = rows.filter((r) => (Number(r[activeMetric]) || 0) > 0).length;
      activeRowsPct = Math.round((activeCount / rows.length) * 100);
    } else if (rowsCount === 0) {
      activeRowsPct = 0;
    }

    let aboveAvgPct = 0;
    if (items.length > 0) {
      const avgItemVal =
        items.reduce((acc, it) => acc + (Number(it.value) || 0), 0) / items.length;
      const aboveCount = items.filter((it) => (Number(it.value) || 0) >= avgItemVal).length;
      aboveAvgPct = Math.round((aboveCount / items.length) * 100);
    }

    // Balanced performance score combining data completeness + healthy item spread
    const diversityScore = Math.max(0, 100 - Math.max(0, top1Pct - 35));
    const perfScore = items.length
      ? Math.round(activeRowsPct * 0.5 + diversityScore * 0.5)
      : activeRowsPct;

    return { top1Pct, top3Pct, activeRowsPct, aboveAvgPct, perfScore };
  }, [items, rows, activeMetric, rowsCount]);

  const cards = [
    {
      num: "01",
      title: t("top_item_share"),
      pct: metrics.top1Pct,
      color: "#0E5A3E",
      desc: items[0]
        ? `${items[0].name}`
        : lang === "kn"
          ? "ಮಾಹಿತಿ ಇಲ್ಲ"
          : "No data",
    },
    {
      num: "02",
      title: t("top3_share"),
      pct: Math.min(100, metrics.top3Pct),
      color: "#147A55",
      desc:
        lang === "kn"
          ? "ಟಾಪ್ 3 ವಸ್ತುಗಳ ಪಾಲು"
          : "Combined top 3 items",
    },
    {
      num: "03",
      title: t("active_records"),
      pct: metrics.activeRowsPct,
      color: "#38BDF8",
      desc:
        lang === "kn"
          ? `${rowsCount} ದಾಖಲೆಗಳು`
          : `${rowsCount} total records`,
    },
    {
      num: "04",
      title: t("above_avg_share"),
      pct: metrics.aboveAvgPct,
      color: "#F59E0B",
      desc:
        lang === "kn"
          ? "ಸರಾಸರಿಗಿಂತ ಉತ್ತಮ ವಸ್ತುಗಳು"
          : "Items beating average",
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      {cards.map((c) => (
        <div
          key={c.num}
          className="bg-white card-20 border border-amber-200/80 p-3.5 shadow-sm flex items-center gap-3 hover:shadow-md transition"
        >
          <CircularRing percent={c.pct} color={c.color} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-extrabold text-[#0B3D2E]">{c.num}</span>
              <span className="text-[11px] font-bold text-[#0E5A3E] truncate">{c.title}</span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5 truncate" title={c.desc}>
              {c.desc}
            </p>
          </div>
        </div>
      ))}

      {/* 5th Card: Speedometer Gauge */}
      <div className="bg-white card-20 border border-amber-200/80 p-3 shadow-sm flex flex-col justify-between hover:shadow-md transition">
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-bold text-[#0B3D2E]">{t("perf_gauge")}</span>
          <span className="text-[10px] font-semibold text-emerald-700 bg-[#E9F4EA] px-2 py-0.5 rounded-full">
            0–100%
          </span>
        </div>
        <SpeedometerGauge score={metrics.perfScore} label={t("perf_gauge")} />
      </div>
    </div>
  );
}

