import { useState, useEffect, useCallback } from "react";

const STORAGE_KEY = "sgisb-dashboard-theme";

function getInitialTheme() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    return saved === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

export default function useDashboardTheme() {
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;

    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Browser storage unavailable.
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme(current =>
      current === "dark" ? "light" : "dark"
    );
  }, []);

  return {
    theme,
    setTheme,
    toggleTheme
  };
}
