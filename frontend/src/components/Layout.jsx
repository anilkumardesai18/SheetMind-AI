import React, { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  BarChart2,
  Bell,
  Camera,
  FileSpreadsheet,
  FileText,
  Folder,
  HelpCircle,
  House,
  Settings,
  Store,
  Sun,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";
import LanguageToggle from "./LanguageToggle";
import FloatingAI from "./FloatingAI";
import WelcomeAssistantModal from "./WelcomeAssistantModal";
import BrandLogo from "./BrandLogo";

let hasPlayedShellIntro = false;

export default function Layout({ titleKey = "welcome_title", subKey = "welcome_sub", subText, children }) {
  const { pathname } = useLocation();
  const { lang, files, chats, dbConnected, toggleTheme, showToast, toasts, t } = useApp();
  const { user } = useAuth();
  const ownerName = user?.user_metadata?.owner_name || user?.email || "Shopkeeper";
  const firstName = user?.user_metadata?.owner_name
    ? user.user_metadata.owner_name.trim().split(/\s+/)[0]
    : user?.email
      ? user.email.split("@")[0]
      : "";
  const headerTitle =
    titleKey === "welcome_title"
      ? firstName
        ? lang === "kn"
          ? `ಸ್ವಾಗತ, ${firstName}!`
          : `Welcome back, ${firstName}!`
        : t("welcome_title")
      : t(titleKey);
  const shopSub = user?.user_metadata?.shop_name || t("user_role");
  const userAddress = user?.user_metadata?.address || "";
  const headerSub =
    subText !== undefined
      ? subText
      : userAddress
      ? `${userAddress} • ${t(subKey)}`
      : t(subKey);
  const [animateShell] = useState(() => !hasPlayedShellIntro);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifRead, setNotifRead] = useState(false);

  const notifications = React.useMemo(() => {
    const items = [];
    if (files.length > 0) {
      const latest = files[0];
      const top1 = latest?.summary_json?.top_items?.[0];
      items.push({
        id: "latest-file",
        title: lang === "kn" ? `ಇತ್ತೀಚಿನ ಫೈಲ್: ${latest.filename}` : `Latest file: ${latest.filename}`,
        sub:
          lang === "kn"
            ? `${latest.rows_count ?? latest.rows ?? 0} ದಾಖಲೆಗಳು ವಿಶ್ಲೇಷಣೆಗೆ ಸಿದ್ಧ`
            : `${latest.rows_count ?? latest.rows ?? 0} rows ready for analytics`,
      });
      if (top1) {
        items.push({
          id: "top-item",
          title: lang === "kn" ? `ಅಗ್ರ ವಸ್ತು: ${top1.full_name || top1.name}` : `Top driver: ${top1.full_name || top1.name}`,
          sub:
            lang === "kn"
              ? `ಒಟ್ಟು ಮಾರಾಟದಲ್ಲಿ ${top1.percent}% ಪಾಲು`
              : `Contributing ${top1.percent}% share`,
        });
      }
    } else {
      items.push({
        id: "empty",
        title: lang === "kn" ? "ಪ್ರಾರಂಭಿಸಲು ಫೈಲ್ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ" : "Upload your first Excel or Bill",
        sub: lang === "kn" ? "ಅಥವಾ ಮಾದರಿ ಕಿರಾಣಿ ಶೀಟ್ ಪ್ರಯತ್ನಿಸಿ" : "Or try the 1-click Sample Kirana Sheet",
      });
    }
    if (chats.length > 0) {
      items.push({
        id: "chats",
        title: lang === "kn" ? `${chats.length} AI ಪ್ರಶ್ನೋತ್ತರಗಳು ಉಳಿಸಲಾಗಿದೆ` : `${chats.length} AI Q&A insights saved`,
        sub: lang === "kn" ? "AI ಚಾಟ್‌ನಲ್ಲಿ ಇತಿಹಾಸ ನೋಡಿ" : "View recent answers in AI Chat",
      });
    }
    return items;
  }, [files, chats, lang]);

  useEffect(() => {
    setNotifRead(false);
  }, [files.length, chats.length]);

  useEffect(() => {
    hasPlayedShellIntro = true;
  }, []);

  const isActive = (path) => pathname === path;

  const navCls = (path) =>
    isActive(path)
      ? "w-full flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#147A55] text-white font-medium text-sm shadow-sm transition"
      : "w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-white/85 hover:bg-white/10 hover:text-white text-sm transition";

  const mobCls = (path) =>
    isActive(path)
      ? "flex flex-col items-center justify-center gap-1 text-[#0B3D2E] font-bold active:scale-90 transition-transform"
      : "flex flex-col items-center justify-center gap-1 text-[#8A8A8A] active:scale-90 transition-transform";

  return (
    <div className="min-h-screen flex">
      {/* Desktop Sidebar (#0B3D2E) */}
      <aside
        className={`hidden md:flex bg-[#0B3D2E] text-white md:w-64 shrink-0 min-h-screen sticky top-0 h-screen flex-col justify-between z-30 select-none ${
          animateShell ? "sm-sidebar-in" : ""
        }`}
      >
        <div>
          <Link to="/" className="px-5 py-5 flex items-center gap-3 border-b border-white/10">
            <BrandLogo size={42} className="shrink-0 shadow-md" />
            <div>
              <h1 className="text-lg font-bold tracking-tight leading-tight text-white">SheetMind-AI</h1>
              <p className="text-[11px] text-emerald-200/80">{t("brand_subtitle")}</p>
            </div>
          </Link>

          <nav className="px-3 py-4 space-y-1.5">
            <Link
              to="/"
              className={`${navCls("/")} ${animateShell ? "sm-nav-in" : ""}`}
              style={animateShell ? { animationDelay: "60ms" } : undefined}
            >
              <span className="flex items-center gap-3">
                <House size={22} />
                <span>{t("nav_home")}</span>
              </span>
            </Link>

            <Link
              to="/insights"
              className={`${navCls("/insights")} ${animateShell ? "sm-nav-in" : ""}`}
              style={animateShell ? { animationDelay: "100ms" } : undefined}
            >
              <span className="flex items-center gap-3">
                <FileText size={22} />
                <span>{t("nav_reports")}</span>
              </span>
              <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 text-[11px] font-semibold rounded-full bg-emerald-500/25 text-emerald-200">
                {chats.length}
              </span>
            </Link>

            <Link
              to="/files"
              className={`${navCls("/files")} ${animateShell ? "sm-nav-in" : ""}`}
              style={animateShell ? { animationDelay: "140ms" } : undefined}
            >
              <span className="flex items-center gap-3">
                <Folder size={22} />
                <span>{t("nav_files")}</span>
              </span>
              <span className="inline-flex items-center justify-center min-w-[22px] h-5 px-1.5 text-[11px] font-semibold rounded-full bg-emerald-500/25 text-emerald-200">
                {files.length}
              </span>
            </Link>

            <Link
              to="/snap"
              className={`${navCls("/snap")} ${animateShell ? "sm-nav-in" : ""}`}
              style={animateShell ? { animationDelay: "180ms" } : undefined}
            >
              <span className="flex items-center gap-3">
                <Camera size={22} />
                <span>{t("nav_snap")}</span>
              </span>
            </Link>

            <Link
              to="/profile"
              className={`${navCls("/profile")} ${animateShell ? "sm-nav-in" : ""}`}
              style={animateShell ? { animationDelay: "220ms" } : undefined}
            >
              <span className="flex items-center gap-3">
                <Settings size={22} />
                <span>{t("nav_settings")}</span>
              </span>
            </Link>

            <Link
              to="/help"
              className={`${navCls("/help")} ${animateShell ? "sm-nav-in" : ""}`}
              style={animateShell ? { animationDelay: "260ms" } : undefined}
            >
              <span className="flex items-center gap-3">
                <HelpCircle size={22} />
                <span>{t("nav_help")}</span>
              </span>
            </Link>
          </nav>
        </div>

        <div
          className={`px-3 pb-4 space-y-3 ${animateShell ? "sm-fade-up" : ""}`}
          style={animateShell ? { animationDelay: "300ms" } : undefined}
        >
          <div className="rounded-2xl bg-[#0E5A3E]/90 border border-emerald-400/20 p-3.5 text-center space-y-2">
            <p className="text-xs font-bold text-white leading-snug">{t("karnataka_title")}</p>
            <p className="text-[11px] text-emerald-100/85">{t("karnataka_sub")}</p>
            <div className="pt-1">
              <span
                className={`inline-block text-[10px] font-semibold px-2.5 py-1 rounded-full ${
                  dbConnected ? "bg-amber-400 text-[#0B3D2E]" : "bg-rose-400 text-white"
                }`}
              >
                {dbConnected ? "Cloud Active" : "Offline"}
              </span>
            </div>
          </div>

          <Link to="/profile" className="flex items-center gap-2.5 px-2 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition">
            <img src="/assets/shopkeeper.png" alt={ownerName} className="w-9 h-9 rounded-full object-cover object-top border border-amber-300 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">{ownerName}</p>
              <p className="text-[11px] text-emerald-200/75 truncate">{shopSub}</p>
            </div>
          </Link>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sm-header-down relative z-30 px-3 sm:px-7 pt-4 pb-2 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-amber-100 border border-amber-200 flex items-center justify-center text-[#0B3D2E] shadow-sm shrink-0">
              <Store size={20} />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm sm:text-xl font-bold text-[#152920] leading-tight truncate">{headerTitle}</h2>
              <p className="text-[11px] sm:text-sm text-slate-600 truncate">{headerSub}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 relative shrink-0">
            <LanguageToggle />
            <button
              type="button"
              onClick={() => {
                setNotifOpen((o) => !o);
                setNotifRead(true);
              }}
              title="Notifications"
              className="relative w-9 h-9 rounded-full bg-white border border-amber-200/80 shadow-sm flex items-center justify-center text-slate-700 hover:bg-amber-50 transition"
            >
              <Bell size={20} />
              {!notifRead && notifications.length > 0 ? (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                  {notifications.length}
                </span>
              ) : null}
            </button>
            {notifOpen ? (
              <div className="absolute right-0 top-11 w-72 sm:w-80 bg-white border border-amber-200 rounded-2xl shadow-xl p-3 z-50 space-y-2">
                <div className="flex items-center justify-between border-b border-amber-100 pb-1.5">
                  <span className="text-xs font-bold text-[#0B3D2E]">
                    {lang === "kn" ? "ಸೂಚನೆಗಳು" : "Notifications"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-[11px] font-semibold text-slate-400 hover:text-[#0B3D2E]"
                  >
                    {lang === "kn" ? "ಮುಚ್ಚಿ" : "Close"}
                  </button>
                </div>
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {notifications.map((n) => (
                    <div key={n.id} className="rounded-xl bg-[#FFFDF7] border border-amber-100 p-2.5">
                      <p className="text-xs font-bold text-[#0B3D2E] truncate">{n.title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{n.sub}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
            <button
              type="button"
              onClick={toggleTheme}
              title="Theme"
              className="w-9 h-9 rounded-full bg-white border border-amber-200/80 shadow-sm flex items-center justify-center text-slate-700 hover:bg-amber-50 transition"
            >
              <Sun size={20} />
            </button>
          </div>
        </header>

        <main className="flex-1 px-3 sm:px-7 py-3 space-y-5 max-w-[1320px] w-full mx-auto pb-[100px] md:pb-6">
          {children}
          <footer className="relative z-10 pt-2 pb-1 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
            SheetMind-AI • Built by Anil Kumar Desai
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 h-[76px] z-40 select-none" aria-label="Mobile navigation">
        <div className="relative w-full h-full">
          <svg viewBox="0 0 390 76" preserveAspectRatio="none" className="w-full h-full drop-shadow-[0_-6px_18px_rgba(11,61,46,0.12)]">
            <path d="M0,24 Q0,0 24,0 L144,0 C156,0 162,28 195,28 C228,28 234,0 246,0 L366,0 Q390,0 390,24 L390,76 L0,76 Z" fill="#FFF8E7" stroke="#F3E5C3" strokeWidth="1" />
          </svg>
          <div className="absolute inset-0 grid grid-cols-5 items-center h-full px-1">
            <Link to="/" className={mobCls("/")}>
              <House size={24} />
              <span className="text-[11px] leading-none">{t("mob_home")}</span>
            </Link>
            <Link to="/files" className={mobCls("/files")}>
              <Folder size={24} />
              <span className="text-[11px] leading-none">{t("mob_files")}</span>
            </Link>
            <div className="relative flex flex-col items-center justify-center h-full">
              <Link to="/snap" className="absolute -top-7 flex flex-col items-center active:scale-90 transition-transform" aria-label="Snap Bill">
                <span className="w-16 h-16 rounded-full bg-[#0E5A3E] text-white flex items-center justify-center shadow-[0_8px_20px_rgba(14,90,62,0.4)] border-4 border-[#FFF8E7]">
                  <Camera size={28} />
                </span>
                <span className="-mt-2 bg-white text-[#0B3D2E] text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm border border-amber-200/80 whitespace-nowrap">
                  {t("mob_snap")}
                </span>
              </Link>
            </div>
            <Link to="/insights" className={mobCls("/insights")}>
              <BarChart2 size={24} />
              <span className="text-[11px] leading-none">{t("mob_insights")}</span>
            </Link>
            <Link to="/profile" className={mobCls("/profile")}>
              <img
                src="/assets/shopkeeper.png"
                alt={ownerName}
                className={`w-6 h-6 rounded-full object-cover object-top border ${
                  isActive("/profile") ? "border-[#0E5A3E] ring-2 ring-[#0E5A3E]/30" : "border-amber-300"
                }`}
              />
              <span className="text-[11px] leading-none">{t("mob_profile")}</span>
            </Link>
          </div>
        </div>
      </nav>

      {/* Floating AI Chat Popup */}
      <FloatingAI />

      {/* Post-login AI Assistant Welcome Popup */}
      <WelcomeAssistantModal />

      {/* Toast Container */}
      <div className="fixed bottom-28 md:bottom-6 right-5 z-[1050] space-y-2 pointer-events-none">
        {toasts.map((item) => (
          <div
            key={item.id}
            className={`pointer-events-auto px-4 py-2.5 rounded-xl shadow-lg text-xs sm:text-sm font-medium text-white ${
              item.isError ? "bg-rose-600" : "bg-[#0B3D2E] border border-emerald-400/30"
            }`}
          >
            {item.message}
          </div>
        ))}
      </div>
    </div>
  );
}

