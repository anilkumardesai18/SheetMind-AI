import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Trash2 } from "lucide-react";
import Layout from "../components/Layout";
import KPICard from "../components/KPICard";
import Charts from "../components/Charts";
import { useApp } from "../context/AppContext";
import { useFiles } from "../hooks/useFiles";

export default function Insights() {
  const [searchParams] = useSearchParams();
  const { activeFileId, setActiveFileId, openAiChat, showToast, t } = useApp();
  const { files, refetch, deleteFile } = useFiles();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const urlFile = searchParams.get("file");
  const selectedFile =
    files.find((f) => String(f.file_id || f.id) === urlFile || f.filename === urlFile) ||
    files.find((f) => String(f.file_id || f.id) === activeFileId) ||
    files[0] ||
    null;

  const selectedId = selectedFile ? String(selectedFile.file_id || selectedFile.id || selectedFile.filename) : "";

  useEffect(() => {
    if (selectedId && selectedId !== activeFileId) {
      setActiveFileId(selectedId);
    }
  }, [selectedId, activeFileId, setActiveFileId]);

  useEffect(() => {
    const onFocus = () => refetch();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refetch]);

  const summary = selectedFile?.summary_json || null;
  const rowsCount = Number(selectedFile?.rows_count ?? selectedFile?.rows ?? 0);
  const totalSales = summary?.total_sales != null ? Number(summary.total_sales) : 0;
  const avgVal = rowsCount > 0 && summary?.total_sales != null ? totalSales / rowsCount : 0;

  const handleDelete = async () => {
    if (!selectedFile?.id) return;
    try {
      await deleteFile(selectedFile.id);
      showToast("Deleted");
    } catch (err) {
      showToast(err.message || "Delete failed", true);
    } finally {
      setConfirmDelete(false);
    }
  };

  return (
    <Layout titleKey="insights_title" subKey="insights_sub">
      <section className="bg-white card-20 border border-amber-200/80 shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-[#0B3D2E]">{t("insights_title")}</h3>
          <p className="text-xs text-slate-500">{t("insights_sub")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedId}
            onChange={(e) => setActiveFileId(e.target.value)}
            className="rounded-xl border border-amber-200 bg-[#FFFDF7] px-3 py-2 text-xs sm:text-sm font-semibold text-[#0B3D2E] focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
          >
            {files.length === 0 ? (
              <option value="">No files - Upload</option>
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
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-[#FFF8E7] hover:bg-amber-100 text-[#0B3D2E] border border-amber-200 transition"
          >
            Refresh
          </button>
          {selectedFile?.id && !selectedFile?.isDemo ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              title="Delete selected file"
              className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition"
            >
              <Trash2 size={18} />
            </button>
          ) : null}
        </div>
      </section>

      {/* Top KPI Cards (0, 0, 0 when empty) */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KPICard
          label={t("total_sales")}
          value={summary?.total_sales != null ? `₹${totalSales.toLocaleString("en-IN", { maximumFractionDigits: 2 })}` : "0"}
          subtext={summary?.metric_name || ""}
        />
        <KPICard
          label={t("est_avg")}
          value={avgVal > 0 ? `₹${avgVal.toLocaleString("en-IN", { maximumFractionDigits: 0 })}` : "0"}
          subtext="Average per row"
        />
        <KPICard label={t("total_items")} value={String(rowsCount)} subtext="Records in sheet" />
      </section>

      {!selectedFile || summary?.total_sales == null ? (
        <section className="bg-white card-20 border border-dashed border-amber-300 p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-[#0B3D2E]">{t("upload_empty")}</p>
          <Link to="/files?upload=true" className="inline-flex items-center gap-2 bg-[#0E5A3E] text-white text-xs font-semibold px-4 py-2.5 rounded-xl">
            {t("tab_upload")}
          </Link>
        </section>
      ) : (
        <Charts summary={summary} />
      )}

      {/* Ask Launcher */}
      <section className="bg-white card-20 border border-amber-200/80 shadow-sm p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-[#152920]">{t("ask_title")}</h3>
          <p className="text-xs text-slate-500">{t("ask_sub")}</p>
        </div>
        <button
          type="button"
          onClick={() => openAiChat()}
          className="inline-flex items-center gap-2 bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white text-xs sm:text-sm font-semibold px-5 py-2.5 rounded-xl shadow-sm transition"
        >
          <span>{t("ask_open_btn")}</span>
          <span>-&gt;</span>
        </button>
      </section>

      {confirmDelete && selectedFile ? (
        <div className="fixed inset-0 bg-slate-900/50 z-[1010] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-amber-200 max-w-sm w-full p-5 shadow-2xl space-y-4">
            <h4 className="text-base font-bold text-[#0B3D2E]">Confirm Delete</h4>
            <p className="text-xs sm:text-sm text-slate-600">
              Delete {selectedFile.filename}? This cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(false)} className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700">
                Cancel
              </button>
              <button type="button" onClick={handleDelete} className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 text-white">
                Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </Layout>
  );
}

