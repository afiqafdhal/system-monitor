import {
  getIncidentSnapshot
} from "./services/incidents/incident-api.mjs";

import { discoverDevices } from "./services/discovery.js";
import { buildInventory } from "./services/inventory.js";
import "dotenv/config";
import express from "express";

import {
  collectApplicationAlerts
} from "./services/application-alerts.js";

import {
  getApplications
} from "./services/kuma.js";

import {
  getDeviceHistory
} from "./services/history.js";

import {
  persistCollectionCycle
} from "./services/cycle-storage.js";

import {
  checkDatabase
} from "./services/database.js";

import {
  getDatabaseCounts,
  loadNotifications,
  loadMonitoringStates,
  loadUnifiedNotifications,
  getUnifiedUnreadCount,
  markNotificationsRead
} from "./services/persistence.js";
import { fileURLToPath } from "node:url";

import {
  collectAll,
  configurePersistence,
  restoreMonitoringState,
  getDevices,
  getDevice,
  getSummary,
  getNotifications,
  markAllRead
} from "./services/monitor.js";

configurePersistence(persistCollectionCycle);

try {
  const [states, notifications] = await Promise.all([
    loadMonitoringStates(),
    loadNotifications(500)
  ]);

  await restoreMonitoringState(
    states,
    notifications
  );

  console.log("SUCCESS: PostgreSQL monitoring state restored");

} catch (error) {
  console.error(
    "[DATABASE RESTORE ERROR]",
    error.message
  );
}

const app = express();

const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 3902);

const INTERVAL = Number(
  process.env.COLLECT_INTERVAL_MS || 60000
);

app.disable("x-powered-by");
app.use(express.json());

app.get("/api/incidents", async (req, res) => {

  res.set("Cache-Control", "no-store");

  try {

    res.json(await getIncidentSnapshot());

  } catch (error) {

    console.error(
      "[INCIDENT API ERROR]",
      error.message
    );

    res.status(503).json({
      error: "Incident monitoring unavailable"
    });
  }
});


// ========================================
// API HEALTH
// ========================================

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    application: "SUGIHARA System Monitor",
    timestamp: new Date().toISOString()
  });
});

// ========================================
// DASHBOARD SUMMARY
// ========================================

app.get("/api/summary", async (req, res) => {
  const summary = getSummary();

  try {
    summary.unread_notifications =
      await getUnifiedUnreadCount();

    summary.notification_storage_available = true;

  } catch (error) {
    summary.notification_storage_available = false;

    console.error(
      "[NOTIFICATION COUNT ERROR]",
      error.message
    );
  }

  res.json(summary);
});

// ========================================
// DEVICE MONITORING
// ========================================

app.get("/api/devices", (req, res) => {
  res.json(getDevices());
});

app.get("/api/devices/:id", (req, res) => {
  const device = getDevice(req.params.id);

  if (!device) {
    return res.status(404).json({
      error: "Device not found"
    });
  }

  res.json(device);
});

// ========================================
// NOTIFICATION CENTRE
// ========================================

app.get("/api/notifications", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  try {
    const notifications =
      await loadUnifiedNotifications(500);

    res.json(notifications);

  } catch (error) {
    console.error(
      "[NOTIFICATION API ERROR]",
      error.message
    );

    res.status(503).json({
      error: "Notification storage unavailable"
    });
  }
});

app.post("/api/notifications/read-all", async (req, res) => {
  const cutoff = Date.now();


  try {
    await markNotificationsRead(
      new Date(cutoff).toISOString(),
      []
    );

    markAllRead(cutoff);

    res.json({ success: true });

  } catch (error) {
    console.error(
      "[NOTIFICATION UPDATE ERROR]",
      error.message
    );

    res.status(503).json({
      success: false,
      error: "Unable to save notification read status"
    });
  }
});

// ========================================
// TAILSCALE DEVICE DISCOVERY
// ========================================

app.get("/api/discovery", async (req, res) => {
  try {
    const result = await discoverDevices();

    res.json(result);

  } catch (error) {
    console.error(
      "[DISCOVERY ERROR]",
      error.message
    );

    res.status(503).json({
      error: "Unable to discover Tailscale devices"
    });
  }
});

// ========================================
// PRODUCTION REACT FRONTEND
// ========================================

const frontendDist = fileURLToPath(
  new URL("../frontend/dist/", import.meta.url)
);

const frontendIndex = fileURLToPath(
  new URL("../frontend/dist/index.html", import.meta.url)
);


// ========================================
// UNIFIED DEVICE INVENTORY
// ========================================

app.get("/api/inventory", async (req, res) => {
  try {
    const discovery = await discoverDevices();

    const inventory = await buildInventory(
      discovery,
      getDevices()
    );

    res.json(inventory);

  } catch (error) {
    console.error(
      "[INVENTORY ERROR]",
      error.message
    );

    res.status(503).json({
      error: "Unable to build device inventory"
    });
  }
});

// ========================================
// DATABASE STATUS
// ========================================

app.get("/api/database/status", async (req, res) => {
  try {
    const connection = await checkDatabase();
    const counts = await getDatabaseCounts();

    res.json({
      status: "connected",
      database: connection.database,
      counts,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error(
      "[DATABASE STATUS ERROR]",
      error.message
    );

    res.status(503).json({
      status: "unavailable"
    });
  }
});

// ========================================
// HISTORICAL DEVICE METRICS
// ========================================

app.get("/api/devices/:id/history", async (req, res) => {
  try {
    const range = req.query.range ?? "24h";

    if (
      typeof range !== "string" ||
      !["1h", "6h", "24h", "7d",
        "30d", "90d", "1y"].includes(range)
    ) {
      return res.status(400).json({
        error: "Invalid history range"
      });
    }

    const history = await getDeviceHistory(
      req.params.id,
      range
    );

    if (!history) {
      return res.status(404).json({
        error: "Device not found"
      });
    }

    res.setHeader("Cache-Control", "no-store");

    res.json(history);

  } catch (error) {
    console.error(
      "[HISTORY API ERROR]",
      error.message
    );

    res.status(503).json({
      error: "Unable to retrieve historical data"
    });
  }
});


app.get("/api/applications", async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  try {
    const result = await getApplications();

    res.json(result);

  } catch (error) {
    console.error(
      "[KUMA API ERROR]",
      error.message
    );

    res.status(503).json({
      source: "uptime-kuma",
      connected: false,
      error: "Application monitoring unavailable",
      timestamp: new Date().toISOString()
    });
  }
});

// Unknown API endpoints must return JSON.
app.use("/api", (req, res) => {
  res.status(404).json({
    error: "API endpoint not found"
  });
});

// Serve compiled React assets.
app.use(express.static(frontendDist, {
  index: false
}));

// Serve the React application.
app.get("/", (req, res) => {
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(frontendIndex);
});

// Support client-side navigation.
app.get(/.*/, (req, res, next) => {
  if (
    req.path.includes(".") ||
    !req.accepts("html")
  ) {
    return next();
  }

  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(frontendIndex);
});

// ========================================
// START SERVER
// ========================================

app.listen(PORT, HOST, () => {
  console.log("======================================");
  console.log(" SUGIHARA SYSTEM MONITOR");
  console.log("======================================");
  console.log(`Server: http://${HOST}:${PORT}`);
  console.log(`Collection interval: ${INTERVAL / 1000}s`);
  console.log("======================================");

  void collectAll();

  void collectApplicationAlerts();

  setInterval(() => {
    void collectApplicationAlerts();
  }, 30000);

  setInterval(() => {
    void collectAll();
  }, INTERVAL);
});
