export function mergeInventory(inventory, discovery) {
  const peers = Array.isArray(discovery?.devices)
    ? discovery.devices
    : [];

  const byHost = new Map();

  for (const peer of peers) {
    if (!peer.host) continue;

    const matches = byHost.get(peer.host) || [];
    matches.push(peer);
    byHost.set(peer.host, matches);
  }

  const devices = (
    inventory?.devices || []
  ).map(device => {
    const candidates =
      device.identity_verified && device.tailscale_ip
        ? byHost.get(device.tailscale_ip) || []
        : [];

    const peer =
      candidates.length === 1 &&
      (!candidates[0].monitoring_id ||
        candidates[0].monitoring_id === device.id)
        ? candidates[0]
        : null;

    return {
      ...device,
      network: peer
    };
  });

  const summary = inventory?.summary || {};

  const registered = devices.filter(
    d => d.monitoring_registered
  ).length;

  return {
    devices,

    unmatched: inventory?.unmatched_tailscale || [],

    summary: {
      total: devices.length,

      registered,

      pending: summary.pending ?? 0,

      discovered: summary.tailscale_discovered ?? null,

      unmatched: summary.unmatched_tailscale ?? null,

      verification: summary.verification_required ?? 0,

      coverage: devices.length
        ? registered / devices.length * 100
        : null
    },

    updatedAt: inventory?.updated_at || null,
    discoveredAt: discovery?.discovered_at || null
  };
}
