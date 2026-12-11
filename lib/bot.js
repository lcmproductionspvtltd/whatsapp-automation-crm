// Automation engine: decides what the bot replies to each incoming WhatsApp message.
'use strict';
const messenger = require('./messenger');
const { norm, hasPhrase, sleep, nowIso } = require('./util');

const queues = new Map(); // one customer at a time, so replies never get mixed up
function enqueue(key, fn) {
  const next = (queues.get(key) || Promise.resolve()).then(fn).catch((e) => console.error('[bot]', e.message));
  queues.set(key, next);
  next.finally(() => { if (queues.get(key) === next) queues.delete(key); });
  return next;
}

function fill(ws, text, c) {
  return String(text || '')
    .replace(/\{\{\s*name\s*\}\}/gi, c.name || c.profile_name || 'there')
    .replace(/\{\{\s*business\s*\}\}/gi, ws.get('business_name'))
    .replace(/\{\{\s*phone\s*\}\}/gi, c.wa_id);
}

async function say(ws, c, spec) {
  const since = Date.now() - 60000;
  const recent = ws.chat(c.id).filter((m) => m.source === 'bot' && Date.parse(m.created_at) > since).length;
  if (recent >= Number(ws.get('max_bot_msgs_per_min') || 8)) { console.warn(`[bot] rate limit for ${c.wa_id}`); return; }
  for (const k of ['text', 'caption', 'body']) if (spec[k]) spec[k] = fill(ws, spec[k], c);
  try { await messenger.send(ws, c.id, spec, 'bot'); } catch (e) { console.error('[bot] send:', e.message); }
  await sleep(Number(ws.get('send_delay_ms') || 0));
}

function caption(p) {
  const l = [`*${p.name}*`];
  if (p.price) l.push(`💰 Price: ${p.price}`);
  if (p.sku) l.push(`SKU: ${p.sku}`);
  if (p.description) l.push('', p.description);
  if (p.link) l.push('', `🔗 ${p.link}`);
  return l.join('\n');
}

async function sendProduct(ws, c, id) {
  const p = ws.products.find((x) => x.id === Number(id) && x.active);
  if (!p) return say(ws, c, { type: 'text', text: 'Sorry, that product is not available right now.' });
  if (p.image_file) await say(ws, c, { type: 'image', file: p.image_file, caption: caption(p) });
  else await say(ws, c, { type: 'text', text: caption(p) });
  if (p.video_file) await say(ws, c, { type: 'video', file: p.video_file });
  if (p.audio_file) await say(ws, c, { type: 'audio', file: p.audio_file });
  if (p.document_file) await say(ws, c, { type: 'document', file: p.document_file, filename: p.name + (p.document_file.match(/\.\w+$/) || [''])[0] });
  await say(ws, c, { type: 'buttons', text: `Would you like to order *${p.name}*?`, buttons: [
    { id: `order:${p.id}`, title: '✅ Order now' }, { id: 'menu', title: '🛍️ More products' }, { id: 'agent', title: '👤 Talk to agent' },
  ] });
}

async function sendMenu(ws, c, page = 1) {
  const all = ws.products.filter((p) => p.active).sort((a, b) => (a.sort || 0) - (b.sort || 0) || a.id - b.id);
  if (!all.length) return say(ws, c, { type: 'text', text: 'Our product list is being updated. A team member will help you shortly.' });
  const per = 9;
  const rows = all.slice((page - 1) * per, page * per).map((p) => {
    const r = { id: `p:${p.id}`, title: p.name.slice(0, 24) };
    const d = [p.price, p.description].filter(Boolean).join(' · ').slice(0, 72);
    if (d) r.description = d;
    return r;
  });
  if (all.length > page * per) rows.push({ id: `menu:${page + 1}`, title: 'More products ▶' });
  await say(ws, c, { type: 'list', header: ws.get('menu_header'), body: ws.get('menu_body'), button: 'View products', sections: [{ title: 'Products', rows }] });
}

async function handoff(ws, c, text) {
  c.bot_paused = true;
  ws.save('contacts');
  await say(ws, c, { type: 'text', text: text || ws.get('handoff_text') });
}

function addTag(ws, c, tag) {
  const tags = new Set(String(c.tags || '').split(',').map((t) => t.trim()).filter(Boolean));
  tags.add(tag.trim());
  c.tags = [...tags].join(', ');
  ws.save('contacts');
}

async function order(ws, c, id) {
  const p = ws.products.find((x) => x.id === Number(id));
  c.stage = 'hot lead';
  if (p) addTag(ws, c, 'wants: ' + p.name);
  await handoff(ws, c, `Great choice! 🎉 We have noted your interest in *${p ? p.name : 'this product'}*. Our team will confirm price, delivery and payment with you here shortly.`);
}

async function runActions(ws, c, actions) {
  for (const a of actions || []) {
    switch (a.type) {
      case 'text': if (a.text) await say(ws, c, { type: 'text', text: a.text }); break;
      case 'image': case 'audio': case 'video': case 'document':
        if (a.file) await say(ws, c, { type: a.type, file: a.file, caption: a.caption, filename: a.filename });
        break;
      case 'product': await sendProduct(ws, c, a.product_id); break;
      case 'menu': await sendMenu(ws, c); break;
      case 'buttons': {
        const btns = (a.buttons || []).filter((b) => b && b.title).map((b, i) => ({ id: b.id || `btn:${i}:${b.title}`, title: b.title }));
        if (btns.length && a.text) await say(ws, c, { type: 'buttons', text: a.text, buttons: btns });
        break;
      }
      case 'handoff': await handoff(ws, c, a.text); break;
      case 'tag': if (a.value) addTag(ws, c, a.value); break;
      case 'stage': if (a.value) { c.stage = a.value; ws.save('contacts'); } break;
    }
  }
}

function ruleMatches(r, text, raw, btn, first) {
  const v = String(r.trigger_value || '');
  const parts = v.split(',').map((s) => s.trim()).filter(Boolean);
  switch (r.trigger_type) {
    case 'first_message': return first;
    case 'button': return btn != null && btn === v;
    case 'exact': return parts.some((k) => norm(k) === text);
    case 'starts_with': return parts.some((k) => norm(k) && text.startsWith(norm(k)));
    case 'contains': return parts.some((k) => hasPhrase(text, k));
    case 'regex': try { return Boolean(v) && new RegExp(v, 'iu').test(raw); } catch { return false; }
  }
  return false;
}

function matchProducts(ws, text) {
  if (!text) return [];
  const out = [];
  for (const p of ws.products.filter((x) => x.active)) {
    const keys = [p.name, p.sku, ...String(p.keywords || '').split(',')].map((k) => String(k || '').trim()).filter(Boolean);
    let best = 0;
    for (const k of keys) if (hasPhrase(text, k)) best = Math.max(best, norm(k).length);
    if (best) out.push({ p, s: best });
  }
  return out.sort((a, b) => b.s - a.s).map((x) => x.p);
}

/** Called for every new incoming customer message. */
function handle(ws, contactId, { text: raw = '', button = null, first = false }) {
  return enqueue(`${ws.id}:${contactId}`, async () => {
    const c = ws.contact(contactId);
    if (!c || ws.get('bot_enabled') !== '1') return;
    const text = norm(raw);
    const exactIn = (key) => Boolean(text) && ws.list(key).some((k) => norm(k) === text);

    // 1. Opt-out / opt-in (WhatsApp policy — protects your quality rating)
    if (exactIn('optout_keywords')) {
      c.opted_out = true; ws.save('contacts');
      return say(ws, c, { type: 'text', text: ws.get('optout_text'), allowOptedOut: true });
    }
    if (c.opted_out) {
      if (exactIn('optin_keywords')) { c.opted_out = false; ws.save('contacts'); await say(ws, c, { type: 'text', text: ws.get('optin_text') }); }
      return;
    }
    // 2. A person has taken over this chat
    if (c.bot_paused) return;

    // 3. Taps on our own buttons / list
    if (button) {
      if (button === 'menu') return sendMenu(ws, c);
      if (button.startsWith('menu:')) return sendMenu(ws, c, Number(button.slice(5)) || 1);
      if (button === 'agent') return handoff(ws, c);
      if (button.startsWith('p:')) return sendProduct(ws, c, button.slice(2));
      if (button.startsWith('order:')) return order(ws, c, button.slice(6));
    }

    // 4. Custom flows (lowest priority number first)
    const rules = ws.rules.filter((r) => r.active).sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100) || a.id - b.id);
    for (const r of rules) if (ruleMatches(r, text, raw, button, first)) return runActions(ws, c, r.actions);

    // 5. Asks for a human
    if (text && ws.list('handoff_keywords').some((k) => hasPhrase(text, k))) return handoff(ws, c);

    // 6. Product enquiry -> photo + details + video + voice note + order buttons
    const found = matchProducts(ws, text);
    if (found.length === 1 || (found.length > 1 && hasPhrase(text, found[0].name))) return sendProduct(ws, c, found[0].id);
    if (found.length > 1) {
      return say(ws, c, { type: 'list', header: 'Matching products', body: 'I found a few products for that. Pick one:', button: 'Choose',
        sections: [{ title: 'Products', rows: found.slice(0, 10).map((p) => ({ id: `p:${p.id}`, title: p.name.slice(0, 24), ...(p.price ? { description: String(p.price).slice(0, 72) } : {}) })) }] });
    }

    // 7. First message / greeting -> welcome + product list
    const welcome = first && ws.get('welcome_enabled') === '1';
    if (welcome || exactIn('menu_keywords')) {
      if (welcome) await say(ws, c, { type: 'text', text: ws.get('welcome_text') });
      return sendMenu(ws, c);
    }

    // 8. Fallback, with cooldown so the bot never spams
    if (text && ws.get('fallback_enabled') === '1') {
      const cool = Number(ws.get('fallback_cooldown_min') || 10) * 60000;
      if (c.last_fallback_at && Date.now() - Date.parse(c.last_fallback_at) < cool) return;
      c.last_fallback_at = nowIso(); ws.save('contacts');
      await say(ws, c, { type: 'buttons', text: ws.get('fallback_text'), buttons: [{ id: 'menu', title: '🛍️ View products' }, { id: 'agent', title: '👤 Talk to agent' }] });
    }
  });
}

module.exports = { handle, sendProduct, sendMenu };
