import React from "react";

export default function KPICard({ label, value, subtext }) {
  return (
    <div className="bg-white card-20 border border-amber-200/80 p-5 shadow-sm">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      <p className="text-2xl font-extrabold text-[#0B3D2E] mt-1">{value}</p>
      {subtext ? <p className="text-[11px] text-emerald-700 mt-1">{subtext}</p> : null}
    </div>
  );
}

