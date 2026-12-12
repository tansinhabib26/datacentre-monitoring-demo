# Wiring

All sensors run at **3.3 V**. Never feed a BME280 breakout 5 V unless it has its own regulator.

## ESP32 + BME280 (I2C)

```
 ESP32 DevKit                 BME280 breakout
 ┌──────────────┐             ┌────────────┐
 │         3V3  ├─────────────┤ VIN / VCC  │
 │         GND  ├─────────────┤ GND        │
 │  GPIO21 SDA  ├─────────────┤ SDA        │
 │  GPIO22 SCL  ├─────────────┤ SCL        │
 └──────────────┘             └────────────┘
 I2C address 0x76 (or 0x77 if SDO is tied high). The firmware tries both.
```

## ESP32 + DHT22

```
 ESP32 DevKit                 DHT22 / AM2302
 ┌──────────────┐             ┌────────────┐
 │         3V3  ├─────────────┤ + (VCC)    │
 │       GPIO4  ├──────┬──────┤ OUT (DATA) │
 │              │     [10k]   │            │
 │         3V3  ├──────┘      │            │
 │         GND  ├─────────────┤ - (GND)    │
 └──────────────┘             └────────────┘
 Most 3-pin DHT22 modules already have the 10 kΩ pull-up on board.
```

## Raspberry Pi + BME280

| BME280 | Pi header pin |
|---|---|
| VIN | Pin 1 (3V3) |
| GND | Pin 6 (GND) |
| SDA | Pin 3 (GPIO2 / SDA1) |
| SCL | Pin 5 (GPIO3 / SCL1) |

Enable I2C with `sudo raspi-config` → Interface Options → I2C, then check with `i2cdetect -y 1` (expect `76` or `77`).

## Raspberry Pi + DHT22

| DHT22 | Pi header pin |
|---|---|
| + | Pin 1 (3V3) |
| OUT | Pin 7 (GPIO4) |
| - | Pin 9 (GND) |

## Where to mount in a rack

```
        COLD AISLE (front)          HOT AISLE (rear)
        ┌─────────────────┐
  top → │ ● cold-top      │
        │                 │
  mid → │ ● cold-mid      │ ─── servers ───►  ● hot  (exhaust, mid height)
        │                 │
  bot → │ ● cold-bot      │
        └─────────────────┘
   perforated floor tile / CRAC supply
```

ASHRAE measures inlet temperature at the server air intake, so the three cold-aisle sensors sit on the front door about 5 cm from the equipment at top, middle and bottom. The top sensor is usually the first to spot hot-air recirculation over the rack.
