importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT.appspot.com',
  messagingSenderId: 'YOUR_SENDER_ID',
  appId: 'YOUR_APP_ID'
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage(function (payload) {
  const title = (payload.notification && payload.notification.title) || (payload.data && payload.data.title) || 'Yard Bell';
  const body = (payload.notification && payload.notification.body) || (payload.data && payload.data.body) || 'New yard alert';
  return self.registration.showNotification(title, {
    body: body,
    icon: '/logo.svg',
    tag: (payload.data && payload.data.tag) || 'yardbell',
    renotify: true,
    requireInteraction: true,
    vibrate: [400, 120, 400, 120, 600]
  });
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].url && 'focus' in list[i]) return list[i].focus();
    }
    if (clients.openWindow) return clients.openWindow('./');
  }));
});
