# Airguard gas monitor

A lightweight browser dashboard for an ESP32 project using an MQ-2 gas sensor. It displays the latest sensor reading, warns when the reading reaches an alarm threshold, and shows recent readings in a chart.

## Project files

- `index.html` — dashboard content and settings dialog.
- `styles.css` — responsive layout, glass-style cards, and dark/light themes.
- `script.js` — device polling, alarm behavior, chart, and saved preferences.
- `alarm.mp3` — audio played in a loop while a gas alert is active.

Keep all four website files together in the same folder so the stylesheet, script, and alarm audio can be loaded.

## Open the dashboard

You can open `index.html` directly to preview the dashboard in demo mode. Demo mode is only sample data; it does not monitor the air.

For a real device connection, serve the files over HTTP. For example, with Python installed:

1. Open a terminal in this project folder.
2. Run `python -m http.server 8000`.
3. On the computer, open `http://localhost:8000`.
4. Make sure the computer/browser and ESP32 can reach each other on the network.

You can also host the files on the ESP32 or another web server. If the page and API are on different origins (different scheme, host, or port), the API must allow browser requests from the page using CORS.

## Connect the ESP32

The dashboard polls an HTTP status endpoint every two seconds. In the page, choose **Device settings**, enter the endpoint URL (for example, `http://192.168.1.50/api/status`), choose a threshold, and save.

The endpoint should respond to `GET` with a JSON object containing an `adc` or `raw` value:

```json
{
  "gasDetected": false,
  "adc": 742,
  "voltage": 0.60,
  "ppm": null
}
```

- `adc` (or `raw`): required raw reading. The dashboard expects a value in the range **0–4095**.
- `gasDetected`: optional boolean from your ESP32 firmware. If `true`, the dashboard alerts regardless of the configured threshold. The dashboard also alerts whenever the raw reading is at or above the configured threshold.
- `voltage`: optional voltage to display. If omitted, the page estimates it from the raw reading using a 3.3 V, 12-bit scale. Check your board, ADC settings, and sensor circuit before relying on that estimate.
- `ppm`: optional numeric value to display. The website does not calculate gas concentration itself; only send this if your firmware has a suitable calibration and conversion.

If the page is served from a different origin, configure the endpoint response to include an appropriate `Access-Control-Allow-Origin` header. The browser must be able to reach the endpoint directly; a successful Wi-Fi connection from the ESP32 alone is not enough.

When connected, the dashboard shows **ESP32 connected**. If polling fails, it shows **Device unavailable** and does not present an old reading as current. If the last reading triggered an alert, that alert remains visible as unresolved until a new reading arrives.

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
- **CORS error:** Serve the page and endpoint from the same origin, or configure the endpoint's CORS response to allow the page's origin.
- **No alarm sound:** Click **Enable alarm sound** while the page is open. Check that `alarm.mp3` is beside `index.html`, and check browser tab and system volume. The browser may block audio until a user gesture.
- **Status does not match your sensor:** Confirm that your firmware uses the same 0–4095 ADC scale and set a threshold based on readings from your warmed-up, calibrated setup.
