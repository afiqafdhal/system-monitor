import NotificationSoundControls from "./NotificationSoundControls";
import AppearanceControls from "./AppearanceControls";

import { Bell, RefreshCw, Activity, Tv } from "lucide-react";

const pageTitles = {
  overview: "Operations Overview",
  devices: "All Devices",
  discovery: "Device Inventory",
  inventory: "Device Inventory",
  history: "Historical Monitoring",
  services: "Service Monitoring",
  applications: "Application Monitoring",
  notifications: "Notification Centre"
};

export default function Header({
  page,
  setPage,
  summary,
  lastUpdated,
  refresh,
  error,
  notificationSound,
  theme,
  onToggleTheme,
  onTVMode
}) {
  const unread = summary?.unread_notifications || 0;

  return (
    <header className="dashboard-header">
      <div className="header-title">
        <h1>{pageTitles[page] || "System Monitor"}</h1>
        <p>Digital Transformation Unit</p>
      </div>

      <div className="header-actions">
        <div
          className={`connection-status ${
            error ? "danger" : "success"
          }`}
        >
          <Activity size={15} />

          <span>
            {error
              ? "API Disconnected"
              : lastUpdated
                ? "API Connected"
                : "Connecting"}
          </span>
        </div>

        <div className="last-updated">
          <small>Dashboard refreshed</small>

          <strong>
            {lastUpdated
              ? lastUpdated.toLocaleTimeString("en-MY", {
                  timeZone: "Asia/Kuala_Lumpur"
                })
              : "Waiting..."}
          </strong>
        </div>

        <button
          className="icon-button"
          onClick={refresh}
          title="Refresh dashboard"
          aria-label="Refresh dashboard"
        >
          <RefreshCw size={19} />
        </button>

        <AppearanceControls
          theme={theme}
          onToggleTheme={onToggleTheme}
        />

        <button
          type="button"
          className="icon-button"
          onClick={onTVMode}
          title="TV Monitoring Mode"
          aria-label="Enter TV Monitoring Mode"
        >
          <Tv size={21} />
        </button>

        <NotificationSoundControls
          sound={notificationSound}
        />

        <button
          className="icon-button notification-button"
          onClick={() => setPage("notifications")}
          title="Notifications"
          aria-label="Open notifications"
        >
          <Bell size={21} />

          {unread > 0 && (
            <span className="bell-count">
              {unread}
            </span>
          )}
        </button>
      </div>
    </header>
  );
}
