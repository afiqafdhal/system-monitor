import { useEffect, useRef } from "react";

import {
  X,
  Monitor,
  Cpu,
  MemoryStick,
  HardDrive,
  Thermometer,
  Clock,
  Activity,
  CircleCheck,
  CircleMinus
} from "lucide-react";

function formatUptime(seconds) {
  if (seconds == null) return "—";

  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);

  return `${days}d ${hours}h ${minutes}m`;
}

function formatMetric(value, unit) {
  return Number.isFinite(value)
    ? `${value.toFixed(1)}${unit}`
    : "—";
}

export default function DeviceDetails({
  device,
  onClose,
  onViewHistory
}) {
  const dialogRef = useRef(null);
  const hasDevice = Boolean(device);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (hasDevice && dialog && !dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [hasDevice]);

  if (!device) return null;

  const m = device.metrics_stale
    ? null
    : device.metrics;
  const online = device.status === "online";
  const unstable = device.status === "unstable";

  const metrics = [
    {
      label: "CPU Usage",
      raw: m?.cpu_percent,
      warning: 80,
      critical: 95,
      percentage: true,
      value: formatMetric(m?.cpu_percent, "%"),
      icon: Cpu
    },
    {
      label: "RAM Usage",
      raw: m?.ram_percent,
      warning: 80,
      critical: 95,
      percentage: true,
      value: formatMetric(m?.ram_percent, "%"),
      description: m
        ? `${m.ram_used_mb} / ${m.ram_total_mb} MiB`
        : "",
      icon: MemoryStick
    },
    {
      label: "Storage Usage",
      raw: m?.disk_percent,
      warning: 80,
      critical: 90,
      percentage: true,
      value: formatMetric(m?.disk_percent, "%"),
      description: m
        ? `${m.disk_free_gb} GiB available`
        : "",
      icon: HardDrive
    },
    {
      label: "Temperature",
      raw: m?.temperature_c,
      warning: 70,
      critical: 80,
      percentage: false,
      value: formatMetric(m?.temperature_c, "°C"),
      icon: Thermometer
    },
    {
      label: "System Uptime",
      value: formatUptime(m?.uptime_seconds),
      icon: Clock
    },
    {
      label: "Collection Time",
      value: device.collection_ms != null
        ? `${(device.collection_ms / 1000).toFixed(2)}s`
        : "—",
      icon: Activity
    }
  ];

  return (
    <dialog
      ref={dialogRef}
      className="premium-device-dialog"
      aria-label={`${device.name} monitoring details`}
      onCancel={e => {
        e.preventDefault();
        onClose?.();
      }}
      onClick={e => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <section className="device-modal premium-device-drawer">
        <div className="modal-header">
          <div className="device-name-cell">
            <div className="device-icon">
              <Monitor size={26} />
            </div>

            <div>
              <h2>{device.name}</h2>
              <p>{device.host} · {device.category}</p>
            </div>
          </div>

          <button
            className="icon-button"
            onClick={onClose}
            aria-label="Close details"
          >
            <X size={22} />
          </button>
        </div>

        <div className="modal-status">
          <span
            className={`connection-label ${
              online ? "green" : unstable ? "yellow" : "red"
            }`}
          >
            <span className="status-dot" />
            {online ? "Online" : unstable ? "Unstable" : "Unreachable"}
          </span>

          <span className={`drawer-health ${
            device.health || "unknown"
          }`}>
            {device.health || "Unknown"}
          </span>

          <span className="muted">
            Agentless SSH Monitoring
          </span>
        </div>

        {!online && (
          <div className="detail-section">
            <p className="muted">
              Current hardware readings unavailable.
              Monitoring connection has failed.
            </p>

            <p>
              Consecutive failures:{" "}
              {device.consecutive_failures ?? 0}
              {" / "}
              {device.failure_threshold ?? 3}
            </p>
          </div>
        )}

        <button
          className="device-history-button"
          onClick={() => onViewHistory?.(device.id)}
        >
          <Activity size={17} />
          View Historical Performance
        </button>

        <div className="detail-section">
          <div className="drawer-section-heading">
            <h3>Detected Issues</h3>

            <span className="drawer-issue-summary">
              {device.issues?.length
                ? `${device.issues.length} detected`
                : online && m
                  ? "No issues"
                  : "Unavailable"}
            </span>
          </div>

          {device.issues?.length ? (
            device.issues.map((issue, index) => (
              <div className={`issue-row drawer-issue ${
                    issue.type === "critical"
                      ? "critical"
                      : issue.type === "warning"
                        ? "warning"
                        : "neutral"
                  }`} key={index}>
                <span>{issue.message}</span>

                <span className="muted">
                  {issue.type}
                </span>
              </div>
            ))
          ) : (
            <p className={online && m
              ? "green-text"
              : "muted"}>
              {online && m
                ? "No detected issues"
                : "Current issue information unavailable"}
            </p>
          )}
        </div>


        <div className="detail-grid">
          {metrics.map((metric) => {
            const Icon = metric.icon;

            const tone = !Number.isFinite(metric.raw)
              ? "neutral"
              : metric.raw >= metric.critical
                ? "red"
                : metric.raw >= metric.warning
                  ? "yellow"
                  : "normal";

            return (
              <div
                className={`detail-card drawer-metric-${tone}`}
                key={metric.label}
              >
                <div className="detail-label">
                  <span>{metric.label}</span>
                  <Icon size={19} />
                </div>

                <strong>{metric.value}</strong>

                {metric.percentage &&
                  Number.isFinite(metric.raw) && (
                  <div className="drawer-metric-track">
                    <div
                      className={`drawer-metric-fill ${tone}`}
                      style={{
                        width: `${Math.max(0,
                          Math.min(100, metric.raw)
                        )}%`
                      }}
                    />
                  </div>
                )}

                {(tone === "red" ||
                  tone === "yellow") && (
                  <span className={`drawer-metric-state ${tone}`}>
                    {tone === "red"
                      ? "Critical"
                      : "Warning"}
                  </span>
                )}

                {metric.description && (
                  <small>{metric.description}</small>
                )}
              </div>
            );
          })}
        </div>

        <div className="detail-section">
          <div className="drawer-section-heading">
            <h3>System Services</h3>

            <span className="drawer-service-summary">
              {m && Object.keys(m.services || {}).length
                ? `${Object.values(m.services || {})
                    .filter(status => status === "active")
                    .length}/${Object.keys(m.services || {})
                    .length} active`
                : "Unavailable"}
            </span>
          </div>

          {Object.entries(m?.services || {}).map(
            ([name, status]) => (
              <div className="service-row" key={name}>
                <div className="service-name">
                  {status === "active" ? (
                    <CircleCheck
                      size={17}
                      className="green-text"
                    />
                  ) : (
                    <CircleMinus
                      size={17}
                      className="muted"
                    />
                  )}

                  <span>{name}</span>
                </div>

                <span
                  className={`service-status ${
                    status === "active"
                      ? "green"
                      : "neutral"
                  }`}
                >
                  {status}
                </span>
              </div>
            )
          )}

          {!Object.keys(m?.services || {}).length && (
            <p className="muted">
              {m
                ? "No service readings reported."
                : "Service information unavailable."}
            </p>
          )}
        </div>

        <div className="modal-footer">
          Last successful collection:{" "}
          {device.last_successful_at
            ? new Date(device.last_successful_at).toLocaleString(
                "en-MY",
                { timeZone: "Asia/Kuala_Lumpur" }
              )
            : "—"}
        </div>
      </section>
    </dialog>
  );
}
