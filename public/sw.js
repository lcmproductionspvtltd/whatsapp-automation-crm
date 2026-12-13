/* Service worker: makes the CRM an installable app and lets it open instantly / offline.
   Strategy: network first (you always get the newest version), cached copy when offline.
   Never touches /api, /media or /webhook — chats and data always come live from the server. */
'use strict';
const CACHE = 'wacrm-v4.11';
const SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/icons/logo.png',
  '/icons/favicon-32.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/apple-touch-icon.png',
  '/css/style.css',
  '/js/core/helpers.js',
  '/js/core/api.js',
  '/js/core/ui.js',
  '/js/core/pwa.js',
  '/js/voice/recorder.js',
  '/js/voice/player.js',
  '/js/voice/voice-input.js',
  '/js/components/ui-kit.js',
  '/js/components/answers-editor.js',
  '/js/components/bot-tester.js',
  '/js/components/meta-signup.js',
  '/js/shell.js',
  '/js/views/auth.js',
  '/js/views/setup.js',
  '/js/views/inbox.js',
  '/js/views/contacts.js',
  '/js/views/products.js',
  '/js/views/automation.js',
  '/js/views/templates.js',
  '/js/views/connect.js',
  '/js/views/settings.js',
  '/js/views/integrations.js',
  '/js/views/apps.js',
  '/js/views/appointments.js',
  '/js/views/workflows.js',
  '/js/views/flow-designer.js',
  '/js/views/accounts.js',
  '/js/main.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const LIVE = ['/api/', '/media/', '/webhook', '/health'];

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || LIVE.some((p) => url.pathname.startsWith(p))) return;

  // Pages: always the app shell (hash routes like /#inbox)
  const isPage = req.mode === 'navigate';
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(isPage ? '/' : req, copy));
        }
        return res;
      })
      .catch(async () =>
        isPage
          ? (await caches.match('/')) || Response.error()
          : (await caches.match(req, { ignoreSearch: true })) || Response.error(),
      ),
  );
});
