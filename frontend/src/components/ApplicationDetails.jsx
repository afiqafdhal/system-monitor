import { useEffect, useRef } from "react";

import {
  Globe,
  X,
  Activity,
  ShieldCheck,
  WifiOff
} from "lucide-react";

import "../styles/signature-device-drawer.css";
import "../styles/signature-drawer-final.css";
import "../styles/signature-service-drawer.css";

const STATES = {
  up: ["Online", "green"],
  down: ["Down", "red"],
  pending: ["Pending", "yellow"],
  maintenance: ["Maintenance", "blue"],
  unknown: ["Unknown", "neutral"],
  unavailable: ["Unavailable", "yellow"]
};

export default function ApplicationDetails({
  application,
  available,
  timestamp,
  onClose
}) {
  const dialogRef = useRef(null);
  const hasApplication = Boolean(application);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (hasApplication && dialog && !dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [hasApplication]);

  if (!application) return null;

  const status = available
    ? application.status
    : "unavailable";

  const [label, tone] =
    STATES[status] || STATES.unknown;

  const response =
    status === "up" &&
    Number.isFinite(application.response_ms)
      ? `${application.response_ms} ms`
      : "—";

  return (
    <dialog
      ref={dialogRef}
      className="premium-device-dialog application-details-dialog"
      aria-label={`${application.name} endpoint details`}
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
              <Globe size={26} />
            </div>

            <div>
              <h2>{application.name}</h2>
              <p>Application endpoint monitoring</p>
            </div>
          </div>

          <button
            type="button"
            className="icon-button"
            aria-label="Close application details"
            onClick={onClose}
          >
            <X size={22} />
          </button>

        </div>

        <div className={`sd-condition sd-${tone}`}>
          <span className="sd-condition-dot" />
          {label}
        </div>

        {!available && (
          <div className="sd-notice">

            <WifiOff size={19} />

            <div>
              <strong>Current readings unavailable</strong>

              <p>
                Monitoring information is unavailable or stale.
                The actual endpoint condition cannot be confirmed.
              </p>
            </div>

          </div>
        )}

        <div className="detail-grid">

          <div className="detail-card">

            <div className="detail-label">
              <span>Endpoint Status</span>
              <Globe size={18} />
            </div>

            <strong className={`ad-value sd-${tone}`}>
              {label}
            </strong>

            <small>Latest reported monitor state</small>

          </div>

          <div className="detail-card">

            <div className="detail-label">
              <span>Response Time</span>
              <Activity size={18} />
            </div>

            <strong>{response}</strong>

            <small>Measured by Uptime Kuma</small>

          </div>

        </div>

        <div className="detail-section">

          <div className="drawer-section-heading">
            <h3>Monitoring Information</h3>
            <ShieldCheck size={17} />
          </div>

          {[
            ["Monitor ID", application.id],
            ["Monitor type",
              application.type?.toUpperCase() || "Unknown"],
            ["Monitoring source", "Uptime Kuma"],
            ["Last data retrieval",
              timestamp
                ? new Date(timestamp).toLocaleString("en-MY", {
                    timeZone: "Asia/Kuala_Lumpur"
                  })
                : "Unavailable"],
            ["Dashboard refresh", "Every 15 seconds"]
          ].map(([name, value]) => (
            <div className="ad-information-row" key={name}>
              <span>{name}</span>
              <strong>{value}</strong>
            </div>
          ))}

        </div>

        <div className="modal-footer">
          Endpoint availability does not confirm end-to-end
          application functionality. Response time is measured
          from the monitor, not from an employee's browser.
          Data retrieval time is not the individual endpoint
          check time.
        </div>

      </section>
    </dialog>
  );
}
