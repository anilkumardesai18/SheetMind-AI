import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Camera, Check, FileSpreadsheet, FileText, Folder, Sparkles, UploadCloud } from "lucide-react";
import { Line, LineChart, ResponsiveContainer } from "recharts";
import Layout from "../components/Layout";
import { useApp } from "../context/AppContext";
import { useFiles } from "../hooks/useFiles";

function useCountUp(target, duration = 800) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const endVal = Number(target) || 0;
    if (endVal <= 0) {
      setDisplay(0);
      return;
    }
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplay(endVal);
      return;
    }

    let frameId = 0;
    const startTime = performance.now();

    const step = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(endVal * eased);
      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      } else {
        setDisplay(endVal);
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [target, duration]);

  return display;
}

const PILLS = [
  "ಈ ತಿಂಗಳ ಒಟ್ಟು ಮಾರಾಟ ಎಷ್ಟು?",
  "Top 5 selling items?",
  "Profit margin ಎಷ್ಟು?",
  "Sales trend chart ತೋರಿಸಿ",
];

export default function Home() {
  const navigate = useNavigate();
  const fileRef = useRef(null);
  const { lang, activeFile, activeFileId, setActiveFileId, uploadFile, loadSampleSheet, showToast, openAiChat, t } = useApp();
  const { files, refetch } = useFiles();
  const [loadingSample, setLoadingSample] = useState(false);

  const handleLoadSample = async () => {
    setLoadingSample(true);
    try {
      const data = await loadSampleSheet();
      showToast("Sample Kirana sheet loaded!");
      navigate(`/insights?file=${encodeURIComponent(data.file_id || data.filename)}`);
    } catch (err) {
      showToast(err.message || "Failed to load sample", true);
    } finally {
      setLoadingSample(false);
    }
  };

  useEffect(() => {
    if (files.length > 0) {
      const match = files.find((f) => String(f.file_id || f.id) === activeFileId || f.filename === activeFileId);
      if (!match) {
        const firstId = String(files[0].file_id || files[0].id || files[0].filename);
        setActiveFileId(firstId);
      }
    }
  }, [files, activeFileId, setActiveFileId]);

  const summary = activeFile?.summary_json || null;
  const hasInsights = Boolean(activeFile && summary && summary.total_sales != null);
  const animatedSales = useCountUp(hasInsights ? summary.total_sales : 0, 800);
  const trendData = (summary?.trend || []).map((v, idx) => ({ idx, val: v }));
  const topItems = Array.isArray(summary?.top_items) ? summary.top_items : [];

  const handleUpload = async (file) => {
    if (!file) return;
    showToast(`Uploading ${file.name}...`);
    try {
      const data = await uploadFile(file);
      showToast("Saved to Supabase");
      navigate(`/insights?file=${encodeURIComponent(data.file_id || data.filename)}`);
    } catch (err) {
      const msg = err.message || "Unknown error";
      showToast(msg.startsWith("Upload failed") ? msg : `Upload failed: ${msg}`, true);
    }
  };

  const goToInsights = (focus = "") => {
    if (activeFile) {
      const fid = activeFile.file_id || activeFile.id || activeFile.filename;
      const focusQs = focus ? `&focus=${encodeURIComponent(focus)}` : "";
      navigate(`/insights?file=${encodeURIComponent(fid)}${focusQs}`);
    } else {
      navigate("/files?upload=true");
    }
  };

  const emptyText =
    lang === "kn"
      ? "ಒಳನೋಟಗಳನ್ನು ನೋಡಲು ಫೈಲ್ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ"
      : "Upload a file to see insights";

  return (
    <Layout titleKey="welcome_title" subKey="welcome_sub">
      {/* Top File Selector Bar */}
      <section className="bg-white card-20 border border-amber-200/80 shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-[#0E5A3E] shrink-0">
            <FileSpreadsheet size={18} />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#0B3D2E]">
              {lang === "kn" ? "ಫೈಲ್ ಆಯ್ಕೆಮಾಡಿ" : "Select File"}
            </h3>
            <p className="text-[11px] text-slate-500">
              {lang === "kn" ? "ಆಯ್ದ ಫೈಲ್‌ನ ಮಾರಾಟ ಮತ್ತು ಒಳನೋಟಗಳು" : "View insights & trends per uploaded file"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={activeFileId || ""}
            onChange={(e) => setActiveFileId(e.target.value)}
            className="rounded-xl border border-amber-200 bg-[#FFFDF7] px-3.5 py-2 text-xs sm:text-sm font-semibold text-[#0B3D2E] focus:outline-none focus:ring-2 focus:ring-[#0E5A3E] max-w-xs sm:max-w-sm truncate"
          >
            {files.length === 0 ? (
              <option value="">{lang === "kn" ? "ಯಾವುದೇ ಫೈಲ್ ಇಲ್ಲ - ಅಪ್‌ಲೋಡ್ ಮಾಡಿ" : "No files - Upload a file"}</option>
            ) : (
              files.map((u) => {
                const fid = String(u.file_id || u.id || u.filename);
                const rCount = u.rows_count ?? u.rows ?? 0;
                return (
                  <option key={fid} value={fid}>
                    {u.filename} ({rCount} rows)
                  </option>
                );
              })
            )}
          </select>
          <button
            type="button"
            onClick={refetch}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#FFF8E7] hover:bg-amber-100 text-[#0B3D2E] border border-amber-200 transition"
          >
            {lang === "kn" ? "ಮರುಹೊಂದಿಸಿ" : "Refresh"}
          </button>
        </div>
      </section>

      {/* HERO SECTION */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: Shopkeeper Image Card */}
        <div
          className="sm-card-reveal sm-hover-lift lg:col-span-4 kirana-bg card-20 border border-amber-200/90 p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm overflow-hidden"
          style={{ animationDelay: "180ms" }}
        >
          <div className="w-40 h-[180px] sm:w-32 sm:h-48 shrink-0 flex items-end justify-center mx-auto sm:mx-0">
            <img src="/assets/shopkeeper.png" alt="Shopkeeper" className="w-full h-full object-contain rounded-xl mix-blend-multiply" />
          </div>
          <div className="flex-1 text-center sm:text-left">
            <p className="text-base sm:text-lg font-extrabold italic text-[#0B3D2E] leading-snug">{t("hero_quote")}</p>
            <div className="mt-2 h-1 w-16 rounded-full bg-amber-500 mx-auto sm:mx-0" />
            <p className="mt-2 text-xs text-slate-700 font-medium">{t("hero_sub")}</p>
          </div>
        </div>

        {/* Middle: Upload / Snap a Bill Card */}
        <div
          className="sm-card-reveal sm-hover-lift lg:col-span-5 bg-white card-20 border border-amber-200/80 shadow-sm p-4 sm:p-5 flex flex-col justify-between"
          style={{ animationDelay: "260ms" }}
        >
          <div className="flex items-center justify-center gap-2 bg-[#FFF8E7] p-1 rounded-xl border border-amber-200/70 mb-3">
            <Link
              to="/files?upload=true"
              className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold bg-[#0E5A3E] text-white shadow-sm transition"
            >
              <FileText size={18} />
              <span>{t("tab_upload")}</span>
            </Link>
            <Link
              to="/snap"
              className="flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs sm:text-sm font-semibold text-slate-700 hover:bg-white/70 transition"
            >
              <Camera size={18} />
              <span>{t("tab_snap")}</span>
            </Link>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="sr-only"
            onChange={(e) => {
              if (e.target.files?.[0]) handleUpload(e.target.files[0]);
              e.target.value = "";
            }}
          />

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (e.dataTransfer.files?.[0]) handleUpload(e.dataTransfer.files[0]);
            }}
            className="flex-1 flex flex-col items-center justify-center border-2 border-dashed border-amber-300/90 hover:border-[#0E5A3E] rounded-2xl p-4 text-center bg-[#FFFDF7] transition"
          >
            <UploadCloud size={34} className="sm-cloud-bounce text-[#0E5A3E] mb-1.5" style={{ animationDelay: "550ms" }} />
            <p className="text-sm font-bold text-[#152920]">{t("drop_title")}</p>
            <p className="text-xs text-slate-500 mt-0.5">{t("drop_sub")}</p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl shadow-sm transition active:scale-95"
              >
                <Folder size={18} />
                <span>{t("choose_file")}</span>
              </button>
              <Link
                to="/files"
                className="inline-flex items-center gap-1.5 bg-[#FFF8E7] hover:bg-amber-100 text-[#0B3D2E] text-xs font-semibold px-3.5 py-2.5 rounded-xl border border-amber-200 transition active:scale-95"
              >
                <span>{t("view_all_files")}</span>
                <span>-&gt;</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Right: Get Insights Like Card */}
        <div
          className="sm-card-reveal sm-hover-lift lg:col-span-3 bg-[#E9F4EA] card-20 border border-emerald-200/80 shadow-sm p-4 sm:p-5 flex flex-col justify-between"
          style={{ animationDelay: "340ms" }}
        >
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#0B3D2E] mb-3">{t("insights_like")}</h3>
            <ul className="space-y-2 text-xs sm:text-sm text-[#18382B] font-medium">
              {["insight_1", "insight_2", "insight_3", "insight_4", "insight_5"].map((key, idx) => (
                <li
                  key={key}
                  className="sm-nav-in flex items-center gap-2"
                  style={{ animationDelay: `${380 + idx * 50}ms` }}
                >
                  <span className="w-5 h-5 rounded-full bg-[#0E5A3E] text-white flex items-center justify-center shrink-0">
                    <Check size={12} strokeWidth={3} />
                  </span>
                  <span>{t(key)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex justify-end mt-3">
            <svg className="w-24 h-12" viewBox="0 0 120 60" fill="none">
              <rect x="10" y="42" width="12" height="16" rx="2" fill="#2E7D32" opacity="0.5" className="sm-bar-grow" style={{ animationDelay: "460ms" }} />
              <rect x="28" y="34" width="12" height="24" rx="2" fill="#2E7D32" opacity="0.65" className="sm-bar-grow" style={{ animationDelay: "500ms" }} />
              <rect x="46" y="28" width="12" height="30" rx="2" fill="#1B5E20" opacity="0.75" className="sm-bar-grow" style={{ animationDelay: "540ms" }} />
              <rect x="64" y="20" width="12" height="38" rx="2" fill="#0E5A3E" opacity="0.85" className="sm-bar-grow" style={{ animationDelay: "580ms" }} />
              <rect x="82" y="10" width="12" height="48" rx="2" fill="#0B3D2E" className="sm-bar-grow" style={{ animationDelay: "620ms" }} />
              <path d="M12 40 L48 24 L92 6" stroke="#0E5A3E" strokeWidth="2.5" strokeLinecap="round" />
            </svg>
          </div>
        </div>
      </section>

      {/* ASK CARD */}
      <section
        className="sm-card-reveal sm-hover-lift bg-white card-20 border border-amber-200/80 shadow-sm p-4 sm:p-5 space-y-3"
        style={{ animationDelay: "380ms" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#E9F4EA] border border-emerald-200 flex items-center justify-center text-[#0E5A3E] shrink-0">
              <Sparkles size={20} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-[#152920]">{t("ask_title")}</h3>
              <p className="text-xs text-slate-500">{t("ask_sub")}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openAiChat()}
            className="sm-btn-pop inline-flex items-center gap-2 bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white text-xs sm:text-sm font-semibold px-5 py-2.5 rounded-xl shadow-sm transition active:scale-95"
            style={{ animationDelay: "660ms" }}
          >
            <span>{t("ask_open_btn")}</span>
            <span>-&gt;</span>
          </button>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-medium text-slate-500 block">{t("try_examples")}</span>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
            {PILLS.map((pill, idx) => (
              <button
                key={pill}
                type="button"
                onClick={() => openAiChat(pill)}
                className="sm-fade-up text-[11px] sm:text-xs bg-[#FFF8E7] hover:bg-[#E9F4EA] text-slate-700 hover:text-[#0B3D2E] px-3 py-1.5 rounded-full border border-amber-200/80 truncate transition"
                style={{ animationDelay: `${460 + idx * 50}ms` }}
              >
                {pill}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* BOTTOM STATS / EMPTY STATE */}
      {!hasInsights ? (
        <section className="bg-white card-20 border border-dashed border-amber-300 p-8 sm:p-12 text-center space-y-3.5 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-[#E9F4EA] text-[#0E5A3E] flex items-center justify-center mx-auto">
            <UploadCloud size={24} />
          </div>
          <div className="space-y-1">
            <h4 className="text-base font-bold text-[#0B3D2E]">{emptyText}</h4>
            <p className="text-xs text-slate-500">
              {lang === "kn"
                ? "ಎಕ್ಸೆಲ್ ಅಥವಾ CSV ಫೈಲ್ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ, ಅಥವಾ ಬಿಲ್ ಫೋಟೋ ಸ್ನ್ಯಾಪ್ ಮಾಡಿ"
                : "Upload an Excel or CSV file, or snap a bill to view automated analytics."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link
              to="/files?upload=true"
              className="inline-flex items-center gap-2 bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white text-xs font-semibold px-5 py-2.5 rounded-xl shadow-sm transition"
            >
              <UploadCloud size={16} />
              <span>{t("tab_upload")}</span>
            </Link>
            <button
              type="button"
              disabled={loadingSample}
              onClick={handleLoadSample}
              className="inline-flex items-center gap-2 bg-[#FFF8E7] hover:bg-amber-100 text-[#0B3D2E] border border-amber-300 text-xs font-semibold px-5 py-2.5 rounded-xl transition"
            >
              <Sparkles size={15} />
              <span>
                {loadingSample
                  ? "Loading..."
                  : lang === "kn"
                    ? "ಮಾದರಿ ಕಿರಾಣಿ ಶೀಟ್ ಲೋಡ್ ಮಾಡಿ"
                    : "Try Sample Kirana Sheet"}
              </span>
            </button>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div
            onClick={() => goToInsights("sales")}
            role="button"
            tabIndex={0}
            className="sm-card-reveal sm-hover-lift cursor-pointer bg-white card-20 border border-amber-200/80 hover:border-[#0E5A3E] shadow-sm p-5 flex flex-col justify-between transition"
            style={{ animationDelay: "480ms" }}
          >
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-sm font-bold text-[#152920]">{t("sales_overview")}</h4>
              <span className="text-[10px] font-medium text-slate-400">{summary?.metric_name || ""}</span>
            </div>
            <div className="space-y-2">
              <div className="flex items-baseline gap-2.5">
                <span className="text-2xl sm:text-3xl font-extrabold text-[#152920]">
                  ₹{Math.round(animatedSales).toLocaleString("en-IN")}
                </span>
                <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                  {activeFile?.rows_count ?? activeFile?.rows ?? 0} rows
                </span>
              </div>
              <div className="w-full h-16">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <Line
                      type="monotone"
                      dataKey="val"
                      stroke="#0E5A3E"
                      strokeWidth={2.5}
                      dot={false}
                      isAnimationActive={true}
                      animationBegin={520}
                      animationDuration={800}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div
            onClick={() => goToInsights("top_items")}
            role="button"
            tabIndex={0}
            className="sm-card-reveal sm-hover-lift cursor-pointer bg-white card-20 border border-amber-200/80 hover:border-[#0E5A3E] shadow-sm p-5 flex flex-col justify-between transition"
            style={{ animationDelay: "560ms" }}
          >
            <h4 className="text-sm font-bold text-[#152920] mb-2">{t("top_selling_items")}</h4>
            {topItems.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 bg-[#FFFDF7] rounded-xl border border-dashed border-amber-200">
                {emptyText}
              </div>
            ) : (
              <ol className="space-y-1.5 text-xs font-medium text-slate-700">
                {topItems.map((it, idx) => (
                  <li
                    key={it.name}
                    className="sm-fade-up flex items-center justify-between gap-2"
                    style={{ animationDelay: `${620 + idx * 50}ms` }}
                  >
                    <span className="truncate">
                      <strong className="text-[#0B3D2E] mr-1.5">{idx + 1}</strong>
                      {it.name}
                    </span>
                    <span className="font-bold text-[#0E5A3E] shrink-0">{it.percent}%</span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div
            className="sm-card-reveal sm-hover-lift card-20 border border-indigo-200/80 shadow-sm p-5 flex flex-col justify-between"
            style={{
              background: "linear-gradient(135deg, #F5F2FF 0%, #EAE4FF 100%)",
              animationDelay: "640ms",
            }}
          >
            <div>
              <h4 className="text-sm sm:text-base font-bold text-[#1E1B4B]">{t("unlock_title")}</h4>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{t("unlock_sub")}</p>
            </div>
            <div className="mt-4">
              <Link
                to={activeFile ? `/insights?file=${encodeURIComponent(activeFile.file_id || activeFile.id || activeFile.filename)}` : "/insights"}
                className="sm-btn-pop inline-flex items-center gap-2 bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl shadow-sm transition active:scale-95"
                style={{ animationDelay: "740ms" }}
              >
                <span>{t("view_all_insights")}</span>
                <span>-&gt;</span>
              </Link>
            </div>
          </div>
        </section>
      )}
    </Layout>
  );
}
