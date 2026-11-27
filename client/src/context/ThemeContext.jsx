import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

/**
 * StreamX theme engine.
 *
 * mode      — the user's stored preference: "day" | "night" | "system"
 * resolved  — what is actually applied:   "day" | "night"
 *
 * The first visit defaults to Night; System only applies when the user
 * explicitly picks it. The preference lives in localStorage and is read
 * again by the inline bootstrap script in index.html before first paint,
 * so there is never a flash of the wrong theme.
 */

const STORAGE_KEY = "streamx.theme";
const MODES = ["day", "night", "system"];
const DARK_QUERY = "(prefers-color-scheme: dark)";

const ThemeContext = createContext(null);

function readStoredMode() {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return MODES.includes(value) ? value : "night";
  } catch {
    return "night";
  }
}

function systemPrefersDark() {
  try {
    return window.matchMedia(DARK_QUERY).matches;
  } catch {
    return true;
  }
}

export function ThemeProvider({ children }) {
  const [mode, setModeState] = useState(readStoredMode);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);

  const resolved = mode === "system" ? (systemDark ? "night" : "day") : mode;

  // Follow the OS while "system" is selected.
  useEffect(() => {
    if (mode !== "system" || !window.matchMedia) return undefined;
    const query = window.matchMedia(DARK_QUERY);
    const onChange = (event) => setSystemDark(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, [mode]);

  // Apply the resolved theme to <html> so the token layers switch instantly.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.style.colorScheme = resolved;

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", resolved === "day" ? "#f4f6fc" : "#070b18");
  }, [resolved]);

  const setMode = useCallback((next) => {
    if (!MODES.includes(next)) return;
    setModeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage unavailable (private mode) — the session still works.
    }
  }, []);

  // Quick nav toggle: flips between the two full themes and records an
  // explicit preference (leaving "system" behind, which is what a manual
  // click means).
  const toggle = useCallback(() => {
    setMode(resolved === "night" ? "day" : "night");
  }, [resolved, setMode]);

  const value = useMemo(
    () => ({ mode, resolved, setMode, toggle }),
    [mode, resolved, setMode, toggle]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) throw new Error("useTheme must be used inside ThemeProvider");
  return context;
}

export default ThemeContext;
