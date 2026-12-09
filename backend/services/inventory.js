
import { readFile } from "node:fs/promises";

const inventoryPath = new URL(
  "../../config/inventory.json",
  import.meta.url
);

const devicesPath = new URL(
  "../../config/devices.json",
  import.meta.url
);

export async function buildInventory(
  discovery,
  monitoredDevices = []
) {
  const inventory = JSON.parse(
    await readFile(inventoryPath, "utf8")
  );

  const registered = JSON.parse(
    await readFile(devicesPath, "utf8")
  );

  const discovered = discovery?.devices || [];

  const registeredMap = new Map(
    registered.map(d => [d.id, d])
  );

  const monitoredMap = new Map(
    monitoredDevices.map(d => [d.id, d])
  );

  const tailscaleMap = new Map(
    discovered.map(d => [d.host, d])
  );

  const confirmedHosts = new Set();

  const devices = inventory.map(entry => {
    const verified =
      entry.registration === "registered";

    const config = verified
      ? registeredMap.get(entry.id)
      : null;

    const live = config
      ? monitoredMap.get(config.id)
      : null;

    const connectionType = config
      ? config.connection_type || "tailscale"
      : null;

    const tailscaleIp = verified
      ? connectionType === "tailscale"
        ? config.host
        : entry.tailscale_ip || null
      : null;

    const lanIp = verified
      ? connectionType === "lan"
        ? config.host
        : entry.lan_ip || null
      : null;

    const peer = tailscaleIp
      ? tailscaleMap.get(tailscaleIp)
      : null;

    if (tailscaleIp) {
      confirmedHosts.add(tailscaleIp);
    }

    return {
      ...entry,

      identity_verified: verified,

      connection_type: connectionType,

      monitoring_host: config?.host ?? null,

      tailscale_ip: tailscaleIp,

      lan_ip: lanIp,

      candidate_tailscale_ip:
        !verified
          ? entry.tailscale_ip || null
          : null,

      candidate_lan_ip:
        !verified
          ? entry.lan_ip || null
          : null,

      tailscale_online:
        peer?.online ?? null,

      pi_connect_online: null,

      monitoring_registered:
        Boolean(config),

      monitoring_enabled:
        config?.enabled ?? false,

      monitoring_method:
        config ? "ssh" : null,

      monitoring_status:
        config
          ? config.enabled
            ? live?.status || "awaiting_collection"
            : "disabled"
          : "pending",

      health:
        config?.enabled
          ? live?.health ?? null
          : null,

      last_successful_at:
        live?.last_successful_at ?? null,

      metrics: live?.metrics ?? null,

      issues: live?.issues || []
    };
  });

  const unmatchedTailscale = discovered
    .filter(d => !confirmedHosts.has(d.host))
    .map(d => ({
      ...d,
      source: "tailscale",
      identity_verified: false,
      inventory_match: "unverified"
    }));

  return {
    summary: {
      inventory_total: devices.length,

      confirmed_mappings: devices.filter(
        d => d.identity_verified
      ).length,

      pending: devices.filter(
        d => d.registration === "pending"
      ).length,

      verification_required: devices.filter(
        d => d.registration === "verify_identity"
      ).length,

      registered_total: registered.length,

      lan_registered: registered.filter(
        d => d.connection_type === "lan"
      ).length,

      tailscale_registered: registered.filter(
        d => (d.connection_type || "tailscale") === "tailscale"
      ).length,

      tailscale_discovered: discovered.length,

      unmatched_tailscale:
        unmatchedTailscale.length
    },

    devices,

    unmatched_tailscale: unmatchedTailscale,

    updated_at: new Date().toISOString()
  };
}
