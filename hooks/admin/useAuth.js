"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { authClient } from "@/lib/auth/client";

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [currentAdmin, setCurrentAdmin] = useState(null);
  const [loading, setLoading] = useState(true);
  const { data: session, isPending: sessionLoading } = authClient.useSession();

  const loadAdminData = useCallback(async () => {
    const response = await fetch("/api/admin-session");
    const data = await response.json();
    if (!response.ok) {
      setCurrentAdmin(null);
      throw new Error(data.error || "Admin access required");
    }
    setCurrentAdmin(data.admin);
    return data.admin;
  }, []);

  useEffect(() => {
    if (sessionLoading) return;
    if (!session?.user) {
      setCurrentAdmin(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    loadAdminData()
      .catch((error) => console.error("Unable to load admin session:", error))
      .finally(() => setLoading(false));
  }, [loadAdminData, session?.user?.id, sessionLoading, session]);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const { error } = await authClient.signIn.email({ email, password });
      if (error) throw new Error(error.message || "Sign in failed");
      try {
        await loadAdminData();
      } catch (error) {
        await authClient.signOut();
        throw new Error("Access denied. Admin privileges required.");
      }
      return { success: true };
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      const { error } = await authClient.signOut();
      if (error) throw new Error(error.message || "Sign out failed");
      setCurrentAdmin(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentAdmin,
        loading,
        login,
        logout,
        isAuthenticated: !!currentAdmin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
