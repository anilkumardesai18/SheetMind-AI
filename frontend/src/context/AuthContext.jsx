import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { isSupabaseConfigured, supabase } from "../lib/supabase";

const AuthContext = createContext(null);
const SESSION_STORAGE_KEY = "sheetmind_session";

function persistSession(nextSession) {
  if (typeof window === "undefined") return;
  if (nextSession) {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));
  } else {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return undefined;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const current = data?.session || null;
      setSession(current);
      persistSession(current);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession || null);
      persistSession(nextSession || null);
      setLoading(false);
    });

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email, password) => {
    if (!supabase) throw new Error("Supabase Auth is not configured (missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).");
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
    setSession(data.session || null);
    persistSession(data.session || null);
    return data;
  }, []);

  const signUp = useCallback(async ({ email, password, shop_name, owner_name, phone }) => {
    if (!supabase) throw new Error("Supabase Auth is not configured (missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).");
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          shop_name: shop_name.trim(),
          owner_name: owner_name.trim(),
          phone: phone.trim(),
        },
      },
    });
    if (error) throw error;
    if (data?.session) {
      setSession(data.session);
      persistSession(data.session);
    }
    return data;
  }, []);

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    persistSession(null);
  }, []);

  const resetPassword = useCallback(async (email) => {
    if (!supabase) throw new Error("Supabase Auth is not configured.");
    const redirectTo = typeof window !== "undefined" ? `${window.location.origin}/login` : undefined;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
    if (error) throw error;
  }, []);

  const updateProfileMetadata = useCallback(async ({ shop_name, owner_name, phone, address }) => {
    if (!supabase) throw new Error("Supabase Auth is not configured.");
    const { data, error } = await supabase.auth.updateUser({
      data: {
        shop_name: (shop_name || "").trim(),
        owner_name: (owner_name || "").trim(),
        phone: (phone || "").trim(),
        address: (address || "").trim(),
      },
    });
    if (error) throw error;
    const { data: refreshed } = await supabase.auth.getSession();
    const nextSession = refreshed?.session || null;
    if (nextSession) {
      setSession(nextSession);
      persistSession(nextSession);
    }
    return data.user;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user || null,
        accessToken: session?.access_token || "",
        loading,
        isConfigured: isSupabaseConfigured,
        signIn,
        signUp,
        signOut,
        resetPassword,
        updateProfileMetadata,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

