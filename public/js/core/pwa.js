// Installable app (PWA): service worker, "Install app" button, app-icon badge.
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
  mac: () => /macintosh|mac os x/i.test(navigator.userAgent) && !pwa.ios(),
  safariMac: () =>
    pwa.mac() && /^((?!chrome|chromium|android|crios|fxios|edg|opr|firefox).)*safari/i.test(navigator.userAgent),
  // Safari's "Add to Dock" arrived in Safari 17 (macOS Sonoma)
  safariVersion: () => Number((navigator.userAgent.match(/Version\/(\d+)/) || [])[1] || 0),
  browser: () => {
    const ua = navigator.userAgent;
    if (/edg\//i.test(ua)) return 'edge';
    if (/firefox|fxios/i.test(ua)) return 'firefox';
    if (/opr\//i.test(ua)) return 'opera';
    if (navigator.brave) return 'brave';
    if (/chrome|chromium|crios/i.test(ua)) return 'chrome';
    if (/safari/i.test(ua)) return 'safari';
    return 'other';
  },
  // Installing needs https, localhost or 127.0.0.1 — a plain http://192.168… address can't install
  secure: () => window.isSecureContext,
  // Show the button whenever we can install or at least explain how: the browser's own prompt,
  // iPhone / iPad, and every desktop browser (Chrome on a Mac often holds its prompt back)
  canOffer: () =>
    !pwa.installed() && !window.DEMO_API && (Boolean(pwa.prompt) || pwa.ios() || !/android/i.test(navigator.userAgent)),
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
  installCard();
}

// One-time "Install on this Mac / computer" card. The Install item sits at the foot of the side
// menu, below the fold on a laptop screen, so we offer it once; Install or Not now closes it for good.
const INSTALL_SEEN = 'ibill-install-card';
function installCard() {
  const old = $('#installCard');
  const desktop = matchMedia('(min-width: 769px)').matches;
  let seen = '';
  try {
    seen = localStorage.getItem(INSTALL_SEEN) || '';
  } catch {}
  if (!pwa.canOffer() || !desktop || seen || !$('#app') || (!pwa.prompt && !pwa.secure())) {
    if (old) old.remove();
    return;
  }
  if (old) return;
  const done = () => {
    try {
      localStorage.setItem(INSTALL_SEEN, '1');
    } catch {}
    $('#installCard')?.remove();
  };
  document.body.insertAdjacentHTML(
    'beforeend',
    `<div class="install-card" id="installCard" role="dialog" aria-label="Install app">
      <img src="icons/icon-192.png" alt="">
      <div class="grow"><b>Install iBill CRM on this ${pwa.mac() ? 'Mac' : 'computer'}</b>
        <span class="muted small">Own window and ${pwa.mac() ? 'Dock' : 'taskbar'} icon, opens instantly.</span></div>
      <button class="btn sm" data-later>Not now</button>
      <button class="btn sm primary" data-go>${ic('download', 'sm')} Install</button>
    </div>`,
  );
  const card = $('#installCard');
  card.querySelector('[data-later]').onclick = done;
  card.querySelector('[data-go]').onclick = () => {
    done();
    installApp();
  };
}

async function installApp() {
  if (pwa.prompt) {
    pwa.prompt.prompt();
    const { outcome } = await pwa.prompt.userChoice;
    if (outcome === 'accepted') pwa.prompt = null;
    refreshInstallButtons();
    return;
  }
  const b = pwa.browser();
  const mac = pwa.mac();
  const tip = [];
  let steps;
  if (pwa.ios()) {
    steps = [
      ['share', 'Tap the <b>Share</b> button in Safari (the square with an arrow).'],
      ['plus', 'Scroll and tap <b>Add to Home Screen</b>.'],
      ['check', 'Tap <b>Add</b>. The CRM opens full screen like an app.'],
    ];
  } else if (!pwa.secure()) {
    steps = [
      [
        'alert',
        `This address (<b>${esc(location.host)}</b>) can't be installed — browsers only install apps from <b>https://</b> or <b>localhost</b>.`,
      ],
      [
        'check',
        `On this computer open <b>http://localhost:${esc(location.port || '80')}</b> and install from there, or use your online (https) address.`,
      ],
    ];
  } else if (b === 'safari') {
    steps =
      pwa.safariVersion() >= 17
        ? [
            [
              'share',
              'In the menu bar choose <b>File → Add to Dock…</b> (or the <b>Share</b> button → <b>Add to Dock</b>).',
            ],
            ['check', 'Click <b>Add</b>. iBill CRM appears in your Dock and Launchpad and opens in its own window.'],
          ]
        : [
            [
              'alert',
              'This Safari is too old to install apps — <b>Add to Dock</b> needs Safari 17 (macOS Sonoma) or newer.',
            ],
            [
              'check',
              'Update macOS, or open this page in <b>Google Chrome</b> or <b>Microsoft Edge</b> and install from there.',
            ],
          ];
  } else if (b === 'firefox') {
    steps = [
      ['alert', 'Firefox on a computer cannot install web apps.'],
      [
        'check',
        `Open <b>${esc(location.origin)}</b> in ${mac ? '<b>Safari</b>, ' : ''}<b>Google Chrome</b> or <b>Microsoft Edge</b> and click <b>Install</b> there.`,
      ],
    ];
  } else if (b === 'edge') {
    steps = [
      [
        'plus',
        'Click the <b>App available</b> icon at the right of the address bar, <b>or</b> open the menu <b>···</b> → <b>Apps</b> → <b>Install this site as an app</b>.',
      ],
      ['check', 'Click <b>Install</b>. iBill CRM gets its own window and icon.'],
    ];
  } else {
    steps = [
      [
        'plus',
        'Click the <b>install icon</b> (a screen with a down arrow) at the right of the address bar, <b>or</b> open the menu <b>⋮</b> → <b>Cast, save and share</b> → <b>Install page as app…</b>',
      ],
      ['check', 'Click <b>Install</b>. iBill CRM gets its own window and icon.'],
    ];
  }
  if (mac && pwa.secure() && b !== 'firefox' && !(b === 'safari' && pwa.safariVersion() < 17))
    steps.push([
      'grid',
      `Find it later in <b>Launchpad</b>${b === 'safari' ? '' : ' or <b>Applications → ' + (b === 'edge' ? 'Edge Apps' : 'Chrome Apps') + '</b>'}. Right-click its Dock icon → <b>Options → Keep in Dock</b>.`,
    ]);
  if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname))
    tip.push('Running on this computer: start the CRM first (<b>Setup.command</b>), then open the app.');
  modal({
    title: 'Install iBill WhatsApp CRM',
    body: `<p class="muted" style="margin:6px 0 14px">Get an app icon on your ${pwa.ios() ? 'home screen' : mac ? 'Mac' : 'computer'} — opens full screen, no browser bars.</p>
      <ol class="install-steps">${steps.map(([i, t]) => `<li>${ic(i === 'share' ? 'upload' : i, 'sm')}<span>${t}</span></li>`).join('')}</ol>
      ${tip.map((t) => `<p class="muted small" style="margin-top:12px">${t}</p>`).join('')}`,
    foot: '<button class="btn primary" data-close>Got it</button>',
  });
}

// Number of chats waiting for you, shown on the installed app's icon (desktop + Android)
function setAppBadge(n) {
  if (!('setAppBadge' in navigator)) return;
  (n > 0 ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
}
