
import { useEffect, useState } from "react";

import {
  ClipboardList,
  Network,
  RefreshCw,
  Search,
  CircleCheck,
  CircleHelp,
  Clock,
  Monitor
} from "lucide-react";

import { monitoringApi } from "../services/api";

import "../styles/inventory.css";
import "../styles/signature-infrastructure.css";

function Status({ value }) {
  const labels = {
    registered: "Registered",
    pending: "Pending",
    verify_identity: "Verify identity",
    online: "Online",
    offline: "Offline",
    unstable: "Unstable",
    unreachable: "Unreachable",
    healthy: "Healthy",
    warning: "Warning",
    critical: "Critical",
    awaiting_collection: "Awaiting collection",
    disabled: "Disabled",
    unknown: "Unknown"
  };

  return (
    <span className={`inv-status inv-${value || "unknown"}`}>
      {labels[value] || value || "Unknown"}
    </span>
  );
}

export default function Inventory() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let running = false;

    const controller = new AbortController();

    async function load() {
      if (running || cancelled) return;

      running = true;

      try {
        const result = await monitoringApi.getInventory({
          signal: controller.signal
        });

        if (!cancelled) {
          setData(result);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
        }
      } finally {
        running = false;
      }
    }

    void load();

    const timer = setInterval(() => {
      void load();
    }, 15000);

    return () => {
      cancelled = true;
      clearInterval(timer);
      controller.abort();
    };
  }, [refreshKey]);

  const summary = data?.summary || {};

  const devices = (data?.devices || []).filter(device => {
    const text = [
      device.name,
      device.id,
      device.tailscale_ip,
      device.lan_ip,
      device.connection_type,
      device.candidate_tailscale_ip,
      device.candidate_lan_ip
    ].filter(Boolean).join(" ").toLowerCase();

    const searchMatch = text.includes(search.toLowerCase());

    const filterMatch =
      filter === "all" ||
      device.registration === filter ||
      device.health === filter;

    return searchMatch && filterMatch;
  }).sort((a, b) => {
    const rank = d =>
      d.registration === "verify_identity" ? 0 :
      d.registration === "pending" ? 1 : 2;

    return rank(a) - rank(b) ||
      String(a.name).localeCompare(String(b.name));
  });

  const cards = [
    ["Master inventory", summary.inventory_total,
      ClipboardList, "neutral", "all", "Known infrastructure"],

    ["Tailscale discovered", summary.tailscale_discovered,
      Network, "neutral", null, "Network discovery"],

    ["Registered", summary.registered_total,
      Monitor, "green", "registered", "Monitoring registration"],

    ["Confirmed mappings", summary.confirmed_mappings,
      CircleCheck, "green", null, "Verified device mappings"],

    ["Pending registration", summary.pending,
      Clock, "yellow", "pending", "Requires registration"],

    ["Identity verification", summary.verification_required,
      CircleHelp, "yellow", "verify_identity", "Requires review"]
  ];

  const filters = [
    ["All", "all"],
    ["Registered", "registered"],
    ["Pending", "pending"],
    ["Verify identity", "verify_identity"],
    ["Healthy", "healthy"],
    ["Warning", "warning"],
    ["Critical", "critical"]
  ];

  return (
    <div className="inventory-page signature-infrastructure">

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

        <div className="inv-header">
          <div>
            <h2>Infrastructure inventory</h2>
            <p className="muted">
              Raspberry Pi Connect, Tailscale and LAN inventory
            </p>
          </div>

          <button
            className="inv-refresh"
            onClick={() => setRefreshKey(v => v + 1)}
          >
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        {error && (
          <div className="error-banner">
            Inventory request failed. Data may be outdated.
            {" "}{error}
          </div>
        )}

        <div className="inv-toolbar">

          <div className="inv-search">
            <Search size={18} />

            <input
              type="search"
              aria-label="Search inventory"
               placeholder="Search inventory..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>



        </div>

        <div className="device-filter-list">
          {filters.map(([label, key]) => (
            <button
              type="button"
              key={key}
              className={`device-filter ${
                filter === key ? "active" : ""
              }`}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="inv-table-wrapper infra-table-scroll">

          <table className="inv-table infra-table">
            <thead>
              <tr>
                <th>Device</th>
                <th>Source</th>
                <th>IP Address</th>
                <th>Registration</th>
                <th>Method</th>
                <th>Connection</th>
                <th>Health</th>
              </tr>
            </thead>

            <tbody>
              {devices.map(device => (
                <tr
                  key={device.id}
                  className={
                    ["pending", "verify_identity"].includes(
                      device.registration
                    ) ? "infra-row-warning" :
                    device.monitoring_status === "unreachable"
                      ? "infra-row-offline" : ""
                  }
                >

                  <td>
                    <div className="device-name-cell">
                      <div className="device-icon">
                        <Monitor size={18} />
                      </div>
                      <strong>{device.name}</strong>
                    </div>
                  </td>

                  <td>
                    {device.source === "both"
                      ? "Both"
                      : device.source === "pi_connect"
                        ? "Pi Connect"
                        : "Tailscale"}
                  </td>

                  <td>
                    {device.monitoring_host ||
                      device.lan_ip ||
                      device.tailscale_ip ||
                      device.candidate_tailscale_ip ||
                      device.candidate_lan_ip ||
                      "—"}

                    {!device.identity_verified &&
                      (device.candidate_tailscale_ip ||
                        device.candidate_lan_ip) && (
                        <small className="inv-candidate">
                          Unverified
                        </small>
                      )}
                  </td>

                  <td>
                    <Status value={device.registration} />
                  </td>

                  <td>
                    {device.monitoring_method === "ssh"
                      ? device.connection_type === "lan"
                        ? "LAN SSH"
                        : "Tailscale SSH"
                      : device.monitoring_method || "—"}
                  </td>

                  <td>
                    <Status value={device.monitoring_status} />
                  </td>

                  <td>
                    <Status value={device.health} />
                  </td>

                </tr>
              ))}
            </tbody>
          </table>

          {devices.length === 0 && (
            <div className="empty-state">
              {!data && !error
                ? "Loading inventory..."
                : error && !data
                  ? "Inventory unavailable"
                  : "No matching inventory entries"}
            </div>
          )}

        </div>

        <p className="inv-footer">
          Showing {devices.length} of {summary.inventory_total ?? "—"} entries.
          Pi Connect live status is not integrated.
        </p>

      </section>

      <section className="dashboard-panel infra-panel">

        <div className="inv-header">
          <div>
            <h2>
              Unmatched Tailscale devices
              <span className="infra-heading-count">
                {error
                  ? "—"
                  : data?.unmatched_tailscale?.length ?? "—"}
              </span>
            </h2>
            <p className="muted">
              Identity verification required before registration
            </p>
          </div>
        </div>

        <div className="inv-table-wrapper infra-table-scroll">
          <table className="inv-table infra-table">

            <thead>
              <tr>
                <th>Device</th>
                <th>Hostname</th>
                <th>Tailscale IP</th>
                <th>Tailscale Connection</th>
                <th>Monitoring Registration</th>
              </tr>
            </thead>

            <tbody>
              {(data?.unmatched_tailscale || []).map(device => (
                <tr key={device.id}>
                  <td>{device.name}</td>
                  <td>{device.hostname}</td>
                  <td>{device.host}</td>
                  <td>
                    <Status value={
                      device.online === true
                        ? "online"
                        : device.online === false
                          ? "offline"
                          : "unknown"
                    } />
                  </td>
                  <td>
                    <Status value={
                      device.registered ? "registered" : "pending"
                    } />
                  </td>
                </tr>
              ))}
            </tbody>

          </table>
        </div>

        <p className="inv-footer">
          Unmatched entries are reconciliation candidates,
          not necessarily additional physical devices.
        </p>

      </section>

      <div className="inv-footer">
        Last inventory refresh:{" "}
        {data?.updated_at
          ? new Date(data.updated_at).toLocaleString("en-MY", {
              timeZone: "Asia/Kuala_Lumpur"
            })
          : "Waiting for data"}

        {" · Auto refresh every 15 seconds"}
      </div>

    </div>
  );
}
