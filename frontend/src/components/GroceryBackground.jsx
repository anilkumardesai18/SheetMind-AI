import React from "react";

// 28 deterministic pure-CSS grocery & grain particles (no canvas, no images, no JS timers)
const GRAINS = [
  { kind: "rice", left: "4%", dur: "22s", delay: "-4s", drift: "14px", op: 0.42 },
  { kind: "wheat", left: "9%", dur: "27s", delay: "-11s", drift: "-16px", op: 0.34 },
  { kind: "dal", left: "14%", dur: "19s", delay: "-2s", drift: "10px", op: 0.38 },
  { kind: "coffee", left: "18%", dur: "33s", delay: "-16s", drift: "-12px", op: 0.28 },
  { kind: "spice", left: "22%", dur: "24s", delay: "-7s", drift: "18px", op: 0.32 },
  { kind: "rice", left: "26%", dur: "29s", delay: "-14s", drift: "-18px", op: 0.4 },
  { kind: "wheat", left: "30%", dur: "21s", delay: "-1s", drift: "12px", op: 0.36 },
  { kind: "dal", left: "34%", dur: "35s", delay: "-19s", drift: "-10px", op: 0.3 },
  { kind: "rice", left: "38%", dur: "25s", delay: "-9s", drift: "16px", op: 0.44 },
  { kind: "coffee", left: "42%", dur: "31s", delay: "-5s", drift: "-14px", op: 0.27 },
  { kind: "spice", left: "46%", dur: "20s", delay: "-13s", drift: "20px", op: 0.35 },
  { kind: "wheat", left: "50%", dur: "28s", delay: "-3s", drift: "-20px", op: 0.38 },
  { kind: "dal", left: "54%", dur: "23s", delay: "-17s", drift: "11px", op: 0.4 },
  { kind: "rice", left: "58%", dur: "36s", delay: "-8s", drift: "-15px", op: 0.43 },
  { kind: "coffee", left: "62%", dur: "26s", delay: "-12s", drift: "15px", op: 0.26 },
  { kind: "wheat", left: "66%", dur: "18s", delay: "-6s", drift: "-11px", op: 0.35 },
  { kind: "spice", left: "70%", dur: "34s", delay: "-18s", drift: "13px", op: 0.31 },
  { kind: "rice", left: "73%", dur: "24s", delay: "-10s", drift: "-17px", op: 0.45 },
  { kind: "dal", left: "77%", dur: "30s", delay: "-15s", drift: "19px", op: 0.37 },
  { kind: "wheat", left: "80%", dur: "22s", delay: "-2s", drift: "-13px", op: 0.33 },
  { kind: "coffee", left: "84%", dur: "37s", delay: "-20s", drift: "9px", op: 0.29 },
  { kind: "rice", left: "87%", dur: "25s", delay: "-7s", drift: "-19px", op: 0.41 },
  { kind: "spice", left: "90%", dur: "28s", delay: "-14s", drift: "14px", op: 0.32 },
  { kind: "dal", left: "93%", dur: "20s", delay: "-5s", drift: "-8px", op: 0.39 },
  { kind: "wheat", left: "12%", dur: "38s", delay: "-16s", drift: "17px", op: 0.31 },
  { kind: "rice", left: "48%", dur: "29s", delay: "-11s", drift: "-14px", op: 0.42 },
  { kind: "dal", left: "68%", dur: "23s", delay: "-4s", drift: "16px", op: 0.36 },
  { kind: "coffee", left: "95%", dur: "32s", delay: "-9s", drift: "-16px", op: 0.28 },
];

function GrainShape({ kind }) {
  if (kind === "rice") {
    return (
      <span className="block w-2 h-1 rounded-full bg-white shadow-[0_0_2px_rgba(160,120,40,0.45)]" />
    );
  }
  if (kind === "wheat") {
    return (
      <span className="block w-2.5 h-1.5 rounded-full bg-amber-400/90 border border-amber-500/40" />
    );
  }
  if (kind === "dal") {
    return <span className="block w-1.5 h-1.5 rounded-full bg-orange-400/90" />;
  }
  if (kind === "coffee") {
    return (
      <span className="relative flex items-center justify-center w-2.5 h-2 rounded-full bg-amber-900/90">
        <span className="block w-1.5 h-[1px] bg-amber-200/70 rounded-full" />
      </span>
    );
  }
  return <span className="block w-1 h-1 rounded-full bg-[#3A2E25]/85 dark:bg-amber-200/70" />;
}

export default function GroceryBackground() {
  return (
    <div
      aria-hidden="true"
      className="grocery-bg fixed inset-0 z-0 overflow-hidden pointer-events-none"
    >
      {GRAINS.map((g, idx) => (
        <div
          key={idx}
          className="grocery-item absolute"
          style={{
            left: g.left,
            top: "-10%",
            opacity: g.op,
            willChange: "transform",
            "--drift-x": g.drift,
            animation: `groceryFall ${g.dur} linear ${g.delay} infinite`,
          }}
        >
          <GrainShape kind={g.kind} />
        </div>
      ))}
    </div>
  );
}
