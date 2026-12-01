import React, { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Sparkles, Volume2, X } from "lucide-react";
import { API_URL, useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import { speakText, stopSpeaking } from "../utils/formatters";

export default function LiveVoiceModal({ open, onClose, onExchange }) {
  const { activeFile, activeSheetName, askAI, lang, showToast, t } = useApp();
  const { accessToken } = useAuth();

  const [voiceLang, setVoiceLang] = useState(lang === "kn" ? "kn" : "en");
  const [phase, setPhase] = useState("paused"); // listening | thinking | speaking | paused
  const [liveTranscript, setLiveTranscript] = useState("");
  const [lastAnswer, setLastAnswer] = useState("");

  const recognitionRef = useRef(null);
  const mediaRecRef = useRef(null);
  const streamRef = useRef(null);
  const openRef = useRef(open);
  const voiceLangRef = useRef(voiceLang);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);

  const cleanupAudio = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecRef.current && mediaRecRef.current.state !== "inactive") {
      try {
        mediaRecRef.current.stop();
      } catch {
        // ignore
      }
      mediaRecRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    stopSpeaking();
  }, []);

  const handleClose = useCallback(() => {
    cleanupAudio();
    setPhase("paused");
    setLiveTranscript("");
    onClose();
  }, [cleanupAudio, onClose]);

  const startListening = useCallback(() => {
    if (!openRef.current) return;
    if (!activeFile?.filename) {
      showToast("Please upload or select a file first!", true);
      setPhase("paused");
      return;
    }

    cleanupAudio();
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (SR) {
      const rec = new SR();
      rec.lang = voiceLangRef.current === "kn" ? "kn-IN" : "en-IN";
      rec.interimResults = true;
      rec.continuous = false;
      recognitionRef.current = rec;

      let finalText = "";
      setLiveTranscript("");
      setPhase("listening");

      rec.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const tChunk = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) finalText += `${tChunk} `;
          else interim += tChunk;
        }
        setLiveTranscript((finalText || interim).trim());
      };

      rec.onerror = (err) => {
        if (err?.error === "not-allowed") {
          showToast("Microphone permission denied.", true);
          setPhase("paused");
        } else if (err?.error === "no-speech" && openRef.current) {
          setPhase("paused");
        } else {
          setPhase("paused");
        }
      };

      rec.onend = async () => {
        const spoken = finalText.trim();
        if (!openRef.current) return;
        if (!spoken) {
          setPhase("paused");
          return;
        }
        setPhase("thinking");
        try {
          const res = await askAI(spoken, activeFile.filename, activeSheetName, voiceLangRef.current);
          const answerText = (res?.answer || "").trim();
          if (!answerText) throw new Error("Empty response from AI");
          setLastAnswer(answerText);
          if (onExchange) onExchange(spoken, res);
          if (!openRef.current) return;

          setPhase("speaking");
          speakText(answerText, {
            langHint: res.language === "kn" ? "kn-IN" : "en-IN",
            preferBrowser: true,
            onEnd: () => {
              if (openRef.current) {
                startListening();
              }
            },
            onError: () => {
              if (openRef.current) setPhase("paused");
            },
          });
        } catch (err) {
          showToast(err.message || "Voice analysis failed", true);
          if (openRef.current) setPhase("paused");
        }
      };

      try {
        rec.start();
      } catch {
        setPhase("paused");
      }
      return;
    }

    // Fallback: MediaRecorder -> /voice-ask
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast("Microphone is not supported in this browser.", true);
      setPhase("paused");
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((stream) => {
        if (!openRef.current) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        const chunks = [];
        const mr = new MediaRecorder(stream);
        mediaRecRef.current = mr;
        setPhase("listening");
        setLiveTranscript("");

        mr.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        mr.onstop = async () => {
          stream.getTracks().forEach((tr) => tr.stop());
          streamRef.current = null;
          if (!openRef.current || chunks.length === 0) {
            setPhase("paused");
            return;
          }
          setPhase("thinking");
          try {
            const rawMime = (mr.mimeType || "audio/webm").split(";")[0].trim();
            const isMp4 = rawMime.includes("mp4");
            const blob = new Blob(chunks, { type: rawMime || "audio/webm" });
            const fd = new FormData();
            fd.append("audio", blob, isMp4 ? "voice.mp4" : "voice.webm");
            fd.append("filename", activeFile.filename);
            fd.append("language", voiceLangRef.current);
            if (activeSheetName) fd.append("sheet_name", activeSheetName);
            const res = await fetch(`${API_URL}/voice-ask`, {
              method: "POST",
              headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
              body: fd,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.detail || `Server error (${res.status})`);
            const answerText = (data.answer || "").trim();
            if (!answerText) throw new Error("Empty response from AI");
            setLiveTranscript(data.transcript || "");
            setLastAnswer(answerText);
            if (onExchange) onExchange(data.transcript, data);
            setPhase("speaking");
            speakText(answerText, {
              langHint: data.language === "kn" ? "kn-IN" : "en-IN",
              preferBrowser: true,
              onEnd: () => {
                if (openRef.current) startListening();
              },
              onError: () => {
                if (openRef.current) setPhase("paused");
              },
            });
          } catch (err) {
            const msg = err.message || "Voice ask failed";
            setLastAnswer(msg);
            showToast(msg, true);
            if (openRef.current) setPhase("paused");
          }
        };

        mr.start();
        setTimeout(() => {
          if (mr.state === "recording") mr.stop();
        }, 5500);
      })
      .catch(() => {
        showToast("Microphone permission denied.", true);
        setPhase("paused");
      });
  }, [activeFile, activeSheetName, accessToken, askAI, cleanupAudio, onExchange, showToast]);

  useEffect(() => {
    if (open) {
      setVoiceLang(lang === "kn" ? "kn" : "en");
      setLastAnswer("");
      setLiveTranscript("");
      const timer = setTimeout(() => startListening(), 250);
      return () => clearTimeout(timer);
    }
    cleanupAudio();
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const statusText =
    phase === "listening"
      ? t("live_listening")
      : phase === "thinking"
        ? t("live_thinking")
        : phase === "speaking"
          ? t("live_speaking")
          : t("live_paused");

  const handleOrbTap = () => {
    if (phase === "speaking" || phase === "paused") {
      startListening();
    } else if (phase === "listening") {
      cleanupAudio();
      setPhase("paused");
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-[1060] flex items-center justify-center p-4">
      <div className="bg-white border-2 border-emerald-200 rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5 relative text-center">
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close live voice"
          className="absolute top-4 right-4 p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600"
        >
          <X size={16} />
        </button>

        <div className="flex items-center justify-center gap-2">
          <Sparkles size={16} className="text-[#0E5A3E]" />
          <span className="text-sm font-extrabold text-[#0B3D2E]">{t("live_voice")}</span>
          <div className="ml-2 inline-flex bg-[#FFF8E7] p-0.5 rounded-full border border-amber-200 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => {
                setVoiceLang("en");
                voiceLangRef.current = "en";
                if (phase === "listening") startListening();
              }}
              className={`px-2.5 py-0.5 rounded-full ${voiceLang === "en" ? "bg-[#0E5A3E] text-white" : "text-slate-600"}`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => {
                setVoiceLang("kn");
                voiceLangRef.current = "kn";
                if (phase === "listening") startListening();
              }}
              className={`px-2.5 py-0.5 rounded-full ${voiceLang === "kn" ? "bg-[#0E5A3E] text-white" : "text-slate-600"}`}
            >
              ಕನ್ನಡ
            </button>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 truncate">
          {activeFile?.filename || "No file"}
          {activeSheetName ? ` • ${activeSheetName}` : ""}
        </p>

        {/* Animated Voice Orb */}
        <div className="py-3 flex flex-col items-center justify-center">
          <button
            type="button"
            onClick={handleOrbTap}
            className="relative w-32 h-32 rounded-full flex items-center justify-center focus:outline-none group"
          >
            {phase === "listening" || phase === "speaking" ? (
              <>
                <span className="absolute inset-0 rounded-full bg-emerald-400/25 animate-ping" />
                <span className="absolute -inset-2 rounded-full border-2 border-emerald-400/50 animate-pulse" />
              </>
            ) : null}
            <img
              src="/assets/ai-assistant.png"
              alt="SheetMind Live Voice"
              className={`w-28 h-28 rounded-full object-cover border-4 shadow-xl relative z-10 transition-transform group-hover:scale-105 ${
                phase === "listening"
                  ? "border-emerald-500"
                  : phase === "speaking"
                    ? "border-amber-400"
                    : "border-slate-300"
              }`}
            />
            <span className="absolute bottom-1 right-1 z-20 w-9 h-9 rounded-full bg-[#0E5A3E] text-white flex items-center justify-center shadow-md border-2 border-white">
              {phase === "listening" ? (
                <Mic size={16} />
              ) : phase === "speaking" ? (
                <Volume2 size={16} />
              ) : (
                <MicOff size={16} />
              )}
            </span>
          </button>
          <p className="text-sm font-bold text-[#0B3D2E] mt-3">{statusText}</p>
        </div>

        {/* Live Transcript & Answer Captions */}
        <div className="bg-[#FFFDF7] border border-amber-200 rounded-2xl p-3.5 text-left space-y-2 min-h-[88px] max-h-40 overflow-y-auto">
          {liveTranscript ? (
            <p className="text-xs text-slate-600">
              <strong className="text-[#0B3D2E]">You:</strong> {liveTranscript}
            </p>
          ) : null}
          {lastAnswer ? (
            <p className="text-xs text-[#152920] leading-relaxed">
              <strong className="text-[#0E5A3E]">SheetMind-AI:</strong> {lastAnswer}
            </p>
          ) : null}
          {!liveTranscript && !lastAnswer ? (
            <p className="text-xs text-slate-400 text-center py-4">
              {voiceLang === "kn"
                ? "ಉದಾ: 'ಈ ತಿಂಗಳ ಒಟ್ಟು ಮಾರಾಟ ಎಷ್ಟು?' ಎಂದು ಕೇಳಿ..."
                : "Try asking: 'What are my top 5 selling items?'"}
            </p>
          ) : null}
        </div>

        <div className="flex items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={handleOrbTap}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-[#E9F4EA] hover:bg-emerald-100 text-[#0E5A3E] border border-emerald-200 transition"
          >
            {phase === "listening" ? <MicOff size={15} /> : <Mic size={15} />}
            <span>
              {phase === "listening" ? "Pause" : phase === "speaking" ? "Interrupt & Speak" : "Speak"}
            </span>
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white shadow-sm transition"
          >
            <PhoneOff size={15} />
            <span>{t("live_end_call")}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

