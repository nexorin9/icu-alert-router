# ICU Equipment Alert Router Dashboard

## Project Background

ICU is the most device-dense unit in a hospital—a single ICU bed often has multiple devices connected simultaneously such as monitors, ventilators, and infusion pumps. When a patient's condition changes, various devices may trigger alerts at the same time, leaving on-duty medical staff facing an "alert storm": dozens of alert messages pour in within a short period, leading to Alarm Fatigue—critical alerts get buried or are habitually ignored.

**Core Pain Points**:

- Monitors, ventilators, and infusion pumps alert independently, lacking unified routing and escalation mechanisms
- No automatic escalation to a higher authority when alerts are not acknowledged/processed after triggering
- The duty room dashboard cannot display real-time alert status across the entire department; medical staff must frequently make rounds to check equipment status
- During night shifts with limited personnel, critical alerts may be delayed in response

This project uses a **pure state machine** instead of LLM to implement a lightweight edge program: monitors equipment event streams, drives alert routing and timeout escalation via state machine, pushes real-time updates to duty room dashboards via WebSocket, and provides CLI tools for alert acknowledgment/mute/resolution operations.

## Core Features

- **Equipment Event Simulation**: Supports event generation for three types of ICU equipment—monitors (ECG/SpO2/BP), ventilators, and infusion pumps—with three alert levels: critical/severe/normal
- **Alert State Machine Routing**: State machine-based alert lifecycle management (triggered → confirmed → muted → resolved), supports automatic timeout escalation (if not acknowledged within N seconds after alert triggers, auto-escalates to the next level; no further escalation after reaching the highest level)
- **WebSocket Real-time Push**: All alert state changes (new/escalated/confirmed/muted/resolved) are broadcast in real-time to all connected Dashboard clients
- **HTML Dashboard Visualization**: ECharts renders ICU bed floor plan (colors dynamically reflect alert status) + alert list and trend charts, suitable for duty room large screen display
- **CLI Interaction Tool**: list / stats / history / confirm / mute / resolve / watch commands, supports script invocation

## Technical Architecture

```
Equipment Event Simulator                    WebSocket Server
  (EventSimulator)                               (ws)
       │                                              │
       │ EquipmentEvent                               │ broadcast
       ▼                                              ▼
  Alert Router                                 Dashboard
(AlertRouter) ────────────────────────── (HTML + ECharts)
       │
       │ state transition
       ▼
  Alert State Machine
(AlertStateMachine)
```

**Data Flow**:

1. **EventSimulator** generates random equipment alert events at configured intervals (default 3-8 seconds)
2. **AlertRouter** receives events, assigns unique alertId, and delegates lifecycle management to **AlertStateMachine**
3. **AlertBroadcaster** listens to all state changes from AlertRouter, broadcasts to all Dashboard clients via WebSocket
4. **Dashboard** (HTML + ECharts) receives broadcasts, updates bed colors, alert list, and statistics
5. **CLI** connects via WebSocket to query alert status and execute confirm/mute/resolve operations

## Quick Start

```bash
# Install dependencies
npm install

# Start simulator + WebSocket server (default port 8080)
npm run dev

# Open browser to access dashboard (see "Dashboard Access" below)
```

## Sample Data

The `data/` directory contains the following sample data files for testing and demonstration:

### Bed Configuration (data/bed-layout.json)

ICU ward configuration: 2 ICUs, 8 beds each, 16 beds total.

```bash
# View bed configuration
cat data/bed-layout.json | jq '.rooms[0].beds | length'  # Output: 8
```

### Sample Alert Events (data/sample-events.json)

Contains 10 sample alert events of different levels:

- **3 Critical alerts**: Cardiac arrest (monitor), Asphyxia (ventilator), Infusion occlusion (infusion pump)
- **3 Severe alerts**: Tachycardia, High airway pressure, Low battery
- **4 Normal alerts**: Irregular heart rate, Low minute ventilation, Infusion nearly complete, Blood pressure fluctuation

```bash
# View sample events
cat data/sample-events.json | jq '.[].alertLevel' | sort | uniq -c
```

### Equipment Timeout Configuration (data/equipment-config.json)

Alert acknowledgment timeout and escalation interval configuration for various equipment types (in milliseconds):

| Equipment Type | Acknowledgment Timeout | Escalation Interval |
|----------------|------------------------|---------------------|
| Monitor        | 15 seconds             | 15 seconds          |
| Ventilator     | 12 seconds             | 12 seconds          |
| Infusion Pump   | 20 seconds             | 20 seconds          |

**Alert Level Priority**: Normal(30s) → Severe(15s) → Critical(10s)

## Dashboard Access

The Dashboard is a pure static HTML file. Access methods:

```bash
# Method 1: Direct file access (recommended)
# After starting dev server, access via browser
open http://localhost:8080/dashboard

# Method 2: Open HTML file directly
# Open src/dashboard/index.html in browser
```

Dashboard Layout:

- **Top**: Real-time clock + alert statistics summary (total alerts/active/escalated/resolved/muted)
- **Center**: ICU bed floor plan (2 ICUs × 8 beds, bed colors dynamically reflect alert level)
- **Left**: Real-time alert list (latest 50, supports filtering by level)
- **Right**: Selected bed's alert detail panel
- **Bottom**: Alert level distribution and trend chart

## CLI Commands

```bash
# List active alerts
npm run cli -- list

# Show statistics summary
npm run cli -- stats

# Watch real-time alert stream (similar to tail -f)
npm run cli -- watch

# Confirm alert
npm run cli -- confirm <alertId>

# Mute alert
npm run cli -- mute <alertId>

# Resolve alert
npm run cli -- resolve <alertId>

# Manual escalation
npm run cli -- escalate <alertId>

# View alert history
npm run cli -- history

# JSON output (for script processing)
npm run cli -- list --json
npm run cli -- stats --json
```

## Directory Structure

```
icu-alert-router/
├── src/
│   ├── app.ts                      # Main program entry (initializes and starts all components)
│   ├── types/                       # TypeScript type definitions
│   │   ├── index.ts                # Core type exports
│   │   └── alert.ts                # Alert state machine state definitions
│   ├── routing-engine/             # Alert routing and state machine
│   │   ├── state-machine.ts        # AlertStateMachine class
│   │   └── router.ts               # AlertRouter class
│   ├── event-simulator/            # Equipment event simulator
│   │   ├── index.ts                # EventSimulator main class
│   │   ├── bed-config.ts           # ICU bed configuration
│   │   ├── equipment-types.ts      # Equipment type enums
│   │   ├── monitors.ts             # Monitor event generator
│   │   ├── ventilators.ts          # Ventilator event generator
│   │   └── infusion-pumps.ts       # Infusion pump event generator
│   ├── websocket-server/           # WebSocket server
│   │   ├── server.ts               # WebSocketServer class
│   │   └── alert-broadcaster.ts    # AlertBroadcaster (router → WS broadcast)
│   ├── dashboard/                  # Dashboard HTML page
│   │   └── index.html              # ICU dashboard (ECharts rendered)
│   └── cli/                        # CLI tool
│       └── index.ts                # commander.js CLI main entry
├── data/                           # Sample data
│   ├── bed-layout.json             # ICU bed configuration
│   ├── sample-events.json          # Sample alert events
│   └── equipment-config.json       # Equipment timeout threshold configuration
├── package.json
├── tsconfig.json
└── README.md
```

## Alert Levels and States

**Alert Levels**:

| Level    | Color | Description |
|----------|-------|-------------|
| Critical | Red   | Life-threatening, such as cardiac arrest, asphyxia, infusion occlusion |
| Severe   | Orange| Requires immediate attention, such as tachycardia/bradycardia, abnormal airway pressure |
| Normal   | Yellow| Requires attention, such as irregular heart rate, infusion nearly complete |

**Alert States**:

- **Triggered**: Initial alert state
- **Confirmed**: Duty personnel has acknowledged, sound alert stops
- **Muted**: Temporarily muted, not counted as active alert
- **Resolved**: Problem has been handled, alert ends
- **Escalated**: Auto-escalated to a higher level due to timeout without acknowledgment

## Deployment

```bash
# Docker deployment (recommended)
docker-compose up -d

# Verify service is running
curl http://localhost:8080/dashboard
```

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
