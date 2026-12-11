/* WhatsApp CRM dashboard — plain JavaScript, no frameworks, no build step, no internet needed. */
(() => {
  'use strict';

  // ======================================================================
  // Helpers
  // ======================================================================
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // WhatsApp-style formatting: *bold* _italic_ ~strike~ ```mono```
  const wfmt = (t) => esc(t)
    .replace(/```([\s\S]+?)```/g, '<code>$1</code>')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,!?:])/g, '$1<b>$2</b>')
    .replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,!?:])/g, '$1<i>$2</i>')
    .replace(/(^|[\s(])~([^~\n]+)~(?=$|[\s).,!?:])/g, '$1<s>$2</s>');
  const ic = (name, cls = '') => `<svg class="i ${cls}"><use href="#i-${name}"/></svg>`;
  const media = (f) => (window.DEMO_MEDIA ? window.DEMO_MEDIA(f) : '/media/' + encodeURIComponent(f));
  const STAGES = ['new', 'interested', 'hot lead', 'customer', 'lost'];
  const isPhone = () => matchMedia('(max-width: 900px)').matches;

  function hue(s) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }
  const displayName = (c) => c.name || c.profile_name || '+' + c.wa_id;
  const initials = (c) => {
    const n = (c.name || c.profile_name || '').trim();
    return n ? n.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase() : ic('user', 'sm');
  };
  const avatar = (c, cls = '') => `<div class="avatar ${cls}" style="--h:${hue(c.wa_id || c.username || '')}">${initials(c)}</div>`;
  const stagePill = (s) => `<span class="pill ${({ 'hot lead': 'red', interested: 'amber', lost: 'gray', new: 'blue' })[s] || ''}">${s === 'hot lead' ? ic('flame') : ''}${esc(s || 'new')}</span>`;

  function fmtTime(iso) {
    if (!iso) return '';
    const d = new Date(iso), now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
  }
  function fmtDay(iso) {
    const d = new Date(iso), now = new Date();
    if (d.toDateString() === now.toDateString()) return 'Today';
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  }
  const mmss = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

  // ---------------- API ----------------
  async function api(action, { body, query, raw, headers } = {}) {
    if (window.DEMO_API) return window.DEMO_API(action, { body, query, raw }); // live demo: runs in the browser
    const qs = new URLSearchParams(query || {}).toString();
    const opt = { headers: { 'X-Requested-With': 'wacrm', ...(headers || {}) }, credentials: 'same-origin' };
    if (raw !== undefined) { opt.method = 'POST'; opt.body = raw; }
    else if (body !== undefined) { opt.method = 'POST'; opt.headers['Content-Type'] = 'application/json'; opt.body = JSON.stringify(body); }
    let res;
    try { res = await fetch('/api/' + action + (qs ? '?' + qs : ''), opt); }
    catch { throw new Error('Cannot reach the server. Is it running?'); }
    let data = {};
    try { data = await res.json(); } catch { data = { error: 'Server error (' + res.status + ')' }; }
    if (res.status === 401 && !['login', 'me', 'signup'].includes(action)) { showAuth(false); throw new Error('Please log in'); }
    if (!res.ok || data.error) throw new Error(data.error || 'Request failed');
    return data;
  }
  // Upload a file or recording; returns the stored file name
  async function upload(blob, { kind, name, voice } = {}) {
    const query = { name: name || blob.name || 'file' };
    if (kind) query.kind = kind;
    if (voice) query.voice = '1';
    return (await api('upload', { raw: blob, query, headers: { 'Content-Type': 'application/octet-stream' } })).file;
  }

  // ---------------- toasts & dialogs ----------------
  function toast(msg, error = false) {
    const t = document.createElement('div');
    t.className = 'toast' + (error ? ' error' : '');
    t.innerHTML = ic(error ? 'alert' : 'check') + `<span>${esc(msg)}</span>`;
    $('#toasts').append(t);
    setTimeout(() => t.remove(), error ? 6000 : 2600);
  }
  const fail = (e) => toast(e.message || String(e), true);

  let onModalClose = null;
  function modal({ title, body, foot = '', wide = false }) {
    const sheet = $('#sheet');
    sheet.style.maxWidth = wide ? '760px' : '';
    sheet.innerHTML = `${title !== undefined ? `<div class="sheet-head"><h2>${title}</h2><button class="icon-btn" data-close aria-label="Close">${ic('x')}</button></div>` : ''}
      <div class="sheet-body">${body}</div>${foot ? `<div class="sheet-foot">${foot}</div>` : ''}`;
    $('#modal').classList.remove('hidden');
    $$('[data-close]', sheet).forEach((b) => b.onclick = closeModal);
    return sheet;
  }
  function closeModal() {
    $('#modal').classList.add('hidden');
    $('#sheet').innerHTML = '';
    if (onModalClose) { const f = onModalClose; onModalClose = null; f(); }
  }
  $('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').classList.contains('hidden')) closeModal(); });

  function ask(title, text, { ok = 'OK', danger = false } = {}) {
    return new Promise((resolve) => {
      let done = false;
      const s = modal({ title, body: `<p class="muted" style="margin-top:8px">${text}</p>`,
        foot: `<button class="btn" data-close>Cancel</button><button class="btn ${danger ? 'danger solid' : 'primary'}" id="askOk">${ok}</button>` });
      onModalClose = () => { if (!done) resolve(false); };
      $('#askOk', s).onclick = () => { done = true; closeModal(); resolve(true); };
    });
  }
  function askText(title, label, { type = 'text', ok = 'Save' } = {}) {
    return new Promise((resolve) => {
      let done = false;
      const s = modal({ title, body: `<label class="field"><span>${label}</span><input id="askIn" type="${type}"></label>`,
        foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="askOk">${ok}</button>` });
      onModalClose = () => { if (!done) resolve(null); };
      const go = () => { done = true; const v = $('#askIn', s).value; closeModal(); resolve(v); };
      $('#askOk', s).onclick = go;
      $('#askIn', s).onkeydown = (e) => { if (e.key === 'Enter') go(); };
      setTimeout(() => $('#askIn', s).focus(), 50);
    });
  }

  // ======================================================================
  // Voice notes: recorder + player
  // ======================================================================
  const Voice = {
    supported() { return Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); },
    whyNot() {
      if (!window.isSecureContext) return 'The microphone only works on https:// or http://localhost. Open the app that way to record.';
      return 'This browser cannot record audio.';
    },
    pickType() {
      // Ogg/Opus (Firefox) and WebM/Opus (Chrome, Edge) become WhatsApp voice notes; Safari records MP4/AAC
      for (const t of ['audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/webm', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4']) {
        if (MediaRecorder.isTypeSupported(t)) return t;
      }
      return '';
    },
    extFor(type) { return /ogg/.test(type) ? '.ogg' : /webm/.test(type) ? '.webm' : /mp4|aac/.test(type) ? '.m4a' : '.webm'; },

    /** Start recording. onLevel(0..1) is called ~30x/sec for a live meter. */
    async start(onLevel) {
      if (window.DEMO_API) throw new Error('Voice recording works in your own copy of the CRM — the live demo cannot use the microphone. Play the sample voice notes instead.');
      if (!this.supported() || !window.isSecureContext) throw new Error(this.whyNot());
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      } catch (e) {
        throw new Error(e.name === 'NotAllowedError' ? 'Microphone permission was blocked. Allow it in the browser address bar.' : 'No microphone found.');
      }
      const type = this.pickType();
      const rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
      let ctx, raf;
      try {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        const an = ctx.createAnalyser();
        an.fftSize = 512;
        ctx.createMediaStreamSource(stream).connect(an);
        const buf = new Uint8Array(an.fftSize);
        const tick = () => {
          an.getByteTimeDomainData(buf);
          let peak = 0;
          for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
          onLevel && onLevel(Math.min(1, peak / 70));
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch { /* meter is optional */ }
      rec.start(250);
      const started = Date.now();
      const cleanup = () => { cancelAnimationFrame(raf); stream.getTracks().forEach((t) => t.stop()); if (ctx) ctx.close().catch(() => {}); };
      return {
        elapsed: () => (Date.now() - started) / 1000,
        stop: () => new Promise((resolve) => {
          rec.onstop = () => {
            cleanup();
            const t = rec.mimeType || type || 'audio/webm';
            const blob = new Blob(chunks, { type: t });
            resolve({ blob, name: 'voice' + this.extFor(t), seconds: (Date.now() - started) / 1000 });
          };
          rec.state !== 'inactive' ? rec.stop() : rec.onstop();
        }),
        cancel: () => { rec.onstop = null; try { rec.stop(); } catch { /* */ } cleanup(); },
      };
    },
  };

  // Waveform bars (decorative, stable per message)
  function waveBars(seed, n = 34) {
    let x = hue(String(seed)) + 7, out = '';
    for (let i = 0; i < n; i++) {
      x = (x * 9301 + 49297) % 233280;
      const r = x / 233280;
      const env = Math.sin((i / (n - 1)) * Math.PI) * 0.55 + 0.45;
      out += `<i style="height:${Math.round(18 + r * 70 * env)}%"></i>`;
    }
    return out;
  }
  function voicePlayer(src, seed, { mic = false } = {}) {
    const bars = waveBars(seed);
    return `<div class="vp" data-src="${esc(src)}">
      <button class="vp-btn" type="button" aria-label="Play">${ic('play')}</button>
      <div class="vp-main">
        <div class="vp-wave"><div class="vp-bars">${bars}</div><div class="vp-fill"><div class="vp-bars">${bars}</div></div></div>
        <div class="vp-row"><span class="vp-time">0:00</span><button class="vp-speed" type="button">1×</button></div>
      </div>
      ${mic ? `<div class="vp-mic">${ic('mic', 'sm')}</div>` : ''}
    </div>`;
  }
  // One shared <audio> element drives every player on the page
  const audio = new Audio();
  audio.preload = 'metadata';
  let activeVp = null;
  function vpUi(vp, playing) {
    if (!vp) return;
    $('.vp-btn', vp).innerHTML = ic(playing ? 'pause' : 'play');
  }
  function vpProgress() {
    if (!activeVp || !activeVp.isConnected) return;
    const d = isFinite(audio.duration) ? audio.duration : 0;
    const p = d ? audio.currentTime / d : 0;
    const wave = $('.vp-wave', activeVp);
    const fill = $('.vp-fill', activeVp);
    fill.style.width = p * 100 + '%';
    $('.vp-bars', fill).style.setProperty('--w', wave.clientWidth + 'px');
    $('.vp-time', activeVp).textContent = audio.paused && !audio.currentTime ? mmss(d) : mmss(audio.currentTime);
  }
  audio.addEventListener('timeupdate', vpProgress);
  audio.addEventListener('loadedmetadata', vpProgress);
  audio.addEventListener('ended', () => { vpUi(activeVp, false); audio.currentTime = 0; vpProgress(); });
  audio.addEventListener('pause', () => vpUi(activeVp, false));
  audio.addEventListener('play', () => vpUi(activeVp, true));
  document.addEventListener('click', (e) => {
    const vp = e.target.closest('.vp');
    if (!vp) return;
    if (e.target.closest('.vp-speed')) {
      const b = e.target.closest('.vp-speed');
      const next = { '1×': '1.5×', '1.5×': '2×', '2×': '1×' }[b.textContent] || '1×';
      b.textContent = next;
      if (activeVp === vp) audio.playbackRate = parseFloat(next);
      return;
    }
    const seek = e.target.closest('.vp-wave');
    if (activeVp !== vp) {
      if (activeVp) { vpUi(activeVp, false); $('.vp-fill', activeVp).style.width = '0'; }
      activeVp = vp;
      audio.src = vp.dataset.src;
      audio.playbackRate = parseFloat($('.vp-speed', vp).textContent) || 1;
    }
    if (seek) {
      const r = seek.getBoundingClientRect();
      const go = () => { if (isFinite(audio.duration)) audio.currentTime = ((e.clientX - r.left) / r.width) * audio.duration; };
      if (audio.readyState >= 1) go(); else audio.addEventListener('loadedmetadata', go, { once: true });
      if (audio.paused) audio.play().catch(fail);
      return;
    }
    if (audio.paused) audio.play().catch(() => toast('Could not play this audio in this browser', true));
    else audio.pause();
  });

  /** Small "record or upload a voice note" control used in product & flow forms. */
  function voiceInput(el, { file, onChange, compact = false }) {
    let rec = null, timer = null;
    const render = () => {
      if (rec) {
        el.innerHTML = `<div class="rec-inline"><span class="rec-dot"></span><b class="rec-time">0:00</b><span class="grow muted small">Recording…</span>
          <button type="button" class="icon-btn sm" data-a="cancel" title="Discard">${ic('trash', 'sm')}</button>
          <button type="button" class="btn sm primary" data-a="stop">${ic('stop', 'sm')} Stop</button></div>`;
      } else if (file) {
        el.innerHTML = `${voicePlayer(media(file), file)}<div class="bar">
          <button type="button" class="btn sm" data-a="rec">${ic('mic', 'sm')} Re-record</button>
          <label class="btn sm">${ic('upload', 'sm')} Replace<input type="file" hidden accept="audio/*,.mp3,.m4a,.ogg,.opus,.aac,.amr"></label>
          <button type="button" class="btn sm danger" data-a="remove">${ic('trash', 'sm')}</button></div>`;
      } else {
        el.innerHTML = `<div class="bar" style="margin-top:0">
          <button type="button" class="btn sm ${compact ? '' : 'primary'}" data-a="rec">${ic('mic', 'sm')} ${compact ? 'Add voice reply' : 'Record voice note'}</button>
          <label class="btn sm">${ic('upload', 'sm')} Upload audio<input type="file" hidden accept="audio/*,.mp3,.m4a,.ogg,.opus,.aac,.amr"></label></div>`;
      }
      $$('[data-a]', el).forEach((b) => b.onclick = act);
      const inp = $('input[type=file]', el);
      if (inp) inp.onchange = async () => {
        if (!inp.files[0]) return;
        toast('Uploading…');
        try { file = await upload(inp.files[0], { kind: 'audio' }); onChange(file); render(); } catch (e) { fail(e); }
      };
    };
    async function act(e) {
      const a = e.currentTarget.dataset.a;
      if (a === 'rec') {
        try { rec = await Voice.start(); } catch (err) { return fail(err); }
        render();
        timer = setInterval(() => { const t = $('.rec-time', el); if (t && rec) t.textContent = mmss(rec.elapsed()); }, 250);
      } else if (a === 'cancel') {
        clearInterval(timer); rec.cancel(); rec = null; render();
      } else if (a === 'stop') {
        clearInterval(timer);
        const r = await rec.stop(); rec = null;
        el.innerHTML = '<div class="rec-inline"><span class="spin"></span> Saving voice note…</div>';
        try { file = await upload(r.blob, { kind: 'audio', name: r.name, voice: true }); onChange(file); } catch (err) { fail(err); }
        render();
      } else if (a === 'remove') {
        file = null; onChange(null); render();
      }
    }
    render();
    return { stop: () => { if (rec) { clearInterval(timer); rec.cancel(); rec = null; } } };
  }


  // ======================================================================
  // Answers editor (per product, and business-wide)
  // ======================================================================
  let intentMeta = null;
  async function loadIntents() {
    if (!intentMeta) { const r = await api('faq'); intentMeta = r.intents; }
    return intentMeta;
  }
  const PRODUCT_Q = ['price', 'stock', 'size', 'colour', 'material', 'discount', 'delivery', 'payment', 'returns', 'custom'];
  const BUSINESS_Q = ['delivery', 'payment', 'returns', 'location', 'hours', 'discount', 'custom'];
  const intentLabel = (k) => (k === 'custom' ? 'Custom question' : (intentMeta && intentMeta[k] ? intentMeta[k].label : k));
  const INTENT_ICON = { price: 'tag', stock: 'check', size: 'grid', colour: 'sparkle', material: 'shield', discount: 'flame', media: 'image', order: 'bag',
    delivery: 'send', payment: 'key', returns: 'refresh', location: 'pin', hours: 'clock', custom: 'chat' };

  function answersEditor(el, list, allowed, { placeholderProduct = false } = {}) {
    const ctls = [];
    const draw = () => {
      ctls.forEach((c) => c.stop()); ctls.length = 0;
      const missing = allowed.filter((k) => k !== 'custom' && !list.some((a) => a.intent === k));
      el.innerHTML = list.map((a, i) => `
        <div class="answer" data-i="${i}">
          <div class="ahead"><span class="aico">${ic(INTENT_ICON[a.intent] || 'chat', 'sm')}</span>
            <select data-k="intent" class="grow">${allowed.map((k) => `<option value="${k}" ${k === a.intent ? 'selected' : ''}>${intentLabel(k)}</option>`).join('')}</select>
            <button type="button" class="icon-btn sm" data-rm title="Remove">${ic('trash', 'sm')}</button></div>
          ${a.intent === 'custom'
            ? `<input data-k="words" value="${esc(a.words || '')}" placeholder="Words customers use — comma separated, e.g. blouse, stitching, tailor">`
            : `<div class="hint">${ic('info', 'xs')} Understands: ${esc((intentMeta[a.intent]?.words || []).slice(0, 9).join(', '))}…</div>`}
          <textarea data-k="text" rows="2" placeholder="${placeholderProduct ? 'English reply — e.g. It comes in red, maroon and royal blue 😍' : 'English reply — e.g. We deliver all over India in 3–5 days 🚚'}">${esc(a.text || '')}</textarea>
          <textarea data-k="text_ml" rows="2" lang="ml" class="ml" placeholder="${placeholderProduct ? 'മലയാളം മറുപടി (optional) — ഉദാ: ചുവപ്പ്, മറൂൺ, നീല നിറങ്ങളിൽ ലഭ്യമാണ് 😍' : 'മലയാളം മറുപടി (optional) — ഉദാ: 3–5 ദിവസത്തിനുള്ളിൽ ഡെലിവറി 🚚'}">${esc(a.text_ml || '')}</textarea>
          <div class="vslot"></div>
        </div>`).join('') +
        `<div class="chips wrap" style="margin-top:10px">${missing.map((k) => `<button type="button" class="chip" data-add="${k}">${ic('plus')}${intentLabel(k)}</button>`).join('')}
          <button type="button" class="chip" data-add="custom">${ic('plus')}Custom question</button></div>
         <p class="muted small" style="margin-top:8px">Customers who write in Malayalam get the Malayalam reply (if you add one). Tip: add more versions of a reply on new lines separated by <code>---</code> and the bot picks one at random, so it never sounds repetitive.</p>`;
      $$('.answer', el).forEach((row) => {
        const a = list[Number(row.dataset.i)];
        $$('[data-k]', row).forEach((inp) => inp.oninput = inp.onchange = () => { a[inp.dataset.k] = inp.value; if (inp.dataset.k === 'intent') draw(); });
        $('[data-rm]', row).onclick = () => { list.splice(Number(row.dataset.i), 1); draw(); };
        ctls.push(voiceInput($('.vslot', row), { file: a.voice, onChange: (f) => { a.voice = f; }, compact: true }));
      });
      $$('[data-add]', el).forEach((b) => b.onclick = () => { list.push({ intent: b.dataset.add, text: '', words: '', voice: null }); draw(); setTimeout(() => { const t = $$('.answer textarea', el).pop(); t && t.focus(); }, 30); });
    };
    draw();
    return { stop: () => ctls.forEach((c) => c.stop()) };
  }

  // ======================================================================
  // Test your bot — a pretend WhatsApp chat, nothing is sent
  // ======================================================================
  async function botTester() {
    const s = modal({
      title: `${ic('bot')} Test your bot`,
      body: `<div class="sim">
          <div class="sim-head">${avatar({ wa_id: 'bot', name: meInfo.business_name || 'Bot' }, 'sm')}<div class="grow"><b>${esc(meInfo.business_name || 'Your business')}</b><span id="simStatus">online</span></div>
            <button class="btn sm" id="simReset">${ic('refresh', 'sm')} Restart</button></div>
          <div class="sim-ctx" id="simCtx"></div>
          <div class="msgs sim-msgs" id="simMsgs"><div class="day">Type like a customer would — try “hi”, “saree price?”, “delivery kab tak”</div></div>
          <form class="composer" id="simForm" style="padding-bottom:10px"><div class="comp-box"><textarea id="simIn" rows="1" placeholder="Message as a customer"></textarea></div><button class="send-btn">${ic('send')}</button></form>
        </div>`,
      wide: true,
    });
    const box = $('#simMsgs', s);
    let busy = false, done = 0;
    const speed = 0.35;
    const add = (html) => { box.insertAdjacentHTML('beforeend', html); box.scrollTop = box.scrollHeight; };
    const time = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const bubble = (r) => {
      let inner = '';
      if (r.type === 'text') inner = wfmt(r.text);
      else if (r.type === 'image') inner = `<div class="media"><img src="${media(r.file)}" alt=""></div>${wfmt(r.caption || '')}`;
      else if (r.type === 'audio') inner = voicePlayer(media(r.file), r.file + Math.random());
      else if (r.type === 'video') inner = `<div class="media"><video controls src="${media(r.file)}"></video></div>`;
      else if (r.type === 'document') inner = `<a class="doc" href="${media(r.file)}" target="_blank">${ic('file', 'lg')}<span class="grow">${esc(r.filename || 'Document')}</span></a>`;
      else if (r.type === 'buttons') inner = `${wfmt(r.text)}<div class="sim-btns">${r.buttons.map((b) => `<button type="button" data-btn="${esc(b.id)}" data-t="${esc(b.title)}">${esc(b.title)}</button>`).join('')}</div>`;
      else if (r.type === 'list') inner = `${r.header ? `<b>${esc(r.header)}</b><br>` : ''}${wfmt(r.body)}<div class="sim-btns"><button type="button" data-list>${ic('list', 'sm')} ${esc(r.button || 'View')}</button></div>
          <div class="sim-list hidden">${r.sections.map((sec) => sec.rows.map((row) => `<button type="button" data-btn="${esc(row.id)}" data-t="${esc(row.title)}"><b>${esc(row.title)}</b>${row.description ? `<span>${esc(row.description)}</span>` : ''}</button>`).join('')).join('')}</div>`;
      else inner = `<i>${esc(r.text || r.type)}</i>`;
      return `<div class="bubble in">${inner}<span class="foot">${time()}</span><div class="clear"></div></div>`;
    };
    const showCtx = (c) => {
      if (!c) return;
      $('#simCtx', s).innerHTML = [c.product ? `<span class="pill">${ic('bag')}Talking about: ${esc(c.product)}</span>` : '', c.stage && c.stage !== 'new' ? stagePill(c.stage) : '',
        c.needs_reply ? `<span class="pill amber">${ic('headset')}Flagged for you</span>` : '', c.bot_paused ? `<span class="pill red">Bot paused — a person takes over</span>` : '',
        c.opted_out ? '<span class="pill red">Opted out</span>' : ''].join('');
    };
    let chain = Promise.resolve();
    function send(payload, shown) {
      // show the customer's message right away; replies are processed in order, like real WhatsApp
      add(`<div class="bubble out">${esc(shown)}<span class="foot">${time()} ${ic('check2')}</span><div class="clear"></div></div>`);
      chain = chain.then(() => process(payload)).catch(fail);
    }
    async function process(payload) {
      busy = true;
      let r;
      try { r = await api('simulate', { body: payload }); } catch (e) { busy = false; return fail(e); }
      for (const rep of r.replies) {
        $('#simStatus', s).textContent = rep.type === 'audio' ? 'recording audio…' : 'typing…';
        add('<div class="bubble in typing-b" id="simTyping"><span></span><span></span><span></span></div>');
        await new Promise((res) => setTimeout(res, Math.min(2500, (rep.delay || 800) * speed)));
        $('#simTyping', s)?.remove();
        add(bubble(rep));
      }
      $('#simStatus', s).textContent = 'online';
      if (!r.replies.length) add(`<div class="day">No reply — ${r.contact && r.contact.bot_paused ? 'a person has taken over this chat' : 'the bot stays quiet here'}</div>`);
      showCtx(r.contact);
      busy = false;
      box.dataset.done = ++done;
    }
    box.addEventListener('click', (e) => {
      const l = e.target.closest('[data-list]');
      if (l) { l.closest('.bubble').querySelector('.sim-list').classList.toggle('hidden'); return; }
      const b = e.target.closest('[data-btn]');
      if (b) send({ button: b.dataset.btn, text: b.dataset.t }, b.dataset.t);
    });
    const inp = $('#simIn', s);
    $('#simForm', s).onsubmit = (e) => { e.preventDefault(); const t = inp.value.trim(); if (!t) return; inp.value = ''; send({ text: t }, t); };
    inp.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#simForm', s).requestSubmit(); } };
    $('#simReset', s).onclick = async () => { await api('simulate', { body: { reset: true } }); box.innerHTML = '<div class="day">New conversation</div>'; $('#simCtx', s).innerHTML = ''; };
    await api('simulate', { body: { reset: true } });
    setTimeout(() => inp.focus(), 60);
  }

  window.openBotTester = () => { if (me) botTester(); };

  // ======================================================================
  // Auth
  // ======================================================================
  let me = null, meInfo = {}, signupMode = false;

  function showAuth(forceSignup) {
    if (forceSignup !== undefined) signupMode = forceSignup;
    stopPolling();
    const first = meInfo.needs_setup;
    $('#root').innerHTML = `
      <div class="auth">
        <section class="auth-hero">
          <div class="brand-row"><div class="logo">${ic('logo', 'lg')}</div>WhatsApp CRM</div>
          <div>
            <h1>Turn WhatsApp chats into <em>sales</em> — on autopilot.</h1>
            <p class="lead">Answer every product question instantly with photos, prices and your own recorded voice notes. Step in yourself whenever you want.</p>
            <div class="features">
              <div class="feature"><div class="ico">${ic('bot')}</div><div><b>Smart auto-replies</b><span>Product details, menus and order buttons in seconds.</span></div></div>
              <div class="feature"><div class="ico">${ic('mic')}</div><div><b>Voice notes</b><span>Record once, and the bot sends it to every interested customer.</span></div></div>
              <div class="feature"><div class="ico">${ic('shield')}</div><div><b>Official WhatsApp API</b><span>Built-in limits that keep your business number in good standing.</span></div></div>
            </div>
          </div>
          <div class="auth-foot">${ic('lock', 'sm')} Your data stays on your own server.</div>
        </section>
        <section class="auth-panel">
          <form class="auth-card" id="authForm" autocomplete="on">
            <h2>${first ? 'Create your owner account' : signupMode ? 'Create your account' : 'Welcome back'}</h2>
            <p class="sub">${first ? 'This is the first account on this CRM.' : signupMode ? 'Then connect your WhatsApp number.' : 'Log in to your WhatsApp inbox.'}</p>
            ${signupMode ? `
              <label class="field"><span>Business name</span><input name="business" placeholder="e.g. Sharma Electronics"></label>
              <label class="field"><span>Your name</span><input name="name" autocomplete="name"></label>` : ''}
            <label class="field"><span>Username</span><div class="input-icon">${ic('user', 'sm')}<input name="username" required autocomplete="username" autocapitalize="none" spellcheck="false"></div></label>
            <label class="field"><span>Password</span><div class="input-icon pw-wrap">${ic('lock', 'sm')}<input name="password" type="password" required minlength="6" autocomplete="${signupMode ? 'new-password' : 'current-password'}">
              <button type="button" class="icon-btn" id="pwEye" aria-label="Show password">${ic('eye', 'sm')}</button></div></label>
            <button class="btn primary block" id="authBtn" style="margin-top:22px">${signupMode ? 'Create account' : 'Log in'}</button>
            <p class="err" id="authErr"></p>
            <p class="auth-switch">${first ? '' : signupMode ? 'Already have an account? <button type="button" class="link" id="authToggle">Log in</button>'
              : meInfo.allow_signup ? 'New here? <button type="button" class="link" id="authToggle">Create an account</button>' : ''}</p>
          </form>
        </section>
      </div>`;
    const t = $('#authToggle');
    if (t) t.onclick = () => showAuth(!signupMode);
    $('#pwEye').onclick = () => { const p = $('#authForm [name=password]'); p.type = p.type === 'password' ? 'text' : 'password'; };
    $('#authForm').onsubmit = async (e) => {
      e.preventDefault();
      $('#authErr').textContent = '';
      const btn = $('#authBtn');
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span>';
      try {
        await api(signupMode ? 'signup' : 'login', { body: Object.fromEntries(new FormData(e.target)) });
        await boot(signupMode ? 'connect' : null);
      } catch (err) {
        $('#authErr').textContent = err.message;
        btn.disabled = false; btn.textContent = signupMode ? 'Create account' : 'Log in';
      }
    };
    setTimeout(() => { const u = $('#authForm [name=' + (signupMode ? 'business' : 'username') + ']'); if (u && !isPhone()) u.focus(); }, 50);
  }

  // ======================================================================
  // Shell, navigation, polling
  // ======================================================================
  const NAV = [
    ['inbox', 'chat', 'Inbox', true], ['contacts', 'users', 'Contacts', true], ['products', 'bag', 'Products', true], ['rules', 'zap', 'Automation', true],
    ['templates', 'template', 'Templates'], ['connect', 'plug', 'Connect'], ['options', 'settings', 'Settings'], ['accounts', 'key', 'Accounts', false, true],
  ];
  function renderShell() {
    const owner = me.role === 'owner';
    $('#root').innerHTML = `
      <div class="app" id="app">
        <nav class="nav">
          <div class="logo" title="WhatsApp CRM">${ic('logo', 'lg')}</div>
          ${NAV.filter((n) => !n[4] || owner).map(([v, i, t, main]) => `<a class="nav-item ${main ? '' : 'desk'}" data-view="${v}" title="${t}">${ic(i)}<span>${t}</span>${v === 'inbox' ? '<b class="dot hidden" data-dot="human"></b>' : v === 'connect' ? '<b class="dot hidden" data-dot="connect"></b>' : ''}</a>`).join('')}
          <a class="nav-item mob" id="moreBtn">${ic('more')}<span>More</span><b class="dot hidden" data-dot="connect"></b></a>
          <div class="spacer"></div>
          <a class="nav-item desk" id="logoutBtn" title="Log out">${ic('logout')}<span>Logout</span></a>
        </nav>
        <main class="main" id="view"></main>
      </div>`;
    $$('.nav-item[data-view]').forEach((a) => a.onclick = () => go(a.dataset.view));
    $('#logoutBtn').onclick = logout;
    $('#moreBtn').onclick = () => {
      const items = NAV.filter((n) => !n[3] && (!n[4] || owner));
      const s = modal({ title: 'More', body: `<div class="menu-list" style="padding:4px 0">
        ${items.map(([v, i, t]) => `<button data-go="${v}">${ic(i)}<span class="grow">${v === 'connect' ? (meInfo.connected ? 'WhatsApp number' : 'Connect WhatsApp') : t}</span>${v === 'connect' && !meInfo.connected ? '<span class="pill red">Not connected</span>' : ''}</button>`).join('')}
        <button class="danger" id="mLogout">${ic('logout')}<span>Log out</span></button></div>` });
      $$('[data-go]', s).forEach((b) => b.onclick = () => { closeModal(); go(b.dataset.go); });
      $('#mLogout', s).onclick = () => { closeModal(); logout(); };
    };
    setDots();
  }
  function setDots(human) {
    $$('[data-dot=connect]').forEach((d) => d.classList.toggle('hidden', Boolean(meInfo.connected)));
    if (human !== undefined) $$('[data-dot=human]').forEach((d) => d.classList.toggle('hidden', !human));
  }
  async function logout() {
    await api('logout', { body: {} }).catch(() => {});
    me = null; chat.id = null; audio.pause();
    meInfo = await api('me').catch(() => meInfo);
    showAuth(false);
  }
  async function boot(startView) {
    meInfo = await api('me');
    if (!meInfo.account) return showAuth(meInfo.needs_setup);
    me = meInfo.account;
    document.title = (meInfo.business_name || 'WhatsApp') + ' · CRM';
    renderShell();
    go(startView || location.hash.slice(1) || (meInfo.connected ? 'inbox' : 'connect'));
    startPolling();
  }

  const views = {};
  let current = '';
  function go(view) {
    if (!views[view] || (view === 'accounts' && me.role !== 'owner')) view = 'inbox';
    if (current !== view) { audio.pause(); if (cleanupView) { cleanupView(); cleanupView = null; } }
    current = view;
    if (location.hash.slice(1) !== view) history.replaceState(null, '', '#' + view);
    $$('.nav-item[data-view]').forEach((a) => a.classList.toggle('active', a.dataset.view === view));
    const more = $('#moreBtn');
    if (more) more.classList.toggle('active', !NAV.find((n) => n[0] === view && n[3]));
    $('#app').classList.remove('in-chat');
    views[view]();
  }
  let cleanupView = null;
  window.addEventListener('hashchange', () => { if (me && location.hash.slice(1) !== current) go(location.hash.slice(1)); });

  let pollTimer = null;
  function startPolling() {
    stopPolling();
    pollTimer = setInterval(async () => {
      if (document.hidden || !me) return;
      try {
        if (current === 'inbox') { await loadConvs(true); if (chat.id) await loadMessages(); }
        else { const r = await api('conversations', { query: { filter: 'human' } }); setDots(r.human_waiting); }
      } catch { /* offline for a moment */ }
    }, 3000);
  }
  function stopPolling() { if (pollTimer) clearInterval(pollTimer); pollTimer = null; }

  // page skeleton
  const page = (head, body, narrow = false) => `<div class="page"><div class="page-inner ${narrow ? 'narrow' : ''}">${head}${body}</div></div>`;
  const pageHead = (title, sub, actions = '') => `<div class="page-head"><div class="grow"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${actions}</div>`;
  const loading = () => `<div class="empty"><span class="spin"></span></div>`;

  // ======================================================================
  // INBOX
  // ======================================================================
  const chat = { id: null, lastId: 0, contact: null, filter: 'all', q: '', file: null, lastDay: '', rec: null, recTimer: null };
  let products = [];
  const FILTERS = [['all', 'All', ''], ['unread', 'Unread', ''], ['human', 'Needs you', 'headset'], ['hot', 'Hot leads', 'flame']];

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
    $('#convSearch').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { chat.q = e.target.value; loadConvs(); }, 250); };
    $$('.chip').forEach((c) => c.onclick = () => { chat.filter = c.dataset.f; $$('.chip').forEach((x) => x.classList.toggle('on', x === c)); loadConvs(); });
    $('#newChat').onclick = () => templateModal(null);
    loadConvs();
    api('products').then((r) => { products = r.products; }).catch(() => {});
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
  const cleanPreview = (p) => String(p || '').split('\n')[0].replace(/^(🎤|🎵|📷|🎬|📄|📋|📍)\s*/u, '');

  async function loadConvs(silent) {
    const list = $('#convList');
    if (!list) return;
    try {
      const r = await api('conversations', { query: { q: chat.q, filter: chat.filter } });
      setDots(r.human_waiting);
      if (!r.contacts.length) {
        list.innerHTML = `<div class="empty"><div><div class="bubble-ico">${ic(chat.q || chat.filter !== 'all' ? 'search' : 'chat', 'lg')}</div>
          <p>${chat.q || chat.filter !== 'all' ? 'No chats match.' : meInfo.connected ? 'No chats yet. When a customer messages your WhatsApp number, it shows up here.' : 'Connect your WhatsApp number to start receiving chats.'}</p>
          ${!meInfo.connected ? `<button class="btn primary" style="margin-top:14px" onclick="location.hash='connect'">${ic('plug', 'sm')} Connect WhatsApp</button>` : ''}</div></div>`;
        return;
      }
      const scroll = list.scrollTop;
      list.innerHTML = r.contacts.map((c) => {
        const unread = c.unread && c.id !== chat.id;
        return `<div class="conv ${c.id === chat.id ? 'active' : ''} ${unread ? 'unread' : ''}" data-id="${c.id}">
          ${avatar(c)}
          <div class="meta">
            <div class="top"><span class="name truncate">${esc(displayName(c))}</span><span class="time">${fmtTime(c.last_message_at)}</span></div>
            <div class="prev">${c.bot_paused ? `<span title="You're handling this chat">${ic('headset')}</span>` : ''}${c.stage === 'hot lead' ? `<span style="color:var(--red)">${ic('flame')}</span>` : ''}${previewIcon(c)}<span class="txt">${esc(cleanPreview(c.last_message_preview))}</span>${unread ? `<span class="badge">${c.unread}</span>` : ''}</div>
          </div></div>`;
      }).join('');
      list.scrollTop = scroll;
      $$('.conv', list).forEach((el) => el.onclick = () => openChat(Number(el.dataset.id)));
    } catch (e) { if (!silent) fail(e); }
  }

  async function openChat(id) {
    stopRecording(true);
    Object.assign(chat, { id, lastId: 0, file: null, lastDay: '', contact: null });
    $$('.conv').forEach((el) => el.classList.toggle('active', Number(el.dataset.id) === id));
    const inbox = $('#inbox');
    inbox.classList.remove('no-panel');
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
    $('#fileInput').onchange = (e) => { chat.file = e.target.files[0] || null; renderAttach(); setBtn(); };
    $('#productBtn').onclick = productPicker;
    $('#sendBtn').onclick = () => (input.value.trim() || chat.file ? sendMessage() : startRecording());
    input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !isPhone()) { e.preventDefault(); sendMessage(); } };
    input.oninput = () => { input.style.height = 'auto'; input.style.height = Math.min(160, input.scrollHeight) + 'px'; setBtn(); };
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
    } catch (e) { return fail(e); }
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
    if (discard) { rec.cancel(); renderComposer(); return; }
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
    } catch (e) { fail(e); }
  }

  function renderAttach() {
    const bar = $('#attachBar');
    if (!bar) return;
    if (!chat.file) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    const f = chat.file;
    const kind = f.type.startsWith('image/') ? 'image' : f.type.startsWith('video/') ? 'video' : f.type.startsWith('audio/') ? 'mic' : 'file';
    bar.innerHTML = `${ic(kind)}<div class="grow"><b class="truncate" style="display:block">${esc(f.name)}</b><span class="muted small">${(f.size / 1048576).toFixed(2)} MB · add a caption below</span></div>
      <button class="icon-btn sm" id="rmAttach" title="Remove">${ic('x')}</button>`;
    $('#rmAttach').onclick = () => { chat.file = null; $('#fileInput').value = ''; renderAttach(); $('#msgInput').dispatchEvent(new Event('input')); };
  }

  const sig = (m) => [m.status, m.media_file, m.error].join('|');
  const TICK = { pending: ic('clock'), sent: ic('check'), delivered: ic('check2'), read: `<span class="read">${ic('check2')}</span>`, failed: `<span class="fail">${ic('alert')}</span>` };
  function bubbleHtml(m) {
    const labels = ['📷 Photo', '🎤 Voice note', '🎵 Audio', '🎬 Video', 'Sticker'];
    let text = m.body || '';
    let mediaHtml = '';
    let btns = '';
    const isMedia = ['image', 'sticker', 'audio', 'video', 'document'].includes(m.type);
    if (isMedia) {
      for (const l of labels) { if (text === l) text = ''; else if (text.startsWith(l + ': ')) text = text.slice(l.length + 2); }
      if (m.type === 'image' && text.startsWith('📷 ')) text = text.slice(3);
      if (m.type === 'document' && text.startsWith('📄 ')) text = text.slice(3);
      if (m.type === 'video' && text.startsWith('🎬 ')) text = text.slice(3);
    }
    if (m.media_file) {
      const src = media(m.media_file);
      if (m.type === 'image' || m.type === 'sticker') mediaHtml = `<div class="media"><a href="${src}" target="_blank"><img src="${src}" loading="lazy" alt=""></a></div>`;
      else if (m.type === 'audio') { mediaHtml = voicePlayer(src, m.id, { mic: m.direction === 'in' }); text = ''; }
      else if (m.type === 'video') mediaHtml = `<div class="media"><video controls preload="metadata" src="${src}"></video></div>`;
      else { mediaHtml = `<a class="doc" href="${src}" target="_blank">${ic('file', 'lg')}<span class="grow truncate">${esc(text || 'Document')}</span>${ic('download', 'sm')}</a>`; text = ''; }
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
        btns = `<div class="btns">${last.slice(1, -1).split('] | [').map((b) => `<span>${esc(b)}</span>`).join('')}</div>`;
      }
    }
    const src = m.direction === 'in' ? '' : `<div class="src">${{ bot: ic('bot') + 'Bot', agent: ic('headset') + 'You', phone: ic('phone') + 'From phone' }[m.source] || ''}</div>`;
    const tick = m.direction === 'out' ? (TICK[m.status] || '') : '';
    const err = m.status === 'failed' ? `<div class="error">${ic('alert', 'sm')}<span>Not delivered: ${esc(m.error || 'unknown error')}</span></div>` : '';
    const time = new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `<div class="bubble ${m.direction} ${m.source === 'bot' ? 'bot' : ''}" data-id="${m.id}" data-sig="${esc(sig(m))}">${src}${mediaHtml}${text ? wfmt(text) : ''}${btns}${err}<span class="foot">${time} ${tick}</span><div class="clear"></div></div>`;
  }

  async function loadMessages() {
    const id = chat.id;
    let r;
    try { r = await api('messages', { query: { contact_id: id, after: chat.lastId } }); } catch (e) { return fail(e); }
    if (id !== chat.id) return;
    const box = $('#msgs');
    if (!box) return;
    if (!chat.lastId) box.innerHTML = r.messages.length ? '' : `<div class="empty"><p>No messages yet.</p></div>`;
    const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 120 || !chat.lastId;
    let html = '';
    for (const m of r.messages) {
      const day = new Date(m.created_at).toDateString();
      if (day !== chat.lastDay) { html += `<div class="day">${fmtDay(m.created_at)}</div>`; chat.lastDay = day; }
      html += bubbleHtml(m);
      chat.lastId = Math.max(chat.lastId, m.id);
    }
    if (html) box.insertAdjacentHTML('beforeend', html);
    // live ✓✓ ticks, errors, and photos / voice notes that finished downloading
    for (const m of r.recent || []) {
      const el = box.querySelector(`.bubble[data-id="${m.id}"]`);
      if (el && el.dataset.sig !== sig(m) && !(activeVp && el.contains(activeVp))) el.outerHTML = bubbleHtml(m);
    }
    if (html && atBottom) requestAnimationFrame(() => { box.scrollTop = box.scrollHeight; });
    renderChatHead(r.contact);
  }

  function renderChatHead(c) {
    const changed = JSON.stringify(c) !== JSON.stringify(chat.contact);
    chat.contact = c;
    if (!changed) return;
    $('#chatHead').innerHTML = `
      <button class="icon-btn phone-only" id="backBtn" aria-label="Back">${ic('back')}</button>
      ${avatar(c, 'sm')}
      <div class="who"><b class="truncate">${esc(displayName(c))}</b><span>+${esc(c.wa_id)}${c.window_open ? '' : ' · <span style="color:var(--amber)">24h window closed</span>'}</span></div>
      <div class="actions">
        ${c.opted_out ? `<span class="pill red hide-sm">Opted out</span>` : ''}
        <button class="btn sm ${c.bot_paused ? 'primary' : ''}" id="botToggle" title="${c.bot_paused ? 'Let the bot reply again' : 'Pause the bot and reply yourself'}">${c.bot_paused ? ic('bot', 'sm') + '<span class="hide-sm">Resume bot</span>' : ic('headset', 'sm') + '<span class="hide-sm">Take over</span>'}</button>
        <button class="icon-btn" id="infoBtn" title="Contact details">${ic('info')}</button>
      </div>`;
    $('#backBtn').onclick = () => { stopRecording(true); $('#inbox').classList.remove('chat-open'); $('#app').classList.remove('in-chat'); chat.id = null; loadConvs(true); };
    $('#botToggle').onclick = () => updateContact({ id: c.id, bot_paused: c.bot_paused ? 0 : 1 }, c.bot_paused ? 'Bot is replying again' : "Bot paused — you're handling this chat");
    $('#infoBtn').onclick = () => {
      if (!isPhone()) { $('#inbox').classList.toggle('no-panel'); return; }
      const s = modal({ title: 'Contact', body: '<div id="panelM"></div>' });
      renderPanel(c, $('#panelM', s));
    };
    $('#windowBar').innerHTML = c.window_open ? '' : `<div class="window-closed">${ic('clock')}<span class="grow">It's been over 24 hours since this customer wrote. WhatsApp only allows an <b>approved template</b> now — their reply reopens the chat.</span><button class="btn sm primary" id="tplBtn">Send template</button></div>`;
    if (!c.window_open) $('#tplBtn').onclick = () => templateModal(c);
    $('#composer').classList.toggle('hidden', !c.window_open);
    renderPanel(c);
  }

  function renderPanel(c, target) {
    const p = target || $('#panel');
    if (!p) return;
    p.innerHTML = `
      <div class="head">${avatar(c, 'lg')}<b>${esc(displayName(c))}</b><span>+${esc(c.wa_id)}</span>
        <div class="quick">${stagePill(c.stage)}${c.bot_paused ? `<span class="pill amber">${ic('headset')}You're handling</span>` : `<span class="pill">${ic('bot')}Bot on</span>`}</div></div>
      <form id="contactForm">
        <label class="field"><span>Name</span><input name="name" value="${esc(c.name || '')}" placeholder="${esc(c.profile_name || 'Customer name')}"></label>
        <label class="field"><span>Stage</span><select name="stage">${STAGES.map((s) => `<option ${s === c.stage ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label class="field"><span>Tags <em>comma separated</em></span><input name="tags" value="${esc(c.tags || '')}" placeholder="wholesale, delhi"></label>
        <label class="field"><span>Notes</span><textarea name="notes" rows="4" placeholder="Anything to remember…">${esc(c.notes || '')}</textarea></label>
        <label class="switch"><input type="checkbox" name="bot_paused" ${c.bot_paused ? 'checked' : ''}><span>Pause bot<small>You reply to this customer yourself</small></span></label>
        <label class="switch"><input type="checkbox" name="opted_out" ${c.opted_out ? 'checked' : ''}><span>Opted out<small>No automatic messages</small></span></label>
        <button class="btn primary block" style="margin-top:20px">Save contact</button>
      </form>
      <p class="muted small" style="margin-top:14px;text-align:center">Customer since ${c.created_at ? new Date(c.created_at).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</p>`;
    $('#contactForm', p).onsubmit = (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      if (target) closeModal();
      updateContact({ id: c.id, name: f.get('name'), stage: f.get('stage'), tags: f.get('tags'), notes: f.get('notes'), bot_paused: f.get('bot_paused') ? 1 : 0, opted_out: f.get('opted_out') ? 1 : 0 }, 'Contact saved');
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
        const f = chat.file;
        toast('Uploading…');
        const file = await upload(f);
        await api('send', { body: { contact_id: chat.id, text, file, filename: f.name } });
        chat.file = null; $('#fileInput').value = ''; renderAttach();
      } else {
        await api('send', { body: { contact_id: chat.id, text } });
      }
      input.value = ''; input.style.height = 'auto'; input.dispatchEvent(new Event('input'));
      await loadMessages();
      loadConvs(true);
    } catch (e) { fail(e); await loadMessages().catch(() => {}); }
    btn.disabled = false;
    if (!isPhone()) input.focus();
  }

  function productPicker() {
    const list = products.filter((p) => p.active);
    if (!list.length) return toast('Add products first on the Products page', true);
    const s = modal({ title: 'Send a product', body: `<p class="muted" style="margin-top:6px">Sends the photo with details, then the video, voice note and brochure, then order buttons.</p>
      ${list.map((p) => `<div class="pick" data-id="${p.id}"><div class="thumb" style="${p.image_file ? `background-image:url('${media(p.image_file)}')` : ''}">${p.image_file ? '' : ic('bag')}</div>
        <div class="grow"><b>${esc(p.name)}</b><div class="muted small">${esc(p.price || '')}${p.audio_file ? ' · voice note' : ''}</div></div>${ic('send', 'sm')}</div>`).join('')}` });
    $$('.pick', s).forEach((el) => el.onclick = async () => {
      closeModal();
      toast('Sending product…');
      try { await api('send_product', { body: { contact_id: chat.id, product_id: Number(el.dataset.id) } }); await loadMessages(); } catch (e) { fail(e); }
    });
  }

  // ---------- templates (needed to start chats / after 24h) ----------
  let templateCache = null;
  async function templateModal(contact) {
    const s = modal({
      title: contact ? 'Send a template' : 'New chat',
      body: `<p class="muted" style="margin-top:6px">WhatsApp only lets businesses start a chat, or write after 24 hours, with a Meta-approved template.</p>
        ${contact ? '' : `<div class="grid2"><label class="field"><span>Phone with country code</span><input id="tPhone" inputmode="tel" placeholder="919876543210"></label><label class="field"><span>Name <em>optional</em></span><input id="tName"></label></div>`}
        <label class="field"><span>Template</span><select id="tSel"><option>Loading…</option></select></label>
        <div id="tBody" class="note hidden"></div><div id="tParams"></div><p class="err" id="tErr"></p>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="tSend" disabled>${ic('send', 'sm')} Send</button>`,
    });
    try {
      if (!templateCache) templateCache = (await api('templates')).templates.filter((t) => t.status === 'APPROVED');
    } catch (e) { $('#tErr', s).textContent = e.message; $('#tSel', s).innerHTML = '<option>Could not load templates</option>'; return; }
    if (!templateCache.length) { $('#tSel', s).innerHTML = '<option>No approved templates yet</option>'; return; }
    $('#tSel', s).innerHTML = templateCache.map((t, i) => `<option value="${i}">${esc(t.name)} · ${esc(t.language)}</option>`).join('');
    const pick = () => {
      const t = templateCache[$('#tSel', s).value];
      const body = (t.components || []).find((c) => c.type === 'BODY') || { text: '' };
      const n = new Set(body.text.match(/\{\{\d+\}\}/g) || []).size;
      $('#tBody', s).classList.remove('hidden');
      $('#tBody', s).innerHTML = `${ic('template')}<span>${esc(body.text)}</span>`;
      $('#tParams', s).innerHTML = Array.from({ length: n }, (_, i) => `<label class="field"><span>Value for {{${i + 1}}}</span><input class="tParam"></label>`).join('');
      $('#tSend', s).disabled = false;
    };
    $('#tSel', s).onchange = pick;
    pick();
    $('#tSend', s).onclick = async () => {
      const t = templateCache[$('#tSel', s).value];
      const body = { name: t.name, language: t.language, params: $$('.tParam', s).map((i) => i.value) };
      if (contact) body.contact_id = contact.id; else { body.phone = $('#tPhone', s).value; body.contact_name = $('#tName', s).value; }
      $('#tSend', s).disabled = true;
      try {
        const r = await api('send_template', { body });
        closeModal(); toast('Template sent');
        chat.id = r.contact_id;
        if (current !== 'inbox') go('inbox'); else { await loadConvs(); openChat(r.contact_id); }
      } catch (e) { $('#tErr', s).textContent = e.message; $('#tSend', s).disabled = false; }
    };
  }

  // ======================================================================
  // CONTACTS
  // ======================================================================
  views.contacts = async () => {
    $('#view').innerHTML = page(
      pageHead('Contacts', 'Everyone who has messaged your WhatsApp number.', `<a class="btn" href="${window.DEMO_API ? '#contacts' : '/api/export_contacts'}">${ic('download', 'sm')} Export CSV</a>`),
      `<div class="stats" id="stats"></div>
       <div class="row wrap" style="margin-bottom:14px"><div class="input-icon grow" style="min-width:200px">${ic('search', 'sm')}<input id="cSearch" placeholder="Search name, number, tag or note"></div>
         <select id="cStage" style="width:auto;min-width:160px"><option value="">All stages</option>${STAGES.map((s) => `<option>${s}</option>`).join('')}</select></div>
       <div id="cTable">${loading()}</div>`);
    api('stats').then((s) => {
      const tiles = [['users', 'Contacts', s.contacts, '#e7f7f2', '#00a884'], ['flame', 'Hot leads', s.hot, '#feecec', '#e5484d'],
        ['in', 'Received (24h)', s.in_24h, '#eaf1ff', '#2563eb'], ['bot', 'Bot replies (24h)', s.bot_24h, '#f1eaff', '#7c3aed'], ['alert', 'Failed (24h)', s.failed_24h, '#fff6e6', '#d97706']];
      $('#stats').innerHTML = tiles.map(([i, t, v, bg, fg]) => `<div class="stat"><div class="ico" style="background:color-mix(in srgb, ${fg} 14%, transparent);color:${fg}">${ic(i)}</div><div><b>${v}</b><span>${t}</span></div></div>`).join('');
    }).catch(() => {});
    let all = [];
    const draw = () => {
      const q = $('#cSearch').value.toLowerCase(), st = $('#cStage').value;
      const list = all.filter((c) => (!st || c.stage === st) && (!q || [c.name, c.profile_name, c.wa_id, c.tags, c.notes].join(' ').toLowerCase().includes(q)));
      $('#cTable').innerHTML = list.length ? `<div class="tbl-wrap"><table><thead><tr><th>Contact</th><th class="hide-sm">Stage</th><th class="hide-sm">Tags</th><th class="hide-sm">Last message</th><th></th></tr></thead><tbody>
        ${list.map((c) => `<tr><td><div class="cell-user">${avatar(c, 'sm')}<div class="grow"><b>${esc(displayName(c))}</b> ${c.opted_out ? '<span class="pill red">opted out</span>' : ''}<div class="muted small">+${esc(c.wa_id)}</div></div></div></td>
          <td class="hide-sm">${stagePill(c.stage)}</td><td class="hide-sm muted">${esc(c.tags || '—')}</td><td class="hide-sm muted">${fmtTime(c.last_message_at)}</td>
          <td style="white-space:nowrap;text-align:right"><button class="btn sm" data-open="${c.id}">${ic('chat', 'sm')}<span class="hide-sm">Chat</span></button>
          <button class="icon-btn sm" data-del="${c.id}" title="Delete">${ic('trash', 'sm')}</button></td></tr>`).join('')}</tbody></table></div>`
        : `<div class="card empty"><div><div class="bubble-ico">${ic('users', 'lg')}</div><p>No contacts ${q || st ? 'match' : 'yet'}.</p></div></div>`;
      $$('[data-open]').forEach((b) => b.onclick = () => { chat.id = Number(b.dataset.open); go('inbox'); });
      $$('[data-del]').forEach((b) => b.onclick = async () => {
        if (!await ask('Delete contact?', 'This deletes the contact and the whole chat history. It cannot be undone.', { ok: 'Delete', danger: true })) return;
        try { await api('contact_delete', { body: { id: Number(b.dataset.del) } }); all = all.filter((c) => c.id !== Number(b.dataset.del)); draw(); toast('Contact deleted'); } catch (e) { fail(e); }
      });
    };
    $('#cSearch').oninput = draw; $('#cStage').onchange = draw;
    try { all = (await api('conversations')).contacts; draw(); } catch (e) { fail(e); }
  };

  // ======================================================================
  // PRODUCTS
  // ======================================================================
  views.products = async () => {
    $('#view').innerHTML = page(
      pageHead('Products', 'When a customer asks about a product, the bot replies with its photo, details, video, your voice note and order buttons.', `<button class="btn primary" id="addP">${ic('plus', 'sm')} Add product</button>`),
      `<div class="pgrid" id="plist">${loading()}</div>`);
    $('#addP').onclick = () => productModal({ active: true });
    try {
      products = (await api('products')).products;
      $('#plist').innerHTML = products.map((p) => `
        <div class="pcard">
          <div class="pimg" style="${p.image_file ? `background-image:url('${media(p.image_file)}')` : ''}">${p.image_file ? '' : ic('image', 'xl')}${p.active ? '' : '<span class="pill gray">Hidden</span>'}</div>
          <div class="pbody">
            <div class="pname">${esc(p.name)}</div>
            ${p.price ? `<div class="price">${esc(p.price)}</div>` : ''}
            <div class="kw truncate">${ic('tag', 'xs')} ${esc(p.keywords || 'no keywords')}</div>
            <div class="media-row">${p.audio_file ? `<span class="pill">${ic('mic')}Voice note</span>` : ''}${p.video_file ? `<span class="pill blue">${ic('video')}Video</span>` : ''}${p.document_file ? `<span class="pill amber">${ic('file')}Brochure</span>` : ''}</div>
            ${p.audio_file ? voicePlayer(media(p.audio_file), p.audio_file) : ''}
            <div class="acts"><button class="btn sm grow" data-edit="${p.id}">${ic('edit', 'sm')} Edit</button><button class="icon-btn sm" data-del="${p.id}" title="Delete">${ic('trash', 'sm')}</button></div>
          </div></div>`).join('') + `<button class="add-card" id="addP2"><div>${ic('plus', 'xl')}Add a product</div></button>`;
      $('#addP2').onclick = () => productModal({ active: true });
      $$('[data-edit]').forEach((b) => b.onclick = () => productModal(products.find((p) => p.id === Number(b.dataset.edit))));
      $$('[data-del]').forEach((b) => b.onclick = async () => {
        if (!await ask('Delete product?', 'The bot will stop sending it.', { ok: 'Delete', danger: true })) return;
        try { await api('product_delete', { body: { id: Number(b.dataset.del) } }); views.products(); } catch (e) { fail(e); }
      });
    } catch (e) { fail(e); }
  };

  function productModal(p) {
    const files = { image: p.image_file || null, video: p.video_file || null, document: p.document_file || null, audio: p.audio_file || null };
    const s = modal({
      wide: true,
      title: p.id ? 'Edit product' : 'New product',
      body: `<form id="pForm">
        <div class="grid2">
          <label class="field"><span>Name</span><input name="name" required value="${esc(p.name || '')}" placeholder="Red Silk Saree"></label>
          <label class="field"><span>Price</span><input name="price" value="${esc(p.price || '')}" placeholder="₹2,499"></label>
        </div>
        <label class="field"><span>Description <em>sent as the photo caption</em></span><textarea name="description" rows="3" placeholder="Pure silk · 6.3 m with blouse piece · free delivery">${esc(p.description || '')}</textarea></label>
        <label class="field"><span>Keywords <em>words customers type — comma separated</em></span><input name="keywords" value="${esc(p.keywords || '')}" placeholder="red saree, silk saree, saree price, സാരി"></label>
        <div class="grid2">
          <label class="field"><span>SKU / code <em>optional</em></span><input name="sku" value="${esc(p.sku || '')}"></label>
          <label class="field"><span>Link <em>website or payment</em></span><input name="link" value="${esc(p.link || '')}" placeholder="https://"></label>
        </div>
        <div class="media-tiles">
          <div class="mtile" style="grid-column:1/-1"><div class="t">${ic('mic', 'sm')} Voice note <small>sent with the product details</small></div><div id="vIn"></div></div>
          <div class="mtile" data-kind="image"><div class="t">${ic('image', 'sm')} Photo <small>JPG/PNG · 5 MB</small></div><div class="slot"></div></div>
          <div class="mtile" data-kind="video"><div class="t">${ic('video', 'sm')} Video <small>MP4 · 16 MB</small></div><div class="slot"></div></div>
          <div class="mtile" data-kind="document"><div class="t">${ic('file', 'sm')} Brochure <small>PDF</small></div><div class="slot"></div></div>
          <div class="mtile"><div class="t">${ic('list', 'sm')} Menu</div>
            <label class="field" style="margin-top:0"><span>Position in product list</span><input name="sort" type="number" value="${esc(p.sort || 0)}"></label>
            <label class="switch"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}><span>Show to customers</span></label></div>
        </div>
        <h3 style="margin-top:24px;display:flex;gap:8px;align-items:center">${ic('chat', 'sm')} Answers to customer questions</h3>
        <p class="muted small" style="margin-top:4px">When someone asks about this product, the bot replies with your text and/or voice. Price and availability are answered automatically; anything it doesn't know is flagged for you.</p>
        <div id="ansEd" style="margin-top:8px"></div>
        <p class="err" id="pErr"></p>
      </form>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="pSave">${ic('check', 'sm')} Save product</button>`,
    });
    const vi = voiceInput($('#vIn', s), { file: files.audio, onChange: (f) => { files.audio = f; } });
    const answers = JSON.parse(JSON.stringify(p.answers || []));
    let ae = { stop() {} };
    loadIntents().then(() => { ae = answersEditor($('#ansEd', s), answers, PRODUCT_Q, { placeholderProduct: true }); }).catch(fail);
    onModalClose = () => { vi.stop(); ae.stop(); };
    const accept = { image: 'image/jpeg,image/png', video: 'video/mp4,video/3gpp', document: '.pdf,.doc,.docx,.xls,.xlsx' };
    const drawTile = (tile) => {
      const kind = tile.dataset.kind, f = files[kind], slot = $('.slot', tile);
      slot.innerHTML = `${f ? `<div class="prev">${kind === 'image' ? `<img src="${media(f)}" alt="">` : `<div class="file">${ic(kind === 'video' ? 'video' : 'file', 'sm')}<span class="truncate">${esc(f)}</span></div>`}</div>` : ''}
        <div class="bar"><label class="btn sm">${ic('upload', 'sm')} ${f ? 'Replace' : 'Upload'}<input type="file" hidden accept="${accept[kind]}"></label>${f ? `<button type="button" class="btn sm danger" data-rm>${ic('trash', 'sm')}</button>` : ''}</div>`;
      $('input', slot).onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        slot.innerHTML = '<div class="rec-inline"><span class="spin"></span> Uploading…</div>';
        try { files[kind] = await upload(file, { kind }); } catch (err) { fail(err); }
        drawTile(tile);
      };
      const rm = $('[data-rm]', slot);
      if (rm) rm.onclick = () => { files[kind] = null; drawTile(tile); };
    };
    $$('.mtile[data-kind]', s).forEach(drawTile);
    $('#pSave', s).onclick = async () => {
      const form = $('#pForm', s);
      if (!form.reportValidity()) return;
      const fd = new FormData(form);
      const body = { id: p.id, active: Boolean(fd.get('active')) };
      for (const k of ['name', 'price', 'sku', 'link', 'description', 'keywords', 'sort']) body[k] = fd.get(k);
      for (const k of ['image', 'audio', 'video', 'document']) body[k + '_file'] = files[k];
      body.answers = answers.filter((a) => a.text || a.text_ml || a.voice);
      try { await api('product_save', { body }); closeModal(); toast('Product saved'); views.products(); }
      catch (err) { $('#pErr', s).textContent = err.message; }
    };
  }

  // ======================================================================
  // FLOWS
  // ======================================================================
  const TRIGGERS = {
    contains: 'Message contains any of these words', exact: 'Message is exactly', starts_with: 'Message starts with',
    regex: 'Matches a pattern (regex)', first_message: "Customer's first ever message", button: 'Customer taps a button with ID',
  };
  const ACTIONS = {
    text: ['chat', 'Send text'], audio: ['mic', 'Send voice note'], image: ['image', 'Send photo'], video: ['video', 'Send video'], document: ['file', 'Send document'],
    product: ['bag', 'Send product'], menu: ['list', 'Send product list'], buttons: ['grid', 'Send buttons'], handoff: ['headset', 'Hand over to you'],
    tag: ['tag', 'Add tag'], stage: ['trend', 'Set stage'],
  };

  views.rules = async () => {
    $('#view').innerHTML = page(
      pageHead('Automation', 'How the bot answers customers — like a real person, 24×7.', `<button class="btn" id="testBot">${ic('bot', 'sm')} Test your bot</button><button class="btn primary" id="addR">${ic('plus', 'sm')} New rule</button>`),
      `<div class="card" style="margin-bottom:24px"><div class="card-head"><div class="ico">${ic('chat')}</div><div class="grow"><h3>Business answers</h3><p class="muted small">Delivery, payment, returns, address, timings — or any question you add. Product-specific answers live on each product.</p></div></div>
        <div id="faqEd">${loading()}</div><div class="row" style="margin-top:14px"><button class="btn primary" id="faqSave">${ic('check', 'sm')} Save answers</button></div></div>
       <h3 style="margin:0 0 12px">Custom rules <span class="muted small" style="font-weight:400">run first, top to bottom</span></h3>
       <div id="rlist">${loading()}</div>
       <div class="card" style="margin-top:24px"><div class="card-head"><div class="ico">${ic('sparkle')}</div><div><h3>Built-in flow</h3><p class="muted small">Always on, after your rules</p></div></div>
        <div class="flow">
          ${[['Understands the question', 'Finds the product (even with typos) and what is asked — price, size, colour, stock, delivery, payment… in English or Hinglish.'],
            ['Remembers the product', '“What colours?” after “saree price?” is answered about the saree. If unsure, it asks which product.'],
            ['Answers like a person', 'Shows “typing…”, waits a natural moment, varies its wording, greets by time of day, replies with your text or voice note.'],
            ['Product mentioned', 'Photo + details → video → voice note → brochure → Order / More / Agent buttons.'],
            ['Doesn\'t know?', 'Says it will check, and flags the chat under “Needs you” so you can answer.'],
            ['Always safe', 'STOP/START opt-out, pauses when you take over, never spams, and is honest if asked “are you a bot?”.']]
            .map(([b, t], i) => `<div class="flow-step"><span class="n">${i + 1}</span><div><b>${b}</b><span>${t}</span></div></div>`).join('')}
        </div>
        <div class="note">${ic('info', 'sm')}<span>“Order now” marks the customer as a <b>hot lead</b>, tags the product, and hands the chat to you. Edit all the texts in Settings.</span></div>
       </div>`);
    $('#addR').onclick = () => ruleModal({ trigger_type: 'contains', actions: [{ type: 'text', text: '' }], priority: 100, active: true });
    $('#testBot').onclick = botTester;
    Promise.all([loadIntents(), api('faq')]).then(([, r]) => {
      const faq = r.faq || [];
      if (!faq.length) faq.push({ intent: 'delivery', text: '', text_ml: '', voice: null }, { intent: 'payment', text: '', text_ml: '', voice: null });
      const ed = answersEditor($('#faqEd'), faq, BUSINESS_Q);
      cleanupView = () => ed.stop();
      $('#faqSave').onclick = async () => {
        try { await api('faq_save', { body: { faq: faq.filter((a) => a.text || a.text_ml || a.voice) } }); toast('Answers saved'); } catch (e) { fail(e); }
      };
    }).catch(fail);
    try {
      if (!products.length) products = (await api('products')).products;
      const rules = (await api('rules')).rules.sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100) || a.id - b.id);
      $('#rlist').innerHTML = rules.length ? rules.map((r) => `
        <div class="rule ${r.active ? '' : 'off'}">
          <div class="ico">${ic('zap')}</div>
          <div class="grow"><b>${esc(r.name)}</b> ${r.active ? '' : '<span class="pill gray">Off</span>'}
            <div class="when">When ${esc(TRIGGERS[r.trigger_type].toLowerCase())}${r.trigger_value && r.trigger_type !== 'first_message' ? ` <b>“${esc(r.trigger_value)}”</b>` : ''}</div>
            <div class="then">${(r.actions || []).map((a) => `<span class="pill gray">${ic((ACTIONS[a.type] || ['zap'])[0])}${esc((ACTIONS[a.type] || [0, a.type])[1])}</span>`).join('')}</div></div>
          <button class="btn sm" data-edit="${r.id}">${ic('edit', 'sm')}<span class="hide-sm">Edit</span></button>
          <button class="icon-btn sm" data-del="${r.id}" title="Delete">${ic('trash', 'sm')}</button>
        </div>`).join('')
        : `<div class="card empty"><div><div class="bubble-ico">${ic('zap', 'lg')}</div><h2>No custom rules yet</h2><p>Example: when a message contains “price, rate, cost”, send your price list PDF and a voice note.</p></div></div>`;
      $$('[data-edit]').forEach((b) => b.onclick = () => ruleModal(rules.find((r) => r.id === Number(b.dataset.edit))));
      $$('[data-del]').forEach((b) => b.onclick = async () => {
        if (!await ask('Delete rule?', 'This automation will stop running.', { ok: 'Delete', danger: true })) return;
        try { await api('rule_delete', { body: { id: Number(b.dataset.del) } }); views.rules(); } catch (e) { fail(e); }
      });
    } catch (e) { fail(e); }
  };

  function ruleModal(rule) {
    const actions = JSON.parse(JSON.stringify(rule.actions || []));
    const voiceCtl = [];
    const s = modal({
      wide: true,
      title: rule.id ? 'Edit rule' : 'New rule',
      body: `<label class="field"><span>Rule name</span><input id="rName" value="${esc(rule.name || '')}" placeholder="e.g. Price enquiry"></label>
        <div class="grid2">
          <label class="field"><span>When</span><select id="rType">${Object.entries(TRIGGERS).map(([k, v]) => `<option value="${k}" ${k === rule.trigger_type ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
          <label class="field" id="rValWrap"><span>Words / value</span><input id="rVal" value="${esc(rule.trigger_value || '')}" placeholder="price, rate, cost"></label>
        </div>
        <h3 style="margin-top:22px">Then do this, in order</h3>
        <div id="acts"></div>
        <div class="row wrap" style="margin-top:12px"><select id="newAct" style="width:auto;flex:1;min-width:200px">${Object.entries(ACTIONS).map(([k, [, t]]) => `<option value="${k}">${t}</option>`).join('')}</select>
          <button class="btn" id="addAct">${ic('plus', 'sm')} Add step</button></div>
        <div class="grid2">
          <label class="field"><span>Priority <em>lower runs first</em></span><input id="rPri" type="number" value="${esc(rule.priority ?? 100)}"></label>
          <label class="switch" style="margin-top:38px"><input type="checkbox" id="rActive" ${rule.active ? 'checked' : ''}><span>Rule is on</span></label>
        </div>
        <div class="note">${ic('info', 'sm')}<span>Use {{name}} for the customer's name and {{business}} for your business name. A tapped button's title also counts as a typed message.</span></div>
        <p class="err" id="rErr"></p>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="rSave">${ic('check', 'sm')} Save rule</button>`,
    });
    onModalClose = () => voiceCtl.forEach((v) => v.stop());
    const syncTrigger = () => $('#rValWrap', s).classList.toggle('hidden', $('#rType', s).value === 'first_message');
    $('#rType', s).onchange = syncTrigger; syncTrigger();
    const accept = { image: 'image/jpeg,image/png', video: 'video/mp4,video/3gpp', document: '.pdf,.doc,.docx,.xls,.xlsx,.txt' };

    const draw = () => {
      voiceCtl.forEach((v) => v.stop()); voiceCtl.length = 0;
      $('#acts', s).innerHTML = actions.map((a, i) => {
        const [icon, label] = ACTIONS[a.type] || ['zap', a.type];
        let f = '';
        if (a.type === 'text' || a.type === 'handoff') f = `<textarea data-k="text" rows="3" placeholder="${a.type === 'handoff' ? 'Message before handing over (optional)' : 'Message text'}">${esc(a.text || '')}</textarea>`;
        if (a.type === 'audio') f = '<div class="mtile" style="padding:8px"><div class="vslot"></div></div>';
        if (['image', 'video', 'document'].includes(a.type)) {
          f = `${a.file ? `<div class="row" style="margin-bottom:8px">${a.type === 'image' ? `<img src="${media(a.file)}" style="height:56px;border-radius:8px">` : ''}<span class="muted small truncate">${esc(a.filename || a.file)}</span></div>` : ''}
            <label class="btn sm">${ic('upload', 'sm')} ${a.file ? 'Replace' : 'Upload'}<input type="file" hidden data-up="${a.type}" accept="${accept[a.type]}"></label>
            <input data-k="caption" placeholder="Caption (optional)" value="${esc(a.caption || '')}" style="margin-top:8px">`;
        }
        if (a.type === 'product') f = `<select data-k="product_id"><option value="">Choose a product…</option>${products.map((p) => `<option value="${p.id}" ${+a.product_id === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
        if (a.type === 'buttons') {
          const b = a.buttons || [{}, {}, {}];
          f = `<textarea data-k="text" rows="2" placeholder="Message text">${esc(a.text || '')}</textarea>
            ${[0, 1, 2].map((j) => `<div class="row" style="margin-top:8px"><input data-b="${j}" data-bk="title" maxlength="20" placeholder="Button ${j + 1} (max 20 letters)" value="${esc((b[j] || {}).title || '')}"><input data-b="${j}" data-bk="id" placeholder="ID (optional)" value="${esc((b[j] || {}).id || '')}"></div>`).join('')}`;
        }
        if (a.type === 'tag') f = `<input data-k="value" placeholder="e.g. wholesale" value="${esc(a.value || '')}">`;
        if (a.type === 'stage') f = `<select data-k="value"><option value="">Choose…</option>${STAGES.map((x) => `<option ${x === a.value ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
        if (a.type === 'menu') f = '<span class="muted small">Sends the tappable list of all products shown to customers.</span>';
        return `<div class="action" data-i="${i}"><div class="ahead"><span class="num">${i + 1}</span>${ic(icon, 'sm')}<span class="grow">${label}</span>
          <button type="button" class="icon-btn sm" data-mv="-1" ${i === 0 ? 'disabled' : ''} title="Move up">${ic('up', 'sm')}</button>
          <button type="button" class="icon-btn sm" data-mv="1" ${i === actions.length - 1 ? 'disabled' : ''} title="Move down">${ic('down', 'sm')}</button>
          <button type="button" class="icon-btn sm" data-rm title="Remove">${ic('x', 'sm')}</button></div>${f}</div>`;
      }).join('') || '<p class="muted">No steps yet — add one below.</p>';
      $$('.action', s).forEach((el) => {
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
          try { a.file = await upload(inp.files[0], { kind: inp.dataset.up }); a.filename = inp.files[0].name; draw(); } catch (e) { fail(e); }
        });
        const vs = $('.vslot', el);
        if (vs) voiceCtl.push(voiceInput(vs, { file: a.file, onChange: (f) => { a.file = f; } }));
        $('[data-rm]', el).onclick = () => { actions.splice(i, 1); draw(); };
        $$('[data-mv]', el).forEach((b) => b.onclick = () => { const j = i + Number(b.dataset.mv); [actions[i], actions[j]] = [actions[j], actions[i]]; draw(); });
      });
    };
    draw();
    $('#addAct', s).onclick = () => { actions.push({ type: $('#newAct', s).value }); draw(); };
    $('#rSave', s).onclick = async () => {
      for (const a of actions) if (a.type === 'buttons' && a.buttons) a.buttons = a.buttons.filter((b) => b && b.title).map((b) => ({ title: b.title, id: b.id || 'btn:' + b.title.toLowerCase().replace(/\s+/g, '_') }));
      const body = { id: rule.id, name: $('#rName', s).value, trigger_type: $('#rType', s).value, trigger_value: $('#rVal', s).value, priority: Number($('#rPri', s).value), active: $('#rActive', s).checked, actions };
      try { await api('rule_save', { body }); closeModal(); toast('Rule saved'); views.rules(); } catch (e) { $('#rErr', s).textContent = e.message; }
    };
  }

  // ======================================================================
  // TEMPLATES
  // ======================================================================
  views.templates = async () => {
    $('#view').innerHTML = page(
      pageHead('Message templates', 'Approved templates are the only way to message someone first, or after 24 hours.',
        `<a class="btn" href="https://business.facebook.com/wa/manage/message-templates/" target="_blank" rel="noopener">${ic('external', 'sm')} WhatsApp Manager</a>
         <button class="btn primary" id="newT">${ic('new-chat', 'sm')} New chat</button>`),
      `<div id="tlist">${loading()}</div>`);
    $('#newT').onclick = () => templateModal(null);
    try {
      const t = (await api('templates')).templates;
      templateCache = t.filter((x) => x.status === 'APPROVED');
      $('#tlist').innerHTML = t.length ? `<div class="tbl-wrap"><table><thead><tr><th>Template</th><th class="hide-sm">Category</th><th>Status</th><th class="hide-sm">Text</th></tr></thead><tbody>${t.map((x) => `
        <tr><td><b>${esc(x.name)}</b><div class="muted small">${esc(x.language)}</div></td><td class="hide-sm">${esc(x.category)}</td>
        <td><span class="pill ${x.status === 'APPROVED' ? '' : x.status === 'REJECTED' ? 'red' : 'amber'}">${esc(x.status.toLowerCase())}</span></td>
        <td class="hide-sm muted" style="white-space:pre-wrap;max-width:420px">${esc(((x.components || []).find((c) => c.type === 'BODY') || {}).text || '')}</td></tr>`).join('')}</tbody></table></div>`
        : `<div class="card empty"><div><div class="bubble-ico">${ic('template', 'lg')}</div><h2>No templates yet</h2><p>Create one in WhatsApp Manager. Approval usually takes a few minutes.</p></div></div>`;
    } catch (e) { $('#tlist').innerHTML = `<div class="note warn">${ic('alert', 'sm')}<span>${esc(e.message)}</span></div>`; }
  };


  // ======================================================================
  // Meta Embedded Signup — official one-click connect (new number or coexistence)
  // ======================================================================
  let fbReady = null;
  function loadFacebookSdk(meta) {
    if (fbReady) return fbReady;
    fbReady = new Promise((resolve, reject) => {
      window.fbAsyncInit = () => { window.FB.init({ appId: meta.app_id, autoLogAppEvents: true, xfbml: false, version: meta.graph_version || 'v25.0' }); resolve(window.FB); };
      const s = document.createElement('script');
      s.src = 'https://connect.facebook.net/en_US/sdk.js';
      s.async = true; s.defer = true; s.crossOrigin = 'anonymous';
      s.onerror = () => { fbReady = null; reject(new Error('Could not load Meta\'s login window. Check your internet connection or ad-blocker.')); };
      document.head.append(s);
    });
    return fbReady;
  }
  /** Opens Meta's official signup popup. coexistence = keep using the WhatsApp Business app on the phone. */
  async function metaConnect(coexistence) {
    const meta = meInfo.meta;
    if (!meta) return toast('The owner needs to add the Meta app first (Accounts → Meta app).', true);
    if (!window.isSecureContext) return toast('Meta login needs https://. Open the app through its https address.', true);
    let FB;
    try { FB = await loadFacebookSdk(meta); } catch (e) { return fail(e); }
    const session = {};
    const onMsg = (ev) => {
      if (!/(^|\.)facebook\.com$/.test(new URL(ev.origin).hostname)) return;
      try {
        const d = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
        if (d && d.type === 'WA_EMBEDDED_SIGNUP') {
          if (String(d.event).startsWith('FINISH')) Object.assign(session, d.data || {});
          if (d.event === 'CANCEL') session.cancelled = d.data && d.data.current_step;
          if (d.event === 'ERROR') session.error = d.data && d.data.error_message;
        }
      } catch { /* not ours */ }
    };
    window.addEventListener('message', onMsg);
    const extras = { setup: {}, sessionInfoVersion: '3' };
    if (coexistence) extras.featureType = 'whatsapp_business_app_onboarding';
    FB.login((resp) => {
      // the FINISH message can arrive a moment after the login callback
      setTimeout(async () => {
        window.removeEventListener('message', onMsg);
        const code = resp && resp.authResponse && resp.authResponse.code;
        if (!code) return toast(session.error || (session.cancelled ? 'Connection cancelled.' : 'Connection was not completed.'), true);
        const s = modal({ title: 'Connecting your number', body: `<div class="empty"><div><span class="spin"></span><p style="margin-top:12px">Finishing with Meta${coexistence ? ' and starting the chat-history import' : ''}…</p></div></div>` });
        try {
          const r = await api('embedded_signup', { body: { code, waba_id: session.waba_id, phone_number_id: session.phone_number_id, coexistence } });
          meInfo.connected = true; setDots();
          $('.sheet-body', s).innerHTML = `<div class="conn-ok" style="margin-top:8px"><div class="big">${ic('check', 'lg')}</div><div><b style="font-size:16px">${esc(r.info.display_phone_number || 'Number connected')}</b>
            <div class="muted small">${coexistence ? 'Your WhatsApp Business app keeps working. Contacts and up to 6 months of chats are being imported — they appear in the inbox over the next minutes.' : 'Your number is live on the official WhatsApp API.'}</div></div></div>`;
          views.connect();
        } catch (e) { $('.sheet-body', s).innerHTML = `<div class="note warn">${ic('alert', 'sm')}<span>${esc(e.message)}</span></div>`; }
      }, 1200);
    }, { config_id: meta.config_id, response_type: 'code', override_default_response_type: true, extras });
  }

  // ======================================================================
  // CONNECT WHATSAPP NUMBER
  // ======================================================================
  views.connect = async () => {
    $('#view').innerHTML = page('', loading(), true);
    let r;
    try { r = await api('settings'); } catch (e) { return fail(e); }
    const s = r.settings;
    const isLocal = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(location.hostname) && !(r.tunnel && r.tunnel.url);
    const webhook = `
      <p class="muted" style="margin-top:6px">In Meta: your app → <b>WhatsApp → Configuration → Webhook → Edit</b>. Paste both, click <b>Verify and save</b>, then subscribe to the <b>messages</b> field.</p>
      <label class="field"><span>Callback URL</span><div class="copy"><input readonly value="${esc(r.webhook_url)}" id="whUrl"><button type="button" class="btn" data-copy="whUrl">${ic('copy', 'sm')}<span class="hide-sm">Copy</span></button></div></label>
      <label class="field"><span>Verify token</span><div class="copy"><input readonly value="${esc(s.verify_token)}" id="whTok"><button type="button" class="btn" data-copy="whTok">${ic('copy', 'sm')}<span class="hide-sm">Copy</span></button></div></label>
      ${r.tunnel && r.tunnel.url ? `<div class="note">${ic('check', 'sm')}<span>Your computer is online at <b>${esc(r.tunnel.url)}</b> through a secure tunnel. Open that address on your phone from anywhere. It changes when you restart the app — if it does, paste the new Callback URL in Meta.</span></div>` : ''}
      ${r.tunnel && r.tunnel.status === 'starting' ? `<div class="note">${ic('refresh', 'sm')}<span>Opening the internet tunnel… refresh this page in a few seconds.</span></div>` : ''}
      ${isLocal ? `<div class="note warn">${ic('alert', 'sm')}<span>You're running on your own computer, so Meta can't reach <b>${esc(location.host)}</b> yet. Start the app with the desktop launcher (<code>start-windows.bat</code> / <code>start-mac.command</code>), or run <code>node server.js --tunnel</code>, to get a public https address automatically. Or put it in the cloud.</span></div>`
        : !r.webhook_url.startsWith('https://') ? `<div class="note warn">${ic('alert', 'sm')}<span>Meta needs an <b>https://</b> address. Turn on SSL for this domain.</span></div>` : ''}`;
    const form = `
      <form id="cForm">
        <div class="grid2">
          <label class="field"><span>Phone number ID</span><input name="phone_number_id" value="${esc(s.phone_number_id)}" placeholder="106540352242922" inputmode="numeric" required></label>
          <label class="field"><span>Business Account ID <em>for templates</em></span><input name="waba_id" value="${esc(s.waba_id)}" placeholder="102290129340398" inputmode="numeric"></label>
        </div>
        <label class="field"><span>Access token</span><input name="access_token" value="${esc(s.access_token)}" placeholder="EAAG…" required autocomplete="off"></label>
        <label class="field"><span>App secret <em>recommended — proves messages really come from Meta</em></span><input name="app_secret" value="${esc(s.app_secret)}" autocomplete="off"></label>
        <p class="err" id="cErr"></p>
        <button class="btn primary block" id="cBtn">${ic('plug', 'sm')} ${r.connected ? 'Save and re-check' : 'Connect my WhatsApp number'}</button>
      </form>`;
    $('#view').innerHTML = page(pageHead('WhatsApp number', "Meta's official WhatsApp Business Platform — the safe way to automate a business number."),
      r.connected ? `
        <div class="card">
          <div class="conn-ok"><div class="big">${ic('check', 'lg')}</div><div class="grow"><b style="font-size:17px">${esc(s.display_phone || 'Connected')}</b><div class="muted small" id="connInfo"><span class="spin" style="width:12px;height:12px"></span> Checking status…</div></div>
            <button class="btn sm danger" id="discBtn">${ic('x', 'sm')}<span class="hide-sm">Disconnect</span></button></div>
        </div>
        ${s.coexistence === '1' ? `<div class="card"><div class="card-head"><div class="ico">${ic('phone')}</div><div><h3>Shared with your WhatsApp Business app</h3><p class="muted small">Coexistence is on</p></div></div>
          <ul class="steps" style="list-style:none">
            <li><span>Messages you send from the phone appear here as <b>From phone</b>, and the bot stays quiet in that chat for ${esc(s.phone_reply_pause_min || '120')} minutes (change it in Settings).</span></li>
            <li><span>Open the WhatsApp Business app at least once every 13 days, or Meta disconnects the number from the API.</span></li>
            <li><span>Groups, broadcast lists, disappearing and view-once messages stay on the phone only.</span></li>
          </ul>
          <button class="btn sm" id="reSync" style="margin-top:14px">${ic('refresh', 'sm')} Import contacts &amp; chat history again</button></div>` : ''}
        ${!meInfo.meta || s.coexistence !== '1' ? `<div class="card"><div class="card-head"><div class="ico">${ic('refresh')}</div><h3>Webhook</h3></div>${webhook}</div>` : ''}
        <div class="card"><details><summary style="cursor:pointer;font-weight:650">Change connection details</summary>${form}</details></div>` : `
        ${meInfo.meta ? `<div class="card"><div class="card-head"><div class="ico">${ic('plug')}</div><div><h3>Connect in one click</h3><p class="muted small">Opens Meta's official window. Nothing to copy.</p></div></div>
          <div class="connect-choices">
            <button class="choice" id="esCoex">${ic('phone', 'lg')}<b>I already use this number in the WhatsApp Business app</b><span>Keep the app on your phone <i>and</i> use this CRM on the same number (coexistence). Contacts and up to 6 months of chats are imported.</span></button>
            <button class="choice" id="esNew">${ic('plus', 'lg')}<b>Connect a new number</b><span>A number that is not on WhatsApp yet — it will work only through this CRM.</span></button>
          </div>
          <div class="note">${ic('info', 'sm')}<span>For the Business-app option: update WhatsApp Business on your phone, keep the phone nearby, and confirm when Meta asks (you scan a code or approve in the app). Open the app at least once every 13 days afterwards so the link stays active.</span></div>
        </div>
        <details class="card"><summary style="cursor:pointer;font-weight:650">Or connect manually with your own token</summary>` : ''}
        <div class="card"><div class="card-head"><div class="ico">${ic('phone')}</div><h3>1 · Get your number's details from Meta</h3></div>
          <ol class="steps">
            <li><span>Open <a href="https://developers.facebook.com/apps" target="_blank" rel="noopener">developers.facebook.com/apps</a> → <b>Create app</b> → type <b>Business</b> → add <b>WhatsApp</b>.</span></li>
            <li><span><b>WhatsApp → API Setup → Add phone number</b> — enter your business number and verify it with the SMS or call code.</span></li>
            <li><span>Copy the <b>Phone number ID</b> and <b>WhatsApp Business Account ID</b> from the same page.</span></li>
            <li><span>Create a token that never expires: <a href="https://business.facebook.com/settings/system-users" target="_blank" rel="noopener">Business settings → System users</a> → Add → <b>Add assets</b> (your app) → <b>Generate token</b> with <i>whatsapp_business_messaging</i> and <i>whatsapp_business_management</i>.</span></li>
            <li><span><b>App settings → Basic</b> → copy the <b>App secret</b>.</span></li>
          </ol>
          <div class="note">${ic('info', 'sm')}<span>A number on the official API can't also be logged in to the normal WhatsApp app — unless Meta onboards it in <b>coexistence</b> mode with the WhatsApp Business app.</span></div>
        </div>
        <div class="card"><div class="card-head"><div class="ico">${ic('key')}</div><h3>2 · Paste them here</h3></div>${form}</div>
        <div class="card"><div class="card-head"><div class="ico">${ic('refresh')}</div><h3>3 · Tell Meta where to send messages</h3></div>${webhook}</div>
        ${meInfo.meta ? '</details>' : ''}`, true);

    $$('[data-copy]').forEach((b) => b.onclick = () => { const i = $('#' + b.dataset.copy); i.select(); navigator.clipboard?.writeText(i.value).catch(() => {}); toast('Copied'); });
    if ($('#esCoex')) $('#esCoex').onclick = () => metaConnect(true);
    if ($('#esNew')) $('#esNew').onclick = () => metaConnect(false);
    if ($('#reSync')) $('#reSync').onclick = async () => {
      try { const x = await api('request_sync', { body: {} }); toast(Object.values(x.sync).every((v) => v === 'requested') ? 'Import requested — chats will appear shortly' : 'Meta answered: ' + Object.values(x.sync).join(' / '), !Object.values(x.sync).every((v) => v === 'requested')); } catch (e) { fail(e); }
    };
    $('#cForm').onsubmit = async (e) => {
      e.preventDefault();
      $('#cErr').textContent = '';
      const btn = $('#cBtn');
      btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Checking with WhatsApp…';
      try {
        const res = await api('connect', { body: Object.fromEntries(new FormData(e.target)) });
        toast(`Connected ${res.info.display_phone_number || ''}`);
        meInfo.connected = true; setDots();
        views.connect();
      } catch (err) { $('#cErr').textContent = err.message; btn.disabled = false; btn.innerHTML = `${ic('plug', 'sm')} Try again`; }
    };
    if (r.connected) {
      $('#discBtn').onclick = async () => {
        if (!await ask('Disconnect this number?', 'Your chats, contacts and products are kept. The bot stops replying until you connect again.', { ok: 'Disconnect', danger: true })) return;
        try { await api('disconnect', { body: {} }); meInfo.connected = false; setDots(); views.connect(); } catch (e) { fail(e); }
      };
      api('test_connection', { body: {} }).then((x) => {
        const i = x.info;
        const q = { GREEN: ['', 'High'], YELLOW: ['amber', 'Medium'], RED: ['red', 'Low'] }[i.quality_rating] || ['gray', i.quality_rating || 'Unknown'];
        $('#connInfo').innerHTML = `${esc(i.verified_name || '')} · Quality <span class="pill ${q[0]}">${q[1]}</span> · Limit ${esc((i.messaging_limit_tier || '?').replace('TIER_', ''))}/day`;
      }).catch((e) => { $('#connInfo').innerHTML = `<span style="color:var(--red)">${esc(e.message)}</span>`; });
    }
  };

  // ======================================================================
  // SETTINGS
  // ======================================================================
  views.options = async () => {
    $('#view').innerHTML = page('', loading(), true);
    let r;
    try { r = await api('settings'); } catch (e) { return fail(e); }
    const s = r.settings;
    const text = (k, label, hint = '') => `<label class="field"><span>${label}${hint ? ` <em>${hint}</em>` : ''}</span><input name="${k}" value="${esc(s[k] ?? '')}"></label>`;
    const area = (k, label, rows = 2) => `<label class="field"><span>${label}</span><textarea name="${k}" rows="${rows}">${esc(s[k] ?? '')}</textarea></label>`;
    const num = (k, label) => `<label class="field"><span>${label}</span><input name="${k}" type="number" min="0" value="${esc(s[k] ?? '')}"></label>`;
    const sw = (k, label, hint = '') => `<label class="switch"><input type="checkbox" name="${k}" ${s[k] === '1' ? 'checked' : ''}><span>${label}${hint ? `<small>${hint}</small>` : ''}</span></label>`;
    $('#view').innerHTML = page(pageHead('Settings', `Signed in as <b>${esc(me.username)}</b>`), `
      <form id="sForm">
        <div class="card"><div class="card-head"><div class="ico">${ic('bot')}</div><h3>Bot replies</h3></div>
          ${text('business_name', 'Business name')}
          ${sw('bot_enabled', 'Bot is on', 'Automatically reply to customers')}
          ${sw('welcome_enabled', 'Welcome new customers', 'Send the welcome message and product list')}
          ${area('welcome_text', 'Welcome message', 3)}
          <div class="grid2">${text('menu_header', 'Product list title')}${text('menu_body', 'Product list text')}</div>
          ${text('menu_keywords', 'Words that open the product list', 'whole message')}
          ${text('handoff_keywords', 'Words that hand the chat to you')}
          ${area('handoff_text', 'Reply when handing over')}
          ${sw('fallback_enabled', "Reply when the bot doesn't understand")}
          ${area('fallback_text', 'Fallback reply')}
          <div class="note">${ic('info', 'sm')}<span>{{name}} becomes the customer's name and {{business}} your business name.</span></div>
        </div>
        <div class="card"><div class="card-head"><div class="ico">${ic('chat')}</div><h3>Language · ഭാഷ</h3></div>
          <label class="field"><span>Reply language</span><select name="reply_language">
            ${[['auto', 'Automatic — Malayalam when the customer writes in Malayalam, otherwise English'], ['en', 'Always English'], ['ml', 'Always Malayalam (മലയാളം)']].map(([v, t]) => `<option value="${v}" ${s.reply_language === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <div class="note">${ic('info', 'sm')}<span>The bot understands English, Hinglish, Malayalam (മലയാളം) and Manglish (“saree ethra aanu”, “delivery eppo kittum”). Add Malayalam replies to each product and business answer; built-in replies are already translated.</span></div>
          ${area('welcome_text_ml', 'Welcome message — Malayalam', 3)}
          <div class="grid2">${text('menu_header_ml', 'Product list title — Malayalam')}${text('menu_body_ml', 'Product list text — Malayalam')}</div>
          ${area('handoff_text_ml', 'Hand-over reply — Malayalam')}
          ${area('fallback_text_ml', 'Fallback reply — Malayalam')}
        </div>
        <div class="card"><div class="card-head"><div class="ico">${ic('sparkle')}</div><h3>Talk like a person</h3></div>
          ${sw('human_mode', 'Human-like replies', 'Natural typing pauses, friendly greetings, varied wording')}
          ${sw('typing_indicator', 'Show “typing…” to customers', 'Uses WhatsApp\'s official typing indicator before each reply')}
          <div class="grid2">${text('persona_name', 'Assistant name', 'e.g. Riya — used if a customer asks who they are talking to')}${text('timezone', 'Time zone', 'for Good morning / evening')}</div>
          <div class="grid2">${num('typing_min_ms', 'Shortest typing pause (ms)')}${num('typing_max_ms', 'Longest typing pause (ms)')}</div>
          ${num('phone_reply_pause_min', 'After you reply from your phone, the bot waits (minutes)')}
          <div class="note">${ic('shield', 'sm')}<span>The assistant is friendly and natural, but always honest: if a customer asks whether they're chatting with a bot, it says so and offers a real person.</span></div>
        </div>
        <div class="card"><div class="card-head"><div class="ico">${ic('shield')}</div><h3>Keep your number safe</h3></div>
          <div class="note">${ic('shield', 'sm')}<span>Built to WhatsApp's Business policy: replies only within 24 hours, templates after that, instant opt-out and no reply loops. Numbers get restricted when customers block or report them, so keep messages useful and wanted.</span></div>
          <div class="grid2">${text('optout_keywords', 'Opt-out words')}${text('optin_keywords', 'Opt back in words')}</div>
          ${area('optout_text', 'Opt-out confirmation')}
          ${area('optin_text', 'Opt-in confirmation')}
          <div class="grid2">${num('max_bot_msgs_per_min', 'Max bot messages per customer per minute')}${num('send_delay_ms', 'Pause between bot messages (ms)')}</div>
          ${num('fallback_cooldown_min', 'Fallback reply at most once every (minutes)')}
          ${sw('mark_as_read', 'Blue ticks', 'Mark customer messages as read when they arrive')}
        </div>
        <div class="row" style="margin:18px 0"><button class="btn primary">${ic('check', 'sm')} Save settings</button></div>
      </form>
      <form id="pwForm" class="card"><div class="card-head"><div class="ico">${ic('lock')}</div><h3>Change password</h3></div>
        <div class="grid2"><label class="field"><span>Current password</span><input name="current" type="password" required autocomplete="current-password"></label>
          <label class="field"><span>New password</span><input name="password" type="password" minlength="6" required autocomplete="new-password"></label></div>
        <button class="btn" style="margin-top:16px">Update password</button>
      </form>`, true);
    $('#sForm').onsubmit = async (e) => {
      e.preventDefault();
      const body = {};
      $$('#sForm [name]').forEach((el) => { body[el.name] = el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value; });
      try { await api('settings_save', { body }); toast('Settings saved'); meInfo.business_name = body.business_name; } catch (err) { fail(err); }
    };
    $('#pwForm').onsubmit = async (e) => {
      e.preventDefault();
      try { await api('password', { body: Object.fromEntries(new FormData(e.target)) }); e.target.reset(); toast('Password updated'); } catch (err) { fail(err); }
    };
  };

  // ======================================================================
  // ACCOUNTS (owner)
  // ======================================================================
  views.accounts = async () => {
    $('#view').innerHTML = page(
      pageHead('Accounts', 'Each account has its own login, WhatsApp number, chats, products and flows.', `<button class="btn primary" id="addA">${ic('plus', 'sm')} Create account</button>`),
      `<div class="card" style="margin-bottom:16px;padding:6px 20px 18px"><label class="switch"><input type="checkbox" id="allowSignup"><span>Open sign-up<small>Anyone can create an account from the login page</small></span></label></div>
       <div class="card" id="metaCard" style="margin-bottom:16px">${loading()}</div>
       <div id="alist">${loading()}</div>`);
    api('platform').then((P) => {
      $('#metaCard').innerHTML = `<div class="card-head"><div class="ico">${ic('plug')}</div><div class="grow"><h3>Meta app — one-click connect & coexistence</h3><p class="muted small">${P.app_id && P.config_id ? '✅ Active: every account sees “Connect in one click”.' : 'Add your Meta Tech Provider app so accounts can connect with Meta’s official popup, including numbers already on the WhatsApp Business app.'}</p></div></div>
        <form id="pForm2"><div class="grid2">
          <label class="field"><span>App ID</span><input name="app_id" value="${esc(P.app_id)}" inputmode="numeric" placeholder="1234567890"></label>
          <label class="field"><span>Embedded Signup configuration ID</span><input name="config_id" value="${esc(P.config_id)}" inputmode="numeric" placeholder="from Facebook Login for Business → Configurations"></label>
          <label class="field"><span>App secret</span><input name="app_secret" value="${P.has_secret ? '••••••••' : ''}" autocomplete="off"></label>
          <label class="field"><span>Graph API version</span><input name="graph_version" value="${esc(P.graph_version)}"></label></div>
          <label class="field"><span>Webhook for the Meta app (WhatsApp → Configuration)</span><div class="copy"><input readonly id="pwh" value="${esc(P.webhook_url)}"><button type="button" class="btn" data-copy2="pwh">${ic('copy', 'sm')}</button></div></label>
          <label class="field"><span>Verify token</span><div class="copy"><input readonly id="pvt" value="${esc(P.verify_token)}"><button type="button" class="btn" data-copy2="pvt">${ic('copy', 'sm')}</button></div></label>
          <div class="note">${ic('info', 'sm')}<span>Subscribe the webhook to: <b>messages, smb_message_echoes, history, smb_app_state_sync, account_update</b>. Add <b>${esc(P.origin.replace(/^https?:\/\//, ''))}</b> to App Domains and to “Allowed domains for the JavaScript SDK”.</span></div>
          <button class="btn primary" style="margin-top:14px">${ic('check', 'sm')} Save Meta app</button></form>`;
      $$('[data-copy2]', $('#metaCard')).forEach((b) => b.onclick = () => { const i = $('#' + b.dataset.copy2); i.select(); navigator.clipboard?.writeText(i.value).catch(() => {}); toast('Copied'); });
      $('#pForm2').onsubmit = async (e) => {
        e.preventDefault();
        try { await api('platform_save', { body: Object.fromEntries(new FormData(e.target)) }); meInfo = await api('me'); toast('Meta app saved'); views.accounts(); } catch (err) { fail(err); }
      };
    }).catch((e) => { $('#metaCard').innerHTML = `<p class="err">${esc(e.message)}</p>`; });
    $('#addA').onclick = accountModal;
    try {
      const r = await api('accounts');
      $('#allowSignup').checked = r.allow_signup;
      $('#allowSignup').onchange = async (e) => {
        try { await api('signup_toggle', { body: { allow_signup: e.target.checked } }); toast(e.target.checked ? 'Sign-up is open' : 'Sign-up is closed'); } catch (err) { fail(err); }
      };
      $('#alist').innerHTML = `<div class="tbl-wrap"><table><thead><tr><th>Account</th><th class="hide-sm">WhatsApp</th><th class="hide-sm">Contacts</th><th></th></tr></thead><tbody>${r.accounts.map((a) => `
        <tr><td><div class="cell-user">${avatar({ ...a, wa_id: a.username, name: a.business || a.name }, 'sm')}<div><b>${esc(a.username)}</b> ${a.role === 'owner' ? '<span class="pill">owner</span>' : ''}<div class="muted small">${esc(a.business || a.name || '')}</div></div></div></td>
        <td class="hide-sm">${a.connected ? `<span class="pill">${ic('check')}${esc(a.phone || 'connected')}</span>` : '<span class="pill gray">not connected</span>'}</td><td class="hide-sm">${a.contacts}</td>
        <td style="white-space:nowrap;text-align:right"><button class="btn sm" data-pw="${a.id}">${ic('key', 'sm')}<span class="hide-sm">Reset password</span></button>
        ${a.id !== me.id ? `<button class="icon-btn sm" data-del="${a.id}" title="Delete">${ic('trash', 'sm')}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
      $$('[data-pw]').forEach((b) => b.onclick = async () => {
        const pw = await askText('Reset password', 'New password (at least 6 characters)', { type: 'password' });
        if (!pw) return;
        try { await api('account_password', { body: { id: Number(b.dataset.pw), password: pw } }); toast('Password changed'); } catch (e) { fail(e); }
      });
      $$('[data-del]').forEach((b) => b.onclick = async () => {
        if (!await ask('Delete account?', 'This deletes the account and ALL its chats, contacts and products. It cannot be undone.', { ok: 'Delete account', danger: true })) return;
        try { await api('account_delete', { body: { id: Number(b.dataset.del) } }); views.accounts(); } catch (e) { fail(e); }
      });
    } catch (e) { fail(e); }
  };
  function accountModal() {
    const s = modal({
      title: 'Create account',
      body: `<form id="aForm"><label class="field"><span>Business name</span><input name="business"></label>
        <label class="field"><span>Person's name</span><input name="name"></label>
        <div class="grid2"><label class="field"><span>Username</span><input name="username" required autocapitalize="none"></label>
        <label class="field"><span>Password</span><input name="password" type="password" minlength="6" required autocomplete="new-password"></label></div>
        <p class="err" id="aErr"></p></form>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="aSave">Create account</button>`,
    });
    $('#aSave', s).onclick = async () => {
      const f = $('#aForm', s);
      if (!f.reportValidity()) return;
      try { await api('account_create', { body: Object.fromEntries(new FormData(f)) }); closeModal(); toast('Account created'); views.accounts(); }
      catch (err) { $('#aErr', s).textContent = err.message; }
    };
  }

  // ======================================================================
  boot().catch((e) => {
    $('#root').innerHTML = `<div class="empty" style="height:100vh"><div><div class="bubble-ico">${ic('alert', 'lg')}</div><h2>Can't reach the server</h2><p>${esc(e.message)}</p><p style="margin-top:8px">Start it with <code>node server.js</code> and reload this page.</p></div></div>`;
  });
})();
