#!/usr/bin/env python3
"""Raspberry Pi rack environment sensor.

Reads a BME280 (I2C) or DHT22 (GPIO) and publishes the same JSON payload as the
ESP32 firmware, so the dashboard cannot tell them apart.

    pip install -r requirements.txt
    python3 rack_sensor.py --sensor bme280 --rack R04 --pos cold-mid
"""
import argparse
import json
import math
import socket
import time

import paho.mqtt.client as mqtt


def dew_point(t: float, rh: float) -> float:
    a, b = 17.62, 243.12
    g = (a * t) / (b + t) + math.log(rh / 100.0)
    return (b * g) / (a - g)


class BME280Reader:
    def __init__(self):
        import board
        from adafruit_bme280 import basic as adafruit_bme280
        i2c = board.I2C()
        try:
            self.dev = adafruit_bme280.Adafruit_BME280_I2C(i2c, address=0x76)
        except ValueError:
            self.dev = adafruit_bme280.Adafruit_BME280_I2C(i2c, address=0x77)

    def read(self):
        return self.dev.temperature, self.dev.relative_humidity, self.dev.pressure


class DHT22Reader:
    def __init__(self, pin: int):
        import board
        import adafruit_dht
        self.dev = adafruit_dht.DHT22(getattr(board, f"D{pin}"), use_pulseio=False)

    def read(self):
        # DHT22 occasionally fails a read; retry a few times.
        for _ in range(5):
            try:
                t, rh = self.dev.temperature, self.dev.humidity
                if t is not None and rh is not None:
                    return t, rh, None
            except RuntimeError:
                pass
            time.sleep(2)
        raise RuntimeError("DHT22 read failed")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--sensor", choices=["bme280", "dht22"], default="bme280")
    ap.add_argument("--dht-pin", type=int, default=4, help="BCM GPIO for DHT22 data")
    ap.add_argument("--broker", default="broker.hivemq.com")
    ap.add_argument("--port", type=int, default=1883)
    ap.add_argument("--site", default="lab1")
    ap.add_argument("--rack", default="R04")
    ap.add_argument("--pos", default="cold-mid", choices=["cold-top", "cold-mid", "cold-bot", "hot"])
    ap.add_argument("--interval", type=float, default=5.0)
    args = ap.parse_args()

    reader = BME280Reader() if args.sensor == "bme280" else DHT22Reader(args.dht_pin)
    aisle = "hot" if args.pos == "hot" else "cold"
    device = f"rpi-{args.rack}-{args.pos}-{socket.gethostname()}".lower()
    base = f"dcops-demo/{args.site}/rack/{args.rack}/{args.pos}"

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=device)
    client.will_set(f"{base}/status", "offline", qos=1, retain=True)
    client.on_connect = lambda c, u, f, rc, p: c.publish(f"{base}/status", "online", qos=1, retain=True)
    client.connect(args.broker, args.port, keepalive=30)
    client.loop_start()
    print(f"Publishing to {base}/env via {args.broker}:{args.port}  (Ctrl+C to stop)")

    try:
        while True:
            try:
                t, rh, p = reader.read()
            except RuntimeError as e:
                print("!!", e)
                time.sleep(args.interval)
                continue
            payload = {
                "site": args.site, "rack": args.rack, "pos": args.pos, "aisle": aisle,
                "device": device,
                "temp_c": round(t, 1), "humidity_pct": round(rh, 1),
                "dewpoint_c": round(dew_point(t, rh), 1),
                "pressure_hpa": round(p, 1) if p is not None else None,
                "rssi": None, "ts": int(time.time()),
            }
            client.publish(f"{base}/env", json.dumps(payload))
            print("->", json.dumps(payload))
            time.sleep(args.interval)
    except KeyboardInterrupt:
        client.publish(f"{base}/status", "offline", qos=1, retain=True).wait_for_publish(2)
        client.loop_stop()
        client.disconnect()


if __name__ == "__main__":
    main()
