// API: Owner tools: Meta app for one-click connect, and managing accounts.
'use strict';
const auth = require('../../auth');
const store = require('../../store');
const { getWs, initWs, deleteWs } = require('../../workspace');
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

  'GET accounts': ({ acc }) => {
    if (!isOwner(acc)) fail('Only the owner can see this', 403);
    return {
      allow_signup: auth.config().allow_signup,
      accounts: auth.accounts().list.map((a) => {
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
    const a = auth.accounts().list.find((x) => x.id === Number(body.id)) || fail('Account not found');
    auth.setPassword(a, body.password);
    return { ok: true };
  },

  'POST signup_toggle': ({ acc, body }) => {
    if (!isOwner(acc)) fail('Only the owner can do this', 403);
    auth.config().allow_signup = Boolean(body.allow_signup);
    store.save('config');
    return { ok: true };
  },
};
