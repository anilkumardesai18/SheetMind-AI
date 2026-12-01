import React from "react";

export default function BrandLogo({ size = 40, className = "" }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="SheetMind-AI Logo"
    >
      <defs>
        <linearGradient id="smLogoBg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0E5A3E" />
          <stop offset="100%" stopColor="#072B20" />
        </linearGradient>
        <linearGradient id="smGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>

      <rect width="64" height="64" rx="16" fill="url(#smLogoBg)" />
      <rect x="1.5" y="1.5" width="61" height="61" rx="14.5" stroke="#34D399" strokeOpacity="0.35" strokeWidth="1.5" />

      {/* Cream spreadsheet card */}
      <rect x="12" y="14" width="36" height="38" rx="7" fill="#FFF8E7" />
      <rect x="16" y="18" width="28" height="6" rx="2.5" fill="#0E5A3E" />

      {/* Rising analytics bars */}
      <rect x="17" y="38" width="5.5" height="9" rx="1.8" fill="#6EE7B7" />
      <rect x="24.5" y="33" width="5.5" height="14" rx="1.8" fill="#10B981" />
      <rect x="32" y="28" width="5.5" height="19" rx="1.8" fill="#0E5A3E" />
      <path d="M18 35 L27 29.5 L36 25" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

      {/* AI Sparkle badge */}
      <circle cx="48" cy="17" r="9.5" fill="url(#smGold)" stroke="#0B3D2E" strokeWidth="2" />
      <path
        d="M48 11.5 L49.4 15.6 L53.5 17 L49.4 18.4 L48 22.5 L46.6 18.4 L42.5 17 L46.6 15.6 Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}
