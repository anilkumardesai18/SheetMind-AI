import React, { useMemo, useState } from "react";
import { ArrowUpDown, Download, FilterX, Search } from "lucide-react";
import { useApp } from "../context/AppContext";

export default function DataExplorer({
  rows = [],
  columns = [],
  numericColumns = [],
  activeCategory = "",
  selectedItem = "",
  onClearSelectedItem,
  filename = "data.xlsx",
}) {
  const { t } = useApp();
  const [search, setSearch] = useState("");
  const [sortCol, setSortCol] = useState("");
  const [sortDir, setSortDir] = useState("desc");

  const colNames = useMemo(
    () => columns.map((c) => (typeof c === "string" ? c : c.name)),
    [columns]
  );

  const filteredRows = useMemo(() => {
    let list = Array.isArray(rows) ? rows : [];

    if (selectedItem) {
      const target = selectedItem.toLowerCase();
      list = list.filter((row) => {
        if (activeCategory && row[activeCategory] != null) {
          return String(row[activeCategory]).toLowerCase() === target;
        }
        return Object.values(row).some((v) => String(v ?? "").toLowerCase() === target);
      });
    }

    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((row) =>
        Object.values(row).some((v) => String(v ?? "").toLowerCase().includes(q))
      );
    }

    if (sortCol) {
      const isNum = numericColumns.includes(sortCol);
      list = [...list].sort((a, b) => {
        const av = a[sortCol];
        const bv = b[sortCol];
        if (isNum) {
          const an = Number(av) || 0;
          const bn = Number(bv) || 0;
          return sortDir === "asc" ? an - bn : bn - an;
        }
        return sortDir === "asc"
          ? String(av ?? "").localeCompare(String(bv ?? ""))
          : String(bv ?? "").localeCompare(String(av ?? ""));
      });
    }

    return list;
  }, [rows, selectedItem, activeCategory, search, sortCol, sortDir, numericColumns]);

  const totalsRow = useMemo(() => {
    const sums = {};
    for (const col of numericColumns) {
      sums[col] = filteredRows.reduce((acc, r) => acc + (Number(r[col]) || 0), 0);
    }
    return sums;
  }, [filteredRows, numericColumns]);

  const toggleSort = (col) => {
    if (sortCol === col) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortCol(col);
      setSortDir("desc");
    }
  };

  const handleExportCsv = () => {
    if (!filteredRows.length || !colNames.length) return;
    const escapeCell = (val) => {
      const s = String(val ?? "");
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = colNames.map(escapeCell).join(",");
    const body = filteredRows.map((r) => colNames.map((c) => escapeCell(r[c])).join(",")).join("\n");
    const blob = new Blob([`${header}\n${body}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename.replace(/\.[^.]+$/, "")}_filtered.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!rows.length || !colNames.length) return null;

  return (
    <section className="bg-white card-20 border border-amber-200/80 shadow-sm p-4 sm:p-5 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm sm:text-base font-bold text-[#0B3D2E]">{t("data_explorer")}</h4>
          <p className="text-[11px] text-slate-500">
            {t("showing_rows")} {filteredRows.length} {t("of_rows")} {rows.length} {t("rows_label")}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedItem && onClearSelectedItem ? (
            <button
              type="button"
              onClick={onClearSelectedItem}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-xl bg-amber-100 text-[#0B3D2E] border border-amber-300 hover:bg-amber-200 transition"
            >
              <span>
                {t("filtering_by")} {selectedItem}
              </span>
              <FilterX size={13} />
            </button>
          ) : null}

          <div className="flex items-center gap-2 bg-[#FFFDF7] border border-amber-200 rounded-xl px-3 py-1.5 w-full sm:w-56">
            <Search size={14} className="text-slate-400 shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("search_rows")}
              className="w-full bg-transparent text-xs focus:outline-none text-[#152920]"
            />
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 bg-[#E9F4EA] hover:bg-emerald-100 text-[#0E5A3E] border border-emerald-200 text-xs font-semibold px-3 py-1.5 rounded-xl transition"
          >
            <Download size={14} />
            <span>{t("export_csv")}</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto max-h-96 border border-slate-200 rounded-xl">
        <table className="min-w-full text-xs text-left">
          <thead className="bg-[#FFF8E7] text-[#0B3D2E] sticky top-0 z-10">
            <tr>
              {colNames.map((col) => (
                <th
                  key={col}
                  onClick={() => toggleSort(col)}
                  className="px-3 py-2.5 font-semibold border-b border-amber-200 cursor-pointer hover:bg-amber-100/70 select-none whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1">
                    <span>{col}</span>
                    <ArrowUpDown
                      size={12}
                      className={sortCol === col ? "text-[#0E5A3E]" : "text-slate-400"}
                    />
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredRows.slice(0, 100).map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-[#FFFDF7] transition-colors">
                {colNames.map((col) => {
                  const val = row[col];
                  const isNum = numericColumns.includes(col) && val != null && val !== "";
                  return (
                    <td
                      key={col}
                      className={`px-3 py-2 whitespace-nowrap ${
                        isNum ? "font-semibold text-[#0B3D2E] tabular-nums" : "text-slate-700"
                      }`}
                    >
                      {isNum
                        ? Number(val).toLocaleString("en-IN", { maximumFractionDigits: 2 })
                        : String(val ?? "")}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          {filteredRows.length > 0 && numericColumns.length > 0 ? (
            <tfoot className="bg-[#E9F4EA]/70 border-t border-emerald-200 sticky bottom-0 font-bold text-[#0B3D2E]">
              <tr>
                {colNames.map((col, idx) => (
                  <td key={col} className="px-3 py-2 whitespace-nowrap">
                    {idx === 0
                      ? "Total"
                      : numericColumns.includes(col)
                        ? Number(totalsRow[col] || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })
                        : ""}
                  </td>
                ))}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </section>
  );
}

