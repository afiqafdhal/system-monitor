
import { useState } from "react";

import {
  Activity,
} from "lucide-react";

import Sidebar from "./components/Sidebar";
import Header from "./components/Header";
import ExecutiveOverview from "./pages/ExecutiveOverview";
import TVMonitoring from "./pages/TVMonitoring";
import DeviceTable from "./components/DeviceTable";
import DeviceDetails from "./components/DeviceDetails";
import NotificationPanel from "./components/NotificationPanel";

import UnifiedInventory from "./pages/UnifiedInventory";
import History from "./pages/History";
import Applications from "./pages/Applications";
import ServicesView from "./pages/Services";

import useMonitoring from "./hooks/useMonitoring";
import useNotificationSound from "./hooks/useNotificationSound";
import useDashboardTheme from "./hooks/useDashboardTheme";

import "./styles/dashboard.css";
import "./styles/signature-theme.css";
import "./styles/signature-layout.css";

// ========================================
// SERVICE MONITORING PAGE
// ========================================


// ========================================
// MAIN APPLICATION
// ========================================

export default function App() {
  const [page, setPage] = useState("overview");

  const [tvMode, setTVMode] = useState(
    () => new URLSearchParams(
      window.location.search
    ).get("mode") === "tv"
  );

  function enterTVMode() {

    const url = new URL(window.location.href);

    url.searchParams.set("mode", "tv");

    window.history.replaceState(
      null, "", url
    );

    setSelectedId(null);
    setTVMode(true);
  }

  function exitTVMode() {

    const url = new URL(window.location.href);

    url.searchParams.delete("mode");

    window.history.replaceState(
      null, "", url
    );

    setPage("overview");
    setTVMode(false);

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  }

  const {
    theme,
    toggleTheme
  } = useDashboardTheme();


  const [selectedId, setSelectedId] = useState(null);

  const [historyDeviceId, setHistoryDeviceId] =
    useState("");

  const {
    summary,
    devices,
    notifications,
    loading,
    error,
    lastUpdated,
    refresh,
    markAllRead
  } = useMonitoring();

  const notificationSound = useNotificationSound(
    notifications,
    Boolean(lastUpdated) && !loading && !error
  );


  const selectedDevice = devices.find(
    device => device.id === selectedId
  );

  if (tvMode) {

    return (
      <TVMonitoring
        summary={summary}
        devices={devices}
        notifications={notifications}
        lastUpdated={lastUpdated}
        error={error}
        theme={theme}
        onToggleTheme={toggleTheme}
        notificationSound={notificationSound}
        onExit={exitTVMode}
      />
    );
  }

  return (
    <div className="dashboard-layout">

      {/* SIDEBAR */}

      <Sidebar
        page={page}
        setPage={setPage}
        unreadCount={summary?.unread_notifications || 0}
      />

      {/* MAIN CONTENT */}

      <main className="main-content">

        <Header
          page={page}
          setPage={setPage}
          summary={summary}
          lastUpdated={lastUpdated}
          refresh={refresh}
          error={error}
          notificationSound={notificationSound}
          theme={theme}
          onToggleTheme={toggleTheme}
          onTVMode={enterTVMode}
        />

        {/* API ERROR */}

        {error && (
          <div className="error-banner">
            Backend connection failed.
            Displayed data may be outdated.
            {" "}{error}
          </div>
        )}

        {/* UNIFIED DEVICE INVENTORY */}

        {page === "discovery" || page === "inventory" ? (
          <UnifiedInventory
            key={page}
            initialTab={page}
          />
        ) : loading ? (

          <div className="loading-screen">
            <Activity size={35} />

            <h3>
              Connecting to monitoring server...
            </h3>
          </div>

        ) : (
          <>

            {/* OVERVIEW PAGE */}

            {page === "overview" && (
              <ExecutiveOverview
                summary={summary}
                devices={devices}
                notifications={notifications}
                onNavigate={setPage}
                onSelectDevice={setSelectedId}
                monitoringError={error}
              />
            )}

            {/* ALL DEVICES PAGE */}

            {page === "devices" && (
              <DeviceTable
                devices={devices}
                onSelect={setSelectedId}
              />
            )}

            {/* HISTORICAL MONITORING PAGE */}

            {page === "history" && (
              <History
                devices={devices}
                initialDeviceId={historyDeviceId}
              />
            )}

            {/* APPLICATION MONITORING */}

            {page === "applications" && (
              <Applications />
            )}

            {/* SERVICES PAGE */}

            {page === "services" && (
              <ServicesView
                devices={devices}
              />
            )}

            {/* NOTIFICATIONS PAGE */}

            {page === "notifications" && (
              <NotificationPanel
                notifications={notifications}
                devices={devices}
                summary={summary}
                monitoringError={error}
                lastUpdated={lastUpdated}
                onMarkAllRead={markAllRead}
              />
            )}

          </>
        )}

        {/* FOOTER */}

        <footer className="dashboard-footer">
          SUGIHARA System Monitor · Digital Transformation Unit
        </footer>

      </main>

      {/* DEVICE DETAILS POPUP */}

      {selectedDevice && (
        <DeviceDetails
          device={selectedDevice}
          onClose={() => setSelectedId(null)}
          onViewHistory={(id) => {
            setHistoryDeviceId(id);
            setSelectedId(null);
            setPage("history");
          }}
        />
      )}

    </div>
  );
}
