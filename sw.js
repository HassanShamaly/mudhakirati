// مذكرتي — Service Worker: التطبيق يفتح فوراً من الجهاز، والتحديث ينزل في الخلفية
// مهم: أي تعديل في الملفات لازم معاه رفع رقم النسخة هنا، وإلا مش هيوصل للأجهزة
const CACHE = 'mudhakirati-v9';
const ASSETS = ['./', './index.html', './manifest.json', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ASSETS.map(u =>
    fetch(new Request(u, { cache: 'reload' })).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return c.put(u, r); })
  ))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

// النسخة المخزّنة أولاً (ما يستناش الشبكة الضعيفة)، والشبكة لأي حاجة مش متخزّنة
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  const page = e.request.mode === 'navigate' && /(\/|\/index\.html)$/.test(url.pathname);
  e.respondWith(caches.open(CACHE).then(c => c.match(page ? './index.html' : e.request)).then(hit => hit || fetch(e.request)));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(cs => cs.length ? cs[0].focus() : clients.openWindow('./')));
});

// التذكير اليومي (يوصل من GitHub Actions الساعة ١١ صباحاً)
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch { d = { title: 'مذكرتي', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'مذكرتي', {
    body: d.body || '', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png',
    tag: 'daily-reminder', renotify: true, dir: 'rtl', lang: 'ar', requireInteraction: true
  }));
});
