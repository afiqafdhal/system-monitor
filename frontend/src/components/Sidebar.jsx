import { useState, useEffect } from "react";

import {
  LayoutDashboard,
  Monitor,
  Server,
  Bell,
  ClipboardList,
  ChartNoAxesCombined,
  Globe,
  PanelLeftClose,
  PanelLeftOpen
} from "lucide-react";

const groups = [
  {
    label: "Workspace",
    items: [
      {
        id: "overview",
        label: "Overview",
        icon: LayoutDashboard
      }
    ]
  },
  {
    label: "Infrastructure",
    items: [
      {
        id: "devices",
        label: "All Devices",
        icon: Monitor
      },
      {
        id: "inventory",
        label: "Device Inventory",
        icon: ClipboardList
      },
      {
        id: "services",
        label: "Services",
        icon: Server
      }
    ]
  },
  {
    label: "Observability",
    items: [
      {
        id: "applications",
        label: "Applications",
        icon: Globe
      },
      {
        id: "history",
        label: "Historical Monitoring",
        icon: ChartNoAxesCombined
      },
      {
        id: "notifications",
        label: "Notifications",
        icon: Bell
      }
    ]
  }
];

export default function Sidebar({
  page,
  setPage,
  unreadCount = 0
}) {

  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(
        "sgisb-sidebar-collapsed"
      ) === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(
        "sgisb-sidebar-collapsed",
        String(collapsed)
      );
    } catch {
      // Browser storage unavailable.
    }
  }, [collapsed]);

  return (
    <aside
      className={`sidebar signature-sidebar ${
        collapsed ? "is-collapsed" : ""
      }`}
    >

      <div className="signature-brand">

        <div className="signature-logo">
          <img
            src="/branding/sugihara-logo.png"
            alt="Sugihara"
          />
        </div>

        <div className="signature-brand-text">
          <strong>SUGIHARA</strong>
          <small>System Monitor</small>
        </div>

      </div>

      <nav
        className="signature-navigation"
        aria-label="Main navigation"
      >

        {groups.map(group => (
          <div
            className="signature-nav-group"
            key={group.label}
          >

            <div className="signature-group-label">
              {group.label}
            </div>

            {group.items.map(item => {
              const Icon = item.icon;

              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-item ${
                    (page === item.id || (page === "discovery" && item.id === "inventory")) ? "active" : ""
                  }`}
                  title={item.label}
                  aria-label={item.label}
                  aria-current={
                    (page === item.id || (page === "discovery" && item.id === "inventory"))
                      ? "page"
                      : undefined
                  }
                  onClick={() => setPage(item.id)}
                >

                  <Icon size={18} />

                  <span className="signature-nav-label">
                    {item.label}
                  </span>

                  {item.id === "notifications" &&
                    unreadCount > 0 && (
                      <span className="notification-count">
                        {unreadCount > 99
                          ? "99+"
                          : unreadCount}
                      </span>
                    )}

                </button>
              );
            })}

          </div>
        ))}

      </nav>

      <div className="signature-sidebar-bottom">

        <div className="signature-server-info">
          <Server size={18} />

          <div className="signature-server-label">
            <strong>AI Atom Server</strong>
            <small>Central monitoring</small>
          </div>
        </div>

        <button
          type="button"
          className="signature-collapse"
          onClick={() => setCollapsed(value => !value)}
          aria-label={
            collapsed
              ? "Expand sidebar"
              : "Collapse sidebar"
          }
          title={
            collapsed
              ? "Expand sidebar"
              : "Collapse sidebar"
          }
        >

          {collapsed
            ? <PanelLeftOpen size={18} />
            : <PanelLeftClose size={18} />}

          <span>Collapse sidebar</span>

        </button>

      </div>

    </aside>
  );
}
