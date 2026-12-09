# SUGIHARA System Monitor

Version: V3.7.3
Edition: NOC Enterprise
Department: Digital Transformation Unit

## System Architecture

AI Atom Server
- Node.js / Express backend
- React / Vite frontend
- PostgreSQL database
- Agentless SSH device monitoring
- Uptime Kuma application monitoring
- Intelligent persistent incident engine
- Cloudflare Tunnel external access

## Project Location

/srv/apps/system-monitor

## Main Directories

frontend/    Dashboard source code
backend/     Monitoring backend and APIs
config/      Device configuration
database/    Database schema
scripts/     Monitoring and maintenance scripts
development/ Isolated development and testing
backups/     Release and database backups
docs/        System documentation

## Production Services

system-monitor.service
- Production monitoring backend
- Port 3902

system-monitor-v2.service
- Development frontend preview
- Port 5179

## Service Management

Check production:
systemctl status system-monitor.service

Check development:
systemctl status system-monitor-v2.service

View production logs:
sudo journalctl -u system-monitor.service -n 100 --no-pager

Restart production when necessary:
sudo systemctl restart system-monitor.service

## Dashboard Access

Normal dashboard:
https://system-monitor.sugidigital.org/

NOC TV Mode:
https://system-monitor.sugidigital.org/?mode=tv

TV Mode uses automatic viewport fitting.
Recommended browser zoom: 100%.

Cloudflare access protection remains deferred.

## Monitoring Features

- Executive Overview
- All Devices
- Device Inventory
- System Service Monitoring
- Application Monitoring
- Historical Monitoring
- Notification Centre
- Intelligent Incident Management
- NOC TV Monitoring Mode

## Intelligent Incident Management

- Persistent incident identity
- Critical severity escalation
- Threshold hysteresis
- Three-sample metric recovery confirmation
- Missing data protection
- Last-known incident tracking
- Transactional notification delivery
- Audible dashboard notifications

Historical replay:
967 legacy metric alerts versus 40 intelligent alerts.
Simulated notification reduction: 95.86%.

This result is from historical replay, not a guaranteed
production reduction.

## Database Backup

sudo -u postgres pg_dump -Fc -d system_monitor > system_monitor.dump

Inspect backup:
pg_restore -l system_monitor.dump

Backups should be stored in restricted locations.

Database restoration requires a separate approved
recovery procedure and maintenance window.

## Adding a New Device

1. Verify device identity and network connectivity.
2. Prepare its monitoring profile.
3. Configure the restricted monitoring SSH account.
4. Install and verify the metrics collector.
5. Register the device in the monitoring configuration.
6. Confirm device metrics and expected services.
7. Verify dashboard visibility and notification behaviour.

Use the existing onboarding scripts in scripts/.
Do not register unverified or duplicate device identities.

## Adding an Application

1. Identify the appropriate HTTP health endpoint.
2. Configure the endpoint in Uptime Kuma.
3. Verify the expected response.
4. Confirm visibility through /api/applications.
5. Verify incident and recovery behaviour.

## Troubleshooting

1. Check production service status.
2. Check /api/health.
3. Inspect backend logs.
4. Verify PostgreSQL connectivity.
5. Verify the affected device network and SSH connection.
6. Check monitoring freshness before interpreting incidents.
7. Avoid unnecessary production device restarts.

## Release Validation

- Automated incident tests
- Frontend lint and build
- Production API availability
- Browser visual validation
- Light and dark themes
- TV fullscreen fitting
- Audible notification playback
- Incident persistence following restart

Manual acceptance results must be recorded separately.
