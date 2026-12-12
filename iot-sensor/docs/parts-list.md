# Parts list

Prices are rough street prices (late 2026) from hobby suppliers such as The Pi Hut, Pimoroni, Adafruit, AliExpress or Amazon. Clones are cheaper; branded breakouts are more reliable.

## Option A: ESP32 node (recommended, about £15 / $18 per sensor)

| Part | Qty | Approx. cost | Notes |
|---|---|---|---|
| ESP32 dev board (ESP32-DevKitC / WROOM-32) | 1 | £5–10 / $6–12 | Wi-Fi built in, USB powered |
| BME280 breakout (I2C, 3.3 V) | 1 | £4–12 / $5–15 | Temp, humidity and pressure. Make sure it says **BME**280, not BMP280 (no humidity) |
| *or* DHT22 / AM2302 module | 1 | £3–6 / $4–8 | Cheaper, slower (one read per 2 s), less accurate |
| Jumper wires (female–female) | 4 | £1 | |
| Micro-USB / USB-C cable + 5 V USB supply | 1 | £3–5 | A spare USB port on a server or PDU-fed USB hub works in a lab |
| Optional: small project box + Velcro / cable ties | 1 | £2–4 | Mount on the rack front door (cold aisle) or rear (hot aisle) |

Four nodes per rack (cold top / mid / bottom, hot aisle) is about £60 / $72 per rack.

## Option B: Raspberry Pi node (about £25–60 / $30–75)

| Part | Qty | Approx. cost | Notes |
|---|---|---|---|
| Raspberry Pi Zero 2 W (or any Pi 3/4/5) | 1 | £15–55 / $15–60 | Runs `raspberry-pi/rack_sensor.py` |
| microSD card 16 GB+ | 1 | £5 | Raspberry Pi OS Lite |
| BME280 or DHT22 | 1 | £3–12 | As above |
| Jumper wires, 5 V supply | | £5 | |

## Option C: no hardware (£0)

Run `simulator/simulate_racks.py`. It publishes 8 racks × 4 sensors with exactly the same payload.
