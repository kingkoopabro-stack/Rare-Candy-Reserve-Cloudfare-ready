// RCR Alerts service worker — Web Push display + click routing.
// Served from site root so its scope covers /alerts.html.
self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = String(data.title || "RCR Alert").slice(0, 80);
  const options = {
    body: String(data.body || "Something needs your attention, Chris.").slice(0, 240),
    icon: "/apple-touch-icon.png",
    badge: "/apple-touch-icon.png",
    tag: String(data.tag || "rcr-alert").slice(0, 60),
    renotify: true,
    data: { url: safeUrl(data.url) },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = safeUrl(event.notification.data && event.notification.data.url);
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(url).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});

function safeUrl(url) {
  const fallback = "/alerts.html";
  if (!url || typeof url !== "string") return fallback;
  try {
    const parsed = new URL(url, self.location.origin);
    // Same-site paths only — an alert must never bounce Chris elsewhere.
    if (parsed.origin !== self.location.origin) return fallback;
    return parsed.pathname + parsed.search + parsed.hash;
  } catch {
    return fallback;
  }
}
