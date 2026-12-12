# Data centre operations demo

Portfolio projects by Tansin Habib for data centre operations technician roles: a live data hall monitoring console, an IoT rack sensor that feeds it real temperature and humidity readings over MQTT, and an interactive technician shift simulator.

**Live dashboard:** https://tansinhabib26.github.io/datacentre-monitoring-demo/dashboard/  
**Technician shift simulator:** https://tansinhabib26.github.io/datacentre-monitoring-demo/technician-sim/

![Dashboard](dashboard/docs/screenshot.png)

## Projects

| Folder | What it is |
|---|---|
| [dashboard/](dashboard/) | Web console for an 8-rack data hall: inlet/outlet temperature heatmap, humidity and dew point, A/B feed power, UPS and generator, CRAC units, PUE. ASHRAE-based alarms with acknowledge/escalate/clear, a runbook for every alarm, an event log, and fault drills (CRAC failure, utility outage, PDU overload, hot spot, dry air). |
| [iot-sensor/](iot-sensor/) | ESP32 / Raspberry Pi rack sensor that publishes JSON over MQTT, plus a Python simulator for running without hardware. |
| [technician-sim/](technician-sim/) | Interactive night-shift simulator: work a ticket queue (smart-hands disk swap, rack and stack, fibre cross-connect, PDU trip, hot spot, UPS on battery, visitor access, PDU change with MOP and rollback) and get scored on safety, accuracy and SLA, with an end-of-shift report. |

## Project guide

[Interview prep guide (PDF)](docs/interview-prep-guide.pdf): plain-English explanation of each project, the data centre concepts behind them, and common interview questions.

## How they connect

```
ESP32 / Raspberry Pi sensor ──MQTT──▶ broker.hivemq.com ──WebSocket──▶ dashboard
   dcops-demo/lab1/rack/<R01-R08>/<cold-top|cold-mid|cold-bot|hot>/env
```

The shared message format is in [dashboard/docs/mqtt-schema.md](dashboard/docs/mqtt-schema.md).

## Skills shown

Environmental monitoring against ASHRAE TC 9.9 limits · hot/cold aisle containment · 2N power and PDU load management · UPS, generator and ATS operation · alarm triage and escalation · SOP-driven incident response · IoT sensors and MQTT telemetry · smart hands, rack and stack, fibre cross-connects · ESD, LOTO and safe working · change management with MOPs and rollback · physical security and access control.

## Publish on GitHub Pages

Settings → Pages → Deploy from a branch → `main` / root. The dashboard is then served at `/dashboard/` and the simulator at `/technician-sim/`.
