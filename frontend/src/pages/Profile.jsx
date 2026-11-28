import React, { useState } from "react";
import Layout from "../components/Layout";
import { useApp } from "../context/AppContext";

export default function Profile() {
  const { lang, setLang, theme, toggleTheme, shopName, setShopName, dbConnected, setActiveFileId, showToast, t } = useApp();
  const [nameInput, setNameInput] = useState(shopName);
  const [notifOn, setNotifOn] = useState(true);

  const handleClear = () => {
    localStorage.clear();
    setLang("en");
    setActiveFileId("");
    setNameInput("Anil Kumar Kirana");
    setShopName("Anil Kumar Kirana");
    showToast("Local data cleared!");
  };

  return (
    <Layout titleKey="profile_title" subKey="profile_loc">
      <section className="bg-white card-20 border border-amber-200/80 shadow-sm p-5 flex flex-col sm:flex-row items-center gap-4 max-w-[900px]">
        <img src="/assets/shopkeeper.png" alt="Anil Kumar" className="w-20 h-20 rounded-full object-cover object-top border-2 border-[#0E5A3E] bg-[#FFF8E7]" />
        <div className="text-center sm:text-left flex-1">
          <h3 className="text-lg font-bold text-[#0B3D2E]">
            Anil Kumar — <span>{t("user_role")}</span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-600">{t("profile_loc")}</p>
        </div>
      </section>

      <section className="bg-white card-20 border border-amber-200/80 shadow-sm divide-y divide-amber-100 max-w-[900px]">
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#0B3D2E]">{t("shop_name_label")}</p>
            <p className="text-xs text-slate-500">Shown on your reports and exports</p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              className="rounded-xl border border-amber-200 bg-[#FFFDF7] px-3 py-2 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
            />
            <button
              type="button"
              onClick={() => {
                setShopName(nameInput);
                showToast(`Shop name saved: ${nameInput}`);
              }}
              className="bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white text-xs font-semibold px-4 py-2 rounded-xl transition"
            >
              {t("save_btn")}
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#0B3D2E]">{t("language_label")}</p>
            <p className="text-xs text-slate-500">Translates full UI, Ask placeholder &amp; voice language</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setLang("en");
                showToast("Language set to English");
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                lang === "en" ? "bg-[#0E5A3E] text-white" : "bg-slate-100 text-slate-700"
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => {
                setLang("kn");
                showToast("ಭಾಷೆ ಕನ್ನಡಕ್ಕೆ ಬದಲಾಗಿದೆ");
              }}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition ${
                lang === "kn" ? "bg-[#0E5A3E] text-white" : "bg-slate-100 text-slate-700"
              }`}
            >
              ಕನ್ನಡ
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#0B3D2E]">{t("settings_label")}</p>
            <p className="text-xs text-slate-500">Daily sales alerts &amp; Cream Light / Dark theme</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const next = !notifOn;
                setNotifOn(next);
                showToast(next ? "Notifications enabled" : "Notifications muted");
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#E9F4EA] text-[#0E5A3E] border border-emerald-200"
            >
              Notifications: {notifOn ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#FFF8E7] text-[#0B3D2E] border border-amber-200"
            >
              Theme: {theme === "dark" ? "Dark" : "Light"}
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#0B3D2E]">{t("help_label")}</p>
            <p className="text-xs text-slate-500">Quick guides &amp; WhatsApp daily report support</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => showToast("FAQ: Coming in Phase 3")} className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700">
              FAQ
            </button>
            <button type="button" onClick={() => showToast("WhatsApp Daily Report: Coming in Phase 3")} className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#0E5A3E] text-white">
              WhatsApp
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#0B3D2E]">{t("database_label")}</p>
            <p className="text-xs text-slate-500">Supabase PostgreSQL &amp; Storage (sheetmind-files)</p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold border ${
              dbConnected
                ? "bg-[#E9F4EA] text-[#0E5A3E] border-emerald-200"
                : "bg-rose-50 text-rose-700 border-rose-200"
            }`}
          >
            {dbConnected ? "DB Connected" : "DB Offline"}
          </span>
        </div>

        <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-rose-700">{t("clear_session")}</p>
            <p className="text-xs text-slate-500">Clears active file, shop name, and language from browser storage</p>
          </div>
          <button
            type="button"
            onClick={handleClear}
            className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold px-4 py-2 rounded-xl transition"
          >
            {t("logout_clear")}
          </button>
        </div>
      </section>
    </Layout>
  );
}

