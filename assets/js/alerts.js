// RCR Alerts client — private Web Push enrollment for Chris's iPhone.
// iOS only allows Web Push from a Home-Screen web app (iOS 16.4+),
// so this page must be opened from the RCR Alerts home-screen icon.
(function () {
  "use strict";
  var statusEl = document.getElementById("status");
  var enableBtn = document.getElementById("enable");
  var testBtn = document.getElementById("testLocal");
  var disableBtn = document.getElementById("disable");
  var enrollEl = document.getElementById("enroll");
  var labelEl = document.getElementById("label");

  function setStatus(text, cls) {
    statusEl.textContent = text;
    statusEl.className = cls || "";
  }
  function isStandalone() {
    return window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
  }
  function supported() {
    return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  }
  function urlBase64ToUint8Array(base64String) {
    var padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    var base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
    var raw = window.atob(base64);
    var out = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }
  function registerSw() {
    return navigator.serviceWorker.register("/alerts-sw.js", { scope: "/" });
  }
  function api(body) {
    return fetch("/api/alerts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || data.ok === false) {
          throw new Error(data.message || data.error || ("Request failed (" + res.status + ")"));
        }
        return data;
      });
    });
  }

  function refresh() {
    if (!supported()) {
      setStatus("This browser can't do push alerts. On iPhone: Safari → Share → Add to Home Screen, then open the RCR Alerts icon (iOS 16.4+).", "warn");
      enableBtn.disabled = true;
      return Promise.resolve();
    }
    if (!isStandalone()) {
      setStatus("Almost — add this page to your Home Screen first (Share → Add to Home Screen), then open the RCR Alerts icon. iPhone only allows alerts from the icon, not a Safari tab.", "warn");
    }
    return registerSw()
      .then(function (reg) { return reg.pushManager.getSubscription(); })
      .then(function (sub) {
        if (sub && Notification.permission === "granted") {
          setStatus("✅ Alerts are ON for this phone.", "ok");
        } else if (Notification.permission === "denied") {
          setStatus("Alerts are blocked in iPhone Settings → Notifications → RCR Alerts. Turn them on there, then come back.", "err");
        } else if (isStandalone()) {
          setStatus("Ready — type the enrollment code and tap Enable alerts.", "");
        }
      })
      .catch(function (e) { setStatus("Couldn't start alerts: " + e.message, "err"); });
  }

  enableBtn.addEventListener("click", function () {
    var code = enrollEl.value.trim();
    if (!code) { setStatus("Type the enrollment code first, Chris.", "warn"); enrollEl.focus(); return; }
    enableBtn.disabled = true;
    setStatus("Turning alerts on…", "");
    var reg;
    registerSw()
      .then(function (r) { reg = r; return Notification.requestPermission(); })
      .then(function (perm) {
        if (perm !== "granted") throw new Error("Permission not granted — tap Allow when iPhone asks.");
        return fetch("/api/alerts").then(function (res) { return res.json(); });
      })
      .then(function (cfg) {
        if (!cfg || !cfg.vapidPublicKey) {
          throw new Error("Server push keys aren't set yet — Slabb needs to finish the Cloudflare setup first.");
        }
        return reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(cfg.vapidPublicKey),
        });
      })
      .then(function (sub) {
        return api({
          action: "subscribe",
          enroll_code: code,
          label: labelEl.value.trim() || "Chris iPhone",
          subscription: sub.toJSON(),
        });
      })
      .then(function () {
        enrollEl.value = "";
        setStatus("✅ Alerts are ON for this phone. Tap the test button to prove it.", "ok");
      })
      .catch(function (e) { setStatus("Couldn't turn alerts on: " + e.message, "err"); })
      .then(function () { enableBtn.disabled = false; });
  });

  testBtn.addEventListener("click", function () {
    if (!supported()) { setStatus("Push isn't available in this browser yet — use the Home Screen icon.", "warn"); return; }
    registerSw()
      .then(function (reg) {
        if (Notification.permission !== "granted") {
          return Notification.requestPermission().then(function (perm) {
            if (perm !== "granted") throw new Error("Tap Allow when iPhone asks.");
            return reg;
          });
        }
        return reg;
      })
      .then(function (reg) {
        return reg.showNotification("RCR Alert — test ✅", {
          body: "Alerts work on this phone, Chris. Deposit/order details stay in Pushbullet + email.",
          icon: "/apple-touch-icon.png",
          tag: "rcr-test",
          data: { url: "/alerts.html" },
        });
      })
      .then(function () { setStatus("Test sent — check your lock screen / notification center.", "ok"); })
      .catch(function (e) { setStatus("Test failed: " + e.message, "err"); });
  });

  disableBtn.addEventListener("click", function () {
    if (!supported()) return;
    var endpoint = null;
    registerSw()
      .then(function (reg) { return reg.pushManager.getSubscription(); })
      .then(function (sub) {
        if (!sub) { setStatus("Alerts weren't on for this phone.", "warn"); return null; }
        endpoint = sub.endpoint;
        return sub.unsubscribe();
      })
      .then(function (done) {
        if (!done || !endpoint) return null;
        return api({ action: "unsubscribe", endpoint: endpoint }).catch(function () { return null; });
      })
      .then(function () { setStatus("Alerts are off on this phone.", "warn"); })
      .catch(function (e) { setStatus("Couldn't turn alerts off: " + e.message, "err"); });
  });

  refresh();
})();
