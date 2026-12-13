// App frame: navigation menu, router, background refresh.
'use strict';

// Menu: [view, icon, label, shown in the phone's bottom bar, platform owner only]
const NAV = [
  ['inbox', 'chat', 'Inbox', true],
  ['contacts', 'users', 'Contacts', true],
  ['appointments', 'calendar', 'Appointments', true],
  ['products', 'bag', 'Products', true],
  ['rules', 'zap', 'Automation', true],
  ['templates', 'template', 'Templates'],
  ['connect', 'plug', 'Connect'],
  ['integrations', 'code', 'Integrations'],
  ['setup', 'list', 'Setup'],
  ['options', 'settings', 'Settings'],
  ['accounts', 'key', 'Accounts', false, true],
];
// What team members see. Agents: chats. Managers: everything except connection, integrations and accounts.
const teamRole = () => (me && me.workspace_id ? me.team_role : null);
const isAgent = () => teamRole() === 'agent';
function canOpen(view) {
  if (view === 'accounts') return me.role === 'owner';
  if (view === 'appointments') return canBook(); // businesses with services only
  const r = teamRole();
  if (r === 'agent') return ['inbox', 'appointments', 'contacts', 'products', 'templates', 'options'].includes(view);
  if (r === 'manager') return !['connect', 'integrations', 'accounts'].includes(view);
  return true;
}
function navItems() {
  return NAV.filter((n) => canOpen(n[0]))
    .map(
      ([v, i, t, main]) => (
        (t = v === 'products' ? PSB(t, 'Services', 'Catalog') : t),
        `<a class="nav-item ${main ? '' : 'desk'}" data-view="${v}" title="${t}">${ic(i)}<span>${t}</span>${v === 'inbox' ? '<b class="dot hidden" data-dot="human"></b>' : v === 'connect' ? '<b class="dot hidden" data-dot="connect"></b>' : ''}</a>`
      ),
    )
    .join('');
}
/** The business switched between products and services: menu labels and the Appointments page follow. */
function syncNav() {
  const more = $('#moreBtn');
  if (!more) return;
  $$('.nav-item[data-view]').forEach((a) => a.remove());
  more.insertAdjacentHTML('beforebegin', navItems());
  $$('.nav-item[data-view]').forEach((a) => {
    a.onclick = () => go(a.dataset.view);
    a.classList.toggle('active', a.dataset.view === current);
  });
  setDots();
}
function renderShell() {
  const owner = me.role === 'owner';
  $('#root').innerHTML = `
    <div class="app" id="app">
      <nav class="nav">
        <div class="logo" title="iBill WhatsApp CRM"><img src="icons/logo.png" alt="iBill WhatsApp CRM"></div>
        ${navItems()}
        <a class="nav-item mob" id="moreBtn">${ic('more')}<span>More</span><b class="dot hidden" data-dot="connect"></b></a>
        <div class="spacer"></div>
        <a class="nav-item desk biz-nav" id="bizNav"></a>
        <a class="nav-item desk" data-theme-btn title="Theme">${ic(themeIcon())}<span>${themeLabel()}</span></a>
        <a class="nav-item desk hidden" data-install title="Install app">${ic('download')}<span>Install</span></a>
        <a class="nav-item desk" id="logoutBtn" title="Log out">${ic('logout')}<span>Logout</span></a>
      </nav>
      <main class="main" id="view"></main>
    </div>`;
  $$('.nav-item[data-view]').forEach((a) => (a.onclick = () => go(a.dataset.view)));
  $('#logoutBtn').onclick = logout;
  drawBizAvatar();
  $$('.nav [data-theme-btn]').forEach((b) => (b.onclick = cycleTheme));
  $('.nav [data-install]').onclick = installApp;
  refreshInstallButtons();
  $('#moreBtn').onclick = () => {
    const items = NAV.filter((n) => !n[3] && canOpen(n[0]));
    const s = modal({
      title: 'More',
      body: `<div class="menu-list" style="padding:4px 0">
      ${items.map(([v, i, t]) => `<button data-go="${v}">${ic(i)}<span class="grow">${v === 'connect' ? (meInfo.connected ? 'WhatsApp number' : 'Connect WhatsApp') : t}</span>${v === 'connect' && !meInfo.connected ? '<span class="pill red">Not connected</span>' : ''}</button>`).join('')}
      <button data-install class="hidden" id="mInstall">${ic('download')}<span class="grow">Install app</span><span class="pill">Free</span></button>
      <button data-theme-btn>${ic(themeIcon())}<span class="grow">Theme</span><span class="pill gray" data-theme-name>${themeLabel()}</span></button>
      <button class="danger" id="mLogout">${ic('logout')}<span>Log out</span></button></div>`,
    });
    $$('[data-go]', s).forEach(
      (b) =>
        (b.onclick = () => {
          closeModal();
          go(b.dataset.go);
        }),
    );
    $('#mInstall', s).onclick = () => {
      closeModal();
      installApp();
    };
    refreshInstallButtons();
    $('[data-theme-btn]', s).onclick = cycleTheme;
    $('#mLogout', s).onclick = () => {
      closeModal();
      logout();
    };
  };
  setDots();
}
function setDots(human) {
  $$('[data-dot=connect]').forEach((d) => d.classList.toggle('hidden', Boolean(meInfo.connected)));
  if (human !== undefined) {
    $$('[data-dot=human]').forEach((d) => d.classList.toggle('hidden', !human));
    setAppBadge(Number(human) || 0);
  }
}
async function logout() {
  await api('logout', { body: {} }).catch(() => {});
  navigator.credentials?.preventSilentAccess?.().catch(() => {});
  me = null;
  chat.id = null;
  setAppBadge(0);
  audio.pause();
  $('#installCard')?.remove();
  meInfo = await api('me').catch(() => meInfo);
  showAuth(false);
}
async function boot(startView) {
  meInfo = await api('me');
  if (!meInfo.account) return showAuth(false);
  me = meInfo.account;
  if (me.must_change_password) return showChangePassword();
  document.title = (meInfo.business_name ? meInfo.business_name + ' · ' : '') + 'iBill WhatsApp CRM';
  renderShell();
  go(startView || location.hash.slice(1) || (meInfo.connected ? 'inbox' : 'setup'));
  startPolling();
}

const views = {};
let current = '';
function go(view) {
  if (!views[view] || !canOpen(view)) view = 'inbox';
  if (current !== view) {
    audio.pause();
    if (cleanupView) {
      cleanupView();
      cleanupView = null;
    }
  }
  current = view;
  if (location.hash.slice(1) !== view) history.replaceState(null, '', '#' + view);
  $$('.nav-item[data-view]').forEach((a) => a.classList.toggle('active', a.dataset.view === view));
  const more = $('#moreBtn');
  if (more) more.classList.toggle('active', !NAV.find((n) => n[0] === view && n[3]));
  $('#app').classList.remove('in-chat');
  views[view]();
}
let cleanupView = null;
window.addEventListener('hashchange', () => {
  if (me && location.hash.slice(1) !== current) go(location.hash.slice(1));
});

let pollTimer = null;
// Polling: fast only while you use the inbox, slower elsewhere and when idle, paused when the tab is hidden.
// The server answers "no change" when nothing happened, so this costs almost nothing.
let lastActivity = Date.now();
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((ev) =>
  addEventListener(ev, () => (lastActivity = Date.now()), { passive: true, capture: true }),
);
let dotsRev = null;
async function pollOnce() {
  if (document.hidden || !me) return;
  try {
    if (current === 'inbox') {
      await loadConvs(true);
      if (chat.id) await loadMessages();
    } else {
      const r = await api('conversations', {
        query: { filter: 'human', limit: 1, ...(dotsRev ? { rev: dotsRev } : {}) },
      });
      if (!r.same) {
        dotsRev = r.rev;
        setDots(r.human_waiting);
      }
    }
  } catch {
    /* offline for a moment */
  }
}
function startPolling() {
  stopPolling();
  const tick = async () => {
    await pollOnce();
    const quiet = Date.now() - lastActivity;
    // inbox open & in use: 3 s · other pages (only the "needs you" badge): 10 s
    // window in the background: 8 s · idle 2 min: 15 s · idle 10 min: 30 s
    const wait =
      quiet > 600000 ? 30000 : quiet > 120000 ? 15000 : current !== 'inbox' ? 10000 : document.hasFocus() ? 3000 : 8000;
    pollTimer = setTimeout(tick, wait);
  };
  pollTimer = setTimeout(tick, 3000);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && me) {
    lastActivity = Date.now();
    pollOnce();
  }
});
function stopPolling() {
  if (pollTimer) clearTimeout(pollTimer);
  pollTimer = null;
}

// page skeleton
const page = (head, body, narrow = false) =>
  `<div class="page"><div class="page-inner ${narrow ? 'narrow' : ''}">${head}${body}</div></div>`;
const pageHead = (title, sub, actions = '') =>
  `<div class="page-head"><div class="grow"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${actions}</div>`;
const loading = () => `<div class="empty"><span class="spin"></span></div>`;

// ---------- theme: auto (follows the device) → light → dark ----------
const THEMES = { auto: ['contrast', 'Auto'], light: ['sun', 'Light'], dark: ['moon', 'Dark'] };
function currentTheme() {
  return document.documentElement.getAttribute('data-theme') || 'auto';
}
const themeIcon = () => THEMES[currentTheme()][0];
const themeLabel = () => THEMES[currentTheme()][1];
function cycleTheme() {
  const next = { auto: 'light', light: 'dark', dark: 'auto' }[currentTheme()];
  if (next === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', next);
  try {
    if (next === 'auto') localStorage.removeItem('wacrm-theme');
    else localStorage.setItem('wacrm-theme', next);
  } catch {
    /* private mode: theme lasts for this visit */
  }
  $$('[data-theme-btn]').forEach((b) => {
    $('svg use', b).setAttribute('href', '#i-' + themeIcon());
    const label = $('span:not(.pill)', b);
    if (label && b.classList.contains('nav-item')) label.textContent = themeLabel();
  });
  $$('[data-theme-name]').forEach((x) => (x.textContent = themeLabel()));
  toast(`Theme: ${themeLabel()}${next === 'auto' ? ' — follows your device' : ''}`);
}

// Your WhatsApp business photo and name in the menu (photo fetched from Meta)
function drawBizAvatar() {
  const el = $('#bizNav');
  if (!el) return;
  const b = meInfo.business || {};
  const name = b.name || meInfo.business_name || '';
  el.title = name + (b.phone ? ' · ' + b.phone : '');
  el.innerHTML = `${avatarHtml(name, b.photo, 'sm')}<span>${esc(name.split(' ')[0] || 'Business')}</span>`;
  el.onclick = () => (canOpen('connect') ? go('connect') : go('options'));
}
