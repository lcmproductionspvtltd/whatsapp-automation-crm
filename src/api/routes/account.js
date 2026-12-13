// API: Login, sign-up and the current user.
'use strict';
const languages = require('../../bot/languages');
const auth = require('../../core/auth');
const { initWs } = require('../../core/workspace');
const { platform } = require('../http');

module.exports = {
  'GET me': ({ acc, ws }) => ({
    account: auth.publicAccount(acc),
    allow_signup: auth.config().allow_signup,
    connected: ws ? ws.connected() : false,
    business_name: ws ? ws.get('business_name') : '',
    business_type: ws ? ws.get('business_type') : 'shop',
    timezone: ws ? ws.get('timezone') : 'Asia/Kolkata', // every date and time on screen uses it
    business: ws ? require('../../whatsapp/profile').summary(ws) : null,
    languages: ws ? languages.enabled(ws) : ['en'],
    // public parts of the owner's Meta app, so the Connect page can show Meta's one-click signup
    meta:
      platform().app_id && platform().config_id
        ? {
            app_id: platform().app_id,
            config_id: platform().config_id,
            graph_version: platform().graph_version || 'v25.0',
          }
        : null,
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

  'POST logout': ({ req, res }) => {
    auth.endSession(req);
    res.setHeader('Set-Cookie', auth.cookieHeader(null));
    return { ok: true };
  },

  'POST password': ({ acc, body, res, secure }) => {
    auth.changePassword(acc, body.current, body.password);
    // other devices are signed out; this one gets a fresh login
    res.setHeader('Set-Cookie', auth.cookieHeader(auth.startSession(acc.id), secure));
    return { ok: true };
  },
};
