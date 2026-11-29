import React, { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, FileSpreadsheet, Mail, Send } from "lucide-react";
import LanguageToggle from "../components/LanguageToggle";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";

export default function ForgotPassword() {
  const { lang } = useApp();
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim()) {
      setError(lang === "kn" ? "ದಯವಿಟ್ಟು ಇಮೇಲ್ ನಮೂದಿಸಿ" : "Please enter your email.");
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(email);
      setSent(true);
    } catch (err) {
      setError(err.message || "Could not send reset email.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF8E7] flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#0B3D2E] text-emerald-300 flex items-center justify-center shadow-sm">
            <FileSpreadsheet size={20} />
          </div>
          <span className="text-lg font-bold text-[#0B3D2E]">SheetMind-AI</span>
        </div>
        <LanguageToggle />
      </div>

      <div className="max-w-md w-full mx-auto bg-white card-20 border border-amber-200/80 shadow-lg p-6 sm:p-8 space-y-5">
        <div>
          <h1 className="text-xl font-bold text-[#0B3D2E]">
            {lang === "kn" ? "ಪಾಸ್‌ವರ್ಡ್ ಮರುಹೊಂದಿಸಿ" : "Reset Password"}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {lang === "kn"
              ? "ಪಾಸ್‌ವರ್ಡ್ ರೀಸೆಟ್ ಲಿಂಕ್ ಪಡೆಯಲು ನಿಮ್ಮ ಇಮೇಲ್ ನಮೂದಿಸಿ"
              : "Enter your registered email to receive a password reset link."}
          </p>
        </div>

        {error ? (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
            {error}
          </div>
        ) : null}

        {sent ? (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
            {lang === "kn"
              ? "ಪಾಸ್‌ವರ್ಡ್ ರೀಸೆಟ್ ಲಿಂಕ್ ಕಳುಹಿಸಲಾಗಿದೆ. ದಯವಿಟ್ಟು ನಿಮ್ಮ ಇನ್‌ಬಾಕ್ಸ್ ಪರಿಶೀಲಿಸಿ."
              : "Password reset link sent! Please check your email inbox."}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === "kn" ? "ಇಮೇಲ್" : "Email"}
              </label>
              <div className="relative">
                <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="shop@example.com"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-amber-200 bg-[#FFFDF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 bg-[#0E5A3E] hover:bg-[#0B3D2E] disabled:opacity-60 text-white text-sm font-semibold py-2.5 rounded-xl shadow-sm transition"
            >
              <Send size={16} />
              <span>{submitting ? "Sending..." : lang === "kn" ? "ಲಿಂಕ್ ಕಳುಹಿಸಿ" : "Send Reset Link"}</span>
            </button>
          </form>
        )}

        <Link to="/login" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E5A3E] hover:underline">
          <ArrowLeft size={14} />
          <span>{lang === "kn" ? "ಲಾಗಿನ್‌ಗೆ ಹಿಂತಿರುಗಿ" : "Back to Login"}</span>
        </Link>
      </div>

      <div className="text-center text-[11px] text-slate-500">
        SheetMind-AI • Karnataka Shopkeepers
      </div>
    </div>
  );
}

