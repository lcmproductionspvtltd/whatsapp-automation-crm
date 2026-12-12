/* Installable app (PWA): service worker, "Install app" button, app-icon badge. */
'use strict';

const pwa = {
  prompt: null, // Chrome / Edge / Android install prompt, saved until the user taps "Install app"
  installed: () =>
    matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: minimal-ui)').matches ||
    navigator.standalone === true,
  ios: () =>
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1),
  safariMac: () => /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent) && !pwa.ios(),
  // Show the button when the browser can install, or when we can at least explain how (iPhone / Safari)
  canOffer: () => !pwa.installed() && !window.DEMO_API && (Boolean(pwa.prompt) || pwa.ios() || pwa.safariMac()),
};

if ('serviceWorker' in navigator && !window.DEMO_API && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  pwa.prompt = e;
  refreshInstallButtons();
});
window.addEventListener('appinstalled', () => {
  pwa.prompt = null;
  refreshInstallButtons();
  toast('App installed — open it from your home screen or apps');
});

function refreshInstallButtons() {
  $$('[data-install]').forEach((el) => el.classList.toggle('hidden', !pwa.canOffer()));
}

async function installApp() {
  if (pwa.prompt) {
    pwa.prompt.prompt();
    const { outcome } = await pwa.prompt.userChoice;
    if (outcome === 'accepted') pwa.prompt = null;
    refreshInstallButtons();
    return;
  }
  const steps = pwa.ios()
    ? [
        ['share', 'Tap the <b>Share</b> button in Safari (the square with an arrow).'],
        ['plus', 'Scroll and tap <b>Add to Home Screen</b>.'],
        ['check', 'Tap <b>Add</b>. The CRM opens full screen like an app.'],
      ]
    : pwa.safariMac()
      ? [
          ['share', 'In the Safari menu bar choose <b>File → Add to Dock…</b>'],
          ['check', 'Click <b>Add</b>. The CRM opens in its own window from the Dock.'],
        ]
      : [
          ['plus', 'Open the browser menu (<b>⋮</b>) and choose <b>Install app</b> or <b>Add to Home screen</b>.'],
          ['check', 'Confirm. The CRM gets its own icon and window.'],
        ];
  modal({
    title: 'Install iBill WhatsApp CRM',
    body: `<p class="muted" style="margin:6px 0 14px">Get an app icon on your ${pwa.ios() ? 'home screen' : 'computer'} — opens full screen, no browser bars.</p>
      <ol class="install-steps">${steps.map(([i, t]) => `<li>${ic(i === 'share' ? 'upload' : i, 'sm')}<span>${t}</span></li>`).join('')}</ol>`,
    foot: '<button class="btn primary" data-close>Got it</button>',
  });
}

// Number of chats waiting for you, shown on the installed app's icon (desktop + Android)
function setAppBadge(n) {
  if (!('setAppBadge' in navigator)) return;
  (n > 0 ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}
