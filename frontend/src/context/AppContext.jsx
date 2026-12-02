import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { translate } from "../i18n";
import { useAuth } from "./AuthContext";
import { setTtsConfig } from "../utils/formatters";

export const API_URL = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const { accessToken, user } = useAuth();
  const [lang, setLangState] = useState(() => localStorage.getItem("lang") || "en");
  const [theme, setThemeState] = useState(() => localStorage.getItem("theme") || "light");
  const [shopName, setShopNameState] = useState(() => localStorage.getItem("shopName") || "My Shop");
  const [activeFileId, setActiveFileIdState] = useState(() => localStorage.getItem("activeFileId") || "");
  const [activeSheetName, setActiveSheetName] = useState("");
  const [files, setFiles] = useState([]);
  const [chats, setChats] = useState([]);
  const [dbConnected, setDbConnected] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiPrefill, setAiPrefill] = useState("");

  const showToast = useCallback((message, isError = false) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, isError }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, isError ? 6000 : 3500);
  }, []);

  const setLang = useCallback((next) => {
    const val = next === "kn" ? "kn" : "en";
    setLangState(val);
    localStorage.setItem("lang", val);
    localStorage.setItem("language", val);
  }, []);

  const setTheme = useCallback((next) => {
    const val = next === "dark" ? "dark" : "light";
    setThemeState(val);
    localStorage.setItem("theme", val);
    document.documentElement.classList.toggle("dark", val === "dark");
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const toggleTheme = useCallback(() => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    showToast(next === "dark" ? "Dark theme enabled" : "Light cream theme enabled");
  }, [theme, setTheme, showToast]);

  const setShopName = useCallback((name) => {
    const clean = name?.trim() || "Anil Kumar Kirana";
    setShopNameState(clean);
    localStorage.setItem("shopName", clean);
  }, []);

  const setActiveFileId = useCallback((id) => {
    setActiveFileIdState(id || "");
    if (id) localStorage.setItem("activeFileId", id);
    else localStorage.removeItem("activeFileId");
  }, []);

  useEffect(() => {
    if (user?.user_metadata?.shop_name) {
      setShopNameState(user.user_metadata.shop_name);
    }
  }, [user]);

  const authHeaders = useCallback(
    (extra = {}) => (accessToken ? { ...extra, Authorization: `Bearer ${accessToken}` } : extra),
    [accessToken]
  );

  const refreshFiles = useCallback(async () => {
    if (!accessToken) {
      setFiles([]);
      setChats([]);
      setDbConnected(false);
      return [];
    }
    setLoadingFiles(true);
    const attemptFetch = async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25000);
      try {
        const res = await fetch(`${API_URL}/history?limit=50`, {
          headers: authHeaders(),
          signal: controller.signal,
        });
        if (!res.ok) throw new Error(`History fetch failed (${res.status})`);
        return await res.json();
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      let data;
      try {
        data = await attemptFetch();
      } catch {
        // Retry once after 2s in case Render free-tier backend is waking up
        await new Promise((r) => setTimeout(r, 2000));
        data = await attemptFetch();
      }
      const uploads = Array.isArray(data.uploads) ? data.uploads : [];
      setFiles(uploads);
      setChats(Array.isArray(data.chats) ? data.chats : []);
      setDbConnected(Boolean(data.connected));
      return uploads;
    } catch {
      setDbConnected(false);
      return [];
    } finally {
      setLoadingFiles(false);
    }
  }, [accessToken, authHeaders]);

  useEffect(() => {
    setTtsConfig(API_URL, accessToken);
  }, [accessToken]);

  useEffect(() => {
    refreshFiles();
  }, [refreshFiles]);

  const uploadFile = useCallback(
    async (file) => {
      if (!accessToken) {
        throw new Error("Please login to upload files.");
      }
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`${API_URL}/upload`, {
        method: "POST",
        headers: authHeaders(),
        body: fd,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.supabase_saved === false) {
        throw new Error(data.detail || `Server returned ${res.status}`);
      }
      const fid = String(data.file_id || data.filename);
      setActiveFileId(fid);
      await refreshFiles();
      return data;
    },
    [accessToken, authHeaders, setActiveFileId, refreshFiles]
  );

  const deleteFile = useCallback(
    async (fileId) => {
      const res = await fetch(`${API_URL}/files/${encodeURIComponent(fileId)}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Delete failed");
      if (activeFileId === fileId) setActiveFileId("");
      await refreshFiles();
      return data;
    },
    [authHeaders, activeFileId, setActiveFileId, refreshFiles]
  );

  const askAI = useCallback(
    async (question, filename, sheetName = "", overrideLang = "") => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      const targetLang = overrideLang || lang;
      try {
        const res = await fetch(`${API_URL}/ask`, {
          method: "POST",
          headers: authHeaders({ "Content-Type": "application/json" }),
          signal: controller.signal,
          body: JSON.stringify({
            question: question.trim(),
            filename,
            language: targetLang,
            ...(sheetName ? { sheet_name: sheetName } : {}),
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Failed to analyze question");
        await refreshFiles();
        return data;
      } finally {
        clearTimeout(timer);
      }
    },
    [authHeaders, lang, refreshFiles]
  );

  const openAiChat = useCallback((prefill = "") => {
    setAiPrefill(prefill || "");
    setAiOpen(true);
  }, []);

  const loadSampleSheet = useCallback(async () => {
    if (!accessToken) {
      throw new Error("Please login to load sample sheet.");
    }
    const res = await fetch(`${API_URL}/sample-sheet`, {
      method: "POST",
      headers: authHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || "Failed to load sample sheet");
    const fid = String(data.file_id || data.filename);
    setActiveFileId(fid);
    await refreshFiles();
    return data;
  }, [accessToken, authHeaders, setActiveFileId, refreshFiles]);

  const t = useCallback((key) => translate(lang, key), [lang]);

  const activeFile = files.find((f) => String(f.file_id || f.id) === activeFileId) || files[0] || null;

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        theme,
        toggleTheme,
        shopName,
        setShopName,
        activeFileId,
        setActiveFileId,
        activeSheetName,
        setActiveSheetName,
        activeFile,
        files,
        chats,
        dbConnected,
        loadingFiles,
        refreshFiles,
        uploadFile,
        deleteFile,
        loadSampleSheet,
        askAI,
        toasts,
        showToast,
        aiOpen,
        setAiOpen,
        aiPrefill,
        setAiPrefill,
        openAiChat,
        t,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}

