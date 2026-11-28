import React from "react";
import { Globe } from "lucide-react";
import { useApp } from "../context/AppContext";

export default function LanguageToggle() {
  const { lang, setLang, showToast } = useApp();

  const handleChange = (e) => {
    const next = e.target.value;
    setLang(next);
    showToast(next === "kn" ? "ಭಾಷೆ ಕನ್ನಡಕ್ಕೆ ಬದಲಾಗಿದೆ" : "Language set to English");
  };

  return (
    <div className="flex items-center gap-1.5 bg-white px-2.5 sm:px-3 py-1.5 rounded-full border border-amber-200/80 shadow-sm text-xs font-medium text-slate-700">
      <Globe size={16} className="text-[#0E5A3E] shrink-0" />
      <select
        value={lang}
        onChange={handleChange}
        aria-label="Language"
        className="bg-transparent focus:outline-none cursor-pointer"
      >
        <option value="en">English</option>
        <option value="kn">ಕನ್ನಡ</option>
      </select>
    </div>
  );
}

