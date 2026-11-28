import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { translate } from "../i18n";
import { DEMO_DATASET } from "../data/demo";

export const API_URL = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem("lang") || "en");
  const [theme, setThemeState] = useState(() => localStorage.getItem("theme") || "light");
  const [shopName, setShopNameState] = useState(() => localStorage.getItem("shopName") || "Anil Kumar Kirana");
  const [activeFileId, setActiveFileIdState] = useState(() => localStorage.getItem("activeFileId") || "");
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
    }, 3500);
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

  const refreshFiles = useCallback(async () => {
    setLoadingFiles(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${API_URL}/history?limit=50`, { signal: controller.signal });
      if (!res.ok) throw new Error("History fetch failed");
      const data = await res.json();
      const uploads = Array.isArray(data.uploads) ? data.uploads : [];
      setFiles(uploads);
      setChats(Array.isArray(data.chats) ? data.chats : []);
      setDbConnected(Boolean(data.connected));
      return uploads;
    } catch {
      setDbConnected(false);
      setFiles((prev) => {
        if (prev.length > 0 && !prev.every((f) => f.isDemo)) {
          return prev;
        }
        return [DEMO_DATASET];
      });
      return [];
    } finally {
      clearTimeout(timer);
      setLoadingFiles(false);
    }
  }, []);

  useEffect(() => {
    refreshFiles();
  }, [refreshFiles]);

  const uploadFile = useCallback(
    async (file) => {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch(`${API_URL}/upload`, { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Upload failed");
      const fid = String(data.file_id || data.filename);
      setActiveFileId(fid);
      await refreshFiles();
      return data;
    },
    [setActiveFileId, refreshFiles]
  );

  const deleteFile = useCallback(
    async (fileId) => {
      const res = await fetch(`${API_URL}/files/${encodeURIComponent(fileId)}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Delete failed");
      if (activeFileId === fileId) setActiveFileId("");
      await refreshFiles();
      return data;
    },
    [activeFileId, setActiveFileId, refreshFiles]
  );

  const askAI = useCallback(
    async (question, filename) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 30000);
      try {
        const res = await fetch(`${API_URL}/ask`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({ question: question.trim(), filename, language: lang }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Failed to analyze question");
        await refreshFiles();
        return data;
      } finally {
        clearTimeout(timer);
      }
    },
    [lang, refreshFiles]
  );

  const openAiChat = useCallback((prefill = "") => {
    setAiPrefill(prefill || "");
    setAiOpen(true);
  }, []);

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
        activeFile,
        files,
        chats,
        dbConnected,
        loadingFiles,
        refreshFiles,
        uploadFile,
        deleteFile,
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

