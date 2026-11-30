import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Search, UploadCloud } from "lucide-react";
import Layout from "../components/Layout";
import FileCard from "../components/FileCard";
import { useApp } from "../context/AppContext";
import { useFiles } from "../hooks/useFiles";

export default function Files() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const fileRef = useRef(null);
  const { setActiveFileId, showToast, loadSampleSheet, lang, t } = useApp();
  const { files, loading, refetch, uploadFile, deleteFile } = useFiles();
  const [search, setSearch] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);
  const [loadingSample, setLoadingSample] = useState(false);

  const handleLoadSample = async () => {
    setLoadingSample(true);
    try {
      const res = await loadSampleSheet();
      showToast("Sample Kirana sheet loaded!");
      navigate(`/insights?file=${encodeURIComponent(res.file_id || res.filename)}`);
    } catch (err) {
      showToast(err.message || "Failed to load sample", true);
    } finally {
      setLoadingSample(false);
    }
  };

  useEffect(() => {
    if (searchParams.get("upload") === "true") {
      const timer = setTimeout(() => fileRef.current?.click(), 250);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [searchParams]);

  useEffect(() => {
    console.log("[Files.jsx] history response:", files);
  }, [files]);

  const filtered = search.trim()
    ? files.filter((f) => String(f.filename || "").toLowerCase().includes(search.trim().toLowerCase()))
    : files;

  const handleUpload = async (file) => {
    if (!file) return;
    showToast(`Uploading ${file.name}...`);
    try {
      const res = await uploadFile(file);
      showToast(`Uploaded: ${res.filename} - Saved to Supabase`);
    } catch (err) {
      const msg = err.message || "Unknown error";
      showToast(msg.startsWith("Upload failed") ? msg : `Upload failed: ${msg}`, true);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    try {
      await deleteFile(pendingDelete.id);
      showToast("Deleted");
    } catch (err) {
      showToast(err.message || "File not found", true);
    } finally {
      setPendingDelete(null);
    }
  };

  return (
    <Layout titleKey="my_files_title" subKey="my_files_sub">
      <section className="bg-white card-20 border border-amber-200/80 shadow-sm p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-[#0B3D2E]">{t("my_files_title")}</h3>
            <p className="text-xs text-slate-500">{t("my_files_sub")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white text-xs font-semibold px-3.5 py-2 rounded-xl transition"
            >
              <UploadCloud size={15} />
              <span>{t("tab_upload")}</span>
            </button>
            <div className="flex items-center gap-2 bg-[#FFFDF7] border border-amber-200 rounded-xl px-3 py-2 flex-1 sm:w-56">
              <Search size={16} className="text-slate-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by filename..."
                className="w-full bg-transparent text-xs focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={refetch}
              className="bg-[#FFF8E7] hover:bg-amber-100 text-[#0B3D2E] border border-amber-200 text-xs font-semibold px-3 py-2 rounded-xl transition"
            >
              Refresh
            </button>
          </div>
        </div>

        {loading && files.length === 0 ? (
          <p className="text-xs text-slate-400 py-8 text-center">Loading files from Supabase...</p>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center bg-[#FFFDF7] rounded-2xl border border-dashed border-amber-300 space-y-3">
            <p className="text-sm font-semibold text-[#0B3D2E]">{t("no_files_empty")}</p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 bg-[#0E5A3E] text-white text-xs font-semibold px-4 py-2.5 rounded-xl"
              >
                {t("choose_file")}
              </button>
              <button
                type="button"
                disabled={loadingSample}
                onClick={handleLoadSample}
                className="inline-flex items-center gap-2 bg-[#FFF8E7] hover:bg-amber-100 text-[#0B3D2E] border border-amber-300 text-xs font-semibold px-4 py-2.5 rounded-xl transition"
              >
                {loadingSample
                  ? "Loading..."
                  : lang === "kn"
                    ? "ಮಾದರಿ ಕಿರಾಣಿ ಶೀಟ್ ಲೋಡ್ ಮಾಡಿ"
                    : "Try Sample Kirana Sheet"}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((file) => (
              <FileCard
                key={file.file_id || file.id || file.filename}
                file={file}
                onAsk={(fid) => {
                  setActiveFileId(fid);
                  navigate(`/insights?file=${encodeURIComponent(fid)}`);
                }}
                onDelete={(id, filename) => setPendingDelete({ id, filename })}
              />
            ))}
          </div>
        )}
      </section>

      {pendingDelete ? (
        <div className="fixed inset-0 bg-slate-900/50 z-[1010] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-amber-200 max-w-sm w-full p-5 shadow-2xl space-y-4">
            <h4 className="text-base font-bold text-[#0B3D2E]">Confirm Delete</h4>
            <p className="text-xs sm:text-sm text-slate-600">
              Delete {pendingDelete.filename}? This cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDelete(null)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </Layout>
  );
}

