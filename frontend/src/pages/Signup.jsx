import React, { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { FileSpreadsheet, Lock, Mail, Phone, Store, User, UserPlus } from "lucide-react";
import LanguageToggle from "../components/LanguageToggle";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";

export default function Signup() {
  const navigate = useNavigate();
  const { lang } = useApp();
  const { session, loading, signUp } = useAuth();

  const [shopName, setShopName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  if (!loading && session) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setInfo("");

    const cleanPhone = phone.replace(/\D/g, "");
    if (!shopName.trim() || !ownerName.trim()) {
      setError(lang === "kn" ? "ಅಂಗಡಿ ಹೆಸರು ಮತ್ತು ಮಾಲೀಕರ ಹೆಸರನ್ನು ನಮೂದಿಸಿ" : "Shop name and owner name are required.");
      return;
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      setError(lang === "kn" ? "ದಯವಿಟ್ಟು 10-ಅಂಕಿಯ ಫೋನ್ ಸಂಖ್ಯೆಯನ್ನು ನಮೂದಿಸಿ" : "Please enter a valid 10-digit phone number.");
      return;
    }
    if (password.length < 6) {
      setError(lang === "kn" ? "ಪಾಸ್‌ವರ್ಡ್ ಕನಿಷ್ಠ 6 ಅಕ್ಷರಗಳಿರಬೇಕು" : "Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError(lang === "kn" ? "ಪಾಸ್‌ವರ್ಡ್‌ಗಳು ಹೊಂದಿಕೆಯಾಗುತ್ತಿಲ್ಲ" : "Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const data = await signUp({
        email,
        password,
        shop_name: shopName,
        owner_name: ownerName,
        phone: cleanPhone,
      });
      if (data?.session) {
        navigate("/", { replace: true });
      } else {
        setInfo(
          lang === "kn"
            ? "ಖಾತೆ ರಚಿಸಲಾಗಿದೆ! ದಯವಿಟ್ಟು ನಿಮ್ಮ ಇಮೇಲ್ ಪರಿಶೀಲಿಸಿ ನಂತರ ಲಾಗಿನ್ ಮಾಡಿ."
            : "Account created! Please check your email to confirm, then login."
        );
      }
    } catch (err) {
      setError(err.message || "Signup failed.");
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

      <div className="max-w-4xl w-full mx-auto my-6 grid grid-cols-1 md:grid-cols-12 bg-white card-20 border border-amber-200/80 shadow-lg overflow-hidden">
        <div className="md:col-span-5 kirana-bg p-6 sm:p-8 flex flex-col justify-between items-center text-center border-b md:border-b-0 md:border-r border-amber-200/70">
          <div className="w-36 h-44 flex items-end justify-center">
            <img
              src="/assets/shopkeeper.png"
              alt="Shopkeeper"
              className="w-full h-full object-contain mix-blend-multiply dark:mix-blend-normal rounded-2xl"
            />
          </div>
          <div className="space-y-2 mt-4">
            <h2 className="text-lg font-extrabold text-[#0B3D2E]">
              {lang === "kn" ? "ನಿಮ್ಮ ಅಂಗಡಿಯನ್ನು ಸೇರಿಸಿ" : "Register Your Kirana Store"}
            </h2>
            <p className="text-xs text-slate-600">
              {lang === "kn"
                ? "ನಿಮ್ಮ ಎಕ್ಸೆಲ್ ಶೀಟ್‌ಗಳು ಮತ್ತು ಬಿಲ್‌ಗಳನ್ನು ಸುರಕ್ಷಿತವಾಗಿ ಉಳಿಸಿ"
                : "Keep your sales sheets and snapped bills private and secure."}
            </p>
          </div>
        </div>

        <div className="md:col-span-7 p-6 sm:p-8">
          <h1 className="text-xl font-bold text-[#0B3D2E]">
            {lang === "kn" ? "ಹೊಸ ಖಾತೆ ತೆರೆಯಿರಿ" : "Create Account"}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            {lang === "kn" ? "ಕೆಳಗಿನ ವಿವರಗಳನ್ನು ಭರ್ತಿ ಮಾಡಿ" : "Enter your shop and owner details"}
          </p>

          {error ? (
            <div className="mt-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
              {error}
            </div>
          ) : null}

          {info ? (
            <div className="mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium">
              {info}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === "kn" ? "ಅಂಗಡಿ ಹೆಸರು" : "Shop Name"}
              </label>
              <div className="relative">
                <Store size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="Sri Lakshmi Kirana"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-amber-200 bg-[#FFFDF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === "kn" ? "ಮಾಲೀಕರ ಹೆಸರು" : "Owner Name"}
              </label>
              <div className="relative">
                <User size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Anil Kumar"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-amber-200 bg-[#FFFDF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === "kn" ? "ಫೋನ್ (10 ಅಂಕಿ)" : "Phone (10-digit)"}
              </label>
              <div className="relative">
                <Phone size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="tel"
                  required
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="9876543210"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-amber-200 bg-[#FFFDF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === "kn" ? "ಇಮೇಲ್" : "Email"}
              </label>
              <div className="relative">
                <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@example.com"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-amber-200 bg-[#FFFDF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === "kn" ? "ಪಾಸ್‌ವರ್ಡ್ (ಕನಿಷ್ಠ 6)" : "Password (min 6)"}
              </label>
              <div className="relative">
                <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-amber-200 bg-[#FFFDF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === "kn" ? "ಪಾಸ್‌ವರ್ಡ್ ದೃಢೀಕರಿಸಿ" : "Confirm Password"}
              </label>
              <div className="relative">
                <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-amber-200 bg-[#FFFDF7] text-sm focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
                />
              </div>
            </div>

            <div className="sm:col-span-2 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 bg-[#0E5A3E] hover:bg-[#0B3D2E] disabled:opacity-60 text-white text-sm font-semibold py-2.5 rounded-xl shadow-sm transition"
              >
                <UserPlus size={18} />
                <span>{submitting ? (lang === "kn" ? "ಖಾತೆ ರಚಿಸಲಾಗುತ್ತಿದೆ..." : "Creating Account...") : lang === "kn" ? "ಸೈನ್ ಅಪ್" : "Sign Up"}</span>
              </button>
            </div>
          </form>

          <p className="mt-4 text-center text-xs text-slate-600">
            {lang === "kn" ? "ಈಗಾಗಲೇ ಖಾತೆ ಇದೆಯೇ?" : "Already have an account?"}{" "}
            <Link to="/login" className="font-bold text-[#0E5A3E] hover:underline">
              {lang === "kn" ? "ಲಾಗಿನ್ ಮಾಡಿ" : "Login"}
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

