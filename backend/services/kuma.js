import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const CONFIG_PATH = join(
  homedir(),
  ".config",
  "sgisb-system-monitor",
  "kuma.json"
);

const STATUS_MAP = {
  0: "down",
  1: "up",
  2: "pending",
  3: "maintenance"
};

const CACHE_TTL = 10000;

let cachedResult = null;
let cachedAt = 0;
let pendingRequest = null;

function parseLabels(source) {
  const labels = {};

  const pattern =
    /([a-zA-Z_][a-zA-Z0-9_]*)="((?:\\.|[^"\\])*)"/g;

  for (const match of source.matchAll(pattern)) {
    labels[match[1]] = match[2]
      .replace(/\\n/g, "\n")
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\");
  }

  return labels;
}

export function parseKumaMetrics(source) {
  const monitors = new Map();

  for (const line of source.split("\n")) {

    const match = line.match(
      /^(monitor_status|monitor_response_time)\{(.*)\}\s+(\S+)(?:\s+\d+)?\s*$/
    );

    if (!match) continue;

    const [, metric, rawLabels, rawValue] = match;

    const labels = parseLabels(rawLabels);

    const id = labels.monitor_id;

    if (!id) continue;

    if (!monitors.has(id)) {
      monitors.set(id, {
        id,
        name: labels.monitor_name || `Monitor ${id}`,
        type: labels.monitor_type || "unknown",
        status: "unknown",
        response_ms: null
      });
    }

    const monitor = monitors.get(id);
    const value = Number(rawValue);

    if (metric === "monitor_status") {
      monitor.status =
        STATUS_MAP[value] || "unknown";
    }

    if (
      metric === "monitor_response_time" &&
      Number.isFinite(value) &&
      value >= 0
    ) {
      monitor.response_ms = value;
    }
  }

  return Array.from(monitors.values())
    .map(monitor => ({
      ...monitor,
      response_ms: monitor.status === "up"
        ? monitor.response_ms
        : null
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function fetchKumaMetrics() {
  const config = JSON.parse(
    readFileSync(CONFIG_PATH, "utf8")
  );

  if (
    config.url !== "http://127.0.0.1:3903" ||
    !config.api_key
  ) {
    throw new Error("Invalid Kuma configuration");
  }

  const token = Buffer.from(
    `:${config.api_key}`
  ).toString("base64");

  const response = await fetch(
    `${config.url}/metrics`,
    {
      headers: {
        Authorization: `Basic ${token}`
      },
      redirect: "error",
      signal: AbortSignal.timeout(10000)
    }
  );

  if (!response.ok) {
    throw new Error(
      `Kuma metrics HTTP ${response.status}`
    );
  }

  const source = await response.text();

  const applications = parseKumaMetrics(source);

  const summary = {
    total: applications.length,
    up: 0,
    down: 0,
    pending: 0,
    maintenance: 0,
    unknown: 0,
    average_response_ms: null
  };

  for (const app of applications) {
    summary[app.status]++;
  }

  const responseTimes = applications
    .map(app => app.response_ms)
    .filter(Number.isFinite);

  if (responseTimes.length) {
    summary.average_response_ms =
      Math.round(
        responseTimes.reduce((a, b) => a + b, 0) /
        responseTimes.length * 100
      ) / 100;
  }

  return {
    source: "uptime-kuma",
    connected: true,
    summary,
    applications,
    timestamp: new Date().toISOString()
  };
}

export async function getApplications() {
  if (
    cachedResult &&
    Date.now() - cachedAt < CACHE_TTL
  ) {
    return cachedResult;
  }

  if (pendingRequest) {
    return pendingRequest;
  }

  pendingRequest = fetchKumaMetrics()
    .then(result => {
      cachedResult = result;
      cachedAt = Date.now();
      return result;
    })
    .finally(() => {
      pendingRequest = null;
    });

  return pendingRequest;
}
