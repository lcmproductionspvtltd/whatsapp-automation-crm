// Shared helpers used by the API routes.
'use strict';
const { hasContent } = require('../bot/languages');
const crypto = require('crypto');
const path = require('path');
const auth = require('../core/auth');
const store = require('../core/store');
const tunnel = require('../core/tunnel');
const { DEFAULTS, SECRET_KEYS } = require('../core/workspace');

class HttpError extends Error {
  constructor(status, msg) {
    super(msg);
    this.status = status;
  }
}
/** Stop the request with an error message shown to the user. */
const fail = (msg, status = 400) => {
  throw new HttpError(status, msg);
};

const STAGES = ['new', 'interested', 'hot lead', 'customer', 'lost'];
const isOwner = (acc) => Boolean(acc && acc.role === 'owner');

/** Public address of this server (env PUBLIC_URL > internet tunnel > request host). */
function baseUrl(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, '');
  if (tunnel.url()) return tunnel.url();
  const proto = (req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http')).split(',')[0].trim();
  return `${proto}://${req.headers['x-forwarded-host'] || req.headers.host}`;
}

/** Settings for the dashboard, with secrets masked. */
function maskedSettings(ws) {
  const out = {};
  for (const k of Object.keys(DEFAULTS)) {
    let v = ws.text(k); // stock texts follow the business type (shop / services)
    if (SECRET_KEYS.includes(k) && v) v = '••••••••' + (v.length > 12 ? v.slice(-4) : '');
    out[k] = v;
  }
  return out;
}

/** The owner's Meta app (for one-click connect), stored in data/config.json. */
const platform = () => {
  const c = auth.config();
  c.meta = c.meta || {};
  return c.meta;
};
function platformVerifyToken() {
  const P = platform();
  if (!P.verify_token) {
    P.verify_token = crypto.randomBytes(12).toString('hex');
    store.save('config');
  }
  return P.verify_token;
}

/** The team answered: remove the "needs you" flag. */
function clearNeeds(ws, id) {
  const c = ws.contact(id);
  if (c && c.needs_reply) {
    c.needs_reply = false;
    ws.save('contacts');
  }
}

/** Validate answers (product or business) coming from the dashboard. */
function cleanAnswers(list) {
  return (Array.isArray(list) ? list : [])
    .filter((a) => a && a.intent && hasContent(a))
    .slice(0, 60)
    .map((a, i) => ({
      id: a.id || `a${Date.now().toString(36)}${i}`,
      intent: String(a.intent),
      words: String(a.words || '').trim(),
      text: String(a.text || '').trim(),
      text_ml: String(a.text_ml || '').trim(),
      text_mg: String(a.text_mg || '').trim(),
      text_hi: String(a.text_hi || '').trim(),
      text_ar: String(a.text_ar || '').trim(),
      ...Object.fromEntries(
        ['ta', 'te', 'kn', 'bn', 'gu', 'pa'].map((l) => [`text_${l}`, String(a[`text_${l}`] || '').trim()]),
      ),
      voice: a.voice ? path.basename(String(a.voice)) : null,
      image: a.image ? path.basename(String(a.image)) : null,
      file: a.file ? path.basename(String(a.file)) : null,
      filename: String(a.filename || '').slice(0, 120),
    }));
}

module.exports = {
  HttpError,
  fail,
  STAGES,
  isOwner,
  baseUrl,
  maskedSettings,
  platform,
  platformVerifyToken,
  clearNeeds,
  cleanAnswers,
};
