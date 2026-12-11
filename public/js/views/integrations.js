/* Integrations: let other software (HRM, ERP, shop, CRM…) send WhatsApp messages through this CRM. */
'use strict';

let integrationsTab = recall('integrations', 'keys');

views.integrations = async () => {
  $('#view').innerHTML = page('', loading());
  let d;
  try {
    d = await api('api_keys');
  } catch (e) {
    return fail(e);
  }
  const base = d.base_url;
  const KEY = 'wcrm_YOUR_API_KEY';
  const code = (txt, lang = '') =>
    `<div class="code"><button type="button" class="icon-btn sm code-copy" title="Copy">${ic('copy', 'sm')}</button><pre data-lang="${lang}"><code>${esc(txt)}</code></pre></div>`;
  const curl = (method, path, body) =>
    `curl -X ${method} ${base}${path} \\\n  -H "Authorization: Bearer ${KEY}"` +
    (body ? ` \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(body, null, 2)}'` : '');

  const endpoints = [
    ['POST', '/messages', 'Send one message: text, approved template, or a file from a link'],
    ['POST', '/messages/bulk', 'Send up to 100 messages in one call (e.g. payroll for all staff)'],
    ['GET', '/messages/{id}', 'Delivery status: sent → delivered → read, or failed with the reason'],
    ['GET', '/templates', 'Your approved message templates'],
    ['GET', '/contacts?phone=91…', 'Look up a contact'],
    ['POST', '/contacts', 'Create or update a contact: name, tags, notes, stage'],
    ['GET', '/status', 'Check the key and the WhatsApp connection'],
  ];

  $('#view').innerHTML = page(
    pageHead(
      'Integrations',
      'Connect your other software — HRM, payroll, ERP, billing, school or clinic systems — to send WhatsApp messages through this CRM.',
    ),
    `${tabBar(
      [
        ['keys', 'key', 'API keys'],
        ['send', 'send', 'Send messages'],
        ['events', 'refresh', 'Events to your system'],
        ['examples', 'braces', 'HRM examples'],
      ],
      integrationsTab,
    )}

    <div data-panel="keys"><div class="grid-cards">
      <div class="card"><div class="card-head"><div class="ico">${ic('key')}</div><div class="grow"><h3>API keys</h3><p class="muted small">One key per system, so you can switch one off without touching the others.</p></div></div>
        <div id="keyList">${
          d.keys.length
            ? d.keys
                .map(
                  (
                    k,
                  ) => `<div class="key-row"><span class="aico">${ic('key', 'sm')}</span><div class="grow"><b>${esc(k.name)}</b><span class="muted small"><code>${esc(k.prefix)}</code> · created ${fmtDay(k.created_at)} · ${k.last_used_at ? `last used ${fmtDay(k.last_used_at)} ${fmtTime(k.last_used_at)}` : 'not used yet'}</span></div>
                  <button type="button" class="icon-btn sm" data-delkey="${k.id}" title="Delete key">${ic('trash', 'sm')}</button></div>`,
                )
                .join('')
            : `<div class="empty-mini">${ic('key', 'lg')}<p>No keys yet. Create one for each system that should send messages.</p></div>`
        }</div>
        <form class="row" id="keyForm" style="margin-top:14px;gap:8px"><input name="name" placeholder="Name, e.g. HRM, Payroll, Website" maxlength="60" class="grow"><button class="btn primary">${ic('plus', 'sm')} Create key</button></form>
        ${hint('The key is shown once — copy it into the other software. Keep it secret like a password; anyone with it can send messages from your number.')}
      </div>
      <div class="card"><div class="card-head"><div class="ico">${ic('code')}</div><div class="grow"><h3>Your API address</h3><p class="muted small">Give this and a key to the developer of the other software.</p></div></div>
        <label class="field"><span>Base URL</span><div class="copy"><input readonly value="${esc(base)}" id="apiBase"><button type="button" class="btn" data-copy="apiBase">${ic('copy', 'sm')}<span class="hide-sm">Copy</span></button></div></label>
        <div class="ep-list">${endpoints.map(([m, p, t]) => `<div class="ep"><span class="method ${m.toLowerCase()}">${m}</span><code>${esc(p)}</code><span class="muted small">${t}</span></div>`).join('')}</div>
        <div class="note">${ic('shield', 'sm')}<span>Same safety as the inbox: outside the 24-hour window only <b>approved templates</b> can be sent, opted-out contacts are never messaged, and up to 120 requests per minute per key.</span></div>
      </div>
    </div></div>

    <div data-panel="send"><div class="grid-cards">
      <div class="card"><div class="card-head"><div class="ico">${ic('template')}</div><div class="grow"><h3>Template message</h3><p class="muted small">For notifications — staff or customers who haven't written in 24 hours.</p></div></div>
        ${code(curl('POST', '/messages', { to: '919876543210', contact_name: 'Arun', template: { name: 'attendance_alert', language: 'en', params: ['Arun', '12 Dec', '09:42 AM'] }, reference: 'att-2026-12-12-E101' }), 'bash')}
        ${hint('params fill {{1}}, {{2}}, {{3}} of your template in order. Create templates in WhatsApp Manager → Message templates (category Utility for HR notices).')}
      </div>
      <div class="card"><div class="card-head"><div class="ico">${ic('chat')}</div><div class="grow"><h3>Text message</h3><p class="muted small">Only within 24 hours of the person's last message.</p></div></div>
        ${code(curl('POST', '/messages', { to: '919876543210', text: 'Your leave for 15 Dec is approved ✅' }), 'bash')}
        ${hint('If the window is closed you get error 409 window_closed — send a template instead.')}
      </div>
      <div class="card"><div class="card-head"><div class="ico">${ic('file')}</div><div class="grow"><h3>File from a link</h3><p class="muted small">Payslip PDF, circular, photo — the CRM downloads and sends it.</p></div></div>
        ${code(curl('POST', '/messages', { to: '919876543210', media_url: 'https://hr.example.com/payslips/E101-nov.pdf', filename: 'Payslip-November.pdf', caption: 'Your payslip for November' }), 'bash')}
        ${hint('Outside 24 hours: use a template with a document header and add "header_document_url" and "header_filename" inside "template".')}
      </div>
      <div class="card"><div class="card-head"><div class="ico">${ic('check')}</div><div class="grow"><h3>Response &amp; status</h3><p class="muted small">Every message gets an id — check its delivery any time.</p></div></div>
        ${code(`HTTP 201\n{\n  "id": 128,\n  "status": "sent",\n  "to": "919876543210",\n  "contact_id": 42,\n  "wa_message_id": "wamid.HBgM…",\n  "reference": "att-2026-12-12-E101"\n}\n\nGET ${base}/messages/128  →  "status": "delivered" | "read" | "failed"`, 'json')}
        ${hint('"reference" is your own id. Sending again with the same reference within 24 hours does not send twice — safe to retry after a timeout.')}
      </div>
    </div>
    <div class="card" style="margin-top:16px"><div class="card-head"><div class="ico">${ic('alert')}</div><div class="grow"><h3>Errors</h3><p class="muted small">Always JSON: <code>{ "error": { "code": "…", "message": "…" } }</code></p></div></div>
      <div class="err-table">${[
        ['401', 'unauthorized', 'Missing or wrong API key'],
        ['400', 'invalid_phone · empty_message · invalid_template', 'Fix the request'],
        ['409', 'window_closed', 'No message from them in 24 h — use a template'],
        ['409', 'opted_out', 'They asked not to get messages'],
        ['429', 'rate_limited', 'Over 120 requests a minute — use /messages/bulk'],
        ['502', 'whatsapp_error', 'WhatsApp refused it (message explains why, e.g. template not approved)'],
        ['503', 'not_connected', 'WhatsApp is not connected in the CRM'],
      ]
        .map(
          ([c, k, t]) =>
            `<div><span class="pill ${c < 409 ? 'red' : c === '409' ? 'amber' : 'gray'}">${c}</span><code>${k}</code><span class="muted small">${t}</span></div>`,
        )
        .join('')}</div></div>
    </div>

    <div data-panel="events"><div class="grid-cards">
      <form class="card" id="hookForm"><div class="card-head"><div class="ico">${ic('refresh')}</div><div class="grow"><h3>Send events to your system</h3><p class="muted small">We POST to your URL when someone replies or a message is delivered / read.</p></div></div>
        <label class="field"><span>Webhook URL</span><input name="url" value="${esc(d.webhook.url)}" placeholder="https://hr.example.com/whatsapp/events">${hint('Must be reachable from the internet. Leave empty to switch events off.')}</label>
        <div class="field"><span>Events</span>
          <label class="switch" style="margin-top:6px"><input type="checkbox" name="ev" value="message.received" ${d.webhook.events.includes('message.received') ? 'checked' : ''}><span>message.received<small>Someone sent you a WhatsApp message (e.g. staff reply “Noted”).</small></span></label>
          <label class="switch"><input type="checkbox" name="ev" value="message.status" ${d.webhook.events.includes('message.status') ? 'checked' : ''}><span>message.status<small>A message was delivered, read or failed — with your reference.</small></span></label></div>
        <label class="field"><span>Signing secret</span><div class="copy"><input readonly value="${esc(d.webhook.secret || 'created when you save')}" id="hookSecret"><button type="button" class="btn" data-copy="hookSecret">${ic('copy', 'sm')}<span class="hide-sm">Copy</span></button></div>${hint('Each request has the header X-WACRM-Signature: sha256=HMAC-SHA256(body, secret). Check it to be sure the event is from your CRM.')}</label>
        <label class="switch"><input type="checkbox" name="bot_reply" ${d.bot_reply ? 'checked' : ''}><span>Let the bot chat with contacts added through the API<small>Off (recommended for staff): their replies go to your inbox and your system, the shop bot stays quiet.</small></span></label>
        <div class="row wrap" style="margin-top:16px;gap:8px"><button class="btn primary">${ic('check', 'sm')} Save</button><button type="button" class="btn" id="hookTest">${ic('send', 'sm')} Send test event</button><button type="button" class="btn" id="hookNew">${ic('refresh', 'sm')} New secret</button></div>
      </form>
      <div class="card"><div class="card-head"><div class="ico">${ic('braces')}</div><div class="grow"><h3>What we send</h3><p class="muted small">JSON body of each event</p></div></div>
        ${code(JSON.stringify({ event: 'message.received', created_at: '2026-12-12T09:45:10Z', data: { contact: { id: 42, phone: '919876543210', name: 'Arun' }, message: { id: 131, type: 'text', text: 'Noted, thanks', wa_message_id: 'wamid.HBgM…' } } }, null, 2), 'json')}
        ${code(JSON.stringify({ event: 'message.status', created_at: '2026-12-12T09:43:02Z', data: { message: { id: 128, status: 'read', error: null, reference: 'att-2026-12-12-E101', source: 'api' }, contact: { id: 42, phone: '919876543210' } } }, null, 2), 'json')}
      </div>
    </div></div>

    <div data-panel="examples">
      <div class="note" style="margin-top:0">${ic('info', 'sm')}<span>Create these templates once in <b>WhatsApp Manager → Message templates</b> (category <b>Utility</b>), wait for approval, then your HRM calls the API whenever the event happens.</span></div>
      <div class="grid-cards" style="margin-top:16px">
      ${[
        [
          'clock',
          'Late / missing punch',
          'attendance_alert',
          'Hi {{1}}, your attendance on {{2}} shows check-in at {{3}}. Reply if this is wrong.',
          ['Arun', '12 Dec', '09:42 AM'],
          'att-2026-12-12-E101',
        ],
        [
          'key',
          'Salary credited',
          'payroll_ready',
          'Hi {{1}}, your salary for {{2}} of {{3}} has been credited. Payslip is in the HR portal.',
          ['Divya', 'November', '₹42,500'],
          'pay-2026-11-E102',
        ],
        [
          'check',
          'Leave approved',
          'leave_status',
          'Hi {{1}}, your leave from {{2}} to {{3}} is {{4}}.',
          ['Ravi', '15 Dec', '17 Dec', 'approved ✅'],
          'leave-8812',
        ],
        [
          'users',
          'Shift / roster change',
          'shift_update',
          'Hi {{1}}, your shift on {{2}} is now {{3}}. Contact {{4}} for questions.',
          ['Meena', 'Monday', '2 PM – 10 PM', 'HR'],
          'shift-2026-12-15-E104',
        ],
      ]
        .map(
          ([
            icon,
            title,
            name,
            body,
            params,
            ref,
          ]) => `<div class="card"><div class="card-head"><div class="ico">${ic(icon)}</div><div class="grow"><h3>${title}</h3><p class="muted small">Template <code>${name}</code></p></div></div>
          <div class="tpl-preview">${esc(body)}</div>
          ${code(curl('POST', '/messages', { to: '919876543210', template: { name, language: 'en', params }, reference: ref }), 'bash')}</div>`,
        )
        .join('')}
      <div class="card"><div class="card-head"><div class="ico">${ic('file')}</div><div class="grow"><h3>Payslip PDF to everyone</h3><p class="muted small">Template with a <b>document header</b>, sent in bulk</p></div></div>
        ${code(
          curl('POST', '/messages/bulk', {
            messages: [
              {
                to: '919876543210',
                template: {
                  name: 'payslip',
                  language: 'en',
                  params: ['Arun', 'November'],
                  header_document_url: 'https://hr.example.com/payslips/E101-nov.pdf',
                  header_filename: 'Payslip-Nov.pdf',
                },
                reference: 'slip-nov-E101',
              },
              {
                to: '919812345678',
                template: {
                  name: 'payslip',
                  language: 'en',
                  params: ['Divya', 'November'],
                  header_document_url: 'https://hr.example.com/payslips/E102-nov.pdf',
                  header_filename: 'Payslip-Nov.pdf',
                },
                reference: 'slip-nov-E102',
              },
            ],
          }),
          'bash',
        )}
        ${hint('The answer lists each message with ok / error, so your HRM can retry only the failed ones.')}
      </div>
      <div class="card"><div class="card-head"><div class="ico">${ic('braces')}</div><div class="grow"><h3>From code (Node.js / PHP)</h3><p class="muted small">Any language that can make an HTTPS request works.</p></div></div>
        ${code(`// Node.js 18+\nawait fetch('${base}/messages', {\n  method: 'POST',\n  headers: { Authorization: 'Bearer ${KEY}', 'Content-Type': 'application/json' },\n  body: JSON.stringify({ to: '919876543210', template: { name: 'attendance_alert', params: ['Arun', '12 Dec', '09:42 AM'] } }),\n});`, 'js')}
        ${code(`// PHP\n$ch = curl_init('${base}/messages');\ncurl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true,\n  CURLOPT_HTTPHEADER => ['Authorization: Bearer ${KEY}', 'Content-Type: application/json'],\n  CURLOPT_POSTFIELDS => json_encode(['to' => '919876543210', 'template' => ['name' => 'payroll_ready', 'params' => ['Divya', 'November', '₹42,500']]])]);\n$result = json_decode(curl_exec($ch), true);`, 'php')}
      </div>
      </div>
    </div>`,
  );

  const root = $('#view');
  bindTabs(root, (id) => remember('integrations', (integrationsTab = id)))(integrationsTab);
  $$('.code-copy', root).forEach(
    (b) =>
      (b.onclick = () => {
        navigator.clipboard?.writeText($('code', b.parentElement).textContent).then(
          () => toast('Copied'),
          () => toast('Select the text and copy it'),
        );
      }),
  );
  $$('[data-copy]', root).forEach(
    (b) =>
      (b.onclick = () => {
        const i = $('#' + b.dataset.copy);
        i.select();
        navigator.clipboard?.writeText(i.value).catch(() => {});
        toast('Copied');
      }),
  );
  $('#keyForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const r = await api('api_key_create', { body: { name: e.target.name.value } });
      const s = modal({
        title: 'Your new API key',
        body: `<p class="muted" style="margin-top:0">Copy it now — for your safety it is <b>shown only once</b>. Paste it into <b>${esc(r.item.name)}</b>.</p>
          <div class="copy"><input readonly value="${esc(r.key)}" id="newKey"><button type="button" class="btn primary" id="copyKey">${ic('copy', 'sm')} Copy</button></div>
          <div class="note">${ic('shield', 'sm')}<span>Keep it secret like a password. Lost it? Delete the key and create a new one.</span></div>`,
        foot: '<button class="btn" data-close>Done</button>',
      });
      $('#copyKey', s).onclick = () => {
        $('#newKey', s).select();
        navigator.clipboard?.writeText(r.key).catch(() => {});
        toast('Key copied');
      };
      onModalClose = () => views.integrations();
    } catch (err) {
      fail(err);
    }
  };
  $$('[data-delkey]', root).forEach(
    (b) =>
      (b.onclick = async () => {
        if (
          !(await ask('Delete this key?', 'Software using it stops sending messages immediately.', {
            ok: 'Delete',
            danger: true,
          }))
        )
          return;
        try {
          await api('api_key_delete', { body: { id: b.dataset.delkey } });
          views.integrations();
        } catch (e) {
          fail(e);
        }
      }),
  );
  const saveHook = async (extra = {}) => {
    const f = $('#hookForm');
    const r = await api('api_settings_save', {
      body: {
        url: f.url.value,
        events: $$('[name=ev]:checked', f).map((x) => x.value),
        bot_reply: f.bot_reply.checked,
        ...extra,
      },
    });
    $('#hookSecret').value = r.secret;
    return r;
  };
  $('#hookForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await saveHook();
      toast('Saved');
    } catch (err) {
      fail(err);
    }
  };
  $('#hookNew').onclick = async () => {
    if (
      !(await ask('New signing secret?', 'Update it in your system too, or it will reject our events.', {
        ok: 'Create new secret',
      }))
    )
      return;
    try {
      await saveHook({ new_secret: true });
      toast('New secret created');
    } catch (e) {
      fail(e);
    }
  };
  $('#hookTest').onclick = async () => {
    try {
      await saveHook();
      await api('api_webhook_test', { body: {} });
      toast('Test event delivered ✅');
    } catch (e) {
      fail(e);
    }
  };
};
