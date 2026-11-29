import React, { useEffect, useState } from "react";

function useCountUp(target, duration = 650) {
  const [val, setVal] = useState(0);

  useEffect(() => {
    const end = Number(target);
    if (!Number.isFinite(end) || end <= 0) {
      setVal(0);
      return;
    }
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setVal(end);
      return;
    }

    let raf = 0;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min((now - t0) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(end * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
      else setVal(end);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return val;
}

export default function KPICard({
  label,
  value,
  numericValue,
  prefix = "",
  decimals = 0,
  subtext,
  badge,
  icon: Icon,
  onClick,
}) {
  const animated = useCountUp(numericValue ?? 0);
  const displayValue =
    numericValue != null
      ? `${prefix}${Number(animated).toLocaleString("en-IN", { maximumFractionDigits: decimals })}`
      : value;

  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") onClick();
            }
          : undefined
      }
      className={`bg-white card-20 border border-amber-200/80 p-5 shadow-sm transition-all duration-200 ${
        onClick ? "cursor-pointer hover:border-[#0E5A3E] hover:shadow-md hover:-translate-y-0.5" : "hover:shadow-md"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold text-slate-500">{label}</p>
        {Icon ? (
          <span className="w-8 h-8 rounded-xl bg-[#E9F4EA] text-[#0E5A3E] flex items-center justify-center shrink-0">
            <Icon size={16} />
          </span>
        ) : null}
      </div>
      <div className="flex items-baseline gap-2 mt-1.5 flex-wrap">
        <p className="text-2xl font-extrabold text-[#0B3D2E] truncate max-w-full" title={String(displayValue)}>
          {displayValue}
        </p>
        {badge ? (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E9F4EA] text-[#0E5A3E] border border-emerald-200">
            {badge}
          </span>
        ) : null}
      </div>
      {subtext ? <p className="text-[11px] text-emerald-700 mt-1 truncate">{subtext}</p> : null}
    </div>
  );
}
