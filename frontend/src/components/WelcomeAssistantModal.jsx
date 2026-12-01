import React, { useEffect, useState } from "react";
import { Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useApp } from "../context/AppContext";
import { speakText, stopSpeaking } from "../utils/formatters";

const KANNADA_WELCOME_SCRIPT =
  "ನಮಸ್ಕಾರ! SheetMind AI ಗೆ ಸ್ವಾಗತ. ನಿಮ್ಮ ಅಂಗಡಿಯ ಎಕ್ಸೆಲ್ ಅಥವಾ CSV ಫೈಲ್‌ಗಳನ್ನು ಅಪ್‌ಲೋಡ್ ಮಾಡಿ, ಅಥವಾ ಬಿಲ್ ಫೋಟೋ ತೆಗೆದು ತಕ್ಷಣ ಎಕ್ಸೆಲ್‌ಗೆ ಬದಲಾಯಿಸಿ. ಕನ್ನಡ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಪ್ರಶ್ನೆ ಕೇಳಿ, ಮಾರಾಟದ ಟ್ರೆಂಡ್ ನೋಡಿ ಮತ್ತು PDF ವರದಿ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ. ನಿಮ್ಮ ವ್ಯಾಪಾರ ಬೆಳವಣಿಗೆಗೆ ನಾನು ಸದಾ ಸಹಾಯಕಳಾಗಿರುತ್ತೇನೆ!";

const ENGLISH_SUBTITLE =
  "Namaskara! Welcome to SheetMind-AI. Upload your Excel or CSV sheets, or snap a handwritten bill photo to convert it into Excel. Ask questions in Kannada or English, explore interactive charts, compare months, and download PDF reports!";

export default function WelcomeAssistantModal() {
  const { user } = useAuth();
  const { showToast } = useApp();
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(true);
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    const key = `sm_welcome_seen_${user.id}`;
    if (!sessionStorage.getItem(key)) {
      const timer = setTimeout(() => setOpen(true), 600);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [user?.id]);

  useEffect(() => () => stopSpeaking(), []);

  const handleClose = () => {
    stopSpeaking();
    setSpeaking(false);
    setMuted(true);
    if (user?.id) {
      sessionStorage.setItem(`sm_welcome_seen_${user.id}`, "1");
    }
    setOpen(false);
  };

  const toggleMute = () => {
    if (!muted || speaking) {
      stopSpeaking();
      setMuted(true);
      setSpeaking(false);
      return;
    }
    setMuted(false);
    setSpeaking(true);
    speakText(KANNADA_WELCOME_SCRIPT, {
      langHint: "kn-IN",
      onEnd: () => {
        setSpeaking(false);
        setMuted(true);
      },
      onError: (msg) => {
        setSpeaking(false);
        setMuted(true);
        showToast(msg, true);
      },
    });
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px] z-[1050] flex items-end sm:items-center justify-center p-4">
      <div className="bg-white border-2 border-amber-200 rounded-3xl max-w-md w-full p-5 shadow-2xl space-y-4 relative overflow-hidden">
        <button
          type="button"
          onClick={handleClose}
          aria-label="Close welcome assistant"
          className="absolute top-3.5 right-3.5 p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-600 transition"
        >
          <X size={16} />
        </button>

        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            {speaking ? (
              <span className="absolute inset-0 rounded-full bg-emerald-400/35 animate-ping" />
            ) : null}
            <img
              src="/assets/ai-assistant.png"
              alt="SheetMind AI Assistant"
              className={`w-20 h-20 rounded-full object-cover border-2 shadow-md relative z-10 ${
                speaking ? "border-[#0E5A3E]" : "border-amber-300"
              }`}
            />
            <span className="absolute -bottom-1 -right-1 z-20 w-7 h-7 rounded-full bg-[#0E5A3E] text-white flex items-center justify-center shadow">
              <Sparkles size={14} />
            </span>
          </div>

          <div className="min-w-0 pr-5">
            <span className="inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#E9F4EA] text-[#0E5A3E]">
              SheetMind-AI Guide
            </span>
            <h4 className="text-base font-extrabold text-[#0B3D2E] mt-1">
              ನಮಸ್ಕಾರ! Welcome to SheetMind-AI
            </h4>
            <p className="text-[11px] text-slate-500">
              {speaking ? "Speaking in Kannada..." : "Muted • Tap Unmute to hear Kannada guide"}
            </p>
          </div>
        </div>

        <div className="bg-[#FFF8E7] border border-amber-200/80 rounded-2xl p-3.5 space-y-2 text-xs leading-relaxed">
          <p className="font-semibold text-[#0B3D2E]">{KANNADA_WELCOME_SCRIPT}</p>
          <p className="text-[11px] text-slate-600 border-t border-amber-200/60 pt-2">{ENGLISH_SUBTITLE}</p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={toggleMute}
            className={`flex-1 inline-flex items-center justify-center gap-2 text-xs font-bold px-4 py-2.5 rounded-xl transition ${
              muted
                ? "bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white shadow-sm"
                : "bg-amber-100 hover:bg-amber-200 text-[#0B3D2E] border border-amber-300"
            }`}
          >
            {muted ? <Volume2 size={16} /> : <VolumeX size={16} />}
            <span>{muted ? "Unmute / ಕೇಳಿ (Kannada)" : "Mute / ನಿಲ್ಲಿಸಿ"}</span>
          </button>

          <button
            type="button"
            onClick={handleClose}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
          >
            Skip / ಮುಚ್ಚಿ
          </button>
        </div>
      </div>
    </div>
  );
}

