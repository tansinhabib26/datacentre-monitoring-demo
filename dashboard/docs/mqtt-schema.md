# MQTT telemetry contract

Shared by the dashboard and the ESP32 / Raspberry Pi sensor project.

| Item | Value |
|---|---|
| Broker (devices) | `broker.hivemq.com:1883` (public, no auth — demo only) |
| Broker (browser) | `wss://broker.hivemq.com:8884/mqtt` |
| Telemetry topic | `dcops-demo/lab1/rack/<RACK>/<POS>/env` |
| Status topic | `dcops-demo/lab1/rack/<RACK>/<POS>/status` (retained, last will: `online` / `offline`) |
| RACK | `R01`–`R08` (row A: R01–R04, row B: R05–R08) |
| POS | `cold-top`, `cold-mid`, `cold-bot`, `hot` |
| Rate | every 5 s |

## Payload

```json
{"site":"lab1","rack":"R04","pos":"cold-mid","aisle":"cold","device":"esp32-r04-cm",
 "temp_c":24.3,"humidity_pct":45.1,"dewpoint_c":11.6,"pressure_hpa":1012.4,"rssi":-61,"ts":1765563240}
```

- Required: `rack`, `pos` (or taken from the topic), `temp_c`.
- `ts` is Unix seconds UTC. `pressure_hpa` and `rssi` may be null or absent.

## How the dashboard uses it

- Rack **inlet** = highest fresh `cold-*` reading. Rack **outlet** = `hot` reading.
- Humidity / dew point from `cold-mid`, else any cold probe.
- No message for 30 s, or status `offline` → "Sensor not reporting" warning; rack falls back to simulated values.

## Thresholds (ASHRAE TC 9.9 class A1)

| Measure | Warning | Critical |
|---|---|---|
| Inlet temperature | > 27 °C | > 32 °C |
| Relative humidity | < 20 % or > 60 % | < 8 % or > 80 % |
| Dew point | outside −9 to 15 °C | |
