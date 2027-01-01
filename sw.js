self.addEventListener('push', e => {
  const d = e.data ? e.data.json() : {};
  e.waitUntil(self.registration.showNotification(d.title || 'Thaís Mendes Nails', {
    body: d.body, tag: d.tag, icon: '/static/admin-icon-192.png', data: { url: d.url || '/admin.html' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = e.notification.data.url;
  e.waitUntil((async () => {
    const list = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = list.find(w => new URL(w.url).pathname.startsWith('/admin'));
    if (!c) return clients.openWindow(url);
    await c.focus();
    c.postMessage({ url });
  })());
});