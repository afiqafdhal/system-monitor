
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { collectDevice } from "./collector.js";

const configPath = new URL(
  "../../config/devices.json",
  import.meta.url
);

const cache = new Map();
const activeIssues = new Map();
const notifications = [];
const connectionStates = new Map();

function getIntegerSetting(name, fallback, min, max) {
  const value = Number(process.env[name] ?? fallback);

  return Number.isInteger(value)
    ? Math.max(min, Math.min(max, value))
    : fallback;
}

function getFailureThreshold() {
  return getIntegerSetting(
    "CONNECTION_FAILURE_THRESHOLD", 3, 1, 10
  );
}

async function collectWithRetry(device) {
  const retries = getIntegerSetting(
    "COLLECT_RETRY_COUNT", 1, 0, 2
  );

  let result;

  for (let attempt = 0; attempt <= retries; attempt++) {
    result = await collectDevice(device);

    result.collection_attempts = attempt + 1;

    if (result.status === "online") {
      return result;
    }

    if (attempt < retries) {
      console.log(`[RETRY] ${device.name}`);

      await new Promise(resolve =>
        setTimeout(resolve, 1000)
      );
    }
  }

  return result;
}

function updateConnectionState(device, result) {
  const state = connectionStates.get(device.id) || {
    failures: 0,
    lastSuccessful: null
  };

  const threshold = getFailureThreshold();

  if (result.status === "online") {
    state.failures = 0;
    state.lastSuccessful = result.checked_at;
  } else {
    state.failures += 1;

    result.status = state.failures >= threshold
      ? "unreachable"
      : "unstable";
  }

  result.consecutive_failures = state.failures;
  result.failure_threshold = threshold;
  result.last_successful_at = state.lastSuccessful;
  result.metrics_stale = result.status !== "online";

  connectionStates.set(device.id, state);

  return result;
}

let collecting = false;
let lastCollection = null;
let persistenceHandler = null;

export function configurePersistence(handler) {
  if (typeof handler !== "function") {
    throw new TypeError("Invalid persistence handler");
  }

  persistenceHandler = handler;
}

// ========================================
// NOTIFICATION ENGINE
// ========================================

export async function restoreMonitoringState(
  rows,
  savedNotifications
) {
  const devices = JSON.parse(
    await readFile(configPath, "utf8")
  );

  const configs = new Map(
    devices.filter(d => d.enabled)
      .map(d => [d.id, d])
  );

  let restored = 0;

  for (const row of rows) {
    const device = configs.get(row.device_id);

    if (!device) continue;

    const state = row.monitoring_state || {};
    const latest = state.latest_result || {};
    const connection = state.connection_state || {};

    connectionStates.set(device.id, {
      failures:
        connection.failures ??
        latest.consecutive_failures ??
        0,

      lastSuccessful:
        connection.lastSuccessful ??
        latest.last_successful_at ??
        null
    });

    const issues = new Map();

    if (Array.isArray(state.active_issues)) {
      for (const [key, issue] of state.active_issues) {
        issues.set(key, issue);
      }
    } else {
      // Restore older imported snapshots.
      for (const issue of latest.issues || []) {
        const message = issue.message || "";
        let key = null;

        if (
          message.startsWith("Device unreachable") ||
          message.startsWith("Monitoring connection")
        ) {
          key = "connection";
        }

        for (const metric of [
          "cpu", "ram", "disk", "temperature"
        ]) {
          if (
            message.startsWith(
              metric.toUpperCase() + " at "
            )
          ) {
            key = metric;
          }
        }

        for (const service of
          device.expectedServices || []) {
          if (message.startsWith(service + " is ")) {
            key = "service:" + service;
          }
        }

        if (key) issues.set(key, issue);
      }
    }

    activeIssues.set(device.id, issues);

    restored++;
  }

  notifications.length = 0;

  for (const notification of
    savedNotifications.slice(0, 500)) {

    notifications.push({
      ...notification,
      timestamp: new Date(
        notification.timestamp
      ).toISOString()
    });
  }

  console.log(
    `[RESTORE] ${restored} device states | ` +
    `${notifications.length} notifications`
  );

  return {
    restored_devices: restored,
    restored_notifications: notifications.length
  };
}

function addNotification(device, type, message) {
  const notification = {
    id: randomUUID(),
    device_id: device.id,
    device_name: device.name,
    type,
    message,
    read: false,
    timestamp: new Date().toISOString()
  };

  notifications.unshift(notification);

  if (notifications.length > 500) {
    notifications.length = 500;
  }

  console.log(
    `[${type.toUpperCase()}] ${device.name}: ${message}`
  );
}

// ========================================
// DEVICE HEALTH EVALUATION
// ========================================

function evaluateDevice(device, result) {
  const previous = activeIssues.get(device.id) || new Map();
  const issues = new Map();

  if (result.status !== "online") {
    // Preserve existing issues until connectivity returns.
    for (const [key, issue] of previous) {
      issues.set(key, issue);
    }

    const unreachable = result.status === "unreachable";

    issues.set("connection", {
      type: unreachable ? "critical" : "warning",
      message: unreachable
        ? "Device unreachable after consecutive failed collections"
        : "Monitoring connection unstable"
    });

  } else {
    const m = result.metrics;

    const checks = [
      ["cpu", m.cpu_percent, 80, 95, "%"],
      ["ram", m.ram_percent, 80, 95, "%"],
      ["disk", m.disk_percent, 80, 90, "%"],
      ["temperature", m.temperature_c, 70, 80, "°C"]
    ];

    for (const [name, value, warning, critical, unit] of checks) {
      if (!Number.isFinite(value)) {
        if (previous.has(name)) {
          issues.set(name, previous.get(name));
        }
        continue;
      }

      if (value >= warning) {
        issues.set(name, {
          type: value >= critical ? "critical" : "warning",
          message: `${name.toUpperCase()} at ${value}${unit}`
        });
      }
    }

    for (const service of device.expectedServices || []) {
      const status = m.services?.[service] || "unknown";

      if (status !== "active") {
        issues.set(`service:${service}`, {
          type: status === "unknown" ? "warning" : "critical",
          message: `${service} is ${status}`
        });
      }
    }
  }

  for (const [key, issue] of issues) {
    if (
      !previous.has(key) ||
      previous.get(key).type !== issue.type
    ) {
      addNotification(device, issue.type, issue.message);
    }
  }

  for (const [key] of previous) {
    if (!issues.has(key) && result.status === "online") {
      addNotification(device, "recovery", `${key} recovered`);
    }
  }

  activeIssues.set(device.id, issues);

  const values = [...issues.values()];

  result.health = values.some(x => x.type === "critical")
    ? "critical"
    : values.length > 0
      ? "warning"
      : "healthy";

  result.issues = values;

  return result;
}

// ========================================
// AUTOMATIC DEVICE COLLECTION
// ========================================

export async function collectAll() {
  if (collecting) return false;

  collecting = true;

  try {
    const devices = JSON.parse(
      await readFile(configPath, "utf8")
    );

    const enabledDevices = devices.filter(d => d.enabled);
    const enabledIds = new Set(enabledDevices.map(d => d.id));

    for (const id of cache.keys()) {
      if (!enabledIds.has(id)) {
        cache.delete(id);
        activeIssues.delete(id);
        connectionStates.delete(id);
      }
    }

    // Bounded parallel SSH collection
    const started = Date.now();

    const requestedConcurrency = Number(
      process.env.COLLECT_CONCURRENCY || 5
    );

    const concurrency = Number.isInteger(requestedConcurrency)
      ? Math.max(1, Math.min(10, requestedConcurrency))
      : 5;

    const workerCount = Math.min(
      concurrency,
      enabledDevices.length
    );

    const results = new Array(enabledDevices.length);

    let nextIndex = 0;

    async function worker() {
      while (nextIndex < enabledDevices.length) {
        const index = nextIndex++;
        const device = enabledDevices[index];

        try {
          results[index] = await collectWithRetry(device);

        } catch (error) {
          results[index] = {
            id: device.id,
            name: device.name,
            host: device.host,
            category: device.category,
            status: "unreachable",
            checked_at: new Date().toISOString(),
            error: error.message,
            metrics: null
          };
        }
      }
    }

    await Promise.all(
      Array.from(
        { length: workerCount },
        () => worker()
      )
    );

    // Preserve original device order and health evaluation
    for (let i = 0; i < enabledDevices.length; i++) {
      const device = enabledDevices[i];
      const result = results[i];

      updateConnectionState(device, result);

      cache.set(
        device.id,
        evaluateDevice(device, result)
      );

      console.log(
        `[MONITOR] ${device.name}: ${result.status} | ${result.health}`
      );
    }

    lastCollection = new Date().toISOString();

    if (persistenceHandler) {
      const states = new Map(
        enabledDevices.map(device => [
          device.id,
          {
            latest_result: cache.get(device.id),
            connection_state:
              connectionStates.get(device.id) || {},
            active_issues: [
              ...(activeIssues.get(device.id) || new Map())
            ]
          }
        ])
      );

      try {
        await persistenceHandler({
          devices: enabledDevices,
          results,
          startedAt: new Date(started).toISOString(),
          completedAt: lastCollection,
          states,
          notifications: [...notifications]
        });

      } catch (error) {
        console.error(
          "[DATABASE PERSISTENCE ERROR]",
          error.message
        );
      }
    }

    const elapsed = Date.now() - started;

    console.log(
      `[CYCLE] ${enabledDevices.length} devices | ` +
      `${workerCount} workers | ${elapsed}ms`
    );

    return true;

  } catch (error) {
    console.error("[MONITOR ERROR]", error.message);
    return false;

  } finally {
    collecting = false;
  }
}

// ========================================
// API DATA FUNCTIONS
// ========================================

export function getDevices() {
  return [...cache.values()];
}

export function getDevice(id) {
  return cache.get(id);
}

export function getNotifications() {
  return notifications;
}

export function markAllRead(cutoff = Infinity) {
  notifications.forEach(notification => {
    if (
      Date.parse(notification.timestamp) <= cutoff
    ) {
      notification.read = true;
    }
  });
}

export function getSummary() {
  const devices = getDevices();

  return {
    total: devices.length,

    online: devices.filter(
      d => d.status === "online"
    ).length,

    unstable: devices.filter(
      d => d.status === "unstable"
    ).length,

    unreachable: devices.filter(
      d => d.status === "unreachable"
    ).length,

    healthy: devices.filter(
      d => d.health === "healthy"
    ).length,

    warning: devices.filter(
      d => d.health === "warning"
    ).length,

    critical: devices.filter(
      d => d.health === "critical"
    ).length,

    unread_notifications: notifications.filter(
      n => !n.read
    ).length,

    collecting,

    last_collection: lastCollection
  };
}
