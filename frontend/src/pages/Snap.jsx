import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Camera, Folder, Trash2, X } from "lucide-react";
import Layout from "../components/Layout";
import { API_URL, useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { useFiles } from "../hooks/useFiles";

export default function Snap() {
  const navigate = useNavigate();
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const { lang, setActiveFileId, showToast, t } = useApp();
  const { accessToken } = useAuth();
  const { files, refetch } = useFiles();

  const [photoFile, setPhotoFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState([]);
  const [showEditor, setShowEditor] = useState(false);
  const [filename, setFilename] = useState("handwritten_bill.xlsx");
  const [headerLang, setHeaderLang] = useState(lang);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [saveMode, setSaveMode] = useState("new");
  const [appendTargetId, setAppendTargetId] = useState("");

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraOpen]);

  const openPhoneCamera = async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      cameraRef.current?.click();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
    } catch (err) {
      if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
        showToast("Camera permission denied. Please allow camera access in browser settings.", true);
      } else {
        cameraRef.current?.click();
      }
    }
  };

  const captureFromCamera = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const capturedFile = new File([blob], `bill_${Date.now()}.jpg`, { type: "image/jpeg" });
        onSelectPhoto(capturedFile);
        stopCamera();
      },
      "image/jpeg",
      0.92
    );
  };

  const onSelectPhoto = (file) => {
    if (!file) return;
    setPhotoFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setShowEditor(false);
  };

  const handleConvert = async () => {
    if (!photoFile) return;
    if (!accessToken) {
      showToast("Please login first", true);
      return;
    }
    setExtracting(true);
    try {
      const fd = new FormData();
      fd.append("file", photoFile);
      const res = await fetch(`${API_URL}/photo-to-excel`, {
        method: "POST",
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "OCR failed");

      setFilename(data.suggested_filename || "handwritten_bill.xlsx");
      const list = Array.isArray(data.extracted_items) ? data.extracted_items : [];
      if (list.length === 0) {
        showToast("Could not read bill, add items manually", true);
        setItems([{ item_name: "", qty: 1, price: 0, total: 0 }]);
      } else {
        setItems(list);
        showToast(`Extracted ${list.length} items! Edit or Save to Files.`);
      }
      setShowEditor(true);
    } catch {
      showToast("Could not read bill, add items manually", true);
      setItems([{ item_name: "", qty: 1, price: 0, total: 0 }]);
      setShowEditor(true);
    } finally {
      setExtracting(false);
    }
  };

  const updateRow = (idx, field, val) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        const next = { ...row, [field]: val };
        if (field === "qty" || field === "price") {
          const q = Number(field === "qty" ? val : next.qty) || 0;
          const p = Number(field === "price" ? val : next.price) || 0;
          next.total = Number((q * p).toFixed(2));
        }
        return next;
      })
    );
  };

  const handleSave = async () => {
    if (!accessToken) {
      showToast("Please login first", true);
      return;
    }
    const clean = items.filter((it) => String(it.item_name || "").trim());
    if (clean.length === 0) {
      showToast("Please enter at least one item name", true);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/save-ocr-excel`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          filename: filename.trim() || "handwritten_bill.xlsx",
          items: clean,
          ...(saveMode === "append" && appendTargetId ? { append_to_file_id: appendTargetId } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.supabase_saved === false) {
        throw new Error(data.detail || `Server returned ${res.status}`);
      }

      setActiveFileId(String(data.file_id || data.filename));
      await refetch();
      showToast(
        data.appended
          ? `Appended ${clean.length} items to ${data.filename}!`
          : `Bill saved - ${clean.length} items`
      );
      navigate("/files");
    } catch (err) {
      const msg = err.message || "Failed to save bill";
      showToast(msg.startsWith("Upload failed") ? msg : `Upload failed: ${msg}`, true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Layout titleKey="snap_title" subKey="snap_sub">
      <section className="bg-white card-20 border border-amber-200/80 shadow-sm p-4 sm:p-6 space-y-4">
        <div>
          <h3 className="text-lg font-bold text-[#0B3D2E]">{t("snap_title")}</h3>
          <p className="text-xs text-slate-500">{t("snap_sub")}</p>
        </div>

        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="sr-only"
          onChange={(e) => {
            if (e.target.files?.[0]) onSelectPhoto(e.target.files[0]);
            e.target.value = "";
          }}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            if (e.target.files?.[0]) onSelectPhoto(e.target.files[0]);
            e.target.value = "";
          }}
        />

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files?.[0]) onSelectPhoto(e.dataTransfer.files[0]);
          }}
          className="border-2 border-dashed border-amber-300 hover:border-[#0E5A3E] rounded-2xl p-6 text-center bg-[#FFFDF7] space-y-4 transition"
        >
          {!previewUrl ? (
            <div className="space-y-2">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#E9F4EA] text-[#0E5A3E] flex items-center justify-center">
                <Camera size={28} />
              </div>
              <p className="text-sm font-bold text-[#152920]">Drag &amp; Drop bill photo here</p>
              <p className="text-xs text-slate-500">Supports JPG, PNG, WebP handwritten registers &amp; receipts</p>
            </div>
          ) : (
            <div className="space-y-3">
              <img src={previewUrl} alt="Bill preview" className="max-h-64 mx-auto rounded-xl border border-amber-200 object-contain shadow-sm" />
              <p className="text-xs font-semibold text-[#0B3D2E]">{photoFile?.name}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={openPhoneCamera}
              className="md:hidden inline-flex items-center gap-2 bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl shadow-sm transition"
            >
              <Camera size={18} />
              <span>{t("take_photo")}</span>
            </button>
            <button
              type="button"
              onClick={() => galleryRef.current?.click()}
              className="inline-flex items-center gap-2 bg-[#FFF8E7] hover:bg-amber-100 text-[#0B3D2E] border border-amber-300 text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl transition"
            >
              <Folder size={18} />
              <span>{t("choose_gallery")}</span>
            </button>
          </div>

          {photoFile ? (
            <div className="pt-2">
              <button
                type="button"
                disabled={extracting}
                onClick={handleConvert}
                className="inline-flex items-center gap-2 bg-[#0B3D2E] hover:bg-[#0E5A3E] text-white text-sm font-bold px-6 py-3 rounded-xl shadow-md transition"
              >
                <span>{extracting ? "Reading Bill..." : t("convert_excel")}</span>
              </button>
            </div>
          ) : null}
        </div>

        {showEditor ? (
          <div className="pt-4 border-t border-amber-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm sm:text-base font-bold text-[#0B3D2E]">Edit Extracted Bill Items</h4>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHeaderLang((h) => (h === "kn" ? "en" : "kn"))}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#FFF8E7] border border-amber-200 text-[#0B3D2E]"
                >
                  Headers: EN / ಕನ್ನಡ
                </button>
                <button
                  type="button"
                  onClick={() => setItems((prev) => [...prev, { month: "", item_name: "", qty: 1, price: 0, total: 0 }])}
                  className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#E9F4EA] border border-emerald-200 text-[#0E5A3E]"
                >
                  + Add Item
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
              <table className="min-w-full text-xs text-left">
                <thead className="bg-[#FFF8E7] text-[#0B3D2E]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold border-b border-amber-200 w-28">{headerLang === "kn" ? "ತಿಂಗಳು / ದಿನಾಂಕ" : "Month / Date"}</th>
                    <th className="px-3 py-2.5 font-semibold border-b border-amber-200">{headerLang === "kn" ? "ವಸ್ತು" : "Item Name"}</th>
                    <th className="px-3 py-2.5 font-semibold border-b border-amber-200 w-32 text-center">{headerLang === "kn" ? "ಪ್ರಮಾಣ" : "Qty"}</th>
                    <th className="px-3 py-2.5 font-semibold border-b border-amber-200 w-28">{headerLang === "kn" ? "ಬೆಲೆ" : "Price"}</th>
                    <th className="px-3 py-2.5 font-semibold border-b border-amber-200 w-28">{headerLang === "kn" ? "ಒಟ್ಟು" : "Total"}</th>
                    <th className="px-2 py-2.5 font-semibold border-b border-amber-200 w-10 text-center">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((row, idx) => (
                    <tr key={idx}>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.month || ""}
                          onChange={(e) => updateRow(idx, "month", e.target.value)}
                          placeholder="Month / Date"
                          className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                        />
                      </td>
                      <td className="p-1.5">
                        <input
                          type="text"
                          value={row.item_name}
                          onChange={(e) => updateRow(idx, "item_name", e.target.value)}
                          placeholder="Item (English / ಕನ್ನಡ)"
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                        />
                      </td>
                      <td className="p-1.5">
                        <div className="flex items-center justify-center gap-1">
                          <button type="button" onClick={() => updateRow(idx, "qty", Math.max(0, (Number(row.qty) || 0) - 1))} className="w-6 h-7 rounded bg-slate-100 font-bold text-xs">-</button>
                          <input type="number" step="any" min="0" value={row.qty} onChange={(e) => updateRow(idx, "qty", e.target.value)} className="w-12 text-center rounded-lg border border-slate-200 py-1 text-xs" />
                          <button type="button" onClick={() => updateRow(idx, "qty", (Number(row.qty) || 0) + 1)} className="w-6 h-7 rounded bg-slate-100 font-bold text-xs">+</button>
                        </div>
                      </td>
                      <td className="p-1.5">
                        <input type="number" step="any" min="0" value={row.price} onChange={(e) => updateRow(idx, "price", e.target.value)} className="w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs" />
                      </td>
                      <td className="p-1.5">
                        <input type="number" value={row.total} readOnly className="w-full rounded-lg border border-slate-100 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-[#0B3D2E]" />
                      </td>
                      <td className="p-1.5 text-center">
                        <button type="button" onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-500 hover:text-rose-700 p-1">
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {files.length > 0 ? (
              <div className="flex flex-wrap items-center gap-3 bg-[#FFFDF7] border border-amber-200 rounded-xl px-3 py-2 text-xs">
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#0B3D2E] cursor-pointer">
                  <input
                    type="radio"
                    name="saveMode"
                    checked={saveMode === "new"}
                    onChange={() => setSaveMode("new")}
                    className="accent-[#0E5A3E]"
                  />
                  <span>Save as New File</span>
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#0B3D2E] cursor-pointer">
                  <input
                    type="radio"
                    name="saveMode"
                    checked={saveMode === "append"}
                    onChange={() => {
                      setSaveMode("append");
                      if (!appendTargetId && files[0]) {
                        setAppendTargetId(String(files[0].file_id || files[0].id || files[0].filename));
                      }
                    }}
                    className="accent-[#0E5A3E]"
                  />
                  <span>Append to Existing Sheet</span>
                </label>
              </div>
            ) : null}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-1">
              {saveMode === "append" && files.length > 0 ? (
                <select
                  value={appendTargetId}
                  onChange={(e) => setAppendTargetId(e.target.value)}
                  className="flex-1 rounded-xl border border-amber-300 bg-[#FFFDF7] px-3 py-2 text-xs font-semibold text-[#0B3D2E] focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
                >
                  {files.map((u) => {
                    const fid = String(u.file_id || u.id || u.filename);
                    return (
                      <option key={fid} value={fid}>
                        Append to: {u.filename} ({u.rows_count ?? u.rows ?? 0} rows)
                      </option>
                    );
                  })}
                </select>
              ) : (
                <input
                  type="text"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
                />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditor(false);
                    setPhotoFile(null);
                    setPreviewUrl("");
                  }}
                  className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white shadow-sm transition"
                >
                  {saving ? "Saving..." : "Save to Files"}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </section>

      <section className="bg-white card-20 border border-amber-200/80 shadow-sm p-4 sm:p-5 space-y-3">
        <h4 className="text-sm font-bold text-[#0B3D2E]">Recent Snaps &amp; Converted Bills</h4>
        {files.length === 0 ? (
          <p className="text-xs text-slate-400">No recent bills yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {files.slice(0, 6).map((u) => (
              <div key={u.file_id || u.id || u.filename} className="p-3 rounded-xl bg-[#FFFDF7] border border-amber-200/70 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0B3D2E] truncate">{u.filename}</span>
                <Link to={`/insights?file=${encodeURIComponent(u.file_id || u.id || u.filename)}`} className="text-[11px] font-semibold text-[#0E5A3E] hover:underline shrink-0">
                  Analyze
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      {cameraOpen ? (
        <div className="fixed inset-0 bg-slate-950/90 z-[1020] flex flex-col items-center justify-center p-4 space-y-4">
          <div className="w-full max-w-md flex items-center justify-between text-white">
            <span className="text-sm font-bold">{t("take_photo")}</span>
            <button
              type="button"
              onClick={stopCamera}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
              aria-label="Close camera"
            >
              <X size={20} />
            </button>
          </div>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="w-full max-w-md max-h-[65vh] rounded-2xl border-2 border-emerald-400 bg-black object-cover"
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={stopCamera}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold bg-white/15 text-white"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={captureFromCamera}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold bg-[#0E5A3E] hover:bg-emerald-700 text-white shadow-lg"
            >
              <Camera size={18} />
              <span>Capture Bill</span>
            </button>
          </div>
        </div>
      ) : null}
    </Layout>
  );
}

