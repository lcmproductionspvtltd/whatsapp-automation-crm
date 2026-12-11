/* App frame: navigation menu, router, background refresh. */
'use strict';

// Menu: [view, icon, label, shown in the phone's bottom bar, owner only]
const NAV = [
  ['inbox', 'chat', 'Inbox', true],
  ['contacts', 'users', 'Contacts', true],
  ['products', 'bag', 'Products', true],
  ['rules', 'zap', 'Automation', true],
  ['templates', 'template', 'Templates'],
  ['connect', 'plug', 'Connect'],
  ['setup', 'list', 'Setup'],
  ['options', 'settings', 'Settings'],
  ['accounts', 'key', 'Accounts', false, true],
];
function renderShell() {
  const owner = me.role === 'owner';
  $('#root').innerHTML = `
    <div class="app" id="app">
      <nav class="nav">
        <div class="logo" title="WhatsApp CRM">${ic('logo', 'lg')}</div>
        ${NAV.filter((n) => !n[4] || owner)
          .map(
            ([v, i, t, main]) =>
              `<a class="nav-item ${main ? '' : 'desk'}" data-view="${v}" title="${t}">${ic(i)}<span>${t}</span>${v === 'inbox' ? '<b class="dot hidden" data-dot="human"></b>' : v === 'connect' ? '<b class="dot hidden" data-dot="connect"></b>' : ''}</a>`,
          )
          .join('')}
        <a class="nav-item mob" id="moreBtn">${ic('more')}<span>More</span><b class="dot hidden" data-dot="connect"></b></a>
        <div class="spacer"></div>
        <a class="nav-item desk hidden" data-install title="Install app">${ic('download')}<span>Install</span></a>
        <a class="nav-item desk" id="logoutBtn" title="Log out">${ic('logout')}<span>Logout</span></a>
      </nav>
      <main class="main" id="view"></main>
    </div>`;
  $$('.nav-item[data-view]').forEach((a) => (a.onclick = () => go(a.dataset.view)));
  $('#logoutBtn').onclick = logout;
  $('.nav [data-install]').onclick = installApp;
  refreshInstallButtons();
  $('#moreBtn').onclick = () => {
    const items = NAV.filter((n) => !n[3] && (!n[4] || owner));
    const s = modal({
      title: 'More',
      body: `<div class="menu-list" style="padding:4px 0">
      ${items.map(([v, i, t]) => `<button data-go="${v}">${ic(i)}<span class="grow">${v === 'connect' ? (meInfo.connected ? 'WhatsApp number' : 'Connect WhatsApp') : t}</span>${v === 'connect' && !meInfo.connected ? '<span class="pill red">Not connected</span>' : ''}</button>`).join('')}
      <button data-install class="hidden" id="mInstall">${ic('download')}<span class="grow">Install app</span><span class="pill">Free</span></button>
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
  me = null;
  chat.id = null;
  setAppBadge(0);
  audio.pause();
  meInfo = await api('me').catch(() => meInfo);
  showAuth(false);
}
async function boot(startView) {
  meInfo = await api('me');
  if (!meInfo.account) return showAuth(false);
  me = meInfo.account;
  if (me.must_change_password) return showChangePassword();
  document.title = (meInfo.business_name || 'WhatsApp') + ' · CRM';
  renderShell();
  go(startView || location.hash.slice(1) || (meInfo.connected ? 'inbox' : 'setup'));
  startPolling();
}

const views = {};
let current = '';
function go(view) {
  if (!views[view] || (view === 'accounts' && me.role !== 'owner')) view = 'inbox';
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
function startPolling() {
  stopPolling();
  pollTimer = setInterval(async () => {
    if (document.hidden || !me) return;
    try {
      if (current === 'inbox') {
        await loadConvs(true);
        if (chat.id) await loadMessages();
      } else {
        const r = await api('conversations', { query: { filter: 'human' } });
        setDots(r.human_waiting);
      }
    } catch {
      /* offline for a moment */
    }
  }, 3000);
}
function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

// page skeleton
const page = (head, body, narrow = false) =>
  `<div class="page"><div class="page-inner ${narrow ? 'narrow' : ''}">${head}${body}</div></div>`;
const pageHead = (title, sub, actions = '') =>
  `<div class="page-head"><div class="grow"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${actions}</div>`;
const loading = () => `<div class="empty"><span class="spin"></span></div>`;
