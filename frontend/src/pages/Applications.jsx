import {
  useEffect,
  useState
} from "react";

import {
  Globe,
  CircleCheck,
  CircleX,
  Clock,
  Wrench,
  Activity,
  Search,
  RefreshCw,
  ChevronRight
} from "lucide-react";

import { monitoringApi } from "../services/api";
import ApplicationDetails from "../components/ApplicationDetails";

import "../styles/signature-infrastructure.css";
import "../styles/signature-applications.css";

const STATUS = {
  up: ["Online", "green"],
  down: ["Down", "red"],
  pending: ["Pending", "yellow"],
  maintenance: ["Maintenance", "blue"],
  unknown: ["Unknown", "neutral"],
  unavailable: ["Unavailable", "yellow"]
};

const PRIORITY = {
  down: 0,
  pending: 1,
  unknown: 2,
  unavailable: 2,
  maintenance: 3,
  up: 4
};

const REFRESH_MS = 15000;
const STALE_MS = 45000;

function EndpointStatus({ value }) {

  const [label, tone] =
    STATUS[value] || STATUS.unknown;

  return (
    <span className={`am-status am-${tone}`}>
      <i />
      {label}
    </span>
  );
}

function responseLabel(value) {

  if (!Number.isFinite(value) || value < 0) {
    return "—";
  }

  return `${Number(value.toFixed(2))} ms`;
}

export default function Applications() {

  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {

    const timer = setInterval(
      () => setNow(Date.now()),
      1000
    );

    return () => clearInterval(timer);

  }, []);

  useEffect(() => {

    let active = true;
    let pending = false;
    let controller;

    async function load() {

      if (pending) return;

      pending = true;
      controller = new AbortController();

      setRefreshing(true);

      const timeout = setTimeout(
        () => controller.abort(),
        15000
      );

      try {

        const result =
          await monitoringApi.getApplications({
            signal: controller.signal,
            cache: "no-store"
          });

        if (!active) return;

        if (
          result.connected !== true ||
          !Array.isArray(result.applications) ||
          !Number.isFinite(Date.parse(result.timestamp))
        ) {
          throw new Error("Invalid monitoring response");
        }

        setData(result);
        setNow(Date.now());
        setError("");

      } catch (err) {

        if (!active) return;

        setError(
          err.name === "AbortError"
            ? "Monitoring request timed out"
            : err.message
        );

      } finally {

        clearTimeout(timeout);
        pending = false;

        if (active) {
          setLoading(false);
          setRefreshing(false);
        }

      }
    }

    void load();

    const timer = setInterval(
      () => void load(),
      REFRESH_MS
    );

    return () => {
      active = false;
      clearInterval(timer);
      controller?.abort();
    };

  }, [refreshKey]);

  const timestamp =
    Date.parse(data?.timestamp || "");

  const stale =
    Boolean(data) &&
    (
      !Number.isFinite(timestamp) ||
      now - timestamp > STALE_MS
    );

  const available =
    data?.connected === true &&
    !error &&
    !stale;

  const applications = (data?.applications || [])
    .map(app => ({
      ...app,
      displayStatus: available
        ? STATUS[app.status]
          ? app.status
          : "unknown"
        : "unavailable"
    }))
    .sort((a, b) =>
      PRIORITY[a.displayStatus] -
      PRIORITY[b.displayStatus] ||
      a.name.localeCompare(b.name)
    );

  const counts = {
    all: applications.length,

    up: applications.filter(
      a => a.displayStatus === "up"
    ).length,

    down: applications.filter(
      a => a.displayStatus === "down"
    ).length,

    maintenance: applications.filter(
      a => a.displayStatus === "maintenance"
    ).length,

    other: applications.filter(
      a => ["pending", "unknown", "unavailable"]
        .includes(a.displayStatus)
    ).length
  };

  const keyword = search.trim().toLowerCase();

  const filtered = applications.filter(app => {

    const matchesSearch = [
      app.name,
      app.type
    ].some(value =>
      String(value || "")
        .toLowerCase()
        .includes(keyword)
    );

    const matchesFilter =
      filter === "all" ||
      app.displayStatus === filter ||
      (
        filter === "other" &&
        ["pending", "unknown", "unavailable"]
          .includes(app.displayStatus)
      );

    return matchesSearch && matchesFilter;

  });

  const selectedApplication =
    applications.find(app => app.id === selectedId) ||
    null;

  const cards = [
    [
      "Monitored endpoints",
      counts.all,
      Globe,
      "neutral",
      "Registered endpoint checks"
    ],
    [
      "Online",
      counts.up,
      CircleCheck,
      "green",
      "Endpoints reporting up"
    ],
    [
      "Down",
      counts.down,
      CircleX,
      counts.down ? "red" : "neutral",
      "Endpoints reporting down"
    ],
    [
      "Pending / Unknown",
      counts.other,
      Clock,
      counts.other ? "yellow" : "neutral",
      "State not confirmed"
    ],
    [
      "Maintenance",
      counts.maintenance,
      Wrench,
      counts.maintenance ? "blue" : "neutral",
      "Maintenance status"
    ],
    [
      "Avg. response",
      responseLabel(data?.summary?.average_response_ms),
      Activity,
      "neutral",
      "Online endpoint response"
    ]
  ];

  return (
    <div className="signature-infrastructure signature-applications">

      {(!available && !loading) && (

        <div className="am-warning" role="status">

          <CircleX size={18} />

          <div>
            <strong>Application monitoring unavailable</strong>

            <p>
              {stale
                ? "The last retrieved data is stale."
                : "Unable to confirm current endpoint states."}
              {" "}
              Previous statuses are not shown as live readings.
            </p>
          </div>

        </div>
      )}

      <div className="device-kpi-grid">

        {cards.map(([label, value, Icon, tone, description]) => (

          <div className="device-kpi" key={label}>

            <div className="device-kpi-top">
              <span>{label}</span>
              <Icon size={18} />
            </div>

            <strong className={`device-kpi-value am-${tone}`}>
              {available ? value : "—"}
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
            <h2>Monitored applications</h2>

            <div className="am-source-line">

              <span className={`am-status ${
                available ? "am-green" : "am-neutral"
              }`}>
                <i />

                {available
                  ? "Uptime Kuma connected"
                  : loading
                    ? "Connecting"
                    : "Monitoring unavailable"}
              </span>

            </div>
          </div>

          <button
            type="button"
            className="secondary-button"
            disabled={refreshing}
            onClick={() =>
              setRefreshKey(value => value + 1)
            }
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
              aria-label="Search applications"
              placeholder="Search applications..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

        </div>

        <div className="device-filter-list">

          {[
            ["All", "all"],
            ["Online", "up"],
            ["Down", "down"],
            ["Maintenance", "maintenance"],
            ["Other", "other"]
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

              <span>
                {available ? counts[key] : "—"}
              </span>
            </button>

          ))}

        </div>

        <div className="infra-table-scroll">

          <table className="infra-table am-table">

            <thead>
              <tr>
                <th>Application</th>
                <th>Monitor type</th>
                <th>Endpoint status</th>
                <th>Response time</th>
                <th aria-label="Details" />
              </tr>
            </thead>

            <tbody>

              {filtered.map(app => (

                <tr
                  key={app.id}
                  className={`am-clickable-row ${
                    app.displayStatus === "down"
                      ? "infra-row-offline"
                      : ["pending", "unknown", "unavailable"]
                        .includes(app.displayStatus)
                        ? "infra-row-warning"
                        : ""
                  }`}
                  onClick={() => setSelectedId(app.id)}
                >

                  <td>

                    <button
                      type="button"
                      className="am-application-button"
                      aria-haspopup="dialog"
                      onClick={e => {
                        e.stopPropagation();
                        setSelectedId(app.id);
                      }}
                    >

                      <div className="device-icon">
                        <Globe size={18} />
                      </div>

                      <strong>{app.name}</strong>

                    </button>

                  </td>

                  <td className="am-monitor-type">
                    {app.type?.toUpperCase() || "—"}
                  </td>

                  <td>
                    <EndpointStatus value={app.displayStatus} />
                  </td>

                  <td className="am-response">
                    {app.displayStatus === "up"
                      ? responseLabel(app.response_ms)
                      : "—"}
                  </td>

                  <td>
                    <button
                      type="button"
                      className="am-details-button"
                      aria-label={`View ${app.name} details`}
                      aria-haspopup="dialog"
                      onClick={e => {
                        e.stopPropagation();
                        setSelectedId(app.id);
                      }}
                    >
                      <ChevronRight size={17} />
                    </button>
                  </td>

                </tr>

              ))}

              {!filtered.length && (
                <tr>
                  <td colSpan={5} className="empty-state">

                    {loading
                      ? "Loading application monitoring..."
                      : !data && !available
                        ? "Application data unavailable"
                        : "No matching applications"}

                  </td>
                </tr>
              )}

            </tbody>

          </table>

        </div>

        <div className="table-footer">
          Showing {filtered.length} of {applications.length}
          {" "} {available ? "applications" : "last known applications"}
        </div>

      </section>

      <ApplicationDetails
        application={selectedApplication}
        available={available}
        timestamp={data?.timestamp}
        onClose={() => setSelectedId(null)}
      />

      <div className="collection-footer am-footer">

        <Activity size={15} />

        <span>
          Last retrieved:{" "}

          {data?.timestamp
            ? new Date(data.timestamp).toLocaleString("en-MY", {
                timeZone: "Asia/Kuala_Lumpur"
              })
            : "—"}

          {" · Auto refresh every 15 seconds"}
        </span>

      </div>

    </div>
  );
}
