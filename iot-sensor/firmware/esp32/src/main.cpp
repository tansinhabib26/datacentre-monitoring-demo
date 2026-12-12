// ESP32 data centre rack environment sensor
// Reads temperature / humidity (and pressure on BME280) and publishes JSON over MQTT.
// Uses an MQTT Last Will so the monitoring dashboard sees "offline" if the node dies.

#include <Arduino.h>
#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <time.h>
#include <math.h>
#include "config.h"

#if defined(SENSOR_BME280)
  #include <Wire.h>
  #include <Adafruit_BME280.h>
  Adafruit_BME280 bme;
#elif defined(SENSOR_DHT22)
  #include <DHT.h>
  DHT dht(DHT_PIN, DHT22);
#else
  #error "Build with -D SENSOR_BME280 or -D SENSOR_DHT22 (see platformio.ini)"
#endif

WiFiClient net;
PubSubClient mqtt(net);

String baseTopic, envTopic, statusTopic, deviceId;
unsigned long lastPublish = 0;

// Magnus formula: dew point matters as much as RH in a data hall (ASHRAE uses it).
float dewPoint(float t, float rh) {
  const float a = 17.62f, b = 243.12f;
  float g = (a * t) / (b + t) + logf(rh / 100.0f);
  return (b * g) / (a - g);
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  Serial.printf("WiFi: connecting to %s", WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print("."); }
  Serial.printf("\nWiFi: %s  RSSI %d dBm\n", WiFi.localIP().toString().c_str(), WiFi.RSSI());
}

void connectMQTT() {
  while (!mqtt.connected()) {
    Serial.printf("MQTT: connecting to %s:%d as %s\n", MQTT_HOST, MQTT_PORT, deviceId.c_str());
    // Last Will: broker publishes retained "offline" if we drop without saying goodbye.
    bool ok = mqtt.connect(deviceId.c_str(),
                           strlen(MQTT_USER) ? MQTT_USER : nullptr,
                           strlen(MQTT_PASS) ? MQTT_PASS : nullptr,
                           statusTopic.c_str(), 1, true, "offline");
    if (ok) {
      mqtt.publish(statusTopic.c_str(), "online", true);
      Serial.println("MQTT: connected");
    } else {
      Serial.printf("MQTT: failed rc=%d, retry in 5 s\n", mqtt.state());
      delay(5000);
    }
  }
}

bool readSensor(float &t, float &rh, float &p) {
#if defined(SENSOR_BME280)
  t = bme.readTemperature();
  rh = bme.readHumidity();
  p = bme.readPressure() / 100.0f;
#else
  t = dht.readTemperature();
  rh = dht.readHumidity();
  p = NAN;
#endif
  return !(isnan(t) || isnan(rh));
}

void setup() {
  Serial.begin(115200);
  pinMode(STATUS_LED, OUTPUT);

  String mac = WiFi.macAddress(); mac.replace(":", "");
  deviceId = "esp32-" + String(RACK_ID) + "-" + String(POSITION) + "-" + mac.substring(8);
  deviceId.toLowerCase();
  baseTopic   = "dcops-demo/" + String(SITE_ID) + "/rack/" + String(RACK_ID) + "/" + String(POSITION);
  envTopic    = baseTopic + "/env";
  statusTopic = baseTopic + "/status";

#if defined(SENSOR_BME280)
  Wire.begin(I2C_SDA, I2C_SCL);
  if (!bme.begin(0x76) && !bme.begin(0x77)) {
    Serial.println("BME280 not found at 0x76/0x77, check wiring");
  }
#else
  dht.begin();
#endif

  connectWiFi();
  configTime(0, 0, "pool.ntp.org", "time.google.com");  // UTC timestamps
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setBufferSize(512);
}

void loop() {
  connectWiFi();
  connectMQTT();
  mqtt.loop();

  if (millis() - lastPublish < PUBLISH_INTERVAL_MS) return;
  lastPublish = millis();

  float t, rh, p;
  if (!readSensor(t, rh, p)) {
    Serial.println("Sensor read failed");
    return;
  }

  JsonDocument doc;
  doc["site"] = SITE_ID;
  doc["rack"] = RACK_ID;
  doc["pos"] = POSITION;
  doc["aisle"] = AISLE;
  doc["device"] = deviceId;
  doc["temp_c"] = roundf(t * 10) / 10.0;
  doc["humidity_pct"] = roundf(rh * 10) / 10.0;
  doc["dewpoint_c"] = roundf(dewPoint(t, rh) * 10) / 10.0;
  if (isnan(p)) doc["pressure_hpa"] = nullptr; else doc["pressure_hpa"] = roundf(p * 10) / 10.0;
  doc["rssi"] = WiFi.RSSI();
  doc["ts"] = (long)time(nullptr);

  char buf[384];
  size_t n = serializeJson(doc, buf);
  bool sent = mqtt.publish(envTopic.c_str(), (const uint8_t *)buf, n, false);
  digitalWrite(STATUS_LED, sent ? HIGH : LOW);
  Serial.printf("%s %s\n", sent ? "->" : "!!", buf);
  delay(50);
  digitalWrite(STATUS_LED, LOW);
}
