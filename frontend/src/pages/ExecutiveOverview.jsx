import HealthRing from "../components/HealthRing";
import { useEffect, useState } from "react";
import {
  Monitor,
  Wifi,
  WifiOff,
  Globe,
  TriangleAlert,
  CircleAlert,
  CircleCheck,
  ArrowUpRight,
  ChevronRight,
  Bell
} from "lucide-react";

import { monitoringApi } from "../services/api";
import "../styles/executive-overview.css";

export default function ExecutiveOverview({
  summary,
  devices = [],
  notifications = [],
  onNavigate,
  onSelectDevice,
  monitoringError
}) {
  const [apps, setApps] = useState(null);
  const [appsError, setAppsError] = useState(false);

  useEffect(() => {
    let active = true;
    let pending = false;
    let controller;

    async function load() {
      if (pending) return;

      pending = true;
      controller = new AbortController();

      try {
        const result =
          await monitoringApi.getApplications({
            signal: controller.signal,
            cache: "no-store"
          });

        if (active) {
          setApps(result);
          setAppsError(!result.connected);
        }
      } catch (error) {
        if (active && error.name !== "AbortError") {
          setAppsError(true);
        }
      } finally {
        pending = false;
      }
    }

    void load();

    const timer = setInterval(load, 15000);

    return () => {
      active = false;
      clearInterval(timer);
      controller?.abort();
    };
  }, []);

  const appSummary = apps?.summary;

  const appsReady = Boolean(
    !appsError && apps?.connected && appSummary
  );

  const hardwareReady = Boolean(
    summary && !monitoringError
  );

  const attention = devices
    .filter(d =>
      d.health === "critical" ||
      d.health === "warning" ||
      d.status !== "online"
    )
    .sort((a, b) => {
      const rank = d =>
        d.status === "unreachable" ? 0 :
        d.health === "critical" ? 1 :
        d.status !== "online" ? 2 : 3;

      return rank(a) - rank(b);
    });

  const recent = [...notifications]
    .sort((a, b) =>
      new Date(b.timestamp) - new Date(a.timestamp)
    )
    .slice(0, 5);

  const hasIssues =
    attention.length > 0 ||
    (appsReady &&
      appSummary.up !== appSummary.total);

  const incomplete =
    !hardwareReady ||
    !appsReady ||
    appSummary.total === 0;

  const cards = [
    {
      label: "Monitored devices",
      value: summary?.total,
      icon: Monitor,
      tone: "neutral",
      description: "Registered infrastructure",
      page: "devices"
    },
    {
      label: "Connected",
      value: summary?.online,
      icon: Wifi,
      tone: "green",
      description: hardwareReady && summary.total > 0
        ? `${(summary.online / summary.total * 100).toFixed(1)}% connected · ${summary.unstable ?? 0} unstable`
        : "Connection data unavailable",
      page: "devices"
    },
    {
      label: "Unreachable",
      value: summary?.unreachable,
      icon: WifiOff,
      tone: summary?.unreachable ? "red" : "neutral",
      description: "Device connectivity",
      page: "devices"
    },
    {
      label: "Applications online",
      value: appsReady
        ? `${appSummary.up}/${appSummary.total}`
        : null,
      icon: Globe,
      tone: appsReady && appSummary.total > 0 &&
        appSummary.up === appSummary.total
        ? "green" : "neutral",
      description: appsReady && appSummary.total > 0
        ? `${(appSummary.up / appSummary.total * 100).toFixed(1)}% currently up`
        : "Monitoring data unavailable",
      page: "applications"
    },
    {
      label: "Warning",
      value: summary?.warning,
      icon: TriangleAlert,
      tone: summary?.warning ? "yellow" : "neutral",
      description: "Requires attention",
      page: "devices"
    },
    {
      label: "Critical",
      value: summary?.critical,
      icon: CircleAlert,
      tone: summary?.critical ? "red" : "neutral",
      description: "Priority investigation",
      page: "devices"
    }
  ];

  const percent =
    appsReady && appSummary.total > 0
      ? appSummary.up / appSummary.total * 100
      : null;

  const circumference = 2 * Math.PI * 53;

  return (
    <div className="executive-overview">

      <div className="executive-status-strip">
        <div className="executive-status-message">
          {incomplete || hasIssues
            ? <TriangleAlert
                size={19}
                className="executive-yellow"
              />
            : <CircleCheck
                size={19}
                className="executive-green"
              />}

          <div className="executive-status-content">
          <strong>
            {incomplete
              ? "Monitoring data incomplete"
              : hasIssues
                ? "Infrastructure requires attention"
                : "All monitored systems operational"}
          </strong>

          <div className="executive-status-details">
            {hardwareReady ? (
              <span>
                {summary.unreachable} unreachable · {summary.critical} critical devices
              </span>
            ) : (
              <span>Hardware status unavailable</span>
            )}

            <span className="executive-status-separator">|</span>

            <span className={
              appsReady &&
              appSummary.total > 0 &&
              appSummary.up === appSummary.total
                ? "executive-green"
                : "executive-yellow"
            }>
              {appsReady
                ? `${appSummary.up} of ${appSummary.total} application endpoints online`
                : "Application status unavailable"}
            </span>
          </div>
          </div>
        </div>

        <span>
          {summary?.last_collection
            ? `Last hardware check: ${new Date(
                summary.last_collection
              ).toLocaleTimeString("en-MY", {
                timeZone: "Asia/Kuala_Lumpur"
              })}`
            : "Awaiting hardware data"}
        </span>
      </div>

      <div className="executive-kpi-grid">
        {cards.map(card => {
          const Icon = card.icon;

          return (
            <button
              type="button"
              key={card.label}
              className="executive-kpi"
              onClick={() => onNavigate(card.page)}
            >
              <div className="executive-kpi-top">
                <span>{card.label}</span>
                <Icon size={17} />
              </div>

              <strong className={
                `executive-number executive-${card.tone}`
              }>
                {card.page === "devices" && !hardwareReady
                  ? "—"
                  : card.value ?? "—"}
              </strong>

              <small>{card.description}</small>
            </button>
          );
        })}
      </div>

      <div className="executive-insight-grid">

        <section className="executive-panel">
          <div className="executive-panel-header">
            <div>
              <h2>Application availability</h2>
              <p>Current endpoint availability</p>
            </div>

            <button
              className="executive-link"
              onClick={() => onNavigate("applications")}
            >
              Details <ArrowUpRight size={14} />
            </button>
          </div>

          <div className="executive-availability">

            <svg
              viewBox="0 0 140 140"
              className="executive-ring"
              role="img"
              aria-label={percent == null
                ? "Status unavailable"
                : `${percent.toFixed(1)} percent currently up`}
            >
              <circle
                cx="70" cy="70" r="53"
                fill="none"
                stroke="var(--border)"
                strokeWidth="9"
              />

              {percent != null && percent > 0 && (
                <circle
                  cx="70" cy="70" r="53"
                  fill="none"
                  stroke="var(--green)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={
                    `${circumference * percent / 100} ${circumference}`
                  }
                  transform="rotate(-90 70 70)"
                />
              )}

              <text
                x="70" y="69"
                textAnchor="middle"
                className="executive-ring-value"
              >
                {percent != null
                  ? `${percent.toFixed(percent === 100 ? 0 : 1)}%`
                  : "—"}
              </text>

              <text
                x="70" y="87"
                textAnchor="middle"
                className="executive-ring-label"
              >
                {appsReady
                  ? `${appSummary.up} / ${appSummary.total} online`
                  : "Unavailable"}
              </text>
            </svg>

            <div className="executive-app-legend">
              {[
                ["Online", "up", "green"],
                ["Down", "down", "red"],
                ["Pending", "pending", "yellow"],
                ["Maintenance", "maintenance", "blue"],
                ["Unknown", "unknown", "neutral"]
              ].map(([label, key, tone]) => (
                <div
                  className="executive-legend-row"
                  key={key}
                >
                  <span>
                    <i className={
                      `executive-dot executive-${tone}`
                    } />
                    {label}
                  </span>
                  <strong>
                    {appsReady ? appSummary[key] : "—"}
                  </strong>
                </div>
              ))}
            </div>
          </div>

          <div className="executive-panel-footer">
            <span>Average response</span>
            <strong>
              {appsReady &&
                appSummary.average_response_ms != null
                ? `${appSummary.average_response_ms} ms`
                : "—"}
            </strong>
          </div>

          {appsError && (
            <p className="executive-yellow">
              Application monitoring unavailable.
            </p>
          )}
        </section>

        <section className="executive-panel">
          <div className="executive-panel-header">
            <div>
              <h2>Infrastructure health</h2>
              <p>Current device condition</p>
            </div>

            <button
              className="executive-link"
              onClick={() => onNavigate("devices")}
            >
              Details <ArrowUpRight size={14} />
            </button>
          </div>


          <div className="executive-availability">

            <HealthRing
              total={summary?.total}
              healthy={summary?.healthy}
              warning={summary?.warning}
              critical={summary?.critical}
              available={hardwareReady}
            />

            <div className="executive-app-legend">
              {[
                ["Healthy", summary?.healthy, "green"],
                ["Warning", summary?.warning, "yellow"],
                ["Critical", summary?.critical, "red"]
              ].map(([label, value, tone]) => (
                <div
                  className="executive-legend-row"
                  key={label}
                >
                  <span>
                    <i className={
                      `executive-dot executive-${tone}`
                    } />
                    {label}
                  </span>
                  <strong>
                    {hardwareReady ? value ?? "—" : "—"}
                  </strong>
                </div>
              ))}
            </div>

          </div>

          <div className="executive-panel-footer">
            <span>Monitored devices</span>
            <strong>
              {hardwareReady ? summary.total : "—"}
            </strong>
          </div>
        </section>

      </div>

      <div className="executive-bottom-grid">

        <section className="executive-panel">
          <div className="executive-panel-header">
            <div>
              <h2>Active incidents</h2>
              <p>
                {hardwareReady
                  ? `${attention.length} affected devices`
                  : "Device data unavailable"}
              </p>
            </div>

            <button
              className="executive-link"
              onClick={() => onNavigate("devices")}
            >
              View all <ArrowUpRight size={14} />
            </button>
          </div>

          {hardwareReady && attention.length > 0 && (
            <div className="incident-table-heading">
              <span>Device</span>
              <span>Current issue</span>
              <span>Severity</span>
              <span></span>
            </div>
          )}

          {hardwareReady &&
            attention.slice(0, 5).map(device => (
              <button
                key={device.id}
                className="executive-list-row incident-table-row"
                onClick={() => onSelectDevice(device.id)}
              >
                <CircleAlert
                  size={19}
                  className={
                    device.health === "critical" ||
                    device.status === "unreachable"
                      ? "executive-red"
                      : "executive-yellow"
                  }
                />

                <div className="incident-device">
                  <strong>{device.name}</strong>
                </div>

                <div className="incident-message">
                  {device.issues?.[0]?.message ||
                    device.status}
                </div>

                <span className={
                  `incident-severity ${
                    device.health === "critical" ||
                    device.status === "unreachable"
                      ? "is-critical"
                      : "is-warning"
                  }`
                }>
                  {device.health === "critical" ||
                    device.status === "unreachable"
                    ? "Critical"
                    : "Warning"}
                </span>

                <ChevronRight size={15} />
              </button>
            ))}

          {hardwareReady && !attention.length && (
            <div className="executive-empty">
              No affected devices reported
            </div>
          )}

        </section>

        <section className="executive-panel">
          <div className="executive-panel-header">
            <div>
              <h2>Recent activity</h2>
              <p>Latest monitoring notifications</p>
            </div>

            <button
              className="executive-link"
              onClick={() => onNavigate("notifications")}
            >
              View all <ArrowUpRight size={14} />
            </button>
          </div>

          {recent.map(item => {
            const tone =
              item.type === "critical" ? "red" :
              item.type === "warning" ? "yellow" :
              item.type === "recovery" ? "green" :
              "neutral";

            return (
              <div
                className="executive-list-row"
                key={item.id}
              >
                <Bell
                  size={17}
                  className={`executive-${tone}`}
                />

                <div className="executive-list-content">
                  <strong>{item.device_name}</strong>
                  <small>{item.message}</small>
                  <time>
                    {new Date(item.timestamp)
                      .toLocaleString("en-MY", {
                        timeZone: "Asia/Kuala_Lumpur"
                      })}
                  </time>
                </div>

                {!item.read && (
                  <i className="executive-dot executive-blue"/>
                )}
              </div>
            );
          })}

          {!recent.length && (
            <div className="executive-empty">
              No recent events available
            </div>
          )}

        </section>

      </div>
    </div>
  );
}
