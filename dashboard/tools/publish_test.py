"""Publish one test reading in the dashboard's MQTT format.

Usage: python tools/publish_test.py --rack R04 --pos cold-mid --temp 29.5 --rh 40
"""
import argparse, json, math, time
import paho.mqtt.publish as publish

ap = argparse.ArgumentParser()
ap.add_argument("--host", default="broker.hivemq.com")
ap.add_argument("--rack", default="R04")
ap.add_argument("--pos", default="cold-mid", choices=["cold-top", "cold-mid", "cold-bot", "hot"])
ap.add_argument("--temp", type=float, default=24.3)
ap.add_argument("--rh", type=float, default=45.0)
a = ap.parse_args()

g = math.log(a.rh / 100) + 17.62 * a.temp / (243.12 + a.temp)
dp = 243.12 * g / (17.62 - g)
msg = {"site": "lab1", "rack": a.rack, "pos": a.pos, "aisle": "hot" if a.pos == "hot" else "cold",
       "device": "test-publisher", "temp_c": a.temp, "humidity_pct": a.rh,
       "dewpoint_c": round(dp, 1), "ts": int(time.time())}
topic = f"dcops-demo/lab1/rack/{a.rack}/{a.pos}/env"
publish.single(topic, json.dumps(msg), hostname=a.host, port=1883)
print("sent", topic, msg)
