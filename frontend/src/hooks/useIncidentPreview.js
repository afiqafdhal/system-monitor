import { useEffect, useState } from "react";

export default function useIncidentPreview() {

  const [data, setData] = useState(null);

  useEffect(() => {

    // Production build continues using
    // the original monitoring API.

    if (!import.meta.env.DEV) return;

    let active = true;
    let running = false;
    let controller;

    async function refresh() {

      if (running) return;

      running = true;

      controller = new AbortController();

      const timeout = setTimeout(
        () => controller.abort(),
        10000
      );

      try {

        const response = await fetch(
          "/api/incident-preview",
          {
            cache: "no-store",
            signal: controller.signal
          }
        );

        if (!response.ok) {
          throw new Error("Preview unavailable");
        }

        const result = await response.json();

        if (
          result.mode !== "isolated-preview" ||
          !Array.isArray(result.incidents) ||
          !Number.isFinite(Date.parse(result.timestamp)) ||
          Date.now() - Date.parse(result.timestamp) > 45000
        ) {
          throw new Error("Invalid preview");
        }

        if (active) setData(result);

      } catch {

        if (active) setData(null);

      } finally {

        running = false;
        clearTimeout(timeout);
      }
    }

    void refresh();

    const timer = setInterval(
      () => void refresh(),
      5000
    );

    return () => {

      active = false;
      clearInterval(timer);
      controller?.abort();
    };

  }, []);

  return data;
}
