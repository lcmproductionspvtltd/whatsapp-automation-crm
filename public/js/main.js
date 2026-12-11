/* Start the app. */
'use strict';

boot().catch((e) => {
  const offline = !navigator.onLine || /reach the server/i.test(e.message);
  $('#root').innerHTML = offline
    ? `<div class="empty" style="height:100vh"><div><div class="bubble-ico">${ic('alert', 'lg')}</div><h2>No connection</h2><p>Check your internet. If the CRM runs on your computer, make sure it is started.</p><p class="muted" style="margin-top:6px">Retrying automatically…</p><p style="margin-top:12px"><button class="btn primary" onclick="location.reload()">Try again</button></p></div></div>`
    : `<div class="empty" style="height:100vh"><div><div class="bubble-ico">${ic('alert', 'lg')}</div><h2>Something went wrong</h2><p>${esc(e.message)}</p><p style="margin-top:12px"><button class="btn primary" onclick="location.reload()">Reload</button></p></div></div>`;
  if (offline) {
    window.addEventListener('online', () => location.reload(), { once: true });
    setTimeout(() => location.reload(), 15000);
  }
});
