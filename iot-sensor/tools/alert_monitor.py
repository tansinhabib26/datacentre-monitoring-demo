#!/usr/bin/env python3
"""Console alert monitor: subscribes to all rack sensors and raises ASHRAE-based alerts.

This is what a DC ops technician watches for. Each alert prints the runbook step.

    python3 alert_monitor.py                      # public broker
    python3 alert_monitor.py --broker localhost
"""
import argparse
import json
import time

import paho.mqtt.client as mqtt

# ASHRAE TC 9.9 thermal guidelines, Class A1 (typical enterprise data hall)
# Recommended envelope: 18-27 C inlet, dew point -9 to 15 C, RH <= 60 %
# Allowable A1: 15-32 C inlet, RH 8-80 %, max dew point 17 C
# All limits apply to server INLET (cold aisle); hot-aisle RH is naturally low.
RULES = [
    # (field, test, severity, message, runbook)
    ("temp_c",       lambda v, a: a == "cold" and v > 32, "CRIT", "Inlet above A1 allowable (32 C)",
     "Check CRAC/CRAH status and alarms, confirm chilled water flow, escalate to facilities, consider shedding load"),
    ("temp_c",       lambda v, a: a == "cold" and v > 27, "WARN", "Inlet above ASHRAE recommended (27 C)",
     "Check floor tiles / blanking panels on this rack, look for hot-air recirculation, verify CRAC setpoint"),
    ("temp_c",       lambda v, a: a == "cold" and v < 18, "WARN", "Inlet below recommended (18 C)",
     "Overcooling: check CRAC setpoint and perforated tile placement (wasted energy, condensation risk)"),
    ("temp_c",       lambda v, a: a == "hot" and v > 45, "WARN", "Hot-aisle exhaust above 45 C",
     "Check rack power draw on PDU, failed server fans, hot-aisle containment doors closed"),
    ("dewpoint_c",   lambda v, a: a == "cold" and v > 17, "CRIT", "Dew point above A1 allowable (17 C)",
     "Condensation risk: check humidifier, CRAC dehumidify mode, water leak sensors"),
    ("dewpoint_c",   lambda v, a: a == "cold" and v > 15, "WARN", "Dew point above recommended (15 C)",
     "Check humidifier and CRAC humidity control"),
    ("humidity_pct", lambda v, a: a == "cold" and v > 80, "CRIT", "RH above A1 allowable (80 %)",
     "Condensation / corrosion risk: inspect humidifier, escalate to facilities"),
    ("humidity_pct", lambda v, a: a == "cold" and v > 60, "WARN", "RH above recommended (60 %)",
     "Check humidifier and CRAC humidity setpoint"),
    ("humidity_pct", lambda v, a: a == "cold" and v < 8, "CRIT", "RH below A1 allowable (8 %)",
     "ESD risk: use wrist straps for any hands-on work, check humidifier supply"),
    ("humidity_pct", lambda v, a: a == "cold" and v < 20, "WARN", "RH below 20 % (site low-humidity limit)",
     "Dry air: ESD precautions for hands-on work, check humidifier"),
]

active = {}  # (rack/pos, field) -> active alert text
clean = {}   # (rack/pos, field) -> consecutive in-range readings
CLEAR_AFTER = 3  # hysteresis: need 3 good readings before clearing, stops flapping


def on_message(client, userdata, msg):
    topic = msg.topic
    if topic.endswith("/status"):
        state = msg.payload.decode()
        if state == "offline":
            print(f"[CRIT] {topic.rsplit('/', 1)[0]}: sensor OFFLINE  -> Check node power / PoE / Wi-Fi, "
                  "treat rack as unmonitored until restored", flush=True)
        return
    try:
        d = json.loads(msg.payload)
    except ValueError:
        return
    where = f"{d.get('rack')}/{d.get('pos')}"
    aisle = d.get("aisle")
    for field in dict.fromkeys(r[0] for r in RULES):
        v = d.get(field)
        if v is None:
            continue
        key = (where, field)
        # rules are ordered most severe first, so the first match is the one to report
        hit = next((r for r in RULES if r[0] == field and r[1](v, aisle)), None)
        if hit:
            clean[key] = 0
            _, _, sev, text, runbook = hit
            if active.get(key) != text:
                active[key] = text
                ts = time.strftime("%H:%M:%S", time.localtime(d.get("ts", time.time())))
                print(f"{ts} [{sev}] {where}: {text}, {field}={v}  -> {runbook}", flush=True)
        elif key in active:
            clean[key] = clean.get(key, 0) + 1
            if clean[key] < CLEAR_AFTER:
                continue
            print(f"[OK]   {where}: {field} back in range ({v})", flush=True)
            active.pop(key)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--broker", default="broker.hivemq.com")
    ap.add_argument("--port", type=int, default=1883)
    ap.add_argument("--site", default="lab1")
    args = ap.parse_args()
    c = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    c.on_message = on_message
    c.on_connect = lambda cl, u, f, rc, p: cl.subscribe(f"dcops-demo/{args.site}/rack/+/+/#")
    c.connect(args.broker, args.port, keepalive=30)
    print(f"Watching dcops-demo/{args.site}/rack/+/+/# on {args.broker}  (Ctrl+C to stop)")
    c.loop_forever()


if __name__ == "__main__":
    main()
