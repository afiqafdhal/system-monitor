
import { useState, useEffect, useCallback, useRef } from "react";
import { monitoringApi } from "../services/api";

export default function useMonitoring() {
  const [summary, setSummary] = useState(null);
  const [devices, setDevices] = useState([]);
  const [notifications, setNotifications] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);

  const running = useRef(false);

  const refresh = useCallback(async () => {
    if (running.current) return;

    running.current = true;

    try {
      const [summaryData, deviceData, notificationData] =
        await Promise.all([
          monitoringApi.getSummary(),
          monitoringApi.getDevices(),
          monitoringApi.getNotifications()
        ]);

      setSummary(summaryData);
      setDevices(deviceData);
      setNotifications(notificationData);

      setLastUpdated(new Date());
      setError(null);

    } catch (err) {
      setError(err.message);

    } finally {
      running.current = false;
      setLoading(false);
    }
  }, []);

  const markAllRead = async () => {
    await monitoringApi.markAllRead();
    await refresh();
  };

  // Automatic dashboard refresh
  useEffect(() => {
    const initialTimer = setTimeout(() => {
      void refresh();
    }, 0);

    const timer = setInterval(() => {
      void refresh();
    }, 5000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(timer);
    };
  }, [refresh]);

  return {
    summary,
    devices,
    notifications,
    loading,
    error,
    lastUpdated,
    refresh,
    markAllRead
  };
}
