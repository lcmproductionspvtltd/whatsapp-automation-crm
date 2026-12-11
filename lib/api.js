// JSON API for the dashboard:  /api/<action>
'use strict';
const auth = require('./auth');
const store = require('./store');
const { getWs, initWs, deleteWs, DEFAULTS, SECRET_KEYS } = require('./ws');
const wa = require('./wa');
const bot = require('./bot');
const messenger = require('./messenger');
const { ALLOWED, kindOf, nowIso } = require('./util');
const ogg = require('./ogg');
const brain = require('./brain');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const fail = (msg, status = 400) => { throw new HttpError(status, msg); };

const STAGES = ['new', 'interested', 'hot lead', 'customer', 'lost'];
const windowOpen = messenger.windowOpen;
const isOwner = (acc) => acc && acc.role === 'owner';

const tunnel = require('./tunnel');
function baseUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  if (tunnel.url()) return tunnel.url();
  const proto = (req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http')).split(',')[0].trim();
  return `${proto}://${req.headers['x-forwarded-host'] || req.headers.host}`;
}

function maskedSettings(ws) {
  const out = {};
  for (const k of Object.keys(DEFAULTS)) {
    let v = ws.get(k);
    if (SECRET_KEYS.includes(k) && v) v = '••••••••' + (v.length > 12 ? v.slice(-4) : '');
    out[k] = v;
  }
  return out;
}

const handlers = {
  // ---------------- accounts & login ----------------
  'GET me': ({ acc, ws }) => ({
    account: auth.publicAccount(acc),
    needs_setup: auth.accounts().list.length === 0,
    allow_signup: auth.config().allow_signup,
    connected: ws ? ws.connected() : false,
    business_name: ws ? ws.get('business_name') : '',
    // public parts of the owner's Meta app, so the Connect page can show Meta's one-click signup
    meta: platform().app_id && platform().config_id ? { app_id: platform().app_id, config_id: platform().config_id, graph_version: platform().graph_version || 'v25.0' } : null,
  }),

  'POST signup': ({ body, res, secure }) => {
    const acc = auth.createAccount(body);
    initWs(acc.id, body.business || acc.business || acc.name);
    res.setHeader('Set-Cookie', auth.cookieHeader(auth.startSession(acc.id), secure));
    return { ok: true };
  },

  'POST login': ({ body, res, secure, ip }) => {
    const token = auth.login(body.username, body.password, ip);
    res.setHeader('Set-Cookie', auth.cookieHeader(token, secure));
    return { ok: true };
  },

  'POST logout': ({ req, res }) => { auth.endSession(req); res.setHeader('Set-Cookie', auth.cookieHeader(null)); return { ok: true }; },

  'POST password': ({ acc, body }) => { auth.changePassword(acc, body.current, body.password); return { ok: true }; },

  // ---------------- connect WhatsApp number ----------------
  'GET settings': ({ ws, req }) => ({ settings: maskedSettings(ws), webhook_url: baseUrl(req) + '/webhook', connected: ws.connected(), tunnel: tunnel.info(), public_url: baseUrl(req) }),

  'POST settings_save': ({ ws, body }) => {
    for (const [k, v] of Object.entries(body)) {
      if (!(k in DEFAULTS) || k === 'verify_token') continue;
      if (SECRET_KEYS.includes(k) && String(v).startsWith('••••')) continue; // unchanged secret
      ws.set(k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v).trim());
    }
    return { ok: true };
  },

  // Save the number's credentials and check them against WhatsApp right away
  'POST connect': async ({ ws, body }) => {
    const pid = String(body.phone_number_id || '').trim();
    if (!/^\d{6,}$/.test(pid)) fail('Phone number ID should be the long number from Meta → WhatsApp → API Setup (not your phone number).');
    const other = auth.accounts().list.find((a) => a.id !== ws.id && getWs(a.id).get('phone_number_id') === pid);
    if (other) fail('This WhatsApp number is already connected to another account.');
    const prev = { ...ws.settingsRaw };
    ws.set('phone_number_id', pid);
    ws.set('waba_id', String(body.waba_id || '').trim());
    if (body.access_token && !String(body.access_token).startsWith('••••')) ws.set('access_token', String(body.access_token).trim());
    if (body.app_secret !== undefined && !String(body.app_secret).startsWith('••••')) ws.set('app_secret', String(body.app_secret).trim());
    try {
      const info = await wa.phoneInfo(ws);
      ws.set('display_phone', info.display_phone_number || '');
      if (info.verified_name && ws.get('business_name') === DEFAULTS.business_name) ws.set('business_name', info.verified_name);
      return { ok: true, info };
    } catch (e) {
      Object.assign(ws.settingsRaw, prev); ws.save('settings'); // roll back bad credentials
      fail('WhatsApp did not accept these details: ' + e.message);
    }
  },

  // One-click connect through Meta's Embedded Signup popup (new number, or coexistence with the WhatsApp Business app)
  'POST embedded_signup': async ({ ws, body }) => {
    const P = platform();
    if (!P.app_id || !P.app_secret) fail('The owner has not set up the Meta app yet (Accounts → Meta app).');
    const code = String(body.code || ''), waba = String(body.waba_id || '').trim(), pid = String(body.phone_number_id || '').trim();
    if (!code || !/^\d+$/.test(waba) || !/^\d+$/.test(pid)) fail('Meta did not return the number details. Please try again.');
    const other = auth.accounts().list.find((a) => a.id !== ws.id && getWs(a.id).get('phone_number_id') === pid);
    if (other) fail('This WhatsApp number is already connected to another account.');
    let token;
    try { token = (await wa.exchangeCode(P.app_id, P.app_secret, code)).access_token; } catch (e) { fail('Could not finish the Meta login: ' + e.message); }
    if (!token) fail('Meta did not return an access token.');
    try { await wa.subscribeApp(waba, token); } catch (e) { fail('Could not subscribe to this WhatsApp account: ' + e.message); }
    const coex = Boolean(body.coexistence);
    if (!coex) {
      const pin = String(Math.floor(100000 + Math.random() * 900000));
      try { await wa.registerNumber(pid, token, pin); ws.set('register_pin', pin); }
      catch (e) { if (!/already registered|133005|133010/i.test(e.message)) console.warn('[signup] register:', e.message); }
    }
    Object.entries({ phone_number_id: pid, waba_id: waba, access_token: token, app_secret: P.app_secret, coexistence: coex ? '1' : '0', graph_version: P.graph_version || 'v25.0' })
      .forEach(([k, v]) => ws.set(k, v));
    let info = {};
    try { info = await wa.phoneInfo(ws); ws.set('display_phone', info.display_phone_number || ''); if (info.verified_name && ws.get('business_name') === DEFAULTS.business_name) ws.set('business_name', info.verified_name); } catch (e) { console.warn('[signup] info:', e.message); }
    const sync = {};
    if (coex) {
      // contacts first, then chat history (Meta only accepts the history request for a short time after connecting)
      for (const t of ['smb_app_state_sync', 'history']) { try { await wa.requestSync(ws, t); sync[t] = 'requested'; } catch (e) { sync[t] = e.message; } }
    }
    return { ok: true, info, coexistence: coex, sync };
  },

  'POST request_sync': async ({ ws }) => {
    if (ws.get('coexistence') !== '1') fail('History import is only for numbers that also use the WhatsApp Business app.');
    const out = {};
    for (const t of ['smb_app_state_sync', 'history']) { try { await wa.requestSync(ws, t); out[t] = 'requested'; } catch (e) { out[t] = e.message; } }
    return { ok: true, sync: out };
  },

  // Owner: the Meta app that powers one-click connect for every account
  'GET platform': ({ acc, req }) => {
    if (!isOwner(acc)) fail('Only the owner can see this', 403);
    const P = platform();
    return { app_id: P.app_id || '', config_id: P.config_id || '', graph_version: P.graph_version || 'v25.0', has_secret: Boolean(P.app_secret),
      webhook_url: baseUrl(req) + '/webhook', verify_token: platformVerifyToken(), origin: baseUrl(req) };
  },
  'POST platform_save': ({ acc, body }) => {
    if (!isOwner(acc)) fail('Only the owner can do this', 403);
    const P = platform();
    if (body.app_id !== undefined) P.app_id = String(body.app_id).trim();
    if (body.config_id !== undefined) P.config_id = String(body.config_id).trim();
    if (body.graph_version) P.graph_version = String(body.graph_version).trim();
    if (body.app_secret && !String(body.app_secret).startsWith('••••')) P.app_secret = String(body.app_secret).trim();
    store.save('config');
    return { ok: true };
  },

  'POST disconnect': ({ ws }) => {
    for (const k of ['phone_number_id', 'waba_id', 'access_token', 'app_secret', 'display_phone', 'coexistence']) ws.set(k, '');
    return { ok: true };
  },

  'POST test_connection': async ({ ws }) => ({ ok: true, info: await wa.phoneInfo(ws) }),

  // ---------------- inbox ----------------
  'GET conversations': ({ ws, query }) => {
    const q = (query.get('q') || '').toLowerCase().trim();
    const f = query.get('filter') || 'all';
    let list = ws.contacts.filter((c) => {
      if (q && ![c.name, c.profile_name, c.wa_id, c.tags, c.notes].join(' ').toLowerCase().includes(q)) return false;
      if (f === 'unread') return c.unread > 0;
      if (f === 'human') return c.bot_paused || c.needs_reply;
      if (f === 'hot') return c.stage === 'hot lead';
      return true;
    });
    list = list.sort((a, b) => String(b.last_message_at || b.created_at).localeCompare(String(a.last_message_at || a.created_at))).slice(0, 500);
    return {
      contacts: list.map((c) => ({ ...c, window_open: windowOpen(c) })),
      human_waiting: ws.contacts.filter((c) => c.needs_reply || (c.bot_paused && c.unread > 0)).length,
    };
  },

  'GET messages': ({ ws, query }) => {
    const c = ws.contact(query.get('contact_id')) || fail('Contact not found', 404);
    const after = Number(query.get('after') || 0);
    const chat = ws.chat(c.id);
    const msgs = after ? chat.filter((m) => m.id > after) : chat.slice(-300);
    if (c.unread) { c.unread = 0; ws.save('contacts'); }
    // latest status + media of recent messages (ticks and downloads change after the fact)
    const recent = after ? chat.slice(-60).filter((m) => m.id <= after) : [];
    return { contact: { ...c, window_open: windowOpen(c) }, messages: msgs, recent };
  },

  'POST send': async ({ ws, body }) => {
    let spec;
    if (body.file) {
      const kind = kindOf(body.file) || 'document';
      spec = { type: kind, file: path.basename(body.file), caption: String(body.text || '').trim() || null, filename: body.filename };
    } else {
      const text = String(body.text || '').trim();
      if (!text) fail('Type a message');
      spec = { type: 'text', text };
    }
    const m = await messenger.send(ws, Number(body.contact_id), spec, 'agent');
    clearNeeds(ws, body.contact_id);
    return { ok: true, id: m.id };
  },

  'POST send_product': async ({ ws, body }) => {
    const c = ws.contact(body.contact_id) || fail('Contact not found');
    if (!windowOpen(c)) fail('The 24-hour window is closed. Send a template first.');
    const paused = c.bot_paused; c.bot_paused = false;
    try { await bot.sendProduct(ws, c, body.product_id, { intro: false }); } finally { c.bot_paused = paused; ws.save('contacts'); }
    clearNeeds(ws, c.id);
    return { ok: true };
  },

  'POST send_template': async ({ ws, body }) => {
    let c = body.contact_id ? ws.contact(body.contact_id) : null;
    if (!c) {
      const phone = String(body.phone || '').replace(/\D+/g, '');
      if (phone.length < 8) fail('Enter the phone number with country code, e.g. 919876543210');
      c = ws.contactByWa(phone);
      if (!c) {
        c = { id: ws.nextId('contact'), wa_id: phone, name: String(body.contact_name || '').trim(), profile_name: '', stage: 'new', tags: '', notes: '',
          opted_out: false, bot_paused: false, unread: 0, created_at: nowIso() };
        ws.contacts.push(c); ws.save('contacts');
      }
    }
    const params = (body.params || []).map((p) => String(p).trim()).filter(Boolean);
    const m = await messenger.send(ws, c.id, { type: 'template', name: body.name, language: body.language || 'en_US', params }, 'agent');
    clearNeeds(ws, c.id);
    return { ok: true, id: m.id, contact_id: c.id };
  },

  'POST contact_update': ({ ws, body }) => {
    const c = ws.contact(body.id) || fail('Contact not found');
    for (const f of ['name', 'tags', 'notes']) if (f in body) c[f] = String(body[f] ?? '').trim();
    if ('stage' in body && STAGES.includes(body.stage)) c.stage = body.stage;
    if (body.bot_paused === 0 || body.bot_paused === false) c.needs_reply = false;
    for (const f of ['bot_paused', 'opted_out', 'needs_reply']) if (f in body) c[f] = Boolean(Number(body[f]) || body[f] === true);
    ws.save('contacts');
    return { ok: true, contact: c };
  },

  'POST contact_delete': ({ ws, body }) => {
    const id = Number(body.id);
    const i = ws.contacts.findIndex((c) => c.id === id);
    if (i >= 0) ws.contacts.splice(i, 1);
    ws.save('contacts');
    store.remove(`ws/${ws.id}/chats/${id}`);
    return { ok: true };
  },

  'GET export_contacts': ({ ws, res }) => {
    const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [['phone', 'name', 'whatsapp_name', 'stage', 'tags', 'notes', 'opted_out', 'created_at', 'last_message_at'].join(',')];
    for (const c of ws.contacts) lines.push([c.wa_id, c.name, c.profile_name, c.stage, c.tags, c.notes, c.opted_out ? 'yes' : '', c.created_at, c.last_message_at].map(cell).join(','));
    res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="contacts.csv"' });
    res.end('﻿' + lines.join('\n'));
    return undefined;
  },

  'GET stats': ({ ws }) => {
    const day = Date.now() - 86400e3;
    let inn = 0, botN = 0, failed = 0;
    for (const c of ws.contacts) for (const m of ws.chat(c.id)) {
      if (Date.parse(m.created_at) < day) continue;
      if (m.direction === 'in') inn++;
      if (m.source === 'bot') botN++;
      if (m.status === 'failed') failed++;
    }
    return { contacts: ws.contacts.length, hot: ws.contacts.filter((c) => c.stage === 'hot lead').length, in_24h: inn, bot_24h: botN, failed_24h: failed };
  },

  // ---------------- products ----------------
  'GET products': ({ ws }) => ({ products: ws.products }),

  'POST product_save': ({ ws, body }) => {
    if (!String(body.name || '').trim()) fail('Product name is required');
    let p = body.id ? ws.products.find((x) => x.id === Number(body.id)) : null;
    if (!p) { p = { id: ws.nextId('product'), created_at: nowIso() }; ws.products.push(p); }
    for (const f of ['name', 'sku', 'price', 'description', 'keywords', 'link']) p[f] = String(body[f] ?? '').trim();
    p.active = Boolean(body.active);
    if (Array.isArray(body.answers)) p.answers = cleanAnswers(body.answers);
    p.sort = Number(body.sort) || 0;
    for (const k of ['image', 'audio', 'video', 'document']) {
      const v = body[k + '_file'];
      if (v === null || v === '') p[k + '_file'] = null;
      else if (typeof v === 'string') p[k + '_file'] = path.basename(v);
    }
    ws.save('products');
    return { ok: true, product: p };
  },

  'POST product_delete': ({ ws, body }) => {
    const i = ws.products.findIndex((p) => p.id === Number(body.id));
    if (i >= 0) ws.products.splice(i, 1);
    ws.save('products');
    return { ok: true };
  },

  // ---------------- business answers (delivery, payment, address…) ----------------
  'GET faq': ({ ws }) => ({ faq: ws.faq, intents: Object.fromEntries(Object.entries(brain.INTENTS).map(([k, v]) => [k, { label: v.label, product: Boolean(v.product), chat: Boolean(v.chat), words: v.words }])) }),
  'POST faq_save': ({ ws, body }) => {
    const list = ws.faq;
    list.splice(0, list.length, ...cleanAnswers(body.faq || []));
    ws.save('faq');
    return { ok: true };
  },

  // ---------------- test your bot (nothing is sent to WhatsApp) ----------------
  'POST simulate': async ({ ws, acc, body }) => {
    const key = ws.id;
    if (body.reset || !sims.has(key)) {
      sims.set(key, { id: -1, wa_id: '910000000000', name: body.name || acc.name || 'Test', profile_name: '', stage: 'new', tags: '', opted_out: false, bot_paused: false, created_at: nowIso() });
      if (body.reset && !body.text && !body.button) return { replies: [], contact: sims.get(key) };
    }
    const c = sims.get(key);
    const replies = await bot.simulate(ws, c, { text: String(body.text || ''), button: body.button || null });
    return { replies, contact: { stage: c.stage, tags: c.tags, bot_paused: c.bot_paused, needs_reply: Boolean(c.needs_reply), opted_out: c.opted_out, product: (ws.products.find((p) => p.id === c.ctx_product) || {}).name || null } };
  },

  // ---------------- flows ----------------
  'GET rules': ({ ws }) => ({ rules: ws.rules }),

  'POST rule_save': ({ ws, body }) => {
    if (!String(body.name || '').trim()) fail('Give the rule a name');
    if (!['contains', 'exact', 'starts_with', 'regex', 'first_message', 'button'].includes(body.trigger_type)) fail('Pick a trigger');
    if (body.trigger_type === 'regex') { try { new RegExp(body.trigger_value, 'iu'); } catch { fail('That pattern is not valid'); } }
    let r = body.id ? ws.rules.find((x) => x.id === Number(body.id)) : null;
    if (!r) { r = { id: ws.nextId('rule'), created_at: nowIso() }; ws.rules.push(r); }
    Object.assign(r, {
      name: String(body.name).trim(), trigger_type: body.trigger_type, trigger_value: String(body.trigger_value || '').trim(),
      actions: Array.isArray(body.actions) ? body.actions : [], priority: Number(body.priority ?? 100), active: Boolean(body.active),
    });
    ws.save('rules');
    return { ok: true };
  },

  'POST rule_delete': ({ ws, body }) => {
    const i = ws.rules.findIndex((r) => r.id === Number(body.id));
    if (i >= 0) ws.rules.splice(i, 1);
    ws.save('rules');
    return { ok: true };
  },

  // Raw file upload: POST /api/upload?kind=audio&name=voice.mp3  (body = the file bytes)
  'POST upload': ({ ws, query, raw }) => {
    const name = String(query.get('name') || 'file');
    const kind = query.get('kind') || kindOf(name) || fail('WhatsApp does not accept this file type');
    const rule = ALLOWED[kind] || fail('Unknown file type');
    const ext = path.extname(name).toLowerCase();
    if (!rule.exts.includes(ext)) fail(`For ${kind}, WhatsApp accepts: ${rule.exts.join(', ')}`);
    if (!raw || !raw.length) fail('Empty file');
    if (raw.length > rule.mb * 1024 * 1024) fail(`${kind} files must be under ${rule.mb} MB`);
    let data = raw, outExt = ext, seconds = null;
    // Browser recordings (Chrome/Edge record WebM) -> Ogg/Opus so WhatsApp shows a real voice note
    if (kind === 'audio' && (ext === '.webm' || ext === '.weba' || ogg.isWebm(raw))) {
      try { const r = ogg.webmToOgg(raw); data = r.ogg; outExt = '.ogg'; seconds = r.seconds; }
      catch (e) { fail('Could not convert this recording: ' + e.message); }
    }
    const prefix = query.get('voice') === '1' ? 'voice' : kind;
    const file = `${prefix}_${crypto.randomBytes(10).toString('hex')}${outExt}`;
    fs.writeFileSync(ws.uploadPath(file), data);
    return { ok: true, file, kind, seconds };
  },

  // ---------------- templates ----------------
  'GET templates': async ({ ws }) => ({ templates: await wa.templates(ws) }),

  // ---------------- owner: manage accounts ----------------
  'GET accounts': ({ acc }) => {
    if (!isOwner(acc)) fail('Only the owner can see this', 403);
    return {
      allow_signup: auth.config().allow_signup,
      accounts: auth.accounts().list.map((a) => {
        const w = getWs(a.id);
        return { ...auth.publicAccount(a), connected: w.connected(), phone: w.get('display_phone'), contacts: w.contacts.length };
      }),
    };
  },
  'POST account_create': ({ acc, body }) => {
    if (!isOwner(acc)) fail('Only the owner can do this', 403);
    const a = auth.createAccount(body, { byOwner: true });
    initWs(a.id, body.business || a.name);
    return { ok: true };
  },
  'POST account_delete': ({ acc, body }) => {
    if (!isOwner(acc)) fail('Only the owner can do this', 403);
    if (Number(body.id) === acc.id) fail("You can't delete your own account");
    auth.deleteAccount(Number(body.id));
    deleteWs(Number(body.id));
    return { ok: true };
  },
  'POST account_password': ({ acc, body }) => {
    if (!isOwner(acc)) fail('Only the owner can do this', 403);
    const a = auth.accounts().list.find((x) => x.id === Number(body.id)) || fail('Account not found');
    if (String(body.password || '').length < 6) fail('Password must be at least 6 characters');
    a.password = auth.hash(body.password);
    store.save('accounts');
    return { ok: true };
  },
  'POST signup_toggle': ({ acc, body }) => {
    if (!isOwner(acc)) fail('Only the owner can do this', 403);
    auth.config().allow_signup = Boolean(body.allow_signup);
    store.save('config');
    return { ok: true };
  },
};

const sims = new Map();
const platform = () => { const c = auth.config(); c.meta = c.meta || {}; return c.meta; };
function platformVerifyToken() {
  const P = platform();
  if (!P.verify_token) { P.verify_token = crypto.randomBytes(12).toString('hex'); store.save('config'); }
  return P.verify_token;
}
function clearNeeds(ws, id) { const c = ws.contact(id); if (c && c.needs_reply) { c.needs_reply = false; ws.save('contacts'); } }
function cleanAnswers(list) {
  return (Array.isArray(list) ? list : []).filter((a) => a && a.intent && (a.text || a.text_ml || a.voice || a.image)).slice(0, 60).map((a, i) => ({
    id: a.id || `a${Date.now().toString(36)}${i}`, intent: String(a.intent), words: String(a.words || '').trim(),
    text: String(a.text || '').trim(), text_ml: String(a.text_ml || '').trim(), voice: a.voice ? path.basename(String(a.voice)) : null, image: a.image ? path.basename(String(a.image)) : null,
  }));
}

const PUBLIC = new Set(['GET me', 'POST signup', 'POST login', 'POST logout']);

async function handle(ctx) {
  const key = `${ctx.req.method} ${ctx.action}`;
  const fn = handlers[key] || fail('Unknown action', 404);
  ctx.acc = auth.current(ctx.req);
  ctx.ws = ctx.acc ? getWs(ctx.acc.id) : null;
  if (!PUBLIC.has(key) && !ctx.acc) fail('Please log in', 401);
  // State-changing calls must come from our own page (basic CSRF protection)
  if (ctx.req.method === 'POST' && ctx.req.headers['x-requested-with'] !== 'wacrm') fail('Bad request', 400);
  return fn(ctx);
}

module.exports = { handle, HttpError };
