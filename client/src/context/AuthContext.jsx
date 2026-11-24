import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import api, { getErrorMessage, refreshSession, setAccessToken, setAuthLostHandler } from "../lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);

  const applySession = useCallback((session) => {
    if (session?.accessToken) setAccessToken(session.accessToken);
    if (session?.user) setUser(session.user);
  }, []);

  const clear = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  // Restore the session from the httpOnly refresh cookie on first load.
  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const session = await refreshSession();
        if (active) applySession(session);
      } catch {
        if (active) clear();
      } finally {
        if (active) setBooting(false);
      }
    })();

    setAuthLostHandler(() => {
      setUser(null);
    });

    return () => {
      active = false;
    };
  }, [applySession, clear]);

  const login = useCallback(
    async (email, password) => {
      const { data } = await api.post("/auth/login", { email, password });
      applySession(data.data);
      return data.data;
    },
    [applySession]
  );

  const register = useCallback(async ({ name, email, password }) => {
    const { data } = await api.post("/auth/register", { name, email, password });
    return data;
  }, []);

  const verifyOtp = useCallback(
    async ({ email, otp, purpose = "verify_email" }) => {
      const { data } = await api.post("/auth/verify-otp", { email, otp, purpose });
      if (purpose === "verify_email") applySession(data.data);
      return data;
    },
    [applySession]
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      clear();
    }
  }, [clear]);

  const refreshProfile = useCallback(async () => {
    const { data } = await api.get("/auth/me");
    const nextUser = { ...data.data.user, watchlist: data.data.watchlist?.map((item) => item._id) || [] };
    setUser(nextUser);
    return data.data;
  }, []);

  const updateProfile = useCallback(async (payload) => {
    const { data } = await api.patch("/auth/me", payload);
    setUser((current) => ({ ...current, ...data.data.user }));
    return data.data.user;
  }, []);

  const toggleWatchlist = useCallback(async (videoId) => {
    const inList = (user?.watchlist || []).includes(videoId);
    try {
      if (inList) {
        await api.delete(`/watchlist/${videoId}`);
      } else {
        await api.post(`/watchlist/${videoId}`);
      }
      setUser((current) => {
        if (!current) return current;
        const list = new Set(current.watchlist || []);
        if (inList) list.delete(videoId);
        else list.add(videoId);
        return { ...current, watchlist: [...list] };
      });
      return { added: !inList };
    } catch (error) {
      throw new Error(getErrorMessage(error, "Could not update My List"));
    }
  }, [user?.watchlist]);

  const value = useMemo(
    () => ({
      user,
      booting,
      isAuthenticated: Boolean(user),
      isAdmin: user?.role === "admin",
      login,
      register,
      verifyOtp,
      logout,
      refreshProfile,
      updateProfile,
      toggleWatchlist,
    }),
    [user, booting, login, register, verifyOtp, logout, refreshProfile, updateProfile, toggleWatchlist]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

export default AuthContext;
