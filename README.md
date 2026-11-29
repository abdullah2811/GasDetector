# Airguard gas monitor

A lightweight browser dashboard for an ESP32 project using an MQ-2 gas sensor. It displays the latest sensor reading, warns when the reading reaches an alarm threshold, and shows recent readings in a chart.

## Project files

- `index.html` — dashboard content and settings dialog.
- `styles.css` — responsive layout, glass-style cards, and dark/light themes.
- `script.js` — device polling, alarm behavior, chart, and saved preferences.
- `ESP32_GasAlarm_Firebase.ino` — ESP32 firmware for local alarms and Firebase uploads.
- `alarm.mp3` — audio played in a loop while a gas alert is active.

Keep the website files together in the same folder so the stylesheet, script, and alarm audio can be loaded. The Arduino sketch is uploaded separately to the ESP32.

## Open the dashboard

You can open `index.html` directly to preview the dashboard in demo mode. Demo mode is only sample data; it does not monitor the air.

For a real device connection, serve the files over HTTP. For example, with Python installed:

1. Open a terminal in this project folder.
2. Run `python -m http.server 8000`.
3. On the computer, open `http://localhost:8000`.
4. Make sure the computer/browser and ESP32 can reach each other on the network.

You can also host the files on the ESP32 or another web server. If the page and API are on different origins (different scheme, host, or port), the API must allow browser requests from the page using CORS.

## Connect the ESP32 through Firebase

The supplied sketch keeps the local LED and buzzer alarm, automatically measures a clean-air baseline after warm-up, and uploads the latest reading to Firebase Realtime Database over verified HTTPS. This works with the Netlify-hosted HTTPS site without exposing the ESP32 directly to the internet.

### 1. Create and secure the Firebase database

1. In the [Firebase Console](https://console.firebase.google.com/), create or open a project.
2. Under **Build → Realtime Database**, create a database and note its database URL.
3. Under **Build → Authentication → Sign-in method**, enable **Email/Password**.
4. Create a dedicated email/password user for the ESP32 under **Authentication → Users**. Note that user's UID.
5. In **Project settings → General**, copy the Web API key.
6. In **Realtime Database → Rules**, publish rules like these, replacing the UID:

   ```json
   {
     "rules": {
       "sensor": {
         ".read": true,
         ".write": "auth != null && auth.uid === 'PASTE_DEVICE_USER_UID'",
         ".validate": "newData.hasChildren(['gasDetected', 'adc', 'threshold', 'voltage', 'ppm', 'updatedAt'])"
       }
     }
   }
   ```

The `/sensor` data is publicly readable so the static Netlify page can fetch it without a separate website login; do not put private information in that node. Only the dedicated authenticated user UID can write to it. Do not use open public-write rules or put a Firebase service-account key in the sketch. The ESP32 user's email/password is stored on the device, so use a dedicated account and keep the sketch private.

### 2. Configure and upload the sketch

1. Open `ESP32_GasAlarm_Firebase.ino` in Arduino IDE.
2. Install **FirebaseClient by Mobizt** from Arduino IDE Library Manager, and select your ESP32 board and serial port.
3. Replace the Wi-Fi name/password, Firebase Web API key, Realtime Database URL, and dedicated Firebase user's email/password at the top of the sketch.
4. Keep the MQ-2 in clean air during warm-up. Adjust `WARMUP_SECONDS` and `MARGIN` for your test setup.
5. Upload the sketch and open Serial Monitor at **115200 baud**. Wait for Wi-Fi, Firebase authentication, MQ-2 warm-up, and the clean-air baseline/threshold messages.

The sketch writes this object to the `/sensor` database path every two seconds:

```json
{
  "gasDetected": false,
  "adc": 742,
  "threshold": 1142,
  "voltage": 0.60,
  "ppm": null,
  "updatedAt": 1730000000000
}
```

### 3. Point the Netlify website at the database

The database URL is shown in the Realtime Database page, for example `https://YOUR-PROJECT-default-rtdb.firebaseio.com` or `https://YOUR-PROJECT.REGION.firebasedatabase.app`. The website status endpoint is that URL with `/sensor.json` appended:

```text
https://YOUR-DATABASE-URL/sensor.json
```

In the deployed Netlify site, open **Device settings**, paste the HTTPS `/sensor.json` URL into **Status endpoint**, and save. For the Firebase sketch, the dashboard uses the reported `gasDetected` and auto-calibrated `threshold` values; the threshold configured in the dialog is a fallback for endpoints that do not report a threshold.

The firmware asks Firebase to fill in `updatedAt` with the server's current Unix time in milliseconds. If a Firebase reading is more than 10 seconds old, the dashboard marks the device unavailable instead of treating retained data as live.

If Firebase Auth, the database URL, the UID rule, or Wi-Fi credentials are wrong, check Serial Monitor for the Firebase error and the browser console/network panel for a failed database request. When connected, the dashboard shows **ESP32 connected**. If polling fails or the timestamp becomes stale, it shows **Device unavailable** rather than presenting an old reading as current.

### Other endpoint formats

The dashboard also accepts a non-Firebase HTTP(S) endpoint returning a JSON object with `adc` or `raw`. For example:

```json
{"gasDetected":false,"adc":742,"threshold":1142,"voltage":0.60,"ppm":null,"updatedAt":1730000000000}
```

`adc`/`raw` must be a value in the range **0–4095**. If `gasDetected` is a boolean, it is used as the alert state; otherwise, the dashboard compares the ADC value to the reported `threshold` or the dialog threshold. If `voltage` is omitted, the page estimates it using a 3.3 V, 12-bit scale. Ppm is not calculated by the website; only report it if the firmware has suitable gas-specific calibration.

## What the dashboard does

- Shows the current status, raw ADC signal, approximate voltage, alarm threshold, and optional supplied ppm value.
- Maintains a chart of up to 60 recent readings for the current page session.
- Plays `alarm.mp3` in a loop while a gas alert is active after **Enable alarm sound** is clicked. Browsers require this user interaction before allowing audio. **Silence alarm** mutes it until a new clear reading resets the alarm.
- Saves the endpoint, threshold, and color theme in browser local storage.
- Lists common gases and vapors the MQ-2 can respond to, such as LPG, propane, hydrogen, methane, smoke, and alcohol vapor.

Keep `alarm.mp3` beside `index.html`. The **Enable alarm sound** button arms playback; if an alert is already active, the sound starts immediately. If playback fails, check that the file is in the correct folder and that browser audio is enabled.

## MQ-2 and safety notes

The MQ-2 is a broad-response sensor: it cannot identify which gas caused a reading. Its output is affected by warm-up, calibration, temperature, humidity, and the particular sensor module. A single raw ADC threshold is useful for a project alert, but it is not a universal gas-safety limit. Reliable ppm estimates require appropriate calibration and gas-specific conversion.

Check your particular ESP32 board's ADC input limits and ensure the MQ-2 module's analog output cannot exceed them; some modules may output more than 3.3 V. This project is for monitoring and experimentation, not a certified detector or substitute for approved safety equipment.

## Troubleshooting

- **Device unavailable:** Check the endpoint URL, Wi-Fi/LAN reachability, HTTP response, and browser console. Confirm that the endpoint returns valid JSON with an `adc` or `raw` field.
- **Firebase permission error:** Verify the ESP32 user's UID in the Realtime Database rules and confirm that the Web API key, database URL, email, and password in the sketch match the Firebase project.
- **CORS error:** Use the Firebase Realtime Database HTTPS REST URL, or configure another endpoint to allow the Netlify site's origin.
- **No alarm sound:** Click **Enable alarm sound** while the page is open. Check that `alarm.mp3` is beside `index.html`, and check browser tab and system volume. The browser may block audio until a user gesture.
- **Status does not match your sensor:** Confirm that the ADC input is scaled safely, keep the sensor in clean air for baseline calibration, and tune `MARGIN` based on your warmed-up setup.
