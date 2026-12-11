// Automation engine: decides what to reply to each incoming WhatsApp message,
// and sends it the way a person would (typing indicator, natural pauses, varied wording).
'use strict';
const messenger = require('./messenger');
const wa = require('./wa');
const brain = require('./brain');
const { sleep, nowIso } = require('./util');

const queues = new Map(); // one customer at a time, so replies never get mixed up
function enqueue(key, fn) {
  const next = (queues.get(key) || Promise.resolve()).then(fn).catch((e) => console.error('[bot]', e.message));
  queues.set(key, next);
  next.finally(() => { if (queues.get(key) === next) queues.delete(key); });
  return next;
}

const CONTEXT_MS = 6 * 3600e3; // remember the product being discussed for 6 hours
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Built-in human-sounding replies. {{name}} {{business}} {{persona}} {{greeting}} {{product}} {{price}} are filled in.
const SMALL_TALK = {
  greeting: ['{{greeting}} {{name}}! 😊 How can I help you today?', 'Hi {{name}}! 👋 What are you looking for today?', 'Hello {{name}}! Nice to hear from you 😊 How can I help?'],
  thanks: ["You're welcome, {{name}}! 😊", 'Happy to help! 🙏 Let me know if you need anything else.', 'Anytime! 😊'],
  bye: ['Bye {{name}}, have a lovely day! 👋', 'Take care! Message us anytime 😊', 'Thank you for chatting with us! 🙏'],
  howareyou: ["I'm doing great, thanks for asking! 😊 How can I help you today?", 'All good here, thank you! What can I do for you?'],
  // Honest by design: the assistant never claims to be a human.
  bot: ["I'm {{persona}}, {{business}}'s virtual assistant 🤖 I can answer most questions right away — and if you'd like a person, just type *agent* and our team will reply here."],
  yes: ['👍 Great! Anything else I can help you with?', 'Perfect 😊 Let me know if you need anything else.'],
  no: ['No problem at all! 😊 Let me know if you\'d like to see anything else.', 'Sure, no worries! I\'m here if you need anything.'],
  ask_which: ['Sure! Which product are you asking about? 😊', 'Happy to help — which product do you mean?'],
  check_later: ["Good question! Let me check the {{topic}} for *{{product}}* and get back to you shortly 🙏", "Let me confirm the {{topic}} for *{{product}}* with the team — I'll reply here in a moment."],
  check_later_general: ["Let me check that and get back to you shortly 🙏", "Good question — I'll confirm with the team and reply here soon."],
};
const AUTO = {
  price: ['*{{product}}* is {{price}} 😊', 'The price of *{{product}}* is {{price}}.', '*{{product}}* — {{price}} only 😊'],
  stock: ['Yes, *{{product}}* is available ✅', 'Yes! *{{product}}* is in stock right now 😊'],
  order_q: ['Would you like to order it? 😊', 'Shall I book one for you?'],
};

// Malayalam versions, used when the customer writes in Malayalam (or the default language is Malayalam)
const ML = {
  greeting: ['നമസ്കാരം {{name}}! 😊 എങ്ങനെ സഹായിക്കാം?', 'ഹായ് {{name}}! 👋 എന്താണ് അന്വേഷിക്കുന്നത്?'],
  thanks: ['സന്തോഷം {{name}}! 😊', 'എപ്പോഴും സ്വാഗതം 🙏 വേറെ എന്തെങ്കിലും വേണമെങ്കിൽ പറയൂ.'],
  bye: ['ശരി {{name}}, നല്ലൊരു ദിവസം ആശംസിക്കുന്നു! 👋', 'വീണ്ടും കാണാം 😊 എപ്പോൾ വേണമെങ്കിലും മെസ്സേജ് ചെയ്യൂ.'],
  howareyou: ['സുഖമാണ്, ചോദിച്ചതിന് നന്ദി! 😊 എങ്ങനെ സഹായിക്കാം?'],
  bot: ['ഞാൻ {{persona}}, {{business}}-ന്റെ വെർച്വൽ അസിസ്റ്റന്റ് ആണ് 🤖 മിക്ക ചോദ്യങ്ങൾക്കും ഉടൻ മറുപടി തരാം — ഒരാളുമായി സംസാരിക്കണമെങ്കിൽ *agent* എന്ന് ടൈപ്പ് ചെയ്യൂ.'],
  yes: ['👍 ശരി! വേറെ എന്തെങ്കിലും സഹായം വേണോ?', 'ഓക്കേ 😊 വേറെ എന്തെങ്കിലും വേണമെങ്കിൽ പറയൂ.'],
  no: ['കുഴപ്പമില്ല! 😊 വേറെ എന്തെങ്കിലും കാണണമെങ്കിൽ പറയൂ.'],
  ask_which: ['തീർച്ചയായും! ഏത് പ്രോഡക്റ്റിനെക്കുറിച്ചാണ് ചോദിക്കുന്നത്? 😊'],
  check_later: ['നല്ല ചോദ്യം! *{{product}}*-ന്റെ {{topic}} പരിശോധിച്ച് ഉടൻ മറുപടി തരാം 🙏'],
  check_later_general: ['അത് പരിശോധിച്ച് ഉടൻ മറുപടി തരാം 🙏'],
  price: ['*{{product}}*-ന്റെ വില {{price}} ആണ് 😊', '*{{product}}* — {{price}} മാത്രം 😊'],
  stock: ['ഉണ്ട്, *{{product}}* സ്റ്റോക്കിൽ ഉണ്ട് ✅'],
  order_q: ['ഓർഡർ ചെയ്യട്ടെ? 😊', 'ഒന്ന് ബുക്ക് ചെയ്യട്ടെ?'],
  intro: ['തീർച്ചയായും! വിവരങ്ങൾ ഇതാ 👇', 'ഇതാ 😊'],
  hello: ['നമസ്കാരം {{name}}! 😊'],
  want_order: 'ഓർഡർ ചെയ്യണോ *{{product}}*?',
  ordered: 'നല്ല തിരഞ്ഞെടുപ്പ് 🎉 *{{product}}*-നുള്ള ഓർഡർ രേഖപ്പെടുത്തി. വില, ഡെലിവറി, പേയ്മെന്റ് എന്നിവ ഞങ്ങളുടെ ടീം ഉടൻ ഇവിടെ സ്ഥിരീകരിക്കും 🙏',
  which_one: 'കുറച്ച് പ്രോഡക്റ്റുകൾ കണ്ടു 😊 ഏതാണ് വേണ്ടത്?',
  unavailable: 'ക്ഷമിക്കണം, ആ പ്രോഡക്റ്റ് ഇപ്പോൾ ലഭ്യമല്ല 🙏',
  b_order: '✅ ഓർഡർ ചെയ്യാം', b_more: '🛍️ കൂടുതൽ', b_agent: '👤 സംസാരിക്കാം', b_details: '📷 വിവരങ്ങൾ', b_view: '🛍️ പ്രോഡക്റ്റുകൾ',
  list_button: 'പ്രോഡക്റ്റുകൾ', choose: 'തിരഞ്ഞെടുക്കൂ', which: 'ഏതാണ്?', more_rows: 'കൂടുതൽ ▶',
  topics: { price: 'വില', stock: 'ലഭ്യത', size: 'സൈസ്', colour: 'നിറങ്ങൾ', material: 'മെറ്റീരിയൽ', discount: 'ഓഫർ', delivery: 'ഡെലിവറി', payment: 'പേയ്മെന്റ്', returns: 'റിട്ടേൺ' },
};
const EN = {
  ...SMALL_TALK, ...AUTO,
  intro: ['Sure! Here are the details 😊', 'Of course! Sharing the details now 👇', 'Here you go 😊'],
  hello: ['{{greeting}} {{name}}! 😊', 'Hi {{name}}! 👋', 'Hello {{name}} 😊'],
  want_order: 'Would you like to order *{{product}}*?',
  ordered: "Great choice 🎉 I've noted your order for *{{product}}*. Our team will confirm price, delivery and payment with you here shortly 🙏",
  which_one: 'I found a few products for that 😊 Which one do you mean?',
  unavailable: 'Sorry, that product is not available right now 🙏',
  b_order: '✅ Order now', b_more: '🛍️ More products', b_agent: '👤 Talk to agent', b_details: '📷 See details', b_view: '🛍️ View products',
  list_button: 'View products', choose: 'Choose', which: 'Which one?', more_rows: 'More products ▶',
  topics: {},
};
const L = (c) => (c._lang === 'ml' ? ML : EN);
const V = (c, key) => [].concat(L(c)[key] || EN[key]).join('\n---\n');
// a setting with an optional Malayalam version (e.g. welcome_text / welcome_text_ml)
const S = (ws, c, key) => (c._lang === 'ml' && ws.get(key + '_ml')) || ws.get(key);

// ---------- helpers ----------
function greetingWord(ws) {
  let h = new Date().getHours();
  try { h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: ws.get('timezone') || 'Asia/Kolkata' }).format(new Date())); } catch { /* */ }
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
function greetingFor(ws, c) {
  return c && c._lang === 'ml' ? 'നമസ്കാരം' : greetingWord(ws);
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
    .replace(/\s+([!?.,])/g, '$1').replace(/ {2,}/g, ' ').replace(/^[,\s]+/, '');
}

// How long a person would take to type this
function typingDelay(ws, spec) {
  const min = Number(ws.get('typing_min_ms') || 1200), max = Number(ws.get('typing_max_ms') || 6000);
  let ms;
  if (spec.type === 'text' || spec.type === 'buttons') ms = 500 + String(spec.text || '').length * 38;
  else if (spec.type === 'list') ms = 1800;
  else if (spec.type === 'audio') ms = 2200;
  else ms = 1500;
  ms *= 0.8 + Math.random() * 0.4;
  return Math.round(Math.min(max, Math.max(min, ms)));
}

async function say(ws, c, spec, extra = {}) {
  for (const k of ['text', 'caption', 'body']) if (spec[k]) spec[k] = fill(ws, brain.variant(spec[k]) || spec[k], c, extra);
  if ((spec.type === 'text' && !spec.text) || (spec.type === 'buttons' && !spec.text)) return;
  const human = ws.get('human_mode') === '1';
  const delay = human ? typingDelay(ws, spec) : Number(ws.get('send_delay_ms') || 0);

  if (c.sim) { c.sim.push({ ...spec, delay }); return; } // "Test your bot" — nothing is sent

  const since = Date.now() - 60000;
  const recent = ws.chat(c.id).filter((m) => m.source === 'bot' && Date.parse(m.created_at) > since).length;
  if (recent >= Number(ws.get('max_bot_msgs_per_min') || 10)) { console.warn(`[bot] rate limit for ${c.wa_id}`); return; }

  if (human) {
    if (ws.get('typing_indicator') === '1' && c.last_in_wamid) wa.typing(ws, c.last_in_wamid);
    await sleep(delay);
  }
  try { await messenger.send(ws, c.id, spec, 'bot'); } catch (e) { console.error('[bot] send:', e.message); }
  if (!human) await sleep(delay);
}

function remember(ws, c, product) {
  c.ctx_product = product.id;
  c.ctx_at = nowIso();
  if (!c.sim) ws.save('contacts');
}
function contextProduct(ws, c) {
  if (!c.ctx_product || !c.ctx_at || Date.now() - Date.parse(c.ctx_at) > CONTEXT_MS) return null;
  return ws.products.find((p) => p.id === c.ctx_product && p.active) || null;
}
// Remember that we just asked "would you like to order X?" so a plain "yes" means yes
function offer(ws, c, p) { c.offer_product = p.id; c.offer_at = nowIso(); if (!c.sim) ws.save('contacts'); }
const offered = (c) => c.offer_product && c.offer_at && Date.now() - Date.parse(c.offer_at) < 3600e3 ? c.offer_product : null;

function needsYou(ws, c) {
  c.needs_reply = true;
  if (!c.sim) ws.save('contacts');
}

function caption(p) {
  const l = [`*${p.name}*`];
  if (p.price) l.push(`💰 ${p.price}`);
  if (p.description) l.push('', p.description);
  if (p.link) l.push('', `🔗 ${p.link}`);
  return l.join('\n');
}

// ---------- building blocks ----------
async function sendProduct(ws, c, id, { intro = true } = {}) {
  const p = ws.products.find((x) => x.id === Number(id) && x.active);
  if (!p) return say(ws, c, { type: 'text', text: L(c).unavailable });
  remember(ws, c, p);
  if (intro && ws.get('human_mode') === '1') await say(ws, c, { type: 'text', text: V(c, 'intro') });
  if (p.image_file) await say(ws, c, { type: 'image', file: p.image_file, caption: caption(p) });
  else await say(ws, c, { type: 'text', text: caption(p) });
  if (p.video_file) await say(ws, c, { type: 'video', file: p.video_file });
  if (p.audio_file) await say(ws, c, { type: 'audio', file: p.audio_file });
  if (p.document_file) await say(ws, c, { type: 'document', file: p.document_file, filename: p.name + (p.document_file.match(/\.\w+$/) || [''])[0] });
  offer(ws, c, p);
  await say(ws, c, { type: 'buttons', text: L(c).want_order, buttons: [
    { id: `order:${p.id}`, title: L(c).b_order }, { id: 'menu', title: L(c).b_more }, { id: 'agent', title: L(c).b_agent },
  ] }, { product: p.name });
}

async function sendMenu(ws, c, page = 1, intro) {
  const all = ws.products.filter((p) => p.active).sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.id - b.id);
  if (!all.length) return say(ws, c, { type: 'text', text: c._lang === 'ml' ? 'പ്രോഡക്റ്റ് ലിസ്റ്റ് അപ്ഡേറ്റ് ചെയ്യുകയാണ്. ഞങ്ങളുടെ ടീം ഉടൻ സഹായിക്കും 🙏' : 'Our product list is being updated. A team member will help you shortly 🙏' });
  const per = 9;
  const rows = all.slice((page - 1) * per, page * per).map((p) => {
    const r = { id: `p:${p.id}`, title: p.name.slice(0, 24) };
    const d = [p.price, p.description].filter(Boolean).join(' · ').slice(0, 72);
    if (d) r.description = d;
    return r;
  });
  if (all.length > page * per) rows.push({ id: `menu:${page + 1}`, title: L(c).more_rows });
  await say(ws, c, { type: 'list', header: S(ws, c, 'menu_header'), body: intro || S(ws, c, 'menu_body'), button: L(c).list_button, sections: [{ title: 'Products', rows }] });
}

async function handoff(ws, c, text) {
  c.bot_paused = true;
  c.needs_reply = true;
  if (!c.sim) ws.save('contacts');
  await say(ws, c, { type: 'text', text: text || S(ws, c, 'handoff_text') });
}

function addTag(ws, c, tag) {
  const tags = new Set(String(c.tags || '').split(',').map((t) => t.trim()).filter(Boolean));
  tags.add(tag.trim());
  c.tags = [...tags].join(', ');
  if (!c.sim) ws.save('contacts');
}

async function order(ws, c, id) {
  const p = ws.products.find((x) => x.id === Number(id));
  c.stage = 'hot lead';
  c.offer_product = null;
  if (p) addTag(ws, c, 'wants: ' + p.name);
  await handoff(ws, c, fill(ws, L(c).ordered, c, { product: p ? p.name : '' }));
}

/** Send a saved answer (text and/or voice note). */
async function sendAnswer(ws, c, ans, extra) {
  const text = (c._lang === 'ml' && ans.text_ml) || ans.text || ans.text_ml;
  if (text) await say(ws, c, { type: 'text', text }, extra);
  if (ans.voice) await say(ws, c, { type: 'audio', file: ans.voice });
  if (ans.image) await say(ws, c, { type: 'image', file: ans.image });
}

/** Answer one question (intent) about a product. Returns true if something was sent. */
async function answerProduct(ws, c, p, intent) {
  const extra = { product: p.name, price: p.price || '', topic: L(c).topics[intent] || (brain.INTENTS[intent] || {}).label?.toLowerCase() || '' };
  const own = (p.answers || []).find((a) => a.intent === intent && (a.text || a.text_ml || a.voice || a.image));
  if (own) { await sendAnswer(ws, c, own, extra); return true; }
  if (intent === 'media') { await sendProduct(ws, c, p.id, { intro: true }); return 'full'; }
  if (intent === 'order') { await order(ws, c, p.id); return 'full'; }
  if (intent === 'price') {
    if (p.price) { await say(ws, c, { type: 'text', text: V(c, 'price') }, extra); return true; }
    needsYou(ws, c);
    await say(ws, c, { type: 'text', text: V(c, 'check_later') }, extra);
    return true;
  }
  if (intent === 'stock') { await say(ws, c, { type: 'text', text: V(c, 'stock') }, extra); return true; }
  const faq = globalAnswer(ws, intent);
  if (faq) { await sendAnswer(ws, c, faq, extra); return true; }
  // We don't know — say so like a person would, and flag the chat for the team
  needsYou(ws, c);
  await say(ws, c, { type: 'text', text: V(c, 'check_later') }, extra);
  return true;
}

const globalAnswer = (ws, intent) => (ws.faq || []).find((f) => f.intent === intent && (f.text || f.text_ml || f.voice || f.image));

// ---------- custom flows (your own rules) ----------
async function runActions(ws, c, actions) {
  for (const a of actions || []) {
    switch (a.type) {
      case 'text': if (a.text) await say(ws, c, { type: 'text', text: a.text }); break;
      case 'image': case 'audio': case 'video': case 'document':
        if (a.file) await say(ws, c, { type: a.type, file: a.file, caption: a.caption, filename: a.filename });
        break;
      case 'product': await sendProduct(ws, c, a.product_id, { intro: false }); break;
      case 'menu': await sendMenu(ws, c); break;
      case 'buttons': {
        const btns = (a.buttons || []).filter((b) => b && b.title).map((b, i) => ({ id: b.id || `btn:${i}:${b.title}`, title: b.title }));
        if (btns.length && a.text) await say(ws, c, { type: 'buttons', text: a.text, buttons: btns });
        break;
      }
      case 'handoff': await handoff(ws, c, a.text); break;
      case 'tag': if (a.value) addTag(ws, c, a.value); break;
      case 'stage': if (a.value) { c.stage = a.value; if (!c.sim) ws.save('contacts'); } break;
    }
  }
}
function ruleMatches(r, a, raw, btn, first) {
  const v = String(r.trigger_value || '');
  const parts = v.split(',').map((s) => s.trim()).filter(Boolean);
  switch (r.trigger_type) {
    case 'first_message': return first;
    case 'button': return btn != null && btn === v;
    case 'exact': return parts.some((k) => brain.analyse(k).text === a.text);
    case 'starts_with': return parts.some((k) => { const n = brain.analyse(k).text; return n && a.text.startsWith(n); });
    case 'contains': return brain.matchesWords(a, v);
    case 'regex': try { return Boolean(v) && new RegExp(v, 'iu').test(raw); } catch { return false; }
  }
  return false;
}

// ---------- the conversation ----------
async function converse(ws, c, raw, button, first) {
  const a = brain.analyse(raw);
  const pref = ws.get('reply_language') || 'auto';
  if (pref === 'auto') { if (raw && !button) c._lang = brain.detectLang(raw) === 'ml' ? 'ml' : (c.lang === 'ml' && !/[a-z]{3}/i.test(raw) ? 'ml' : 'en'); else c._lang = c.lang || 'en'; }
  else c._lang = pref;
  if (c.lang !== c._lang) { c.lang = c._lang; if (!c.sim) ws.save('contacts'); }
  const has = (i) => a.intents.includes(i);
  const exactIn = (key) => Boolean(a.text) && ws.list(key).some((k) => brain.analyse(k).text === a.text);

  // 1. Opt-out / opt-in (WhatsApp policy — protects your quality rating)
  if (exactIn('optout_keywords')) {
    c.opted_out = true; if (!c.sim) ws.save('contacts');
    return say(ws, c, { type: 'text', text: S(ws, c, 'optout_text'), allowOptedOut: true });
  }
  if (c.opted_out) {
    if (exactIn('optin_keywords')) { c.opted_out = false; if (!c.sim) ws.save('contacts'); await say(ws, c, { type: 'text', text: ws.get('optin_text') }); }
    return;
  }
  // 2. A person has taken over this chat (or just replied from the phone)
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
        for (const intent of q) if (await answerProduct(ws, c, p, intent) === 'full') return;
        return;
      }
      return sendProduct(ws, c, button.slice(2), { intro: false });
    }
    if (button.startsWith('order:')) return order(ws, c, button.slice(6));
  }

  // 4. Your own flows (lowest priority number first)
  const rules = (ws.rules || []).filter((r) => r.active).sort((x, y) => (x.priority ?? 100) - (y.priority ?? 100) || x.id - y.id);
  for (const r of rules) if (ruleMatches(r, a, raw, button, first)) return runActions(ws, c, r.actions);

  // 5. Wants a person
  if (has('agent') || ws.list('handoff_keywords').some((k) => brain.contains(a.text, a.tokens, k))) return handoff(ws, c);

  const active = ws.products.filter((p) => p.active);
  const found = brain.findProducts(active, a);
  const mentioned = found[0] || null;
  const ctx = contextProduct(ws, c);
  const product = mentioned || ctx || (active.length === 1 ? active[0] : null);

  // 6. Custom questions you added to a product or to your business answers (most specific first)
  if (product) {
    const custom = (product.answers || []).find((x) => x.intent === 'custom' && x.words && brain.matchesWords(a, x.words));
    if (custom) { remember(ws, c, product); return sendAnswer(ws, c, custom, { product: product.name, price: product.price }); }
  }
  const gcustom = (ws.faq || []).find((x) => x.intent === 'custom' && x.words && brain.matchesWords(a, x.words));
  if (gcustom) return sendAnswer(ws, c, gcustom);

  // 7. Questions about a product: price, size, colour, stock, photos, order, delivery…
  const productQs = a.intents.filter((i) => brain.INTENTS[i].product || ((i === 'delivery' || i === 'payment' || i === 'returns') && product && (product.answers || []).some((x) => x.intent === i)));
  if (productQs.length) {
    if (!product) {
      // "what's the price?" but we don't know which product yet
      c.pending_q = productQs.slice(0, 3); c.pending_at = nowIso(); if (!c.sim) ws.save('contacts');
      if (active.length) return sendMenu(ws, c, 1, fill(ws, brain.variant(V(c, 'ask_which')), c));
    } else {
      if (found.length > 1 && !brain.contains(a.text, a.tokens, found[0].name)) {
        c.pending_q = productQs.slice(0, 3); c.pending_at = nowIso(); if (!c.sim) ws.save('contacts');
        return say(ws, c, { type: 'list', header: L(c).which, body: L(c).which_one, button: L(c).choose,
          sections: [{ title: 'Products', rows: found.slice(0, 10).map((p) => ({ id: `p:${p.id}`, title: p.name.slice(0, 24), ...(p.price ? { description: String(p.price).slice(0, 72) } : {}) })) }] });
      }
      remember(ws, c, product);
      if (a.greeted || first) await say(ws, c, { type: 'text', text: V(c, 'hello') });
      let full = false;
      for (const intent of productQs.slice(0, 3)) {
        const r = await answerProduct(ws, c, product, intent);
        if (r === 'full') { full = true; break; }
      }
      // then any general questions in the same message (e.g. "price and delivery?")
      for (const intent of a.intents.filter((i) => !productQs.includes(i) && !brain.INTENTS[i].chat).slice(0, 2)) {
        const faq = globalAnswer(ws, intent);
        if (faq) await sendAnswer(ws, c, faq, { product: product.name, price: product.price });
      }
      if (!full && productQs.includes('price') && ws.get('human_mode') === '1' && !productQs.includes('order')) {
        offer(ws, c, product);
        await say(ws, c, { type: 'buttons', text: V(c, 'order_q'), buttons: [{ id: `order:${product.id}`, title: L(c).b_order }, { id: `p:${product.id}`, title: L(c).b_details }, { id: 'menu', title: L(c).b_more }] });
      }
      return;
    }
  }

  // 8. Just mentioned a product -> full details (photo, video, voice note, order buttons)
  if (mentioned) {
    if (found.length > 1 && !brain.contains(a.text, a.tokens, found[0].name)) {
      return say(ws, c, { type: 'list', header: L(c).which, body: L(c).which_one, button: L(c).choose,
        sections: [{ title: 'Products', rows: found.slice(0, 10).map((p) => ({ id: `p:${p.id}`, title: p.name.slice(0, 24), ...(p.price ? { description: String(p.price).slice(0, 72) } : {}) })) }] });
    }
    return sendProduct(ws, c, mentioned.id);
  }

  // 9. General business questions (delivery, payment, returns, address, timings)
  const general = a.intents.filter((i) => !brain.INTENTS[i].product && !brain.INTENTS[i].chat && i !== 'agent');
  if (general.length) {
    let sent = false;
    for (const intent of general.slice(0, 3)) {
      const faq = globalAnswer(ws, intent);
      if (faq) { await sendAnswer(ws, c, faq); sent = true; }
    }
    if (!sent) { needsYou(ws, c); await say(ws, c, { type: 'text', text: V(c, 'check_later_general') }); }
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
  if (a.text && ws.get('fallback_enabled') === '1') {
    needsYou(ws, c);
    const cool = Number(ws.get('fallback_cooldown_min') || 10) * 60000;
    if (c.last_fallback_at && Date.now() - Date.parse(c.last_fallback_at) < cool) return;
    c.last_fallback_at = nowIso(); if (!c.sim) ws.save('contacts');
    await say(ws, c, { type: 'buttons', text: S(ws, c, 'fallback_text'), buttons: [{ id: 'menu', title: L(c).b_view }, { id: 'agent', title: L(c).b_agent }] });
  }
}

/** Called for every new incoming customer message. */
function handle(ws, contactId, { text = '', button = null, first = false }) {
  return enqueue(`${ws.id}:${contactId}`, async () => {
    const c = ws.contact(contactId);
    if (!c || ws.get('bot_enabled') !== '1') return;
    await converse(ws, c, text, button, first);
  });
}

/** "Test your bot": run the same brain on a pretend customer and return what it would send. */
async function simulate(ws, c, { text = '', button = null }) {
  c.sim = [];
  const first = !c.sim_started;
  c.sim_started = true;
  if (ws.get('bot_enabled') !== '1') return [{ type: 'note', text: 'The bot is switched off in Settings.' }];
  await converse(ws, c, text, button, first);
  const out = c.sim;
  delete c.sim;
  return out;
}

module.exports = { handle, simulate, sendProduct, sendMenu, SMALL_TALK };
