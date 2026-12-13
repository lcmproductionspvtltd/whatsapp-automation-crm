// Outgoing webhooks for Integrations: tell another system (HRM, ERP, shop…) what happened.
// POST <api_webhook_url> with JSON { event, created_at, data } and header
// X-WACRM-Signature: sha256=<HMAC-SHA256 of the raw body with the webhook secret>.
'use strict';
const crypto = require('crypto');
const apps = require('./apps');

const sign = (secret, body) =>
  'sha256=' +
  crypto
    .createHmac('sha256', secret || '')
    .update(body)
    .digest('hex');

async function post(url, body, secret) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': 'iBill-WhatsApp-CRM-Webhook/1.0',
      'X-WACRM-Signature': sign(secret, body),
    },
    body,
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.status;
}

/** Fire and forget: one retry after 5 s. Never slows down or breaks message handling. */
function emit(ws, event, data) {
  require('../automation/workflows').onEvent(ws, event, data); // workflows started by this event
  apps.emit(ws, event, data);
  const url = ws.get('api_webhook_url');
  if (!url || !ws.list('api_webhook_events').includes(event)) return;
  const body = JSON.stringify({ event, created_at: new Date().toISOString(), data });
  const secret = ws.get('api_webhook_secret');
  post(url, body, secret).catch(() =>
    setTimeout(
      () => post(url, body, secret).catch((e) => console.warn('[integrations] webhook failed:', event, e.message)),
      5000,
    ),
  );
}

module.exports = { emit, post, sign };
