import { useEffect, useState } from "react";

import {
  Bell,
  Activity,
  CircleAlert,
  TriangleAlert,
  CircleCheck,
  Clock,
  CheckCheck,
  ChevronRight,
  ChevronLeft
} from "lucide-react";

import { monitoringApi } from "../services/api";
import useIncidentPreview from "../hooks/useIncidentPreview";

import {
  buildActiveIncidents,
  prepareNotificationHistory
} from "../services/incidentMonitoring";

import IncidentDetails from "./IncidentDetails";
import { formatEventTime } from "../services/incidentTime";

import "../styles/signature-infrastructure.css";
import "../styles/signature-notifications.css";

const PAGE_SIZE = 25;

const STATUS = {
  critical: ["Critical", "red", CircleAlert],
  warning: ["Warning", "yellow", TriangleAlert],
  recovery: ["Recovered", "green", CircleCheck],
  unverified: ["Last known", "neutral", Clock]
};

export default function NotificationPanel({
  notifications = [],
  devices = [],
  summary,
  monitoringError,
  lastUpdated,
  onMarkAllRead
}) {

  const [tab, setTab] = useState("active");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);

  const [marking, setMarking] = useState(false);
  const [actionError, setActionError] = useState("");

  const [applicationData, setApplicationData] = useState(null);
  const [applicationError, setApplicationError] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {

    let active = true;
    let running = false;
    let controller;

    async function loadApplications() {

      if (running) return;

      running = true;

      controller = new AbortController();

      const timeout = setTimeout(
        () => controller.abort(),
        15000
      );

      try {

        const result = await monitoringApi.getApplications({
          signal: controller.signal,
          cache: "no-store"
        });

        if (!active) return;

        if (
          result.connected !== true ||
          !Array.isArray(result.applications) ||
          !Number.isFinite(Date.parse(result.timestamp))
        ) {
          throw new Error("Application readings unavailable");
        }

        setApplicationData(result);
        setApplicationError(false);

      } catch {

        if (active) setApplicationError(true);

      } finally {

        running = false;
        clearTimeout(timeout);

      }
    }

    void loadApplications();

    const timer = setInterval(
      () => void loadApplications(),
      15000
    );

    const clock = setInterval(
      () => setNow(Date.now()),
      1000
    );

    return () => {

      active = false;
      clearInterval(timer);
      clearInterval(clock);
      controller?.abort();

    };

  }, []);

  const hardwareAvailable =
    !monitoringError &&
    Boolean(lastUpdated) &&
    now - new Date(lastUpdated).getTime() < 20000;

  const applicationsAvailable =
    !applicationError &&
    applicationData?.connected === true &&
    now - Date.parse(applicationData.timestamp) < 45000;

  const preview = useIncidentPreview();

  const legacyIncidents = buildActiveIncidents(
    devices,
    applicationData,
    hardwareAvailable,
    applicationsAvailable
  );

  const previewKeys = new Set(
    (preview?.incidents || []).map(i =>
      `${i.source}:${i.source_id}:${i.issue_key}`
    )
  );

  const previewReady =
    Boolean(preview) &&
    now - Date.parse(preview.timestamp) < 45000;

  const incidents = previewReady
    ? [
        ...preview.incidents.map(i => ({
          ...i,
          confirmed: i.confirmed && (
            i.source === "hardware"
              ? hardwareAvailable
              : i.source === "application"
                ? applicationsAvailable
                : true
          )
        })),
        ...legacyIncidents.filter(i =>
          preview.mode === "isolated-preview" &&
          !previewKeys.has(i.id)
        ).map(i => ({
          ...i,
          confirmed: false
        }))
      ]
    : legacyIncidents;

  const history = prepareNotificationHistory(notifications);

  const confirmed = incidents.filter(i => i.confirmed);

  const unread = Number.isFinite(summary?.unread_notifications)
    ? summary.unread_notifications
    : null;

  const cards = [
    [
      "Active incidents", confirmed.length,
      Activity, "neutral",
      "Excludes last-known issues"
    ],
    [
      "Critical",
      confirmed.filter(i => i.severity === "critical").length,
      CircleAlert, "red",
      "Currently reported critical issues"
    ],
    [
      "Warnings",
      confirmed.filter(i => i.severity === "warning").length,
      TriangleAlert, "yellow",
      "Currently reported warnings"
    ],
    [
      "Unread notifications", unread,
      Bell, "blue",
      "All stored unread events"
    ]
  ];

  const historical = tab === "history";

  const records = historical ? history : incidents;

  const filters = historical
    ? [
        ["All", "all"],
        ["Unread", "unread"],
        ["Critical", "critical"],
        ["Warning", "warning"],
        ["Recovered", "recovery"]
      ]
    : [
        ["All", "all"],
        ["Critical", "critical"],
        ["Warning", "warning"],
        ["Last known", "unverified"]
      ];

  function matchesFilter(record, key) {

    if (key === "all") return true;

    if (key === "unread") return record.read === false;

    if (key === "unverified") return !record.confirmed;

    return record.severity === key &&
      (historical || record.confirmed);
  }

  const filtered = records.filter(record =>
    matchesFilter(record, filter)
  );

  const totalPages =
    Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));

  const currentPage = Math.min(page, totalPages);

  const visible = filtered.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const selectedRecord =
    records.find(record => record.id === selectedId) || null;

  async function handleMarkAllRead() {

    setMarking(true);
    setActionError("");

    try {
      await onMarkAllRead();
    } catch {
      setActionError("Unable to mark notifications as read.");
    } finally {
      setMarking(false);
    }
  }

  function changeTab(value) {
    setTab(value);
    setFilter("all");
    setSelectedId(null);
    setPage(1);
  }

  return (
    <div className="signature-infrastructure signature-notifications">

      <div className="device-kpi-grid nc-kpi-grid">

        {cards.map(([label, value, Icon, tone, description], index) => (

          <div className="device-kpi" key={label}>

            <div className="device-kpi-top">
              <span>{label}</span>
              <Icon size={18} />
            </div>

            <strong className={`device-kpi-value nc-${
              value === 0 ? "neutral" : tone
            }`}>
              {index === 3
                ? hardwareAvailable ? value ?? "—" : "—"
                : hardwareAvailable && applicationsAvailable &&
                  (
                    !previewReady ||
                    preview.coverage?.fresh_devices ===
                    preview.coverage?.configured_devices
                  )
                  ? value
                  : "—"}
            </strong>

            <small className="device-kpi-description">
              {description}
            </small>

          </div>
        ))}

      </div>

      {(!hardwareAvailable || !applicationsAvailable) && (

        <div className="nc-monitoring-notice" role="status">

          <TriangleAlert size={17} />

          <span>
            {!hardwareAvailable && "Device monitoring data unavailable. "}
            {!applicationsAvailable && "Application monitoring data unavailable. "}
            Complete incident counts cannot currently be confirmed.
          </span>

        </div>
      )}

      <div className="nc-tabs">

        {[
          ["Active incidents", "active"],
          ["Notification history", "history"]
        ].map(([label, key]) => (

          <button
            type="button"
            key={key}
            className={tab === key ? "active" : ""}
            aria-pressed={tab === key}
            onClick={() => changeTab(key)}
          >
            {label}
          </button>

        ))}

      </div>

      <section className="dashboard-panel infra-panel">

        <div className="panel-header">

          <div>

            <h2>
              {historical
                ? "Recent notification events"
                : "Current incidents"}
            </h2>

            <p>
              {historical
                ? "Latest 500 recorded alerts and recovery events"
                : `${confirmed.length} confirmed · ${
                    incidents.length - confirmed.length
                  } last-known issues`}
            </p>

          </div>

          {historical && (

            <button
              className="secondary-button"
              disabled={
                marking ||
                unread === 0 ||
                !hardwareAvailable
              }
              onClick={handleMarkAllRead}
            >
              <CheckCheck size={16} />

              {marking ? "Updating..." : "Mark all read"}

            </button>

          )}

        </div>

        {actionError && (
          <div className="error-banner">{actionError}</div>
        )}

        <div className="device-filter-list">

          {filters.map(([label, key]) => (

            <button
              type="button"
              key={key}
              className={`device-filter ${
                filter === key ? "active" : ""
              }`}
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                setPage(1);
              }}
            >
              {label}
              <span>
                {records.filter(r =>
                  matchesFilter(r, key)
                ).length}
              </span>
            </button>

          ))}

        </div>

        <div className="infra-table-scroll">

          <table className="infra-table nc-table">

            <thead>
              <tr>
                <th>Device / Issue</th>
                <th>Category</th>
                <th>Severity</th>
                <th>
                  {historical ? "Event time" : "Last checked"}
                </th>
                <th aria-label="Details" />
              </tr>
            </thead>

            <tbody>

              {visible.map(record => {

                const status =
                  !historical && !record.confirmed
                    ? "unverified"
                    : record.severity;

                const [label, tone, Icon] =
                  STATUS[status] || [
                    "Information", "neutral", Bell
                  ];

                return (
                  <tr
                    key={record.id}
                    className={`nc-clickable-row nc-row-${tone}`}
                    onClick={() => setSelectedId(record.id)}
                  >

                    <td>

                      <button
                        className="nc-issue-button"
                        aria-haspopup="dialog"
                        onClick={e => {
                          e.stopPropagation();
                          setSelectedId(record.id);
                        }}
                      >

                        <Icon
                          size={18}
                          className={`nc-${tone}`}
                        />

                        <div>

                          <strong>{record.name}</strong>

                          <small>{record.message}</small>

                        </div>

                        {historical && record.read === false && (
                          <span
                            className="nc-unread-dot"
                            aria-label="Unread"
                          />
                        )}

                      </button>

                    </td>

                    <td className="nc-secondary">
                      {record.category}
                    </td>

                    <td>

                      <span className={`nc-status nc-${tone}`}>
                        <i />
                        {label}
                      </span>

                    </td>

                    <td className="nc-secondary">
                      {formatEventTime(record.timestamp)}
                    </td>

                    <td>

                      <button
                        className="nc-icon-button"
                        aria-label={`View ${record.name} details`}
                        aria-haspopup="dialog"
                        onClick={e => {
                          e.stopPropagation();
                          setSelectedId(record.id);
                        }}
                      >
                        <ChevronRight size={17} />
                      </button>

                    </td>

                  </tr>
                );
              })}

              {!visible.length && (

                <tr>
                  <td colSpan={5}>

                    <div className="nc-empty">

                      {hardwareAvailable &&
                        applicationsAvailable &&
                        !historical &&
                        incidents.length === 0
                        ? <CircleCheck size={30} />
                        : <Bell size={30} />}

                      <strong>
                        {hardwareAvailable &&
                          applicationsAvailable &&
                          !historical &&
                          incidents.length === 0
                          ? "No reported active incidents"
                          : "No matching records"}
                      </strong>

                    </div>

                  </td>
                </tr>

              )}

            </tbody>

          </table>

        </div>

        <div className="nc-pagination">

          <span>
            Showing {filtered.length
              ? (currentPage - 1) * PAGE_SIZE + 1
              : 0}
            {"–"}
            {Math.min(currentPage * PAGE_SIZE, filtered.length)}
            {" of "}
            {filtered.length} records
          </span>

          {totalPages > 1 && (

            <div>

              <button
                className="nc-icon-button"
                aria-label="Previous page"
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <ChevronLeft size={17} />
              </button>

              <span>{currentPage} / {totalPages}</span>

              <button
                className="nc-icon-button"
                aria-label="Next page"
                disabled={currentPage >= totalPages}
                onClick={() => setPage(currentPage + 1)}
              >
                <ChevronRight size={17} />
              </button>

            </div>

          )}

        </div>

      </section>

      <div className="collection-footer">
        {previewReady
          ? preview.mode === "production-incidents"
            ? "Persistent incident monitoring · "
            : "Intelligent engine preview · "
          : "Legacy monitoring fallback · "}
        Reading a notification does not resolve an incident.
        All timestamps are displayed in MYT.
      </div>

      <IncidentDetails
        record={selectedRecord}
        historical={historical}
        onClose={() => setSelectedId(null)}
      />

    </div>
  );
}
