// Connect a WhatsApp number (one-click with Meta, or by hand).
'use strict';

views.connect = async () => {
  $('#view').innerHTML = page('', loading(), true);
  let r;
  try {
    r = await api('settings');
  } catch (e) {
    return fail(e);
  }
  const s = r.settings;
  const isLocal =
    /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(location.hostname) &&
    !(r.tunnel && r.tunnel.url);
  const webhook = `
    <p class="muted" style="margin-top:6px">In Meta: your app → <b>WhatsApp → Configuration → Webhook → Edit</b>. Paste both, click <b>Verify and save</b>, then subscribe to the <b>messages</b> field.</p>
    <label class="field"><span>Callback URL</span><div class="copy"><input readonly value="${esc(r.webhook_url)}" id="whUrl"><button type="button" class="btn" data-copy="whUrl">${ic('copy', 'sm')}<span class="hide-sm">Copy</span></button></div></label>
    <label class="field"><span>Verify token</span><div class="copy"><input readonly value="${esc(s.verify_token)}" id="whTok"><button type="button" class="btn" data-copy="whTok">${ic('copy', 'sm')}<span class="hide-sm">Copy</span></button></div></label>
    ${r.tunnel && r.tunnel.url ? autoAddress(r) : ''}
    ${r.tunnel && r.tunnel.status === 'starting' ? `<div class="note">${ic('refresh', 'sm')}<span>Opening the internet tunnel… refresh this page in a few seconds.</span></div>` : ''}
    ${
      isLocal
        ? `<div class="note warn">${ic('alert', 'sm')}<span>You're running on your own computer, so Meta can't reach <b>${esc(location.host)}</b> yet. Start it with the one-click launcher (<b>Setup.command</b> on Mac, <b>Setup-Windows.bat</b> on Windows) — it opens a public https address automatically and shows it here. Or host it in the cloud (Render) for an address that never changes.</span></div>`
        : !r.webhook_url.startsWith('https://')
          ? `<div class="note warn">${ic('alert', 'sm')}<span>Meta needs an <b>https://</b> address. Turn on SSL for this domain.</span></div>`
          : ''
    }`;
  const form = `
    <form id="cForm">
      <div class="grid2">
        <label class="field"><span>Phone number ID</span><input name="phone_number_id" value="${esc(s.phone_number_id)}" placeholder="Long ID number from Meta" inputmode="numeric" required>${hint('Meta → your app → WhatsApp → API Setup → “Phone number ID”. Not your phone number.')}</label>
        <label class="field"><span>WhatsApp Business Account ID</span><input name="waba_id" value="${esc(s.waba_id)}" placeholder="Long ID number from Meta" inputmode="numeric">${hint('Same API Setup page → “WhatsApp Business Account ID”. Needed to load your message templates.')}</label>
      </div>
      <label class="field"><span>Permanent access token</span><input name="access_token" value="${esc(s.access_token)}" placeholder="Paste the System User token" required autocomplete="off">${hint('Business settings → Users → System users → Generate token (never expires) with whatsapp_business_messaging + whatsapp_business_management. Not the 24-hour test token.')}</label>
      <label class="field"><span>App secret</span><input name="app_secret" value="${esc(s.app_secret)}" placeholder="Paste the App secret" autocomplete="off">${hint('Meta app → App settings → Basic → App secret. Recommended: proves incoming messages really come from Meta.')}</label>
      <p class="err" id="cErr"></p>
      <button class="btn primary block" id="cBtn">${ic('plug', 'sm')} ${r.connected ? 'Save and re-check' : 'Connect my WhatsApp number'}</button>
    </form>`;
  $('#view').innerHTML = page(
    pageHead(
      'WhatsApp number',
      "Meta's official WhatsApp Business Platform — the safe way to automate a business number.",
    ),
    r.connected
      ? `${tabBar(
          [
            ['status', 'check', 'Status'],
            ['webhook', 'refresh', 'Webhook'],
            ['details', 'key', 'Connection details'],
          ],
          'status',
        )}
      <div data-panel="status">
      <div class="card">
        <div class="conn-ok"><div class="big">${ic('check', 'lg')}</div><div class="grow"><b style="font-size:17px">${esc(s.display_phone || 'Connected')}</b><div class="muted small" id="connInfo"><span class="spin" style="width:12px;height:12px"></span> Checking status…</div></div>
          <button class="btn sm danger" id="discBtn">${ic('x', 'sm')}<span class="hide-sm">Disconnect</span></button></div>
      </div>
      <div class="card" id="bizProfile">${loading()}</div>
      ${
        s.coexistence === '1'
          ? `<div class="card"><div class="card-head"><div class="ico">${ic('phone')}</div><div><h3>Shared with your WhatsApp Business app</h3><p class="muted small">Coexistence is on</p></div></div>
        <ul class="steps" style="list-style:none">
          <li><span>Messages you send from the phone appear here as <b>From phone</b>, and the bot stays quiet in that chat for ${esc(s.phone_reply_pause_min || '120')} minutes (change it in Settings).</span></li>
          <li><span>Open the WhatsApp Business app at least once every 13 days, or Meta disconnects the number from the API.</span></li>
          <li><span>Groups, broadcast lists, disappearing and view-once messages stay on the phone only.</span></li>
        </ul>
        <button class="btn sm" id="reSync" style="margin-top:14px">${ic('refresh', 'sm')} Import contacts &amp; chat history again</button></div>`
          : ''
      }
      </div>
      <div data-panel="webhook"><div class="card"><div class="card-head"><div class="ico">${ic('refresh')}</div><h3>Webhook</h3></div>${
        meInfo.meta && s.coexistence === '1'
          ? `<p class="muted" style="margin-top:6px">Connected with Meta's one-click signup — the webhook is set up for you.</p>`
          : webhook
      }</div></div>
      <div data-panel="details"><div class="card"><div class="card-head"><div class="ico">${ic('key')}</div><div class="grow"><h3>Connection details</h3><p class="muted small">Change only if Meta gave you a new token or number.</p></div></div>${form}</div></div>`
      : `
      ${
        meInfo.meta
          ? `<div class="card"><div class="card-head"><div class="ico">${ic('plug')}</div><div><h3>Connect in one click</h3><p class="muted small">Opens Meta's official window. Nothing to copy.</p></div></div>
        <div class="connect-choices">
          <button class="choice" id="esCoex">${ic('phone', 'lg')}<b>I already use this number in the WhatsApp Business app</b><span>Keep the app on your phone <i>and</i> use this CRM on the same number (coexistence). Contacts and up to 6 months of chats are imported.</span></button>
          <button class="choice" id="esNew">${ic('plus', 'lg')}<b>Connect a new number</b><span>A number that is not on WhatsApp yet — it will work only through this CRM.</span></button>
        </div>
        <div class="note">${ic('info', 'sm')}<span>For the Business-app option: update WhatsApp Business on your phone, keep the phone nearby, and confirm when Meta asks (you scan a code or approve in the app). Open the app at least once every 13 days afterwards so the link stays active.</span></div>
      </div>
      <details class="card"><summary style="cursor:pointer;font-weight:650">Or connect manually with your own token</summary>`
          : ''
      }
      ${tabBar(
        [
          ['m1', 'phone', '1 · Get details'],
          ['m2', 'key', '2 · Paste here'],
          ['m3', 'refresh', '3 · Webhook'],
        ],
        'm1',
      )}
      <div data-panel="m1"><div class="card"><div class="card-head"><div class="ico">${ic('phone')}</div><h3>Get your number's details from Meta</h3></div>
        <ol class="steps">
          <li><span>Open <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener">developers.facebook.com/apps</a> → <b>Create app</b> → type <b>Business</b> → add <b>WhatsApp</b>.</span></li>
          <li><span><b>WhatsApp → API Setup → Add phone number</b> — enter your business number and verify it with the SMS or call code.</span></li>
          <li><span>Copy the <b>Phone number ID</b> and <b>WhatsApp Business Account ID</b> from the same page.</span></li>
          <li><span>Create a token that never expires: <a href="https://business.facebook.com/settings/system-users" target="_blank" rel="noopener">Business settings → System users</a> → Add → <b>Add assets</b> (your app) → <b>Generate token</b> with <i>whatsapp_business_messaging</i> and <i>whatsapp_business_management</i>.</span></li>
          <li><span><b>App settings → Basic</b> → copy the <b>App secret</b>.</span></li>
        </ol>
        <div class="note">${ic('info', 'sm')}<span>A number on the official API can't also be logged in to the normal WhatsApp app — unless Meta onboards it in <b>coexistence</b> mode with the WhatsApp Business app.</span></div>
        <div class="row" style="justify-content:flex-end;margin-top:16px"><button type="button" class="btn primary" data-next="m2">I have them ${ic('right', 'sm')}</button></div>
      </div></div>
      <div data-panel="m2"><div class="card"><div class="card-head"><div class="ico">${ic('key')}</div><h3>Paste them here</h3></div>${form}</div></div>
      <div data-panel="m3"><div class="card"><div class="card-head"><div class="ico">${ic('refresh')}</div><h3>Tell Meta where to send messages</h3></div>${webhook}</div></div>
      ${meInfo.meta ? '</details>' : ''}`,
    true,
  );

  if ($('#bizProfile')) drawBizProfile();
  const showTab = bindTabs($('#view'));
  if ($('.tabs [data-tab=status]')) showTab('status');
  else if ($('.tabs [data-tab=m1]')) showTab('m1');
  $$('[data-next]').forEach((b) => (b.onclick = () => showTab(b.dataset.next)));
  // automatic webhook address (app running on this computer with the tunnel)
  const syncNow = async (body) => {
    try {
      await api('webhook_sync', { body });
      toast(body.auto === false ? 'Automatic address update is off' : 'Meta has the new address ✅');
    } catch (e) {
      fail(e);
    }
    views.connect();
  };
  if ($('#whAuto')) $('#whAuto').onchange = (e) => syncNow({ auto: e.target.checked });
  if ($('#whSync')) $('#whSync').onclick = () => syncNow({});
  $$('[data-copy]').forEach(
    (b) =>
      (b.onclick = () => {
        const i = $('#' + b.dataset.copy);
        i.select();
        navigator.clipboard?.writeText(i.value).catch(() => {});
        toast('Copied');
      }),
  );
  if ($('#esCoex')) $('#esCoex').onclick = () => metaConnect(true);
  if ($('#esNew')) $('#esNew').onclick = () => metaConnect(false);
  if ($('#reSync'))
    $('#reSync').onclick = async () => {
      try {
        const x = await api('request_sync', { body: {} });
        toast(
          Object.values(x.sync).every((v) => v === 'requested')
            ? 'Import requested — chats will appear shortly'
            : 'Meta answered: ' + Object.values(x.sync).join(' / '),
          !Object.values(x.sync).every((v) => v === 'requested'),
        );
      } catch (e) {
        fail(e);
      }
    };
  $('#cForm').onsubmit = async (e) => {
    e.preventDefault();
    $('#cErr').textContent = '';
    const btn = $('#cBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span> Checking with WhatsApp…';
    try {
      const res = await api('connect', { body: Object.fromEntries(new FormData(e.target)) });
      toast(`Connected ${res.info.display_phone_number || ''}`);
      meInfo.connected = true;
      setDots();
      views.connect();
    } catch (err) {
      $('#cErr').textContent = err.message;
      btn.disabled = false;
      btn.innerHTML = `${ic('plug', 'sm')} Try again`;
    }
  };
  if (r.connected) {
    $('#discBtn').onclick = async () => {
      if (
        !(await ask(
          'Disconnect this number?',
          'Your chats, contacts and products are kept. The bot stops replying until you connect again.',
          { ok: 'Disconnect', danger: true },
        ))
      )
        return;
      try {
        await api('disconnect', { body: {} });
        meInfo.connected = false;
        setDots();
        views.connect();
      } catch (e) {
        fail(e);
      }
    };
    api('test_connection', { body: {} })
      .then((x) => {
        const i = x.info;
        const q = { GREEN: ['', 'High'], YELLOW: ['amber', 'Medium'], RED: ['red', 'Low'] }[i.quality_rating] || [
          'gray',
          i.quality_rating || 'Unknown',
        ];
        $('#connInfo').innerHTML =
          `${esc(i.verified_name || '')} · Quality <span class="pill ${q[0]}">${q[1]}</span> ${i.messaging_limit_tier ? ` · Up to ${esc(i.messaging_limit_tier.replace('TIER_', '').replace('UNLIMITED', 'unlimited'))} new chats/day` : ''}`;
      })
      .catch((e) => {
        $('#connInfo').innerHTML = `<span style="color:var(--red)">${esc(e.message)}</span>`;
      });
  }
};

// The business profile customers see in WhatsApp — photo and details fetched from Meta
async function drawBizProfile(refresh = false) {
  const box = $('#bizProfile');
  if (!box) return;
  let p;
  try {
    p = refresh ? await api('wa_profile_refresh', { body: {} }) : await api('wa_profile');
    if (!refresh && !p.at) p = await api('wa_profile_refresh', { body: {} }).catch(() => p);
  } catch (e) {
    box.innerHTML = `<p class="err">${esc(e.message)}</p>`;
    return;
  }
  const name = meInfo.business_name || p.name || '';
  const row = (icon, v) => (v ? `<div class="biz-line">${ic(icon, 'sm')}<span>${v}</span></div>` : '');
  box.innerHTML = `<div class="biz-card">
      ${avatarHtml(name, p.photo ? '/media/' + p.photo : null, 'xl')}
      <div class="grow"><h3>${esc(name)}</h3><span class="muted small">${esc(meInfo.business?.phone || '')}${p.vertical ? ` · ${esc(p.vertical.replace(/_/g, ' ').toLowerCase())}` : ''}</span>
        ${p.about ? `<p class="biz-about">${esc(p.about)}</p>` : ''}</div>
      <button type="button" class="btn sm" id="bizRefresh">${ic('refresh', 'sm')}<span class="hide-sm">Refresh</span></button></div>
    ${row('info', esc(p.description))}${row('pin', esc(p.address))}${row('chat', esc(p.email))}${(p.websites || []).map((w) => row('external', `<a href="${esc(w)}" target="_blank" rel="noopener">${esc(w)}</a>`)).join('')}
    ${hint('This is your WhatsApp business profile, fetched from Meta. To change the photo or details use WhatsApp Manager → Phone numbers → Profile, or the WhatsApp Business app — then press Refresh.')}`;
  $('#bizRefresh').onclick = async () => {
    $('#bizRefresh').disabled = true;
    await drawBizProfile(true);
    meInfo = await api('me').catch(() => meInfo);
    drawBizAvatar();
    toast('Profile updated from WhatsApp');
  };
}

// The tunnel's address changes on every start; the app tells Meta the new one by itself.
function autoAddress(r) {
  const w = r.webhook_auto || {};
  const when = w.synced_at ? `${fmtDay(w.synced_at)} ${fmtTime(w.synced_at)}` : '';
  let state;
  if (!r.connected) state = `Once your number is connected, the app tells Meta this address by itself.`;
  else if (!w.auto)
    state = `Automatic update is off — after each restart, paste the new Callback URL in Meta yourself.`;
  else if (w.up_to_date)
    state = `✅ Meta has this address (updated ${esc(when)}) — it's updated by itself every time the app starts.`;
  else if (w.error)
    state = `⚠️ Meta didn't accept the address yet: ${esc(w.error)}. The app keeps trying; or press <b>Update now</b>.`;
  else state = 'Updating the address in Meta…';
  return `<div class="note ${w.error && !w.up_to_date && w.auto && r.connected ? 'warn' : ''}">${ic('check', 'sm')}<span>Your computer is online at <b>${esc(r.tunnel.url)}</b> through a secure tunnel — open it on your phone from anywhere. The address changes on every start. ${state}</span></div>
    <div class="row wrap" style="gap:10px;margin-top:10px">
      <label class="switch"><input type="checkbox" id="whAuto" ${w.auto ? 'checked' : ''}><span>Update Meta's webhook address automatically</span></label>
      ${r.connected && w.auto ? `<button type="button" class="btn sm" id="whSync">${ic('refresh', 'sm')} Update now</button>` : ''}
    </div>`;
}
