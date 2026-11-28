import React from "react";
import { FileText, Trash2, ExternalLink } from "lucide-react";

export default function FileCard({ file, onAsk, onDelete }) {
  const fid = String(file.file_id || file.id || file.filename);
  const rowsVal = file.rows_count ?? file.rows ?? 0;
  const colsVal = file.cols_count ?? (file.columns ? file.columns.length : null);
  const dateStr = file.created_at
    ? new Date(file.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })
    : "";

  return (
    <div className="bg-[#FFFDF7] rounded-2xl border border-amber-200/80 p-4 flex flex-col justify-between gap-3 shadow-sm">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="w-9 h-9 rounded-xl bg-[#E9F4EA] text-[#0E5A3E] flex items-center justify-center shrink-0">
            <FileText size={20} />
          </div>
          <div className="flex items-center gap-2">
            {dateStr ? <span className="text-[11px] text-slate-400">{dateStr}</span> : null}
            <button
              type="button"
              onClick={() => onDelete(fid, file.filename)}
              className="text-rose-500 hover:text-rose-700 p-1 rounded-lg hover:bg-rose-50 transition"
              title="Delete file"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
        <h4 className="text-sm font-bold text-[#0B3D2E] mt-2.5 truncate" title={file.filename}>
          {file.filename}
        </h4>
        <p className="text-xs text-slate-500 mt-0.5">
          {rowsVal} rows{colsVal ? ` • ${colsVal} cols` : ""}
        </p>
      </div>
      <div className="flex items-center justify-between gap-2 pt-2 border-t border-amber-100">
        {file.file_url ? (
          <a
            href={file.file_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E5A3E] bg-[#E9F4EA] hover:bg-emerald-100 px-3 py-1.5 rounded-lg border border-emerald-200 transition"
          >
            <span>Open</span>
            <ExternalLink size={12} />
          </a>
        ) : null}
        <button
          type="button"
          onClick={() => onAsk(fid)}
          className="flex-1 bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition"
        >
          Ask about this file
        </button>
      </div>
    </div>
  );
}

