// Service worker for browser notifications.
// A push from our server carries no text; we ask the site what the newest story is and show it.
self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let n = { title: 'The Car Guy', body: '', url: '/' };
    try {
      const sub = await self.registration.pushManager.getSubscription();
      const res = await fetch('/api/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'latest', endpoint: sub && sub.endpoint }),
      });
      if (res.ok) n = await res.json();
    } catch { /* show the generic message */ }
    await self.registration.showNotification(n.title, { body: n.body, tag: n.tag, data: { url: n.url } });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) if (w.url === url && 'focus' in w) return w.focus();
    return self.clients.openWindow(url);
  })());
});
