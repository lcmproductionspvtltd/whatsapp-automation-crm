// API: Integrations — API keys for other software, and outgoing webhooks to it.
'use strict';
const crypto = require('crypto');
const { nowIso } = require('../../util');
const { fail, baseUrl } = require('../http');
const restApi = require('../../integrations/rest-api');
const outbound = require('../../integrations/outbound');

const EVENTS = ['message.received', 'message.status'];
const keyView = (k) => ({
  id: k.id,
  name: k.name,
  prefix: k.prefix,
  created_at: k.created_at,
  last_used_at: k.last_used_at || null,
});

module.exports = {
  'GET api_keys': ({ ws, req }) => ({
    base_url: baseUrl(req, ws) + '/api/v1',
    keys: ws.apiKeys.map(keyView),
    webhook: {
      url: ws.get('api_webhook_url'),
      secret: ws.get('api_webhook_secret'),
      events: ws.list('api_webhook_events'),
    },
    bot_reply: ws.get('api_bot_reply') === '1',
    events: EVENTS,
  }),

  // The full key is shown once; only its hash is stored
  'POST api_key_create': ({ ws, body }) => {
    const name =
      String(body.name || '')
        .trim()
        .slice(0, 60) || 'Integration';
    if (ws.apiKeys.length >= 20) fail('Up to 20 API keys. Delete one you no longer use.');
    const key = restApi.newKey();
    const k = {
      id: crypto.randomBytes(6).toString('hex'),
      name,
      prefix: key.slice(0, 12) + '…',
      hash: restApi.hashKey(key),
      created_at: nowIso(),
    };
    ws.apiKeys.push(k);
    ws.save('api_keys');
    return { ok: true, key, item: keyView(k) };
  },

  'POST api_key_delete': ({ ws, body }) => {
    const i = ws.apiKeys.findIndex((k) => k.id === String(body.id));
    if (i < 0) fail('Key not found');
    ws.apiKeys.splice(i, 1);
    ws.save('api_keys');
    return { ok: true };
  },

  'POST api_settings_save': ({ ws, body }) => {
    const url = String(body.url || '').trim();
    if (url && !/^https?:\/\/\S+$/i.test(url)) fail('Webhook URL must start with https://');
    ws.set('api_webhook_url', url);
    ws.set(
      'api_webhook_events',
      (Array.isArray(body.events) ? body.events : EVENTS).filter((e) => EVENTS.includes(e)).join(','),
    );
    if (!ws.get('api_webhook_secret') || body.new_secret)
      ws.set('api_webhook_secret', crypto.randomBytes(20).toString('hex'));
    if (body.bot_reply !== undefined) ws.set('api_bot_reply', body.bot_reply ? '1' : '0');
    return { ok: true, secret: ws.get('api_webhook_secret') };
  },

  'POST api_webhook_test': async ({ ws }) => {
    const url = ws.get('api_webhook_url') || fail('Add your webhook URL first.');
    const body = JSON.stringify({
      event: 'test',
      created_at: nowIso(),
      data: { message: 'Hello from WhatsApp CRM 👋' },
    });
    try {
      const status = await outbound.post(url, body, ws.get('api_webhook_secret'));
      return { ok: true, status };
    } catch (e) {
      fail(`Your server did not accept the test: ${e.message}`);
    }
  },
};
