import { formatEventTime } from "../services/incidentTime";
import { useEffect, useRef } from "react";

import {
  X,
  Bell,
  CircleAlert,
  TriangleAlert,
  CircleCheck,
  Clock
} from "lucide-react";

import "../styles/signature-device-drawer.css";
import "../styles/signature-drawer-final.css";
import "../styles/signature-service-drawer.css";

function formatTrackedDuration(start, end) {

  const difference = Date.parse(end) - Date.parse(start);

  if (!Number.isFinite(difference) || difference < 0) {
    return "Unavailable";
  }

  const minutes = Math.floor(difference / 60000);

  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remaining = minutes % 60;

  return [
    days ? `${days}d` : "",
    hours ? `${hours}h` : "",
    `${remaining}m`
  ].filter(Boolean).join(" ");
}

export default function IncidentDetails({
  record,
  historical,
  onClose
}) {

  const dialogRef = useRef(null);
  const hasRecord = Boolean(record);

  useEffect(() => {

    const dialog = dialogRef.current;

    if (hasRecord && dialog && !dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog?.open) dialog.close();
    };

  }, [hasRecord]);

  if (!record) return null;

  const states = {
    critical: ["Critical", "red", CircleAlert],
    warning: ["Warning", "yellow", TriangleAlert],
    recovery: ["Recovered", "green", CircleCheck]
  };

  const unverified =
    !historical && !record.confirmed;

  const [label, tone, Icon] = unverified
    ? ["Last-known issue", "neutral", Clock]
    : states[record.severity] ||
      ["Information", "neutral", Bell];

  return (
    <dialog
      ref={dialogRef}
      className="premium-device-dialog incident-details-dialog"
      aria-label={`${record.name} incident details`}
      onCancel={e => {
        e.preventDefault();
        onClose();
      }}
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >

      <section className="device-modal premium-device-drawer service-details-drawer">

        <div className="modal-header">

          <div className="device-name-cell">

            <div className="device-icon">
              <Icon size={25} />
            </div>

            <div>
              <h2>{record.name}</h2>
              <p>
                {historical
                  ? "Notification event"
                  : "Incident details"}
              </p>
            </div>

          </div>

          <button
            className="icon-button"
            aria-label="Close incident details"
            onClick={onClose}
          >
            <X size={22} />
          </button>

        </div>

        <div className={`sd-condition sd-${tone}`}>
          <span className="sd-condition-dot" />
          {label}
        </div>

        <div className="nc-issue-description">
          <small>Reported issue</small>
          <strong>{record.message}</strong>
        </div>

        {unverified && (
          <div className="sd-notice">

            <Clock size={19} />

            <div>
              <strong>Current condition not confirmed</strong>

              <p>
                This is a previously reported issue.
                Current monitoring information is unavailable
                or insufficient to verify its state.
              </p>
            </div>

          </div>
        )}

        {!historical && record.first_detected_at && (

          <div className="nc-highlight-grid">

            {(
              record.category === "Connectivity"
                ? [
                    [
                      "Time since last contact",
                      formatTrackedDuration(
                        record.last_successful_at,
                        record.last_observed_at
                      )
                    ],
                    [
                      "Failed collections",
                      Number.isFinite(record.consecutive_failures)
                        ? record.consecutive_failures.toLocaleString()
                        : "—"
                    ]
                  ]
                : [
                    [
                      record.confirmed
                        ? "Tracked duration"
                        : "Last confirmed duration",
                      formatTrackedDuration(
                        record.first_detected_at,
                        record.confirmed
                          ? record.last_observed_at
                          : record.last_confirmed_at
                      )
                    ],
                    [
                      "Peak reading",
                      Number.isFinite(record.peak_value)
                        ? `${record.peak_value}${record.unit || ""}`
                        : record.peak_severity === "critical"
                          ? "Critical"
                          : "Warning"
                    ]
                  ]
            ).map(([label, value]) => (

              <div className="nc-highlight-card" key={label}>
                <small>{label}</small>
                <strong>{value}</strong>
              </div>

            ))}

          </div>
        )}

        <div className="detail-section">

          <div className="drawer-section-heading">
            <h3>Incident Lifecycle</h3>
          </div>

          {[
            ...(!historical && record.first_detected_at
              ? [
                  [
                    record.start_verified
                      ? "First detected"
                      : "Tracking since",
                    formatEventTime(record.first_detected_at)
                  ],
                  [
                    record.start_verified
                      ? "Incident duration"
                      : "Minimum tracked duration",
                    formatTrackedDuration(
                      record.first_detected_at,
                      record.last_observed_at
                    )
                  ],
                  [
                    "Peak severity",
                    record.peak_severity
                  ],
                  [
                    "Last confirmed",
                    formatEventTime(record.last_confirmed_at)
                  ],
                  ...(Number.isFinite(record.peak_value)
                    ? [[
                        "Peak reading",
                        `${record.peak_value}${record.unit || ""}`
                      ]]
                    : []),
                  ...(Number.isFinite(record.latest_value)
                    ? [[
                        "Recovery confirmation",
                        `${record.recovery_samples || 0} / 3 samples`
                      ]]
                    : [])
                ]
              : []),
            ["Category", record.category],
            ...(historical || !record.confirmed
              ? [["Reported severity", record.severity]]
              : []),
            [
              "Condition",
              historical
                ? "Historical event"
                : record.confirmed
                  ? "Currently reported"
                  : "Unverified"
            ],
            [
              record.timestampLabel,
              formatEventTime(record.timestamp)
            ],
            ...(record.last_successful_at
              ? [[
                  "Last successful collection",
                  formatEventTime(record.last_successful_at)
                ]]
              : []),
            ...(historical
              ? [["Read status", record.read ? "Read" : "Unread"]]
              : [])
          ].map(([label, value]) => (

            <div className="nc-information-row" key={label}>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>

          ))}

        </div>

        <div className="modal-footer">
          {historical
            ? "This event represents a recorded alert or recovery, not necessarily the current incident condition."
            : record.first_detected_at
                ? record.start_verified
                  ? "Duration calculated from recorded incident observations."
                  : "This incident may have started before intelligent tracking was enabled."
                : "Original incident start time is unavailable."}
        </div>

      </section>

    </dialog>
  );
}
