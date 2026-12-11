/* Start the app. */
'use strict';

boot().catch((e) => {
  if (!navigator.onLine) {
    $('#root').innerHTML = `<div class="empty" style="height:100vh"><div><div class="bubble-ico">${ic('alert', 'lg')}</div><h2>You're offline</h2><p>Connect to the internet — the CRM opens as soon as you're back.</p><p style="margin-top:12px"><button class="btn primary" onclick="location.reload()">Try again</button></p></div></div>`;
    window.addEventListener('online', () => location.reload(), { once: true });
    return;
  }
  $('#root').innerHTML =
    `<div class="empty" style="height:100vh"><div><div class="bubble-ico">${ic('alert', 'lg')}</div><h2>Can't reach the server</h2><p>${esc(e.message)}</p><p style="margin-top:8px">Start it with <code>node server.js</code> and reload this page.</p></div></div>`;
});
