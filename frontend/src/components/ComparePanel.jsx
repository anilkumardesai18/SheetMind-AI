import React, { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, GitCompare, X } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { API_URL, useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";

export default function ComparePanel({
  primaryFile,
  primaryTotal,
  primaryRowsCount,
  primaryItems = [],
  primaryMetric = "Sales",
  files = [],
  onClose,
}) {
  const { t } = useApp();
  const { accessToken } = useAuth();

  const otherFiles = useMemo(() => {
    const pid = String(primaryFile?.file_id || primaryFile?.id || primaryFile?.filename || "");
    return files.filter((f) => String(f.file_id || f.id || f.filename) !== pid);
  }, [files, primaryFile]);

  const [compareId, setCompareId] = useState(() =>
    otherFiles[0] ? String(otherFiles[0].file_id || otherFiles[0].id || otherFiles[0].filename) : ""
  );
  const [compareDetails, setCompareDetails] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!compareId && otherFiles[0]) {
      setCompareId(String(otherFiles[0].file_id || otherFiles[0].id || otherFiles[0].filename));
    }
  }, [compareId, otherFiles]);

  const compareFile = useMemo(
    () => otherFiles.find((f) => String(f.file_id || f.id || f.filename) === compareId) || null,
    [otherFiles, compareId]
  );

  useEffect(() => {
    if (!compareId || !accessToken) {
      setCompareDetails(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const qs = primaryMetric ? `?metric=${encodeURIComponent(primaryMetric)}` : "";
    fetch(`${API_URL}/files/${encodeURIComponent(compareId)}/details${qs}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setCompareDetails(data);
      })
      .catch(() => {
        if (!cancelled) setCompareDetails(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [compareId, primaryMetric, accessToken]);

  const compareMetric = compareDetails?.active_metric || compareFile?.summary_json?.metric_name || primaryMetric;
  const compareTotal = useMemo(() => {
    const stats = compareDetails?.numeric_totals?.[compareMetric];
    if (stats?.sum != null) return Number(stats.sum);
    if (compareFile?.summary_json?.total_sales != null) return Number(compareFile.summary_json.total_sales);
    return 0;
  }, [compareDetails, compareFile, compareMetric]);

  const compareRowsCount = Number(
    compareDetails?.row_count ?? compareFile?.rows_count ?? compareFile?.rows ?? 0
  );

  const delta = primaryTotal - compareTotal;
  const deltaPct = compareTotal > 0 ? ((delta / compareTotal) * 100).toFixed(1) : null;
  const isUp = delta >= 0;

  const sideBySideData = useMemo(() => {
    const secondaryItems = compareDetails?.top_items || compareFile?.summary_json?.top_items || [];
    const map = new Map();

    for (const it of primaryItems.slice(0, 6)) {
      const key = String(it.full_name || it.name);
      map.set(key, {
        name: it.name,
        fullName: key,
        [primaryFile?.filename || "File A"]: Number(it.value) || 0,
        [compareFile?.filename || "File B"]: 0,
      });
    }
    for (const it of secondaryItems.slice(0, 6)) {
      const key = String(it.full_name || it.name);
      const existing = map.get(key) || {
        name: it.name,
        fullName: key,
        [primaryFile?.filename || "File A"]: 0,
        [compareFile?.filename || "File B"]: 0,
      };
      existing[compareFile?.filename || "File B"] = Number(it.value) || 0;
      map.set(key, existing);
    }

    return Array.from(map.values()).slice(0, 7);
  }, [primaryItems, compareDetails, compareFile, primaryFile]);

  const labelA = primaryFile?.filename || "Current File";
  const labelB = compareFile?.filename || "Previous File";

  if (!otherFiles.length) return null;

  return (
    <section className="bg-white card-20 border-2 border-[#0E5A3E]/30 shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-[#E9F4EA] text-[#0E5A3E] flex items-center justify-center">
            <GitCompare size={16} />
          </span>
          <div>
            <h4 className="text-sm sm:text-base font-bold text-[#0B3D2E]">{t("compare_files")}</h4>
            <p className="text-[11px] text-slate-500">
              {labelA} vs {labelB}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B3D2E]">
            <span>{t("compare_with")}:</span>
            <select
              value={compareId}
              onChange={(e) => setCompareId(e.target.value)}
              className="rounded-xl border border-amber-200 bg-[#FFFDF7] px-3 py-1.5 text-xs font-semibold text-[#0B3D2E] focus:outline-none focus:ring-2 focus:ring-[#0E5A3E] max-w-xs"
            >
              {otherFiles.map((u) => {
                const fid = String(u.file_id || u.id || u.filename);
                return (
                  <option key={fid} value={fid}>
                    {u.filename}
                  </option>
                );
              })}
            </select>
          </label>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
            aria-label={t("close_compare")}
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-40 rounded-xl bg-amber-50 animate-pulse" />
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#FFFDF7] border border-amber-200 p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">{t("revenue_change")}</p>
                <p className="text-xl font-extrabold text-[#0B3D2E] mt-1">
                  {isUp ? "+" : "-"}₹{Math.abs(delta).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ₹{primaryTotal.toLocaleString("en-IN", { maximumFractionDigits: 0 })} vs ₹
                  {compareTotal.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                </p>
              </div>
              {deltaPct !== null ? (
                <span
                  className={`inline-flex items-center gap-1 text-xs font-bold px-3 py-1.5 rounded-full ${
                    isUp
                      ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                      : "bg-rose-100 text-rose-700 border border-rose-200"
                  }`}
                >
                  {isUp ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                  <span>
                    {isUp ? "+" : ""}
                    {deltaPct}%
                  </span>
                </span>
              ) : null}
            </div>

            <div className="rounded-xl bg-[#FFFDF7] border border-amber-200 p-4 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-500">{t("total_items")}</p>
                <p className="text-xl font-extrabold text-[#0B3D2E] mt-1">
                  {primaryRowsCount} vs {compareRowsCount}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {primaryRowsCount - compareRowsCount >= 0 ? "+" : ""}
                  {primaryRowsCount - compareRowsCount} records difference
                </p>
              </div>
            </div>
          </div>

          {sideBySideData.length > 0 ? (
            <div className="pt-2">
              <h5 className="text-xs font-bold text-[#0B3D2E] mb-2">{t("side_by_side")}</h5>
              <div className="w-full h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sideBySideData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3E5C3" />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                    <YAxis tick={{ fontSize: 10 }} width={45} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey={labelA} fill="#0E5A3E" radius={[6, 6, 0, 0]} />
                    <Bar dataKey={labelB} fill="#F59E0B" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

