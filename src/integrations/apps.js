// Connected apps: push CRM events to Google Sheets, Slack, Discord, Microsoft Teams, Telegram,
// or any automation tool (Zapier, Make, n8n, Pabbly…) — plus import contacts / products from a Google Sheet.
// No SDKs, no OAuth: each app is a plain HTTPS call. Deliveries go through one small queue
// (2 at a time, 2 retries, capped) so a slow app never slows message handling or the CPU.
'use strict';
const crypto = require('crypto');
const { nowIso } = require('../util');

const TYPES = {
  sheets: { name: 'Google Sheets', fields: ['url'] },
  slack: { name: 'Slack', fields: ['url'] },
  discord: { name: 'Discord', fields: ['url'] },
  teams: { name: 'Microsoft Teams', fields: ['url'] },
  telegram: { name: 'Telegram', fields: ['token', 'chat_id'] },
  webhook: { name: 'Webhook', fields: ['url'] }, // Zapier, Make, n8n, Pabbly, your own server
};

const EVENTS = {
  'message.received': 'New message from a customer',
  'contact.created': 'New customer (first message)',
  'order.received': 'Cart order from your WhatsApp catalog',
  'booking.requested': 'Appointment request (service businesses)',
  'booking.confirmed': 'Appointment confirmed',
  'booking.cancelled': 'Appointment cancelled',
  'booking.moved': 'Appointment moved to another time',
  'booking.done': 'Visit marked done',
  'booking.no_show': 'Patient / client did not come',
  'workflow.alert': 'A workflow alerts your team',
  'workflow.event': 'A workflow step "Send to connected apps"',
  'chat.needs_reply': 'A chat needs you (bot handed over)',
  'message.status': 'Message delivered / read / failed',
};
const DEFAULT_EVENTS = ['message.received', 'order.received', 'booking.requested', 'chat.needs_reply'];
const NOTIFY = new Set(['slack', 'discord', 'teams', 'telegram']);
const MAX_APPS = 20;

const mask = (s) => (s ? '••••' + String(s).slice(-4) : '');
const isMasked = (s) => typeof s === 'string' && s.startsWith('••••');

// ---------- URL safety ----------
// On a cloud server, refuse addresses inside the server's own network.
const PRIVATE =
  /^(localhost|0\.0\.0\.0|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?|\[?f[cd][0-9a-f]{2}:|metadata\.google\.internal)/i;
const cloud = () => Boolean(process.env.RENDER || process.env.CLOUD || process.env.DYNO);
function checkUrl(u) {
  let x;
  try {
    x = new URL(String(u || '').trim());
  } catch {
    throw new Error('Enter a full link that starts with https://');
  }
  const local = PRIVATE.test(x.hostname);
  if (x.protocol !== 'https:' && !(x.protocol === 'http:' && local && !cloud()))
    throw new Error('The link must start with https://');
  if (local && cloud()) throw new Error('A cloud server cannot reach addresses on your local network.');
  return x.toString();
}

// ---------- message formats ----------
const who = (c) => (c ? `${c.name || c.phone || ''}${c.name && c.phone ? ` (+${c.phone})` : ''}` : '');
function headline(event, d) {
  const c = d.contact;
  switch (event) {
    case 'message.received':
      return `📩 ${who(c)}: ${d.message?.text || '[' + (d.message?.type || 'message') + ']'}`;
    case 'contact.created':
      return `🆕 New customer ${who(c)}${d.message?.text ? `: ${d.message.text}` : ''}`;
    case 'order.received':
      return `🛒 Order from ${who(c)}\n${d.order?.summary || ''}`;
    case 'booking.confirmed':
    case 'booking.cancelled':
    case 'booking.moved':
      return `📅 Appointment ${event.split('.')[1]}: ${who(c)}\n${d.booking?.service || ''} — ${d.booking?.when_text || ''}`;
    case 'booking.requested':
      return `📅 Appointment request from ${who(c)}\n${d.booking?.service || 'Service to confirm'} — ${d.booking?.when_text || 'time to confirm'}`;
    case 'booking.done':
      return `✅ Visit done: ${who(c)} — ${d.booking?.service || ''}`;
    case 'booking.no_show':
      return `🚫 No-show: ${who(c)} — ${d.booking?.service || ''} ${d.booking?.when_text || ''}`;
    case 'workflow.alert':
      return `🔔 ${d.workflow}: ${who(c)}${d.message ? ` — ${d.message}` : ''}`;
    case 'workflow.event':
      return `⚙️ ${d.workflow}${d.label ? ` · ${d.label}` : ''}: ${who(c)}`;
    case 'chat.needs_reply':
      return `🙋 ${who(c)} needs you${d.reason ? ` — ${d.reason}` : ''}`;
    case 'message.status':
      return `✉️ Message ${d.message?.id} to +${c?.phone || ''}: ${d.message?.status}${d.message?.error ? ' — ' + d.message.error : ''}`;
    case 'test':
      return '👋 Test from iBill WhatsApp CRM — this app is connected.';
    default:
      return event;
  }
}

// One flat row per event for a spreadsheet
function row(event, d, at) {
  const c = d.contact || {};
  return {
    time: at,
    event,
    contact_id: c.id ?? '',
    name: c.name || '',
    phone: c.phone || '',
    message:
      d.message?.text ||
      (typeof d.message === 'string' ? d.message : '') ||
      d.order?.summary ||
      (d.booking ? `${d.booking.service || '?'} — ${d.booking.when_text || d.booking.when || '?'}` : '') ||
      d.reason ||
      '',
    type: d.message?.type || (d.order ? 'order' : d.booking ? 'booking' : ''),
    status: d.message?.status || '',
    total: d.order?.total || '',
  };
}

function request(app, event, data, at) {
  const text = headline(event, data);
  const json = (body) => ({
    url: app.url,
    body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json' },
  });
  switch (app.type) {
    case 'slack':
      return json({ text });
    case 'discord':
      return json({ content: text.slice(0, 1900), allowed_mentions: { parse: [] } });
    case 'teams':
      return json({
        type: 'message',
        text,
        attachments: [
          {
            contentType: 'application/vnd.microsoft.card.adaptive',
            content: {
              $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
              type: 'AdaptiveCard',
              version: '1.4',
              body: [{ type: 'TextBlock', text, wrap: true }],
            },
          },
        ],
      });
    case 'telegram':
      return {
        url: `https://api.telegram.org/bot${app.token}/sendMessage`,
        body: JSON.stringify({ chat_id: app.chat_id, text: text.slice(0, 4000), disable_web_page_preview: true }),
        headers: { 'Content-Type': 'application/json' },
      };
    case 'sheets':
      return json({ event, sheet: event === 'test' ? 'Test' : event, row: row(event, data, at) });
    default: {
      const body = JSON.stringify({ event, created_at: at, data });
      return {
        url: app.url,
        body,
        headers: {
          'Content-Type': 'application/json',
          'X-WACRM-Event': event,
          'X-WACRM-Signature':
            'sha256=' +
            crypto
              .createHmac('sha256', app.secret || '')
              .update(body)
              .digest('hex'),
        },
      };
    }
  }
}

// ---------- delivery queue ----------
const queue = [];
let running = 0;
const status = new Map(); // app id -> { ok, at, error } — memory only, no disk writes per event

async function deliver(r) {
  const res = await fetch(r.url, {
    method: 'POST',
    headers: { 'User-Agent': 'iBill-WhatsApp-CRM/1.0', ...r.headers },
    body: r.body,
    redirect: 'follow', // Google Apps Script answers with a redirect
    signal: AbortSignal.timeout(10000),
  });
  const txt = await res.text().catch(() => '');
  if (!res.ok) throw new Error(`HTTP ${res.status}${txt ? ' – ' + txt.slice(0, 120) : ''}`);
  return res.status;
}

function pump() {
  while (running < 2 && queue.length) {
    const job = queue.shift();
    running++;
    deliver(job.r)
      .then(() => status.set(job.id, { ok: true, at: nowIso() }))
      .catch((e) => {
        status.set(job.id, { ok: false, at: nowIso(), error: e.message });
        if (job.tries < 2) {
          job.tries++;
          setTimeout(() => push(job), job.tries * 15000).unref?.();
        }
      })
      .finally(() => {
        running--;
        pump();
      });
  }
}
function push(job) {
  if (queue.length >= 300) queue.shift(); // never grow without limit
  queue.push(job);
  pump();
}

/** Send an event to every connected app that wants it. Never throws, never waits. */
function emit(ws, event, data) {
  const list = ws.apps;
  if (!list.length) return;
  const at = nowIso();
  for (const app of list) {
    if (!app.enabled || !(app.events || []).includes(event)) continue;
    try {
      push({ id: app.id, tries: 0, r: request(app, event, data, at) });
    } catch (e) {
      console.warn('[apps]', app.type, e.message);
    }
  }
}

/** "Send test" button: deliver right now and report the result. */
async function test(app) {
  const r = request(app, 'test', { message: { text: 'Hello from iBill WhatsApp CRM 👋', type: 'text' } }, nowIso());
  try {
    await deliver(r);
    status.set(app.id, { ok: true, at: nowIso() });
  } catch (e) {
    status.set(app.id, { ok: false, at: nowIso(), error: e.message });
    throw e;
  }
}

// ---------- settings ----------
function view(app) {
  return {
    id: app.id,
    type: app.type,
    name: app.name,
    enabled: app.enabled,
    events: app.events || [],
    url: app.type === 'webhook' || app.type === 'sheets' ? app.url : app.url ? mask(app.url) : '',
    token: mask(app.token),
    chat_id: app.chat_id || '',
    secret: app.type === 'webhook' ? app.secret : undefined,
    created_at: app.created_at,
    last: status.get(app.id) || null,
  };
}

function save(ws, body) {
  const type = String(body.type || '');
  if (!TYPES[type]) throw new Error('Unknown app');
  let app = body.id ? ws.apps.find((a) => a.id === String(body.id)) : null;
  if (!app) {
    if (ws.apps.length >= MAX_APPS) throw new Error(`Up to ${MAX_APPS} connected apps.`);
    app = { id: crypto.randomBytes(5).toString('hex'), type, created_at: nowIso() };
    if (type === 'webhook') app.secret = crypto.randomBytes(16).toString('hex');
  }
  const next = { ...app };
  next.name =
    String(body.name || '')
      .trim()
      .slice(0, 60) || TYPES[type].name;
  next.enabled = body.enabled !== false;
  next.events = (Array.isArray(body.events) ? body.events : DEFAULT_EVENTS).filter((e) => EVENTS[e]);
  if (!next.events.length) throw new Error('Choose at least one event.');
  if (TYPES[type].fields.includes('url') && !isMasked(body.url)) next.url = checkUrl(body.url);
  if (type === 'telegram') {
    if (!isMasked(body.token)) {
      const t = String(body.token || '').trim();
      if (!/^\d+:[\w-]{30,}$/.test(t)) throw new Error('Paste the bot token from @BotFather (looks like 123456:ABC…).');
      next.token = t;
    }
    const chat = String(body.chat_id || '').trim();
    if (!/^(-?\d{5,}|@\w{5,})$/.test(chat)) throw new Error('Enter the chat ID (a number like 123456789 or -100…).');
    next.chat_id = chat;
  }
  if (!next.url && TYPES[type].fields.includes('url')) throw new Error('Paste the link first.');
  if (body.new_secret && type === 'webhook') next.secret = crypto.randomBytes(16).toString('hex');
  Object.assign(app, next);
  if (!ws.apps.includes(app)) ws.apps.push(app);
  ws.save('apps');
  return app;
}

function remove(ws, id) {
  const i = ws.apps.findIndex((a) => a.id === String(id));
  if (i < 0) throw new Error('App not found');
  ws.apps.splice(i, 1);
  status.delete(String(id));
  ws.save('apps');
}

// ---------- Google Sheet import (sheet shared "Anyone with the link") ----------
function csvUrl(link) {
  const s = String(link || '').trim();
  const m = s.match(/docs\.google\.com\/spreadsheets\/d\/(e\/)?([\w-]+)/);
  if (!m) return checkUrl(s); // any other CSV link
  const gid = (s.match(/[#&?]gid=(\d+)/) || [])[1] || '0';
  return m[1]
    ? `https://docs.google.com/spreadsheets/d/e/${m[2]}/pub?output=csv&gid=${gid}`
    : `https://docs.google.com/spreadsheets/d/${m[2]}/export?format=csv&gid=${gid}`;
}

/** Small RFC 4180 CSV parser: quotes, commas and new lines inside quotes. */
function parseCsv(txt) {
  const rows = [];
  let row = [],
    cell = '',
    q = false;
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i];
    if (q) {
      if (ch === '"' && txt[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') row.push(cell), (cell = '');
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && txt[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      (row = []), (cell = '');
    } else cell += ch;
  }
  if (cell || row.length) row.push(cell), rows.push(row);
  return rows.filter((r) => r.some((c) => c.trim()));
}

const ALIASES = {
  phone: ['phone', 'mobile', 'whatsapp', 'number', 'phone number', 'mobile number', 'contact', 'wa'],
  name: ['name', 'full name', 'customer', 'customer name', 'product', 'product name', 'title', 'item'],
  tags: ['tags', 'tag', 'labels', 'group'],
  notes: ['notes', 'note', 'remarks', 'comment'],
  stage: ['stage', 'status'],
  price: ['price', 'rate', 'mrp', 'amount', 'cost'],
  description: ['description', 'details', 'desc', 'about'],
  sku: ['sku', 'code', 'item code', 'product code'],
  keywords: ['keywords', 'keyword', 'search words'],
  link: ['link', 'url', 'website', 'product link'],
  retailer_id: ['retailer_id', 'content id', 'catalog id'],
};
function columns(header) {
  const h = header.map((x) => x.trim().toLowerCase());
  const out = {};
  for (const [k, names] of Object.entries(ALIASES)) {
    const i = h.findIndex((x) => names.includes(x));
    if (i >= 0) out[k] = i;
  }
  return out;
}

async function sheetImport(ws, { url, kind, cc = '91' }) {
  const src = csvUrl(url);
  let txt;
  try {
    const res = await fetch(src, { redirect: 'follow', signal: AbortSignal.timeout(15000) });
    txt = await res.text();
    if (!res.ok || /^\s*<!doctype html|<html/i.test(txt))
      throw new Error('Share the sheet as “Anyone with the link – Viewer” and try again.');
  } catch (e) {
    throw new Error(e.message.includes('Share') ? e.message : `Could not open the sheet: ${e.message}`);
  }
  if (txt.length > 5e6) throw new Error('The sheet is too big (over 5 MB). Split it into smaller sheets.');
  const rows = parseCsv(txt);
  if (rows.length < 2) throw new Error('The sheet has no rows under the header.');
  const col = columns(rows[0]);
  const get = (r, k) => (col[k] !== undefined ? String(r[col[k]] || '').trim() : '');
  let added = 0,
    updated = 0,
    skipped = 0;

  if (kind === 'contacts') {
    if (col.phone === undefined) throw new Error('Add a column named “Phone” (with country code).');
    const byWa = new Map(ws.contacts.map((c) => [c.wa_id, c]));
    for (const r of rows.slice(1, 20001)) {
      let phone = get(r, 'phone').replace(/\D+/g, '').replace(/^00/, '');
      if (phone.length === 10 && cc) phone = cc + phone; // local number → add country code
      if (phone.length < 8 || phone.length > 15) {
        skipped++;
        continue;
      }
      let c = byWa.get(phone);
      if (!c) {
        c = {
          id: ws.nextId('contact'),
          wa_id: phone,
          name: '',
          profile_name: '',
          stage: 'new',
          tags: '',
          notes: '',
          opted_out: false,
          bot_paused: false,
          unread: 0,
          source: 'sheet',
          created_at: nowIso(),
        };
        ws.contacts.push(c);
        byWa.set(phone, c);
        added++;
      } else updated++;
      if (get(r, 'name')) c.name = get(r, 'name');
      if (get(r, 'notes')) c.notes = get(r, 'notes');
      if (get(r, 'stage')) c.stage = get(r, 'stage').toLowerCase();
      if (get(r, 'tags'))
        c.tags = [
          ...new Set(
            String(c.tags || '')
              .split(',')
              .concat(get(r, 'tags').split(','))
              .map((t) => t.trim())
              .filter(Boolean),
          ),
        ].join(', ');
    }
    ws.save('contacts');
  } else if (kind === 'products') {
    if (col.name === undefined) throw new Error('Add a column named “Name”.');
    for (const r of rows.slice(1, 5001)) {
      const name = get(r, 'name');
      if (!name) {
        skipped++;
        continue;
      }
      const sku = get(r, 'sku');
      let p = ws.products.find((x) => (sku && x.sku === sku) || x.name.toLowerCase() === name.toLowerCase());
      if (!p) {
        p = { id: ws.nextId('product'), name, active: true, answers: [], sort: 0, created_at: nowIso() };
        ws.products.push(p);
        added++;
      } else updated++;
      p.name = name;
      for (const k of ['price', 'description', 'sku', 'keywords', 'link', 'retailer_id'])
        if (get(r, k)) p[k] = get(r, k);
    }
    ws.save('products');
  } else throw new Error('Choose contacts or products.');
  return { added, updated, skipped, rows: rows.length - 1 };
}

module.exports = {
  TYPES,
  EVENTS,
  DEFAULT_EVENTS,
  NOTIFY,
  emit,
  test,
  view,
  save,
  remove,
  sheetImport,
  parseCsv,
  csvUrl,
  checkUrl,
};
