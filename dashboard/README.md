# Data centre monitoring dashboard

A live data hall monitoring console built as a portfolio project for data centre operations technician roles. It simulates IoT sensors across eight racks, raises alarms against ASHRAE thermal limits, and links every alarm to the runbook a technician would follow. Real ESP32 / Raspberry Pi sensors can feed it over MQTT.

**Live demo:** https://tansinhabib26.github.io/datacentre-monitoring-demo/dashboard/

![Dashboard screenshot](docs/screenshot.png)

## What it shows

| Area | What a technician sees |
|---|---|
| Floor plan heatmap | 8 racks in a contained cold aisle, coloured by inlet temperature, two CRAC units at the row ends |
| Rack detail | Inlet / outlet temperature, ΔT, humidity, dew point, A and B feed load, 3-minute trend |
| Power and cooling | UPS mode, load and battery; CRAC supply / return air and fan speed; live PUE |
| Alarms | Warning / critical severity, acknowledge, auto-escalate and auto-clear with hysteresis |
| Runbooks | Step-by-step SOP and escalation path for each alarm type |
| Event log | Timestamped audit trail of every alarm, acknowledgement, drill and recovery |

## Fault drills

Click a drill and watch how the hall reacts:

- **Fail CRAC-2** – racks nearest the failed unit heat up first; the remaining unit ramps to 100 % fan.
- **Cut utility power** – UPS goes to battery, cooling compressors drop out, generator starts and the ATS transfers, then utility returns.
- **Overload rack R06** – a new server pushes the rack above 80 % of one feed, so 2N redundancy is lost.
- **Missing blanking panel R02** – hot exhaust recirculates and creates a local hot spot.
- **Dry air** – humidifier fault drives humidity below the ESD threshold.

## Concepts demonstrated

- ASHRAE TC 9.9 A1 recommended (18–27 °C) and allowable (15–32 °C, 8–80 % RH) envelopes
- Hot / cold aisle containment and recirculation
- 2N power: A+B feeds and the 80 % single-feed rule
- UPS → generator → ATS sequence during a utility failure
- PUE = total facility power ÷ IT power
- Alarm management: acknowledge, escalate, clear, audit
- IoT telemetry over MQTT (see [docs/mqtt-schema.md](docs/mqtt-schema.md); the sensor build lives in [../iot-sensor](../iot-sensor))

## Connect real sensors

1. Flash an ESP32 or Raspberry Pi with a temperature/humidity sensor (e.g. SHT31, BME280) to publish to `dcops-demo/lab1/rack/R04/cold-mid/env` on `broker.hivemq.com`.
2. Open the live demo, scroll to **Connect real sensors**, and press **Connect**.
3. The rack turns **LIVE** on the floor plan and uses your readings.

No hardware? Use **Paste a payload** on the page, or publish a test message:

```bash
pip install paho-mqtt
python dashboard/tools/publish_test.py --rack R04 --temp 29.5
```

## Run locally

It is a single HTML file with no build step.

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Tech

HTML, CSS and vanilla JavaScript; [MQTT.js](https://github.com/mqttjs/MQTT.js) over WebSocket, loaded only when you connect. Hosted on GitHub Pages.

---
Built by Tansin Habib. Simulated data; thresholds are typical values, real sites set their own in the SLA.
