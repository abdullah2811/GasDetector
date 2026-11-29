(() => {
      const $ = (selector) => document.querySelector(selector);
      const history = [];
      const maxHistory = 60;
      let endpoint = localStorage.getItem("airguard.endpoint") || "";
      let threshold = Number(localStorage.getItem("airguard.threshold")) || 1800;
      let alarmActive = false;
      let alarmSilenced = false;
      let audioContext;
      let alarmOscillator;
      let alarmModulator;
      let alarmGain;
      let alarmModulationGain;
      let pollTimer;
      let isOffline = false;

      const statusCard = $("#status-card");
      const connection = $("#connection");
      const dialog = $("#settings-dialog");

      function setTheme(theme) {
        document.documentElement.dataset.theme = theme;
        localStorage.setItem("airguard.theme", theme);
        $("#theme-icon").innerHTML = theme === "dark"
          ? '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>'
          : '<path d="M20.5 15.2A8.5 8.5 0 0 1 8.8 3.5 8.5 8.5 0 1 0 20.5 15.2Z"/>';
      }

      function updateConnection(mode, label) {
        connection.classList.toggle("offline", mode === "offline");
        connection.classList.toggle("live", mode === "live");
        $("#connection-text").textContent = label;
      }

      function updateAlarm(detected, preview = false) {
        alarmActive = detected;
        $("#alert-banner").classList.toggle("visible", detected);
        statusCard.classList.toggle("alerting", detected);
        if (detected) {
          $("#status-word").textContent = "Gas detected";
          $("#status-description").textContent = "The sensor reading has crossed the alarm threshold.";
          $("#alert-subtitle").textContent = `MQ-2 signal is at ${$("#raw-value").textContent} ADC; ventilate and check the area.`;
          if (!alarmSilenced) startAlarm();
        } else if (!isOffline) {
          $("#status-word").textContent = preview ? "Demo: air clear" : "Air looks clear";
          $("#status-description").textContent = preview
            ? "Preview reading only. Connect your ESP32 to confirm live air status."
            : "No gas alert reported by the sensor.";
          stopAlarm();
          alarmSilenced = false;
          $("#alarm-toggle").textContent = "Silence alarm";
        }
      }

      function renderReading(reading, source) {
        const raw = Math.max(0, Math.min(4095, Math.round(Number(reading.adc ?? reading.raw ?? 0))));
        const voltage = Number.isFinite(Number(reading.voltage)) ? Number(reading.voltage) : raw / 4095 * 3.3;
        const detected = reading.gasDetected === true || raw >= threshold;
        isOffline = false;
        updateConnection(source === "device" ? "live" : "", source === "device" ? "ESP32 connected" : "Demo mode");
        statusCard.classList.remove("unknown");
        $("#raw-value").textContent = raw.toLocaleString();
        $("#voltage-value").textContent = voltage.toFixed(2);
        $("#ppm-value").textContent = reading.ppm == null || !Number.isFinite(Number(reading.ppm))
          ? "Not calibrated" : `${Number(reading.ppm).toLocaleString(undefined, { maximumFractionDigits: 1 })} ppm*`;
        $("#threshold-label").textContent = `${threshold.toLocaleString()} / 4,095 ADC`;
        $("#meter-fill").style.width = `${raw / 4095 * 100}%`;
        $("#meter-fill").classList.toggle("high", detected);
        $("#meter").setAttribute("aria-valuenow", String(raw));
        $("#reading-level").textContent = detected ? "Alarm level" : raw >= threshold * .65 ? "Elevated" : "Low";
        $("#last-updated").textContent = `Updated ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
        $("#timestamp").textContent = new Date().toLocaleString();
        history.push({ raw, detected });
        if (history.length > maxHistory) history.shift();
        drawChart();
        updateAlarm(detected, source === "demo");
      }

      function markOffline() {
        isOffline = true;
        updateConnection("offline", "Device unavailable");
        statusCard.classList.remove("alerting");
        statusCard.classList.add("unknown");
        $("#status-word").textContent = "No live reading";
        $("#status-description").textContent = "Connection lost. Current air status cannot be confirmed.";
        if (alarmActive) {
          $("#alert-banner").classList.add("visible");
          $("#alert-banner .alert-title").textContent = "Last reading detected gas";
          $("#alert-subtitle").textContent = "Connection lost. Treat the last gas alert as unresolved until the sensor reconnects.";
        } else {
          stopAlarm();
        }
      }

      async function pollDevice() {
        if (!endpoint) return;
        try {
          const response = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(3500) });
          if (!response.ok) throw new Error(`Status endpoint returned HTTP ${response.status}`);
          const reading = await response.json();
          if (!reading || typeof reading !== "object" || (!("adc" in reading) && !("raw" in reading))) {
            throw new Error("Status endpoint must return a JSON object with an adc or raw value.");
          }
          renderReading(reading, "device");
        } catch (error) {
          console.error("Could not read the ESP32 status endpoint:", error);
          markOffline();
        }
      }

      function startPolling() {
        clearInterval(pollTimer);
        if (!endpoint) {
          updateConnection("", "Demo mode");
          renderReading({ adc: 742, voltage: .60, gasDetected: false }, "demo");
          return;
        }
        updateConnection("live", "Connecting…");
        pollDevice();
        pollTimer = setInterval(pollDevice, 2000);
      }

      function drawChart() {
        const canvas = $("#history-chart");
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.round(rect.width * ratio);
        canvas.height = Math.round(rect.height * ratio);
        const ctx = canvas.getContext("2d");
        ctx.scale(ratio, ratio);
        const width = rect.width;
        const height = rect.height;
        const styles = getComputedStyle(document.documentElement);
        const muted = styles.getPropertyValue("--muted").trim();
        const line = styles.getPropertyValue("--line").trim();
        const accent = styles.getPropertyValue("--accent").trim();
        const danger = styles.getPropertyValue("--danger").trim();
        const padding = { top: 8, right: 4, bottom: 20, left: 30 };
        const plotWidth = width - padding.left - padding.right;
        const plotHeight = height - padding.top - padding.bottom;
        const yFor = (v) => padding.top + plotHeight * (1 - v / 4095);
        ctx.font = "10px system-ui";
        ctx.textAlign = "right";
        ctx.textBaseline = "middle";
        ctx.fillStyle = muted;
        [0, 2048, 4095].forEach((value) => {
          const y = yFor(value);
          ctx.beginPath();
          ctx.strokeStyle = line;
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 5]);
          ctx.moveTo(padding.left, y);
          ctx.lineTo(width - padding.right, y);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillText(value === 4095 ? "4k" : value === 2048 ? "2k" : "0", padding.left - 7, y);
        });
        const thresholdY = yFor(threshold);
        ctx.beginPath();
        ctx.strokeStyle = danger;
        ctx.globalAlpha = .65;
        ctx.setLineDash([4, 4]);
        ctx.moveTo(padding.left, thresholdY);
        ctx.lineTo(width - padding.right, thresholdY);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.setLineDash([]);
        if (history.length < 2) {
          $("#chart-empty").style.display = "grid";
          return;
        }
        $("#chart-empty").style.display = "none";
        const points = history.map((entry, index) => ({
          x: padding.left + index / (maxHistory - 1) * plotWidth,
          y: yFor(entry.raw),
          detected: entry.detected
        }));
        const gradient = ctx.createLinearGradient(0, padding.top, 0, height - padding.bottom);
        gradient.addColorStop(0, "rgba(115, 224, 193, .2)");
        gradient.addColorStop(1, "rgba(115, 224, 193, 0)");
        ctx.beginPath();
        ctx.moveTo(points[0].x, height - padding.bottom);
        points.forEach((point) => ctx.lineTo(point.x, point.y));
        ctx.lineTo(points[points.length - 1].x, height - padding.bottom);
        ctx.closePath();
        ctx.fillStyle = gradient;
        ctx.fill();
        ctx.beginPath();
        points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.stroke();
        const latest = points[points.length - 1];
        ctx.beginPath();
        ctx.fillStyle = latest.detected ? danger : accent;
        ctx.arc(latest.x, latest.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      function startAlarm() {
        if (!audioContext || audioContext.state !== "running" || alarmOscillator) return;
        alarmOscillator = audioContext.createOscillator();
        alarmModulator = audioContext.createOscillator();
        alarmGain = audioContext.createGain();
        alarmModulationGain = audioContext.createGain();
        alarmOscillator.type = "sine";
        alarmOscillator.frequency.setValueAtTime(770, audioContext.currentTime);
        alarmModulator.type = "sine";
        alarmModulator.frequency.setValueAtTime(.8, audioContext.currentTime);
        alarmModulationGain.gain.setValueAtTime(110, audioContext.currentTime);
        alarmGain.gain.setValueAtTime(.0001, audioContext.currentTime);
        alarmGain.gain.linearRampToValueAtTime(.12, audioContext.currentTime + .05);
        alarmModulator.connect(alarmModulationGain);
        alarmModulationGain.connect(alarmOscillator.frequency);
        alarmOscillator.connect(alarmGain);
        alarmGain.connect(audioContext.destination);
        alarmOscillator.start();
        alarmModulator.start();
        alarmOscillator.onended = () => {
          alarmOscillator = null;
          alarmModulator = null;
          alarmGain = null;
          alarmModulationGain = null;
        };
      }

      function stopAlarm() {
        if (!alarmOscillator) return;
        alarmOscillator.stop();
        alarmModulator.stop();
      }

      async function enableAudio() {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) {
          $("#audio-state").textContent = "Audio is not supported in this browser";
          return;
        }
        audioContext = audioContext || new AudioContextClass();
        await audioContext.resume();
        $("#audio-state").textContent = "Alarm sound enabled";
        $("#audio-enable").textContent = "Alarm sound enabled";
        if (alarmActive && !alarmSilenced) startAlarm();
      }

      $("#theme-toggle").addEventListener("click", () => {
        setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
        drawChart();
      });
      $("#settings-open").addEventListener("click", () => {
        $("#endpoint-input").value = endpoint;
        $("#threshold-input").value = threshold;
        dialog.showModal();
      });
      $("#settings-cancel").addEventListener("click", () => dialog.close());
      $("#settings-form").addEventListener("submit", (event) => {
        event.preventDefault();
        const input = $("#endpoint-input").value.trim();
        const parsedThreshold = Number($("#threshold-input").value);
        if (!Number.isInteger(parsedThreshold) || parsedThreshold < 0 || parsedThreshold > 4095) {
          $("#threshold-input").setCustomValidity("Enter a whole number between 0 and 4095.");
          $("#threshold-input").reportValidity();
          return;
        }
        $("#threshold-input").setCustomValidity("");
        if (input) {
          try {
            const parsedUrl = new URL(input);
            if (!["http:", "https:"].includes(parsedUrl.protocol)) throw new Error("Use an HTTP or HTTPS endpoint.");
          } catch (error) {
            $("#endpoint-input").setCustomValidity(error.message === "Use an HTTP or HTTPS endpoint." ? error.message : "Enter a valid HTTP or HTTPS URL.");
            $("#endpoint-input").reportValidity();
            return;
          }
        }
        $("#endpoint-input").setCustomValidity("");
        endpoint = input;
        threshold = parsedThreshold;
        localStorage.setItem("airguard.endpoint", endpoint);
        localStorage.setItem("airguard.threshold", String(threshold));
        history.length = 0;
        dialog.close();
        startPolling();
      });
      $("#alarm-toggle").addEventListener("click", () => {
        alarmSilenced = true;
        stopAlarm();
        $("#alarm-toggle").textContent = "Alarm silenced";
      });
      $("#audio-enable").addEventListener("click", enableAudio);
      $("#audio-enable").addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          enableAudio();
        }
      });
      window.addEventListener("resize", drawChart);

      setTheme(localStorage.getItem("airguard.theme") || "dark");
      $("#threshold-label").textContent = `${threshold.toLocaleString()} / 4,095 ADC`;
      startPolling();
    })();
