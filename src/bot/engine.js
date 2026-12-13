// Automation engine: decides what to reply to each incoming WhatsApp message,
// and sends it the way a person would (typing indicator, natural pauses, varied wording).
'use strict';
const outbound = require('../integrations/outbound');
const messenger = require('../whatsapp/messenger');
const wa = require('../whatsapp/cloud-api');
const nlu = require('./nlu');
const languages = require('./languages');
const ai = require('./ai');
const { sleep, nowIso } = require('../core/util');

const queues = new Map(); // one customer at a time, so replies never get mixed up
function enqueue(key, fn) {
  const next = (queues.get(key) || Promise.resolve()).then(fn).catch((e) => console.error('[bot]', e.message));
  queues.set(key, next);
  next.finally(() => {
    if (queues.get(key) === next) queues.delete(key);
  });
  return next;
}

const { L, V, S } = require('./replies');
const services = require('./services');
const appt = require('./appointments');
// Workflows: loaded late (they use this file too); the offline demo has none
const NO_WORKFLOWS = {
  startByKeyword: async () => false,
  takeReply: async () => false,
  snapshot: () => null,
  changed: () => {},
};
const workflows = () => {
  try {
    return require('../automation/workflows');
  } catch {
    return NO_WORKFLOWS;
  }
};

const CONTEXT_MS = 6 * 3600e3; // remember the product being discussed for 6 hours

// ---------- helpers ----------
function greetingWord(ws) {
  let h = new Date().getHours();
  try {
    h = Number(
      new Intl.DateTimeFormat('en-GB', {
        hour: 'numeric',
        hour12: false,
        timeZone: ws.get('timezone') || 'Asia/Kolkata',
      }).format(new Date()),
    );
  } catch {
    /* */
  }
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
const LOCAL_GREETING = {
  ml: 'നമസ്കാരം',
  mg: 'Namaskaram',
  hi: 'नमस्ते',
  ar: 'مرحباً',
  ta: 'வணக்கம்',
  te: 'నమస్కారం',
  kn: 'ನಮಸ್ಕಾರ',
  bn: 'নমস্কার',
  gu: 'નમસ્તે',
  pa: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ',
};
function greetingFor(ws, c) {
  return (c && LOCAL_GREETING[c._lang]) || greetingWord(ws);
}
function fill(ws, text, c, extra = {}) {
  const name = (c.name || c.profile_name || '').split(' ')[0];
  return String(text || '')
    .replace(/\{\{\s*name\s*\}\}/gi, name)
    .replace(/\{\{\s*business\s*\}\}/gi, ws.get('business_name'))
    .replace(/\{\{\s*persona\s*\}\}/gi, ws.get('persona_name') || 'the assistant')
    .replace(/\{\{\s*greeting\s*\}\}/gi, greetingFor(ws, c))
    .replace(/\{\{\s*phone\s*\}\}/gi, c.wa_id)
    .replace(/\{\{\s*product\s*\}\}/gi, extra.product || '')
    .replace(/\{\{\s*price\s*\}\}/gi, extra.price || '')
    .replace(/\{\{\s*topic\s*\}\}/gi, extra.topic || '')
    .replace(/\{\{\s*when\s*\}\}/gi, extra.when || '')
    .replace(/\{\{\s*day\s*\}\}/gi, extra.day || '')
    .replace(/\{\{\s*hours\s*\}\}/gi, extra.hours || '')
    .replace(/\{\{\s*emergency\s*\}\}/gi, ws.get('emergency_number') || '112')
    .replace(/\s+([!?.,])/g, '$1')
    .replace(/ {2,}/g, ' ')
    .replace(/^[,\s]+/, '');
}

// How long a person would take to type this
function typingDelay(ws, spec) {
  const min = Number(ws.get('typing_min_ms') || 1200),
    max = Number(ws.get('typing_max_ms') || 6000);
  let ms;
  if (spec.type === 'text' || spec.type === 'buttons') ms = 500 + String(spec.text || '').length * 38;
  else if (spec.type === 'list') ms = 1800;
  else if (spec.type === 'audio') ms = 2200;
  else ms = 1500;
  ms *= 0.8 + Math.random() * 0.4;
  return Math.round(Math.min(max, Math.max(min, ms)));
}

async function say(ws, c, spec, extra = {}) {
  for (const k of ['text', 'caption', 'body'])
    if (spec[k]) spec[k] = fill(ws, nlu.variant(spec[k]) || spec[k], c, extra);
  if ((spec.type === 'text' && !spec.text) || (spec.type === 'buttons' && !spec.text)) return;
  const human = ws.get('human_mode') === '1';
  const delay = human ? typingDelay(ws, spec) : Number(ws.get('send_delay_ms') || 0);

  if (c.sim) {
    c.sim.push({ ...spec, delay });
    return;
  } // "Test your bot" — nothing is sent

  const since = Date.now() - 60000;
  const recent = ws.chat(c.id).filter((m) => m.source === 'bot' && Date.parse(m.created_at) > since).length;
  if (recent >= Number(ws.get('max_bot_msgs_per_min') || 10)) {
    console.warn(`[bot] rate limit for ${c.wa_id}`);
    return;
  }

  if (human) {
    if (ws.get('typing_indicator') === '1' && c.last_in_wamid) wa.typing(ws, c.last_in_wamid);
    await sleep(delay);
  }
  try {
    await messenger.send(ws, c.id, spec, 'bot');
  } catch (e) {
    console.error('[bot] send:', e.message);
  }
  if (!human) await sleep(delay);
}

function remember(ws, c, product) {
  c.ctx_product = product.id;
  c.ctx_at = nowIso();
  if (!c.sim) ws.save('contacts');
}
// "Which one?" — remember the products we offered, so a follow-up ("price?") lists only those
function rememberChoices(ws, c, found) {
  c.choices = found.slice(0, 10).map((p) => p.id);
  c.choices_at = nowIso();
  if (!c.sim) ws.save('contacts');
}
function recentChoices(ws, c) {
  if (!c.choices || !c.choices_at || Date.now() - Date.parse(c.choices_at) > CONTEXT_MS) return [];
  return c.choices.map((id) => ws.products.find((p) => p.id === id && p.active)).filter(Boolean);
}
function contextProduct(ws, c) {
  if (!c.ctx_product || !c.ctx_at || Date.now() - Date.parse(c.ctx_at) > CONTEXT_MS) return null;
  return ws.products.find((p) => p.id === c.ctx_product && p.active) || null;
}
// Remember that we just asked "would you like to order X?" so a plain "yes" means yes
function offer(ws, c, p) {
  c.offer_product = p.id;
  c.offer_at = nowIso();
  if (!c.sim) ws.save('contacts');
}
const offered = (c) =>
  c.offer_product && c.offer_at && Date.now() - Date.parse(c.offer_at) < 3600e3 ? c.offer_product : null;

function needsYou(ws, c, reason = 'The bot could not answer') {
  flagged(ws, c, reason);
  c.needs_reply = true;
  if (!c.sim) ws.save('contacts');
}
// Tell connected apps (Slack, Telegram…) once when a chat starts needing a person
function flagged(ws, c, reason) {
  if (c.sim || c.needs_reply) return;
  outbound.emit(ws, 'chat.needs_reply', {
    contact: { id: c.id, phone: c.wa_id, name: c.name || c.profile_name || '' },
    reason,
  });
}

function caption(p) {
  const l = [`*${p.name}*`];
  if (p.price) l.push(`💰 ${p.price}`);
  if (p.description) l.push('', p.description);
  if (p.link) l.push('', `🔗 ${p.link}`);
  return l.join('\n');
}

// ---------- products and services ----------
// business_type: shop (products) | services (clinic, salon…) | both (e.g. a salon that also sells products)
const isServiceItem = (c, p) => Boolean(c._svc || (c._both && p && p.kind === 'service'));
const Lsvc = (c) => L({ _lang: c._lang, _svc: true }); // service wording in the customer's language
const sellable = (ws, c, kind) =>
  ws.products.filter((x) => x.active && (!c._both || !kind || (x.kind === 'service') === (kind === 'service')));

// ---------- building blocks ----------
async function sendProduct(ws, c, id, { intro = true } = {}) {
  const p = ws.products.find((x) => x.id === Number(id) && x.active);
  if (!p) return say(ws, c, { type: 'text', text: L(c).unavailable });
  remember(ws, c, p);
  if (intro && ws.get('human_mode') === '1') await say(ws, c, { type: 'text', text: V(c, 'intro') });
  if (useCatalogItem(ws, p))
    // native WhatsApp catalog item: photo, price, "View" and add-to-cart, straight from Commerce Manager
    await say(ws, c, {
      type: 'product',
      catalog_id: ws.get('catalog_id'),
      retailer_id: p.retailer_id,
      name: p.name,
      text: p.description ? p.description.slice(0, 300) : '',
    });
  else if (p.image_file) await say(ws, c, { type: 'image', file: p.image_file, caption: caption(p) });
  else await say(ws, c, { type: 'text', text: caption(p) });
  if (p.video_file) await say(ws, c, { type: 'video', file: p.video_file });
  if (p.audio_file) await say(ws, c, { type: 'audio', file: p.audio_file });
  if (p.document_file)
    await say(ws, c, {
      type: 'document',
      file: p.document_file,
      filename: p.name + (p.document_file.match(/\.\w+$/) || [''])[0],
    });
  offer(ws, c, p);
  const W = isServiceItem(c, p) && !c._svc ? Lsvc(c) : L(c); // "Book now" for a service, "Order now" for a product
  await say(
    ws,
    c,
    {
      type: 'buttons',
      text: W.want_order,
      buttons: [
        { id: `order:${p.id}`, title: W.b_order },
        { id: 'menu', title: L(c).b_more },
        { id: 'agent', title: L(c).b_agent },
      ],
    },
    { product: p.name },
  );
}

const useCatalogItem = (ws, p) =>
  ws.get('catalog_send') === 'catalog' && Boolean(ws.get('catalog_id') && p.retailer_id);

async function sendMenu(ws, c, page = 1, intro) {
  const all = ws.products.filter((p) => p.active).sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.id - b.id);
  // "View catalog" button that opens your whole WhatsApp catalog
  if (page === 1 && ws.get('catalog_menu') === '1' && ws.get('catalog_id')) {
    const thumb = all.find((p) => p.retailer_id);
    return say(ws, c, { type: 'catalog', text: intro || S(ws, c, 'menu_body'), thumb: thumb && thumb.retailer_id });
  }
  if (!all.length)
    return say(ws, c, {
      type: 'text',
      text: L(c).menu_empty,
    });
  const per = 9;
  const rows = all.slice((page - 1) * per, page * per).map((p) => {
    const r = { id: `p:${p.id}`, title: p.name.slice(0, 24) };
    const d = [p.price, p.description].filter(Boolean).join(' · ').slice(0, 72);
    if (d) r.description = d;
    return r;
  });
  if (all.length > page * per) rows.push({ id: `menu:${page + 1}`, title: L(c).more_rows });
  let sections = [{ title: L(c).list_section || 'Products', rows }];
  if (c._both) {
    // products and services in their own sections of the same list
    const kindOf = (r) => (all.find((p) => `p:${p.id}` === r.id) || {}).kind === 'service';
    const prods = rows.filter((r) => r.id.startsWith('p:') && !kindOf(r));
    const svcs = rows.filter((r) => r.id.startsWith('p:') && kindOf(r));
    const more = rows.filter((r) => !r.id.startsWith('p:'));
    sections = [
      prods.length && { title: L(c).list_section || 'Products', rows: prods },
      svcs.length && { title: Lsvc(c).list_section || 'Services', rows: svcs },
      more.length && { title: '…', rows: more },
    ].filter(Boolean);
  }
  await say(ws, c, {
    type: 'list',
    header: S(ws, c, 'menu_header'),
    body: intro || S(ws, c, 'menu_body'),
    button: L(c).list_button,
    sections,
  });
}

async function handoff(ws, c, text, reason = 'Asked for a person') {
  flagged(ws, c, reason);
  c.bot_paused = true;
  c.needs_reply = true;
  if (!c.sim) ws.save('contacts');
  await say(ws, c, { type: 'text', text: text || S(ws, c, 'handoff_text') });
}

function addTag(ws, c, tag) {
  const tags = new Set(
    String(c.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
  );
  tags.add(tag.trim());
  c.tags = [...tags].join(', ');
  if (!c.sim) ws.save('contacts');
}

async function order(ws, c, id) {
  const p = ws.products.find((x) => x.id === Number(id));
  if (c._svc || isServiceItem(c, p)) return startBooking(ws, c, p || null);
  c.stage = 'hot lead';
  c.offer_product = null;
  if (p) addTag(ws, c, 'wants: ' + p.name);
  await handoff(
    ws,
    c,
    fill(ws, L(c).ordered, c, { product: p ? p.name : '' }),
    `Wants to order ${p ? p.name : ''}`.trim(),
  );
}

// ---------- appointments (service businesses) ----------
const BOOKING_MS = 3 * 3600e3; // an unfinished booking is kept for 3 hours
const openBooking = (c) => (c.booking && Date.now() - Date.parse(c.booking.at) < BOOKING_MS ? c.booking : null);

/** "I want to book…": which service → which day/time → free slot → noted (or confirmed). */
async function startBooking(ws, c, p, raw = '') {
  const active = sellable(ws, c, 'service');
  if (p && c._both && p.kind !== 'service') p = null; // a product can't be booked
  if (!p && active.length === 1) p = active[0];
  c.booking = {
    service: p ? p.id : null,
    when: services.hasWhen(raw) ? String(raw).trim().slice(0, 140) : '',
    at: nowIso(),
  };
  c.offer_product = null;
  if (!c.sim) ws.save('contacts');
  if (!p) {
    if (!active.length) return finishBooking(ws, c);
    return say(ws, c, {
      type: 'list',
      header: S(ws, c, 'menu_header'),
      body: L(c).book_which,
      button: L(c).choose,
      sections: [
        {
          title: (c._both ? Lsvc(c) : L(c)).list_section || 'Services',
          rows: (recentChoices(ws, c).filter((x) => active.includes(x)).length > 1
            ? recentChoices(ws, c).filter((x) => active.includes(x))
            : active
          )
            .slice(0, 10)
            .map((x) => ({
              id: `book:${x.id}`,
              title: x.name.slice(0, 24),
              ...(x.price ? { description: String(x.price).slice(0, 72) } : {}),
            })),
        },
      ],
    });
  }
  remember(ws, c, p);
  if (c.booking.when) return tryBook(ws, c, c.booking.when);
  return say(ws, c, { type: 'text', text: L(c).book_when }, { product: p.name });
}

const slotRow = (c, s) => ({ id: `slot:${s.date} ${s.time}`, title: appt.label(s.date, s.time, c._lang).slice(0, 24) });

/** A day / time came in: book it if it's free, otherwise offer free times (when slot checking is on). */
async function tryBook(ws, c, raw) {
  if (ws.get('appt_check') !== '1') return finishBooking(ws, c, raw);
  const { date, time, part } = appt.parse(ws, raw);
  const lang = c._lang;
  let intro = '';
  let from = { date, part, near: time };
  if (date && time) {
    const why = appt.problem(ws, date, time);
    if (!why) return finishBooking(ws, c, raw, { date, time });
    const extra = { when: appt.label(date, time, lang), day: appt.label(date, null, lang), hours: appt.hoursText(ws) };
    intro = fill(ws, L(c)['book_' + why] || '', c, extra);
    if (why === 'closed_day' || why === 'past') from = { date: why === 'past' ? null : date };
  } else if (date) {
    // A day without a time: say so if we're closed that day or it has passed
    const why = appt.problem(ws, date, null);
    if (why === 'closed_day' || why === 'past') {
      intro = fill(ws, L(c)['book_' + why] || '', c, {
        day: appt.label(date, null, lang),
        hours: appt.hoursText(ws),
        when: appt.label(date, null, lang),
      });
      from = { date: why === 'past' ? null : date, part };
    }
  }
  let slots = appt.freeSlots(ws, { ...from, max: 9 });
  if (!slots.length && from.date) slots = appt.freeSlots(ws, { max: 9 });
  if (!slots.length) {
    if (intro) await say(ws, c, { type: 'text', text: intro });
    await say(ws, c, { type: 'text', text: L(c).book_none });
    return finishBooking(ws, c, raw, null, true);
  }
  const sameDay = date && slots[0].date === date ? ' · ' + appt.label(date, null, lang) : '';
  return say(ws, c, {
    type: 'list',
    header: L(c).b_times || 'Free times',
    body: [intro, fill(ws, L(c).book_pick, c, { day: sameDay })].filter(Boolean).join('\n'),
    button: L(c).b_times || 'Free times',
    sections: [{ title: L(c).b_times || 'Free times', rows: slots.map((x) => slotRow(c, x)) }],
  });
}

/** Note the appointment, tell the customer, flag the chat (unless auto-confirmed) and tell connected apps. */
async function finishBooking(ws, c, whenText, slot, silent = false) {
  const b = c.booking || {};
  const p = ws.products.find((x) => x.id === b.service);
  const service = p ? p.name : '';
  const auto = Boolean(slot) && ws.get('appt_auto_confirm') === '1';
  const when = slot ? appt.label(slot.date, slot.time, 'en') : services.whenPart(whenText || b.when || '');
  c.booking = null;
  c.stage = 'hot lead';
  addTag(ws, c, 'booking');
  const entry = {
    id: c.sim ? 0 : ws.nextId('booking'),
    contact_id: c.id,
    name: c.name || c.profile_name || '',
    phone: c.wa_id,
    service_id: p ? p.id : null,
    service,
    date: slot ? slot.date : null,
    time: slot ? slot.time : null,
    when_text: when,
    status: auto ? 'confirmed' : 'requested',
    created_at: nowIso(),
  };
  if (!c.sim) {
    ws.bookings.push(entry);
    if (ws.bookings.length > 5000) ws.bookings.splice(0, ws.bookings.length - 5000);
    ws.save('bookings');
  }
  c.bookings = [...(c.bookings || []).slice(-9), { service, when, at: entry.created_at, status: entry.status }];
  const line = `📅 ${auto ? 'Appointment' : 'Appointment request'}: ${service || 'service to confirm'} — ${when || 'time to confirm'}`;
  c.notes = [String(c.notes || '').trim(), line].filter(Boolean).join('\n');
  if (!c.sim)
    outbound.emit(ws, auto ? 'booking.confirmed' : 'booking.requested', {
      contact: { id: c.id, phone: c.wa_id, name: entry.name },
      booking: entry,
    });
  if (auto) {
    if (!c.sim) ws.save('contacts');
  } else needsYou(ws, c, `Appointment request: ${service || '?'} — ${when || '?'}`);
  if (silent) return;
  const shown = slot ? appt.label(slot.date, slot.time, c._lang) : when;
  await say(
    ws,
    c,
    { type: 'text', text: auto ? L(c).book_confirmed : L(c).book_done },
    { product: service || '—', when: shown || '—' },
  );
}

/** Send a saved answer (text and/or voice note). */
async function sendAnswer(ws, c, ans, extra) {
  const text = languages.answerText(ans, c._lang);
  if (text) await say(ws, c, { type: 'text', text }, extra);
  if (ans.voice) await say(ws, c, { type: 'audio', file: ans.voice });
  if (ans.image) await say(ws, c, { type: 'image', file: ans.image });
  if (ans.file) {
    // attachment: photo, video or document (price list PDF, size chart …)
    const kind = /\.(jpe?g|png)$/i.test(ans.file) ? 'image' : /\.(mp4|3gp)$/i.test(ans.file) ? 'video' : 'document';
    await say(ws, c, {
      type: kind,
      file: ans.file,
      filename: kind === 'document' ? ans.filename || ans.file : undefined,
    });
  }
}

/** Answer one question (intent) about a product. Returns true if something was sent. */
async function answerProduct(ws, c, p, intent) {
  const extra = {
    product: p.name,
    price: p.price || '',
    topic: L(c).topics[intent] || (nlu.INTENTS[intent] || {}).label?.toLowerCase() || '',
  };
  const own = (p.answers || []).find((a) => a.intent === intent && languages.hasContent(a));
  if (own) {
    await sendAnswer(ws, c, own, extra);
    return true;
  }
  if (intent === 'media') {
    await sendProduct(ws, c, p.id, { intro: true });
    return 'full';
  }
  if (intent === 'order') {
    await order(ws, c, p.id);
    return 'full';
  }
  if (intent === 'price') {
    if (p.price) {
      await say(ws, c, { type: 'text', text: V(c, 'price') }, extra);
      return true;
    }
    needsYou(ws, c);
    await say(ws, c, { type: 'text', text: V(c, 'check_later') }, extra);
    return true;
  }
  if (intent === 'stock') {
    await say(ws, c, { type: 'text', text: V(c, 'stock') }, extra);
    return true;
  }
  const faq = globalAnswer(ws, intent);
  if (faq) {
    await sendAnswer(ws, c, faq, extra);
    return true;
  }
  // We don't know — say so like a person would, and flag the chat for the team
  needsYou(ws, c);
  await say(ws, c, { type: 'text', text: V(c, 'check_later') }, extra);
  return true;
}

const globalAnswer = (ws, intent) => (ws.faq || []).find((f) => f.intent === intent && languages.hasContent(f));

// ---------- custom flows (your own rules) ----------
async function runActions(ws, c, actions) {
  for (const a of actions || []) {
    switch (a.type) {
      case 'text':
        if (a.text) await say(ws, c, { type: 'text', text: a.text });
        break;
      case 'image':
      case 'audio':
      case 'video':
      case 'document':
        if (a.file) await say(ws, c, { type: a.type, file: a.file, caption: a.caption, filename: a.filename });
        break;
      case 'product':
        await sendProduct(ws, c, a.product_id, { intro: false });
        break;
      case 'menu':
        await sendMenu(ws, c);
        break;
      case 'buttons': {
        const btns = (a.buttons || [])
          .filter((b) => b && b.title)
          .map((b, i) => ({ id: b.id || `btn:${i}:${b.title}`, title: b.title }));
        if (btns.length && a.text) await say(ws, c, { type: 'buttons', text: a.text, buttons: btns });
        break;
      }
      case 'handoff':
        await handoff(ws, c, a.text);
        break;
      case 'tag':
        if (a.value) addTag(ws, c, a.value);
        break;
      case 'stage':
        if (a.value) {
          c.stage = a.value;
          if (!c.sim) ws.save('contacts');
        }
        break;
    }
  }
}
function ruleMatches(r, a, raw, btn, first) {
  const v = String(r.trigger_value || '');
  const parts = v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  switch (r.trigger_type) {
    case 'first_message':
      return first;
    case 'button':
      return btn != null && btn === v;
    case 'exact':
      return parts.some((k) => nlu.analyse(k).text === a.text);
    case 'starts_with':
      return parts.some((k) => {
        const n = nlu.analyse(k).text;
        return n && a.text.startsWith(n);
      });
    case 'contains':
      return nlu.matchesWords(a, v);
    case 'regex':
      try {
        return Boolean(v) && new RegExp(v, 'iu').test(raw);
      } catch {
        return false;
      }
  }
  return false;
}

// ---------- optional AI brain ----------
/** Let the AI answer (text + product cards / order / flag for you). Returns true if it replied. */
async function aiAnswer(ws, c, raw, product) {
  const r = await ai.reply(ws, c, raw, { product });
  if (!r || (!r.text && !r.products.length)) return false;
  if (r.text) await say(ws, c, { type: 'text', text: r.text });
  for (const id of r.products) await sendProduct(ws, c, id, { intro: false });
  if (r.order) await order(ws, c, r.order);
  else if (r.handoff) needsYou(ws, c);
  return true;
}
const aiMode = (ws) => (ai.enabled(ws) ? ws.get('ai_mode') : 'off');

// ---------- the conversation ----------
async function converse(ws, c, raw, button, first) {
  const a = nlu.analyse(raw);
  c._svc = ws.get('business_type') === 'services';
  c._both = ws.get('business_type') === 'both';
  c._book = c._svc || c._both; // appointments possible
  c._lang = languages.choose(ws, c, raw, button);
  if (c.lang !== c._lang) {
    c.lang = c._lang;
    if (!c.sim) ws.save('contacts');
  }
  const has = (i) => a.intents.includes(i);
  const exactIn = (key) => Boolean(a.text) && ws.list(key).some((k) => nlu.analyse(k).text === a.text);

  // 1. Opt-out / opt-in (WhatsApp policy — protects your quality rating)
  if (exactIn('optout_keywords')) {
    c.opted_out = true;
    if (!c.sim) ws.save('contacts');
    return say(ws, c, { type: 'text', text: S(ws, c, 'optout_text'), allowOptedOut: true });
  }
  if (c.opted_out) {
    if (exactIn('optin_keywords')) {
      c.opted_out = false;
      if (!c.sim) ws.save('contacts');
      await say(ws, c, { type: 'text', text: ws.get('optin_text') });
    }
    return;
  }
  // A flow asked this customer a question ("Wait for the answer"): their answer goes to the flow
  if (await workflows().takeReply(ws, c, raw, button)) return;
  // 2. A person has taken over this chat (or just replied from the phone). A tap on a workflow's own
  //    button (e.g. a review "😍 Loved it") still gets its reply; typed messages are left to your team.
  if ((c.bot_paused || (c.paused_until && Date.now() < Date.parse(c.paused_until))) && button)
    if (await workflows().startByKeyword(ws, c, raw, button, { buttonOnly: true })) return;
  if (c.bot_paused) return;
  if (c.paused_until && Date.now() < Date.parse(c.paused_until)) return;

  // 3. Taps on our own buttons / list
  if (button) {
    if (button === 'menu') return sendMenu(ws, c);
    if (button.startsWith('menu:')) return sendMenu(ws, c, Number(button.slice(5)) || 1);
    if (button === 'agent') return handoff(ws, c);
    if (button.startsWith('p:')) {
      // they picked a product after we asked "which one?" — answer the original question
      const p = ws.products.find((x) => x.id === Number(button.slice(2)) && x.active);
      const q = c.pending_q && Date.now() - Date.parse(c.pending_at || 0) < 3600e3 ? c.pending_q : null;
      c.pending_q = null;
      if (p && q && q.length) {
        remember(ws, c, p);
        for (const intent of q) if ((await answerProduct(ws, c, p, intent)) === 'full') return;
        return;
      }
      return sendProduct(ws, c, button.slice(2), { intro: false });
    }
    if (button.startsWith('order:')) return order(ws, c, button.slice(6));
    if (button.startsWith('slot:')) {
      const [date, time] = button.slice(5).split(' ');
      if (!openBooking(c)) c.booking = { service: (contextProduct(ws, c) || {}).id || null, when: '', at: nowIso() };
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time) && !appt.problem(ws, date, time))
        return finishBooking(ws, c, '', { date, time });
      return tryBook(ws, c, `${date} ${time}`.replace(/(\d{4})-(\d{2})-(\d{2})/, '$3/$2/$1'));
    }
    if (button.startsWith('book:')) {
      const p = ws.products.find((x) => x.id === Number(button.slice(5)) && x.active);
      const when = (openBooking(c) || {}).when || '';
      if (p && when) {
        c.booking = { service: p.id, when, at: nowIso() };
        remember(ws, c, p);
        return tryBook(ws, c, when);
      }
      return startBooking(ws, c, p || null);
    }
  }

  // AI brain, "full" mode: the AI answers every message; your flows and the built-in brain stay off.
  // (Opt-out, a person taking over and taps on product / order buttons above still work.)
  if (aiMode(ws) === 'full') {
    if (!a.text) return needsYou(ws, c, 'Sent a voice note, photo or file');
    if (has('agent') || ws.list('handoff_keywords').some((k) => nlu.contains(a.text, a.tokens, k)))
      return handoff(ws, c);
    if (await aiAnswer(ws, c, raw, contextProduct(ws, c))) return;
    if (ws.get('ai_fallback') === 'team') return handoff(ws, c, undefined, 'The AI is unavailable');
    // otherwise the built-in brain answers below, so the customer is never left waiting
  }

  // Service businesses: an urgent / emergency message goes straight to the team
  if (c._book && has('urgent')) {
    addTag(ws, c, 'urgent');
    return handoff(ws, c, L(c).urgent, 'Urgent: ' + raw.slice(0, 80));
  }
  // An appointment request in progress: this message is probably the day / time (or the service)
  const bk = c._book && a.text ? openBooking(c) : null;
  if (bk) {
    if (has('no') && !services.hasWhen(raw)) {
      c.booking = null;
      if (!c.sim) ws.save('contacts');
      return say(ws, c, { type: 'text', text: L(c).book_cancel });
    }
    if (!bk.service) {
      const pick = nlu.findProducts(
        ws.products.filter((x) => x.active),
        a,
      );
      if (pick.length === 1) {
        bk.service = pick[0].id;
        remember(ws, c, pick[0]);
        if (bk.when || services.hasWhen(raw)) return tryBook(ws, c, bk.when || raw);
        return say(ws, c, { type: 'text', text: L(c).book_when }, { product: pick[0].name });
      }
    } else {
      const question = a.intents.some((i) => !['yes', 'ok', 'order', 'thanks', 'greeting'].includes(i));
      if (services.hasWhen(raw) || (!question && raw.length <= 80 && /\d/.test(raw))) return tryBook(ws, c, raw);
    }
    // otherwise it's a question: answer it below and keep the booking open
  }

  // 4. Your workflows started by words or a button, then your own rules (lowest priority number first)
  if (await workflows().startByKeyword(ws, c, raw, button)) return;
  const rules = (ws.rules || [])
    .filter((r) => r.active)
    .sort((x, y) => (x.priority ?? 100) - (y.priority ?? 100) || x.id - y.id);
  for (const r of rules) if (ruleMatches(r, a, raw, button, first)) return runActions(ws, c, r.actions);

  // 5. Wants a person
  if (has('agent') || ws.list('handoff_keywords').some((k) => nlu.contains(a.text, a.tokens, k))) return handoff(ws, c);

  const active = ws.products.filter((p) => p.active);
  const found = nlu.findProducts(active, a);
  const mentioned = found[0] || null;
  const ctx = contextProduct(ws, c);
  const product = mentioned || ctx || (active.length === 1 ? active[0] : null);

  // AI brain, "smart" mode: free-form questions go to the AI (first-ever message still gets the welcome)
  if (
    aiMode(ws) === 'smart' &&
    a.text &&
    !button &&
    !(first && ws.get('welcome_enabled') === '1') &&
    !exactIn('menu_keywords')
  ) {
    if (await aiAnswer(ws, c, raw, contextProduct(ws, c))) return;
  }

  // 6. Custom questions you added to a product or to your business answers (most specific first)
  if (product) {
    const custom = (product.answers || []).find(
      (x) => x.intent === 'custom' && x.words && nlu.matchesWords(a, x.words),
    );
    if (custom) {
      remember(ws, c, product);
      return sendAnswer(ws, c, custom, { product: product.name, price: product.price });
    }
  }
  const gcustom = (ws.faq || []).find((x) => x.intent === 'custom' && x.words && nlu.matchesWords(a, x.words));
  if (gcustom) return sendAnswer(ws, c, gcustom);

  // Service businesses: "book an appointment (for Saturday)" → start the appointment request
  if (
    c._book &&
    has('order') &&
    !a.intents.some((i) => ['price', 'stock'].includes(i)) &&
    // products and services: "book an appointment" books; "I want to order the saree" orders
    (c._svc || services.BOOK_RE.test(raw) || (mentioned ? mentioned.kind === 'service' : ctx && ctx.kind === 'service'))
  )
    return startBooking(ws, c, mentioned || ctx || null, raw);

  // 7. Questions about a product: price, size, colour, stock, photos, order, delivery…
  const productQs = a.intents.filter(
    (i) =>
      nlu.INTENTS[i].product ||
      ((i === 'delivery' || i === 'payment' || i === 'returns') &&
        product &&
        (product.answers || []).some((x) => x.intent === i)),
  );
  if (productQs.length) {
    if (!product) {
      // "what's the price?" but we don't know which product yet
      c.pending_q = productQs.slice(0, 3);
      c.pending_at = nowIso();
      if (!c.sim) ws.save('contacts');
      const recent = recentChoices(ws, c);
      if (recent.length > 1)
        return say(ws, c, {
          type: 'list',
          header: L(c).which,
          body: fill(ws, nlu.variant(V(c, 'ask_which')), c),
          button: L(c).choose,
          sections: [
            {
              title: L(c).list_section || 'Products',
              rows: recent.map((p) => ({
                id: `p:${p.id}`,
                title: p.name.slice(0, 24),
                ...(p.price ? { description: String(p.price).slice(0, 72) } : {}),
              })),
            },
          ],
        });
      if (active.length) return sendMenu(ws, c, 1, fill(ws, nlu.variant(V(c, 'ask_which')), c));
    } else {
      if (found.length > 1 && !nlu.contains(a.text, a.tokens, found[0].name)) {
        rememberChoices(ws, c, found);
        c.pending_q = productQs.slice(0, 3);
        c.pending_at = nowIso();
        if (!c.sim) ws.save('contacts');
        return say(ws, c, {
          type: 'list',
          header: L(c).which,
          body: L(c).which_one,
          button: L(c).choose,
          sections: [
            {
              title: L(c).list_section || 'Products',
              rows: found.slice(0, 10).map((p) => ({
                id: `p:${p.id}`,
                title: p.name.slice(0, 24),
                ...(p.price ? { description: String(p.price).slice(0, 72) } : {}),
              })),
            },
          ],
        });
      }
      remember(ws, c, product);
      if (a.greeted || first) await say(ws, c, { type: 'text', text: V(c, 'hello') });
      let full = false;
      for (const intent of productQs.slice(0, 3)) {
        const r = await answerProduct(ws, c, product, intent);
        if (r === 'full') {
          full = true;
          break;
        }
      }
      // then any general questions in the same message (e.g. "price and delivery?")
      for (const intent of a.intents.filter((i) => !productQs.includes(i) && !nlu.INTENTS[i].chat).slice(0, 2)) {
        const faq = globalAnswer(ws, intent);
        if (faq) await sendAnswer(ws, c, faq, { product: product.name, price: product.price });
      }
      if (!full && productQs.includes('price') && ws.get('human_mode') === '1' && !productQs.includes('order')) {
        offer(ws, c, product);
        await say(ws, c, {
          type: 'buttons',
          text: V(c, 'order_q'),
          buttons: [
            { id: `order:${product.id}`, title: L(c).b_order },
            { id: `p:${product.id}`, title: L(c).b_details },
            { id: 'menu', title: L(c).b_more },
          ],
        });
      }
      return;
    }
  }

  // 8. Just mentioned a product -> full details (photo, video, voice note, order buttons)
  if (mentioned) {
    if (found.length > 1 && !nlu.contains(a.text, a.tokens, found[0].name)) {
      rememberChoices(ws, c, found);
      return say(ws, c, {
        type: 'list',
        header: L(c).which,
        body: L(c).which_one,
        button: L(c).choose,
        sections: [
          {
            title: L(c).list_section || 'Products',
            rows: found.slice(0, 10).map((p) => ({
              id: `p:${p.id}`,
              title: p.name.slice(0, 24),
              ...(p.price ? { description: String(p.price).slice(0, 72) } : {}),
            })),
          },
        ],
      });
    }
    return sendProduct(ws, c, mentioned.id);
  }

  // 9. General business questions (delivery, payment, returns, address, timings)
  const general = a.intents.filter((i) => !nlu.INTENTS[i].product && !nlu.INTENTS[i].chat && i !== 'agent');
  if (general.length) {
    let sent = false;
    for (const intent of general.slice(0, 3)) {
      const faq = globalAnswer(ws, intent);
      if (faq) {
        await sendAnswer(ws, c, faq);
        sent = true;
      }
    }
    if (!sent) {
      if (aiMode(ws) === 'assist' && (await aiAnswer(ws, c, raw))) return;
      needsYou(ws, c);
      await say(ws, c, { type: 'text', text: V(c, 'check_later_general') });
    }
    return;
  }

  // 10. First message -> welcome + product list
  if (first && ws.get('welcome_enabled') === '1') {
    await say(ws, c, { type: 'text', text: S(ws, c, 'welcome_text') });
    return sendMenu(ws, c);
  }

  // 11. Yes / no right after we offered something
  if (has('yes') && offered(c)) return order(ws, c, offered(c));
  if (has('yes') || has('ok')) return say(ws, c, { type: 'text', text: V(c, 'yes') });
  if (has('no')) return say(ws, c, { type: 'text', text: V(c, 'no') });

  // 12. Small talk like a person
  for (const k of ['bot', 'howareyou', 'thanks', 'bye']) if (has(k)) return say(ws, c, { type: 'text', text: V(c, k) });
  if (has('greeting') || exactIn('menu_keywords')) {
    if (has('greeting')) await say(ws, c, { type: 'text', text: V(c, 'greeting') });
    return sendMenu(ws, c);
  }

  // 13. Didn't understand: reply kindly (with cooldown so we never spam) and flag the chat for you
  if (a.text && aiMode(ws) !== 'off' && (await aiAnswer(ws, c, raw, contextProduct(ws, c)))) return;
  if (a.text && ws.get('fallback_enabled') === '1') {
    needsYou(ws, c);
    const cool = Number(ws.get('fallback_cooldown_min') || 10) * 60000;
    if (c.last_fallback_at && Date.now() - Date.parse(c.last_fallback_at) < cool) return;
    c.last_fallback_at = nowIso();
    if (!c.sim) ws.save('contacts');
    await say(ws, c, {
      type: 'buttons',
      text: S(ws, c, 'fallback_text'),
      buttons: [
        { id: 'menu', title: L(c).b_view },
        { id: 'agent', title: L(c).b_agent },
      ],
    });
  }
}

/** Called for every new incoming customer message. */
function handle(ws, contactId, { text = '', button = null, first = false }) {
  return enqueue(`${ws.id}:${contactId}`, async () => {
    const c = ws.contact(contactId);
    if (!c || ws.get('bot_enabled') !== '1') return;
    // contacts created by another system through the API (e.g. staff from an HRM): their replies go to you
    if (c.source === 'api' && ws.get('api_bot_reply') !== '1') {
      c.needs_reply = true;
      ws.save('contacts');
      return;
    }
    const before = workflows().snapshot(c);
    try {
      await converse(ws, c, text, button, first);
    } finally {
      workflows().changed(ws, c, before); // tags or stage changed: start those workflows
    }
  });
}

/** A cart sent from the WhatsApp catalog: hot lead, tagged, handed to you, confirmed to the customer.
 *  (Named cartOrder: a second function called "order" here would silently replace the one above.) */
function cartOrder(ws, contactId, cart) {
  return enqueue(`${ws.id}:${contactId}`, async () => {
    const c = ws.contact(contactId);
    if (!c) return;
    const names = ((cart && cart.product_items) || []).map((it) => {
      const p = ws.products.find((x) => x.retailer_id && x.retailer_id === it.product_retailer_id);
      return p ? p.name : it.product_retailer_id;
    });
    const before = workflows().snapshot(c);
    c.stage = 'hot lead';
    c.last_order_at = nowIso();
    for (const n of names) addTag(ws, c, 'ordered: ' + n);
    setImmediate(() => workflows().changed(ws, c, before));
    c._lang = c.lang || languages.defaultLang(ws);
    if (ws.get('bot_enabled') !== '1' || c.opted_out) {
      c.needs_reply = true;
      ws.save('contacts');
      return;
    }
    await handoff(ws, c, fill(ws, L(c).cart_received, c, { product: names.join(', ') }), 'New cart order');
  });
}

/** "Test your bot": run the same brain on a pretend customer and return what it would send. */
async function simulate(ws, c, { text = '', button = null }) {
  c.sim = [];
  const first = !c.sim_started;
  c.sim_started = true;
  if (ws.get('bot_enabled') !== '1') return [{ type: 'note', text: 'The bot is switched off in Settings.' }];
  c.sim_history = c.sim_history || []; // the test chat's own history, for the AI
  await converse(ws, c, text, button, first);
  const out = c.sim;
  delete c.sim;
  c.sim_history.push(
    { direction: 'in', body: text },
    ...out.map((o) => ({ direction: 'out', body: o.text || o.body || o.caption || '' })),
  );
  c.sim_history = c.sim_history.slice(-14);
  return out;
}

module.exports = { handle, simulate, sendProduct, sendMenu, fill, addTagPublic: addTag, order: cartOrder };
