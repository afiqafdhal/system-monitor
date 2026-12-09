
import { useState, useEffect, useCallback, useRef } from "react";

import {
  Network,
  Monitor,
  RefreshCw,
  Search,
  Wifi,
  WifiOff,
  ShieldCheck,
  CirclePlus,
  Activity
} from "lucide-react";

import { monitoringApi } from "../services/api";
import "../styles/signature-infrastructure.css";

const deviceNames = {
  abb2: "ABB2",
  abb3: "ABB3",
  abb7: "ABB7",
  pe2: "PE2",
  "dtu-control": "DTU Control",
  rollmakingdisplay: "Roll Making Display",
  pkattendance: "PK Attendance",
  sdyattendance: "SDY Attendance",
  sdyline1: "SDY Line 1",
  sdyline2: "SDY Line 2",
  "rfid-station2": "RFID Station 2",
  wblsugihara: "WBLSUGIHARA"
};

function displayName(device) {
  return deviceNames[device.name.toLowerCase()]
    || device.name;
}

export default function Discovery() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const running = useRef(false);

  const refresh = useCallback(async () => {
    if (running.current) return;

    running.current = true;

    try {
      const result =
        await monitoringApi.getDiscovery();

      setData(result);
      setError("");

    } catch (err) {
      setError(err.message);

    } finally {
      setLoading(false);
      running.current = false;
    }
  }, []);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      void refresh();
    }, 0);

    const timer = setInterval(() => {
      void refresh();
    }, 15000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(timer);
    };
  }, [refresh]);

  const devices = data?.devices || [];

  const filtered = devices.filter(device => {
    const keyword = search.toLowerCase();

    const matchesSearch = [
      displayName(device),
      device.hostname,
      device.host
    ].some(value =>
      String(value || "")
        .toLowerCase()
        .includes(keyword)
    );

    const matchesFilter =
      filter === "all" ||
      (filter === "online" && device.online) ||
      (filter === "offline" && !device.online) ||
      (filter === "registered" && device.registered) ||
      (filter === "unregistered" && !device.registered);

    return matchesSearch && matchesFilter;
  }).sort((a, b) => {
    const rank = d =>
      !d.registered ? 0 :
      !d.online ? 1 : 2;

    return rank(a) - rank(b) ||
      displayName(a).localeCompare(displayName(b));
  });

  const coverage = data?.total > 0
    ? `${(data.registered / data.total * 100).toFixed(1)}%`
    : "—";

  const cards = [
    ["Discovered devices", data?.total,
      Network, "neutral", "all", "Linux network devices"],

    ["Online", data?.online,
      Wifi, "green", "online", "Tailscale connected"],

    ["Offline", data?.offline,
      WifiOff, "red", "offline", "Network unavailable"],

    ["Registered", data?.registered,
      ShieldCheck, "green", "registered", "Known monitoring devices"],

    ["Unregistered", data?.unregistered,
      CirclePlus, "yellow", "unregistered", "Requires review"],

    ["Coverage", coverage,
      Activity, "neutral", null, "Registration coverage"]
  ];

  return (
    <div className="signature-infrastructure">
      {error && (
        <div className="error-banner">
          Discovery failed: {error}.
          Displayed information may be outdated.
        </div>
      )}

      <div className="device-kpi-grid">
        {cards.map(([label, value, Icon, tone, key, description]) => {
          const Tag = key ? "button" : "div";

          return (
            <Tag
              key={label}
              className={`device-kpi ${
                key && filter === key ? "selected" : ""
              }`}
              {...(key ? {
                type: "button",
                onClick: () => setFilter(key),
                "aria-pressed": filter === key
              } : {})}
            >
              <div className="device-kpi-top">
                <span>{label}</span>
                <Icon size={18} />
              </div>

              <strong className={`device-kpi-value infra-${tone}`}>
                {error ? "—" : value ?? "—"}
              </strong>

              <small className="device-kpi-description">
                {description}
              </small>
            </Tag>
          );
        })}
      </div>

      <section className="dashboard-panel infra-panel">
        <div className="panel-header">
          <div>
            <h2>Discovered network devices</h2>
            <p>
              Network discovery and monitoring
              registration status
            </p>
          </div>

          <button
            className="secondary-button"
            onClick={refresh}
          >
            <RefreshCw size={17} />
            Refresh Discovery
          </button>
        </div>

        <div className="table-toolbar">
          <div className="search-box">
            <Search size={18} />

            <input
              aria-label="Search discovered devices"
              placeholder="Search name, hostname or IP..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>


        </div>

        <div className="device-filter-list">
          {cards.filter(card => card[4]).map(
            ([label, value, , , key]) => (
              <button
                type="button"
                key={key}
                className={`device-filter ${
                  filter === key ? "active" : ""
                }`}
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
              >
                {key === "all" ? "All" : label}
                <span>{error ? "—" : value ?? "—"}</span>
              </button>
            )
          )}
        </div>

        <div className="table-container infra-table-scroll">
          <table className="device-table infra-table">
            <thead>
              <tr>
                <th>Device Name</th>
                <th>Tailscale IP</th>
                <th>Hostname</th>
                <th>Network Status</th>
                <th>Registration</th>
                <th>Monitoring</th>
                <th>Last Seen</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map(device => (
                <tr
                  key={device.id}
                  className={
                    !device.registered ? "infra-row-warning" :
                    !device.online ? "infra-row-offline" : ""
                  }
                >
                  <td>
                    <div className="device-name-cell">
                      <div className="device-icon">
                        <Monitor size={19} />
                      </div>

                      <div>
                        <strong>
                          {displayName(device)}
                        </strong>
                        <small>{device.os}</small>
                      </div>
                    </div>
                  </td>

                  <td>{device.host || "—"}</td>

                  <td>{device.hostname}</td>

                  <td>
                    <span
                      className={`connection-label ${
                        device.online ? "green" : "red"
                      }`}
                    >
                      <span className="status-dot" />

                      {device.online
                        ? "Online"
                        : "Offline"}
                    </span>
                  </td>

                  <td>
                    <span
                      className={`service-status ${
                        device.registered
                          ? "green"
                          : "neutral"
                      }`}
                    >
                      {device.registered
                        ? "Registered"
                        : "Unregistered"}
                    </span>
                  </td>

                  <td>
                    {device.monitoring_enabled ? (
                      <span className="green-text">
                        Enabled
                      </span>
                    ) : (
                      <span className="muted">
                        Not configured
                      </span>
                    )}
                  </td>

                  <td>
                    {device.online
                      ? "Online now"
                      : device.last_seen
                        ? new Date(
                            device.last_seen
                          ).toLocaleString("en-MY", {
                            timeZone: "Asia/Kuala_Lumpur"
                          })
                        : "Unknown"}
                  </td>
                </tr>
              ))}

              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="empty-state">
                    {loading
                      ? "Discovering devices..."
                      : error && !data
                        ? "Discovery unavailable"
                        : "No matching devices"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="table-footer">
          Showing {filtered.length} of {devices.length} devices
        </div>
      </section>

      <div className="collection-footer">
        <Activity size={16} />

        <span>
          Last discovery:{" "}
          {data?.discovered_at
            ? new Date(
                data.discovered_at
              ).toLocaleString("en-MY", {
                timeZone: "Asia/Kuala_Lumpur"
              })
            : "Waiting for data"}
        </span>

        <span>· Auto refresh every 15 seconds</span>
      </div>
    </div>
  );
}
