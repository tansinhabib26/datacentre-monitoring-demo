#!/usr/bin/env python3
"""Data hall simulator: publishes realistic rack sensor data over MQTT, no hardware needed.

Simulates N racks x 4 sensors (cold-aisle top/mid/bottom + hot-aisle exhaust) with the
exact payload the ESP32 / Raspberry Pi sensors send. Inject faults to demo alerting:

  crac      CRAC unit failure: inlet temps on affected racks climb ~0.5 C per tick
  humidity  Humidifier fault: RH drifts high (condensation risk, dew point rises)
  dry       Low humidity: RH drops (electrostatic discharge risk)
  offline   One sensor stops and its Last Will "offline" status fires
  hotspot   Blanking panel missing: one rack's top inlet recirculates hot air

Examples:
  python3 simulate_racks.py                              # 8 racks, normal ops
  python3 simulate_racks.py --fault crac --fault-racks R03,R04 --fault-after 30
  python3 simulate_racks.py --broker localhost --interval 1
"""
import argparse
import json
import math
import random
import sys
import time

import paho.mqtt.client as mqtt

POSITIONS = {  # baseline inlet temp offset by height; hot aisle sees IT exhaust
    "cold-bot": -1.0,
    "cold-mid": 0.0,
    "cold-top": 1.2,
    "hot": 0.0,
}


A, B = 17.62, 243.12  # Magnus coefficients


def dew_point(t, rh):
    g = (A * t) / (B + t) + math.log(rh / 100.0)
    return (B * g) / (A - g)


def rh_from(t, td):
    """Relative humidity from dry-bulb and dew point. Same moisture in hotter air = lower RH."""
    return 100.0 * math.exp((A * td) / (B + td) - (A * t) / (B + t))


class Sensor:
    def __init__(self, site, rack, pos, rack_load_kw):
        self.site, self.rack, self.pos = site, rack, pos
        self.aisle = "hot" if pos == "hot" else "cold"
        self.device = f"sim-{rack}-{pos}".lower()
        self.base = f"dcops-demo/{site}/rack/{rack}/{pos}"
        self.load = rack_load_kw
        self.temp = self.target_temp(supply=21.0)
        self.td = random.uniform(8.5, 9.5)  # room dew point (absolute moisture), ~45 % RH at 21 C
        self.online = True

    def target_temp(self, supply):
        if self.aisle == "hot":
            return supply + 10 + self.load * 1.2  # delta-T across servers grows with load
        return supply + POSITIONS[self.pos]

    def step(self, supply, td_target, extra=0.0):
        # first-order lag toward target plus a little sensor noise
        target = self.target_temp(supply) + extra
        self.temp += (target - self.temp) * 0.25 + random.gauss(0, 0.08)
        self.td += (td_target - self.td) * 0.15 + random.gauss(0, 0.05)
        self.td = min(self.td, self.temp - 0.1)

    @property
    def rh(self):
        return max(1.0, min(99.0, rh_from(self.temp, self.td) + random.gauss(0, 0.3)))

    def payload(self):
        rh = self.rh
        return {
            "site": self.site, "rack": self.rack, "pos": self.pos, "aisle": self.aisle,
            "device": self.device,
            "temp_c": round(self.temp, 1), "humidity_pct": round(rh, 1),
            "dewpoint_c": round(dew_point(self.temp, rh), 1),
            "pressure_hpa": round(1013.2 + random.gauss(0, 0.3), 1),
            "rssi": random.randint(-72, -48),
            "ts": int(time.time()),
        }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--broker", default="broker.hivemq.com")
    ap.add_argument("--port", type=int, default=1883)
    ap.add_argument("--site", default="lab1")
    ap.add_argument("--racks", type=int, default=8)
    ap.add_argument("--interval", type=float, default=5.0, help="seconds between publishes")
    ap.add_argument("--fault", choices=["none", "crac", "humidity", "dry", "offline", "hotspot"], default="none")
    ap.add_argument("--fault-racks", default="R04", help="comma-separated racks the fault hits")
    ap.add_argument("--fault-after", type=float, default=20, help="seconds of normal running before the fault")
    ap.add_argument("--duration", type=float, default=0, help="stop after N seconds (0 = forever)")
    ap.add_argument("--quiet", action="store_true")
    args = ap.parse_args()

    random.seed()
    racks = [f"R{i:02d}" for i in range(1, args.racks + 1)]
    sensors = [Sensor(args.site, r, p, rack_load_kw=random.uniform(3, 8)) for r in racks for p in POSITIONS]
    fault_racks = {r.strip().upper() for r in args.fault_racks.split(",")}

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=f"dcops-sim-{random.randint(0, 99999)}")
    client.connect(args.broker, args.port, keepalive=30)
    client.loop_start()
    for s in sensors:
        client.publish(f"{s.base}/status", "online", qos=1, retain=True)

    print(f"Simulating {len(racks)} racks / {len(sensors)} sensors -> {args.broker}:{args.port} "
          f"topic dcops-demo/{args.site}/rack/+/+/env  fault={args.fault}", file=sys.stderr)

    start = time.time()
    fault_ticks = 0
    try:
        while True:
            elapsed = time.time() - start
            if args.duration and elapsed >= args.duration:
                break
            faulting = args.fault != "none" and elapsed >= args.fault_after
            if faulting:
                fault_ticks += 1
                if fault_ticks == 1:
                    print(f"*** FAULT INJECTED: {args.fault} on {','.join(sorted(fault_racks))}", file=sys.stderr)

            for s in sensors:
                hit = faulting and s.rack in fault_racks
                supply, td_target, extra = 21.0, 9.0, 0.0
                if hit and args.fault == "crac":
                    supply += min(fault_ticks * 0.5, 16)  # cooling lost, room heats up
                elif hit and args.fault == "humidity":
                    td_target = 18.5  # humidifier stuck on: dew point and RH climb
                elif hit and args.fault == "dry":
                    td_target = -19.0  # humidifier failed in winter: very dry air
                elif hit and args.fault == "hotspot" and s.pos == "cold-top":
                    extra = min(fault_ticks * 0.6, 12)  # hot air recirculating over the top
                elif hit and args.fault == "offline" and s.pos == "cold-mid" and s.online:
                    s.online = False
                    client.publish(f"{s.base}/status", "offline", qos=1, retain=True)

                if not s.online:
                    continue
                s.step(supply, td_target, extra)
                msg = json.dumps(s.payload())
                client.publish(f"{s.base}/env", msg)
                if not args.quiet:
                    print(f"{s.base}/env {msg}")
            time.sleep(args.interval)
    except KeyboardInterrupt:
        pass
    finally:
        for s in sensors:
            client.publish(f"{s.base}/status", "offline", qos=1, retain=True)
        time.sleep(0.5)
        client.loop_stop()
        client.disconnect()


if __name__ == "__main__":
    main()
