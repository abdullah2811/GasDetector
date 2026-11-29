// ESP32 + MQ-2 gas alarm with local LEDs/buzzer and Firebase upload.
// Install the "FirebaseClient" library by Mobizt from Arduino Library Manager.

#define ENABLE_USER_AUTH
#define ENABLE_DATABASE

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <FirebaseClient.h>

const char *WIFI_SSID = "GasDetect";
const char *WIFI_PASSWORD = "28112003A";

const char *FIREBASE_API_KEY = "AIzaSyAc_xrlGqncV4y_jmGWALvuUnJ-mHiJ-Zc";
const char *FIREBASE_DATABASE_URL = "https://gasdetect-5a020-default-rtdb.asia-southeast1.firebasedatabase.app";
const char *FIREBASE_DEVICE_EMAIL = "abdullahiar2811@gmail.com";
const char *FIREBASE_DEVICE_PASSWORD = "28112003";

const char FIREBASE_ROOT_CA[] PROGMEM = R"PEM(
-----BEGIN CERTIFICATE-----
MIIFVzCCAz+gAwIBAgINAgPlk28xsBNJiGuiFzANBgkqhkiG9w0BAQwFADBHMQsw
CQYDVQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZpY2VzIExMQzEU
MBIGA1UEAxMLR1RTIFJvb3QgUjEwHhcNMTYwNjIyMDAwMDAwWhcNMzYwNjIyMDAw
MDAwWjBHMQswCQYDVQQGEwJVUzEiMCAGA1UEChMZR29vZ2xlIFRydXN0IFNlcnZp
Y2VzIExMQzEUMBIGA1UEAxMLR1RTIFJvb3QgUjEwggIiMA0GCSqGSIb3DQEBAQUA
A4ICDwAwggIKAoICAQC2EQKLHuOhd5s73L+UPreVp0A8of2C+X0yBoJx9vaMf/vo
27xqLpeXo4xL+Sv2sfnOhB2x+cWX3u+58qPpvBKJXqeqUqv4IyfLpLGcY9vXmX7w
Cl7raKb0xlpHDU0QM+NOsROjyBhsS+z8CZDfnWQpJSMHobTSPS5g4M/SCYe7zUjw
TcLCeoiKu7rPWRnWr4+wB7CeMfGCwcDfLqZtbBkOtdh+JhpFAz2weaSUKK0Pfybl
qAj+lug8aJRT7oM6iCsVlgmy4HqMLnXWnOunVmSPlk9orj2XwoSPwLxAwAtcvfaH
szVsrBhQf4TgTM2S0yDpM7xSma8ytSmzJSq0SPly4cpk9+aCEI3oncKKiPo4Zor8
Y/kB+Xj9e1x3+naH+uzfsQ55lVe0vSbv1gHR6xYKu44LtcXFilWr06zqkUspzBmk
MiVOKvFlRNACzqrOSbTqn3yDsEB750Orp2yjj32JgfpMpf/VjsPOS+C12LOORc92
wO1AK/1TD7Cn1TsNsYqiA94xrcx36m97PtbfkSIS5r762DL8EGMUUXLeXdYWk70p
aDPvOmbsB4om3xPXV2V4J95eSRQAogB/mqghtqmxlbCluQ0WEdrHbEg8QOB+DVrN
VjzRlwW5y0vtOUucxD/SVRNuJLDWcfr0wbrM7Rv1/oFB2ACYPTrIrnqYNxgFlQID
AQABo0IwQDAOBgNVHQ8BAf8EBAMCAYYwDwYDVR0TAQH/BAUwAwEB/zAdBgNVHQ4E
FgQU5K8rJnEaK0gnhS9SZizv8IkTcT4wDQYJKoZIhvcNAQEMBQADggIBAJ+qQibb
C5u+/x6Wki4+omVKapi6Ist9wTrYggoGxval3sBOh2Z5ofmmWJyq+bXmYOfg6LEe
QkEzCzc9zolwFcq1JKjPa7XSQCGYzyI0zzvFIoTgxQ6KfF2I5DUkzps+GlQebtuy
h6f88/qBVRRiClmpIgUxPoLW7ttXNLwzldMXG+gnoot7TiYaelpkttGsN/H9oPM4
7HLwEXWdyzRSjeZ2axfG34arJ45JK3VmgRAhpuo+9K4l/3wV3s6MJT/KYnAK9y8J
ZgfIPxz88NtFMN9iiMG1D53Dn0reWVlHxYciNuaCp+0KueIHoI17eko8cdLiA6Ef
MgfdG+RCzgwARWGAtQsgWSl4vflVy2PFPEz0tv/bal8xa5meLMFrUKTX5hgUvYU/
Z6tGn6D/Qqc6f1zLXbBwHSs09dR2CQzreExZBfMzQsNhFRAbd03OIozUhfJFfbdT
6u9AWpQKXCBfTkBdYiJ23//OYb2MI3jSNwLgjt7RETeJ9r/tSQdirpLsQBqvFAnZ
0E6yove+7u7Y/9waLd64NnHi/Hm3lCXRSHNboTXns5lndcEZOitHTtNCjv0xyBZm
2tIMPNuzjsmhDYAPexZ3FL//2wmUspO8IFgV6dtxQ/PeEMMA3KgqlbbC1j+Qa3bb
bP6MvPJwNQzcmRk13NfIRmPVNnGuV/u3gm3c
-----END CERTIFICATE-----
 )PEM";

const int MQ2 = 34;
const int BUZZER = 25;
const int GREEN = 27;
const int RED = 26;

const uint32_t WARMUP_SECONDS = 20;  // Increase to 60 for the final demo.
const int MARGIN = 400;
const uint32_t UPLOAD_INTERVAL_MS = 2000;

WiFiClientSecure sslClient;
using AsyncClient = AsyncClientClass;
AsyncClient firebaseClient(sslClient);
FirebaseApp firebaseApp;
RealtimeDatabase database;
UserAuth userAuth(FIREBASE_API_KEY, FIREBASE_DEVICE_EMAIL, FIREBASE_DEVICE_PASSWORD);

int threshold = 4095;
uint32_t warmupStartedAt = 0;
uint32_t lastUploadAt = 0;
bool calibrated = false;

int readGas() {
  long sum = 0;
  for (int i = 0; i < 10; i++) {
    sum += analogRead(MQ2);
    delay(5);
  }
  return sum / 10;
}

void processFirebaseResult(AsyncResult &result) {
  if (result.isError()) {
    Serial.printf("Firebase task %s failed: %s (%d)\n",
                  result.uid().c_str(),
                  result.error().message().c_str(),
                  result.error().code());
  } else if (result.isEvent()) {
    Serial.printf("Firebase task %s: %s\n",
                  result.uid().c_str(),
                  result.eventLog().message().c_str());
  }
}

void uploadReading(int gas, bool gasDetected) {
  const float voltage = gas * (3.3f / 4095.0f);
  String payload = "{\"gasDetected\":";
  payload += gasDetected ? "true" : "false";
  payload += ",\"adc\":";
  payload += gas;
  payload += ",\"threshold\":";
  payload += threshold;
  payload += ",\"voltage\":";
  payload += String(voltage, 2);
  payload += ",\"ppm\":null,\"updatedAt\":{\".sv\":\"timestamp\"}}";

  database.set<object_t>(
      firebaseClient,
      "/sensor",
      object_t(payload),
      processFirebaseResult,
      "sensorUpload");
}

void setup() {
  Serial.begin(115200);
  pinMode(BUZZER, OUTPUT);
  pinMode(GREEN, OUTPUT);
  pinMode(RED, OUTPUT);
  digitalWrite(BUZZER, LOW);
  digitalWrite(GREEN, HIGH);
  digitalWrite(RED, HIGH);
  analogReadResolution(12);
  analogSetPinAttenuation(MQ2, ADC_11db);

  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    Serial.print(".");
    delay(300);
  }
  Serial.printf("\nWi-Fi connected. ESP32 IP: %s\n", WiFi.localIP().toString().c_str());

  sslClient.setCACert(FIREBASE_ROOT_CA);
  initializeApp(firebaseClient, firebaseApp, getAuth(userAuth), processFirebaseResult, "firebaseAuth");
  firebaseApp.getApp<RealtimeDatabase>(database);
  database.url(FIREBASE_DATABASE_URL);

  Serial.println("Warming up MQ-2 in clean air...");
  warmupStartedAt = millis();
}

void loop() {
  firebaseApp.loop();

  if (!calibrated) {
    digitalWrite(RED, HIGH);
    digitalWrite(GREEN, HIGH);
    digitalWrite(BUZZER, LOW);

    if (millis() - warmupStartedAt < WARMUP_SECONDS * 1000UL) {
      delay(20);
      return;
    }

    long sum = 0;
    for (int i = 0; i < 30; i++) {
      sum += readGas();
      delay(100);
    }

    const int baseline = sum / 30;
    threshold = min(4095, baseline + MARGIN);
    calibrated = true;
    Serial.printf("Clean air = %d\nGas threshold = %d\n", baseline, threshold);
    lastUploadAt = millis() - UPLOAD_INTERVAL_MS;
  }

  const int gas = readGas();
  const bool gasDetected = gas > threshold;
  Serial.printf("ADC=%d threshold=%d gas=%s\n",
                gas,
                threshold,
                gasDetected ? "DETECTED" : "clear");

  digitalWrite(RED, gasDetected ? HIGH : LOW);
  digitalWrite(BUZZER, gasDetected ? HIGH : LOW);
  digitalWrite(GREEN, gasDetected ? LOW : HIGH);

  if (firebaseApp.ready() &&
      WiFi.status() == WL_CONNECTED &&
      millis() - lastUploadAt >= UPLOAD_INTERVAL_MS) {
    lastUploadAt = millis();
    uploadReading(gas, gasDetected);
  }

  delay(200);
}
