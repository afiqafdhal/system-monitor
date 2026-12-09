import { useEffect, useRef } from "react";

import {
  Monitor,
  X,
  CircleCheck,
  CircleAlert,
  CircleMinus,
  WifiOff,
  Server,
  ShieldCheck
} from "lucide-react";

import "../styles/signature-device-drawer.css";
import "../styles/signature-drawer-final.css";
import "../styles/signature-service-drawer.css";

function ServiceStatus({ value, expected = true }) {
  const states = {
    active: ["Active", "green"],
    inactive: ["Inactive", expected ? "yellow" : "neutral"],
    failed: ["Failed", "red"],
    activating: ["Activating", "yellow"],
    deactivating: ["Deactivating", "yellow"],
    unavailable: ["Unavailable", "neutral"],
    unknown: ["Unknown", "neutral"]
  };

  const [label, tone] =
    states[value] || [value || "Unknown", "neutral"];

  return (
    <span className={`sd-status sd-${tone}`}>
      {label}
    </span>
  );
}

function ServiceRow({ service, expected = true }) {

  const Icon =
    service.status === "active"
      ? CircleCheck
      : service.status === "unavailable"
        ? WifiOff
        : service.status === "failed" ||
          (expected && service.status !== "unknown")
          ? CircleAlert
          : CircleMinus;

  const tone =
    service.status === "active"
      ? "green"
      : service.status === "failed"
        ? "red"
        : expected &&
          ["inactive", "activating", "deactivating"]
            .includes(service.status)
          ? "yellow"
          : "neutral";

  return (
    <div className="sd-service-row">

      <Icon size={17} className={`sd-${tone}`} />

      <div className="sd-service-identity">
        <strong>{service.service_name}</strong>

        {service.definition_verified &&
          service.description && (
          <small>{service.description}</small>
        )}
      </div>

      <ServiceStatus
        value={service.status}
        expected={expected}
      />

    </div>
  );
}

export default function ServiceDetails({
  device,
  onClose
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

  const unavailable =
    device.condition === "unavailable";

  const verified = device.services.filter(
    s => s.definition_verified
  ).length;

  const pending = device.total - verified;

  const conditions = {
    active: ["All expected services active", "green"],
    attention: ["Services need attention", "yellow"],
    unavailable: ["Service readings unavailable", "yellow"],
    unconfigured: ["Expected services not configured", "neutral"]
  };

  const [condition, tone] =
    conditions[device.condition] ||
    ["Unknown condition", "neutral"];

  return (
    <dialog
      ref={dialogRef}
      className="premium-device-dialog service-details-dialog"
      aria-label={`${device.name} service details`}
      onCancel={e => {
        e.preventDefault();
        onClose?.();
      }}
      onClick={e => {
        if (e.target === e.currentTarget) {
          onClose?.();
        }
      }}
    >

      <section className="device-modal premium-device-drawer service-details-drawer">

        <div className="modal-header">

          <div className="device-name-cell">

            <div className="device-icon">
              <Monitor size={26} />
            </div>

            <div>
              <h2>{device.name}</h2>
              <p>{device.host} · Service Monitoring</p>
            </div>

          </div>

          <button
            type="button"
            className="icon-button"
            aria-label="Close service details"
            onClick={onClose}
          >
            <X size={22} />
          </button>

        </div>

        <div className={`sd-condition sd-${tone}`}>
          <span className="sd-condition-dot" />
          {condition}
        </div>

        {unavailable && (
          <div className="sd-notice">
            <WifiOff size={19} />

            <div>
              <strong>Current service readings unavailable</strong>

              <p>
                The monitoring connection is unavailable.
                This does not confirm that the services have stopped.
              </p>
            </div>
          </div>
        )}

        <div className="detail-grid">

          <div className="detail-card">

            <div className="detail-label">
              <span>Expected Services</span>
              <Server size={18} />
            </div>

            <strong>{device.total}</strong>
            <small>Configured service instances</small>

          </div>

          <div className="detail-card">

            <div className="detail-label">
              <span>Active Services</span>
              <CircleCheck size={18} />
            </div>

            <strong className={
              unavailable ? "" : "sd-active-value"
            }>
              {unavailable ? "—" : device.active}
            </strong>

            <small>
              {unavailable
                ? "Current readings unavailable"
                : `${device.active} of ${device.total} expected`}
            </small>

          </div>

        </div>

        {!unavailable && device.attention > 0 && (
          <div className="sd-notice">
            <CircleAlert size={19} />

            <div>
              <strong>
                {device.attention} expected services need attention
              </strong>

              <p>
                Review services that are not confirmed active.
              </p>
            </div>
          </div>
        )}

        <div className="detail-section">

          <div className="drawer-section-heading">
            <h3>System Services</h3>

            <span className="drawer-service-summary">
              {unavailable
                ? "Unavailable"
                : `${device.active}/${device.total} active`}
            </span>
          </div>

          {device.total > 0 && (
            <div className="sd-verification-note">

              <ShieldCheck size={16} />

              <span>
                {pending === 0
                  ? "All installed service definitions verified"
                  : `${pending} of ${device.total} service definitions pending verification`}
              </span>

            </div>
          )}

          {device.services.map(service => (
            <ServiceRow
              key={service.service_name}
              service={service}
            />
          ))}

          {!device.services.length && (
            <p className="muted">
              No expected services configured.
            </p>
          )}

        </div>

        {device.other.length > 0 && (
          <div className="detail-section">

            <div className="drawer-section-heading">

              <h3>Other Reported Services</h3>

              <span className="drawer-service-summary">
                {device.other.length} reported
              </span>

            </div>

            <p className="sd-other-note">
              These services are not included in the expected
              configuration. Their requirements have not been verified.
            </p>

            {device.other.map(service => (
              <ServiceRow
                key={service.service_name}
                service={service}
                expected={false}
              />
            ))}

          </div>
        )}

        <div className="modal-footer">

          Systemd service state does not confirm end-to-end
          application functionality. Verified descriptions are
          retrieved from installed service definitions.

        </div>

      </section>

    </dialog>
  );
}
