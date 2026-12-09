import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";

import {
  useEffect,
  useRef,
  useState
} from "react";

import {
  Monitor,
  Wifi,
  WifiOff,
  Globe,
  CircleAlert,
  TriangleAlert,
  ArrowLeft,
  Activity
} from "lucide-react";

import AppearanceControls from "../components/AppearanceControls";
import NotificationSoundControls from "../components/NotificationSoundControls";

import "../styles/signature-tv.css";

function fresh(timestamp, now, limit) {

  const age = now - new Date(timestamp).getTime();

  return Boolean(timestamp) &&
    Number.isFinite(age) &&
    age >= -5000 &&
    age < limit;
}

function formatTime(value) {

  if (!value) return "Unavailable";

  return new Date(value).toLocaleTimeString(
    "en-MY",
    {
      timeZone: "Asia/Kuala_Lumpur",
      hour12: false
    }
  );
}

function formatTimelineTime(value, now) {

  const date = new Date(value);

  if (!value || !Number.isFinite(date.getTime())) {
    return "—";
  }

  const options = {
    timeZone: "Asia/Kuala_Lumpur"
  };

  const eventDate = date.toLocaleDateString(
    "en-CA", options
  );

  const today = new Date(now).toLocaleDateString(
    "en-CA", options
  );

  const time = formatTime(value);

  return eventDate === today
    ? time
    : date.toLocaleDateString("en-MY", {
        ...options,
        day: "2-digit",
        month: "short",
        ...(date.getFullYear() !== new Date(now).getFullYear()
          ? { year: "numeric" }
          : {})
      }) + " " + time.slice(0, 5);
}

function duration(start, end) {

  const minutes = Math.floor(
    (Date.parse(end) - Date.parse(start)) / 60000
  );

  if (!Number.isFinite(minutes) || minutes < 0) {
    return "—";
  }

  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes % 1440 / 60);

  return [
    days ? `${days}d` : "",
    hours ? `${hours}h` : "",
    `${minutes % 60}m`
  ].filter(Boolean).join(" ");
}

function useTVEndpoint(endpoint, interval) {

  const [result, setResult] = useState(null);

  useEffect(() => {

    let active = true;
    let running = false;
    let controller;

    async function load() {

      if (running) return;

      running = true;
      controller = new AbortController();

      const timeout = setTimeout(
        () => controller.abort(),
        10000
      );

      try {

        const response = await fetch(endpoint, {
          cache: "no-store",
          signal: controller.signal
        });

        if (!response.ok) {
          throw new Error("Monitoring unavailable");
        }

        const data = await response.json();

        if (active) setResult(data);

      } catch {

        if (active) setResult(null);

      } finally {

        clearTimeout(timeout);
        running = false;
      }
    }

    void load();

    const timer = setInterval(
      () => void load(),
      interval
    );

    return () => {

      active = false;
      clearInterval(timer);
      controller?.abort();
    };

  }, [endpoint, interval]);

  return result;
}

function AvailabilityBar({
  title,
  total,
  segments,
  available
}) {
  const valid =
    available &&
    Number.isFinite(total) &&
    total > 0 &&
    segments.every(s =>
      Number.isFinite(s.value) &&
      s.value >= 0
    ) &&
    segments.reduce(
      (sum, s) => sum + s.value, 0
    ) === total;

  const percentage = valid
    ? segments[0].value / total * 100
    : null;

  return (
    <article className="tv-availability">
      <div className="tv-availability-heading">
        <h2>{title}</h2>
        <strong className="tv-mono">
          {percentage == null
            ? "—"
            : `${percentage.toFixed(
                percentage === 100 ? 0 : 1
              )}%`}
        </strong>
      </div>

      <div className="tv-availability-track">
        {valid && segments.map(segment => (
          <div
            key={segment.label}
            className={`tv-segment-${segment.tone}`}
            style={{
              width: `${segment.value / total * 100}%`
            }}
          />
        ))}
      </div>

      <div className="tv-availability-legend">
        {segments.map(segment => (
          <span key={segment.label}>
            <i className={`tv-segment-${segment.tone}`}/>
            {valid ? segment.value : "—"} {segment.label}
          </span>
        ))}
      </div>
    </article>
  );
}

function RotatingRecords({
  records,
  renderRecord,
  available,
  emptyMessage,
  autoRotate = true,
  prioritizeCritical = false
}) {

  const containerRef = useRef(null);

  const [capacity, setCapacity] = useState(3);
  const [rotation, setRotation] = useState(0);
  const [availableHeight, setAvailableHeight] = useState(0);

  useEffect(() => {

    const container = containerRef.current;

    if (!container) return;

    function measure() {

      const rowHeight = parseFloat(
        getComputedStyle(container)
          .getPropertyValue("--tv-row-height")
      );

      setAvailableHeight(container.clientHeight);

      if (rowHeight > 0) {
        setCapacity(Math.max(
          1,
          Math.floor(container.clientHeight / rowHeight)
        ));
      }
    }

    const observer = new ResizeObserver(measure);

    observer.observe(container);
    measure();

    return () => observer.disconnect();

  }, []);

  useEffect(() => {

    if (!autoRotate) return;

    const timer = setInterval(() => {

      setRotation(value => value + 1);

    }, 12000);

    return () => clearInterval(timer);

  }, [autoRotate]);

  const urgent = prioritizeCritical
    ? records.filter(r =>
        r.confirmed === true &&
        r.severity === "critical"
      )
    : [];

  const remaining = prioritizeCritical
    ? records.filter(r =>
        !(r.confirmed === true &&
          r.severity === "critical")
      )
    : records;

  const pinned =
    urgent.length < capacity
      ? urgent
      : [];

  const rotating =
    urgent.length >= capacity
      ? urgent
      : remaining;

  const slots = Math.max(
    1, capacity - pinned.length
  );

  const pages = Math.max(
    1,
    Math.ceil(rotating.length / slots)
  );

  const currentPage =
    autoRotate ? rotation % pages : 0;

  const visible = [
    ...pinned,
    ...rotating.slice(
      currentPage * slots,
      (currentPage + 1) * slots
    )
  ];

  const hiddenNonCritical =
    prioritizeCritical &&
    urgent.length >= capacity
      ? remaining.length
      : 0;

  return (
    <>
      <div
        ref={containerRef}
        className="tv-records"
        style={{
          "--tv-distributed-height":
            visible.length && availableHeight > 0
              ? `${availableHeight / visible.length}px`
              : undefined
        }}
      >

        {!available
          ? <div className="tv-empty">
              Monitoring data unavailable
            </div>
          : visible.length
            ? visible.map(renderRecord)
            : <div className="tv-empty">
                {emptyMessage}
              </div>}

      </div>

      <div className="tv-record-footer">

        {available
          ? autoRotate
            ? `${records.length} records`
            : `Latest ${visible.length} events`
          : "Awaiting fresh data"}

        {available && hiddenNonCritical > 0 && (
          <span>{hiddenNonCritical} other issues not shown</span>
        )}

        {available && autoRotate && pages > 1 && (
          <span>
            Page {currentPage + 1}/{pages} · Auto rotation
          </span>
        )}

      </div>
    </>
  );
}

export default function TVMonitoring({
  summary,
  devices,
  notifications,
  lastUpdated,
  error,
  theme,
  onToggleTheme,
  notificationSound,
  onExit
}) {

  const [now, setNow] = useState(Date.now);

  const applicationData = useTVEndpoint(
    "/api/applications",
    15000
  );

  const incidentData = useTVEndpoint(
    "/api/incidents",
    5000
  );

  useEffect(() => {

    const timer = setInterval(
      () => setNow(Date.now()),
      1000
    );

    return () => clearInterval(timer);

  }, []);

  const dashboardReady =
    !error &&
    fresh(lastUpdated, now, 20000);

  const hardwareReady =
    dashboardReady &&
    Boolean(summary) &&
    fresh(summary.last_collection, now, 180000);

  const applicationsReady =
    applicationData?.connected === true &&
    fresh(applicationData.timestamp, now, 45000) &&
    Boolean(applicationData.summary);

  const incidentsReady =
    incidentData?.mode === "production-incidents" &&
    Array.isArray(incidentData.incidents) &&
    fresh(incidentData.timestamp, now, 20000);

  const coverage = incidentData?.coverage;

  const fullCoverage =
    incidentsReady &&
    Number.isInteger(coverage?.configured_devices) &&
    coverage.fresh_devices ===
      coverage.configured_devices &&
    coverage.application_monitoring_available === true;

  const allReady =
    hardwareReady &&
    applicationsReady &&
    fullCoverage;

  const apps = applicationData?.summary;

  const active = incidentsReady
    ? incidentData.incidents.filter(i => {

        if (!i.confirmed) return false;

        if (i.source === "hardware") {
          return hardwareReady;
        }

        if (i.source === "application") {
          return applicationsReady;
        }

        return true;
      })
    : [];

  const critical = active.filter(
    i => i.severity === "critical"
  );

  const warnings = active.filter(
    i => i.severity === "warning"
  );

  const lastKnown = incidentsReady
    ? incidentData.incidents.length - active.length
    : null;

  const recent = [...notifications]
    .sort((a, b) =>
      Date.parse(b.timestamp) -
      Date.parse(a.timestamp)
    )
    .slice(0, 12);

  const hasAttention =
    critical.length > 0 ||
    warnings.length > 0 ||
    (lastKnown ?? 0) > 0 ||
    Boolean(hardwareReady && (
      summary.unreachable ||
      summary.unstable ||
      devices.some(d => d.health !== "healthy")
    )) ||
    Boolean(applicationsReady && (
      apps.up !== apps.total ||
      apps.total === 0
    ));

  const cards = [
    [
      "Monitored devices",
      hardwareReady ? summary.total : null,
      Monitor,
      "neutral"
    ],
    [
      "Connected",
      hardwareReady ? summary.online : null,
      Wifi,
      "green"
    ],
    [
      "Unreachable",
      hardwareReady ? summary.unreachable : null,
      WifiOff,
      "red"
    ],
    [
      "Applications up",
      applicationsReady
        ? `${apps.up}/${apps.total}`
        : null,
      Globe,
      applicationsReady && apps.up === apps.total
        ? "green"
        : "neutral"
    ],
    [
      "Critical incidents",
      allReady ? critical.length : null,
      CircleAlert,
      "red"
    ],
    [
      "Warning incidents",
      allReady ? warnings.length : null,
      TriangleAlert,
      "yellow"
    ]
  ];

  const unverified = incidentsReady
    ? incidentData.incidents.filter(
        i => !active.some(a => a.id === i.id)
      ).map(i => ({
        ...i,
        confirmed: false
      }))
    : [];

  const orderedIncidents = [
    ...critical,
    ...warnings,
    ...unverified
  ];

  function renderIncident(record) {
    return (
      <div
        key={record.id}
        className={`tv-record tv-incident-row tv-record-${
          record.confirmed ? record.severity : "unverified"
        }`}
      >
        <strong title={record.name}>
          {record.name}
        </strong>

        <span title={record.message}>
          {record.message}
        </span>

        <span className={`tv-${
          !record.confirmed
            ? "unverified"
            : record.severity === "critical"
              ? "red"
              : "yellow"
        }`}>
          {!record.confirmed
            ? "Last known"
            : record.severity === "critical"
              ? "Critical"
              : "Warning"}
        </span>

        <span className="tv-mono tv-duration">
          {record.confirmed
            ? `${record.start_verified ? "" : "≥"}${duration(
                record.first_detected_at,
                record.last_observed_at
              )}`
            : "—"}
        </span>
      </div>
    );
  }

  return (
    <div className="tv-monitoring">

      <header className="tv-header">

        <div className="tv-brand">

          <img
            src="/branding/sugihara-logo.png"
            alt="Sugihara"
          />

          <div>
            <h1>SUGIHARA</h1>
            <p>NETWORK OPERATIONS CENTRE</p>
          </div>

        </div>

        <div className="tv-header-right">

          <div className="tv-clock">
            <strong>{formatTime(now)}</strong>
            <small>
              {new Date(now).toLocaleDateString(
                "en-MY",
                {
                  timeZone: "Asia/Kuala_Lumpur",
                  day: "2-digit",
                  month: "short",
                  year: "numeric"
                }
              )} · MYT
            </small>
          </div>

          <AppearanceControls
            theme={theme}
            onToggleTheme={onToggleTheme}
          />

          <NotificationSoundControls
            sound={notificationSound}
          />

          <button
            type="button"
            className="icon-button"
            onClick={onExit}
            title="Return to Overview"
            aria-label="Exit TV Mode"
          >
            <ArrowLeft size={22}/>
          </button>

        </div>

      </header>

      <div className="tv-status-strip">

        <div className={`tv-status-message tv-${
          !allReady || hasAttention
            ? "yellow"
            : "green"
        }`}>

          <Activity size={20}/>

          <strong>
            {!allReady
              ? "Monitoring data incomplete"
              : hasAttention
                ? "Systems require attention"
                : "All monitored systems operational"}
          </strong>

        </div>

        <span className={`tv-live-indicator tv-${
          dashboardReady ? "green" : "red"
        }`}>
          <i/>
          {dashboardReady
            ? "Monitoring connected"
            : "Connection unavailable"}
        </span>

      </div>

      <section className="tv-kpi-grid">

        {cards.map(([label, value, , tone]) => (

          <div className="tv-kpi" key={label}>

            <div className="tv-kpi-label">
              <span>{label}</span>

            </div>

            <strong className={`tv-${
              value === 0 || value == null || tone === "green"
                ? "neutral"
                : tone
            }`}>
              {value ?? "—"}
            </strong>

          </div>

        ))}

      </section>

      <section className="tv-summary-grid">

        <AvailabilityBar
          title="Infrastructure connectivity"
          total={summary?.total}
          available={hardwareReady}
          segments={[
            {
              label: "online",
              value: summary?.online,
              tone: "green"
            },
            {
              label: "unstable",
              value: summary?.unstable,
              tone: "yellow"
            },
            {
              label: "unreachable",
              value: summary?.unreachable,
              tone: "red"
            }
          ]}
        />

        <AvailabilityBar
          title="Application availability"
          total={apps?.total}
          available={applicationsReady}
          segments={[
            {
              label: "online",
              value: apps?.up,
              tone: "green"
            },
            {
              label: "down",
              value: apps?.down,
              tone: "red"
            },
            {
              label: "other",
              value: apps
                ? apps.total - apps.up - apps.down
                : null,
              tone: "muted"
            }
          ]}
        />

      </section>

      <section className="tv-bottom-grid">

        <article className="tv-panel tv-incident-panel">

          <div className="tv-list-heading">
            <h2>Active incidents</h2>

            <span className="tv-panel-description">
              {incidentsReady
                ? `${active.length} confirmed · ${lastKnown} last known`
                : "Data unavailable"}
            </span>
          </div>

          <div className="tv-table-heading">
            <span>Device / application</span>
            <span>Current condition</span>
            <span>Severity</span>
            <span>Tracked</span>
          </div>

          <RotatingRecords
            prioritizeCritical={true}
            records={orderedIncidents}
            renderRecord={renderIncident}
            available={incidentsReady}
            emptyMessage={allReady
              ? "No confirmed active incidents"
              : "Incident coverage incomplete"}
          />

        </article>

        <article className="tv-panel tv-event-panel">

          <div className="tv-list-heading">
            <h2>Event timeline</h2>
            <span className="tv-panel-description">
              LATEST
            </span>
          </div>

          <RotatingRecords
            autoRotate={false}
            records={recent}
            available={dashboardReady}
            emptyMessage="No recent notifications"
            renderRecord={record => (
              <div
                className={`tv-record tv-event-row tv-record-${record.type}`}
                key={record.id}
              >
                <i className="tv-event-dot"/>

                <div className="tv-record-content">
                  <strong title={record.device_name}>
                    {record.device_name}
                  </strong>

                  <small title={record.message}>
                    {record.message}
                  </small>
                </div>

                <time className="tv-mono tv-event-time">
                  {formatTimelineTime(record.timestamp, now)}
                </time>
              </div>
            )}
          />

        </article>

      </section>

      <footer className="tv-footer">

        <span>
          <i className={`tv-segment-${
            fullCoverage ? "green" : "yellow"
          }`}/>

          {incidentsReady
            ? `${coverage?.fresh_devices ?? "—"}/${coverage?.configured_devices ?? "—"} snapshots`
            : "Coverage unavailable"}
        </span>

        <span>
          Incident engine: {incidentsReady
            ? "Connected"
            : "Unavailable"}
        </span>

        <span className="tv-mono">
          Last check {hardwareReady
            ? formatTime(summary.last_collection)
            : "—"} MYT
        </span>

        <span>
          {notificationSound.settings.enabled &&
           notificationSound.audioReady
            ? "Sound enabled"
            : "Sound inactive"}
        </span>

        <span className="tv-footer-brand">
          DIGITAL TRANSFORMATION UNIT
        </span>

      </footer>

    </div>
  );
}
