// API: Connecting a WhatsApp number (manual or Meta one-click), its settings and templates.
'use strict';
const { SERVICE_TEXT, BOTH_TEXT } = require('../../bot/services');
const auth = require('../../core/auth');
const wa = require('../../whatsapp/cloud-api');
const tunnel = require('../../core/tunnel');
const { getWs, DEFAULTS, SECRET_KEYS } = require('../../core/workspace');
const { fail, baseUrl, maskedSettings, platform } = require('../http');

module.exports = {
  'GET settings': ({ ws, req }) => ({
    settings: maskedSettings(ws),
    webhook_url: baseUrl(req) + '/webhook',
    connected: ws.connected(),
    tunnel: tunnel.info(),
    public_url: baseUrl(req),
    webhook_auto: require('../../whatsapp/webhook-address').status(ws),
  }),

  // On your own computer: tell Meta this computer's current address now (it is also done on every start)
  'POST webhook_sync': async ({ ws, body }) => {
    const W = require('../../whatsapp/webhook-address');
    if ('auto' in body) ws.set('webhook_auto', body.auto ? '1' : '0');
    if (body.auto === false) return { ok: true, webhook_auto: W.status(ws) };
    if (!W.current())
      fail('This only works while the app runs on your computer with the internet tunnel (Setup.command).');
    if (!ws.connected()) fail('Connect your WhatsApp number first.');
    const done = await W.syncOne(ws);
    if (!done)
      fail('Meta did not accept the address yet: ' + (ws.get('webhook_sync_error') || 'please try again in a minute'));
    return { ok: true, webhook_auto: W.status(ws) };
  },

  'POST settings_save': ({ ws, acc, body }) => {
    const CONNECTION = [
      'phone_number_id',
      'waba_id',
      'access_token',
      'app_secret',
      'coexistence',
      'graph_version',
      'ai_api_key',
    ];
    for (const [k, v] of Object.entries(body)) {
      if (!(k in DEFAULTS) || k === 'verify_token') continue;
      if (acc.workspace_id && CONNECTION.includes(k)) continue; // team members can't change the connection
      if (SECRET_KEYS.includes(k) && String(v).startsWith('••••')) continue; // unchanged secret
      let val = typeof v === 'boolean' ? (v ? '1' : '0') : String(v).trim();
      // a stock text left as it is keeps following the business type (shop ↔ services)
      if (k in SERVICE_TEXT && (val === SERVICE_TEXT[k] || val === DEFAULTS[k] || val === BOTH_TEXT[k])) val = '';
      if (k === 'business_type' && !['shop', 'services', 'both'].includes(val)) continue;
      ws.set(k, val);
    }
    return { ok: true };
  },

  // Save the number's credentials and check them against WhatsApp right away
  'POST connect': async ({ ws, body }) => {
    const pid = String(body.phone_number_id || '').trim();
    if (!/^\d{6,}$/.test(pid))
      fail('Phone number ID should be the long number from Meta → WhatsApp → API Setup (not your phone number).');
    const other = auth.businesses().find((a) => a.id !== ws.id && getWs(a.id).get('phone_number_id') === pid);
    if (other) fail('This WhatsApp number is already connected to another account.');
    const prev = { ...ws.settingsRaw };
    ws.set('phone_number_id', pid);
    ws.set('waba_id', String(body.waba_id || '').trim());
    if (body.access_token && !String(body.access_token).startsWith('••••'))
      ws.set('access_token', String(body.access_token).trim());
    if (body.app_secret !== undefined && !String(body.app_secret).startsWith('••••'))
      ws.set('app_secret', String(body.app_secret).trim());
    try {
      const info = await wa.phoneInfo(ws);
      ws.set('display_phone', info.display_phone_number || '');
      if (info.verified_name && ws.get('business_name') === DEFAULTS.business_name)
        ws.set('business_name', info.verified_name);
      require('../../whatsapp/profile')
        .refresh(ws)
        .catch(() => {});
      require('../../whatsapp/webhook-address') // running on a computer: point Meta at it straight away
        .syncOne(ws)
        .catch(() => {});
      return { ok: true, info };
    } catch (e) {
      Object.assign(ws.settingsRaw, prev);
      ws.save('settings'); // roll back bad credentials
      fail('WhatsApp did not accept these details: ' + e.message);
    }
  },

  // One-click connect through Meta's Embedded Signup popup (new number, or coexistence with the WhatsApp Business app)
  'POST embedded_signup': async ({ ws, body }) => {
    const P = platform();
    if (!P.app_id || !P.app_secret) fail('The owner has not set up the Meta app yet (Accounts → Meta app).');
    const code = String(body.code || ''),
      waba = String(body.waba_id || '').trim(),
      pid = String(body.phone_number_id || '').trim();
    if (!code || !/^\d+$/.test(waba) || !/^\d+$/.test(pid))
      fail('Meta did not return the number details. Please try again.');
    const other = auth.businesses().find((a) => a.id !== ws.id && getWs(a.id).get('phone_number_id') === pid);
    if (other) fail('This WhatsApp number is already connected to another account.');
    let token;
    try {
      token = (await wa.exchangeCode(P.app_id, P.app_secret, code)).access_token;
    } catch (e) {
      fail('Could not finish the Meta login: ' + e.message);
    }
    if (!token) fail('Meta did not return an access token.');
    try {
      await wa.subscribeApp(waba, token);
    } catch (e) {
      fail('Could not subscribe to this WhatsApp account: ' + e.message);
    }
    const coex = Boolean(body.coexistence);
    if (!coex) {
      const pin = String(Math.floor(100000 + Math.random() * 900000));
      try {
        await wa.registerNumber(pid, token, pin);
        ws.set('register_pin', pin);
      } catch (e) {
        if (!/already registered|133005|133010/i.test(e.message)) console.warn('[signup] register:', e.message);
      }
    }
    Object.entries({
      phone_number_id: pid,
      waba_id: waba,
      access_token: token,
      app_secret: P.app_secret,
      coexistence: coex ? '1' : '0',
      graph_version: P.graph_version || 'v25.0',
    }).forEach(([k, v]) => ws.set(k, v));
    let info = {};
    try {
      info = await wa.phoneInfo(ws);
      ws.set('display_phone', info.display_phone_number || '');
      if (info.verified_name && ws.get('business_name') === DEFAULTS.business_name)
        ws.set('business_name', info.verified_name);
    } catch (e) {
      console.warn('[signup] info:', e.message);
    }
    const sync = {};
    if (coex) {
      // contacts first, then chat history (Meta only accepts the history request for a short time after connecting)
      for (const t of ['smb_app_state_sync', 'history']) {
        try {
          await wa.requestSync(ws, t);
          sync[t] = 'requested';
        } catch (e) {
          sync[t] = e.message;
        }
      }
    }
    require('../../whatsapp/webhook-address')
      .syncOne(ws)
      .catch(() => {});
    return { ok: true, info, coexistence: coex, sync };
  },

  'POST request_sync': async ({ ws }) => {
    if (ws.get('coexistence') !== '1')
      fail('History import is only for numbers that also use the WhatsApp Business app.');
    const out = {};
    for (const t of ['smb_app_state_sync', 'history']) {
      try {
        await wa.requestSync(ws, t);
        out[t] = 'requested';
      } catch (e) {
        out[t] = e.message;
      }
    }
    return { ok: true, sync: out };
  },

  'POST disconnect': ({ ws }) => {
    for (const k of ['phone_number_id', 'waba_id', 'access_token', 'app_secret', 'display_phone', 'coexistence'])
      ws.set(k, '');
    return { ok: true };
  },

  'POST test_connection': async ({ ws }) => ({ ok: true, info: await wa.phoneInfo(ws) }),

  'GET templates': async ({ ws }) => ({ templates: await wa.templates(ws) }),

  // WhatsApp business profile: photo, about, description… (fetched from Meta)
  'GET wa_profile': ({ ws }) => ({
    connected: ws.connected(),
    name: ws.get('business_name'),
    phone: ws.get('display_phone'),
    ...require('../../whatsapp/profile').get(ws),
  }),
  'POST wa_profile_refresh': async ({ ws }) => {
    if (!ws.connected()) fail('Connect your WhatsApp number first.');
    try {
      return { ok: true, ...(await require('../../whatsapp/profile').refresh(ws)) };
    } catch (e) {
      fail(e.message);
    }
  },
};
