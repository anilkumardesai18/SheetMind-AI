import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  BarChart3,
  Camera,
  ChevronDown,
  FileDown,
  GitCompare,
  HelpCircle,
  MessageCircle,
  UploadCloud,
} from "lucide-react";
import Layout from "../components/Layout";
import { useApp } from "../context/AppContext";

export default function Help() {
  const { lang, t } = useApp();
  const [openFaq, setOpenFaq] = useState(0);

  const steps =
    lang === "kn"
      ? [
          {
            icon: UploadCloud,
            title: "1. ಎಕ್ಸೆಲ್ / CSV ಅಪ್‌ಲೋಡ್ ಮಾಡಿ",
            desc: "ಹೋಮ್ ಅಥವಾ ಫೈಲ್‌ಗಳು ಪುಟದಲ್ಲಿ ನಿಮ್ಮ .xlsx, .xls ಅಥವಾ .csv ಶೀಟ್ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ. ಹೊಸಬರಾದರೆ 'ಮಾದರಿ ಕಿರಾಣಿ ಶೀಟ್' ಬಟನ್ ಒತ್ತಿ ತಕ್ಷಣ ಪರೀಕ್ಷಿಸಿ.",
            to: "/files",
          },
          {
            icon: Camera,
            title: "2. ಬಿಲ್ ಫೋಟೋದಿಂದ ಎಕ್ಸೆಲ್ (Snap a Bill)",
            desc: "ಮೊಬೈಲ್‌ನಲ್ಲಿ 'ಬಿಲ್ ಫೋಟೋ ತೆಗೆಯಿರಿ' ಒತ್ತಿ ಕ್ಯಾಮೆರಾ ಅನುಮತಿ ನೀಡಿ. AI ವಸ್ತುಗಳ ಹೆಸರು, ಪ್ರಮಾಣ, ಬೆಲೆ ಓದುತ್ತದೆ. ನೀವು ಹೊಸ ಫೈಲ್ ಆಗಿ ಉಳಿಸಬಹುದು ಅಥವಾ ಹಳೆಯ ಶೀಟ್‌ಗೆ ಸೇರಿಸಬಹುದು (Append).",
            to: "/snap",
          },
          {
            icon: BarChart3,
            title: "3. ಇಂಟರಾಕ್ಟಿವ್ ವಿಶ್ಲೇಷಣೆ (Insights)",
            desc: "ಒಟ್ಟು ಮಾರಾಟ, ಸರಾಸರಿ ಮತ್ತು ಅಗ್ರ ವಸ್ತುಗಳನ್ನು ನೋಡಿ. ಯಾವುದೇ ಬಾರ್ ಅಥವಾ ಪೈ ಭಾಗದ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿದರೆ ಕೆಳಗಿನ ಟೇಬಲ್ ಫಿಲ್ಟರ್ ಆಗುತ್ತದೆ. 'ಕೇಳಿ' ಬಟನ್ ಒತ್ತಿ ಧ್ವನಿ ವಿವರಣೆ ಪಡೆಯಿರಿ.",
            to: "/insights",
          },
          {
            icon: GitCompare,
            title: "4. ಎರಡು ತಿಂಗಳ ಫೈಲ್ ಹೋಲಿಸಿ",
            desc: "Insights ಪುಟದಲ್ಲಿ 'ಫೈಲ್ ಹೋಲಿಸಿ' ಬಟನ್ ಒತ್ತಿ ಅಕ್ಟೋಬರ್ ಮತ್ತು ನವೆಂಬರ್ ಮಾರಾಟವನ್ನು ಹೋಲಿಸಿ, ಶೇಕಡಾವಾರು ವ್ಯತ್ಯಾಸ ಮತ್ತು ಕನ್ನಡ ಸಾರಾಂಶ ಕೇಳಿ.",
            to: "/insights",
          },
          {
            icon: FileDown,
            title: "5. PDF ವರದಿ ಮತ್ತು WhatsApp ಹಂಚಿಕೆ",
            desc: "'PDF ಡೌನ್‌ಲೋಡ್' ಒತ್ತಿ ಪೂರ್ಣ ವರದಿಯನ್ನು ಪಡೆಯಿರಿ ಅಥವಾ 'WhatsApp ಹಂಚಿ' ಮೂಲಕ ನಿಮ್ಮ ಗ್ರಾಹಕರು/ಪಾಲುದಾರರಿಗೆ ಕಳುಹಿಸಿ.",
            to: "/insights",
          },
          {
            icon: MessageCircle,
            title: "6. ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ AI ಕೇಳಿ",
            desc: "ಕೆಳಭಾಗದ ಹಸಿರು ಚಾಟ್ ಬಟನ್ ಒತ್ತಿ ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ಮೈಕ್ ಮೂಲಕ ಮಾತನಾಡಿ — ತಕ್ಷಣ ಉತ್ತರ ಮತ್ತು ಧ್ವನಿ ಪ್ಲೇಬ್ಯಾಕ್ ಪಡೆಯಿರಿ.",
            to: "/",
          },
        ]
      : [
          {
            icon: UploadCloud,
            title: "1. Upload Excel / CSV or Load Sample",
            desc: "Upload your .xlsx, .xls, or .csv sheet from Home or My Files. New here? Tap 'Try Sample Kirana Sheet' to explore instantly with realistic store data.",
            to: "/files",
          },
          {
            icon: Camera,
            title: "2. Snap a Bill Photo to Excel",
            desc: "On your phone, tap 'Take Bill Photo' and grant camera permission. Gemini Vision extracts items, Qty, Price, and Total. Save as a new sheet or Append rows into an existing monthly sheet.",
            to: "/snap",
          },
          {
            icon: BarChart3,
            title: "3. Interactive Analytics & Voice Guide",
            desc: "Switch metrics (Total, Price, Qty), toggle Top 3/5/10, and switch between Bar Chart & Ranked Leaderboard. Click any slice/bar to filter the Data Explorer, or tap 'Explain' to hear a spoken breakdown.",
            to: "/insights",
          },
          {
            icon: GitCompare,
            title: "4. Compare Two Files Side-by-Side",
            desc: "In Insights, click 'Compare Files' to compare two sheets (e.g., October vs November), view % growth, side-by-side item bars, and listen to the bilingual summary.",
            to: "/insights",
          },
          {
            icon: FileDown,
            title: "5. Download PDF Report & Share on WhatsApp",
            desc: "Click 'Download PDF' to generate a clean executive PDF report from Python (ReportLab), or tap 'Share WhatsApp' for a quick summary message.",
            to: "/insights",
          },
          {
            icon: MessageCircle,
            title: "6. Ask AI in Kannada or English",
            desc: "Tap the floating green chat button anytime to ask questions by text or voice (/voice-ask) and listen to spoken replies using the Listen / ಕೇಳಿ button.",
            to: "/",
          },
        ];

  const faqs =
    lang === "kn"
      ? [
          {
            q: "ಕ್ಯಾಮೆರಾ ಅನುಮತಿ ಕೇಳದಿದ್ದರೆ ಏನು ಮಾಡಬೇಕು?",
            a: "ನಿಮ್ಮ ಫೋನ್ ಬ್ರೌಸರ್‌ನ ವಿಳಾಸ ಪಟ್ಟಿಯ ಪಕ್ಕದಲ್ಲಿರುವ ಲಾಕ್/ಸೆಟ್ಟಿಂಗ್ಸ್ ಐಕಾನ್ ಒತ್ತಿ 'Camera -> Allow' ಮಾಡಿ ಮತ್ತು ಪುಟವನ್ನು ರಿಫ್ರೆಶ್ ಮಾಡಿ.",
          },
          {
            q: "ನನ್ನ ಫೈಲ್‌ಗಳು ಸುರಕ್ಷಿತವಾಗಿವೆಯೇ?",
            a: "ಹೌದು. ನಿಮ್ಮ ಎಲ್ಲಾ ಫೈಲ್‌ಗಳು ನಿಮ್ಮ ಖಾತೆಗೆ ಮಾತ್ರ ಸೀಮಿತವಾಗಿರುತ್ತವೆ (Supabase Auth + RLS) ಮತ್ತು ಸೈನ್ಡ್ URL ಮೂಲಕ ಸುರಕ್ಷಿತವಾಗಿ ಸಂಗ್ರಹಿಸಲ್ಪಡುತ್ತವೆ.",
          },
          {
            q: "ಹಳೆಯ ಬಿಲ್ ಶೀಟ್‌ಗೆ ಹೊಸ ಬಿಲ್ ಸೇರಿಸುವುದು ಹೇಗೆ?",
            a: "Snap a Bill ನಲ್ಲಿ ಬಿಲ್ ಓದಿದ ನಂತರ 'Append to Existing Sheet' ಆಯ್ಕೆಮಾಡಿ ಮತ್ತು ನಿಮ್ಮ ತಿಂಗಳ ಶೀಟ್ ಆಯ್ಕೆಮಾಡಿ Save ಒತ್ತಿ.",
          },
        ]
      : [
          {
            q: "What if the phone camera permission prompt doesn't appear?",
            a: "Tap the lock/tune icon next to your browser address bar, set Camera to 'Allow', and reload the page. You can also use 'Choose from Gallery' anytime.",
          },
          {
            q: "Are my shop spreadsheets and bills private?",
            a: "Yes. Every upload and chat record is isolated to your verified Supabase account (RLS + JWT auth), and Storage files use time-limited signed URLs.",
          },
          {
            q: "How do I add today's bill into my monthly Excel sheet?",
            a: "After scanning a bill on Snap a Bill, select 'Append to Existing Sheet' above the Save button, pick your monthly file, and click Save.",
          },
        ];

  return (
    <Layout titleKey="help_title" subKey="help_sub">
      <section className="bg-white card-20 border border-amber-200/80 shadow-sm p-4 sm:p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E9F4EA] text-[#0E5A3E] flex items-center justify-center shrink-0">
            <HelpCircle size={22} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-[#0B3D2E]">{t("help_title")}</h3>
            <p className="text-xs text-slate-500">{t("help_sub")}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {steps.map((s) => {
            const Icon = s.icon;
            return (
              <Link
                key={s.title}
                to={s.to}
                className="rounded-2xl bg-[#FFFDF7] border border-amber-200/80 hover:border-[#0E5A3E] p-4 flex items-start gap-3 transition hover:shadow-sm"
              >
                <span className="w-9 h-9 rounded-xl bg-[#E9F4EA] text-[#0E5A3E] flex items-center justify-center shrink-0">
                  <Icon size={18} />
                </span>
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-[#0B3D2E]">{s.title}</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">{s.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="bg-white card-20 border border-amber-200/80 shadow-sm p-4 sm:p-6 space-y-3">
        <h4 className="text-base font-bold text-[#0B3D2E]">
          {lang === "kn" ? "ಸಾಮಾನ್ಯ ಪ್ರಶ್ನೆಗಳು (FAQ)" : "Frequently Asked Questions"}
        </h4>
        <div className="space-y-2">
          {faqs.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx} className="rounded-xl border border-amber-200/80 bg-[#FFFDF7] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  className="w-full px-4 py-3 text-left flex items-center justify-between gap-2 text-xs sm:text-sm font-bold text-[#0B3D2E]"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    size={16}
                    className={`shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`}
                  />
                </button>
                {isOpen ? (
                  <p className="px-4 pb-3 text-xs text-slate-600 leading-relaxed border-t border-amber-100 pt-2">
                    {item.a}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>
    </Layout>
  );
}

