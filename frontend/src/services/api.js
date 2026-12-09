
async function request(endpoint, options = {}) {
  const response = await fetch(`/api${endpoint}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...options.headers
    }
  });

  if (!response.ok) {
    throw new Error(
      `API request failed: ${response.status}`
    );
  }

  return response.json();
}

export const monitoringApi = {
  getHealth: () => request("/health"),

  getSummary: () => request("/summary"),

  getDevices: () => request("/devices"),

  getDevice: (id) =>
    request(`/devices/${encodeURIComponent(id)}`),

  getDeviceHistory: (id, range = "24h", options = {}) =>
    request(
      `/devices/${encodeURIComponent(id)}/history?range=${encodeURIComponent(range)}`,
      options
    ),

  getApplications: (options = {}) =>
    request("/applications", options),

  getNotifications: () =>
    request("/notifications"),

  getDiscovery: () =>
    request("/discovery"),

  getInventory: (options = {}) =>
    request("/inventory", options),

  markAllRead: () =>
    request("/notifications/read-all", {
      method: "POST"
    })
};
