import { useEffect, useState } from "react";

import {
  Sun,
  Moon,
  Maximize,
  Minimize
} from "lucide-react";

export default function AppearanceControls({
  theme,
  onToggleTheme
}) {
  const [fullscreen, setFullscreen] =
    useState(Boolean(document.fullscreenElement));

  const [error, setError] = useState("");

  useEffect(() => {
    function syncFullscreen() {
      setFullscreen(
        Boolean(document.fullscreenElement)
      );
    }

    document.addEventListener(
      "fullscreenchange",
      syncFullscreen
    );

    return () => {
      document.removeEventListener(
        "fullscreenchange",
        syncFullscreen
      );
    };
  }, []);

  async function toggleFullscreen() {
    setError("");

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement
          .requestFullscreen();
      }
    } catch {
      setError("Fullscreen unavailable in this browser.");
    }
  }

  return (
    <div className="appearance-controls">

      <button
        type="button"
        className="icon-button appearance-button"
        title={theme === "dark"
          ? "Switch to Corporate Light"
          : "Switch to Signature Midnight"}
        aria-label={theme === "dark"
          ? "Switch to Corporate Light"
          : "Switch to Signature Midnight"}
        onClick={onToggleTheme}
      >
        {theme === "dark"
          ? <Sun size={19} />
          : <Moon size={19} />}
      </button>

      <button
        type="button"
        className="icon-button appearance-button"
        title={fullscreen
          ? "Exit fullscreen"
          : "Enter fullscreen"}
        aria-label={fullscreen
          ? "Exit fullscreen"
          : "Enter fullscreen"}
        disabled={!document.fullscreenEnabled}
        onClick={toggleFullscreen}
      >
        {fullscreen
          ? <Minimize size={19} />
          : <Maximize size={19} />}
      </button>

      {error && (
        <small
          className="appearance-error"
          role="status"
        >
          {error}
        </small>
      )}

    </div>
  );
}
