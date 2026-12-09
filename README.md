# SUGIHARA System Monitor

Enterprise centralized monitoring platform developed
by the Digital Transformation Unit.

## Current Release

V3.7.3 - NOC Enterprise Edition

## Features

- Executive Overview
- Real-time Infrastructure Monitoring
- Device Inventory
- System Service Monitoring
- Application Monitoring
- Historical Monitoring
- Notification Centre
- Intelligent Incident Management
- Audible Notifications
- Fullscreen NOC TV Monitoring
- Dark and Light Themes

## Technology Stack

- React
- Vite
- Node.js
- Express
- PostgreSQL
- Recharts
- Uptime Kuma
- Agentless SSH Monitoring

## Project Structure

- frontend/ - Dashboard application
- backend/ - Monitoring API and incident engine
- database/ - Database schema and migrations
- scripts/ - Monitoring utilities
- docs/ - System documentation

## Deployment

Production configurations and credentials are
managed separately and excluded from version control.

## Ownership

SUGIHARA - Digital Transformation Unit

Internal company project. Unauthorized distribution
is not permitted.

## Local Configuration

Production device configurations and credentials
are intentionally excluded from this repository.

Before building the frontend, prepare the service
catalogue using:

    cp frontend/src/data/serviceCatalogue.example.json frontend/src/data/serviceCatalogue.json

Do not overwrite an existing production catalogue.

The example catalogue contains no registered services.
Actual service definitions must be configured locally.

Incident test sources are preserved under
tests/incident-management/.

Integration tests require an isolated test database.
Never execute simulation tests against production.

## Release Notes

V3.7.3 - NOC Enterprise Edition

- Dedicated fullscreen TV monitoring mode
- Adaptive screen fitting at 100% browser zoom
- Inter and IBM Plex Mono typography
- Intelligent incident tracking
- Persistent notification management
- Dark and light themes
