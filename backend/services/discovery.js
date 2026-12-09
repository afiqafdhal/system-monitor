
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile } from "node:fs/promises";

const execFileAsync = promisify(execFile);

const configPath = new URL(
  "../../config/devices.json",
  import.meta.url
);

export async function discoverDevices() {
  const { stdout } = await execFileAsync(
    "tailscale",
    ["status", "--json"],
    {
      timeout: 10000,
      maxBuffer: 5 * 1024 * 1024
    }
  );

  const data = JSON.parse(stdout);

  const registered = JSON.parse(
    await readFile(configPath, "utf8")
  );

  const peers = Object.values(data.Peer || {});

  const devices = peers
    .filter(peer => peer.OS === "linux")
    .map(peer => {
      const ip = (peer.TailscaleIPs || [])
        .find(ip => !ip.includes(":"));

      const existing = registered.find(
        device => device.host === ip
      );

      const dnsName = peer.DNSName || "";

      const tailscaleName =
        dnsName.split(".")[0] ||
        peer.HostName ||
        "unknown";

      return {
        id: peer.ID,
        name: existing?.name || tailscaleName,
        hostname: peer.HostName,
        dns_name: dnsName,
        host: ip || null,
        os: peer.OS,
        online: peer.Online === true,
        last_seen:
  peer.LastSeen &&
  !peer.LastSeen.startsWith("0001-")
    ? peer.LastSeen
    : null,
        registered: Boolean(existing),
        monitoring_enabled: existing?.enabled === true,
        monitoring_id: existing?.id || null
      };
    });

  devices.sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  return {
    total: devices.length,

    online: devices.filter(
      d => d.online
    ).length,

    offline: devices.filter(
      d => !d.online
    ).length,

    registered: devices.filter(
      d => d.registered
    ).length,

    unregistered: devices.filter(
      d => !d.registered
    ).length,

    discovered_at: new Date().toISOString(),

    devices
  };
}
