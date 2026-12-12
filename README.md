# Data centre operations demo

Portfolio projects by Tansin Habib for data centre operations technician roles: a live data hall monitoring console, an IoT rack sensor that feeds it real temperature and humidity readings over MQTT, and an interactive technician shift simulator.

**Data Hall 3D (real-time, with auto demo):** https://tansinhabib26.github.io/datacentre-monitoring-demo/datahall-3d/  
**Live dashboard:** https://tansinhabib26.github.io/datacentre-monitoring-demo/dashboard/  
**Technician shift simulator:** https://tansinhabib26.github.io/datacentre-monitoring-demo/technician-sim/

![Data Hall 3D](datahall-3d/docs/overview.jpg)

## Data Hall 3D

A real-time 3D model of a data hall that runs in the browser (Three.js, no build step):

- **8 racks** in two rows with cold-aisle containment, raised-floor tiles, an overhead fibre tray, **2 CRAC units** and a **UPS + battery** line-up.
- **Live airflow**: cold air rises from the floor tiles, passes through the servers and returns hot to the CRACs. Rack fronts glow by inlet temperature; a missing blanking panel shows as orange recirculation.
- **Alarms** with ASHRAE TC 9.9 thresholds and the 80% feed rule, each linked to a technician runbook. **Drills**: CRAC failure, utility power cut (UPS → generator → ATS), hot spot, PDU overload, dry air.
- **IoT over MQTT**: connects to a broker over secure WebSocket using the same topics and JSON as the [ESP32 / Raspberry Pi firmware](iot-sensor/). A **virtual ESP32** publishes readings when no hardware is around; live probes turn pink and the rack shows LIVE.
- **Technician shift in 3D**: the technician walks to the equipment and works six tickets: hot spot, smart-hands disk swap, **rack and stack** (rails, two-person lift, A/B power), **structured cabling** (NIC1 to switch port 12, SFP+ uplink, velcro, labels), fibre cross-connect and a PDU change under a MOP. You make each decision and get scored on safety, accuracy and SLA.
- **Live hand close-ups**: for every cable the camera follows a hand carrying the plug along its route into the numbered port (server NIC1, switch port 12, SFP+ 25, PDU A/B outlets).
- **Practice mode**: put the steps of six procedures in the right order, with hints, then watch the same job in 3D. Hands-on plan with real kit: [docs/rack-and-cabling-practice.md](docs/rack-and-cabling-practice.md).
- **Auto demo**: one button plays the whole shift with captions. Add `?demo` to the URL to start it directly.
- **Phones**: lite mode (fewer particles, no shadows) turns on for small, low-power devices and reduced motion; `?lite=1` forces it.

| | |
|---|---|
| ![Cold aisle](datahall-3d/docs/cold-aisle.jpg) | ![Technician ticket](datahall-3d/docs/technician.jpg) |
| ![IoT live](datahall-3d/docs/iot-live.jpg) | ![Power cut drill](datahall-3d/docs/drill.jpg) |
| ![Cabling close-up](datahall-3d/docs/cabling-closeup.jpg) | ![Practice mode](datahall-3d/docs/practice.jpg) |

![Dashboard](dashboard/docs/screenshot.png)

## Projects

| Folder | What it is |
|---|---|
| [datahall-3d/](datahall-3d/) | Real-time 3D data hall with airflow, alarms, drills, MQTT IoT sensors, technician tickets and an auto-play demo. |
| [dashboard/](dashboard/) | Web console for an 8-rack data hall: inlet/outlet temperature heatmap, humidity and dew point, A/B feed power, UPS and generator, CRAC units, PUE. ASHRAE-based alarms with acknowledge/escalate/clear, a runbook for every alarm, an event log, and fault drills (CRAC failure, utility outage, PDU overload, hot spot, dry air). |
| [iot-sensor/](iot-sensor/) | ESP32 / Raspberry Pi rack sensor that publishes JSON over MQTT, plus a Python simulator for running without hardware. |
| [technician-sim/](technician-sim/) | Interactive night-shift simulator: work a ticket queue (smart-hands disk swap, rack and stack, fibre cross-connect, PDU trip, hot spot, UPS on battery, visitor access, PDU change with MOP and rollback) and get scored on safety, accuracy and SLA, with an end-of-shift report. |

## Project guide

[Interview prep guide (PDF)](docs/interview-prep-guide.pdf): plain-English explanation of each project, the data centre concepts behind them, and common interview questions.

[Rack installation and cabling practice plan](docs/rack-and-cabling-practice.md): eight hands-on exercises with a small rack, patch panel and cable kit.

## How they connect

```
ESP32 / Raspberry Pi sensor ──MQTT──▶ broker.hivemq.com ──WebSocket──▶ dashboard / Data Hall 3D
   dcops-demo/lab1/rack/<R01-R08>/<cold-top|cold-mid|cold-bot|hot>/env
```

The shared message format is in [dashboard/docs/mqtt-schema.md](dashboard/docs/mqtt-schema.md).

## Skills shown

Environmental monitoring against ASHRAE TC 9.9 limits · hot/cold aisle containment · 2N power and PDU load management · UPS, generator and ATS operation · alarm triage and escalation · SOP-driven incident response · IoT sensors and MQTT telemetry · smart hands, rack and stack, fibre cross-connects · ESD, LOTO and safe working · change management with MOPs and rollback · physical security and access control.

## Publish on GitHub Pages

The `.github/workflows/pages.yml` workflow publishes the site on every push to `main` (Settings → Pages → Source: GitHub Actions). The 3D hall is served at `/datahall-3d/`, the dashboard at `/dashboard/` and the simulator at `/technician-sim/`.
