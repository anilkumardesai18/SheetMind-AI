import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AudioLines, MessageCircle, Mic, SendHorizontal, Sparkles, Square, Volume2, X } from "lucide-react";
import { useApp } from "../context/AppContext";
import { speakText, stopSpeaking } from "../utils/formatters";
import MicPopup from "./MicPopup";
import LiveVoiceModal from "./LiveVoiceModal";

const EXAMPLE_PILLS = [
  "ಈ ತಿಂಗಳ ಒಟ್ಟು ಮಾರಾಟ ಎಷ್ಟು?",
  "Top 5 selling items?",
  "Profit margin ಎಷ್ಟು?",
  "Sales trend chart ತೋರಿಸಿ",
];

export default function FloatingAI() {
  const { activeFile, activeSheetName, chats, askAI, aiOpen, setAiOpen, aiPrefill, setAiPrefill, showToast, t } = useApp();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState([]);
  const [sending, setSending] = useState(false);
  const [micOpen, setMicOpen] = useState(false);
  const [liveOpen, setLiveOpen] = useState(false);
  const [showMascot, setShowMascot] = useState(true);
  const [speakingIdx, setSpeakingIdx] = useState(null);
  const bodyRef = useRef(null);

  useEffect(() => {
    if (!showMascot) return undefined;
    const timer = setTimeout(() => setShowMascot(false), 9500);
    return () => clearTimeout(timer);
  }, [showMascot]);

  const stopSpeech = () => {
    stopSpeaking();
    setSpeakingIdx(null);
  };

  const speakAnswer = (text, idx) => {
    if (speakingIdx === idx) {
      stopSpeech();
      return;
    }
    setSpeakingIdx(idx);
    speakText(text, {
      onEnd: () => setSpeakingIdx(null),
      onError: (msg) => {
        setSpeakingIdx(null);
        showToast(msg, true);
      },
    });
  };

  useEffect(() => {
    if (!aiOpen) stopSpeech();
    return () => stopSpeech();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiOpen]);

  useEffect(() => {
    if (aiOpen && messages.length === 0 && chats.length > 0) {
      const seeded = [];
      chats.slice(0, 5).reverse().forEach((c) => {
        seeded.push({ role: "user", text: c.question });
        seeded.push({ role: "assistant", text: c.answer });
      });
      setMessages(seeded);
    }
  }, [aiOpen, chats, messages.length]);

  useEffect(() => {
    if (bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [messages, sending]);

  const sendQuestion = async (q) => {
    const text = (q || "").trim();
    if (!text) return;
    if (!activeFile?.filename) {
      showToast("Please upload or select a file first!", true);
      return;
    }
    setMessages((prev) => [...prev, { role: "user", text }]);
    setInput("");
    setSending(true);
    try {
      const res = await askAI(text, activeFile.filename, activeSheetName);
      const langTag = res.language === "kn" ? "Answered in Kannada" : "Answered in English";
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: res.answer, meta: `${langTag} • ${res.elapsed_seconds}s` },
      ]);
    } catch (err) {
      setMessages((prev) => [...prev, { role: "assistant", text: err.message || "Backend error", error: true }]);
      showToast(err.message || "Backend error", true);
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    if (aiOpen && aiPrefill) {
      const q = aiPrefill;
      setAiPrefill("");
      sendQuestion(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aiOpen, aiPrefill]);

  return (
    <>
      {/* Animated Pop-up Mascot + Waving Cloud */}
      {!aiOpen && !liveOpen && showMascot ? (
        <div className="sm-mascot-pop fixed bottom-[170px] right-4 md:bottom-24 md:right-6 z-[999] flex items-end gap-2 max-w-[260px]">
          <div
            onClick={() => {
              setShowMascot(false);
              setAiOpen(true);
            }}
            role="button"
            tabIndex={0}
            className="sm-cloud-float cursor-pointer bg-white border-2 border-amber-300 rounded-2xl rounded-br-sm px-3.5 py-2.5 shadow-xl relative"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowMascot(false);
              }}
              aria-label="Dismiss greeting"
              className="absolute -top-2 -left-2 w-5 h-5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center shadow text-[10px]"
            >
              <X size={11} />
            </button>
            <p className="text-xs font-bold text-[#0B3D2E] leading-snug">
              <span className="sm-wave-hand mr-1">👋</span>
              {t("mascot_greeting")}
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowMascot(false);
                setLiveOpen(true);
              }}
              className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-[#E9F4EA] text-[#0E5A3E] border border-emerald-200 hover:bg-emerald-100 transition"
            >
              <AudioLines size={11} />
              <span>{t("live_voice")}</span>
            </button>
          </div>
          <img
            src="/assets/ai-assistant.png"
            alt="SheetMind AI Mascot"
            onClick={() => {
              setShowMascot(false);
              setAiOpen(true);
            }}
            className="w-12 h-12 rounded-full object-cover border-2 border-[#0E5A3E] shadow-lg cursor-pointer shrink-0 bg-[#FFF8E7]"
          />
        </div>
      ) : null}

      <button
        type="button"
        onMouseEnter={() => {
          if (!aiOpen && !liveOpen) setShowMascot(true);
        }}
        onClick={() => {
          setShowMascot(false);
          setAiOpen(!aiOpen);
        }}
        aria-label="Open SheetMind-AI Chat"
        className="sm-fab-spring fixed bottom-[100px] right-4 md:bottom-6 md:right-6 z-[999] w-[60px] h-[60px] rounded-full bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white shadow-[0_10px_25px_rgba(11,61,46,0.35)] flex items-center justify-center active:scale-95 transition-transform"
      >
        <MessageCircle size={26} />
      </button>

      {aiOpen ? (
        <>
          <div onClick={() => setAiOpen(false)} className="fixed inset-0 bg-slate-900/40 z-[998]" />
          <section className="fixed z-[1000] bg-white border border-amber-200 shadow-2xl flex flex-col overflow-hidden inset-x-0 bottom-0 h-[80vh] rounded-t-[24px] md:inset-x-auto md:bottom-24 md:right-6 md:w-[380px] md:h-[520px] md:rounded-[20px]">
            <div className="bg-[#0B3D2E] text-white px-4 py-3 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles size={18} className="text-emerald-300 shrink-0" />
                <span className="text-xs sm:text-sm font-bold truncate">{t("ask_popup_header")}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAiOpen(false);
                    setLiveOpen(true);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/25 hover:bg-emerald-500/40 text-emerald-100 border border-emerald-400/30 transition"
                >
                  <AudioLines size={13} />
                  <span>{t("live_voice")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAiOpen(false)}
                  className="text-white/80 hover:text-white p-1 rounded-lg hover:bg-white/10"
                  aria-label="Close chat"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="bg-[#FFF8E7] px-4 py-1.5 border-b border-amber-200/80 flex items-center justify-between text-[11px] text-[#0B3D2E] shrink-0">
              <span className="truncate">
                File: <strong>{activeFile?.filename || "None selected"}</strong>
                {activeSheetName ? <span className="ml-1 text-[#0E5A3E] font-semibold">• {activeSheetName}</span> : null}
              </span>
              <Link to="/files" onClick={() => setAiOpen(false)} className="font-semibold text-[#0E5A3E] hover:underline shrink-0">
                Change
              </Link>
            </div>

            <div ref={bodyRef} className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-[#FFFDF7]">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">Ask any question about your uploaded sheet!</p>
              ) : (
                messages.map((m, idx) => (
                  <div key={idx} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                    <div
                      className={
                        m.role === "user"
                          ? "bg-[#0E5A3E] text-white text-xs px-3.5 py-2 rounded-2xl rounded-br-sm max-w-[85%]"
                          : m.error
                          ? "bg-rose-50 text-rose-700 border border-rose-200 text-xs px-3.5 py-2 rounded-2xl max-w-[90%]"
                          : "bg-[#FFF8E7] border border-amber-200 text-[#152920] text-xs px-3.5 py-2 rounded-2xl rounded-bl-sm max-w-[90%] whitespace-pre-wrap"
                      }
                    >
                      <div>{m.text}</div>
                      {m.role === "assistant" && !m.error ? (
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <span className="text-[10px] text-slate-500">{m.meta || ""}</span>
                          <button
                            type="button"
                            onClick={() => speakAnswer(m.text, idx)}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-amber-200 text-[#0E5A3E] hover:bg-[#E9F4EA] transition"
                          >
                            {speakingIdx === idx ? <Square size={10} /> : <Volume2 size={11} />}
                            <span>
                              {speakingIdx === idx
                                ? "Stop"
                                : /[\u0C80-\u0CFF]/.test(m.text)
                                  ? "ಕೇಳಿ"
                                  : "Listen"}
                            </span>
                          </button>
                        </div>
                      ) : m.meta ? (
                        <div className="text-[10px] text-slate-500 mt-1">{m.meta}</div>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
              {sending ? (
                <div className="flex justify-start">
                  <div className="bg-[#FFF8E7] border border-amber-200 text-[#152920] text-xs px-3.5 py-2 rounded-2xl">
                    Thinking...
                  </div>
                </div>
              ) : null}
            </div>

            <MicPopup
              open={micOpen}
              onClose={() => setMicOpen(false)}
              onComplete={(txt) => {
                setInput(txt);
                sendQuestion(txt);
              }}
            />

            <div className="p-3 bg-white border-t border-amber-200/80 space-y-2 shrink-0">
              <div className="grid grid-cols-2 gap-1.5">
                {EXAMPLE_PILLS.map((pill) => (
                  <button
                    key={pill}
                    type="button"
                    onClick={() => sendQuestion(pill)}
                    className="text-[10px] bg-[#FFF8E7] hover:bg-[#E9F4EA] text-[#0B3D2E] px-2 py-1 rounded-full border border-amber-200 truncate"
                  >
                    {pill}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendQuestion(input);
                }}
                className="flex items-center gap-1.5 bg-[#FFFDF7] border border-slate-200 rounded-full px-2.5 py-1"
              >
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={t("ask_placeholder")}
                  className="flex-1 bg-transparent text-xs py-1.5 px-1 focus:outline-none text-slate-800"
                />
                <button
                  type="button"
                  onClick={() => setMicOpen(true)}
                  title="Voice Input"
                  className="w-8 h-8 rounded-full bg-[#FFF8E7] hover:bg-amber-100 text-[#0B3D2E] flex items-center justify-center shrink-0"
                >
                  <Mic size={16} />
                </button>
                <button
                  type="submit"
                  disabled={sending}
                  title="Send"
                  className="w-8 h-8 rounded-full bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white flex items-center justify-center shrink-0"
                >
                  <SendHorizontal size={15} />
                </button>
              </form>
            </div>
          </section>
        </>
      ) : null}

      <LiveVoiceModal
        open={liveOpen}
        onClose={() => setLiveOpen(false)}
        onExchange={(q, res) => {
          const langTag = res.language === "kn" ? "Answered in Kannada" : "Answered in English";
          setMessages((prev) => [
            ...prev,
            { role: "user", text: q },
            { role: "assistant", text: res.answer, meta: `${langTag} • ${res.elapsed_seconds}s` },
          ]);
        }}
      />
    </>
  );
}

