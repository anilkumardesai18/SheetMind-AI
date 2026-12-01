import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Award,
  FileDown,
  GitCompare,
  Hash,
  IndianRupee,
  RefreshCw,
  Share2,
  ShoppingBag,
  Sparkles,
  Trash2,
  TrendingUp,
} from "lucide-react";
import Layout from "../components/Layout";
import KPICard from "../components/KPICard";
import Charts from "../components/Charts";
import SmartTakeaways from "../components/SmartTakeaways";
import DataExplorer from "../components/DataExplorer";
import ComparePanel from "../components/ComparePanel";
import PdfLanguageModal from "../components/PdfLanguageModal";
import { API_URL, useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { useFiles } from "../hooks/useFiles";
import { formatMetricValue, isCurrencyMetric } from "../utils/formatters";

export default function Insights() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeFileId, setActiveFileId, setActiveSheetName, showToast, lang, t, shopName } = useApp();
  const { accessToken } = useAuth();
  const { files, refetch, deleteFile } = useFiles();

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [details, setDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [selectedMetric, setSelectedMetric] = useState("");
  const [selectedSheet, setSelectedSheet] = useState("");
  const [selectedItem, setSelectedItem] = useState("");
  const [compareOpen, setCompareOpen] = useState(false);
  const [pdfLangModalOpen, setPdfLangModalOpen] = useState(false);

  const urlFile = searchParams.get("file");
  const focusSection = searchParams.get("focus") || "";

  const selectedFile =
    files.find((f) => String(f.file_id || f.id) === urlFile || f.filename === urlFile) ||
    files.find((f) => String(f.file_id || f.id) === activeFileId) ||
    files[0] ||
    null;

  const selectedId = selectedFile
    ? String(selectedFile.file_id || selectedFile.id || selectedFile.filename)
    : "";

  useEffect(() => {
    if (selectedId && selectedId !== activeFileId) {
      setActiveFileId(selectedId);
    }
  }, [selectedId, activeFileId, setActiveFileId]);

  useEffect(() => {
    setSelectedMetric("");
    setSelectedSheet("");
    setActiveSheetName("");
    setSelectedItem("");
  }, [selectedId, setActiveSheetName]);

  const fetchDetails = useCallback(
    async (fid, metricParam, sheetParam) => {
      if (!fid || !accessToken) {
        setDetails(null);
        return;
      }
      setLoadingDetails(true);
      try {
        const params = new URLSearchParams();
        if (metricParam) params.set("metric", metricParam);
        if (sheetParam) params.set("sheet", sheetParam);
        const qs = params.toString() ? `?${params.toString()}` : "";
        const res = await fetch(`${API_URL}/files/${encodeURIComponent(fid)}/details${qs}`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!res.ok) throw new Error("Failed to load file details");
        const data = await res.json();
        setDetails(data);
        if (data?.active_sheet) {
          setActiveSheetName(data.active_sheet);
        }
      } catch {
        setDetails(null);
      } finally {
        setLoadingDetails(false);
      }
    },
    [accessToken, setActiveSheetName]
  );

  useEffect(() => {
    fetchDetails(selectedId, selectedMetric, selectedSheet);
  }, [selectedId, selectedMetric, selectedSheet, fetchDetails]);

  useEffect(() => {
    if (!focusSection) return;
    const targetId =
      focusSection === "sales"
        ? "chart-sales"
        : focusSection === "top_items"
          ? "chart-top-items"
          : focusSection === "breakdown"
            ? "chart-breakdown"
            : "";
    if (!targetId) return;
    const timer = setTimeout(() => {
      const el = document.getElementById(targetId);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 250);
    return () => clearTimeout(timer);
  }, [focusSection, details]);

  useEffect(() => {
    const onFocus = () => refetch();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refetch]);

  const fallbackSummary = selectedFile?.summary_json || null;
  const activeMetric = details?.active_metric || fallbackSummary?.metric_name || "Sales";
  const isCurr = isCurrencyMetric(activeMetric);
  const rowsCount = Number(details?.row_count ?? selectedFile?.rows_count ?? selectedFile?.rows ?? 0);

  const metricStats =
    details?.numeric_totals && activeMetric ? details.numeric_totals[activeMetric] : null;
  const totalSales =
    metricStats?.sum != null
      ? Number(metricStats.sum)
      : fallbackSummary?.total_sales != null
        ? Number(fallbackSummary.total_sales)
        : 0;
  const avgVal =
    metricStats?.avg != null
      ? Number(metricStats.avg)
      : rowsCount > 0
        ? totalSales / rowsCount
        : 0;

  const mergedSummary = useMemo(() => {
    if (!details && !fallbackSummary) return null;
    return {
      total_sales: totalSales,
      metric_name: activeMetric,
      top_items: details?.top_items?.length ? details.top_items : fallbackSummary?.top_items || [],
      trend: details?.trend?.length ? details.trend : fallbackSummary?.trend || [],
      trend_labels: details?.trend_labels?.length ? details.trend_labels : [],
    };
  }, [details, fallbackSummary, totalSales, activeMetric]);

  const top1 = mergedSummary?.top_items?.[0] || null;

  const handleShareWhatsApp = () => {
    if (!selectedFile) return;
    const topText = (mergedSummary?.top_items || [])
      .slice(0, 3)
      .map(
        (it, i) =>
          `${i + 1}. ${it.full_name || it.name}: ${formatMetricValue(it.value, activeMetric, 2)} (${it.percent}%)`
      )
      .join("\n");
    const msg =
      `*${shopName || "SheetMind-AI"} — Business Summary*\n` +
      `File: ${selectedFile.filename}\n` +
      `Total ${activeMetric}: ${formatMetricValue(totalSales, activeMetric, 2)}\n` +
      `Records: ${rowsCount}\n` +
      (topText ? `\n*Top Items:*\n${topText}` : "");
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  };

  const handleDownloadPdf = async (reportLang = lang || "en") => {
    if (!selectedId || !accessToken) return;
    setPdfLangModalOpen(false);
    setDownloadingPdf(true);
    try {
      const qs = new URLSearchParams({
        ...(activeMetric ? { metric: activeMetric } : {}),
        ...(details?.active_sheet ? { sheet: details.active_sheet } : {}),
        ...(shopName ? { shop_name: shopName } : {}),
        lang: reportLang,
      }).toString();
      const res = await fetch(`${API_URL}/files/${encodeURIComponent(selectedId)}/report.pdf?${qs}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Failed to generate PDF report");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(selectedFile?.filename || "report").replace(/\.[^.]+$/, "")}_report.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      showToast("PDF report downloaded!");
    } catch (err) {
      showToast(err.message || "PDF export failed", true);
    } finally {
      setDownloadingPdf(false);
    }
  };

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
      {/* Command Header */}
      <section className="bg-white card-20 border border-amber-200/80 shadow-sm p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-[#0B3D2E]">{t("insights_title")}</h3>
          <p className="text-xs text-slate-500">{t("insights_sub")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedId}
            onChange={(e) => {
              const nextId = e.target.value;
              setActiveFileId(nextId);
              setDetails(null);
              setSelectedMetric("");
              setSelectedSheet("");
              setSelectedItem("");
              setSearchParams(nextId ? { file: nextId } : {}, { replace: true });
            }}
            className="rounded-xl border border-amber-200 bg-[#FFFDF7] px-3 py-2 text-xs sm:text-sm font-semibold text-[#0B3D2E] focus:outline-none focus:ring-2 focus:ring-[#0E5A3E] max-w-xs"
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

          {details?.sheets?.length > 1 ? (
            <select
              value={details.active_sheet || selectedSheet}
              onChange={(e) => {
                setSelectedSheet(e.target.value);
                setSelectedMetric("");
                setSelectedItem("");
              }}
              aria-label="Select worksheet or section"
              className="rounded-xl border border-emerald-300 bg-[#E9F4EA] px-3 py-2 text-xs sm:text-sm font-bold text-[#0B3D2E] focus:outline-none focus:ring-2 focus:ring-[#0E5A3E] max-w-xs"
            >
              {details.sheets.map((sname) => (
                <option key={sname} value={sname}>
                  Page: {sname}
                </option>
              ))}
            </select>
          ) : null}

          <button
            type="button"
            onClick={() => {
              refetch();
              fetchDetails(selectedId, selectedMetric, selectedSheet);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#FFF8E7] hover:bg-amber-100 text-[#0B3D2E] border border-amber-200 transition"
          >
            <RefreshCw size={14} className={loadingDetails ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>

          {selectedFile ? (
            <>
              {files.length >= 2 ? (
                <button
                  type="button"
                  onClick={() => setCompareOpen((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition ${
                    compareOpen
                      ? "bg-[#0B3D2E] text-white border-[#0B3D2E]"
                      : "bg-[#FFF8E7] hover:bg-amber-100 text-[#0B3D2E] border-amber-200"
                  }`}
                >
                  <GitCompare size={14} />
                  <span>{compareOpen ? t("close_compare") : t("compare_files")}</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#E9F4EA] hover:bg-emerald-100 text-[#0E5A3E] border border-emerald-200 transition"
              >
                <Share2 size={14} />
                <span>{t("share_whatsapp")}</span>
              </button>
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={() => setPdfLangModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-slate-50 text-[#0B3D2E] border border-amber-200 transition"
              >
                <FileDown size={14} />
                <span>{downloadingPdf ? t("generating_pdf") : t("download_pdf")}</span>
              </button>
            </>
          ) : null}

          {selectedFile?.id && !selectedFile?.isDemo ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              title="Delete selected file"
              className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition"
            >
              <Trash2 size={16} />
            </button>
          ) : null}
        </div>
      </section>

      {/* 4-Card Interactive KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KPICard
          label={isCurr ? t("total_sales") : `Total ${activeMetric}`}
          numericValue={mergedSummary ? totalSales : 0}
          prefix={isCurr ? "₹" : ""}
          decimals={isCurr ? 2 : 0}
          subtext={activeMetric}
          icon={isCurr ? IndianRupee : Hash}
        />
        <KPICard
          label={t("est_avg")}
          numericValue={avgVal}
          prefix={isCurr ? "₹" : ""}
          decimals={isCurr ? 0 : 1}
          subtext={`Average ${activeMetric} per record`}
          icon={TrendingUp}
        />
        <KPICard
          label={t("total_items")}
          numericValue={rowsCount}
          decimals={0}
          subtext="Records in sheet"
          icon={ShoppingBag}
        />
        <KPICard
          label={t("top_performer")}
          value={top1 ? top1.full_name || top1.name : "—"}
          badge={top1 ? `${top1.percent}%` : undefined}
          subtext={top1 ? formatMetricValue(top1.value, activeMetric, 0) : "Click to filter"}
          icon={Award}
          onClick={
            top1
              ? () => {
                  const fullName = top1.full_name || top1.name;
                  setSelectedItem((prev) => (prev === fullName ? "" : fullName));
                }
              : undefined
          }
        />
      </section>

      {!selectedFile || !mergedSummary ? (
        <section className="bg-white card-20 border border-dashed border-amber-300 p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-[#0B3D2E]">{t("upload_empty")}</p>
          <Link
            to="/files?upload=true"
            className="inline-flex items-center gap-2 bg-[#0E5A3E] text-white text-xs font-semibold px-4 py-2.5 rounded-xl"
          >
            {t("tab_upload")}
          </Link>
        </section>
      ) : (
        <>
          {compareOpen && files.length >= 2 ? (
            <ComparePanel
              primaryFile={selectedFile}
              primaryTotal={totalSales}
              primaryRowsCount={rowsCount}
              primaryItems={mergedSummary.top_items}
              primaryMetric={activeMetric}
              numericColumns={details?.numeric_columns || []}
              onMetricChange={(m) => setSelectedMetric(m)}
              files={files}
              onClose={() => setCompareOpen(false)}
            />
          ) : null}

          <SmartTakeaways
            filename={selectedFile.filename}
            totalSales={totalSales}
            rowsCount={rowsCount}
            topItems={mergedSummary.top_items}
            activeMetric={activeMetric}
          />

          <Charts
            summary={mergedSummary}
            filename={selectedFile.filename}
            activeSheet={details?.active_sheet || ""}
            lowItems={details?.low_items || []}
            rows={details?.rows || []}
            rowsCount={rowsCount}
            metricStats={metricStats}
            numericColumns={details?.numeric_columns || []}
            activeMetric={activeMetric}
            onMetricChange={(m) => setSelectedMetric(m)}
            selectedItem={selectedItem}
            onSelectItem={setSelectedItem}
            focusSection={focusSection}
          />

          {loadingDetails && !details ? (
            <section className="bg-white card-20 border border-amber-200/80 p-6 space-y-3 animate-pulse">
              <div className="h-4 w-48 bg-amber-100 rounded" />
              <div className="h-32 w-full bg-amber-50 rounded-xl" />
            </section>
          ) : (
            <DataExplorer
              rows={details?.rows || []}
              columns={details?.columns || []}
              numericColumns={details?.numeric_columns || []}
              activeCategory={details?.active_category || ""}
              selectedItem={selectedItem}
              onClearSelectedItem={() => setSelectedItem("")}
              filename={selectedFile.filename}
            />
          )}

          {/* Entry card to Detailed Multi-Period & Price Inflation Dashboard */}
          <section className="bg-gradient-to-r from-[#0B3D2E] to-[#0E5A3E] text-white card-20 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
            <div className="space-y-1.5 max-w-2xl">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-emerald-100 text-[11px] font-bold uppercase tracking-wider">
                <Sparkles className="w-3 h-3" />
                {t("deep_card_badge")}
              </span>
              <h3 className="text-base sm:text-lg font-extrabold tracking-tight">
                {t("deep_card_title")}
              </h3>
              <p className="text-xs text-emerald-100/90 leading-relaxed">
                {t("deep_card_desc")}
              </p>
            </div>
            <Link
              to={`/deep-analytics?file=${encodeURIComponent(selectedId)}${
                details?.active_sheet ? `&sheet=${encodeURIComponent(details.active_sheet)}` : ""
              }`}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFF8E7] text-[#0B3D2E] text-xs font-extrabold hover:bg-amber-100 transition-colors shrink-0 shadow-sm"
            >
              {t("deep_card_cta")}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </section>
        </>
      )}

      {confirmDelete && selectedFile ? (
        <div className="fixed inset-0 bg-slate-900/50 z-[1010] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-amber-200 max-w-sm w-full p-5 shadow-2xl space-y-4">
            <h4 className="text-base font-bold text-[#0B3D2E]">Confirm Delete</h4>
            <p className="text-xs sm:text-sm text-slate-600">
              Delete {selectedFile.filename}? This cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 text-white"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <PdfLanguageModal
        open={pdfLangModalOpen}
        onClose={() => setPdfLangModalOpen(false)}
        onSelect={(chosenLang) => handleDownloadPdf(chosenLang)}
      />
    </Layout>
  );
}
