/* Integrations → Connected apps: Google Sheets, Slack, Discord, Teams, Telegram, Zapier / Make / n8n,
   and importing contacts or products from a Google Sheet. */
'use strict';

const APP_INFO = {
  sheets: {
    icon: 'table',
    color: '#0f9d58',
    name: 'Google Sheets',
    blurb: 'Every message, new customer or order becomes a row in your sheet.',
    steps: [
      'Open your Google Sheet → <b>Extensions → Apps Script</b>.',
      'Delete what is there, paste the code below and press <b>Save</b>.',
      '<b>Deploy → New deployment</b> → type <b>Web app</b> → Execute as <b>Me</b>, Who has access <b>Anyone</b> → <b>Deploy</b> and allow access.',
      'Copy the <b>Web app URL</b> (ends with <code>/exec</code>) and paste it here.',
    ],
    label: 'Web app URL',
    ph: 'https://script.google.com/macros/s/…/exec',
  },
  slack: {
    icon: 'hash',
    color: '#611f69',
    name: 'Slack',
    blurb: 'Get a Slack message when a customer writes, orders or needs you.',
    steps: [
      'Go to <b>api.slack.com/apps</b> → <b>Create New App</b> → From scratch.',
      'Open <b>Incoming Webhooks</b> → switch it <b>On</b> → <b>Add New Webhook to Workspace</b> → pick the channel.',
      'Copy the webhook URL and paste it here.',
    ],
    label: 'Webhook URL',
    ph: 'https://hooks.slack.com/services/…',
  },
  discord: {
    icon: 'chat',
    color: '#5865f2',
    name: 'Discord',
    blurb: 'Post alerts into a Discord channel for your team.',
    steps: [
      'In Discord open the channel’s <b>Edit Channel → Integrations → Webhooks</b>.',
      '<b>New Webhook</b> → <b>Copy Webhook URL</b> and paste it here.',
    ],
    label: 'Webhook URL',
    ph: 'https://discord.com/api/webhooks/…',
  },
  teams: {
    icon: 'team',
    color: '#4b53bc',
    name: 'Microsoft Teams',
    blurb: 'Alerts in a Teams channel.',
    steps: [
      'In the Teams channel open <b>••• → Workflows</b>.',
      'Choose <b>Post to a channel when a webhook request is received</b> and finish the steps.',
      'Copy the URL it gives you and paste it here.',
    ],
    label: 'Workflow URL',
    ph: 'https://…logic.azure.com/workflows/…',
  },
  telegram: {
    icon: 'send',
    color: '#229ed9',
    name: 'Telegram',
    blurb: 'Alerts on your phone through your own Telegram bot.',
    steps: [
      'In Telegram open <b>@BotFather</b> → send <code>/newbot</code> → copy the <b>token</b>.',
      'Open your new bot and send it any message (or add it to a group and write there).',
      'Paste the token here and press <b>Find my chat</b>.',
    ],
  },
  webhook: {
    icon: 'webhook',
    color: '#ff6a00',
    name: 'Zapier · Make · n8n',
    blurb: 'Start any automation: CRM, email, invoices, 5,000+ apps.',
    steps: [
      '<b>Zapier</b>: trigger <b>Webhooks by Zapier → Catch Hook</b>. <b>Make</b>: <b>Webhooks → Custom webhook</b>. <b>n8n</b>: a <b>Webhook</b> node (POST). <b>Pabbly</b>: <b>Webhook</b> trigger.',
      'Copy the webhook URL it shows and paste it here, then press <b>Save &amp; test</b> so the tool learns the fields.',
    ],
    label: 'Webhook URL',
    ph: 'https://hooks.zapier.com/hooks/catch/…',
  },
};

const SHEET_SCRIPT = `function doPost(e) {
  var d = JSON.parse(e.postData.contents);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(d.sheet) || ss.insertSheet(d.sheet);
  var keys = Object.keys(d.row);
  if (sh.getLastRow() === 0) sh.appendRow(keys);
  sh.appendRow(keys.map(function (k) { return d.row[k]; }));
  return ContentService.createTextOutput('ok');
}`;

let appsData = null;

const appIco = (type, size = '') =>
  `<span class="app-ico ${size}" style="--app:${APP_INFO[type].color}">${ic(APP_INFO[type].icon, size === 'lg' ? '' : 'sm')}</span>`;

const codeBox = (txt) =>
  `<div class="code"><button type="button" class="icon-btn sm code-copy" title="Copy">${ic('copy', 'sm')}</button><pre><code>${esc(txt)}</code></pre></div>`;

function bindCopies(root) {
  $$('.code-copy', root).forEach(
    (b) =>
      (b.onclick = () =>
        navigator.clipboard?.writeText($('code', b.parentElement).textContent).then(
          () => toast('Copied'),
          () => toast('Select the text and copy it'),
        )),
  );
}

async function drawApps() {
  const box = $('#appsPanel');
  if (!box) return;
  try {
    appsData = await api('apps');
  } catch (e) {
    box.innerHTML = `<div class="empty-mini">${ic('alert', 'lg')}<p>${esc(e.message)}</p></div>`;
    return;
  }
  const d = appsData;
  const state = (a) =>
    !a.enabled
      ? '<span class="pill gray">Paused</span>'
      : !a.last
        ? '<span class="pill blue">Connected</span>'
        : a.last.ok
          ? `<span class="pill">Working · ${fmtTime(a.last.at)}</span>`
          : `<span class="pill red" title="${esc(a.last.error || '')}">Failed · ${fmtTime(a.last.at)}</span>`;

  box.innerHTML = `
    ${
      d.apps.length
        ? `<div class="card" style="margin-bottom:16px"><div class="card-head"><div class="ico">${ic('plug')}</div><div class="grow"><h3>Your connected apps</h3><p class="muted small">Each one gets only the events you chose.</p></div></div>
      <div class="app-list">${d.apps
        .map(
          (
            a,
          ) => `<div class="app-row">${appIco(a.type)}<div class="grow"><b>${esc(a.name)}</b><span class="muted small">${a.events.map((e) => esc(d.events[e] || e)).join(' · ')}</span>${a.last && !a.last.ok ? `<span class="small" style="color:var(--red)">${esc(a.last.error)}</span>` : ''}</div>
          ${state(a)}<button type="button" class="btn sm" data-apptest="${a.id}">${ic('send', 'sm')}<span class="hide-sm">Test</span></button><button type="button" class="icon-btn sm" data-appedit="${a.id}" title="Settings">${ic('settings', 'sm')}</button></div>`,
        )
        .join('')}</div></div>`
        : ''
    }
    <h3 class="section-title">Add an app</h3>
    <div class="app-grid">${Object.keys(APP_INFO)
      .map(
        (
          t,
        ) => `<button type="button" class="app-tile" data-appnew="${t}">${appIco(t, 'lg')}<b>${APP_INFO[t].name}</b><span class="muted small">${APP_INFO[t].blurb}</span>
          <span class="app-add">${ic('plus', 'sm')} Connect${d.apps.some((a) => a.type === t) ? ' another' : ''}</span></button>`,
      )
      .join('')}</div>

    <form class="card" id="sheetImport" style="margin-top:16px"><div class="card-head">${appIco('sheets')}<div class="grow"><h3>Import from Google Sheets</h3><p class="muted small">Bring in a customer list or your product list in one click. Run it again any time — existing rows are updated, not doubled.</p></div></div>
      <div class="grid-2">
        <label class="field"><span>Sheet link</span><input name="url" placeholder="https://docs.google.com/spreadsheets/d/…" required>${hint('In the sheet press Share → General access → <b>Anyone with the link</b> (Viewer), then copy the link. The tab open in the link is imported.')}</label>
        <div class="field"><span>Import as</span><div class="seg" style="margin-top:6px">
          <label><input type="radio" name="kind" value="contacts" checked><span>${ic('users', 'sm')} Contacts</span></label>
          <label><input type="radio" name="kind" value="products"><span>${ic('bag', 'sm')} Products</span></label></div>
          ${hint('Contacts columns: <b>Phone</b>, Name, Tags, Notes, Stage. Products columns: <b>Name</b>, Price, Description, SKU, Keywords, Link. Header names in row 1; other columns are ignored.')}</div>
      </div>
      <label class="field" style="max-width:260px"><span>Country code for 10-digit numbers</span><input name="cc" value="91" inputmode="numeric" maxlength="4">${hint('Numbers without a country code get this one (91 = India). Numbers with a country code are kept as they are.')}</label>
      <div class="note">${ic('shield', 'sm')}<span>Imported contacts are <b>not</b> messaged automatically. To start a chat with them you need an approved template (WhatsApp’s rule).</span></div>
      <div class="row wrap" style="gap:8px;margin-top:14px"><button class="btn primary">${ic('download', 'sm')} Import now</button><span class="muted small" id="importOut"></span></div>
    </form>`;

  $$('[data-appnew]', box).forEach((b) => (b.onclick = () => appModal({ type: b.dataset.appnew })));
  $$('[data-appedit]', box).forEach(
    (b) => (b.onclick = () => appModal(d.apps.find((a) => a.id === b.dataset.appedit))),
  );
  $$('[data-apptest]', box).forEach(
    (b) =>
      (b.onclick = async () => {
        b.disabled = true;
        try {
          await api('app_test', { body: { id: b.dataset.apptest } });
          toast('Test delivered ✅');
        } catch (e) {
          fail(e);
        }
        drawApps();
      }),
  );
  $('#sheetImport').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = $('button.primary', f);
    btn.disabled = true;
    $('#importOut').textContent = 'Reading the sheet…';
    try {
      const r = await api('sheet_import', {
        body: { url: f.url.value, kind: f.kind.value, cc: f.cc.value.replace(/\D/g, '') },
      });
      const what = f.kind.value === 'contacts' ? 'contacts' : 'products';
      $('#importOut').textContent =
        `${r.added} new, ${r.updated} updated${r.skipped ? `, ${r.skipped} rows skipped (no ${what === 'contacts' ? 'valid phone' : 'name'})` : ''}.`;
      toast(`Imported ${r.added + r.updated} ${what} ✅`);
    } catch (err) {
      $('#importOut').textContent = '';
      fail(err);
    }
    btn.disabled = false;
  };
}

function appModal(app) {
  const t = app.type;
  const info = APP_INFO[t];
  const d = appsData;
  const isNew = !app.id;
  const events = app.events || d.default_events;
  const s = modal({
    title: `${appIco(t)} ${esc(info.name)}`,
    wide: true,
    body: `<form id="appForm" autocomplete="off">
      <ol class="steps-list">${info.steps.map((x) => `<li>${x}</li>`).join('')}</ol>
      ${t === 'sheets' ? codeBox(SHEET_SCRIPT) + hint('Each event goes to its own tab (message.received, order.received…), created automatically with a header row.') : ''}
      <div class="grid-2" style="margin-top:12px">
        <label class="field"><span>Name</span><input name="name" value="${esc(app.name || info.name)}" maxlength="60">${hint('Only for you, e.g. “Sales channel” or “Orders sheet”.')}</label>
        ${
          t === 'telegram'
            ? `<label class="field"><span>Bot token</span><input name="token" value="${esc(app.token || '')}" placeholder="123456789:AA…" spellcheck="false">${hint('From @BotFather. Stored on your server and never shown again in full.')}</label>`
            : `<label class="field"><span>${info.label}</span><input name="url" value="${esc(app.url || '')}" placeholder="${info.ph}" spellcheck="false" required></label>`
        }
      </div>
      ${
        t === 'telegram'
          ? `<label class="field"><span>Chat</span><div class="copy"><input name="chat_id" value="${esc(app.chat_id || '')}" placeholder="Chat ID, e.g. 123456789"><button type="button" class="btn" id="tgFind">${ic('search', 'sm')} Find my chat</button></div><div id="tgChats"></div>${hint('Send your bot a message first, then press Find my chat and pick it. Group IDs start with -100.')}</label>`
          : ''
      }
      <div class="field"><span>Send these events</span><div class="ev-grid">${Object.entries(d.events)
        .map(
          ([k, v]) =>
            `<label class="switch"><input type="checkbox" name="ev" value="${k}" ${events.includes(k) ? 'checked' : ''}><span>${esc(v)}<small><code>${k}</code></small></span></label>`,
        )
        .join(
          '',
        )}</div>${hint('“Message delivered / read” can be many events — turn it on only if you need delivery reports.')}</div>
      ${
        t === 'webhook'
          ? `<label class="field"><span>Signing secret</span><div class="copy"><input readonly value="${esc(app.secret || 'created when you save')}" id="appSecret"><button type="button" class="btn" id="appSecretCopy">${ic('copy', 'sm')}</button></div>${hint('Each request carries X-WACRM-Signature: sha256=HMAC-SHA256(body, secret) and X-WACRM-Event. Body: { event, created_at, data }.')}</label>`
          : ''
      }
      <label class="switch"><input type="checkbox" name="enabled" ${app.enabled === false ? '' : 'checked'}><span>On<small>Switch off to pause without losing the settings.</small></span></label>
    </form>`,
    foot: `${isNew ? '' : `<button type="button" class="btn danger" id="appDel">${ic('trash', 'sm')} Remove</button>`}<span class="grow"></span>
      <button type="button" class="btn" data-close>Cancel</button><button type="button" class="btn primary" id="appSave">${ic('check', 'sm')} Save &amp; test</button>`,
  });
  bindCopies(s);
  const f = $('#appForm', s);
  const save = async () => {
    const r = await api('app_save', {
      body: {
        id: app.id,
        type: t,
        name: f.name.value,
        url: f.url?.value,
        token: f.token?.value,
        chat_id: f.chat_id?.value,
        enabled: f.enabled.checked,
        events: $$('[name=ev]:checked', f).map((x) => x.value),
      },
    });
    app = r.app;
    return r.app;
  };
  $('#appSave', s).onclick = async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try {
      const a = await save();
      try {
        await api('app_test', { body: { id: a.id } });
        toast('Saved — test delivered ✅');
        closeModal();
      } catch (err) {
        fail(err); // saved, but the app refused the test: keep the window open to fix it
      }
    } catch (err) {
      fail(err);
    }
    b.disabled = false;
    drawApps();
  };
  const del = $('#appDel', s);
  if (del)
    del.onclick = async () => {
      if (!(await ask(`Remove ${app.name}?`, 'It stops getting events right away.', { ok: 'Remove', danger: true })))
        return appModal(app);
      try {
        await api('app_delete', { body: { id: app.id } });
        toast('Removed');
      } catch (e) {
        fail(e);
      }
      drawApps();
    };
  const cp = $('#appSecretCopy', s);
  if (cp)
    cp.onclick = () => {
      navigator.clipboard?.writeText($('#appSecret', s).value).catch(() => {});
      toast('Copied');
    };
  const find = $('#tgFind', s);
  if (find)
    find.onclick = async () => {
      find.disabled = true;
      try {
        const r = await api('telegram_chats', { body: { token: f.token.value, id: app.id } });
        $('#tgChats', s).innerHTML = r.chats.length
          ? `<div class="chip-row">${r.chats.map((c) => `<button type="button" class="chip" data-chat="${esc(c.id)}">${ic(c.type === 'private' ? 'user' : 'users', 'sm')} ${esc(c.name || c.id)}</button>`).join('')}</div>`
          : `<p class="muted small">No chats yet — send your bot a message in Telegram, then press Find my chat again.</p>`;
        $$('[data-chat]', s).forEach(
          (b) =>
            (b.onclick = () => {
              f.chat_id.value = b.dataset.chat;
              $$('[data-chat]', s).forEach((x) => x.classList.toggle('on', x === b));
            }),
        );
      } catch (e) {
        fail(e);
      }
      find.disabled = false;
    };
}
