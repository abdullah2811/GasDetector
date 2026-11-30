# Airguard — ESP32 & MQ-2 Gas Monitor

Airguard is a browser dashboard for monitoring an MQ-2 gas sensor connected to an ESP32. The dashboard is hosted at **[https://gasdetect.netlify.app/](https://gasdetect.netlify.app/)**. An ESP32 sketch reads the sensor and sends the latest readings to a Firebase Realtime Database; the website reads those values from Firebase.

This repository includes a ready-to-adapt Arduino sketch, [ESP32_GasAlarm_Firebase.ino](./ESP32_GasAlarm_Firebase.ino), that keeps the local LED/buzzer alarm and uploads sensor readings securely over HTTPS.

> **Safety:** MQ-2 sensors are broad-response hobby sensors, not certified gas detectors. This project cannot identify which gas caused a reading and must not replace approved alarms or safety procedures. Check your ESP32 board’s ADC input limit: some MQ-2 modules can output more than 3.3 V. Use an appropriately calculated voltage divider and common ground.

## What you need

- An ESP32 development board and an MQ-2 module.
- Optional LEDs and buzzer. The included sketch uses GPIO 34 for sensor analog output, GPIO 25 for the buzzer, GPIO 27 for the “safe” LED, and GPIO 26 for the gas-alert LED.
- Arduino IDE and the ESP32 board package.
- A 2.4 GHz Wi-Fi network accessible to the ESP32.
- A Firebase project with Realtime Database and Email/Password Authentication.
- A browser with internet access to view the dashboard.

The pin numbers are examples matching the supplied sketch. Change the pin constants in your sketch to match your wiring. Use suitable current-limiting resistors for LEDs and a transistor/driver if your buzzer needs more current than an ESP32 GPIO can provide.

## How the system works

```text
MQ-2 analog output
        ↓
ESP32 reads ADC and checks its calibrated threshold
        ├── locally switches LEDs and buzzer (works without the website)
        └── sends latest reading over Wi-Fi/HTTPS
                           ↓
                Firebase Realtime Database
                           ↓
Netlify page polls Firebase's /sensor.json endpoint every 2 seconds
                           ↓
Browser updates the dashboard and, after user activation, plays alarm.mp3
```

Netlify hosts static website files; it does not relay sensor data. The browser and ESP32 communicate through Firebase, not directly with each other. The ESP32 needs internet access to upload readings, and the browser needs internet access to fetch them. The ESP32’s physical buzzer and LEDs continue to work independently of Firebase and the website.

## Use the hosted website

1. Visit **[gasdetect.netlify.app](https://gasdetect.netlify.app/)**.
2. Open **Device settings**.
3. Paste your Firebase Realtime Database endpoint, ending in `/sensor.json` (instructions below).
4. Save the settings. The browser remembers the endpoint and threshold in local storage for that browser.
5. Click **Enable alarm sound** once to allow the browser to play `alarm.mp3` when a future gas alert arrives. Browsers require this user interaction.

If you do not configure an endpoint, the dashboard displays a clearly labeled sample reading in demo mode. Demo mode does not connect to a sensor.

## Set up your own Firebase project

Create your own Firebase database so you control your device’s readings and access rules. The website does not need your Firebase Web API key because it reads the database’s REST URL directly. The ESP32 sketch does use the Web API key to sign its dedicated Firebase user in.

### 1. Create a Realtime Database

1. Open the [Firebase Console](https://console.firebase.google.com/) and create or select a project.
2. Go to **Build → Realtime Database** and create a database.
3. Choose a database region and note the complete database URL shown on the page. It will look similar to:
   - `https://YOUR-PROJECT-default-rtdb.firebaseio.com`, or
   - `https://YOUR-PROJECT.REGION.firebasedatabase.app`
4. Under **Project settings → General**, find your Web app’s Firebase configuration and copy the `apiKey` value. You can register a Web app if the project does not have one yet. The `databaseURL` in the configuration should match the Realtime Database URL.

The Firebase Web API key is an identifier used by Firebase Authentication; it is not a database password. Keep the device account password private and secure access with database rules.

### 2. Enable device authentication

1. In Firebase Console, go to **Build → Authentication → Sign-in method** and enable **Email/Password**.
2. Under **Authentication → Users**, add a dedicated user for this ESP32. Record its email, password, and UID.
3. Do not use your personal Firebase account for the device. Do not publish the device password, Wi-Fi password, or a service-account private key.

### 3. Set database rules

The hosted static site currently makes an unauthenticated read request to `/sensor.json`, so that path must allow reads. The example below allows anyone who knows your database URL to read the sensor status, but only the dedicated signed-in ESP32 user to write it. Replace `YOUR_DEVICE_USER_UID` with that user’s UID, then publish the rules in **Realtime Database → Rules**:

```json
{
  "rules": {
    "sensor": {
      ".read": true,
      ".write": "auth != null && auth.uid === 'YOUR_DEVICE_USER_UID'",
      ".validate": "newData.hasChildren(['gasDetected', 'adc', 'threshold', 'voltage', 'updatedAt'])"
    }
  }
}
```

With `.read: true`, readings are public to anyone who obtains the URL. Store only non-sensitive sensor information at `/sensor`. Do not enable public writes. If you need private reads, the dashboard must be changed to authenticate users or use a backend that authorizes requests; the current static page does not sign in to Firebase.

## Prepare and upload the ESP32 sketch

The repository’s [ESP32_GasAlarm_Firebase.ino](./ESP32_GasAlarm_Firebase.ino) is a starting point for the hardware and Firebase connection used here. It contains placeholders rather than project credentials. Make a private working copy and fill in these constants near the top:

| Sketch constant | Value to enter |
| --- | --- |
| `WIFI_SSID` | Your Wi-Fi network name |
| `WIFI_PASSWORD` | Your Wi-Fi password |
| `FIREBASE_API_KEY` | The `apiKey` from your Firebase Web app configuration |
| `FIREBASE_DATABASE_URL` | The complete Realtime Database URL, including your region |
| `FIREBASE_DEVICE_EMAIL` | The dedicated Firebase Authentication email for this device |
| `FIREBASE_DEVICE_PASSWORD` | That device user’s password |

Keep the credentials out of public commits, screenshots, and shared copies of the sketch. If you accidentally publish Wi-Fi credentials or the Firebase device password, change them and update the device sketch.

The sketch in this repository uses placeholders. If you previously shared or pushed a version containing real Wi-Fi or Firebase login credentials, change those passwords before continuing; deleting a value from the latest file does not remove it from earlier Git history.

### Arduino IDE steps

1. Install the ESP32 board package in Arduino IDE if it is not already installed.
2. Install **FirebaseClient by Mobizt** using **Tools → Manage Libraries** (Library Manager).
3. Open `ESP32_GasAlarm_Firebase.ino`, select the correct ESP32 board and serial port, and fill in the six configuration constants above.
4. Confirm the pin constants match your wiring. The provided sketch assumes an analog MQ-2 signal on GPIO 34, an active-high buzzer on GPIO 25, and active-high LEDs on GPIOs 27 and 26.
5. Keep the sensor in clean air during startup calibration. For the supplied sketch, `WARMUP_SECONDS` is 20 and `MARGIN` is 400 ADC counts. Adjust these for your experiment; MQ-2 calibration and warm-up requirements vary by module and application.
6. Upload the sketch. Open **Tools → Serial Monitor** at **115200 baud**.
7. Check for Wi-Fi connection, Firebase authentication, and the `Clean air` and `Gas threshold` messages. The sketch should then print the ADC value, threshold, and gas state while uploading readings.

The local hardware alarm uses the same threshold: gas above it turns on the red LED and buzzer and turns off the safe LED. Otherwise, the safe LED is on. The firmware sends a reading to Firebase every two seconds when Wi-Fi is connected and Firebase authentication is ready.

## Connect the website to Firebase

The sketch writes the latest reading to the database path `/sensor`. The website needs the Firebase **REST read URL**, not the Web API key, Firebase Auth URL, or `appId`.

Build the endpoint by appending `/sensor.json` to your database URL:

```text
https://YOUR-PROJECT-default-rtdb.firebaseio.com/sensor.json
```

For a regional database, use its exact regional host, for example:

```text
https://YOUR-PROJECT.REGION.firebasedatabase.app/sensor.json
```

Then:

1. Open **[gasdetect.netlify.app](https://gasdetect.netlify.app/)**.
2. Choose **Device settings**.
3. Paste the complete HTTPS `/sensor.json` URL into **Status endpoint**.
4. Save. The page polls every two seconds; look for **ESP32 connected** and a recent reading.

The endpoint is stored in the browser’s local storage; you only need to enter it once per browser profile. It is not sent to Netlify as a site configuration and is not embedded in the published source code.

### Data format

The firmware stores an object like this at `/sensor`:

```json
{
  "gasDetected": false,
  "adc": 742,
  "threshold": 1142,
  "voltage": 0.60,
  "updatedAt": 1795996800000
}
```

- `adc`: raw ESP32 analog reading, expected to be in the range 0–4095.
- `gasDetected`: boolean calculated by the ESP32 using its calibrated threshold.
- `threshold`: the ESP32’s current ADC alarm threshold. The dashboard displays this value and uses `gasDetected` for the alert.
- `voltage`: approximate ADC voltage sent by the sketch. Validate the calculation against your board and circuit.
- `updatedAt`: Firebase server timestamp, in Unix milliseconds. The number above is only an example; the sketch asks Firebase to generate a fresh timestamp for each upload. The dashboard marks data more than 10 seconds old as unavailable to avoid presenting a retained Firebase value as live.

The supplied sketch does not calculate ppm. It sends `ppm: null`; Firebase omits null-valued fields from the stored JSON, which is why `ppm` is not shown in the database example above.

The dashboard also accepts other HTTP(S) endpoints that return JSON with `adc` or `raw`. When provided, a boolean `gasDetected` controls the alert; otherwise, the page compares the reading with a reported `threshold` or the threshold saved in Device Settings. A supplied `updatedAt` must be a recent Unix timestamp in milliseconds.

## Website features

- Current gas alert state, raw ADC value, approximate voltage, and alarm threshold.
- Recent-reading chart (up to 60 readings for the current page session).
- Dark and light themes.
- Browser alarm sound from `alarm.mp3`. Click **Enable alarm sound** first; use **Silence alarm** to silence it. The physical ESP32 buzzer is separate and is not silenced by this button.
- Device settings remembered in the current browser.
- Clear connection state when Firebase cannot be reached or its latest timestamp is stale.
- MQ-2 response information. The sensor has broad sensitivity and cannot identify the particular gas.

## Troubleshooting

### The website says “Device unavailable”

- Check that the ESP32 is powered, connected to Wi-Fi, and has internet access.
- Check Serial Monitor at 115200 baud for Firebase authentication or write errors.
- Open the endpoint URL in a browser. It should return a JSON object with `adc` and a recent `updatedAt` value. A Firebase `Permission denied` response usually means the read rule does not allow access.
- Confirm that Device Settings contains the exact Realtime Database URL with `/sensor.json` at the end.
- Check that the Firebase project’s Realtime Database URL and region match the URL configured in the sketch.

### Firebase says “Permission denied” when the ESP32 writes

- Confirm Email/Password sign-in is enabled and the device user exists.
- Check the device UID in the `/sensor` write rule. The UID must belong to the account used in the sketch.
- Confirm the database URL, Web API key, device email, and password are all from the same Firebase project.
- Check the Serial Monitor for the Firebase task’s error message.

### The browser can read the URL, but it does not show the sensor

- The REST URL must end in `/sensor.json`, not `/sensor` or the database root.
- The result must be JSON with an `adc` or `raw` property. A Firebase error object is not a sensor reading.
- If `updatedAt` is present, it must be a current Unix timestamp in milliseconds; the dashboard rejects readings over 10 seconds old.
- In the browser’s developer tools, inspect the Console and Network tabs for request errors.

### The website shows a different threshold or status

- The dashboard uses the `gasDetected` boolean and `threshold` reported by the ESP32 sketch. Its Device Settings threshold is only a fallback for endpoints that do not send a threshold.
- Allow the MQ-2 to warm up in clean air and tune `MARGIN` based on observed readings. The included 20-second warm-up is for demonstration; use a longer sensor warm-up where appropriate.

### I hear no browser alarm

- Click **Enable alarm sound** once while on the page. Browsers block audio until a user gesture.
- Check that `alarm.mp3` is present beside `index.html` in the deployed Netlify site, and check browser-tab and system volume.
- The browser alarm needs the dashboard open and receiving a fresh alert. The ESP32’s local buzzer should work independently.

### Is MQ-2 ppm or gas identity shown?

No. The MQ-2 responds to multiple gases and smoke, and this sketch reports raw ADC values only. Reliable gas-specific ppm estimates require appropriate calibration and conversion; the dashboard does not infer a gas type.

## Frequently asked questions

**Do I paste the Firebase API key into Device Settings?**
No. Paste the HTTPS Realtime Database URL ending in `/sensor.json`. The API key is used by the ESP32 sketch for Firebase Authentication.

**Does the ESP32 send readings to Netlify?**
No. It writes to Firebase. The browser fetches from Firebase; Netlify only serves the website files.

**Can the website connect directly to an ESP32’s local IP?**
Not reliably from the Netlify HTTPS site. Browsers block many HTTPS-to-HTTP requests, and a private local IP is not reachable outside your LAN. Firebase provides the public HTTPS path between the device and website.

**Will the physical buzzer work if Wi-Fi, Firebase, or the website is down?**
The sketch controls the buzzer locally, so its alarm logic does not need the website or Firebase. Uploading and browser monitoring do require internet connectivity.

**Is this a certified safety detector?**
No. Use approved, certified gas detection and follow applicable safety guidance. This project is for learning and experimentation only.

## Repository files

- `index.html` — dashboard layout and settings popup.
- `styles.css` — responsive styling and color themes.
- `script.js` — Firebase endpoint polling, readings, chart, stale-data check, and browser alarm.
- `ESP32_GasAlarm_Firebase.ino` — example ESP32/MQ-2 firmware and Firebase upload.
- `alarm.mp3` — browser alarm audio.
