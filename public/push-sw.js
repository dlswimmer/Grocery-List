/* Shows notifications sent through Firebase Cloud Messaging (e.g. "David is
 * heading to Costco"). Registered by src/lib/push.ts under its own scope so it
 * doesn't interfere with the app's offline service worker. */
self.addEventListener('push', (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { notification: { title: 'Grocery List', body: event.data && event.data.text() } }
  }
  const n = payload.notification || payload.data || {}
  event.waitUntil(
    self.registration.showNotification(n.title || 'Grocery List', {
      body: n.body || '',
      icon: n.icon || '/pwa-192.png',
      badge: '/pwa-192.png',
      tag: n.tag || 'grocery-list',
      data: { link: (payload.fcmOptions && payload.fcmOptions.link) || '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const link = (event.notification.data && event.notification.data.link) || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const open = wins.find((w) => new URL(w.url).origin === self.location.origin)
      return open ? open.focus() : self.clients.openWindow(link)
    }),
  )
})
