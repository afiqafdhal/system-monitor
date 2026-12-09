import {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";

import {
  ClipboardList,
  Monitor,
  Network,
  Clock,
  CircleHelp,
  Activity,
  Search,
  RefreshCw,
  ChevronDown,
  ChevronRight
} from "lucide-react";

import { monitoringApi } from "../services/api";
import { mergeInventory } from "../services/inventoryMerge";

import "../styles/signature-infrastructure.css";
import "../styles/signature-consolidated-inventory.css";

function formatTime(value) {
  if (!value) return "Unavailable";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "Unavailable"
    : date.toLocaleString("en-MY", {
        timeZone: "Asia/Kuala_Lumpur"
      });
}

function sourceLabel(value) {
  const key = String(value || "")
    .toLowerCase()
    .replaceAll("-", "_");

  const labels = {
    pi_connect: "Pi Connect",
    piconnect: "Pi Connect",
    "pi connect": "Pi Connect",
    tailscale: "Tailscale",
    both: "Both",
    lan: "LAN"
  };

  return labels[key] || value || "—";
}

function registrationLabel(device) {
  if (device.registration === "verify_identity") {
    return "Verify identity";
  }

  if (device.monitoring_registered) {
    return "Registered";
  }

  return "Pending";
}

function methodLabel(device) {
  if (!device.monitoring_registered) return "—";

  if (device.connection_type === "lan") {
    return "LAN SSH";
  }

  if (device.connection_type === "tailscale") {
    return "Tailscale SSH";
  }

  return device.monitoring_method || "—";
}

function Status({ value }) {
  const states = {
    online: ["Online", "green"],
    unreachable: ["Unreachable", "red"],
    unstable: ["Unstable", "yellow"],
    disabled: ["Disabled", "neutral"],
    pending: ["Pending", "neutral"],
    awaiting_collection: ["Awaiting collection", "neutral"],
    offline: ["Offline", "red"]
  };

  const [label, tone] =
    states[value] || ["Unknown", "neutral"];

  return (
    <span className={`inventory-status infra-${tone}`}>
      <i />
      {label}
    </span>
  );
}

function NetworkDetails({ device, available }) {
  const peer = available ? device.network : null;

  return (
    <div className="inventory-expanded-details">

      <div>
        <small>Hostname</small>
        <strong>{peer?.hostname || "Unavailable"}</strong>
      </div>

      <div>
        <small>Tailscale IP</small>
        <strong>{device.tailscale_ip || "—"}</strong>
      </div>

      <div>
        <small>LAN IP</small>
        <strong>{device.lan_ip || "—"}</strong>
      </div>

      <div>
        <small>Tailscale network</small>

        {peer ? (
          <Status
            value={peer.online ? "online" : "offline"}
          />
        ) : (
          <strong className="muted">Unavailable</strong>
        )}
      </div>

      <div>
        <small>Network last seen</small>
        <strong>
          {peer?.online
            ? "Online at last discovery"
            : formatTime(peer?.last_seen)}
        </strong>
      </div>

      <div>
        <small>Last successful SSH collection</small>
        <strong>
          {formatTime(device.last_successful_at)}
        </strong>
      </div>

    </div>
  );
}

export default function UnifiedInventory() {
  const [data, setData] = useState(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [error, setError] = useState("");
  const [networkError, setNetworkError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [showUnmatched, setShowUnmatched] = useState(false);

  const running = useRef(false);

  const refresh = useCallback(async () => {
    if (running.current) return;

    running.current = true;
    setRefreshing(true);

    try {
      const [inventory, discovery] =
        await Promise.allSettled([
          monitoringApi.getInventory({
            signal: AbortSignal.timeout(20000)
          }),

          monitoringApi.getDiscovery()
        ]);

      if (inventory.status !== "fulfilled") {
        throw new Error("Inventory data unavailable");
      }

      if (!Array.isArray(inventory.value?.devices)) {
        throw new Error("Invalid inventory response");
      }

      const discoveryAvailable =
        discovery.status === "fulfilled" &&
        Array.isArray(discovery.value?.devices);

      setData(
        mergeInventory(
          inventory.value,
          discoveryAvailable ? discovery.value : null
        )
      );

      setNetworkError(!discoveryAvailable);
      setError("");

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
      running.current = false;
    }
  }, []);

  useEffect(() => {
    const initial = setTimeout(refresh, 0);
    const timer = setInterval(refresh, 15000);

    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [refresh]);

  const devices = data?.devices || [];
  const summary = data?.summary || {};

  const counts = {
    all: devices.length,

    registered: devices.filter(
      d => d.monitoring_registered
    ).length,

    pending: devices.filter(
      d => d.registration === "pending"
    ).length,

    verify: devices.filter(
      d => d.registration === "verify_identity"
    ).length,

    unreachable: devices.filter(
      d => d.monitoring_status === "unreachable"
    ).length
  };

  const keyword = search.trim().toLowerCase();

  const filtered = devices.filter(device => {
    const matchesSearch = [
      device.name,
      device.monitoring_host,
      device.tailscale_ip,
      device.lan_ip,
      device.network?.hostname,
      sourceLabel(device.source)
    ].some(value =>
      String(value || "")
        .toLowerCase()
        .includes(keyword)
    );

    const matchesFilter =
      filter === "all" ||
      (filter === "registered" &&
        device.monitoring_registered) ||
      (filter === "pending" &&
        device.registration === "pending") ||
      (filter === "verify" &&
        device.registration === "verify_identity") ||
      (filter === "unreachable" &&
        device.monitoring_status === "unreachable");

    return matchesSearch && matchesFilter;

  }).sort((a, b) => {
    const rank = d =>
      d.registration === "verify_identity" ? 0 :
      d.registration === "pending" ? 1 :
      d.monitoring_status === "unreachable" ? 2 : 3;

    return rank(a) - rank(b) ||
      String(a.name).localeCompare(String(b.name));
  });

  const cards = [
    [
      "Total inventory", summary.total,
      ClipboardList, "neutral",
      "Known infrastructure", "all"
    ],
    [
      "Registered", summary.registered,
      Monitor, "green",
      "Monitoring registration", "registered"
    ],
    [
      "Pending", summary.pending,
      Clock, "yellow",
      "Awaiting registration", "pending"
    ],
    [
      "Discovered", summary.discovered,
      Network, "neutral",
      "Tailscale network", null
    ],
    [
      "Unmatched", summary.unmatched,
      CircleHelp, "yellow",
      "Network identity review", "unmatched"
    ],
    [
      "Coverage",
      summary.coverage == null
        ? null : `${summary.coverage.toFixed(1)}%`,
      Activity, "neutral",
      "Inventory registration", null
    ]
  ];

  return (
    <div className="signature-infrastructure consolidated-inventory">

      {error && (
        <div className="error-banner" role="status">
          {error}. Displayed records may be outdated.
        </div>
      )}

      {networkError && (
        <div className="error-banner" role="status">
          Detailed network discovery unavailable.
          SSH monitoring information remains separate.
        </div>
      )}

      <div className="device-kpi-grid">
        {cards.map(([label, value, Icon, tone, description, key]) => {
          const Tag = key ? "button" : "div";

          return (
            <Tag
              key={label}
              className={`device-kpi ${
                filter === key ||
                (key === "unmatched" && showUnmatched)
                  ? "selected" : ""
              }`}
              {...(key ? {
                type: "button",
                "aria-pressed": key === "unmatched"
                  ? showUnmatched : filter === key,
                onClick: () => {
                  if (key === "unmatched") {
                    setShowUnmatched(v => !v);
                  } else {
                    setFilter(key);
                  }
                }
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
            <h2>Infrastructure inventory</h2>
            <p>
              Device registration and network visibility
            </p>
          </div>

          <button
            type="button"
            className="secondary-button"
            disabled={refreshing}
            onClick={refresh}
          >
            <RefreshCw size={15} />
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        <div className="table-toolbar">
          <div className="search-box">
            <Search size={17} />

            <input
              type="search"
              aria-label="Search inventory"
              placeholder="Search name, hostname or IP..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="device-filter-list">
          {[
            ["All", "all"],
            ["Registered", "registered"],
            ["Pending", "pending"],
            ["Unreachable", "unreachable"],
            ...(counts.verify
              ? [["Verify identity", "verify"]]
              : [])
          ].map(([label, key]) => (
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
              <span>{error ? "—" : counts[key]}</span>
            </button>
          ))}
        </div>

        <div className="infra-table-scroll">
          <table className="infra-table consolidated-table">
            <thead>
              <tr>
                <th>Device</th>
                <th>Source</th>
                <th>Monitoring method</th>
                <th>Registration</th>
                <th>SSH connection</th>
              </tr>
            </thead>

            {filtered.map(device => {
              const open = expandedId === device.id;

              const registration =
                registrationLabel(device);

              const rowClass =
                registration !== "Registered"
                  ? "infra-row-warning"
                  : device.monitoring_status === "unreachable"
                    ? "infra-row-offline" : "";

              return (
                <tbody key={device.id}>
                  <tr className={rowClass}>
                    <td>
                      <button
                        type="button"
                        className="inventory-device-button"
                        aria-expanded={open}
                        onClick={() => setExpandedId(
                          open ? null : device.id
                        )}
                      >
                        <div className="device-icon">
                          <Monitor size={18} />
                        </div>

                        <div className="inventory-device-identity">
                          <strong>{device.name}</strong>

                          <small>
                            {device.monitoring_host ||
                              device.tailscale_ip ||
                              device.lan_ip || "—"}
                          </small>
                        </div>

                        {open
                          ? <ChevronDown size={14} />
                          : <ChevronRight size={14} />}
                      </button>
                    </td>

                    <td>{sourceLabel(device.source)}</td>

                    <td>{methodLabel(device)}</td>

                    <td>
                      <span className={`inventory-registration ${
                        registration === "Registered"
                          ? "registered" : "pending"
                      }`}>
                        {registration}
                      </span>
                    </td>

                    <td>
                      <Status
                        value={device.monitoring_status}
                      />
                    </td>
                  </tr>

                  {open && (
                    <tr className="inventory-detail-row">
                      <td colSpan={5}>
                        <NetworkDetails
                          device={device}
                          available={!error && !networkError}
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              );
            })}

            {!filtered.length && (
              <tbody>
                <tr>
                  <td colSpan={5} className="empty-state">
                    {loading
                      ? "Loading inventory..."
                      : error && !data
                        ? "Inventory unavailable"
                        : "No matching devices"}
                  </td>
                </tr>
              </tbody>
            )}
          </table>
        </div>

        <div className="table-footer">
          Showing {filtered.length} of {devices.length} devices
        </div>
      </section>

      <section className="dashboard-panel inventory-unmatched">
        <button
          type="button"
          className="inventory-unmatched-toggle"
          aria-expanded={showUnmatched}
          onClick={() => setShowUnmatched(v => !v)}
        >
          <Network size={20} />

          <div>
            <strong>Unmatched network devices</strong>
            <small>
              {error || !data
                ? "Status unavailable"
                : `${data.unmatched.length} devices awaiting review`}
            </small>
          </div>

          {showUnmatched
            ? <ChevronDown size={18} />
            : <ChevronRight size={18} />}
        </button>

        {showUnmatched && (
          <div className="inventory-unmatched-content">
            {(data?.unmatched || []).map(peer => (
              <div
                className="inventory-unmatched-row"
                key={peer.id}
              >
                <div>
                  <strong>{peer.name}</strong>
                  <small>
                    {peer.host || "No IP"} · {peer.hostname}
                  </small>
                  <small>
                    Last seen: {formatTime(peer.last_seen)}
                  </small>
                </div>

                <Status value={peer.online
                  ? "online" : "offline"}
                />
              </div>
            ))}

            {!data?.unmatched?.length && (
              <p className="muted">
                {data && !error
                  ? "No unmatched devices reported."
                  : "Unmatched device information unavailable."}
              </p>
            )}

            <p className="inventory-review-note">
              Verify device identity before registration.
            </p>
          </div>
        )}
      </section>

      <p className="collection-footer">
        Inventory updated: {formatTime(data?.updatedAt)}
        {" · "}
        Automatic refresh every 15 seconds
      </p>

    </div>
  );
}
