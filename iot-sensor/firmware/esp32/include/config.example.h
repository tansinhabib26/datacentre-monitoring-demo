// Copy this file to config.h and fill in your values.
// config.h is git-ignored so your Wi-Fi password never lands on GitHub.
#pragma once

#define WIFI_SSID      "your-wifi"
#define WIFI_PASSWORD  "your-password"

// Public demo broker (no auth). Swap for your own Mosquitto in production.
#define MQTT_HOST      "broker.hivemq.com"
#define MQTT_PORT      1883
#define MQTT_USER      ""
#define MQTT_PASS      ""

// Where this sensor sits. Topic becomes:
//   dcops-demo/<SITE>/rack/<RACK>/<POS>/env
#define SITE_ID        "lab1"
#define RACK_ID        "R04"
#define POSITION       "cold-mid"   // cold-top | cold-mid | cold-bot | hot
#define AISLE          "cold"       // cold | hot

#define PUBLISH_INTERVAL_MS 5000

// Wiring (see docs/wiring.md)
#define I2C_SDA 21
#define I2C_SCL 22
#define DHT_PIN 4
#define STATUS_LED 2   // on-board LED on most ESP32 dev boards
