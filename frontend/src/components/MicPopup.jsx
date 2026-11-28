import React, { useEffect, useRef, useState } from "react";
import { useApp } from "../context/AppContext";

export default function MicPopup({ open, onClose, onComplete }) {
  const { lang, setLang, showToast, t } = useApp();
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState("");
  const recRef = useRef(null);
  const timerRef = useRef(null);

  const startRecognition = (targetLang) => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      showToast("Voice not supported in this browser", true);
      onClose();
      return;
    }
    if (recRef.current) {
      try {
        recRef.current.abort();
      } catch {}
    }
    const rec = new SpeechRecognition();
    rec.lang = targetLang === "kn" ? "kn-IN" : "en-IN";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      let confirmed = "";
      let interim = "";
      for (let i = 0; i < event.results.length; i++) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) confirmed += `${piece} `;
        else interim += piece;
      }
      setTranscript((confirmed + interim).trim());
    };
    rec.onerror = () => showToast("Voice capture error", true);
    rec.start();
    recRef.current = rec;
  };

  useEffect(() => {
    if (!open) return undefined;
    setSeconds(0);
    setTranscript("");
    startRecognition(lang);
    timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      clearInterval(timerRef.current);
      if (recRef.current) {
        try {
          recRef.current.abort();
        } catch {}
        recRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  const handleToggleLang = () => {
    const next = lang === "kn" ? "en" : "kn";
    setLang(next);
    setTranscript("");
    startRecognition(next);
  };

  const handleStop = () => {
    const finalTxt = transcript.trim();
    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {}
    }
    onClose();
    if (finalTxt) {
      if (lang === "kn" && !/[\u0C80-\u0CFF]/.test(finalTxt)) {
        showToast("Kannada not detected, try speaking slowly or switch to English", true);
      }
      onComplete(finalTxt);
    }
  };

  return (
    <div className="mx-3 mb-2 p-3 rounded-2xl bg-[#0B3D2E] text-white shadow-xl space-y-2.5 shrink-0">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping shrink-0" />
          <span className="text-xs font-semibold truncate">
            {lang === "kn" ? "Speaking: ಕನ್ನಡ (kn-IN)" : "Speaking: English (en-IN)"}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleLang}
            className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-emerald-200"
          >
            Switch EN/KN
          </button>
          <span className="text-xs font-mono text-emerald-300">
            {mm}:{ss}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-center gap-1 h-5">
        <span className="w-1 bg-emerald-400 rounded-full animate-pulse h-3" />
        <span className="w-1 bg-emerald-300 rounded-full animate-pulse h-5" />
        <span className="w-1 bg-emerald-400 rounded-full animate-pulse h-2" />
        <span className="w-1 bg-emerald-300 rounded-full animate-pulse h-4" />
        <span className="w-1 bg-emerald-400 rounded-full animate-pulse h-3" />
      </div>

      <p className="text-xs text-emerald-100 bg-white/10 rounded-lg px-2.5 py-1.5 min-h-[28px] italic">
        {transcript || "..."}
      </p>

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleStop}
          className="flex-1 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold py-2 rounded-xl transition"
        >
          {t("mic_stop")}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="px-4 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold py-2 rounded-xl transition"
        >
          {t("mic_cancel")}
        </button>
      </div>
    </div>
  );
}

