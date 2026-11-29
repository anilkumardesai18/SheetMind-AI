import React, { useEffect, useMemo, useRef, useState } from "react";
import * as echarts from "echarts";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Canvas } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { useApp } from "../context/AppContext";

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

function EChartsDonut({ items, lang }) {
  const chartRef = useRef(null);

  useEffect(() => {
    if (!chartRef.current || !items.length) return undefined;
    const instance = echarts.init(chartRef.current);
    instance.setOption({
      tooltip: {
        trigger: "item",
        formatter: (params) => {
          const lbl = lang === "kn" ? "ಮಾರಾಟ" : "Value";
          return `<strong>${params.name}</strong><br/>${lbl}: ₹${Number(params.value).toLocaleString("en-IN")} (${params.percent}%)`;
        },
      },
      color: ["#0E5A3E", "#38BDF8", "#F59E0B", "#147A55", "#6366F1"],
      series: [
        {
          name: "Top Items",
          type: "pie",
          radius: ["45%", "72%"],
          animationType: "expansion",
          animationDuration: 800,
          animationEasing: "cubicOut",
          avoidLabelOverlap: true,
          itemStyle: { borderRadius: 6, borderColor: "#fff", borderWidth: 2 },
          label: { show: true, formatter: "{b}: {d}%", fontSize: 11 },
          data: items.map((i) => ({ name: i.name, value: i.value })),
        },
      ],
    });
    const onResize = () => instance.resize();
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      instance.dispose();
    };
  }, [items, lang]);

  return <div ref={chartRef} className="w-full h-56" />;
}

function Bar3DScene({ items }) {
  const [hovered, setHovered] = useState(null);
  const maxVal = Math.max(...items.map((i) => Number(i.value) || 1), 1);
  const colors = ["#0E5A3E", "#147A55", "#38BDF8", "#F59E0B"];

  return (
    <Canvas camera={{ position: [0, 3.2, 5.5], fov: 45 }} className="w-full h-64 rounded-xl bg-[#FFFDF7]">
      <ambientLight intensity={0.75} />
      <directionalLight position={[4, 6, 4]} intensity={0.9} />
      <OrbitControls enableZoom={false} autoRotate autoRotateSpeed={2} />
      {items.map((item, idx) => {
        const h = Math.max(0.35, ((Number(item.value) || 0) / maxVal) * 2.8);
        const x = (idx - (items.length - 1) / 2) * 1.4;
        return (
          <group key={item.name} position={[x, h / 2, 0]}>
            <mesh
              onPointerOver={() => setHovered(item)}
              onPointerOut={() => setHovered(null)}
            >
              <boxGeometry args={[0.75, h, 0.75]} />
              <meshStandardMaterial color={colors[idx % colors.length]} />
            </mesh>
            <Html position={[0, -h / 2 - 0.35, 0]} center>
              <div className="text-[10px] font-semibold text-[#0B3D2E] whitespace-nowrap bg-white/85 px-1.5 py-0.5 rounded">
                {item.name}
              </div>
            </Html>
          </group>
        );
      })}
      {hovered ? (
        <Html position={[0, 2.9, 0]} center>
          <div className="bg-[#0B3D2E] text-white text-[11px] px-2.5 py-1 rounded-lg shadow whitespace-nowrap">
            {hovered.name}: ₹{Number(hovered.value).toLocaleString("en-IN")} ({hovered.percent}%)
          </div>
        </Html>
      ) : null}
    </Canvas>
  );
}

export default function Charts({ summary }) {
  const { lang, t } = useApp();
  const [period, setPeriod] = useState("Week");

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

  const items = useMemo(() => (Array.isArray(summary?.top_items) ? summary.top_items : []), [summary]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* a) 2D Line Chart Sales vs Profit (Recharts + Week/Month/Year tabs) */}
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

        {/* b) Donut Top Items (ECharts) */}
        <div className="bg-white card-20 border border-amber-200/80 p-4 shadow-sm">
          <h4 className="text-sm font-bold text-[#0B3D2E] mb-2">{t("top_selling_items")}</h4>
          {items.length ? (
            <EChartsDonut items={items} lang={lang} />
          ) : (
            <p className="text-xs text-slate-400 text-center py-20">{t("upload_empty")}</p>
          )}
        </div>

        {/* c) Bar Chart Best Days / Breakdown (Recharts) */}
        <div className="bg-white card-20 border border-amber-200/80 p-4 shadow-sm">
          <h4 className="text-sm font-bold text-[#0B3D2E] mb-2">{t("best_days")}</h4>
          <div className="w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={items.length ? items : trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F3E5C3" />
                <XAxis dataKey={items.length ? "name" : "label"} tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 11 }} width={45} />
                <Tooltip content={<BilingualTooltip lang={lang} />} />
                <Bar dataKey={items.length ? "value" : "Sales"} fill="#0E5A3E" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* d) 3D Bar Chart for Top Items (Desktop 3D, Mobile 2D fallback) */}
      {items.length > 0 ? (
        <div className="bg-white card-20 border border-amber-200/80 p-4 shadow-sm">
          <h4 className="text-sm font-bold text-[#0B3D2E] mb-2">{t("top_items_3d")}</h4>
          <div className="hidden md:block">
            <Bar3DScene items={items} />
          </div>
          <div className="md:hidden w-full h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={items}>
                <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} width={40} />
                <Tooltip content={<BilingualTooltip lang={lang} />} />
                <Bar dataKey="value" fill="#0B3D2E" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : null}
    </div>
  );
}

