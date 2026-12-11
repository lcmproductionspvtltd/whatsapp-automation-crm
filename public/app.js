/* WhatsApp CRM dashboard — plain JavaScript, no frameworks, no build step. */
(() => {
  'use strict';

  // ---------------- helpers ----------------
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const media = (f) => '/media/' + encodeURIComponent(f);
  const STAGES = ['new', 'interested', 'hot lead', 'customer', 'lost'];

  async function api(action, { body, query, raw, headers } = {}) {
    const qs = new URLSearchParams(query || {}).toString();
    const opt = { headers: { 'X-Requested-With': 'wacrm', ...(headers || {}) }, credentials: 'same-origin' };
    if (raw !== undefined) { opt.method = 'POST'; opt.body = raw; }
    else if (body !== undefined) { opt.method = 'POST'; opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    let res;
    try { res = await fetch('/api/' + action + (qs ? '?' + qs : ''), opt); }
    catch { throw new Error('Cannot reach the server. Is it running?'); }
    let data = {};
    try { data = await res.json(); } catch { data = { error: 'Server error (' + res.status + ')' }; }
    if (res.status === 401 && !['login', 'me', 'signup'].includes(action)) { showAuth(); throw new Error('Please log in'); }
    if (!res.ok || data.error) throw new Error(data.error || 'Request failed');
    return data;
  }

  // Upload a file (photo, voice note, video, PDF) — returns the stored file name
  async function upload(file, kind) {
    const query = { name: file.name };
    if (kind) query.kind = kind;
    return (await api('upload', { raw: file, query, headers: { 'Content-Type': 'application/octet-stream' } })).file;
  }

  let toastTimer;
  function toast(msg, error = false) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = 'toast' + (error ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), error ? 6000 : 2500);
  }
  const fail = (e) => toast(e.message || String(e), true);

  function modal(html) {
    $('#modalCard').innerHTML = html;
    $('#modal').classList.remove('hidden');
    return $('#modalCard');
  }
  const closeModal = () => $('#modal').classList.add('hidden');
  $('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  function fmtTime(iso) {
    if (!iso) return '';
    const d = new Date(iso), now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString([], { day: '2-digit', month: 'short' });
  }
  const fmtDay = (iso) => new Date(iso).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const displayName = (c) => c.name || c.profile_name || '+' + c.wa_id;
  const initials = (c) => (c.name || c.profile_name || '#').trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
  const stagePill = (s) => `<span class="pill ${s === 'hot lead' ? 'red' : s === 'customer' ? '' : s === 'lost' ? 'gray' : s === 'interested' ? 'amber' : 'blue'}">${esc(s || 'new')}</span>`;

  // ---------------- auth ----------------
  let me = null, signupMode = false, meInfo = {};
  function showAuth(forceSignup) {
    if (forceSignup !== undefined) signupMode = forceSignup;
    stopPolling();
    $('#app').classList.add('hidden');
    $('#auth').classList.remove('hidden');
    const first = meInfo.needs_setup;
    $('#signupFields').classList.toggle('hidden', !signupMode);
    $('#authBtn').textContent = signupMode ? 'Create account' : 'Log in';
    $('#authHint').textContent = first ? 'Welcome! Create the first (owner) account for this CRM.'
      : signupMode ? 'Create your account, then connect your WhatsApp number.' : 'Log in to your WhatsApp inbox.';
    $('#authForm [name=password]').autocomplete = signupMode ? 'new-password' : 'current-password';
    const sw = $('#authSwitch');
    if (first) sw.innerHTML = '';
    else if (signupMode) sw.innerHTML = 'Already have an account? <button type="button" class="link" id="toLogin">Log in</button>';
    else sw.innerHTML = meInfo.allow_signup ? 'New here? <button type="button" class="link" id="toSignup">Create an account</button>' : '';
    const tl = $('#toLogin'), ts = $('#toSignup');
    if (tl) tl.onclick = () => { $('#authErr').textContent = ''; showAuth(false); };
    if (ts) ts.onclick = () => { $('#authErr').textContent = ''; showAuth(true); };
  }
  $('#authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('#authErr').textContent = '';
    const body = Object.fromEntries(new FormData(e.target));
    $('#authBtn').disabled = true;
    try {
      await api(signupMode ? 'signup' : 'login', { body });
      e.target.reset();
      await boot(signupMode ? 'connect' : null);
    } catch (err) { $('#authErr').textContent = err.message; }
    $('#authBtn').disabled = false;
  });
  $('#logout').addEventListener('click', async () => {
    await api('logout', { body: {} }).catch(() => {});
    me = null; chat.id = null;
    meInfo = await api('me').catch(() => meInfo);
    showAuth(false);
  });

  async function boot(startView) {
    meInfo = await api('me');
    if (!meInfo.account) return showAuth(meInfo.needs_setup);
    me = meInfo.account;
    document.title = (meInfo.business_name || 'WhatsApp') + ' · CRM';
    $('#auth').classList.add('hidden');
    $('#app').classList.remove('hidden');
    $$('.owner-only').forEach((a) => a.classList.toggle('hidden', me.role !== 'owner'));
    $('#navConnect').classList.toggle('hidden', meInfo.connected);
    $('#navMore').classList.toggle('hidden', meInfo.connected);
    go(startView || location.hash.slice(1) || (meInfo.connected ? 'inbox' : 'connect'));
    startPolling();
  }

  // ---------------- routing ----------------
  const views = {};
  let current = '';
  function go(view) {
    if (!views[view]) view = 'inbox';
    current = view;
    if (location.hash.slice(1) !== view) history.replaceState(null, '', '#' + view);
    $$('.side a[data-view]').forEach((a) => a.classList.toggle('active', a.dataset.view === view));
    $('#moreBtn').classList.toggle('active', ['templates', 'connect', 'settings', 'accounts'].includes(view));
    views[view]();
  }
  $$('.side a[data-view]').forEach((a) => a.addEventListener('click', () => go(a.dataset.view)));

  // Phone layout: extra pages live under "More"
  $('#moreBtn').addEventListener('click', () => {
    const items = [['templates', '📋', 'Templates'], ['connect', '📱', meInfo.connected ? 'WhatsApp number' : 'Connect WhatsApp ⚠️'], ['settings', '⚙️', 'Settings']];
    if (me && me.role === 'owner') items.push(['accounts', '🔑', 'Accounts']);
    const card = modal(`<h2>More</h2><div class="more-list">${items.map(([v, i, t]) => `<a data-go="${v}">${i} ${t}</a>`).join('')}
      <a id="mLogout">⎋ Log out</a></div><div class="modal-foot"><button class="btn" id="mClose">Close</button></div>`);
    $$('[data-go]', card).forEach((a) => a.onclick = () => { closeModal(); go(a.dataset.go); });
    $('#mLogout', card).onclick = () => { closeModal(); $('#logout').click(); };
    $('#mClose', card).onclick = closeModal;
  });

  // ---------------- polling (works on any shared host) ----------------
  let pollTimer = null;
  function startPolling() {
    stopPolling();
    pollTimer = setInterval(async () => {
      if (document.hidden) return;
      try {
        if (current === 'inbox') { await loadConvs(true); if (chat.id) await loadMessages(); }
        else { const r = await api('conversations', { query: { filter: 'human' } }); setAlert(r.human_waiting); }
      } catch { /* ignore */ }
    }, 3000);
  }
  function stopPolling() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }
  function setAlert(n) { $('#navAlert').classList.toggle('hidden', !n); }

  // =====================================================================
  // INBOX
  // =====================================================================
  const chat = { id: null, lastId: 0, contact: null, filter: 'all', q: '', file: null, lastDay: '' };
  let products = [];

  views.inbox = () => {
    $('#view').innerHTML = `
      <div class="inbox" id="inbox">
        <section class="convs">
          <div class="convs-head">
            <div class="row"><input id="convSearch" placeholder="Search name, number, tag…" value="${esc(chat.q)}">
              <button class="btn small" id="newChat" title="Message a new number">＋ New</button></div>
            <div class="chips">${['all', 'unread', 'human', 'hot'].map((f) => `<button class="chip ${chat.filter === f ? 'on' : ''}" data-f="${f}">${{ all: 'All', unread: 'Unread', human: '👤 Needs human', hot: '🔥 Hot leads' }[f]}</button>`).join('')}</div>
          </div>
          <div class="conv-list" id="convList"><div class="empty">Loading…</div></div>
        </section>
        <section class="chat" id="chat"><div class="empty"><div><div style="font-size:54px">💬</div><h2>Your WhatsApp inbox</h2><p>Every customer message, bot reply and agent reply appears here.<br>Pick a conversation on the left.</p></div></div></section>
        <aside class="panel" id="panel"></aside>
      </div>`;
    let t;
    $('#convSearch').addEventListener('input', (e) => { clearTimeout(t); t = setTimeout(() => { chat.q = e.target.value; loadConvs(); }, 250); });
    $$('.chip').forEach((c) => c.addEventListener('click', () => { chat.filter = c.dataset.f; $$('.chip').forEach((x) => x.classList.toggle('on', x === c)); loadConvs(); }));
    $('#newChat').addEventListener('click', () => templateModal(null));
    loadConvs();
    api('products').then((r) => { products = r.products; }).catch(() => {});
    if (chat.id) openChat(chat.id); else $('#inbox').classList.add('no-panel');
  };

  async function loadConvs(silent) {
    const list = $('#convList');
    if (!list) return;
    try {
      const r = await api('conversations', { query: { q: chat.q, filter: chat.filter } });
      setAlert(r.human_waiting);
      if (!r.contacts.length) { list.innerHTML = `<div class="empty">${chat.q || chat.filter !== 'all' ? 'No matches.' : 'No conversations yet.<br>When a customer messages your WhatsApp number it shows up here.'}</div>`; return; }
      const scroll = list.scrollTop;
      list.innerHTML = r.contacts.map((c) => `
        <div class="conv ${c.id === chat.id ? 'active' : ''}" data-id="${c.id}">
          <div class="avatar">${esc(initials(c))}</div>
          <div class="meta">
            <div class="top"><span class="name">${esc(displayName(c))}</span><span class="time">${fmtTime(c.last_message_at)}</span></div>
            <div class="prev"><span>${c.bot_paused ? '👤 ' : ''}${esc((c.last_message_preview || '').split('\n')[0])}</span>${c.unread && c.id !== chat.id ? `<span class="badge">${c.unread}</span>` : ''}</div>
          </div>
        </div>`).join('');
      list.scrollTop = scroll;
      $$('.conv', list).forEach((el) => el.addEventListener('click', () => openChat(Number(el.dataset.id))));
    } catch (e) { if (!silent) fail(e); }
  }

  async function openChat(id) {
    chat.id = id; chat.lastId = 0; chat.file = null; chat.lastDay = '';
    $$('.conv').forEach((el) => el.classList.toggle('active', Number(el.dataset.id) === id));
    const inbox = $('#inbox');
    inbox.classList.remove('no-panel');
    inbox.classList.add('chat-open');
    $('#chat').innerHTML = `
      <div class="chat-head" id="chatHead"></div>
      <div class="msgs" id="msgs"></div>
      <div id="windowBar"></div>
      <div id="attachBar" class="attach-preview hidden"></div>
      <div class="composer" id="composer">
        <button class="icon" id="attachBtn" title="Send photo, voice note, video or file">📎</button>
        <button class="icon" id="productBtn" title="Send a product">🛍️</button>
        <input type="file" id="fileInput" class="hidden" accept="image/jpeg,image/png,audio/*,video/mp4,video/3gpp,.pdf,.doc,.docx,.xls,.xlsx,.txt">
        <textarea id="msgInput" rows="1" placeholder="Type a message"></textarea>
        <button class="btn primary" id="sendBtn">Send</button>
      </div>`;
    $('#attachBtn').onclick = () => $('#fileInput').click();
    $('#fileInput').onchange = (e) => { chat.file = e.target.files[0] || null; renderAttach(); };
    $('#productBtn').onclick = productPicker;
    $('#sendBtn').onclick = sendMessage;
    $('#msgInput').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); } });
    $('#msgInput').addEventListener('input', (e) => { e.target.style.height = 'auto'; e.target.style.height = Math.min(140, e.target.scrollHeight) + 'px'; });
    await loadMessages();
  }

  function renderAttach() {
    const bar = $('#attachBar');
    if (!chat.file) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    bar.innerHTML = `📎 <b>${esc(chat.file.name)}</b> <span class="muted">${(chat.file.size / 1024 / 1024).toFixed(2)} MB — text box becomes the caption</span> <button class="btn small" id="rmAttach">Remove</button>`;
    $('#rmAttach').onclick = () => { chat.file = null; $('#fileInput').value = ''; renderAttach(); };
  }

  const sig = (m) => [m.status, m.media_file, m.error].join('|');
  function bubbleHtml(m) {
    const labels = ['📷 Photo', '🎤 Voice note', '🎵 Audio', '🎬 Video', 'Sticker'];
    let text = m.body || '';
    let mediaHtml = '';
    if (m.media_file) {
      const src = media(m.media_file);
      if (m.type === 'image' || m.type === 'sticker') mediaHtml = `<a href="${src}" target="_blank"><img src="${src}" loading="lazy" alt=""></a>`;
      else if (m.type === 'audio') mediaHtml = `<audio controls preload="none" src="${src}"></audio>`;
      else if (m.type === 'video') mediaHtml = `<video controls preload="metadata" src="${src}"></video>`;
      else mediaHtml = `<a href="${src}" target="_blank">⬇️ Download file</a><br>`;
      for (const l of labels) { if (text === l) text = ''; else if (text.startsWith(l + ': ')) text = text.slice(l.length + 2); }
    } else if (['image', 'audio', 'video', 'document'].includes(m.type) && m.direction === 'in') {
      text += '  (downloading…)';
    }
    const src = m.direction === 'in' ? '' : `<div class="src">${{ bot: '🤖 Bot', agent: '🧑‍💼 Agent', phone: '📱 From phone' }[m.source] || ''}</div>`;
    let tick = '';
    if (m.direction === 'out') {
      tick = { pending: '🕓', sent: '✓', delivered: '✓✓', read: '<span class="tick read">✓✓</span>', failed: '⚠️' }[m.status] || '';
    }
    const err = m.status === 'failed' ? `<div class="fail">Not delivered: ${esc(m.error || 'unknown error')}</div>` : '';
    return `<div class="bubble ${m.direction} ${m.source === 'bot' ? 'bot' : ''}" data-id="${m.id}" data-sig="${esc(sig(m))}">${src}${mediaHtml}${esc(text)}${err}
      <div class="foot">${new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} <span class="st">${tick}</span></div></div>`;
  }

  async function loadMessages() {
    const id = chat.id;
    const r = await api('messages', { query: { contact_id: id, after: chat.lastId } });
    if (id !== chat.id) return;
    const box = $('#msgs');
    if (!box) return;
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 80 || box.childElementCount === 0;
    let html = '';
    for (const m of r.messages) {
      const day = new Date(m.created_at).toDateString();
      if (day !== chat.lastDay) { html += `<div class="day">${fmtDay(m.created_at)}</div>`; chat.lastDay = day; }
      const existing = box.querySelector(`[data-id="${m.id}"]`);
      if (existing) existing.outerHTML = bubbleHtml(m); else html += bubbleHtml(m);
      chat.lastId = Math.max(chat.lastId, m.id);
    }
    if (html) box.insertAdjacentHTML('beforeend', html);
    // live ✓✓ ticks, errors and photos / voice notes that finished downloading
    for (const m of r.recent || []) {
      const el = box.querySelector(`[data-id="${m.id}"]`);
      if (el && el.dataset.sig !== sig(m)) el.outerHTML = bubbleHtml(m);
    }
    if (html && atBottom) box.scrollTop = box.scrollHeight;
    renderChatHead(r.contact);
  }

  function renderChatHead(c) {
    const changed = JSON.stringify(c) !== JSON.stringify(chat.contact);
    chat.contact = c;
    if (!changed) return;
    $('#chatHead').innerHTML = `
      <button class="btn small back-btn" id="backBtn">←</button>
      <div class="avatar">${esc(initials(c))}</div>
      <div class="who"><b>${esc(displayName(c))}</b><span class="muted">+${esc(c.wa_id)} ${c.profile_name && c.name ? '· ' + esc(c.profile_name) : ''}</span></div>
      ${c.opted_out ? '<span class="pill red">Opted out</span>' : ''}
      <span class="pill ${c.window_open ? '' : 'amber'}" title="WhatsApp lets you send normal messages only within 24h of the customer's last message">${c.window_open ? '🟢 24h window open' : '🟠 Window closed'}</span>
      <button class="btn small" id="botToggle">${c.bot_paused ? '▶️ Resume bot' : '⏸ Take over'}</button>
      <button class="btn small info-btn" id="infoBtn" title="Contact details">ℹ️</button>`;
    $('#infoBtn').onclick = () => { const card = modal('<div id="panelM"></div><div class="modal-foot"><button class="btn" id="pmClose">Close</button></div>'); renderPanel(c, $('#panelM', card)); $('#pmClose', card).onclick = closeModal; };
    $('#backBtn').onclick = () => { $('#inbox').classList.remove('chat-open'); chat.id = null; };
    $('#botToggle').onclick = () => updateContact({ id: c.id, bot_paused: c.bot_paused ? 0 : 1 }, c.bot_paused ? 'Bot resumed for this chat' : 'Bot paused — you are handling this chat');
    $('#windowBar').innerHTML = c.window_open ? '' : `<div class="window-closed"><span>More than 24h since this customer last wrote. WhatsApp only allows an <b>approved template</b> now — the customer's reply reopens the chat.</span><button class="btn small primary" id="tplBtn">Send template</button></div>`;
    if (!c.window_open) $('#tplBtn').onclick = () => templateModal(c);
    $('#composer').classList.toggle('hidden', !c.window_open);
    renderPanel(c);
  }

  function renderPanel(c, target) {
    const p = target || $('#panel');
    if (!p) return;
    p.innerHTML = `
      <div class="avatar big-avatar">${esc(initials(c))}</div>
      <div style="text-align:center"><b>${esc(displayName(c))}</b><br><span class="muted">+${esc(c.wa_id)}</span><br>${stagePill(c.stage)}</div>
      <form id="contactForm">
        <label>Name<input name="name" value="${esc(c.name || '')}" placeholder="${esc(c.profile_name || '')}"></label>
        <label>Stage<select name="stage">${STAGES.map((s) => `<option ${s === c.stage ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label>Tags <span class="muted">(comma separated)</span><input name="tags" value="${esc(c.tags || '')}"></label>
        <label>Notes<textarea name="notes" rows="4">${esc(c.notes || '')}</textarea></label>
        <label class="check"><input type="checkbox" name="bot_paused" ${c.bot_paused ? 'checked' : ''}> Bot paused (human handles)</label>
        <label class="check"><input type="checkbox" name="opted_out" ${c.opted_out ? 'checked' : ''}> Opted out of messages</label>
        <button class="btn primary wide">Save contact</button>
      </form>
      <p class="muted" style="font-size:12px">First contact: ${c.created_at ? new Date(c.created_at).toLocaleString() : '-'}</p>`;
    $('#contactForm', p).onsubmit = (e) => {
      e.preventDefault();
      if (target) closeModal();
      const f = new FormData(e.target);
      updateContact({ id: c.id, name: f.get('name'), stage: f.get('stage'), tags: f.get('tags'), notes: f.get('notes'), bot_paused: f.get('bot_paused') ? 1 : 0, opted_out: f.get('opted_out') ? 1 : 0 }, 'Saved');
    };
  }

  async function updateContact(body, msg) {
    try {
      await api('contact_update', { body });
      toast(msg || 'Saved');
      chat.contact = null;
      if (chat.id) await loadMessages();
      loadConvs(true);
    } catch (e) { fail(e); }
  }

  async function sendMessage() {
    const input = $('#msgInput');
    const text = input.value.trim();
    if (!text && !chat.file) return;
    const btn = $('#sendBtn');
    btn.disabled = true;
    try {
      if (chat.file) {
        toast('Uploading…');
        const file = await upload(chat.file);
        await api('send', { body: { contact_id: chat.id, text, file, filename: chat.file.name } });
        chat.file = null; $('#fileInput').value = ''; renderAttach();
      } else {
        await api('send', { body: { contact_id: chat.id, text } });
      }
      input.value = ''; input.style.height = 'auto';
      await loadMessages();
      loadConvs(true);
    } catch (e) { fail(e); await loadMessages().catch(() => {}); }
    btn.disabled = false;
    input.focus();
  }

  function productPicker() {
    if (!products.length) return toast('Add products first (Products page)', true);
    const card = modal(`<h2>Send a product</h2><p class="muted">Sends the photo with details, the video / voice note / brochure you attached, and order buttons.</p>
      <div id="pp">${products.filter((p) => +p.active).map((p) => `<div class="rule" style="cursor:pointer" data-id="${p.id}">
        <div class="avatar" style="border-radius:8px;${p.image_file ? `background:url(${media(p.image_file)}) center/cover` : ''}">${p.image_file ? '' : '🛍️'}</div>
        <div class="grow"><b>${esc(p.name)}</b><div class="steps">${esc(p.price || '')} ${p.audio_file ? '· 🎤 voice note' : ''}</div></div><button class="btn small primary">Send</button></div>`).join('')}</div>
      <div class="modal-foot"><button class="btn" id="cx">Cancel</button></div>`);
    $('#cx', card).onclick = closeModal;
    $$('#pp .rule', card).forEach((el) => el.onclick = async () => {
      closeModal();
      toast('Sending product…');
      try { await api('send_product', { body: { contact_id: chat.id, product_id: Number(el.dataset.id) } }); await loadMessages(); toast('Product sent'); } catch (e) { fail(e); }
    });
  }

  // ---------- templates (needed outside the 24h window / for new chats) ----------
  let templateCache = null;
  async function templateModal(contact) {
    const card = modal(`<h2>${contact ? 'Send template to ' + esc(displayName(contact)) : 'Start a new WhatsApp chat'}</h2>
      <p class="muted">WhatsApp only allows Meta-approved templates to start a conversation or message someone after 24 hours. Create templates in WhatsApp Manager.</p>
      ${contact ? '' : `<div class="grid2"><label>Phone with country code<input id="tPhone" placeholder="919876543210"></label><label>Name (optional)<input id="tName"></label></div>`}
      <label>Template<select id="tSel"><option>Loading…</option></select></label>
      <div id="tBody" class="note hidden"></div>
      <div id="tParams"></div>
      <p class="err" id="tErr"></p>
      <div class="modal-foot"><button class="btn" id="tCancel">Cancel</button><button class="btn primary" id="tSend" disabled>Send template</button></div>`);
    $('#tCancel', card).onclick = closeModal;
    try {
      if (!templateCache) templateCache = (await api('templates')).templates.filter((t) => t.status === 'APPROVED');
    } catch (e) { $('#tErr', card).textContent = e.message; $('#tSel', card).innerHTML = '<option>Could not load templates</option>'; return; }
    if (!templateCache.length) { $('#tSel', card).innerHTML = '<option>No approved templates yet</option>'; return; }
    $('#tSel', card).innerHTML = templateCache.map((t, i) => `<option value="${i}">${esc(t.name)} (${esc(t.language)}) · ${esc(t.category)}</option>`).join('');
    const pick = () => {
      const t = templateCache[$('#tSel', card).value];
      const bodyComp = (t.components || []).find((c) => c.type === 'BODY') || { text: '' };
      const n = new Set((bodyComp.text.match(/\{\{\d+\}\}/g) || [])).size;
      $('#tBody', card).classList.remove('hidden');
      $('#tBody', card).textContent = bodyComp.text;
      $('#tParams', card).innerHTML = Array.from({ length: n }, (_, i) => `<label>Value for {{${i + 1}}}<input class="tParam"></label>`).join('');
      $('#tSend', card).disabled = false;
    };
    $('#tSel', card).onchange = pick;
    pick();
    $('#tSend', card).onclick = async () => {
      const t = templateCache[$('#tSel', card).value];
      const body = { name: t.name, language: t.language, params: $$('.tParam', card).map((i) => i.value) };
      if (contact) body.contact_id = contact.id; else { body.phone = $('#tPhone', card).value; body.contact_name = $('#tName', card).value; }
      $('#tSend', card).disabled = true;
      try {
        const r = await api('send_template', { body });
        closeModal(); toast('Template sent');
        if (current !== 'inbox') go('inbox');
        await loadConvs(); openChat(r.contact_id);
      } catch (e) { $('#tErr', card).textContent = e.message; $('#tSend', card).disabled = false; }
    };
  }

  // =====================================================================
  // CONTACTS
  // =====================================================================
  views.contacts = async () => {
    $('#view').innerHTML = `<div class="page">
      <div class="page-head"><div class="grow"><h2>Contacts</h2><p class="muted">Everyone who has messaged your WhatsApp number.</p></div>
        <input id="cSearch" placeholder="Search…" style="max-width:240px">
        <select id="cStage" style="max-width:160px"><option value="">All stages</option>${STAGES.map((s) => `<option>${s}</option>`).join('')}</select>
        <a class="btn" href="/api/export_contacts">⬇ Export CSV</a></div>
      <div class="stats" id="stats"></div>
      <div id="cTable" class="card" style="padding:0;overflow:auto"></div></div>`;
    api('stats').then((s) => {
      $('#stats').innerHTML = [['Contacts', s.contacts], ['🔥 Hot leads', s.hot], ['Messages in (24h)', s.in_24h], ['Bot replies (24h)', s.bot_24h], ['Failed (24h)', s.failed_24h]]
        .map(([k, v]) => `<div class="stat"><span class="muted">${k}</span><b>${v}</b></div>`).join('');
    }).catch(() => {});
    let all = [];
    const draw = () => {
      const q = $('#cSearch').value.toLowerCase(), st = $('#cStage').value;
      const list = all.filter((c) => (!st || c.stage === st) && (!q || [c.name, c.profile_name, c.wa_id, c.tags, c.notes].join(' ').toLowerCase().includes(q)));
      $('#cTable').innerHTML = list.length ? `<table><tr><th>Name</th><th>Phone</th><th>Stage</th><th>Tags</th><th>Last message</th><th></th></tr>
        ${list.map((c) => `<tr><td><b>${esc(displayName(c))}</b>${c.opted_out ? ' <span class="pill red">opted out</span>' : ''}${c.bot_paused ? ' <span class="pill amber">human</span>' : ''}</td>
          <td>+${esc(c.wa_id)}</td><td>${stagePill(c.stage)}</td><td>${esc(c.tags)}</td><td>${fmtTime(c.last_message_at)}</td>
          <td style="white-space:nowrap"><button class="btn small" data-open="${c.id}">Open chat</button> <button class="btn small danger" data-del="${c.id}">Delete</button></td></tr>`).join('')}</table>`
        : '<div class="empty">No contacts.</div>';
      $$('[data-open]').forEach((b) => b.onclick = () => { chat.id = Number(b.dataset.open); go('inbox'); });
      $$('[data-del]').forEach((b) => b.onclick = async () => {
        if (!confirm('Delete this contact and its whole chat history?')) return;
        try { await api('contact_delete', { body: { id: Number(b.dataset.del) } }); all = all.filter((c) => c.id !== Number(b.dataset.del)); draw(); } catch (e) { fail(e); }
      });
    };
    $('#cSearch').oninput = draw; $('#cStage').onchange = draw;
    try { all = (await api('conversations')).contacts; draw(); } catch (e) { fail(e); }
  };

  // =====================================================================
  // PRODUCTS
  // =====================================================================
  views.products = async () => {
    const admin = true;
    $('#view').innerHTML = `<div class="page">
      <div class="page-head"><div class="grow"><h2>Products</h2><p class="muted">When a customer types a product name or keyword, the bot sends its photo + details, video, recorded voice note and brochure automatically.</p></div>
      ${admin ? '<button class="btn primary" id="addP">＋ Add product</button>' : ''}</div>
      <div class="products" id="plist"><div class="empty">Loading…</div></div></div>`;
    if (admin) $('#addP').onclick = () => productModal({ active: 1 });
    try {
      products = (await api('products')).products;
      $('#plist').innerHTML = products.length ? products.map((p) => `
        <div class="product">
          <div class="img" style="${p.image_file ? `background-image:url(${media(p.image_file)})` : ''}">${p.image_file ? '' : '🛍️'}</div>
          <div class="body">
            <div class="row"><b class="grow">${esc(p.name)}</b>${+p.active ? '' : '<span class="pill gray">hidden</span>'}</div>
            <div>${esc(p.price || '')}</div>
            <div class="muted" style="font-size:12.5px">Keywords: ${esc(p.keywords || '—')}</div>
            <div class="media">${p.audio_file ? '<span class="pill">🎤 voice note</span>' : ''}${p.video_file ? '<span class="pill">🎬 video</span>' : ''}${p.document_file ? '<span class="pill">📄 brochure</span>' : ''}</div>
            ${admin ? `<div class="row" style="margin-top:auto;padding-top:8px"><button class="btn small" data-edit="${p.id}">Edit</button><button class="btn small danger" data-del="${p.id}">Delete</button></div>` : ''}
          </div></div>`).join('') : '<div class="card">No products yet. Add your first product with its photo and a recorded voice note — the bot will start answering enquiries about it.</div>';
      $$('[data-edit]').forEach((b) => b.onclick = () => productModal(products.find((p) => p.id === Number(b.dataset.edit))));
      $$('[data-del]').forEach((b) => b.onclick = async () => {
        if (!confirm('Delete this product?')) return;
        try { await api('product_delete', { body: { id: Number(b.dataset.del) } }); views.products(); } catch (e) { fail(e); }
      });
    } catch (e) { fail(e); }
  };

  function productModal(p) {
    const fileField = (kind, label, accept) => `
      <label>${label}<input type="file" name="${kind}" accept="${accept}"></label>
      ${p[kind + '_file'] ? `<div class="row" style="margin-top:6px">${kind === 'image' ? `<img src="${media(p.image_file)}" style="height:60px;border-radius:6px">` : kind === 'audio' ? `<audio controls src="${media(p.audio_file)}" style="height:36px"></audio>` : `<a href="${media(p[kind + '_file'])}" target="_blank">current file</a>`}
        <label class="check" style="margin:0"><input type="checkbox" name="remove_${kind}" value="1"> remove</label></div>` : ''}`;
    const card = modal(`<h2>${p.id ? 'Edit product' : 'New product'}</h2>
      <form id="pForm">
        <div class="grid2">
          <label>Name *<input name="name" required value="${esc(p.name || '')}"></label>
          <label>Price<input name="price" value="${esc(p.price || '')}" placeholder="₹1,499"></label>
          <label>SKU / code<input name="sku" value="${esc(p.sku || '')}"></label>
          <label>Link (website / payment)<input name="link" value="${esc(p.link || '')}" placeholder="https://"></label>
        </div>
        <label>Description (sent as the photo caption)<textarea name="description" rows="4">${esc(p.description || '')}</textarea></label>
        <label>Keywords that trigger this product <span class="muted">(comma separated — e.g. red saree, silk saree, saree price)</span><input name="keywords" value="${esc(p.keywords || '')}"></label>
        <div class="grid2">
          ${fileField('image', 'Photo (JPG/PNG, max 5 MB)', 'image/jpeg,image/png')}
          ${fileField('audio', 'Recorded voice note (MP3, M4A, OGG, AAC, AMR)', 'audio/*,.mp3,.m4a,.ogg,.opus,.aac,.amr')}
          ${fileField('video', 'Video (MP4, max 16 MB)', 'video/mp4,video/3gpp')}
          ${fileField('document', 'Brochure / PDF', '.pdf,.doc,.docx,.xls,.xlsx')}
        </div>
        <div class="grid2"><label>Order in menu<input name="sort" type="number" value="${esc(p.sort || 0)}"></label>
          <label class="check" style="margin-top:30px"><input type="checkbox" name="active" value="1" ${+p.active ? 'checked' : ''}> Show to customers</label></div>
        <p class="err" id="pErr"></p>
        <div class="modal-foot"><button type="button" class="btn" id="pCancel">Cancel</button><button class="btn primary" id="pSave">Save product</button></div>
      </form>`);
    $('#pCancel', card).onclick = closeModal;
    $('#pForm', card).onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const body = { id: p.id, active: Boolean(fd.get('active')) };
      for (const k of ['name', 'price', 'sku', 'link', 'description', 'keywords', 'sort']) body[k] = fd.get(k);
      $('#pSave', card).disabled = true; $('#pSave', card).textContent = 'Uploading…';
      try {
        for (const kind of ['image', 'audio', 'video', 'document']) {
          const f = fd.get(kind);
          if (f && f.size) body[kind + '_file'] = await upload(f, kind);
          else if (fd.get('remove_' + kind)) body[kind + '_file'] = null;
        }
        await api('product_save', { body }); closeModal(); toast('Product saved'); views.products();
      }
      catch (err) { $('#pErr', card).textContent = err.message; $('#pSave', card).disabled = false; $('#pSave', card).textContent = 'Save product'; }
    };
  }

  // =====================================================================
  // AUTOMATION FLOWS
  // =====================================================================
  const TRIGGERS = {
    contains: 'Message contains any of these words',
    exact: 'Message is exactly',
    starts_with: 'Message starts with',
    regex: 'Matches pattern (regex)',
    first_message: "Customer's very first message",
    button: 'Customer taps button with ID',
  };
  const ACTIONS = {
    text: '💬 Send text', image: '📷 Send photo', audio: '🎤 Send voice note / audio', video: '🎬 Send video', document: '📄 Send document',
    product: '🛍️ Send product', menu: '📋 Send product menu', buttons: '🔘 Send text with buttons', handoff: '👤 Hand over to human',
    tag: '🏷️ Add tag', stage: '📈 Set stage',
  };

  views.rules = async () => {
    const admin = true;
    $('#view').innerHTML = `<div class="page">
      <div class="page-head"><div class="grow"><h2>Automation flows</h2><p class="muted">Your rules run first (top to bottom). If none matches, the built-in flow handles the message.</p></div>
      ${admin ? '<button class="btn primary" id="addR">＋ New rule</button>' : ''}</div>
      <div id="rlist"></div>
      <h3>Built-in flow (always on, after your rules)</h3>
      <div class="card">
        <div class="flow">
          <span class="step">STOP / START → unsubscribe / resubscribe</span><span class="arrow">→</span>
          <span class="step">Chat taken over by a person → bot stays silent</span><span class="arrow">→</span>
          <span class="step">"agent", "human" → hand over to team</span><span class="arrow">→</span>
          <span class="step">Product name / keyword → photo + details + video + 🎤 voice note + order buttons</span><span class="arrow">→</span>
          <span class="step">First message or "hi / menu" → welcome + product list</span><span class="arrow">→</span>
          <span class="step">Anything else → polite fallback (max once per ${'10'} min)</span>
        </div>
        <p class="muted" style="margin-bottom:0">"✅ Order now" marks the contact as a <b>hot lead</b>, tags the product and alerts your team in the inbox. Edit all texts in Settings → Bot replies.</p>
      </div></div>`;
    if (admin) $('#addR').onclick = () => ruleModal({ trigger_type: 'contains', actions: [{ type: 'text', text: '' }], priority: 100, active: 1 });
    try {
      if (!products.length) products = (await api('products')).products;
      const rules = (await api('rules')).rules;
      $('#rlist').innerHTML = rules.length ? rules.map((r) => `
        <div class="rule">
          <div class="grow"><b>${esc(r.name)}</b> ${+r.active ? '' : '<span class="pill gray">off</span>'}
            <div class="steps">When: ${esc(TRIGGERS[r.trigger_type])}${r.trigger_value && r.trigger_type !== 'first_message' ? ` “${esc(r.trigger_value)}”` : ''}</div>
            <div class="steps">Then: ${r.actions.map((a) => esc(ACTIONS[a.type] || a.type)).join(' → ') || '—'}</div></div>
          <span class="pill gray">#${r.priority}</span>
          ${admin ? `<button class="btn small" data-edit="${r.id}">Edit</button><button class="btn small danger" data-del="${r.id}">Delete</button>` : ''}
        </div>`).join('') : '<div class="card muted">No custom rules yet. Example: when message contains “price, rate, cost” → send your price list PDF + a voice note.</div>';
      $$('[data-edit]').forEach((b) => b.onclick = () => ruleModal(rules.find((r) => r.id === Number(b.dataset.edit))));
      $$('[data-del]').forEach((b) => b.onclick = async () => {
        if (!confirm('Delete this rule?')) return;
        try { await api('rule_delete', { body: { id: Number(b.dataset.del) } }); views.rules(); } catch (e) { fail(e); }
      });
    } catch (e) { fail(e); }
  };

  function ruleModal(rule) {
    const actions = JSON.parse(JSON.stringify(rule.actions || []));
    const card = modal(`<h2>${rule.id ? 'Edit rule' : 'New rule'}</h2>
      <label>Rule name<input id="rName" value="${esc(rule.name || '')}" placeholder="e.g. Price enquiry"></label>
      <div class="grid2">
        <label>When<select id="rType">${Object.entries(TRIGGERS).map(([k, v]) => `<option value="${k}" ${k === rule.trigger_type ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label id="rValWrap">Words / value<input id="rVal" value="${esc(rule.trigger_value || '')}" placeholder="price, rate, cost"></label>
      </div>
      <h3>Then do this (in order)</h3>
      <div id="acts"></div>
      <div class="row wrap" style="margin-top:10px"><select id="newAct" style="max-width:260px">${Object.entries(ACTIONS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><button class="btn small" id="addAct">＋ Add step</button></div>
      <div class="grid2"><label>Priority (lower runs first)<input id="rPri" type="number" value="${esc(rule.priority ?? 100)}"></label>
        <label class="check" style="margin-top:30px"><input type="checkbox" id="rActive" ${+rule.active ? 'checked' : ''}> Rule is on</label></div>
      <p class="muted" style="font-size:12.5px">Tip: in texts use {{name}} for the customer's name and {{business}} for your business name. When a customer taps a button, its title also counts as a typed message, so an “exact” rule on the button title works too.</p>
      <p class="err" id="rErr"></p>
      <div class="modal-foot"><button class="btn" id="rCancel">Cancel</button><button class="btn primary" id="rSave">Save rule</button></div>`);
    const syncTrigger = () => { $('#rValWrap', card).classList.toggle('hidden', $('#rType', card).value === 'first_message'); };
    $('#rType', card).onchange = syncTrigger; syncTrigger();

    const draw = () => {
      $('#acts', card).innerHTML = actions.map((a, i) => {
        let f = '';
        if (a.type === 'text' || a.type === 'handoff') f = `<textarea data-k="text" rows="3" placeholder="${a.type === 'handoff' ? 'Message before handing over (optional)' : 'Message text'}">${esc(a.text || '')}</textarea>`;
        if (['image', 'audio', 'video', 'document'].includes(a.type)) {
          f = `<input type="file" data-up="${a.type}" accept="${{ image: 'image/jpeg,image/png', audio: 'audio/*,.mp3,.m4a,.ogg,.opus,.aac,.amr', video: 'video/mp4,video/3gpp', document: '.pdf,.doc,.docx,.xls,.xlsx,.txt' }[a.type]}">
            ${a.file ? `<div class="muted" style="margin-top:4px">✅ ${a.type === 'audio' ? `<audio controls src="${media(a.file)}" style="height:32px;vertical-align:middle"></audio>` : esc(a.filename || a.file)}</div>` : ''}
            ${a.type !== 'audio' ? `<input data-k="caption" placeholder="Caption (optional)" value="${esc(a.caption || '')}" style="margin-top:6px">` : ''}`;
        }
        if (a.type === 'product') f = `<select data-k="product_id"><option value="">Choose product…</option>${products.map((p) => `<option value="${p.id}" ${+a.product_id === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
        if (a.type === 'buttons') {
          const b = a.buttons || [{}, {}, {}];
          f = `<textarea data-k="text" rows="2" placeholder="Message text">${esc(a.text || '')}</textarea>
            ${[0, 1, 2].map((j) => `<div class="row" style="margin-top:6px"><input data-b="${j}" data-bk="title" maxlength="20" placeholder="Button ${j + 1} title (max 20)" value="${esc((b[j] || {}).title || '')}"><input data-b="${j}" data-bk="id" placeholder="Button ID (optional)" value="${esc((b[j] || {}).id || '')}"></div>`).join('')}`;
        }
        if (a.type === 'tag') f = `<input data-k="value" placeholder="Tag, e.g. wholesale" value="${esc(a.value || '')}">`;
        if (a.type === 'stage') f = `<select data-k="value">${STAGES.map((s) => `<option ${s === a.value ? 'selected' : ''}>${s}</option>`).join('')}</select>`;
        if (a.type === 'menu') f = '<span class="muted">Sends the list of all active products.</span>';
        return `<div class="action" data-i="${i}"><div class="row"><b class="grow">${i + 1}. ${ACTIONS[a.type]}</b>
          <button class="btn small" data-mv="-1" ${i === 0 ? 'disabled' : ''}>↑</button><button class="btn small" data-mv="1" ${i === actions.length - 1 ? 'disabled' : ''}>↓</button><button class="btn small danger" data-rm>✕</button></div>${f}</div>`;
      }).join('') || '<p class="muted">No steps yet.</p>';
      $$('.action', card).forEach((el) => {
        const i = Number(el.dataset.i), a = actions[i];
        $$('[data-k]', el).forEach((inp) => inp.oninput = inp.onchange = () => { a[inp.dataset.k] = inp.value; });
        $$('[data-b]', el).forEach((inp) => inp.oninput = () => {
          a.buttons = a.buttons || [{}, {}, {}];
          a.buttons[inp.dataset.b] = a.buttons[inp.dataset.b] || {};
          a.buttons[inp.dataset.b][inp.dataset.bk] = inp.value;
        });
        $$('[data-up]', el).forEach((inp) => inp.onchange = async () => {
          if (!inp.files[0]) return;
          toast('Uploading…');
          try { a.file = await upload(inp.files[0], inp.dataset.up); a.filename = inp.files[0].name; toast('Uploaded'); draw(); } catch (e) { fail(e); inp.value = ''; }
        });
        $('[data-rm]', el).onclick = () => { actions.splice(i, 1); draw(); };
        $$('[data-mv]', el).forEach((b) => b.onclick = () => { const j = i + Number(b.dataset.mv); [actions[i], actions[j]] = [actions[j], actions[i]]; draw(); });
      });
    };
    draw();
    $('#addAct', card).onclick = () => { actions.push({ type: $('#newAct', card).value }); draw(); };
    $('#rCancel', card).onclick = closeModal;
    $('#rSave', card).onclick = async () => {
      for (const a of actions) if (a.type === 'buttons' && a.buttons) a.buttons = a.buttons.filter((b) => b && b.title).map((b) => ({ title: b.title, id: b.id || 'btn:' + b.title.toLowerCase().replace(/\s+/g, '_') }));
      const body = { id: rule.id, name: $('#rName', card).value, trigger_type: $('#rType', card).value, trigger_value: $('#rVal', card).value, priority: Number($('#rPri', card).value), active: $('#rActive', card).checked, actions };
      try { await api('rule_save', { body }); closeModal(); toast('Rule saved'); views.rules(); } catch (e) { $('#rErr', card).textContent = e.message; }
    };
  }

  // =====================================================================
  // TEMPLATES
  // =====================================================================
  views.templates = async () => {
    $('#view').innerHTML = `<div class="page">
      <div class="page-head"><div class="grow"><h2>Message templates</h2><p class="muted">Approved templates are the only way to message someone first, or after 24 hours. Create and get them approved in Meta's WhatsApp Manager.</p></div>
        <a class="btn" href="https://business.facebook.com/wa/manage/message-templates/" target="_blank" rel="noopener">Open WhatsApp Manager ↗</a>
        <button class="btn primary" id="newT">＋ New chat with template</button></div>
      <div id="tlist" class="card">Loading…</div></div>`;
    $('#newT').onclick = () => templateModal(null);
    try {
      const t = (await api('templates')).templates;
      templateCache = t.filter((x) => x.status === 'APPROVED');
      $('#tlist').outerHTML = t.length ? `<table><tr><th>Name</th><th>Language</th><th>Category</th><th>Status</th><th>Text</th></tr>${t.map((x) => `<tr><td><b>${esc(x.name)}</b></td><td>${esc(x.language)}</td><td>${esc(x.category)}</td>
        <td><span class="pill ${x.status === 'APPROVED' ? '' : x.status === 'REJECTED' ? 'red' : 'amber'}">${esc(x.status)}</span></td>
        <td class="muted" style="white-space:pre-wrap">${esc(((x.components || []).find((c) => c.type === 'BODY') || {}).text || '')}</td></tr>`).join('')}</table>` : '<div class="card">No templates yet.</div>';
    } catch (e) { $('#tlist').innerHTML = `<p class="err">${esc(e.message)}</p>`; }
  };

  // =====================================================================
  // CONNECT WHATSAPP NUMBER
  // =====================================================================
  views.connect = async () => {
    $('#view').innerHTML = '<div class="page"><div class="card">Loading…</div></div>';
    let r;
    try { r = await api('settings'); } catch (e) { return fail(e); }
    const s = r.settings;
    const isLocal = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(location.hostname);
    const webhookBox = `
      <h3>Webhook (paste these in Meta)</h3>
      <p class="muted" style="margin-top:0">Meta → your app → <b>WhatsApp → Configuration → Webhook → Edit</b>. Paste both values, click <b>Verify and save</b>, then under <b>Webhook fields</b> subscribe to <b>messages</b>.</p>
      <label>Callback URL</label><div class="copy"><input readonly value="${esc(r.webhook_url)}" id="whUrl"><button type="button" class="btn small" data-copy="whUrl">Copy</button></div>
      <label>Verify token</label><div class="copy"><input readonly value="${esc(s.verify_token)}" id="whTok"><button type="button" class="btn small" data-copy="whTok">Copy</button></div>
      ${isLocal ? `<div class="note warn">You're running on your own computer, so Meta can't reach <b>${esc(location.host)}</b> from the internet. To receive messages, run it in the cloud (Render), or start a free tunnel on this computer —
        <code>npx cloudflared tunnel --url http://localhost:${esc(location.port || 80)}</code> — and paste <i>https://…trycloudflare.com</i><b>/webhook</b> as the Callback URL.</div>`
        : !r.webhook_url.startsWith('https://') ? '<div class="note warn">Meta needs an <b>https://</b> address. Turn on SSL for your domain.</div>' : ''}`;

    const form = `
      <form id="cForm">
        <div class="grid2">
          <label>Phone number ID<input name="phone_number_id" value="${esc(s.phone_number_id)}" placeholder="e.g. 106540352242922" inputmode="numeric" required></label>
          <label>WhatsApp Business Account ID<input name="waba_id" value="${esc(s.waba_id)}" placeholder="e.g. 102290129340398" inputmode="numeric"></label>
        </div>
        <label>Access token<input name="access_token" value="${esc(s.access_token)}" placeholder="EAAG…" required autocomplete="off"></label>
        <label>App secret <span class="muted">(recommended — proves messages really come from Meta)</span><input name="app_secret" value="${esc(s.app_secret)}" autocomplete="off"></label>
        <p class="err" id="cErr"></p>
        <button class="btn primary wide" id="cBtn">${r.connected ? 'Save & re-check' : '📱 Connect my WhatsApp number'}</button>
      </form>`;

    $('#view').innerHTML = `<div class="page"><div style="max-width:820px">
      <div class="page-head"><div class="grow"><h2>Connect your WhatsApp number</h2><p class="muted">Uses Meta's official WhatsApp Business Platform — safe for your business number.</p></div></div>
      ${r.connected ? `
        <div class="card">
          <div class="conn-ok"><div class="big">✅</div><div class="grow"><b>Connected: ${esc(s.display_phone || 'WhatsApp number')}</b><div class="muted" id="connInfo">Checking status…</div></div>
            <button class="btn small danger" id="discBtn">Disconnect</button></div>
          ${webhookBox}
          <details style="margin-top:16px"><summary><b>Change connection details</b></summary>${form}</details>
        </div>` : `
        <div class="card">
          <h3 style="margin-top:0">Step 1 · Get your number's details from Meta</h3>
          <ol class="steps-list">
            <li>Open <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener">developers.facebook.com/apps</a> → <b>Create app</b> → type <b>Business</b> → add <b>WhatsApp</b>.</li>
            <li><b>WhatsApp → API Setup</b> → <b>Add phone number</b> → enter your business number and verify it with the SMS / call code.</li>
            <li>On the same page copy the <b>Phone number ID</b> and <b>WhatsApp Business Account ID</b>.</li>
            <li>Make a token that never expires: <a href="https://business.facebook.com/settings/system-users" target="_blank" rel="noopener">Business settings → System users</a> → Add → <b>Add assets</b> (your app) → <b>Generate token</b> with <i>whatsapp_business_messaging</i> + <i>whatsapp_business_management</i>.</li>
            <li><b>App settings → Basic</b> → copy the <b>App secret</b>.</li>
          </ol>
          <div class="note">💡 A number on the official API can't be logged in to the normal WhatsApp app at the same time — unless Meta onboards it in <b>coexistence</b> mode with the WhatsApp Business app.</div>
          <h3>Step 2 · Paste them here</h3>
          ${form}
        </div>
        <div class="card" style="margin-top:14px"><h3 style="margin-top:0">Step 3 · Tell Meta where to send messages</h3>${webhookBox}</div>`}
    </div></div>`;

    $$('[data-copy]').forEach((b) => b.onclick = () => { const i = $('#' + b.dataset.copy); i.select(); navigator.clipboard?.writeText(i.value); toast('Copied'); });
    $('#cForm').onsubmit = async (e) => {
      e.preventDefault();
      $('#cErr').textContent = '';
      $('#cBtn').disabled = true; $('#cBtn').textContent = 'Checking with WhatsApp…';
      try {
        const res = await api('connect', { body: Object.fromEntries(new FormData(e.target)) });
        toast(`Connected ${res.info.display_phone_number || ''} ✅`);
        $('#navConnect').classList.add('hidden'); $('#navMore').classList.add('hidden');
        meInfo.connected = true;
        views.connect();
      } catch (err) { $('#cErr').textContent = err.message; $('#cBtn').disabled = false; $('#cBtn').textContent = 'Try again'; }
    };
    if (r.connected) {
      $('#discBtn').onclick = async () => {
        if (!confirm('Disconnect this WhatsApp number? Chats and products are kept.')) return;
        try { await api('disconnect', { body: {} }); meInfo.connected = false; $('#navConnect').classList.remove('hidden'); $('#navMore').classList.remove('hidden'); views.connect(); } catch (e) { fail(e); }
      };
      api('test_connection', { body: {} }).then((x) => {
        const i = x.info;
        const q = { GREEN: '🟢 High', YELLOW: '🟡 Medium', RED: '🔴 Low' }[i.quality_rating] || i.quality_rating || '?';
        $('#connInfo').innerHTML = `${esc(i.verified_name || '')} · Quality: <b>${q}</b> · Limit: ${esc(i.messaging_limit_tier || '?')}`;
      }).catch((e) => { $('#connInfo').innerHTML = `<span class="err">⚠️ ${esc(e.message)}</span>`; });
    }
  };

  // =====================================================================
  // SETTINGS (bot replies, safety, password)
  // =====================================================================
  views.settings = async () => {
    $('#view').innerHTML = '<div class="page"><div class="card">Loading…</div></div>';
    let r;
    try { r = await api('settings'); } catch (e) { return fail(e); }
    const s = r.settings;
    const field = (k, label, opts = {}) => {
      const v = s[k] ?? '';
      if (opts.area) return `<label>${label}<textarea name="${k}" rows="${opts.rows || 3}">${esc(v)}</textarea></label>`;
      if (opts.check) return `<label class="check"><input type="checkbox" name="${k}" ${v === '1' ? 'checked' : ''}> ${label}</label>`;
      return `<label>${label}<input name="${k}" value="${esc(v)}" ${opts.type ? `type="${opts.type}"` : ''}></label>`;
    };
    $('#view').innerHTML = `<div class="page"><div style="max-width:820px">
      <div class="page-head"><div class="grow"><h2>Settings</h2><p class="muted">Signed in as <b>${esc(me.username)}</b></p></div></div>
      <form id="sForm">
      <div class="card">
        <h3 style="margin-top:0">Bot replies</h3>
        ${field('business_name', 'Business name')}
        ${field('bot_enabled', 'Bot is ON (auto-replies)', { check: true })}
        ${field('welcome_enabled', 'Send welcome message + product list to new customers', { check: true })}
        ${field('welcome_text', 'Welcome message', { area: true })}
        <div class="grid2">${field('menu_header', 'Product list header')}${field('menu_body', 'Product list text')}</div>
        ${field('menu_keywords', 'Words that open the product list (whole message)')}
        ${field('handoff_keywords', 'Words that hand the chat to a person')}
        ${field('handoff_text', 'Reply when handing over', { area: true, rows: 2 })}
        ${field('fallback_enabled', "Reply when the bot doesn't understand", { check: true })}
        ${field('fallback_text', 'Fallback reply', { area: true, rows: 2 })}
        <p class="muted" style="font-size:12.5px">Use {{name}} for the customer's name and {{business}} for your business name.</p>
      </div>
      <div class="card" style="margin-top:14px">
        <h3 style="margin-top:0">Keep your number safe</h3>
        <div class="note">These follow WhatsApp's Business policy: replies only inside the 24-hour window, templates outside it, instant opt-out and no reply loops. Numbers get restricted when customers block or report them — keep messages useful and wanted.</div>
        <div class="grid2">${field('optout_keywords', 'Opt-out words')}${field('optin_keywords', 'Opt back in words')}</div>
        ${field('optout_text', 'Opt-out confirmation', { area: true, rows: 2 })}
        ${field('optin_text', 'Opt-in confirmation', { area: true, rows: 2 })}
        <div class="grid2">
          ${field('max_bot_msgs_per_min', 'Max bot messages per customer per minute', { type: 'number' })}
          ${field('send_delay_ms', 'Pause between bot messages (ms)', { type: 'number' })}
          ${field('fallback_cooldown_min', 'Fallback at most once every (minutes)', { type: 'number' })}
        </div>
        ${field('mark_as_read', 'Show blue ticks to customers when their message arrives', { check: true })}
      </div>
      <div class="row" style="margin:16px 0"><button class="btn primary">Save settings</button></div>
      </form>
      <form id="pwForm" class="card" style="margin-bottom:40px">
        <h3 style="margin-top:0">Change password</h3>
        <div class="grid2"><label>Current password<input name="current" type="password" required autocomplete="current-password"></label>
          <label>New password<input name="password" type="password" minlength="6" required autocomplete="new-password"></label></div>
        <button class="btn" style="margin-top:12px">Update password</button>
      </form>
    </div></div>`;
    $('#sForm').onsubmit = async (e) => {
      e.preventDefault();
      const body = {};
      $$('#sForm [name]').forEach((el) => { body[el.name] = el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value; });
      try { await api('settings_save', { body }); toast('Settings saved'); } catch (err) { fail(err); }
    };
    $('#pwForm').onsubmit = async (e) => {
      e.preventDefault();
      try { await api('password', { body: Object.fromEntries(new FormData(e.target)) }); e.target.reset(); toast('Password updated'); } catch (err) { fail(err); }
    };
  };

  // =====================================================================
  // ACCOUNTS (owner only)
  // =====================================================================
  views.accounts = async () => {
    if (me.role !== 'owner') return go('inbox');
    $('#view').innerHTML = `<div class="page"><div style="max-width:900px">
      <div class="page-head"><div class="grow"><h2>Accounts</h2><p class="muted">Each account has its own login, its own WhatsApp number, chats, products and flows.</p></div>
        <button class="btn primary" id="addA">＋ Create account</button></div>
      <div class="card" style="margin-bottom:14px"><label class="check" style="margin:0"><input type="checkbox" id="allowSignup"> Anyone can create an account from the login page</label></div>
      <div id="alist" class="card">Loading…</div></div></div>`;
    $('#addA').onclick = accountModal;
    try {
      const r = await api('accounts');
      $('#allowSignup').checked = r.allow_signup;
      $('#allowSignup').onchange = async (e) => {
        try { await api('signup_toggle', { body: { allow_signup: e.target.checked } }); toast(e.target.checked ? 'Sign-up is open' : 'Sign-up is closed'); } catch (err) { fail(err); }
      };
      $('#alist').outerHTML = `<div class="card" style="padding:0;overflow:auto"><table><tr><th>Username</th><th>Business</th><th>WhatsApp</th><th>Contacts</th><th></th></tr>${r.accounts.map((a) => `
        <tr><td><b>${esc(a.username)}</b> ${a.role === 'owner' ? '<span class="pill">owner</span>' : ''}<div class="muted" style="font-size:12px">${esc(a.name || '')}</div></td>
        <td>${esc(a.business || '')}</td><td>${a.connected ? '✅ ' + esc(a.phone || 'connected') : '<span class="muted">not connected</span>'}</td><td>${a.contacts}</td>
        <td style="white-space:nowrap;text-align:right"><button class="btn small" data-pw="${a.id}">Reset password</button> ${a.id !== me.id ? `<button class="btn small danger" data-del="${a.id}">Delete</button>` : ''}</td></tr>`).join('')}</table></div>`;
      $$('[data-pw]').forEach((b) => b.onclick = async () => {
        const pw = prompt('New password (min 6 characters):');
        if (!pw) return;
        try { await api('account_password', { body: { id: Number(b.dataset.pw), password: pw } }); toast('Password changed'); } catch (e) { fail(e); }
      });
      $$('[data-del]').forEach((b) => b.onclick = async () => {
        if (!confirm('Delete this account and ALL its chats, contacts and products? This cannot be undone.')) return;
        try { await api('account_delete', { body: { id: Number(b.dataset.del) } }); views.accounts(); } catch (e) { fail(e); }
      });
    } catch (e) { fail(e); }
  };
  function accountModal() {
    const card = modal(`<h2>Create account</h2><form id="aForm">
      <label>Business name<input name="business"></label>
      <label>Person's name<input name="name"></label>
      <label>Username<input name="username" required autocapitalize="none"></label>
      <label>Password<input name="password" type="password" minlength="6" required autocomplete="new-password"></label>
      <p class="err" id="aErr"></p><div class="modal-foot"><button type="button" class="btn" id="aCancel">Cancel</button><button class="btn primary">Create</button></div></form>`);
    $('#aCancel', card).onclick = closeModal;
    $('#aForm', card).onsubmit = async (e) => {
      e.preventDefault();
      try { await api('account_create', { body: Object.fromEntries(new FormData(e.target)) }); closeModal(); toast('Account created'); views.accounts(); }
      catch (err) { $('#aErr', card).textContent = err.message; }
    };
  }

  window.addEventListener('hashchange', () => { if (me) go(location.hash.slice(1)); });
  boot().catch((e) => { document.body.innerHTML = `<div class="empty"><div><h2>Can't reach the server</h2><p>${esc(e.message)}</p><p>Start it with <code>node server.js</code> and reload this page.</p></div></div>`; });
})();
