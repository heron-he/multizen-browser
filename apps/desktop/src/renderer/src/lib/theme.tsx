import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type JSX,
  type ReactNode,
} from "react";
import { readPersisted, writePersisted } from "./persisted";
import type { ThemeMode } from "../types";

export type ResolvedTheme = "dark" | "light";

interface ThemeContextValue {
  /** User preference: "dark", "light", or "system". */
  mode: ThemeMode;
  /** Effective rendered theme after resolving "system". */
  resolved: ResolvedTheme;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function isThemeMode(value: unknown): value is ThemeMode {
  return value === "dark" || value === "light" || value === "system";
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === "undefined" || !window.matchMedia) return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function resolveTheme(mode: ThemeMode): ResolvedTheme {
  return mode === "system" ? getSystemTheme() : mode;
}

function applyThemeToDom(resolved: ResolvedTheme): void {
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
}

export function ThemeProvider({ children }: { children: ReactNode }): JSX.Element {
  const [mode, setMode] = useState<ThemeMode>(() => {
    const stored = readPersisted<unknown>("theme", "dark");
    return isThemeMode(stored) ? stored : "dark";
  });
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => getSystemTheme());

  const resolved: ResolvedTheme = mode === "system" ? systemTheme : mode;

  // Apply resolved theme immediately whenever it changes.
  useEffect(() => {
    applyThemeToDom(resolved);
  }, [resolved]);

  // Listen to OS color-scheme changes for "system" mode.
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = (e: MediaQueryListEvent): void => {
      setSystemTheme(e.matches ? "light" : "dark");
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Reconcile with main-process settings.json on mount so disk remains source of truth.
  useEffect(() => {
    if (!window.multizen) return;
    let active = true;
    void window.multizen.settings
      .get()
      .then((settings) => {
        if (!active || !isThemeMode(settings.theme)) return;
        writePersisted("theme", settings.theme);
        setMode(settings.theme);
        applyThemeToDom(resolveTheme(settings.theme));
      })
      .catch(() => {
        /* keep localStorage value */
      });
    return () => {
      active = false;
    };
  }, []);

  const setTheme = useCallback((next: ThemeMode) => {
    setMode(next);
    writePersisted("theme", next);
    applyThemeToDom(resolveTheme(next));
    void window.multizen?.settings.update({ theme: next }).catch(() => {
      /* localStorage still preserves choice for this session */
    });
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = resolveTheme(mode) === "dark" ? "light" : "dark";
    setTheme(next);
  }, [mode, setTheme]);

  const value = useMemo<ThemeContextValue>(
    () => ({ mode, resolved, setTheme, toggleTheme }),
    [mode, resolved, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used inside <ThemeProvider>");
  }
  return ctx;
}
