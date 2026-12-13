// Client for the official WhatsApp Business Cloud API (Meta Graph API). Uses Node's built-in fetch.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { mimeOf, extForMime } = require('../core/util');

const GRAPH_BASE = (process.env.WA_GRAPH_BASE || 'https://graph.facebook.com').replace(/\/$/, '');

async function graph(ws, method, p, body, isForm = false) {
  if (!ws.connected()) throw new Error('WhatsApp is not connected yet. Open "Connect WhatsApp" and add your number.');
  const headers = { Authorization: `Bearer ${ws.get('access_token')}` };
  if (body && !isForm) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(`${GRAPH_BASE}/${ws.get('graph_version')}/${p}`, {
      method,
      headers,
      body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
      signal: AbortSignal.timeout(60000),
    });
  } catch (e) {
    throw new Error('Network error talking to WhatsApp: ' + e.message);
  }
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!res.ok) {
    const e = data.error || {};
    let msg = e.error_user_msg || e.message || `WhatsApp API error ${res.status}`;
    if (e.code) msg = `[${e.code}] ${msg}`;
    throw new Error(msg);
  }
  return data;
}

const send = (ws, to, payload) =>
  graph(ws, 'POST', `${ws.get('phone_number_id')}/messages`, {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to,
    ...payload,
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
  const res = await fetch(meta.url, {
    headers: { Authorization: `Bearer ${ws.get('access_token')}`, 'User-Agent': 'iBill-WhatsApp-CRM/1.0' },
  });
  if (!res.ok) throw new Error(`Media download failed (${res.status})`);
  const name = `in_${crypto.randomBytes(10).toString('hex')}${extForMime(meta.mime_type || mime)}`;
  fs.writeFileSync(ws.uploadPath(name), Buffer.from(await res.arrayBuffer()));
  return name;
}

const markRead = (ws, messageId) =>
  graph(ws, 'POST', `${ws.get('phone_number_id')}/messages`, {
    messaging_product: 'whatsapp',
    status: 'read',
    message_id: messageId,
  }).catch(() => {});

// Shows "typing…" to the customer (also marks their message read). WhatsApp hides it after 25s or when we reply.
const typing = (ws, messageId) =>
  graph(ws, 'POST', `${ws.get('phone_number_id')}/messages`, {
    messaging_product: 'whatsapp',
    status: 'read',
    message_id: messageId,
    typing_indicator: { type: 'text' },
  }).catch(() => {});

async function templates(ws) {
  if (!ws.get('waba_id'))
    throw new Error('Add your WhatsApp Business Account ID in "Connect WhatsApp" to load templates.');
  const d = await graph(
    ws,
    'GET',
    `${ws.get('waba_id')}/message_templates?fields=name,language,status,category,components&limit=200`,
  );
  return d.data || [];
}

// ---------- Embedded Signup (one-click connect, incl. coexistence) ----------
async function rawGraph(method, p, token, body) {
  const res = await fetch(`${GRAPH_BASE}/${process.env.WA_GRAPH_VERSION || 'v25.0'}/${p}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = data.error || {};
    const err = new Error(`[${e.code || res.status}] ${e.error_user_msg || e.message || 'WhatsApp API error'}`);
    err.code = e.code;
    throw err;
  }
  return data;
}
/** Exchange the code from Meta's signup popup for the business's access token. */
const exchangeCode = (appId, appSecret, code) =>
  rawGraph(
    'GET',
    `oauth/access_token?client_id=${encodeURIComponent(appId)}&client_secret=${encodeURIComponent(appSecret)}&code=${encodeURIComponent(code)}`,
  );
/** Ask Meta to send this WhatsApp Business account's webhooks to our app. */
const subscribeApp = (wabaId, token) => rawGraph('POST', `${wabaId}/subscribed_apps`, token);
/** Send this WhatsApp Business account's webhooks to another address (e.g. this computer's tunnel). */
const setCallback = (wabaId, token, url, verifyToken) =>
  rawGraph('POST', `${wabaId}/subscribed_apps`, token, { override_callback_uri: url, verify_token: verifyToken });
/** Register a brand-new Cloud API number (not used for coexistence numbers). */
const registerNumber = (phoneId, token, pin) =>
  rawGraph('POST', `${phoneId}/register`, token, { messaging_product: 'whatsapp', pin });
/** Coexistence: ask the phone to share contacts ('smb_app_state_sync') or up to 6 months of chats ('history'). */
async function requestSync(ws, type) {
  try {
    return await graph(ws, 'POST', `${ws.get('phone_number_id')}/smb_app_data`, {
      messaging_product: 'whatsapp',
      sync_type: type,
    });
  } catch (e) {
    if (String(e.message).includes('135000')) return { ok: true, already: true }; // already requested
    throw e;
  }
}

const phoneInfo = (ws) =>
  graph(
    ws,
    'GET',
    `${ws.get('phone_number_id')}?fields=display_phone_number,verified_name,quality_rating,messaging_limit_tier,status`,
  );

// ---------- WhatsApp Catalog (Meta Commerce Manager) ----------
// Catalogs connected to the WhatsApp Business Account. Needs the catalog_management permission on the token.
async function catalogs(ws) {
  if (!ws.get('waba_id')) throw new Error('Add your WhatsApp Business Account ID in "Connect WhatsApp" first.');
  const d = await graph(ws, 'GET', `${ws.get('waba_id')}/product_catalogs?fields=id,name,product_count`);
  return d.data || [];
}

// Every product in a catalog (follows paging)
async function catalogProducts(ws, catalogId) {
  const fields = 'id,retailer_id,name,description,price,currency,image_url,availability,visibility,url';
  const all = [];
  let after = '';
  for (let page = 0; page < 50; page++) {
    const d = await graph(
      ws,
      'GET',
      `${catalogId}/products?fields=${fields}&limit=100${after ? `&after=${encodeURIComponent(after)}` : ''}`,
    );
    all.push(...(d.data || []));
    after = d.paging && d.paging.next && d.paging.cursors && d.paging.cursors.after;
    if (!after) break;
  }
  return all;
}

// Shopping buttons on WhatsApp: catalog icon on your profile, and the cart
const commerceSettings = (ws) =>
  graph(ws, 'GET', `${ws.get('phone_number_id')}/whatsapp_commerce_settings`).then((d) => (d.data || [])[0] || {});
const setCommerceSettings = (ws, { cart, visible }) =>
  graph(
    ws,
    'POST',
    `${ws.get('phone_number_id')}/whatsapp_commerce_settings?is_cart_enabled=${Boolean(cart)}&is_catalog_visible=${Boolean(visible)}`,
  );

// Download a catalog product photo so it can also be used in normal messages
async function downloadUrl(ws, url) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(30000),
    headers: { 'User-Agent': 'iBill-WhatsApp-CRM/1.0' },
  });
  if (!res.ok) throw new Error(`Image download failed (${res.status})`);
  const type = (res.headers.get('content-type') || 'image/jpeg').split(';')[0];
  if (!/^image\/(jpeg|png)$/.test(type)) throw new Error('Catalog image is not JPG or PNG');
  const name = `image_${crypto.randomBytes(10).toString('hex')}${type === 'image/png' ? '.png' : '.jpg'}`;
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > 5 * 1024 * 1024) throw new Error('Catalog image is over 5 MB');
  fs.writeFileSync(ws.uploadPath(name), buf);
  return name;
}

// The business profile shown to customers in WhatsApp (photo, about, description…)
async function businessProfile(ws) {
  const d = await graph(
    ws,
    'GET',
    `${ws.get('phone_number_id')}/whatsapp_business_profile?fields=about,address,description,email,profile_picture_url,websites,vertical`,
  );
  return (d.data && d.data[0]) || {};
}

module.exports = {
  businessProfile,
  catalogs,
  catalogProducts,
  commerceSettings,
  setCommerceSettings,
  downloadUrl,
  send,
  mediaId,
  downloadMedia,
  markRead,
  typing,
  templates,
  phoneInfo,
  exchangeCode,
  subscribeApp,
  setCallback,
  registerNumber,
  requestSync,
};
