import { useEffect, useState } from "react";

import {
  Activity,
  Cpu,
  MemoryStick,
  HardDrive,
  Thermometer,
  RefreshCw
} from "lucide-react";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine
} from "recharts";

import { monitoringApi } from "../services/api";

import "../styles/history.css";
import "../styles/signature-history.css";

import {
  calculateHistoryCoverage,
  formatHistoryDuration
} from "../services/historyCoverage";

import {
  prepareHistoryData
} from "../services/historyData";

const RANGES = [
  ["1h", "1H"],
  ["6h", "6H"],
  ["24h", "24H"],
  ["7d", "7D"],
  ["30d", "30D"],
  ["90d", "90D"],
  ["1y", "1Y"]
];

const METRICS = [
  {
    key: "cpu_percent",
    label: "CPU Usage",
    unit: "%",
    color: "var(--hm-cpu)",
    icon: Cpu,
    warning: 80,
    critical: 95
  },
  {
    key: "ram_percent",
    label: "RAM Usage",
    unit: "%",
    color: "var(--hm-ram)",
    icon: MemoryStick,
    warning: 80,
    critical: 95
  },
  {
    key: "disk_percent",
    label: "Storage Usage",
    unit: "%",
    color: "var(--hm-storage)",
    icon: HardDrive,
    warning: 80,
    critical: 90
  },
  {
    key: "temperature_c",
    label: "Temperature",
    unit: "°C",
    color: "var(--hm-temperature)",
    icon: Thermometer,
    warning: 70,
    critical: 80
  }
];

function formatValue(value, unit = "") {
  return Number.isFinite(value)
    ? `${value.toFixed(1)}${unit}`
    : "—";
}

function formatTime(value, range) {
  const options = {
    timeZone: "Asia/Kuala_Lumpur",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  };

  if (!["1h", "6h", "24h"].includes(range)) {
    options.day = "2-digit";
    options.month = "short";
  }

  return new Date(value).toLocaleString(
    "en-MY",
    options
  );
}

function MetricChart({
  metric,
  data,
  range,
  resolution
}) {
  const Icon = metric.icon;

  const values = data
    .map(row => row[metric.key])
    .filter(Number.isFinite);

  const latestRecord = data.at(-1);

  const latest = latestRecord?.[metric.key];

  const minKey = {
    cpu_percent: "cpu_min",
    ram_percent: "ram_min",
    disk_percent: "disk_min",
    temperature_c: "temperature_min"
  }[metric.key];

  const maxKey = {
    cpu_percent: "cpu_max",
    ram_percent: "ram_max",
    disk_percent: "disk_max",
    temperature_c: "temperature_max"
  }[metric.key];

  const minimums = data
    .map(row => resolution === "hourly"
      ? row[minKey]
      : row[metric.key])
    .filter(Number.isFinite);

  const maximums = data
    .map(row => resolution === "hourly"
      ? row[maxKey]
      : row[metric.key])
    .filter(Number.isFinite);

  const minimum = minimums.length
    ? Math.min(...minimums)
    : null;

  const maximum = maximums.length
    ? Math.max(...maximums)
    : null;

  const average = values.length &&
    resolution === "raw"
    ? values.reduce((a, b) => a + b, 0) /
      values.length
    : null;

  return (
    <section className="history-chart-card">

      <div className="history-chart-header">
        <div>
          <p>{metric.label}</p>
          <h3>
            {formatValue(latest, metric.unit)}
          </h3>

          <small className="hm-reading-label">
            {resolution === "hourly"
              ? "Latest hourly average"
              : "Latest recorded sample"}
          </small>
        </div>

        <Icon
          size={23}
          style={{ color: metric.color }}
        />
      </div>

      <div className="history-chart-stats">
        <span>
          Min: {formatValue(minimum, metric.unit)}
        </span>

        {resolution === "raw" && (
          <span>
            Avg: {formatValue(average, metric.unit)}
          </span>
        )}

        <span>
          Max: {formatValue(maximum, metric.unit)}
        </span>
      </div>

      {values.length ? (
        <div className="history-chart-container">

          <ResponsiveContainer
            width="100%"
            height="100%"
            minWidth={0}
            debounce={100}
          >
            <AreaChart
              syncId="sgisb-device-history"
              syncMethod="value"
              data={data}
              margin={{
                top: 12,
                right: 12,
                left: 0,
                bottom: 5
              }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="var(--border)"
                strokeOpacity={0.2}
                vertical={false}
              />

              <XAxis
                dataKey="timestamp"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                tickFormatter={value =>
                  formatTime(value, range)
                }
                tick={{ fontSize: 12, fill: "var(--muted)" }}
                minTickGap={45}
              />

              <YAxis
                domain={[
                  0,
                  metric.unit === "°C"
                    ? dataMax => Math.max(100, dataMax)
                    : 100
                ]}
                width={52}
                tick={{ fontSize: 12, fill: "var(--muted)" }}
                unit={metric.unit}
              />

              <Tooltip
                contentStyle={{
                  backgroundColor: "var(--panel)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  color: "var(--text)"
                }}
                labelStyle={{
                  color: "var(--muted)"
                }}
                itemStyle={{
                  color: metric.color
                }}
                labelFormatter={value =>
                  new Date(value).toLocaleString(
                    "en-MY",
                    {
                      timeZone: "Asia/Kuala_Lumpur"
                    }
                  )
                }
                formatter={value => [
                  formatValue(value, metric.unit),
                  resolution === "hourly"
                    ? `Hourly average ${metric.label}`
                    : metric.label
                ]}
              />

              <ReferenceLine
                y={metric.warning}
                stroke="var(--yellow)"
                strokeDasharray="5 4"
              />

              <ReferenceLine
                y={metric.critical}
                stroke="var(--red)"
                strokeDasharray="5 4"
              />

              <Area
                type="linear"
                dataKey={metric.key}
                stroke={metric.color}
                strokeWidth={1.6}
                fill={metric.color}
                fillOpacity={0.09}
                connectNulls={false}
                isAnimationActive={false}
                dot={data.length <= 10}
              />

            </AreaChart>
          </ResponsiveContainer>

        </div>
      ) : (
        <div className="history-empty">
          No recorded metric values.
        </div>
      )}

    </section>
  );
}

function Availability({ data, resolution }) {
  let online = 0;
  let unstable = 0;
  let unreachable = 0;

  for (const point of data) {
    if (resolution === "hourly") {
      online += Number(point.online_count || 0);
      unstable += Number(point.unstable_count || 0);
      unreachable += Number(
        point.unreachable_count || 0
      );
    } else {
      if (point.status === "online") online++;
      if (point.status === "unstable") unstable++;
      if (point.status === "unreachable") unreachable++;
    }
  }

  const total = online + unstable + unreachable;

  const percentage = total
    ? online / total * 100
    : null;

  return (
    <section className="history-availability">

      <div className="history-chart-header">
        <div>
          <p>Recorded Monitoring Availability</p>
          <h3>{formatValue(percentage, "%")}</h3>
        </div>
        <Activity size={25} />
      </div>

      <div className="history-availability-bar">
        {total > 0 && (
          <>
            <div
              style={{
                width: `${online / total * 100}%`,
                background: "#16a34a"
              }}
            />

            <div
              style={{
                width: `${unstable / total * 100}%`,
                background: "#eab308"
              }}
            />

            <div
              style={{
                width: `${unreachable / total * 100}%`,
                background: "#f87171"
              }}
            />
          </>
        )}
      </div>

      <div className="history-availability-labels">
        <span>Online: {online}</span>
        <span>Unstable: {unstable}</span>
        <span>Unreachable: {unreachable}</span>
        <span>Total: {total}</span>
      </div>

      <small>
        Online share of recorded monitoring attempts.
        Missing records are excluded.
        Not continuous device uptime.
      </small>

    </section>
  );
}

export default function History({
  devices,
  initialDeviceId = ""
}) {
  const [selectedId, setSelectedId] =
    useState(initialDeviceId);
  const [range, setRange] = useState("24h");
  const [history, setHistory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const deviceId = devices.some(
    device => device.id === selectedId
  )
    ? selectedId
    : devices[0]?.id || "";

  useEffect(() => {
    if (!deviceId) return;

    let active = true;
    let pending = false;
    let controller;

    async function load(initial = false) {
      if (pending) return;

      pending = true;
      controller = new AbortController();

      if (initial) {
        setLoading(true);
        setHistory(null);
      }

      try {
        const result =
          await monitoringApi.getDeviceHistory(
            deviceId,
            range,
            {
              signal: controller.signal,
              cache: "no-store"
            }
          );

        if (!active) return;

        setHistory(result);
        setError("");

      } catch (err) {
        if (!active || err.name === "AbortError") {
          return;
        }

        setError(err.message);

      } finally {
        pending = false;

        if (active) {
          setLoading(false);
        }
      }
    }

    void load(true);

    const timer = setInterval(
      () => void load(),
      60000
    );

    return () => {
      active = false;
      clearInterval(timer);
      controller?.abort();
    };

  }, [deviceId, range, refreshKey]);

  const currentHistory =
    history?.device?.device_id === deviceId &&
    history?.range === range
      ? history
      : null;

  const prepared = prepareHistoryData(
    currentHistory?.data || [],
    currentHistory?.resolution
  );

  const data = prepared.records;

  const coverage = calculateHistoryCoverage(
    prepared.firstTimestamp,
    prepared.lastTimestamp,
    range,
    currentHistory?.resolution
  );

  function coverageTime(value) {
    return value == null
      ? "—"
      : new Date(value).toLocaleString("en-MY", {
          timeZone: "Asia/Kuala_Lumpur",
          day: "2-digit",
          month: "short",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false
        });
  }

  return (
    <div className="history-page">

      <div className="history-controls">

        <label className="history-device-select">
          <span>Monitored Device</span>

          <select
            value={deviceId}
            onChange={e =>
              setSelectedId(e.target.value)
            }
          >
            {!devices.length && (
              <option value="">
                No devices available
              </option>
            )}

            {devices.map(device => (
              <option
                key={device.id}
                value={device.id}
              >
                {device.name}
              </option>
            ))}
          </select>
        </label>

        <div className="history-range-buttons">
          {RANGES.map(([value, label]) => (
            <button
              key={value}
              className={
                range === value ? "active" : ""
              }
              aria-pressed={range === value}
              onClick={() => setRange(value)}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="history-refresh-button"
          onClick={() =>
            setRefreshKey(value => value + 1)
          }
          disabled={loading || !deviceId}
        >
          <RefreshCw size={16} />
          Refresh
        </button>

      </div>

      {error && (
        <div className="error-banner">
          Historical data unavailable: {error}
          {history && " — Showing last loaded data."}
        </div>
      )}

      {!deviceId ? (
        <div className="history-empty">
          Waiting for monitored devices.
        </div>
      ) : loading ? (
        <div className="history-empty">
          Loading historical records...
        </div>
      ) : currentHistory && (
        <>
          <section className="hm-metadata-panel">

            <div className="hm-metadata-header">

              <strong>{currentHistory.device.name}</strong>

              <span>
                {currentHistory.points.toLocaleString()} records
              </span>

              <span>
                {currentHistory.resolution === "hourly"
                  ? "Hourly aggregates"
                  : "Raw samples"}
              </span>

              <span>Timezone: MYT</span>

            </div>

            <div className="hm-metadata-grid">

              <div className="hm-metadata-item">

                <span>Selected range</span>

                <strong>
                  {coverage
                    ? formatHistoryDuration(
                        coverage.requestedHours
                      )
                    : range.toUpperCase()}
                </strong>

              </div>

              <div className="hm-metadata-item">

                <span>Recorded span</span>

                <strong>
                  {coverage
                    ? formatHistoryDuration(
                        coverage.recordedHours
                      )
                    : "Unavailable"}
                </strong>

              </div>

              <div className="hm-metadata-item">

                <span>Internal recording gaps</span>

                <strong className={
                  data.length < 2
                    ? ""
                    : prepared.gapCount > 0
                      ? "hm-tone-warning"
                      : "hm-tone-green"
                }>
                  {data.length < 2
                    ? "Insufficient data"
                    : prepared.gapCount > 0
                      ? `${prepared.gapCount} detected`
                      : "None detected"}
                </strong>

              </div>

            </div>

            <div className="hm-metadata-footer">

              <span>
                Recorded:{" "}
                {coverageTime(prepared.firstTimestamp)}
                {" — "}
                {coverageTime(prepared.lastTimestamp)}
              </span>

              {coverage?.partialHistory && (
                <span className="hm-tone-warning">
                  Partial historical coverage
                </span>
              )}

            </div>

          </section>

          {currentHistory.resolution === "hourly" &&
            data.length > 0 && (
            <p className="hm-resolution-note">
              Charts show available hourly averages.
              The selected range may exceed the recorded history.
              Minimum and maximum values use recorded hourly extremes.
            </p>
          )}

          {!data.length && (
            <div className="history-empty">
              No history available for this period.
            </div>
          )}

          {data.length > 0 && (
            <Availability
              data={data}
              resolution={currentHistory.resolution}
            />
          )}

          <div className="hm-threshold-legend">
            <span>
              <i className="hm-warning-line" />
              Warning threshold
            </span>
            <span>
              <i className="hm-critical-line" />
              Critical threshold
            </span>
          </div>

          <div className="history-charts-grid">
            {METRICS.map(metric => (
              <MetricChart
                key={metric.key}
                metric={metric}
                data={prepared.chartData}
                range={range}
                resolution={currentHistory.resolution}
              />
            ))}
          </div>



          <div className="history-footer">
            Auto-refresh every 60 seconds.
            Hourly aggregates refresh every 5 minutes.
            Missing hardware readings are not treated as zero.
          </div>
        </>
      )}

    </div>
  );
}
