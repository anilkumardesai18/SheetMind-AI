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
import { Canvas } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { Box, BarChart3, FilterX } from "lucide-react";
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

function Bar3DScene({ items, selectedItem, onSelectItem }) {
  const [hovered, setHovered] = useState(null);
  const maxVal = Math.max(...items.map((i) => Number(i.value) || 1), 1);

  return (
    <Canvas camera={{ position: [0, 3.2, Math.max(5.5, items.length * 1.15)], fov: 45 }} className="w-full h-64 rounded-xl bg-[#FFFDF7]">
      <ambientLight intensity={0.75} />
      <directionalLight position={[4, 6, 4]} intensity={0.9} />
      <OrbitControls enableZoom={false} autoRotate autoRotateSpeed={1.6} />
      {items.map((item, idx) => {
        const fullName = item.full_name || item.name;
        const h = Math.max(0.35, ((Number(item.value) || 0) / maxVal) * 2.8);
        const x = (idx - (items.length - 1) / 2) * 1.3;
        const isSelected = selectedItem === fullName;
        const color = isSelected ? "#F59E0B" : PALETTE[idx % PALETTE.length];
        return (
          <group key={`${fullName}-${idx}`} position={[x, h / 2, 0]}>
            <mesh
              onPointerOver={() => setHovered(item)}
              onPointerOut={() => setHovered(null)}
              onClick={() => onSelectItem && onSelectItem(selectedItem === fullName ? "" : fullName)}
            >
              <boxGeometry args={[0.72, h, 0.72]} />
              <meshStandardMaterial color={color} opacity={selectedItem && !isSelected ? 0.45 : 1} transparent />
            </mesh>
            <Html position={[0, -h / 2 - 0.35, 0]} center>
              <div className="text-[10px] font-semibold text-[#0B3D2E] whitespace-nowrap bg-white/90 px-1.5 py-0.5 rounded shadow-sm">
                {item.name}
              </div>
            </Html>
          </group>
        );
      })}
      {hovered ? (
        <Html position={[0, 2.9, 0]} center>
          <div className="bg-[#0B3D2E] text-white text-[11px] px-2.5 py-1 rounded-lg shadow whitespace-nowrap">
            {hovered.full_name || hovered.name}: ₹{Number(hovered.value).toLocaleString("en-IN")} ({hovered.percent}%)
          </div>
        </Html>
      ) : null}
    </Canvas>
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
  const [viewMode, setViewMode] = useState("2d");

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
            onClick={() => setViewMode("2d")}
            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-md transition ${
              viewMode === "2d" ? "bg-[#0E5A3E] text-white shadow-sm" : "text-slate-600 hover:text-[#0B3D2E]"
            }`}
          >
            <BarChart3 size={13} />
            <span>{t("view_2d")}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode("3d")}
            className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-md transition ${
              viewMode === "3d" ? "bg-[#0E5A3E] text-white shadow-sm" : "text-slate-600 hover:text-[#0B3D2E]"
            }`}
          >
            <Box size={13} />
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

        {/* c) 2D Interactive Bar OR 3D Bar Showcase */}
        <div className="bg-white card-20 border border-amber-200/80 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h4 className="text-sm font-bold text-[#0B3D2E]">
              {viewMode === "3d" ? t("top_items_3d") : t("best_days")}
            </h4>
            <span className="text-[10px] text-slate-400">Click bar to filter</span>
          </div>
          {viewMode === "3d" && items.length > 0 ? (
            <Bar3DScene items={items.slice(0, 6)} selectedItem={selectedItem} onSelectItem={onSelectItem} />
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
