
import { execFile } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

const keyPath = join(
  homedir(),
  ".ssh",
  "id_ed25519_system_monitor"
);

const remoteCommand =
  "/opt/sgisb-monitor/collect_metrics.sh";

export async function collectDevice(device) {
  const started = Date.now();

  try {
    const metrics = await new Promise(
      (resolve, reject) => {
        execFile(
          "ssh",
          [
            "-i", keyPath,

            "-o", "IdentitiesOnly=yes",
            "-o", "BatchMode=yes",
            "-o", "ConnectTimeout=5",
            "-o", "StrictHostKeyChecking=yes",
            "-o", "ClearAllForwardings=yes",
            "-o", "ForwardAgent=no",
            "-o", "ForwardX11=no",

            "-T",
            "-n",

            `${device.username}@${device.host}`,

            remoteCommand
          ],
          {
            timeout: 20000,
            maxBuffer: 1024 * 1024
          },
          (error, stdout, stderr) => {
            if (error) {
              reject(
                new Error(
                  stderr.trim() || error.message
                )
              );
              return;
            }

            try {
              const data = JSON.parse(stdout);

              if (
                !data ||
                typeof data !== "object" ||
                !data.hostname ||
                !data.timestamp
              ) {
                throw new Error(
                  "Invalid metrics structure"
                );
              }

              resolve(data);

            } catch {
              reject(
                new Error("Invalid monitoring JSON")
              );
            }
          }
        );
      }
    );

    return {
      id: device.id,
      name: device.name,
      host: device.host,
      status: "online",
      category: device.category,
      collection_ms: Date.now() - started,
      checked_at: new Date().toISOString(),
      metrics
    };

  } catch (error) {
    return {
      id: device.id,
      name: device.name,
      host: device.host,
      status: "unreachable",
      category: device.category,
      checked_at: new Date().toISOString(),
      error: error.message,
      metrics: null
    };
  }
}
