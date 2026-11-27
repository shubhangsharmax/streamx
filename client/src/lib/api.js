import axios from "axios";

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "") || "/api";

let accessToken = null;
let onAuthLost = () => {};
let activeProfileId = "";

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

/**
 * The active viewer profile. The API uses it to apply parental controls, so it
 * travels with every request as `x-streamx-profile`.
 */
export function setActiveProfileId(profileId) {
  activeProfileId = profileId || "";
}

export function getActiveProfileId() {
  return activeProfileId;
}

export function setAuthLostHandler(handler) {
  onAuthLost = typeof handler === "function" ? handler : () => {};
}

export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  timeout: 30000,
  headers: { "Content-Type": "application/json" },
});

// Bare client for refresh calls so the interceptor cannot recurse.
const bare = axios.create({ baseURL: API_BASE, withCredentials: true, timeout: 30000 });

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  if (activeProfileId) {
    config.headers["x-streamx-profile"] = activeProfileId;
  }
  return config;
});

let refreshPromise = null;

export async function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = bare
      .post("/auth/refresh")
      .then((response) => {
        const payload = response.data?.data || {};
        setAccessToken(payload.accessToken);
        return payload;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const url = String(original?.url || "");

    const isAuthRoute =
      url.includes("/auth/login") ||
      url.includes("/auth/register") ||
      url.includes("/auth/refresh") ||
      url.includes("/auth/verify-otp") ||
      url.includes("/auth/logout");

    if (status === 401 && original && !original._retried && !isAuthRoute) {
      original._retried = true;
      try {
        const session = await refreshSession();
        original.headers = original.headers || {};
        original.headers.Authorization = `Bearer ${session.accessToken}`;
        return api(original);
      } catch {
        setAccessToken(null);
        onAuthLost();
      }
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  if (!error) return fallback;
  if (error.code === "ECONNABORTED") return "The request took too long. Check your connection and try again.";
  return (
    error.response?.data?.message ||
    error.response?.data?.errors?.[0]?.message ||
    error.message ||
    fallback
  );
}

export function fieldErrors(error) {
  const errors = error?.response?.data?.errors;
  if (!Array.isArray(errors)) return {};
  return errors.reduce((acc, item) => {
    if (item?.field) acc[item.field] = item.message;
    return acc;
  }, {});
}

export default api;
