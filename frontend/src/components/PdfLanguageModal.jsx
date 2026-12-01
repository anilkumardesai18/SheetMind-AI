import React from "react";
import { FileDown, Globe, X } from "lucide-react";

export default function PdfLanguageModal({ open, onClose, onSelect }) {
  if (!open) return null;

  const options = [
    {
      id: "en",
      title: "English",
      sub: "Full executive analytics PDF in English",
    },
    {
      id: "kn",
      title: "ಕನ್ನಡ (Kannada)",
      sub: "ಸಂಪೂರ್ಣ ವ್ಯಾಪಾರ ವಿಶ್ಲೇಷಣಾ PDF ವರದಿ ಕನ್ನಡದಲ್ಲಿ",
    },
    {
      id: "bilingual",
      title: "English + ಕನ್ನಡ (Bilingual)",
      sub: "Both English & Kannada in one combined report",
    },
  ];

  return (
    <div className="fixed inset-0 bg-slate-900/50 z-[1010] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-amber-200 max-w-sm w-full p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#0E5A3E]">
              <Globe size={16} />
            </div>
            <div>
              <h4 className="text-sm font-bold text-[#0B3D2E]">Choose PDF Report Language</h4>
              <p className="text-[11px] text-slate-500">PDF ವರದಿ ಭಾಷೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-2">
          {options.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelect(opt.id)}
              className="w-full text-left px-3.5 py-3 rounded-xl bg-[#FFFDF7] hover:bg-emerald-50 border border-amber-200/80 hover:border-emerald-300 transition flex items-center justify-between gap-3"
            >
              <div>
                <div className="text-xs font-bold text-[#0B3D2E]">{opt.title}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{opt.sub}</div>
              </div>
              <FileDown size={15} className="text-[#0E5A3E] shrink-0" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

