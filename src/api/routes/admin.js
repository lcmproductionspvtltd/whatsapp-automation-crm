// API: Owner tools: Meta app for one-click connect, and managing accounts.
'use strict';
const auth = require('../../core/auth');
const store = require('../../core/store');
const { getWs, initWs, deleteWs } = require('../../core/workspace');
const { fail, isOwner, baseUrl, platform, platformVerifyToken } = require('../http');

module.exports = {
  // Owner: the Meta app that powers one-click connect for every account
  'GET platform': ({ acc, req }) => {
    if (!isOwner(acc)) fail('Only the owner can see this', 403);
    const P = platform();
    return {
      app_id: P.app_id || '',
      config_id: P.config_id || '',
      graph_version: P.graph_version || 'v25.0',
      has_secret: Boolean(P.app_secret),
      webhook_url: baseUrl(req) + '/webhook',
      verify_token: platformVerifyToken(),
      origin: baseUrl(req),
      ai: (({ provider, model, base_url, api_key, share, limit }) => ({
        provider,
        model,
        base_url,
        api_key: api_key ? '••••' + api_key.slice(-4) : '',
        share: Boolean(share),
        limit,
      }))(require('../../bot/ai').platformAi()),
    };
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

  // Owner: one AI account shared with every business (they choose "Use the shared AI" in Settings → AI)
  'POST platform_ai_save': ({ acc, body }) => {
    if (!isOwner(acc)) fail('Only the owner can do this', 403);
    const ai = require('../../bot/ai');
    const A = ai.platformAi();
    if (body.provider !== undefined) {
      if (!ai.PROVIDERS[body.provider]) fail('Unknown AI provider');
      A.provider = body.provider;
    }
    if (body.model !== undefined) A.model = String(body.model).trim().slice(0, 120);
    if (body.base_url !== undefined) {
      const u = String(body.base_url).trim();
      if (u && !/^https?:\/\/\S+$/i.test(u)) fail('The API address must start with https://');
      A.base_url = u;
    }
    if (body.api_key !== undefined && !String(body.api_key).startsWith('••••')) A.api_key = String(body.api_key).trim();
    if (body.share !== undefined) A.share = Boolean(body.share) && body.share !== '0';
    if (body.limit !== undefined) A.limit = Math.max(1, Math.min(100000, Number(body.limit) || 200));
    store.save('config');
    return { ok: true };
  },
  'POST platform_ai_test': async ({ acc, ws }) => {
    if (!isOwner(acc)) fail('Only the owner can do this', 403);
    const ai = require('../../bot/ai');
    const A = ai.platformAi();
    const P = ai.PROVIDERS[A.provider] || ai.PROVIDERS.custom;
    const c = {
      provider: A.provider,
      kind: A.provider === 'anthropic' ? 'anthropic' : 'openai',
      base: (A.base_url || P.base).replace(/\/$/, ''),
      model: A.model || P.model,
      key: A.api_key,
    };
    if (!c.key && !P.nokey) fail('Add the API key first.');
    try {
      return { ok: true, reply: await ai.test(ws, c) };
    } catch (e) {
      fail(e.message);
    }
  },
  'POST platform_ai_models': async ({ acc, body }) => {
    if (!isOwner(acc)) fail('Only the owner can do this', 403);
    const ai = require('../../bot/ai');
    const A = ai.platformAi();
    const provider = String(body.provider || A.provider);
    const P = ai.PROVIDERS[provider] || ai.PROVIDERS.custom;
    let key = String(body.api_key || '');
    if (!key || key.startsWith('••••')) key = provider === A.provider ? A.api_key : '';
    const base = (String(body.base_url || '').trim() || P.base).replace(/\/$/, '');
    if (!key && !P.nokey) fail('Paste the API key first.');
    try {
      return { models: await ai.models({ kind: provider === 'anthropic' ? 'anthropic' : 'openai', base, key }) };
    } catch (e) {
      fail('Could not load models: ' + e.message);
    }
  },

  'GET accounts': ({ acc }) => {
    if (!isOwner(acc)) fail('Only the owner can see this', 403);
    return {
      allow_signup: auth.config().allow_signup,
      accounts: auth.businesses().map((a) => {
        const w = getWs(a.id);
        return {
          ...auth.publicAccount(a),
          connected: w.connected(),
          phone: w.get('display_phone'),
          contacts: w.contacts.length,
        };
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
    const a = auth.businesses().find((x) => x.id === Number(body.id)) || fail('Account not found');
    auth.setPassword(a, body.password);
    return { ok: true };
  },

  'POST signup_toggle': ({ acc, body }) => {
    if (!isOwner(acc)) fail('Only the owner can do this', 403);
    auth.config().allow_signup = Boolean(body.allow_signup);
    store.save('config');
    return { ok: true };
  },

  // Owner: one file with the whole server — every business, all logins and team members
  'GET server_backup': ({ acc, res }) => {
    if (!isOwner(acc)) fail('Only the owner can do this', 403);
    const backup = require('../../core/backup');
    let file;
    try {
      file = backup.encode(backup.packServer());
    } catch (e) {
      fail(e.message);
    }
    const day = new Date().toISOString().slice(0, 10);
    res.writeHead(200, {
      'Content-Type': 'application/gzip',
      'Content-Length': file.length,
      'Content-Disposition': `attachment; filename="ibill-crm-server-backup-${day}.json.gz"`,
    });
    res.end(file);
  },
  'POST server_restore': ({ acc, raw }) => {
    if (!isOwner(acc)) fail('Only the owner can do this', 403);
    const backup = require('../../core/backup');
    let files;
    try {
      files = backup.unpackServer(backup.decode(raw));
    } catch (e) {
      fail(e.message);
    }
    // logins come from the backup now: everyone signs in again
    return { ok: true, files, businesses: auth.businesses().length };
  },
};
