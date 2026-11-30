import React from "react";
import { Sparkles, TrendingUp, Award, Layers } from "lucide-react";
import { useApp } from "../context/AppContext";
import { formatMetricValue } from "../utils/formatters";

export default function SmartTakeaways({
  filename,
  totalSales,
  rowsCount,
  topItems = [],
  activeMetric = "Sales",
}) {
  const { lang, openAiChat, t } = useApp();

  const top1 = topItems[0];
  const top3Share = topItems
    .slice(0, 3)
    .reduce((acc, it) => acc + (Number(it.percent) || 0), 0)
    .toFixed(1);
  const avgPerRow = rowsCount > 0 ? totalSales / rowsCount : 0;

  const takeaways = [
    {
      icon: Award,
      text: top1
        ? lang === "kn"
          ? `${top1.full_name || top1.name} ಅಗ್ರ ವಸ್ತುವಾಗಿದೆ (${top1.percent}% ಪಾಲು — ${formatMetricValue(top1.value, activeMetric, 0)}).`
          : `${top1.full_name || top1.name} is your #1 driver (${top1.percent}% share — ${formatMetricValue(top1.value, activeMetric, 0)}).`
        : lang === "kn"
          ? "ಹೆಚ್ಚು ಮಾರಾಟವಾಗುವ ವಸ್ತುಗಳ ಮಾಹಿತಿ ಲಭ್ಯವಿಲ್ಲ."
          : "Upload a sheet with item names to see top performers.",
    },
    {
      icon: Layers,
      text:
        topItems.length >= 3
          ? lang === "kn"
            ? `ಟಾಪ್ 3 ವಸ್ತುಗಳು ಒಟ್ಟು ${activeMetric} ನ ${top3Share}% ರಷ್ಟಿವೆ.`
            : `Your top 3 items account for ${top3Share}% of total ${activeMetric}.`
          : lang === "kn"
            ? `ಒಟ್ಟು ${rowsCount} ದಾಖಲೆಗಳು ವಿಶ್ಲೇಷಿಸಲಾಗಿದೆ.`
            : `${rowsCount} records analyzed across this dataset.`,
    },
    {
      icon: TrendingUp,
      text:
        lang === "kn"
          ? `ಪ್ರತಿ ದಾಖಲೆಯ ಸರಾಸರಿ ${activeMetric}: ${formatMetricValue(avgPerRow, activeMetric, 0)}.`
          : `Average ${activeMetric} per record is ${formatMetricValue(avgPerRow, activeMetric, 0)}.`,
    },
  ];

  const quickQuestions =
    lang === "kn"
      ? [
          "ಈ ಫೈಲ್‌ನಿಂದ ಲಾಭ ಹೆಚ್ಚಿಸಲು ಸಲಹೆ ನೀಡಿ",
          "ಕಡಿಮೆ ಮಾರಾಟವಾದ ವಸ್ತುಗಳು ಯಾವುವು?",
          "ಟಾಪ್ 5 ವಸ್ತುಗಳ ವಿವರ ನೀಡಿ",
          "ಸರಾಸರಿ ಬಿಲ್ ಮೌಲ್ಯ ಎಷ್ಟು?",
        ]
      : [
          "How can I increase profit on these items?",
          "Which items sold the least?",
          "Give me a quick business summary",
          "What is the average order value?",
        ];

  return (
    <section className="bg-white card-20 border border-amber-200/80 shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-[#E9F4EA] text-[#0E5A3E] flex items-center justify-center">
            <Sparkles size={16} />
          </span>
          <div>
            <h4 className="text-sm sm:text-base font-bold text-[#0B3D2E]">{t("smart_takeaways")}</h4>
            <p className="text-[11px] text-slate-500">{filename}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => openAiChat()}
          className="inline-flex items-center gap-1.5 bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white text-xs font-semibold px-4 py-2 rounded-xl shadow-sm transition"
        >
          <Sparkles size={14} />
          <span>{t("ask_open_btn")}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {takeaways.map((item, idx) => {
          const Icon = item.icon;
          return (
            <div
              key={idx}
              className="rounded-xl bg-[#FFFDF7] border border-amber-200/70 px-3.5 py-3 flex items-start gap-2.5"
            >
              <Icon size={16} className="text-[#0E5A3E] shrink-0 mt-0.5" />
              <p className="text-xs text-[#152920] font-medium leading-relaxed">{item.text}</p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {quickQuestions.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => openAiChat(q)}
            className="text-[11px] font-semibold px-3 py-1.5 rounded-full bg-[#FFF8E7] hover:bg-[#E9F4EA] text-[#0B3D2E] border border-amber-200 hover:border-emerald-300 transition"
          >
            {q}
          </button>
        ))}
      </div>
    </section>
  );
}

