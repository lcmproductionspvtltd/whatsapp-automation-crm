// Client for the official WhatsApp Business Cloud API (Meta Graph API). Uses Node's built-in fetch.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { mimeOf, extForMime } = require('./util');

const GRAPH_BASE = (process.env.WA_GRAPH_BASE || 'https://graph.facebook.com').replace(/\/$/, '');

async function graph(ws, method, p, body, isForm = false) {
  if (!ws.connected()) throw new Error('WhatsApp is not connected yet. Open "Connect WhatsApp" and add your number.');
  const headers = { Authorization: `Bearer ${ws.get('access_token')}` };
  if (body && !isForm) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(`${GRAPH_BASE}/${ws.get('graph_version')}/${p}`, {
      method, headers, body: body ? (isForm ? body : JSON.stringify(body)) : undefined, signal: AbortSignal.timeout(60000),
    });
  } catch (e) {
    throw new Error('Network error talking to WhatsApp: ' + e.message);
  }
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) {
    const e = data.error || {};
    let msg = e.error_user_msg || e.message || `WhatsApp API error ${res.status}`;
    if (e.code) msg = `[${e.code}] ${msg}`;
    throw new Error(msg);
  }
  return data;
}

const send = (ws, to, payload) => graph(ws, 'POST', `${ws.get('phone_number_id')}/messages`, {
  messaging_product: 'whatsapp', recipient_type: 'individual', to, ...payload,
});

// Upload a stored file once and reuse its media id (valid 30 days; refreshed after 25)
async function mediaId(ws, file) {
  file = path.basename(file);
  const cache = ws.mediaCache;
  const c = cache[file];
  if (c && Date.now() - c.at < 25 * 86400e3) return c.id;
  const full = ws.uploadPath(file);
  if (!fs.existsSync(full)) throw new Error(`Media file missing: ${file}`);
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', mimeOf(file));
  form.append('file', new Blob([fs.readFileSync(full)], { type: mimeOf(file) }), file);
  const data = await graph(ws, 'POST', `${ws.get('phone_number_id')}/media`, form, true);
  cache[file] = { id: data.id, at: Date.now() };
  ws.save('media_cache');
  return data.id;
}

// Download media a customer sent, so the inbox shows the exact photo / voice note / file
async function downloadMedia(ws, id, mime) {
  const meta = await graph(ws, 'GET', id);
  const res = await fetch(meta.url, { headers: { Authorization: `Bearer ${ws.get('access_token')}`, 'User-Agent': 'WhatsAppCRM/1.0' } });
  if (!res.ok) throw new Error(`Media download failed (${res.status})`);
  const name = `in_${crypto.randomBytes(10).toString('hex')}${extForMime(meta.mime_type || mime)}`;
  fs.writeFileSync(ws.uploadPath(name), Buffer.from(await res.arrayBuffer()));
  return name;
}

const markRead = (ws, messageId) => graph(ws, 'POST', `${ws.get('phone_number_id')}/messages`, {
  messaging_product: 'whatsapp', status: 'read', message_id: messageId,
}).catch(() => {});

// Shows "typing…" to the customer (also marks their message read). WhatsApp hides it after 25s or when we reply.
const typing = (ws, messageId) => graph(ws, 'POST', `${ws.get('phone_number_id')}/messages`, {
  messaging_product: 'whatsapp', status: 'read', message_id: messageId, typing_indicator: { type: 'text' },
}).catch(() => {});

async function templates(ws) {
  if (!ws.get('waba_id')) throw new Error('Add your WhatsApp Business Account ID in "Connect WhatsApp" to load templates.');
  const d = await graph(ws, 'GET', `${ws.get('waba_id')}/message_templates?fields=name,language,status,category,components&limit=200`);
  return d.data || [];
}

const phoneInfo = (ws) => graph(ws, 'GET', `${ws.get('phone_number_id')}?fields=display_phone_number,verified_name,quality_rating,messaging_limit_tier,status`);

module.exports = { send, mediaId, downloadMedia, markRead, typing, templates, phoneInfo };
