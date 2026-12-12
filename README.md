# Data centre operations demo

Portfolio projects by Tansin Habib for data centre operations technician roles: a live data hall monitoring console, and an IoT rack sensor that feeds it real temperature and humidity readings over MQTT.

**Live dashboard:** https://tansinhabib26.github.io/datacentre-monitoring-demo/dashboard/

![Dashboard](dashboard/docs/screenshot.png)

## Projects

| Folder | What it is |
|---|---|
| [dashboard/](dashboard/) | Web console for an 8-rack data hall: inlet/outlet temperature heatmap, humidity and dew point, A/B feed power, UPS and generator, CRAC units, PUE. ASHRAE-based alarms with acknowledge/escalate/clear, a runbook for every alarm, an event log, and fault drills (CRAC failure, utility outage, PDU overload, hot spot, dry air). |
| [iot-sensor/](iot-sensor/) | ESP32 / Raspberry Pi rack sensor that publishes JSON over MQTT, plus a Python simulator for running without hardware. |

## How they connect

```
ESP32 / Raspberry Pi sensor ──MQTT──▶ broker.hivemq.com ──WebSocket──▶ dashboard
   dcops-demo/lab1/rack/<R01-R08>/<cold-top|cold-mid|cold-bot|hot>/env
```

The shared message format is in [dashboard/docs/mqtt-schema.md](dashboard/docs/mqtt-schema.md).

## Skills shown

Environmental monitoring against ASHRAE TC 9.9 limits · hot/cold aisle containment · 2N power and PDU load management · UPS, generator and ATS operation · alarm triage and escalation · SOP-driven incident response · IoT sensors and MQTT telemetry.

## Publish on GitHub Pages

Settings → Pages → Deploy from a branch → `main` / root. The dashboard is then served at `/dashboard/`.
