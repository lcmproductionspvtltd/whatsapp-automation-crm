/* Inbox: conversations, chat, voice notes, contact panel, templates. */
'use strict';

const chat = {
  id: null,
  lastId: 0,
  contact: null,
  filter: 'all',
  q: '',
  file: null,
  lastDay: '',
  rec: null,
  recTimer: null,
  limit: 40, // chats shown in the list ("Show more" adds 40)
  convRev: null, // last version of the chat list we have — polling sends it back and gets "no change"
  convKey: '',
  msgRev: null,
};
let products = [];
const FILTERS = [
  ['all', 'All', ''],
  ['unread', 'Unread', ''],
  ['human', 'Needs you', 'headset'],
  ['hot', 'Hot leads', 'flame'],
  ['mine', 'Mine', 'user'],
];
let teamList = []; // people a chat can be assigned to
const loadTeam = () =>
  api('team')
    .then((t) => (teamList = t.members))
    .catch(() => {});
const memberName = (id) => {
  const m = teamList.find((x) => x.id === id);
  return m ? m.name || m.username : '';
};

views.inbox = () => {
  $('#view').innerHTML = `
    <div class="inbox no-panel" id="inbox">
      <section class="convs">
        <div class="convs-head">
          <div class="title-row"><h1>Chats</h1>
            <button class="icon-btn" id="newChat" title="Message a new number">${ic('new-chat')}</button></div>
          <div class="input-icon">${ic('search', 'sm')}<input id="convSearch" placeholder="Search name, number or tag" value="${esc(chat.q)}"></div>
          <div class="chips">${FILTERS.map(([f, t, i]) => `<button class="chip ${chat.filter === f ? 'on' : ''}" data-f="${f}">${i ? ic(i) : ''}${t}</button>`).join('')}</div>
        </div>
        <div class="conv-list" id="convList">${loading()}</div>
      </section>
      <section class="chat" id="chat">
        <div class="empty" style="height:100%"><div><div class="bubble-ico">${ic('chat', 'xl')}</div><h2>Your WhatsApp inbox</h2>
          <p>Customer messages, bot replies and your replies all appear here. Pick a chat to start.</p></div></div>
      </section>
      <aside class="panel" id="panel"></aside>
    </div>`;
  let t;
  $('#convSearch').oninput = (e) => {
    clearTimeout(t);
    t = setTimeout(() => {
      chat.q = e.target.value;
      chat.limit = 40;
      loadConvs();
    }, 250);
  };
  $$('.chip').forEach(
    (c) =>
      (c.onclick = () => {
        chat.filter = c.dataset.f;
        chat.limit = 40;
        $$('.chip').forEach((x) => x.classList.toggle('on', x === c));
        loadConvs();
      }),
  );
  $('#newChat').onclick = () => templateModal(null);
  loadConvs();
  loadTeam();
  api('products')
    .then((r) => {
      products = r.products;
    })
    .catch(() => {});
  if (!chat.id && !isPhone()) chat.id = Number(recall('chat', 0)) || null; // after a refresh, the same chat
  if (chat.id) openChat(chat.id);
  cleanupView = () => stopRecording(true);
};

function previewIcon(c) {
  const p = c.last_message_preview || '';
  if (p.startsWith('🎤') || p.startsWith('🎵')) return ic('mic');
  if (p.startsWith('📷')) return ic('image');
  if (p.startsWith('🎬')) return ic('video');
  if (p.startsWith('📄')) return ic('file');
  if (p.startsWith('📋')) return ic('template');
  if (p.startsWith('📍')) return ic('pin');
  return '';
}
const cleanPreview = (p) =>
  String(p || '')
    .split('\n')[0]
    .replace(/^(🎤|🎵|📷|🎬|📄|📋|📍)\s*/u, '');

async function loadConvs(silent) {
  const list = $('#convList');
  if (!list) return;
  try {
    const key = `${chat.q}|${chat.filter}|${chat.limit}`;
    if (key !== chat.convKey) chat.convRev = null;
    const r = await api('conversations', {
      query: {
        q: chat.q,
        filter: chat.filter,
        limit: chat.limit,
        ...(silent && chat.convRev ? { rev: chat.convRev } : {}),
      },
    });
    if (r.same) return; // nothing changed since the last check
    chat.convRev = r.rev;
    chat.convKey = key;
    setDots(r.human_waiting);
    if (!r.contacts.length) {
      list.innerHTML = `<div class="empty"><div><div class="bubble-ico">${ic(chat.q || chat.filter !== 'all' ? 'search' : 'chat', 'lg')}</div>
        <p>${chat.q || chat.filter !== 'all' ? 'No chats match.' : meInfo.connected ? 'No chats yet. When a customer messages your WhatsApp number, it shows up here.' : 'Connect your WhatsApp number to start receiving chats.'}</p>
        ${!meInfo.connected ? `<button class="btn primary" style="margin-top:14px" onclick="location.hash='connect'">${ic('plug', 'sm')} Connect WhatsApp</button>` : ''}</div></div>`;
      return;
    }
    const scroll = list.scrollTop;
    list.innerHTML =
      r.contacts
        .map((c) => {
          const unread = c.unread && c.id !== chat.id;
          return `<div class="conv ${c.id === chat.id ? 'active' : ''} ${unread ? 'unread' : ''}" data-id="${c.id}">
        ${avatar(c)}
        <div class="meta">
          <div class="top"><span class="name truncate">${esc(displayName(c))}</span><span class="time">${fmtTime(c.last_message_at)}</span></div>
          <div class="prev">${c.bot_paused ? `<span title="You're handling this chat">${ic('headset')}</span>` : ''}${c.stage === 'hot lead' ? `<span style="color:var(--red)">${ic('flame')}</span>` : ''}${previewIcon(c)}<span class="txt">${esc(cleanPreview(c.last_message_preview))}</span>${unread ? `<span class="badge">${c.unread}</span>` : ''}</div>
        </div></div>`;
        })
        .join('') +
      (r.total > r.contacts.length
        ? `<button type="button" class="more-convs" id="moreConvs">${ic('chevron', 'sm')} Show more chats <em>${r.total - r.contacts.length} more</em></button>`
        : '');
    list.scrollTop = scroll;
    $$('.conv', list).forEach((el) => (el.onclick = () => openChat(Number(el.dataset.id))));
    const more = $('#moreConvs', list);
    if (more)
      more.onclick = () => {
        chat.limit += 40;
        loadConvs();
      };
  } catch (e) {
    if (!silent) fail(e);
  }
}

async function openChat(id) {
  stopRecording(true);
  Object.assign(chat, { id, lastId: 0, file: null, lastDay: '', contact: null, msgRev: null });
  remember('chat', id);
  $$('.conv').forEach((el) => el.classList.toggle('active', Number(el.dataset.id) === id));
  const inbox = $('#inbox');
  inbox.classList.toggle('no-panel', !panelOpen());
  inbox.classList.add('chat-open');
  $('#app').classList.add('in-chat');
  $('#chat').innerHTML = `
    <div class="chat-head" id="chatHead"></div>
    <div class="msgs" id="msgs"><div class="empty">${'<span class="spin"></span>'}</div></div>
    <div id="windowBar"></div>
    <div id="attachBar" class="attach-bar hidden"></div>
    <div class="composer" id="composer"></div>`;
  renderComposer();
  await loadMessages();
}

function renderComposer() {
  const box = $('#composer');
  if (!box) return;
  if (chat.rec) {
    box.innerHTML = `
      <div class="recbar"><span class="rec-dot"></span><span class="rec-time" id="recTime">0:00</span>
        <div class="rec-level" id="recLevel">${'<i></i>'.repeat(40)}</div>
        <button class="icon-btn sm" id="recCancel" title="Discard">${ic('trash')}</button></div>
      <button class="send-btn" id="recSend" title="Send voice note">${ic('send')}</button>`;
    $('#recCancel').onclick = () => stopRecording(true);
    $('#recSend').onclick = () => stopRecording(false);
    return;
  }
  box.innerHTML = `
    <div class="comp-box">
      <button class="icon-btn" id="attachBtn" title="Photo, video, audio or document">${ic('clip')}</button>
      <button class="icon-btn" id="productBtn" title="Send a product">${ic('bag')}</button>
      <input type="file" id="fileInput" hidden accept="image/jpeg,image/png,audio/*,video/mp4,video/3gpp,.pdf,.doc,.docx,.xls,.xlsx,.txt">
      <textarea id="msgInput" rows="1" placeholder="Message"></textarea>
    </div>
    <button class="send-btn" id="sendBtn" title="Record a voice note">${ic('mic')}</button>`;
  const input = $('#msgInput');
  const setBtn = () => {
    const typing = input.value.trim() || chat.file;
    $('#sendBtn').innerHTML = ic(typing ? 'send' : 'mic');
    $('#sendBtn').title = typing ? 'Send' : 'Record a voice note';
  };
  $('#attachBtn').onclick = () => $('#fileInput').click();
  $('#fileInput').onchange = (e) => {
    chat.file = e.target.files[0] || null;
    renderAttach();
    setBtn();
  };
  $('#productBtn').onclick = productPicker;
  $('#sendBtn').onclick = () => (input.value.trim() || chat.file ? sendMessage() : startRecording());
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !isPhone()) {
      e.preventDefault();
      sendMessage();
    }
  };
  input.oninput = () => {
    input.style.height = 'auto';
    input.style.height = Math.min(160, input.scrollHeight) + 'px';
    setBtn();
  };
  renderAttach();
  setBtn();
}

async function startRecording() {
  try {
    const bars = () => $$('#recLevel i');
    chat.rec = await Voice.start((lvl) => {
      const b = bars();
      if (!b.length) return;
      for (let i = 0; i < b.length - 1; i++) b[i].style.height = b[i + 1].style.height;
      b[b.length - 1].style.height = Math.max(3, Math.round(lvl * 26)) + 'px';
    });
  } catch (e) {
    return fail(e);
  }
  renderComposer();
  chat.recTimer = setInterval(() => {
    const t = $('#recTime');
    if (t && chat.rec) t.textContent = mmss(chat.rec.elapsed());
    if (chat.rec && chat.rec.elapsed() > 600) stopRecording(false); // 10 min max
  }, 250);
}
async function stopRecording(discard) {
  clearInterval(chat.recTimer);
  const rec = chat.rec;
  if (!rec) return;
  chat.rec = null;
  if (discard) {
    rec.cancel();
    renderComposer();
    return;
  }
  const r = await rec.stop();
  renderComposer();
  if (r.seconds < 0.8) return toast('Hold on a little longer to record', true);
  const id = chat.id;
  toast('Sending voice note…');
  try {
    const file = await upload(r.blob, { kind: 'audio', name: r.name, voice: true });
    await api('send', { body: { contact_id: id, file } });
    if (id === chat.id) await loadMessages();
    loadConvs(true);
  } catch (e) {
    fail(e);
  }
}

function renderAttach() {
  const bar = $('#attachBar');
  if (!bar) return;
  if (!chat.file) {
    bar.classList.add('hidden');
    return;
  }
  bar.classList.remove('hidden');
  const f = chat.file;
  const kind = f.type.startsWith('image/')
    ? 'image'
    : f.type.startsWith('video/')
      ? 'video'
      : f.type.startsWith('audio/')
        ? 'mic'
        : 'file';
  bar.innerHTML = `${ic(kind)}<div class="grow"><b class="truncate" style="display:block">${esc(f.name)}</b><span class="muted small">${(f.size / 1048576).toFixed(2)} MB · add a caption below</span></div>
    <button class="icon-btn sm" id="rmAttach" title="Remove">${ic('x')}</button>`;
  $('#rmAttach').onclick = () => {
    chat.file = null;
    $('#fileInput').value = '';
    renderAttach();
    $('#msgInput').dispatchEvent(new Event('input'));
  };
}

const sig = (m) => [m.status, m.media_file, m.error].join('|');
const TICK = {
  pending: ic('clock'),
  sent: ic('check'),
  delivered: ic('check2'),
  read: `<span class="read">${ic('check2')}</span>`,
  failed: `<span class="fail">${ic('alert')}</span>`,
};
function bubbleHtml(m) {
  const labels = ['📷 Photo', '🎤 Voice note', '🎵 Audio', '🎬 Video', 'Sticker'];
  let text = m.body || '';
  let mediaHtml = '';
  let btns = '';
  const isMedia = ['image', 'sticker', 'audio', 'video', 'document'].includes(m.type);
  if (isMedia) {
    for (const l of labels) {
      if (text === l) text = '';
      else if (text.startsWith(l + ': ')) text = text.slice(l.length + 2);
    }
    if (m.type === 'image' && text.startsWith('📷 ')) text = text.slice(3);
    if (m.type === 'document' && text.startsWith('📄 ')) text = text.slice(3);
    if (m.type === 'video' && text.startsWith('🎬 ')) text = text.slice(3);
  }
  if (m.media_file) {
    const src = media(m.media_file);
    if (m.type === 'image' || m.type === 'sticker')
      mediaHtml = `<div class="media"><a href="${src}" target="_blank"><img src="${src}" loading="lazy" alt=""></a></div>`;
    else if (m.type === 'audio') {
      mediaHtml = voicePlayer(src, m.id, { mic: m.direction === 'in' });
      text = '';
    } else if (m.type === 'video')
      mediaHtml = `<div class="media"><video controls preload="metadata" src="${src}"></video></div>`;
    else {
      mediaHtml = `<a class="doc" href="${src}" target="_blank">${ic('file', 'lg')}<span class="grow truncate">${esc(text || 'Document')}</span>${ic('download', 'sm')}</a>`;
      text = '';
    }
  } else if (isMedia && m.direction === 'in') {
    mediaHtml = `<div class="pending-media"><span class="spin"></span> Loading ${m.type === 'audio' ? 'voice note' : m.type}…</div>`;
    if (m.type === 'audio') text = '';
  }
  if (m.type === 'buttons' || (m.type === 'interactive' && m.direction === 'out') || m.type === 'list') {
    const parts = text.split('\n');
    const last = parts[parts.length - 1];
    if (/^\[.*\]$/.test(last)) {
      parts.pop();
      text = parts.join('\n');
      btns = `<div class="btns">${last
        .slice(1, -1)
        .split('] | [')
        .map((b) => `<span>${esc(b)}</span>`)
        .join('')}</div>`;
    }
  }
  const src =
    m.direction === 'in'
      ? ''
      : `<div class="src">${
          {
            bot: ic('bot') + 'Bot',
            agent: ic('headset') + (m.agent_id && m.agent_id !== me.id ? esc(m.agent_name || 'Team') : 'You'),
            phone: ic('phone') + 'From phone',
            api: ic('code') + 'API' + (m.api_key ? ' · ' + esc(m.api_key) : ''),
          }[m.source] || ''
        }</div>`;
  const tick = m.direction === 'out' ? TICK[m.status] || '' : '';
  const err =
    m.status === 'failed'
      ? `<div class="error">${ic('alert', 'sm')}<span>Not delivered: ${esc(m.error || 'unknown error')}</span></div>`
      : '';
  const time = new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return `<div class="bubble ${m.direction} ${m.source === 'bot' ? 'bot' : ''}" data-id="${m.id}" data-sig="${esc(sig(m))}">${src}${mediaHtml}${text ? wfmt(text) : ''}${btns}${err}<span class="foot">${time} ${tick}</span><div class="clear"></div></div>`;
}

async function loadMessages() {
  const id = chat.id;
  let r;
  try {
    r = await api('messages', {
      query: { contact_id: id, after: chat.lastId, ...(chat.lastId && chat.msgRev ? { rev: chat.msgRev } : {}) },
    });
  } catch (e) {
    return fail(e);
  }
  if (id !== chat.id || r.same) return;
  chat.msgRev = r.rev;
  const box = $('#msgs');
  if (!box) return;
  if (!chat.lastId) box.innerHTML = r.messages.length ? '' : `<div class="empty"><p>No messages yet.</p></div>`;
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120 || !chat.lastId;
  let html = '';
  for (const m of r.messages) {
    const day = new Date(m.created_at).toDateString();
    if (day !== chat.lastDay) {
      html += `<div class="day">${fmtDay(m.created_at)}</div>`;
      chat.lastDay = day;
    }
    html += bubbleHtml(m);
    chat.lastId = Math.max(chat.lastId, m.id);
  }
  if (html) box.insertAdjacentHTML('beforeend', html);
  // live ✓✓ ticks, errors, and photos / voice notes that finished downloading
  for (const m of r.recent || []) {
    const el = box.querySelector(`.bubble[data-id="${m.id}"]`);
    if (el && el.dataset.sig !== sig(m) && !(activeVp && el.contains(activeVp))) el.outerHTML = bubbleHtml(m);
  }
  if (html && atBottom)
    requestAnimationFrame(() => {
      box.scrollTop = box.scrollHeight;
    });
  renderChatHead(r.contact);
}

function renderChatHead(c) {
  const changed = JSON.stringify(c) !== JSON.stringify(chat.contact);
  chat.contact = c;
  if (!changed) return;
  $('#chatHead').innerHTML = `
    <button class="icon-btn phone-only" id="backBtn" aria-label="Back">${ic('back')}</button>
    <button type="button" class="who-btn" id="whoBtn" title="Show profile">${avatar(c, 'sm')}
    <div class="who"><b class="truncate">${esc(displayName(c))}</b><span>+${esc(c.wa_id)}${c.window_open ? '' : ' · <span style="color:var(--amber)">24h window closed</span>'}</span></div></button>
    <div class="actions">
      ${c.opted_out ? `<span class="pill red hide-sm">Opted out</span>` : ''}
      <button class="btn sm ${c.bot_paused ? 'primary' : ''}" id="botToggle" title="${c.bot_paused ? 'Let the bot reply again' : 'Pause the bot and reply yourself'}">${c.bot_paused ? ic('bot', 'sm') + '<span class="hide-sm">Resume bot</span>' : ic('headset', 'sm') + '<span class="hide-sm">Take over</span>'}</button>
      <button class="icon-btn ${panelOpen() ? 'on' : ''}" id="infoBtn" title="Show / hide profile">${ic('panel')}</button>
    </div>`;
  $('#backBtn').onclick = () => {
    stopRecording(true);
    $('#inbox').classList.remove('chat-open');
    $('#app').classList.remove('in-chat');
    chat.id = null;
    remember('chat', null);
    loadConvs(true);
  };
  $('#botToggle').onclick = () =>
    updateContact(
      { id: c.id, bot_paused: c.bot_paused ? 0 : 1 },
      c.bot_paused ? 'Bot is replying again' : "Bot paused — you're handling this chat",
    );
  $('#infoBtn').onclick = $('#whoBtn').onclick = () => toggleProfile(c);
  $('#windowBar').innerHTML = c.window_open
    ? ''
    : `<div class="window-closed">${ic('clock')}<span class="grow">It's been over 24 hours since this customer wrote. WhatsApp only allows an <b>approved template</b> now — their reply reopens the chat.</span><button class="btn sm primary" id="tplBtn">Send template</button></div>`;
  if (!c.window_open) $('#tplBtn').onclick = () => templateModal(c);
  $('#composer').classList.toggle('hidden', !c.window_open);
  renderPanel(c);
}

// Profile panel: closed by default, opens from the panel button or by tapping the name; remembered per device
function panelOpen() {
  try {
    return localStorage.getItem('wacrm-panel') === '1';
  } catch {
    return false;
  }
}
function toggleProfile(c) {
  if (isPhone()) {
    const s = modal({ title: 'Profile', body: '<div id="panelM"></div>' });
    renderPanel(c, $('#panelM', s));
    return;
  }
  const open = $('#inbox').classList.toggle('no-panel') === false;
  try {
    localStorage.setItem('wacrm-panel', open ? '1' : '0');
  } catch {
    /* */
  }
  $('#infoBtn').classList.toggle('on', open);
}

function renderPanel(c, target) {
  const p = target || $('#panel');
  if (!p) return;
  p.innerHTML = `
    ${target ? '' : `<button type="button" class="icon-btn sm panel-x" id="panelX" title="Hide profile">${ic('x', 'sm')}</button>`}
    <div class="head">${avatar(c, 'lg')}<b>${esc(displayName(c))}</b><span>+${esc(c.wa_id)}</span>
      <div class="quick">${stagePill(c.stage)}${c.bot_paused ? `<span class="pill amber">${ic('headset')}You're handling</span>` : `<span class="pill">${ic('bot')}Bot on</span>`}</div></div>
    <form id="contactForm">
      <label class="field"><span>Name</span><input name="name" value="${esc(c.name || '')}" placeholder="${esc(c.profile_name || 'Customer name')}"></label>
      <label class="field"><span>Stage</span><select name="stage">${STAGES.map((s) => `<option ${s === c.stage ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      ${
        teamList.length > 1
          ? `<label class="field"><span>Assigned to</span><select name="assigned_to"><option value="">Nobody yet</option>${teamList
              .map(
                (m) =>
                  `<option value="${m.id}" ${m.id === c.assigned_to ? 'selected' : ''}>${esc(m.name || m.username)}${m.id === me.id ? ' (you)' : ''}</option>`,
              )
              .join('')}</select>${hint('Who handles this customer. Agents can filter “Mine”.')}</label>`
          : ''
      }
      <label class="field"><span>Tags <em>comma separated</em></span><input name="tags" value="${esc(c.tags || '')}" placeholder="e.g. wholesale, kochi">${hint('Labels to group customers. Separate with commas.')}</label>
      <label class="field"><span>Notes</span><textarea name="notes" rows="4" placeholder="Anything to remember…">${esc(c.notes || '')}</textarea></label>
      <label class="switch"><input type="checkbox" name="bot_paused" ${c.bot_paused ? 'checked' : ''}><span>Pause bot<small>You reply to this customer yourself</small></span></label>
      <label class="switch"><input type="checkbox" name="opted_out" ${c.opted_out ? 'checked' : ''}><span>Opted out<small>No automatic messages</small></span></label>
      <button class="btn primary block" style="margin-top:20px">Save contact</button>
      <button type="button" class="btn block" id="wfContact" style="margin-top:8px">${ic('flow', 'sm')} Workflows</button>
    </form>
    <p class="muted small" style="margin-top:14px;text-align:center">Customer since ${c.created_at ? new Date(c.created_at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</p>`;
  const x = $('#panelX', p);
  if (x) x.onclick = () => toggleProfile(c);
  $('#wfContact', p).onclick = () => wfForContact(c);
  $('#contactForm', p).onsubmit = (e) => {
    e.preventDefault();
    const f = new FormData(e.target);
    if (target) closeModal();
    updateContact(
      {
        id: c.id,
        name: f.get('name'),
        stage: f.get('stage'),
        tags: f.get('tags'),
        notes: f.get('notes'),
        bot_paused: f.get('bot_paused') ? 1 : 0,
        opted_out: f.get('opted_out') ? 1 : 0,
        ...(f.has('assigned_to') ? { assigned_to: f.get('assigned_to') || null } : {}),
      },
      'Contact saved',
    );
  };
}

async function updateContact(body, msg) {
  try {
    await api('contact_update', { body });
    toast(msg || 'Saved');
    chat.contact = null;
    if (chat.id) await loadMessages();
    loadConvs(true);
  } catch (e) {
    fail(e);
  }
}

async function sendMessage() {
  const input = $('#msgInput');
  const text = input.value.trim();
  if (!text && !chat.file) return;
  const btn = $('#sendBtn');
  btn.disabled = true;
  try {
    if (chat.file) {
      const f = chat.file;
      toast('Uploading…');
      const file = await upload(f);
      await api('send', { body: { contact_id: chat.id, text, file, filename: f.name } });
      chat.file = null;
      $('#fileInput').value = '';
      renderAttach();
    } else {
      await api('send', { body: { contact_id: chat.id, text } });
    }
    input.value = '';
    input.style.height = 'auto';
    input.dispatchEvent(new Event('input'));
    await loadMessages();
    loadConvs(true);
  } catch (e) {
    fail(e);
    await loadMessages().catch(() => {});
  }
  btn.disabled = false;
  if (!isPhone()) input.focus();
}

function productPicker() {
  const list = products.filter((p) => p.active);
  if (!list.length) return toast('Add products first on the Products page', true);
  const s = modal({
    title: 'Send a product',
    body: `<p class="muted" style="margin-top:6px">Sends the photo with details, then the video, voice note and brochure, then order buttons.</p>
    ${list
      .map(
        (
          p,
        ) => `<div class="pick" data-id="${p.id}"><div class="thumb" style="${p.image_file ? `background-image:url('${media(p.image_file)}')` : ''}">${p.image_file ? '' : ic('bag')}</div>
      <div class="grow"><b>${esc(p.name)}</b><div class="muted small">${esc(p.price || '')}${p.audio_file ? ' · voice note' : ''}</div></div>${ic('send', 'sm')}</div>`,
      )
      .join('')}`,
  });
  $$('.pick', s).forEach(
    (el) =>
      (el.onclick = async () => {
        closeModal();
        toast('Sending product…');
        try {
          await api('send_product', { body: { contact_id: chat.id, product_id: Number(el.dataset.id) } });
          await loadMessages();
        } catch (e) {
          fail(e);
        }
      }),
  );
}

// ---------- templates (needed to start chats / after 24h) ----------
let templateCache = null;
async function templateModal(contact) {
  const s = modal({
    title: contact ? 'Send a template' : 'New chat',
    body: `<p class="muted" style="margin-top:6px">WhatsApp only lets businesses start a chat, or write after 24 hours, with a Meta-approved template.</p>
      ${contact ? '' : `<div class="grid2"><label class="field"><span>Phone with country code</span><input id="tPhone" inputmode="tel" placeholder="Country code + number, digits only"></label><label class="field"><span>Name <em>optional</em></span><input id="tName"></label></div>`}
      <label class="field"><span>Template</span><select id="tSel"><option>Loading…</option></select></label>
      <div id="tBody" class="note hidden"></div><div id="tParams"></div><p class="err" id="tErr"></p>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="tSend" disabled>${ic('send', 'sm')} Send</button>`,
  });
  try {
    if (!templateCache) templateCache = (await api('templates')).templates.filter((t) => t.status === 'APPROVED');
  } catch (e) {
    $('#tErr', s).textContent = e.message;
    $('#tSel', s).innerHTML = '<option>Could not load templates</option>';
    return;
  }
  if (!templateCache.length) {
    $('#tSel', s).innerHTML = '<option>No approved templates yet</option>';
    return;
  }
  $('#tSel', s).innerHTML = templateCache
    .map((t, i) => `<option value="${i}">${esc(t.name)} · ${esc(t.language)}</option>`)
    .join('');
  const pick = () => {
    const t = templateCache[$('#tSel', s).value];
    const body = (t.components || []).find((c) => c.type === 'BODY') || { text: '' };
    const n = new Set(body.text.match(/\{\{\d+\}\}/g) || []).size;
    $('#tBody', s).classList.remove('hidden');
    $('#tBody', s).innerHTML = `${ic('template')}<span>${esc(body.text)}</span>`;
    $('#tParams', s).innerHTML = Array.from(
      { length: n },
      (_, i) => `<label class="field"><span>Value for {{${i + 1}}}</span><input class="tParam"></label>`,
    ).join('');
    $('#tSend', s).disabled = false;
  };
  $('#tSel', s).onchange = pick;
  pick();
  $('#tSend', s).onclick = async () => {
    const t = templateCache[$('#tSel', s).value];
    const body = { name: t.name, language: t.language, params: $$('.tParam', s).map((i) => i.value) };
    if (contact) body.contact_id = contact.id;
    else {
      body.phone = $('#tPhone', s).value;
      body.contact_name = $('#tName', s).value;
    }
    $('#tSend', s).disabled = true;
    try {
      const r = await api('send_template', { body });
      closeModal();
      toast('Template sent');
      chat.id = r.contact_id;
      if (current !== 'inbox') go('inbox');
      else {
        await loadConvs();
        openChat(r.contact_id);
      }
    } catch (e) {
      $('#tErr', s).textContent = e.message;
      $('#tSend', s).disabled = false;
    }
  };
}
