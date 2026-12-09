import { useMemo, useState } from "react";

import {
  Monitor,
  Search,
  ChevronRight,
  ChevronLeft,
  CircleCheck,
  CircleAlert,
  TriangleAlert,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Wifi,
  WifiOff
} from "lucide-react";

import "../styles/signature-devices.css";

function MetricBar({
  value,
  warning = 80,
  critical = 95
}) {
  if (!Number.isFinite(value)) {
    return (
      <span className="muted" title="Data unavailable">
        —
      </span>
    );
  }

  const color =
    value >= critical ? "red" :
    value >= warning ? "yellow" : "green";

  return (
    <div className="premium-metric">
      <span className={`premium-metric-value ${
        color === "green" ? "neutral" : color
      }`}>
        {value.toFixed(1)}%
      </span>

      <div className="premium-metric-track">
        <div
          className={`premium-metric-fill ${color}`}
          style={{
            width: `${Math.max(0, Math.min(value, 100))}%`
          }}
        />
      </div>
    </div>
  );
}

function HealthStatus({ health }) {
  const statuses = {
    healthy: {
      label: "Healthy",
      color: "green",
      icon: CircleCheck
    },
    warning: {
      label: "Warning",
      color: "yellow",
      icon: TriangleAlert
    },
    critical: {
      label: "Critical",
      color: "red",
      icon: CircleAlert
    }
  };

  const current = statuses[health];

  if (!current) {
    return <span className="muted">Unknown</span>;
  }

  const Icon = current.icon;

  return (
    <span className={`premium-health ${current.color}`}>
      <Icon size={13} />
      {current.label}
    </span>
  );
}

function ConnectionStatus({ status }) {
  const statuses = {
    online: ["Online", "green"],
    unstable: ["Unstable", "yellow"],
    unreachable: ["Unreachable", "red"]
  };

  const [label, color] =
    statuses[status] || ["Unknown", "neutral"];

  return (
    <span className={`premium-connection ${color}`}>
      <i />
      {label}
    </span>
  );
}

function Temperature({ value }) {
  if (!Number.isFinite(value)) {
    return <span className="muted">—</span>;
  }

  const color =
    value >= 80 ? "red" :
    value >= 70 ? "yellow" : "neutral";

  return (
    <span className={`premium-temperature ${color}`}>
      {value.toFixed(1)}°C
    </span>
  );
}

function priority(device) {
  if (device.status === "unreachable") return 0;
  if (device.health === "critical") return 1;
  if (device.status === "unstable") return 2;
  if (device.health === "warning") return 3;
  if (device.health === "healthy") return 4;
  return 5;
}

function sortValue(device, key) {
  const m = device.metrics_stale
    ? null
    : device.metrics;

  switch (key) {
    case "priority":
      return priority(device);

    case "name":
      return device.name || "";

    case "connection":
      return {
        unreachable: 0,
        unstable: 1,
        online: 2
      }[device.status] ?? 3;

    case "health":
      return {
        critical: 0,
        warning: 1,
        healthy: 2
      }[device.health] ?? 3;

    case "cpu":
      return m?.cpu_percent;

    case "ram":
      return m?.ram_percent;

    case "disk":
      return m?.disk_percent;

    case "temperature":
      return m?.temperature_c;

    case "collection":
      return device.collection_ms;

    case "failures":
      return device.consecutive_failures;

    default:
      return priority(device);
  }
}

function matchesFilter(device, filter) {
  return (
    filter === "all" ||
    device.status === filter ||
    device.health === filter
  );
}

export default function DeviceTable({
  devices = [],
  onSelect
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState({
    key: "priority",
    direction: "asc"
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const counts = useMemo(() => ({
    all: devices.length,
    online: devices.filter(
      d => d.status === "online"
    ).length,
    unstable: devices.filter(
      d => d.status === "unstable"
    ).length,
    unreachable: devices.filter(
      d => d.status === "unreachable"
    ).length,
    healthy: devices.filter(
      d => d.health === "healthy"
    ).length,
    warning: devices.filter(
      d => d.health === "warning"
    ).length,
    critical: devices.filter(
      d => d.health === "critical"
    ).length
  }), [devices]);

  const filteredDevices = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return devices.filter(device => {
      const matchesSearch = [
        device.name,
        device.host,
        device.category
      ].some(value =>
        String(value || "")
          .toLowerCase()
          .includes(keyword)
      );

      return matchesSearch &&
        matchesFilter(device, filter);
    }).sort((a, b) => {
      const av = sortValue(a, sort.key);
      const bv = sortValue(b, sort.key);

      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;

      const result =
        typeof av === "string"
          ? av.localeCompare(String(bv))
          : av - bv;

      return (
        sort.direction === "asc"
          ? result
          : -result
      ) || String(a.name).localeCompare(
        String(b.name)
      );
    });
  }, [devices, search, filter, sort]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredDevices.length / pageSize)
  );

  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;

  const visibleDevices = filteredDevices.slice(
    start,
    start + pageSize
  );

  function changeFilter(value) {
    setFilter(value);
    setPage(1);
  }

  function changeSort(key) {
    setSort(current => ({
      key,
      direction:
        current.key === key &&
        current.direction === "asc"
          ? "desc" : "asc"
    }));

    setPage(1);
  }

  const percentage = value =>
    counts.all > 0
      ? `${(value / counts.all * 100).toFixed(1)}%`
      : "—";

  const descriptions = {
    all: "Registered infrastructure",
    online: `${percentage(counts.online)} connected`,
    unreachable: "Connection unavailable",
    healthy: `${percentage(counts.healthy)} healthy`,
    warning: "Requires attention",
    critical: "Priority investigation"
  };

  const columns = [
    ["Device", "name"],
    ["Connection", "connection"],
    ["Health", "health"],
    ["CPU", "cpu"],
    ["RAM", "ram"],
    ["Storage", "disk"],
    ["Temperature", "temperature"],
    ["Collection", "collection"],
    ["Failures", "failures"]
  ];

  return (
    <div className="premium-devices">

      <div className="device-kpi-grid">
        {[
          ["Monitored devices", "all", Monitor, "neutral"],
          ["Connected", "online", Wifi, "green"],
          ["Unreachable", "unreachable", WifiOff, "red"],
          ["Healthy", "healthy", CircleCheck, "green"],
          ["Warning", "warning", TriangleAlert, "yellow"],
          ["Critical", "critical", CircleAlert, "red"]
        ].map(([label, key, Icon, tone]) => (
          <button
            key={key}
            type="button"
            className={
              `device-kpi ${
                filter === key ? "selected" : ""
              }`
            }
            aria-pressed={filter === key}
            onClick={() => changeFilter(key)}
          >
            <div className="device-kpi-top">
              <span>{label}</span>
              <Icon size={18} />
            </div>

            <strong className={`device-kpi-value ${tone}`}>
              {counts[key]}
            </strong>

            <small className="device-kpi-description">
              {descriptions[key]}
            </small>
          </button>
        ))}
      </div>

      <section className="dashboard-panel premium-device-panel">

        <div className="panel-header">
          <div>
            <h2>Infrastructure monitoring</h2>
            <p>Device connectivity and resource utilization</p>
          </div>

          <span className="device-total">
            {devices.length} devices
          </span>
        </div>

        <div className="premium-device-toolbar">
          <div className="search-box">
            <Search size={17} />

            <input
              type="search"
              aria-label="Search devices"
              placeholder="Search name, IP or category..."
              value={search}
              onChange={e => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <button
            type="button"
            className={`device-tool-button ${
              sort.key === "priority" ? "active" : ""
            }`}
            aria-pressed={sort.key === "priority"}
            title="Toggle incident priority and alphabetical sorting"
            onClick={() => {
              setSort(current => ({
                key: current.key === "priority"
                  ? "name" : "priority",
                direction: "asc"
              }));

              setPage(1);
            }}
          >
            <ArrowUpDown size={15} />
            {sort.key === "priority"
              ? "Incident priority"
              : sort.key === "name" &&
                sort.direction === "asc"
                ? "Name A–Z"
                : "Custom sorting"}
          </button>
        </div>

        <div className="device-filter-list">
          {[
            ["All", "all"],
            ["Online", "online"],
            ["Healthy", "healthy"],
            ["Warning", "warning"],
            ["Critical", "critical"],
            ["Unstable", "unstable"],
            ["Unreachable", "unreachable"]
          ].map(([label, key]) => (
            <button
              type="button"
              key={key}
              className={
                `device-filter ${
                  filter === key ? "active" : ""
                }`
              }
              aria-pressed={filter === key}
              onClick={() => changeFilter(key)}
            >
              {label}
              <span>{counts[key]}</span>
            </button>
          ))}
        </div>

        <div className="table-container premium-table-scroll">
          <table className="device-table premium-device-table">
            <thead>
              <tr>
                {columns.map(([label, key]) => {
                  const selected = sort.key === key;

                  const Icon = !selected
                    ? ArrowUpDown
                    : sort.direction === "asc"
                      ? ArrowUp : ArrowDown;

                  return (
                    <th
                      key={key}
                      aria-sort={
                        selected
                          ? sort.direction === "asc"
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <button
                        type="button"
                        className="device-sort-button"
                        onClick={() => changeSort(key)}
                      >
                        {label}
                        <Icon size={12} />
                      </button>
                    </th>
                  );
                })}

                <th aria-label="Device details" />
              </tr>
            </thead>

            <tbody>
              {visibleDevices.map(device => {
                const metrics = device.metrics_stale
                  ? null
                  : device.metrics;

                return (
                  <tr
                    key={device.id}
                    className={`premium-device-row ${
                      device.status === "unreachable" ||
                      device.health === "critical"
                        ? "row-critical"
                        : device.health === "warning" ||
                          device.status === "unstable"
                          ? "row-warning"
                          : ""
                    }`}
                    onClick={() => onSelect?.(device.id)}
                  >
                    <td>
                      <div className="device-name-cell">
                        <div className="device-icon">
                          <Monitor size={19} />
                        </div>

                        <div>
                          <strong>{device.name}</strong>
                          <small>{device.host}</small>
                        </div>
                      </div>
                    </td>

                    <td>
                      <ConnectionStatus
                        status={device.status}
                      />
                    </td>

                    <td>
                      <HealthStatus
                        health={device.health}
                      />
                    </td>

                    <td>
                      <MetricBar
                        value={metrics?.cpu_percent}
                      />
                    </td>

                    <td>
                      <MetricBar
                        value={metrics?.ram_percent}
                      />
                    </td>

                    <td>
                      <MetricBar
                        value={metrics?.disk_percent}
                        warning={80}
                        critical={90}
                      />
                    </td>

                    <td>
                      <Temperature
                        value={metrics?.temperature_c}
                      />
                    </td>

                    <td>
                      {Number.isFinite(device.collection_ms)
                        ? `${(device.collection_ms / 1000).toFixed(2)}s`
                        : "—"}
                    </td>

                    <td>
                      <span className={
                        device.consecutive_failures > 0
                          ? "premium-failure-count"
                          : "muted"
                      }>
                        {device.consecutive_failures ?? "—"}
                      </span>
                    </td>

                    <td>
                      <button
                        type="button"
                        className="icon-button"
                        title={`View ${device.name}`}
                        aria-label={`View ${device.name}`}
                        onClick={e => {
                          e.stopPropagation();
                          onSelect?.(device.id);
                        }}
                      >
                        <ChevronRight size={17} />
                      </button>
                    </td>
                  </tr>
                );
              })}

              {!visibleDevices.length && (
                <tr>
                  <td colSpan={10} className="empty-state">
                    No devices match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="premium-table-footer">
          <span>
            Showing {
              filteredDevices.length ? start + 1 : 0
            }–{
              start + visibleDevices.length
            } of {filteredDevices.length} matching devices
          </span>

          <div className="device-pagination">
            <label htmlFor="device-page-size">
              Rows per page
            </label>

            <select
              id="device-page-size"
              value={pageSize}
              onChange={e => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>

            <button
              type="button"
              className="icon-button"
              disabled={currentPage <= 1}
              aria-label="Previous page"
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft size={17} />
            </button>

            <span>{currentPage} / {totalPages}</span>

            <button
              type="button"
              className="icon-button"
              disabled={currentPage >= totalPages}
              aria-label="Next page"
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>

      </section>

      <p className="premium-device-note">
        Hardware metrics are collected automatically.
        A dash indicates unavailable data.
      </p>

    </div>
  );
}
