import React from "react";

export default function BrandLogo({ size = 42, className = "" }) {
  return (
    <img
      src="/assets/logo.png"
      alt="SheetMind-AI"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`rounded-full object-cover bg-white shadow-md ${className}`}
    />
  );
}
