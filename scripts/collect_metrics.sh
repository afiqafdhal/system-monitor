
#!/bin/bash

export LC_ALL=C
export PATH=/usr/bin:/bin

/usr/bin/python3 - <<'PY'
import json
import time
import socket
import shutil
import subprocess

from pathlib import Path
from datetime import datetime, timezone


def read_cpu():
    with open("/proc/stat") as f:
        values = list(
            map(int, f.readline().split()[1:9])
        )

    return sum(values), values[3] + values[4]


total1, idle1 = read_cpu()

time.sleep(1)

total2, idle2 = read_cpu()

delta = total2 - total1

cpu = round(
    100 * (1 - (idle2 - idle1) / delta), 2
) if delta > 0 else None


# MEMORY

mem = {}

with open("/proc/meminfo") as f:
    for line in f:
        parts = line.split()
        mem[parts[0].rstrip(":")] = int(parts[1])

total_mem = mem["MemTotal"]
available_mem = mem["MemAvailable"]
used_mem = total_mem - available_mem


# STORAGE

disk = shutil.disk_usage("/")


# TEMPERATURE

try:
    with open(
        "/sys/class/thermal/thermal_zone0/temp"
    ) as f:
        temperature = round(
            int(f.read().strip()) / 1000, 2
        )

except (OSError, ValueError):
    temperature = None


# UPTIME

with open("/proc/uptime") as f:
    uptime = int(float(f.read().split()[0]))


# DEVICE-SPECIFIC SERVICES

default_services = [
    "influxdb",
    "grafana-server",
    "mosquitto",
    "nodered",
    "tailscaled",
    "mqtt_monitor"
]

config_path = Path(
    "/opt/sgisb-monitor/services.json"
)

if config_path.exists():
    service_names = json.loads(
        config_path.read_text()
    )
else:
    service_names = default_services

if not isinstance(service_names, list):
    raise ValueError("Invalid service configuration")

services = {}

for service in service_names:

    try:
        result = subprocess.run(
            [
                "/usr/bin/systemctl",
                "is-active",
                "--",
                service
            ],
            capture_output=True,
            text=True,
            timeout=2
        )

        services[service] = (
            result.stdout.strip() or "unknown"
        )

    except subprocess.TimeoutExpired:
        services[service] = "unknown"


# MONITORING JSON

data = {
    "hostname": socket.gethostname(),

    "timestamp": datetime.now(
        timezone.utc
    ).isoformat(),

    "cpu_percent": cpu,

    "ram_percent": round(
        used_mem / total_mem * 100, 2
    ),

    "ram_total_mb": round(total_mem / 1024),

    "ram_used_mb": round(used_mem / 1024),

    "disk_percent": round(
        disk.used / disk.total * 100, 2
    ),

    "disk_total_gb": round(
        disk.total / 1024**3, 2
    ),

    "disk_free_gb": round(
        disk.free / 1024**3, 2
    ),

    "temperature_c": temperature,

    "uptime_seconds": uptime,

    "services": services
}

print(json.dumps(data, indent=2))
PY
