import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Camera, LogOut, Pencil, Save, X } from "lucide-react";
import Layout from "../components/Layout";
import { useApp } from "../context/AppContext";
import { useAuth } from "../context/AuthContext";

export default function Profile() {
  const navigate = useNavigate();
  const { lang, setLang, theme, toggleTheme, setShopName, dbConnected, showToast, t } = useApp();
  const { user, signOut, updateProfileMetadata } = useAuth();

  const meta = user?.user_metadata || {};
  const email = user?.email || "";
  const address = meta.address || "";

  const [editing, setEditing] = useState(false);
  const [shopInput, setShopInput] = useState(meta.shop_name || "");
  const [ownerInput, setOwnerInput] = useState(meta.owner_name || "");
  const [phoneInput, setPhoneInput] = useState(meta.phone || "");
  const [addressInput, setAddressInput] = useState(meta.address || "");
  const [saving, setSaving] = useState(false);
  const [notifOn, setNotifOn] = useState(true);
  const [avatarPopup, setAvatarPopup] = useState(false);

  useEffect(() => {
    setShopInput(meta.shop_name || "");
    setOwnerInput(meta.owner_name || "");
    setPhoneInput(meta.phone || "");
    setAddressInput(meta.address || "");
  }, [meta.shop_name, meta.owner_name, meta.phone, meta.address]);

  const emptyAddressText =
    lang === "kn"
      ? "ಯಾವುದೇ ವಿಳಾಸ ಸೇರಿಸಲಾಗಿಲ್ಲ - ಸೇರಿಸಲು Edit ಕ್ಲಿಕ್ ಮಾಡಿ"
      : "No address added - Click Edit to add";

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const cleanPhone = phoneInput.replace(/\D/g, "");
    if (cleanPhone && !/^\d{10}$/.test(cleanPhone)) {
      showToast("Phone number must be 10 digits", true);
      return;
    }
    setSaving(true);
    try {
      await updateProfileMetadata({
        shop_name: shopInput,
        owner_name: ownerInput,
        phone: cleanPhone,
        address: addressInput,
      });
      if (shopInput.trim()) setShopName(shopInput.trim());
      setEditing(false);
      showToast("Profile updated!");
    } catch (err) {
      showToast(err.message || "Update failed", true);
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await signOut();
    showToast("Logged out");
    navigate("/login", { replace: true });
  };

  return (
    <Layout titleKey="profile_title" subText={address || emptyAddressText}>
      <section className="bg-white card-20 border border-amber-200/80 shadow-sm p-5 flex flex-col sm:flex-row items-center justify-between gap-4 max-w-[900px]">
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="relative shrink-0">
            <img
              src="/assets/shopkeeper.png"
              alt={meta.owner_name || "Shopkeeper"}
              className="w-20 h-20 rounded-full object-cover object-top border-2 border-[#0E5A3E] bg-[#FFF8E7]"
            />
            <button
              type="button"
              onClick={() => setAvatarPopup(true)}
              title={lang === "kn" ? "ಪ್ರೊಫೈಲ್ ಫೋಟೋ ಅಪ್‌ಲೋಡ್" : "Upload profile photo"}
              className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white border-2 border-white flex items-center justify-center shadow transition"
            >
              <Camera size={13} />
            </button>
          </div>
          <div className="text-center sm:text-left">
            <h3 className="text-lg font-bold text-[#0B3D2E]">
              {meta.owner_name || "Shopkeeper"} — <span>{meta.shop_name || t("user_role")}</span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">{email}</p>
            {meta.phone ? <p className="text-xs text-slate-500 mt-0.5">Phone: {meta.phone}</p> : null}
            <p className="text-xs text-slate-700 font-medium mt-1 whitespace-pre-line">
              📍 {address || emptyAddressText}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#FFF8E7] hover:bg-amber-100 text-[#0B3D2E] border border-amber-200 transition"
          >
            {editing ? <X size={15} /> : <Pencil size={15} />}
            <span>{editing ? "Cancel" : "Edit"}</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition"
          >
            <LogOut size={15} />
            <span>Logout</span>
          </button>
        </div>
      </section>

      {editing ? (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white card-20 border border-amber-200/80 shadow-sm p-5 max-w-[900px] grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === "kn" ? "ಅಂಗಡಿ ಹೆಸರು" : "Shop Name"}
            </label>
            <input
              type="text"
              required
              value={shopInput}
              onChange={(e) => setShopInput(e.target.value)}
              className="w-full rounded-xl border border-amber-200 bg-[#FFFDF7] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === "kn" ? "ಮಾಲೀಕರ ಹೆಸರು" : "Owner Name"}
            </label>
            <input
              type="text"
              required
              value={ownerInput}
              onChange={(e) => setOwnerInput(e.target.value)}
              className="w-full rounded-xl border border-amber-200 bg-[#FFFDF7] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === "kn" ? "ಫೋನ್ (10 ಅಂಕಿ)" : "Phone (10-digit)"}
            </label>
            <input
              type="tel"
              maxLength={10}
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value.replace(/\D/g, "").slice(0, 10))}
              className="w-full rounded-xl border border-amber-200 bg-[#FFFDF7] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === "kn" ? "ಇಮೇಲ್" : "Email"}
            </label>
            <input
              type="email"
              disabled
              value={email}
              className="w-full rounded-xl border border-amber-200 bg-slate-100 text-slate-500 px-3 py-2 text-sm cursor-not-allowed"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === "kn"
                ? "ವಿಳಾಸ (ಅಂಗಡಿ ವಿಳಾಸ, ಗ್ರಾಮ / ಪಟ್ಟಣ, ತಾಲೂಕು, ಜಿಲ್ಲೆ, ಪಿನ್‌ಕೋಡ್)"
                : "Address (Shop Address, Village / Town, Taluk, District, Pincode)"}
            </label>
            <textarea
              rows={3}
              value={addressInput}
              onChange={(e) => setAddressInput(e.target.value)}
              placeholder="Shop Address, Village / Town, Taluk, District, Pincode"
              className="w-full rounded-xl border border-amber-200 bg-[#FFFDF7] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0E5A3E]"
            />
          </div>

          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 bg-[#0E5A3E] hover:bg-[#0B3D2E] disabled:opacity-60 text-white text-xs font-semibold px-5 py-2.5 rounded-xl transition"
            >
              <Save size={15} />
              <span>{saving ? (lang === "kn" ? "ಉಳಿಸಲಾಗುತ್ತಿದೆ..." : "Saving...") : t("save_btn")}</span>
            </button>
          </div>
        </form>
      ) : null}

      <section className="bg-white card-20 border border-amber-200/80 shadow-sm divide-y divide-amber-100 max-w-[900px]">
        <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs sm:text-sm">
          <div>
            <span className="text-slate-500 block text-xs">{lang === "kn" ? "ಅಂಗಡಿ ಹೆಸರು" : "Shop Name"}</span>
            <strong className="text-[#0B3D2E]">{meta.shop_name || "-"}</strong>
          </div>
          <div>
            <span className="text-slate-500 block text-xs">{lang === "kn" ? "ಮಾಲೀಕರ ಹೆಸರು" : "Owner Name"}</span>
            <strong className="text-[#0B3D2E]">{meta.owner_name || "-"}</strong>
          </div>
          <div>
            <span className="text-slate-500 block text-xs">{lang === "kn" ? "ಫೋನ್" : "Phone"}</span>
            <strong className="text-[#0B3D2E]">{meta.phone || "-"}</strong>
          </div>
          <div>
            <span className="text-slate-500 block text-xs">{lang === "kn" ? "ಇಮೇಲ್" : "Email"}</span>
            <strong className="text-[#0B3D2E]">{email || "-"}</strong>
          </div>
          <div className="sm:col-span-2">
            <span className="text-slate-500 block text-xs">{lang === "kn" ? "ವಿಳಾಸ" : "Address"}</span>
            <strong className="text-[#0B3D2E] whitespace-pre-line font-medium">
              {address || emptyAddressText}
            </strong>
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
            <p className="text-sm font-bold text-[#0B3D2E]">{t("database_label")}</p>
            <p className="text-xs text-slate-500">
              {lang === "kn"
                ? "ನಿಮ್ಮ ಅಂಗಡಿ ಫೈಲ್‌ಗಳು ಮತ್ತು ವರದಿಗಳ ಸ್ವಯಂಚಾಲಿತ ಬ್ಯಾಕಪ್"
                : "Automatic cloud backup for your shop files & reports"}
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold border ${
              dbConnected
                ? "bg-[#E9F4EA] text-[#0E5A3E] border-emerald-200"
                : "bg-rose-50 text-rose-700 border-rose-200"
            }`}
          >
            {dbConnected ? (lang === "kn" ? "ಸಕ್ರಿಯ" : "Active") : (lang === "kn" ? "ಆಫ್‌ಲೈನ್" : "Offline")}
          </span>
        </div>

        <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold text-[#0B3D2E]">{t("help_label")}</p>
            <p className="text-xs text-slate-500">{t("help_sub")}</p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/help")}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white transition"
          >
            {lang === "kn" ? "ಮಾರ್ಗದರ್ಶಿ ತೆರೆಯಿರಿ" : "Open Guide"}
          </button>
        </div>
      </section>

      {avatarPopup ? (
        <div className="fixed inset-0 bg-slate-900/50 z-[1050] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-amber-200 max-w-sm w-full p-5 shadow-2xl space-y-3 text-center">
            <div className="w-11 h-11 rounded-full bg-amber-100 text-[#0B3D2E] flex items-center justify-center mx-auto">
              <Camera size={20} />
            </div>
            <h4 className="text-base font-bold text-[#0B3D2E]">
              {lang === "kn" ? "ಅಭಿವೃದ್ಧಿ ಹಂತದಲ್ಲಿದೆ" : "Under Development"}
            </h4>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {lang === "kn"
                ? "ಸರ್ವರ್‌ನಲ್ಲಿ ಸಂಗ್ರಹಣೆ (Storage) ಕಡಿಮೆ ಇರುವುದರಿಂದ ಪ್ರೊಫೈಲ್ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಸೌಲಭ್ಯವು ಸದ್ಯಕ್ಕೆ ಅಭಿವೃದ್ಧಿ ಹಂತದಲ್ಲಿದೆ."
                : "Profile icon upload is currently under development due to low storage capacity on the server side. Thank you for your patience!"}
            </p>
            <button
              type="button"
              onClick={() => setAvatarPopup(false)}
              className="w-full py-2.5 rounded-xl text-xs font-bold bg-[#0E5A3E] hover:bg-[#0B3D2E] text-white transition"
            >
              {lang === "kn" ? "ಸರಿ" : "OK, Got it"}
            </button>
          </div>
        </div>
      ) : null}
    </Layout>
  );
}
