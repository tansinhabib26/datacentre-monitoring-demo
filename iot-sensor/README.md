# DC Rack Environment Sensor (IoT + MQTT)

Hot/cold-aisle temperature and humidity monitoring for data centre racks, built the way a DC operations technician would think about it: sensors at the server inlet, ASHRAE thermal limits, last-will "sensor offline" detection, and alerts that tell you what to check.

- **ESP32 firmware** (PlatformIO, BME280 or DHT22) publishing JSON over MQTT
- **Raspberry Pi** alternative in Python, same payload
- **Simulator**: 8 racks × 4 sensors with injectable faults (CRAC failure, humidity, hotspot, sensor offline), so the whole thing demos with **no hardware**
- **Alert monitor**: subscribes to every sensor and prints ASHRAE-based alerts with a runbook action
- Feeds the live web dashboard in [`../dashboard`](../dashboard) over MQTT/WebSocket (schema: [`../dashboard/docs/mqtt-schema.md`](../dashboard/docs/mqtt-schema.md))

## Why this matters in a data hall

| What it watches | Why a DC tech cares |
|---|---|
| **Cold-aisle inlet temp** at top / mid / bottom | Servers are rated on *inlet* air. ASHRAE A1 recommended range is **18–27 °C**, allowable up to **32 °C**. A hot top sensor with a cool bottom one usually means hot-air recirculation: missing blanking panels or a gap in containment. |
| **Hot-aisle exhaust** | Exhaust minus inlet (ΔT) tracks IT load. A sudden jump points to failed server fans or a rack drawing more power than planned. |
| **Humidity and dew point** | Too wet (dew point > 15 °C, RH > 60 %) risks condensation and corrosion. Too dry (RH < 20 %) raises electrostatic-discharge risk when you handle hardware. ASHRAE uses dew point because RH changes with temperature even when moisture doesn't. |
| **Sensor heartbeat (MQTT Last Will)** | A dead sensor is a blind spot. The broker publishes `offline` automatically if a node drops, so it's alerted on like any other fault. |

## Architecture

```mermaid
flowchart LR
  subgraph Rack["Rack R01–R08"]
    A[ESP32 + BME280<br/>cold-top/mid/bot]
    B[ESP32 + BME280<br/>hot aisle]
  end
  P[Raspberry Pi + sensor] --> M
  S[Python simulator<br/>no hardware] --> M
  A -- MQTT 1883 --> M[(MQTT broker<br/>broker.hivemq.com)]
  B -- MQTT 1883 --> M
  M -- MQTT --> AL[alert_monitor.py<br/>ASHRAE rules + runbook]
  M -- WebSocket 8884 --> D[Live DC dashboard<br/>browser]
```

## MQTT contract

| | |
|---|---|
| Broker | `broker.hivemq.com` (public demo broker, no auth). TCP `1883`, browsers use `wss://broker.hivemq.com:8884/mqtt` |
| Telemetry | `dcops-demo/<site>/rack/<RACK>/<POS>/env` every 5 s |
| Status | `dcops-demo/<site>/rack/<RACK>/<POS>/status` → `online` / `offline` (retained, set as MQTT Last Will) |
| `RACK` | `R01` … `R08` |
| `POS` | `cold-top`, `cold-mid`, `cold-bot`, `hot` |

```json
{
  "site": "lab1", "rack": "R04", "pos": "cold-mid", "aisle": "cold",
  "device": "esp32-r04-cold-mid-a1b2",
  "temp_c": 24.3, "humidity_pct": 45.1, "dewpoint_c": 11.6,
  "pressure_hpa": 1012.4, "rssi": -61, "ts": 1765563240
}
```

`ts` is Unix seconds (UTC). `pressure_hpa` is `null` on a DHT22; `rssi` is `null` on a wired Pi.

## Quick start: no hardware (2 minutes)

```bash
git clone https://github.com/tansinhabib26/datacentre-monitoring-demo.git
cd datacentre-monitoring-demo/iot-sensor
python3 -m venv .venv && source .venv/bin/activate
pip install -r simulator/requirements.txt

# terminal 1: watch for alerts
python3 tools/alert_monitor.py

# terminal 2: run the data hall, then lose a CRAC unit on racks R03 and R04 after 30 s
python3 simulator/simulate_racks.py --fault crac --fault-racks R03,R04 --fault-after 30
```

Other faults: `--fault humidity`, `--fault dry`, `--fault hotspot`, `--fault offline`. Use `--broker localhost` if you run your own Mosquitto.

Example alert output (CRAC failure on R02, from a real test run):

```
18:17:03 [WARN] R02/cold-top: Inlet above ASHRAE recommended (27 C), temp_c=27.3  -> Check floor tiles / blanking panels on this rack, look for hot-air recirculation, verify CRAC setpoint
18:17:05 [WARN] R02/hot: Hot-aisle exhaust above 45 C, temp_c=45.4  -> Check rack power draw on PDU, failed server fans, hot-aisle containment doors closed
18:17:06 [CRIT] R02/cold-top: Inlet above A1 allowable (32 C), temp_c=32.3  -> Check CRAC/CRAH status and alarms, confirm chilled water flow, escalate to facilities, consider shedding load
[CRIT] dcops-demo/lab1/rack/R02/cold-mid: sensor OFFLINE  -> Check node power / PoE / Wi-Fi, treat rack as unmonitored until restored
```

## ESP32 build

1. Install [PlatformIO](https://platformio.org/install) (VS Code extension or `pip install platformio`).
2. Wire the sensor: see [docs/wiring.md](docs/wiring.md).
3. `cp firmware/esp32/include/config.example.h firmware/esp32/include/config.h` and set Wi-Fi, rack ID and position.
4. Flash and watch:
   ```bash
   cd firmware/esp32
   pio run -e bme280 -t upload     # or -e dht22
   pio device monitor
   ```

## Raspberry Pi build

```bash
sudo raspi-config   # Interface Options -> I2C -> enable (for BME280)
python3 -m venv .venv && source .venv/bin/activate
pip install -r raspberry-pi/requirements.txt
python3 raspberry-pi/rack_sensor.py --sensor bme280 --rack R04 --pos cold-mid
```

## Alert thresholds

Based on ASHRAE TC 9.9 thermal guidelines, Class A1, measured at server inlet.

| Metric | Warn | Critical |
|---|---|---|
| Inlet temp | > 27 °C or < 18 °C | > 32 °C |
| Hot-aisle exhaust | > 45 °C | |
| Relative humidity | > 60 % or < 20 % | > 80 % or < 8 % |
| Dew point | > 15 °C | > 17 °C |
| Sensor status | | `offline` (Last Will) |

Alerts clear only after 3 consecutive good readings, so a value sitting on a threshold doesn't flap.

## Parts and cost

About **£15 / $18 per ESP32 sensor node**, or £0 with the simulator. Full list: [docs/parts-list.md](docs/parts-list.md).

## Production notes

This is a demo on a public broker. In a real facility you would:
- run a private broker (Mosquitto / EMQX) with TLS and per-device credentials on the OOB / management VLAN
- forward readings to the DCIM or BMS (e.g. via Telegraf → InfluxDB → Grafana, or SNMP/Modbus gateways)
- route critical alerts to the on-call rota and log every alert against an incident ticket
- calibrate sensors against a reference probe and record it in the asset register

## Repository layout

```
firmware/esp32/      PlatformIO project (src/main.cpp, include/config.example.h)
raspberry-pi/        rack_sensor.py + requirements.txt
simulator/           simulate_racks.py: 8 racks, fault injection
tools/               alert_monitor.py: ASHRAE alerting with runbook hints
docs/                wiring.md, parts-list.md
```

## Status

The simulator, alert monitor and MQTT contract are tested end to end against a local broker (all six fault modes). The ESP32 and Raspberry Pi code follows the standard Adafruit / PubSubClient APIs but hasn't been flashed to hardware yet.

## License

MIT, see [../LICENSE](../LICENSE).
