// Public REST API for other software (HRM, ERP, shop, CRM…): send WhatsApp messages through this CRM.
//
//   Authorization: Bearer wcrm_…        (or header  X-API-Key: wcrm_…)
//
//   GET  /api/v1/status                     your business and WhatsApp connection
//   POST /api/v1/messages                   send one message (text, template, or media from a URL)
//   POST /api/v1/messages/bulk              send up to 100 messages in one call
//   GET  /api/v1/messages/{id}              delivery status of a message you sent
//   GET  /api/v1/templates                  your approved message templates
//   GET  /api/v1/contacts?phone=91…         look up a contact
//   POST /api/v1/contacts                   create / update a contact (name, tags, notes, stage)
//
// Everything follows WhatsApp's rules: outside the 24-hour window only approved templates can be sent,
// and contacts who opted out are never messaged.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const auth = require('../core/auth');
const { getWs } = require('../core/workspace');
const messenger = require('../whatsapp/messenger');
const wa = require('../whatsapp/cloud-api');
const { ALLOWED, nowIso, sleep } = require('../core/util');

const STAGES = ['new', 'interested', 'hot lead', 'customer', 'lost'];

class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const err = (status, code, message) => {
  throw new ApiError(status, code, message);
};

// ---------- keys ----------
const hashKey = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');
function newKey() {
  return 'wcrm_' + crypto.randomBytes(24).toString('base64url');
}
/** Find the business + key for a request. */
function authenticate(req) {
  const h = String(req.headers.authorization || '');
  const key = (h.startsWith('Bearer ') ? h.slice(7) : req.headers['x-api-key'] || '').trim();
  if (!key.startsWith('wcrm_')) err(401, 'unauthorized', 'Send your API key as "Authorization: Bearer wcrm_…".');
  const hash = hashKey(key);
  for (const a of auth.businesses()) {
    const ws = getWs(a.id);
    const k = ws.apiKeys.find((x) => x.hash === hash);
    if (k) return { ws, key: k };
  }
  err(401, 'unauthorized', 'This API key is not valid (it may have been deleted).');
}

// 120 requests per minute per key (a bulk call counts once)
const hits = new Map();
function rateLimit(key) {
  const now = Date.now();
  const h = hits.get(key.id) || { n: 0, t: now };
  if (now - h.t > 60000) {
    h.n = 0;
    h.t = now;
  }
  h.n++;
  hits.set(key.id, h);
  if (h.n > 120) err(429, 'rate_limited', 'Too many requests — up to 120 per minute per key. Use /messages/bulk.');
}

// ---------- helpers ----------
const phoneOf = (v) => {
  const d = String(v || '').replace(/\D+/g, '');
  if (d.length < 8 || d.length > 15)
    err(
      400,
      'invalid_phone',
      `"${v}" is not a phone number. Use country code + number, digits only, e.g. 919876543210.`,
    );
  return d;
};

function upsertContact(ws, phone, { name, tags, notes, stage } = {}) {
  let c = ws.contactByWa(phone);
  if (!c) {
    c = {
      id: ws.nextId('contact'),
      wa_id: phone,
      name: String(name || '').trim(),
      profile_name: '',
      stage: 'new',
      tags: '',
      notes: '',
      opted_out: false,
      bot_paused: false,
      unread: 0,
      source: 'api', // staff / people added by another system: the shop bot doesn't chat with them (see api_bot_reply)
      created_at: nowIso(),
    };
    ws.contacts.push(c);
  }
  if (name && !c.name) c.name = String(name).trim();
  const before = require('../automation/workflows').snapshot(c);
  if (tags) {
    const set = new Set(
      String(c.tags || '')
        .split(',')
        .concat([].concat(tags).join(',').split(','))
        .map((t) => t.trim())
        .filter(Boolean),
    );
    c.tags = [...set].join(', ');
  }
  if (notes !== undefined) c.notes = String(notes);
  if (stage && STAGES.includes(stage)) c.stage = stage;
  ws.save('contacts');
  require('../automation/workflows').changed(ws, c, before);
  return c;
}

const KIND_BY_MIME = {
  'image/jpeg': ['image', '.jpg'],
  'image/png': ['image', '.png'],
  'video/mp4': ['video', '.mp4'],
  'video/3gpp': ['video', '.3gp'],
  'audio/mpeg': ['audio', '.mp3'],
  'audio/ogg': ['audio', '.ogg'],
  'audio/mp4': ['audio', '.m4a'],
  'audio/aac': ['audio', '.aac'],
  'application/pdf': ['document', '.pdf'],
};
/** Download a file from a URL into the account's uploads (payslips, circulars, photos…). */
async function fetchMedia(ws, url, filename) {
  if (!/^https?:\/\//i.test(String(url)))
    err(400, 'invalid_media_url', 'media_url must start with http:// or https://');
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(30000), redirect: 'follow' });
  } catch (e) {
    err(400, 'media_download_failed', `Could not download media_url: ${e.message}`);
  }
  if (!res.ok) err(400, 'media_download_failed', `Could not download media_url (HTTP ${res.status}).`);
  const mime = String(res.headers.get('content-type') || '')
    .split(';')[0]
    .trim();
  const extName = path.extname(String(filename || new URL(url).pathname)).toLowerCase();
  let [kind, ext] = KIND_BY_MIME[mime] || [];
  if (!kind) {
    kind = Object.keys(ALLOWED).find((k) => ALLOWED[k].exts.includes(extName));
    ext = extName;
  }
  if (!kind) err(400, 'unsupported_media', `WhatsApp can't send this file type (${mime || extName || 'unknown'}).`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > ALLOWED[kind].mb * 1024 * 1024)
    err(400, 'media_too_large', `${kind} files must be under ${ALLOWED[kind].mb} MB.`);
  const file = `api_${crypto.randomBytes(10).toString('hex')}${ext}`;
  fs.writeFileSync(ws.uploadPath(file), buf);
  return { file, kind };
}

/** Send one message. Returns the API representation of the message. */
async function sendOne(ws, key, m) {
  if (!ws.connected()) err(503, 'not_connected', 'WhatsApp is not connected in this CRM yet.');
  const phone = phoneOf(m.to);
  // Same reference within 24 h = the same message (safe to retry after a timeout)
  const ref = m.reference ? String(m.reference).slice(0, 100) : null;
  if (ref && ws.apiRefs[ref] && Date.now() - ws.apiRefs[ref].at < 86400e3) {
    const found = findMessage(ws, ws.apiRefs[ref].id);
    if (found) return { ...view(found.c, found.m), duplicate: true };
  }
  const c = upsertContact(ws, phone, { name: m.contact_name || m.name, tags: m.tags });
  if (c.opted_out) err(409, 'opted_out', 'This contact opted out of WhatsApp messages from you.');

  let spec;
  if (m.template) {
    const t = typeof m.template === 'string' ? { name: m.template } : m.template;
    if (!t.name) err(400, 'invalid_template', 'template.name is required.');
    spec = {
      type: 'template',
      name: String(t.name),
      language: String(t.language || 'en_US'),
      params: [].concat(t.params || []).map(String),
      header_image: t.header_image_url || null,
      header_document: t.header_document_url || null,
      header_filename: t.header_filename || null,
    };
  } else if (m.media_url) {
    const { file, kind } = await fetchMedia(ws, m.media_url, m.filename);
    spec = { type: kind, file, caption: m.caption || m.text || null, filename: m.filename || null };
  } else {
    const text = String(m.text || '').trim();
    if (!text) err(400, 'empty_message', 'Send "text", "template" or "media_url".');
    spec = { type: 'text', text: text.slice(0, 4096) };
  }
  if (spec.type !== 'template' && !messenger.windowOpen(c))
    err(
      409,
      'window_closed',
      'This person has not messaged you in the last 24 hours. WhatsApp only allows an approved template now — send "template" instead of "text".',
    );
  let msg;
  try {
    msg = await messenger.send(ws, c.id, spec, 'api', { api_key: key.name, reference: ref });
  } catch (e) {
    err(502, 'whatsapp_error', e.message);
  }
  ws.apiMsgs[msg.id] = c.id;
  if (ref) ws.apiRefs[ref] = { id: msg.id, at: Date.now() };
  trimIndexes(ws);
  return view(c, msg);
}

function trimIndexes(ws) {
  const ids = Object.keys(ws.apiMsgs);
  if (ids.length > 20000) for (const id of ids.slice(0, ids.length - 20000)) delete ws.apiMsgs[id];
  for (const [r, v] of Object.entries(ws.apiRefs)) if (Date.now() - v.at > 86400e3) delete ws.apiRefs[r];
  ws.save('api_index');
}

function findMessage(ws, id) {
  const cid = ws.apiMsgs[id];
  const c = cid && ws.contact(cid);
  const m = c && ws.chat(c.id).find((x) => x.id === Number(id));
  return m ? { c, m } : null;
}
const view = (c, m) => ({
  id: m.id,
  status: m.status,
  error: m.error || null,
  type: m.type,
  to: c.wa_id,
  contact_id: c.id,
  wa_message_id: m.wa_message_id || null,
  reference: m.reference || null,
  created_at: m.created_at,
});
const contactView = (c) => ({
  id: c.id,
  phone: c.wa_id,
  name: c.name || c.profile_name || '',
  tags: c.tags || '',
  notes: c.notes || '',
  stage: c.stage,
  opted_out: Boolean(c.opted_out),
  window_open: messenger.windowOpen(c),
  last_message_at: c.last_message_at || null,
});

// ---------- routes ----------
async function route(ctx) {
  const { method, sub, body, query, ws, key } = ctx;
  if (method === 'GET' && sub === 'status')
    return {
      business: ws.get('business_name'),
      connected: ws.connected(),
      phone: ws.get('display_phone') || null,
      key: key.name,
    };
  if (method === 'POST' && sub === 'messages') return [201, await sendOne(ws, key, body)];
  if (method === 'POST' && sub === 'messages/bulk') {
    const list = Array.isArray(body.messages) ? body.messages : err(400, 'invalid_body', 'Send { "messages": [ … ] }.');
    if (list.length > 100) err(400, 'too_many', 'Up to 100 messages per bulk call.');
    const results = [];
    for (const m of list) {
      try {
        results.push({ ok: true, ...(await sendOne(ws, key, m)) });
      } catch (e) {
        results.push({
          ok: false,
          to: m.to,
          reference: m.reference || null,
          code: e.code || 'error',
          error: e.message,
        });
      }
      await sleep(80); // gentle pace, well inside WhatsApp's limits
    }
    return { sent: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results };
  }
  let mm;
  if (method === 'GET' && (mm = /^messages\/(\d+)$/.exec(sub))) {
    const f = findMessage(ws, mm[1]) || err(404, 'not_found', 'No message with this id was sent through the API.');
    return view(f.c, f.m);
  }
  if (method === 'GET' && sub === 'templates') {
    try {
      const t = await wa.templates(ws);
      return {
        templates: t
          .filter((x) => x.status === 'APPROVED')
          .map((x) => ({
            name: x.name,
            language: x.language,
            category: x.category,
            body: ((x.components || []).find((c) => c.type === 'BODY') || {}).text || '',
          })),
      };
    } catch (e) {
      err(502, 'whatsapp_error', e.message);
    }
  }
  if (method === 'GET' && sub === 'contacts') {
    const phone = query.get('phone');
    if (phone) {
      const c = ws.contactByWa(phoneOf(phone)) || err(404, 'not_found', 'No contact with this phone number.');
      return contactView(c);
    }
    const limit = Math.min(Number(query.get('limit')) || 100, 500);
    return { contacts: ws.contacts.slice(-limit).reverse().map(contactView) };
  }
  if (method === 'POST' && sub === 'contacts') {
    const c = upsertContact(ws, phoneOf(body.phone), body);
    return contactView(c);
  }
  // Workflows: list them, and start a "Started by hand / by another app" workflow for phone numbers
  if (method === 'GET' && sub === 'workflows') {
    const W = require('../automation/workflows');
    return {
      workflows: W.flows(ws).map((w) => ({
        id: w.id,
        name: w.name,
        active: w.active,
        trigger: w.trigger.type,
        can_start: w.active && w.trigger.type === 'manual',
      })),
    };
  }
  if (method === 'POST' && (mm = /^workflows\/(\d+)\/start$/.exec(sub))) {
    const W = require('../automation/workflows');
    const wf = W.flows(ws).find((w) => w.id === Number(mm[1])) || err(404, 'not_found', 'No workflow with this id.');
    if (!wf.active || wf.trigger.type !== 'manual')
      err(400, 'not_startable', 'Only workflows that are on and “Started by hand or by another app” can be started.');
    const phones = [].concat(body.phones || body.phone || []).slice(0, 1000);
    if (!phones.length) err(400, 'invalid_body', 'Send { "phones": ["9198…"], "name"?: "…" }.');
    const results = [];
    let i = 0;
    for (const p of phones) {
      const c = upsertContact(ws, phoneOf(p), phones.length === 1 ? body : {});
      const r = W.start(ws, wf, c, { via: key.name }, Date.now() + i * 1500);
      if (r) i++;
      results.push({
        phone: c.wa_id,
        contact_id: c.id,
        started: Boolean(r),
        ...(r ? { run_id: r.id } : { reason: c.opted_out ? 'opted_out' : 'already_in_workflow_or_not_in_audience' }),
      });
    }
    return [202, { started: results.filter((r) => r.started).length, results }];
  }
  err(404, 'not_found', `Unknown endpoint: ${method} /api/v1/${sub}`);
}

/** Entry point from server.js for /api/v1/* */
async function handle(req, res, sub, query, raw) {
  const json = (status, o) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(o));
  };
  try {
    const { ws, key } = authenticate(req);
    rateLimit(key);
    let body = {};
    if (req.method === 'POST') {
      try {
        body = JSON.parse((raw || '').toString('utf8') || '{}');
      } catch {
        err(400, 'invalid_json', 'The request body must be JSON.');
      }
    }
    key.last_used_at = nowIso();
    ws.save('api_keys');
    const out = await route({ method: req.method, sub: sub.replace(/\/+$/, ''), body, query, ws, key });
    if (Array.isArray(out)) json(out[0], out[1]);
    else json(200, out);
  } catch (e) {
    if (e instanceof ApiError) return json(e.status, { error: { code: e.code, message: e.message } });
    console.error('[api v1]', e);
    json(500, { error: { code: 'server_error', message: 'Something went wrong on our side.' } });
  }
}

module.exports = { handle, newKey, hashKey };
