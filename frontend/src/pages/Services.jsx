import { useState } from "react";

import {
  Server,
  Monitor,
  CircleCheck,
  CircleAlert,
  WifiOff,
  Search,
  ChevronRight
} from "lucide-react";

import catalogue from "../data/serviceCatalogue.json";
import ServiceDetails from "../components/ServiceDetails";

import {
  buildServiceMonitoring
} from "../services/serviceMonitoring";

import "../styles/signature-infrastructure.css";
import "../styles/signature-services.css";

function Condition({ value }) {

  const states = {
    active: ["All expected active", "green"],
    attention: ["Needs attention", "yellow"],
    unavailable: ["Unavailable", "yellow"],
    unconfigured: ["Not configured", "neutral"]
  };

  const [label, tone] = states[value];

  return (
    <span className={`sm-status infra-${tone}`}>
      <i />
      {label}
    </span>
  );
}

export default function Services({ devices = [] }) {

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);

  const { rows, summary } =
    buildServiceMonitoring(devices, catalogue);

  const selectedDevice = rows.find(
    row => row.id === selectedId
  ) || null;

  const keyword = search.trim().toLowerCase();

  const counts = {
    all: rows.length,
    active: rows.filter(r => r.condition === "active").length,
    attention: rows.filter(r => r.condition === "attention").length,
    unavailable: rows.filter(r => r.condition === "unavailable").length,
    unconfigured: rows.filter(r => r.condition === "unconfigured").length
  };

  const filtered = rows.filter(row => {

    const matchesSearch = [
      row.name,
      row.host,
      ...row.services.map(s => s.service_name),
      ...row.services.map(s => s.description),
      ...row.other.map(s => s.service_name)
    ].some(value =>
      String(value || "").toLowerCase().includes(keyword)
    );

    return matchesSearch &&
      (filter === "all" || row.condition === filter);
  });

  const cards = [
    [
      "Expected services", summary.expected,
      Server, "neutral",
      `Across ${summary.devices} devices`
    ],
    [
      "Active services", summary.active,
      CircleCheck, "green",
      "Configured services running"
    ],
    [
      "Needs attention", summary.attention,
      CircleAlert, summary.attention ? "yellow" : "neutral",
      "Expected services not confirmed active"
    ],
    [
      "Unavailable", summary.unavailable,
      WifiOff, summary.unavailable ? "yellow" : "neutral",
      "Current readings unavailable"
    ]
  ];

  return (
    <div className="signature-infrastructure signature-services">

      <div className="device-kpi-grid sm-kpi-grid">

        {cards.map(([label, value, Icon, tone, description]) => (
          <div className="device-kpi" key={label}>
            <div className="device-kpi-top">
              <span>{label}</span>
              <Icon size={18} />
            </div>

            <strong className={`device-kpi-value infra-${tone}`}>
              {value}
            </strong>

            <small className="device-kpi-description">
              {description}
            </small>
          </div>
        ))}

      </div>

      <section className="dashboard-panel infra-panel">

        <div className="panel-header">
          <div>
            <h2>Infrastructure services</h2>
            <p>Configured system service availability</p>
          </div>

          <span className="sm-device-count">
            {counts.active + counts.attention} of {rows.length} devices with configured service readings
          </span>
        </div>

        <div className="table-toolbar">
          <div className="search-box">
            <Search size={17} />

            <input
              type="search"
              aria-label="Search device or service"
              placeholder="Search device or service..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        <div className="device-filter-list">

          {[
            ["All", "all"],
            ["Active", "active"],
            ["Attention", "attention"],
            ["Unavailable", "unavailable"],
            ...(counts.unconfigured
              ? [["Not configured", "unconfigured"]]
              : [])
          ].map(([label, key]) => (

            <button
              key={key}
              type="button"
              className={`device-filter ${
                filter === key ? "active" : ""
              }`}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {label}
              <span>{counts[key]}</span>
            </button>
          ))}

        </div>

        <div className="infra-table-scroll">

          <table className="infra-table sm-table">

            <thead>
              <tr>
                <th>Device</th>
                <th>Expected services</th>
                <th>Service condition</th>
                <th aria-label="Details" />
              </tr>
            </thead>

            {filtered.map(row => {


              return (
                <tbody key={row.id}>

                  <tr
                    className={`sm-clickable-row ${
                      row.condition === "attention"
                        ? "infra-row-warning"
                        : row.condition === "unavailable"
                          ? "sm-unavailable-row"
                          : ""
                    }`}
                    onClick={() => setSelectedId(row.id)}
                  >

                    <td>

                      <button
                        type="button"
                        className="sm-device-button"
                        aria-haspopup="dialog"
                        onClick={e => {
                          e.stopPropagation();
                          setSelectedId(row.id);
                        }}
                      >
                        <div className="device-icon">
                          <Monitor size={18} />
                        </div>

                        <div>
                          <strong>{row.name}</strong>
                          <small>{row.host}</small>
                        </div>
                      </button>

                    </td>

                    <td>
                      <div className="sm-service-count">

                        <strong>
                          {row.condition === "unavailable"
                            ? "—"
                            : row.active}
                          {" / "}
                          {row.total}
                        </strong>

                        {row.total > 0 &&
                          row.condition !== "unavailable" && (

                          <div className={`sm-progress ${
                            row.attention > 0
                              ? "sm-progress-attention" : ""
                          }`}>
                            <div
                              style={{
                                width: `${row.active / row.total * 100}%`
                              }}
                            />
                          </div>
                        )}

                      </div>
                    </td>

                    <td>
                      <Condition value={row.condition} />
                    </td>

                    <td>
                      <button
                        type="button"
                        className="sm-expand-button"
                        aria-haspopup="dialog"
                        aria-label={`View ${row.name} service details`}
                        onClick={e => {
                          e.stopPropagation();
                          setSelectedId(row.id);
                        }}
                      >
                        <ChevronRight size={17} />
                      </button>
                    </td>

                  </tr>

                </tbody>
              );
            })}

            {!filtered.length && (
              <tbody>
                <tr>
                  <td colSpan={4} className="empty-state">
                    No matching devices
                  </td>
                </tr>
              </tbody>
            )}

          </table>
        </div>

        <div className="table-footer">
          Showing {filtered.length} of {rows.length} devices
        </div>

      </section>

      <ServiceDetails
        device={selectedDevice}
        onClose={() => setSelectedId(null)}
      />

      <div className="collection-footer">
        Service status indicates systemd runtime state,
        not end-to-end application functionality.
      </div>

    </div>
  );
}
