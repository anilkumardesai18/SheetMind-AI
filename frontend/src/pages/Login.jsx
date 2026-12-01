import React, { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { FileSpreadsheet, Lock, LogIn, Mail } from "lucide-react";
import LanguageToggle from "../components/LanguageToggle";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const navigate = useNavigate();
  const { lang } = useApp();
  const { session, loading, signIn, isConfigured } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (!loading && session) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) {
      setError(lang === "kn" ? "ದಯವಿಟ್ಟು ಇಮೇಲ್ ಮತ್ತು ಪಾಸ್‌ವರ್ಡ್ ನಮೂದಿಸಿ" : "Please enter email and password.");
      return;
    }
    setSubmitting(true);
    try {
      await signIn(email, password);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err.message || "Invalid email or password.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF8E7] flex flex-col justify-between p-4 sm:p-6">
      <div className="max-w-4xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#0B3D2E] text-emerald-300 flex items-center justify-center shadow-sm">
            <FileSpreadsheet size={20} />
          </div>
          <span className="text-lg font-bold text-[#0B3D2E]">SheetMind-AI</span>
        </div>
        <LanguageToggle />
      </div>

      <div className="max-w-4xl w-full mx-auto my-6 grid grid-cols-1 md:grid-cols-2 bg-white card-20 border border-amber-200/80 shadow-lg overflow-hidden">
        <div className="kirana-bg p-6 sm:p-8 flex flex-col justify-between items-center text-center border-b md:border-b-0 md:border-r border-amber-200/70">
          <div className="w-36 h-44 sm:w-44 sm:h-52 flex items-end justify-center">
            <img
              src="/assets/shopkeeper.png"
              alt="Shopkeeper"
              className="w-full h-full object-contain mix-blend-multiply dark:mix-blend-normal rounded-2xl"
            />
          </div>
          <div className="space-y-2 mt-4">
            <h2 className="text-xl font-extrabold text-[#0B3D2E]">
              {lang === "kn" ? "ನಿಮ್ಮ ವ್ಯಾಪಾರವನ್ನು ಅರ್ಥಮಾಡಿಕೊಳ್ಳಿ" : "Understand your sales. Grow your business!"}
            </h2>
            <p className="text-xs text-slate-600">
              {lang === "kn"
                ? "ಕರ್ನಾಟಕದ ಅಂಗಡಿ ಮಾಲೀಕರಿಗಾಗಿ AI ಡೇಟಾ ವಿಶ್ಲೇಷಕ"
                : "AI Data Analyst for Karnataka Shopkeepers"}
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 flex flex-col justify-center">
          <h1 className="text-xl font-bold text-[#0B3D2E]">
            {lang === "kn" ? "ಲಾಗಿನ್ ಮಾಡಿ" : "Welcome Back"}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {lang === "kn" ? "ನಿಮ್ಮ ಅಂಗಡಿ ಖಾತೆಗೆ ಸೈನ್ ಇನ್ ಮಾಡಿ" : "Sign in to access your sheets & insights"}
          </p>

          {!isConfigured ? (
            <div className="mt-4 p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-900">
              Supabase Auth is not configured. Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code>.
            </div>
          ) : null}

          {error ? (
            <div className="mt-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === "kn" ? "ಪಾಸ್‌ವರ್ಡ್" : "Password"}
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-amber-200 bg-[#FFFDF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end">
              <Link to="/forgot-password" className="text-xs font-semibold text-[#0E5A3E] hover:underline">
                {lang === "kn" ? "ಪಾಸ್‌ವರ್ಡ್ ಮರೆತಿರಾ?" : "Forgot Password?"}
              </Link>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 bg-[#0E5A3E] hover:bg-[#0B3D2E] disabled:opacity-60 text-white text-sm font-semibold py-2.5 rounded-xl shadow-sm transition"
            >
              <LogIn size={18} />
              <span>{submitting ? (lang === "kn" ? "ಲಾಗಿನ್ ಆಗುತ್ತಿದೆ..." : "Logging in...") : lang === "kn" ? "ಲಾಗಿನ್" : "Login"}</span>
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-600">
            {lang === "kn" ? "ಹೊಸ ಖಾತೆ ಬೇಕೇ?" : "New to SheetMind-AI?"}{" "}
            <Link to="/signup" className="font-bold text-[#0E5A3E] hover:underline">
              {lang === "kn" ? "ಸೈನ್ ಅಪ್ ಮಾಡಿ" : "Create Account"}
            </Link>
          </p>
        </div>
      </div>

      <div className="text-center text-[11px] text-slate-500">
        SheetMind-AI • Karnataka Shopkeepers
      </div>
    </div>
  );
}

