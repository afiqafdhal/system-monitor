import {
  saveDeviceMetrics,
  saveCollectionLog
} from "./persistence.js";

export async function persistCollectionCycle({
  devices,
  results,
  startedAt,
  completedAt,
  states = new Map(),
  notifications = []
}) {
  const started = Date.now();

  let saved = 0;
  let failed = 0;

  const configs = new Map(
    devices.map(device => [device.id, device])
  );

  for (const result of results) {
    const device = configs.get(result.id);

    if (!device) continue;

    try {
      await saveDeviceMetrics(
        device,
        result,
        states.get(device.id) || {
          latest_result: result
        },
        notifications.filter(
          n => n.device_id === device.id
        )
      );

      saved++;

    } catch (error) {
      failed++;

      console.error(
        `[DATABASE WRITE ERROR] ${device.name}:`,
        error.message
      );
    }
  }

  await saveCollectionLog({
    started_at: startedAt,
    completed_at: completedAt,
    total_devices: results.length,

    online_devices: results.filter(
      d => d.status === "online"
    ).length,

    unstable_devices: results.filter(
      d => d.status === "unstable"
    ).length,

    unreachable_devices: results.filter(
      d => d.status === "unreachable"
    ).length,

    duration_ms:
      new Date(completedAt).getTime() -
      new Date(startedAt).getTime(),

    status: failed > 0
      ? "partial"
      : "completed",

    error_message: failed > 0
      ? `${failed} device writes failed`
      : null
  });

  const output = {
    saved,
    failed,
    duration_ms: Date.now() - started
  };

  console.log(
    `[DATABASE CYCLE] ${saved} saved | ` +
    `${failed} failed | ` +
    `${output.duration_ms}ms`
  );

  return output;
}
