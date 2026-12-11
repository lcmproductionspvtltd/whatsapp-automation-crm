/* Start the app. */
'use strict';

boot().catch((e) => {
  $('#root').innerHTML =
    `<div class="empty" style="height:100vh"><div><div class="bubble-ico">${ic('alert', 'lg')}</div><h2>Can't reach the server</h2><p>${esc(e.message)}</p><p style="margin-top:8px">Start it with <code>node server.js</code> and reload this page.</p></div></div>`;
});
