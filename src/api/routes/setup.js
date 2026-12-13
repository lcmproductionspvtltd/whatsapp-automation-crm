// API: the Setup guide — which steps are done, worked out from real data where possible.
'use strict';
const { DEFAULTS } = require('../../core/workspace');
const { fail, isOwner, baseUrl, platform } = require('../http');

// Steps that happen inside Meta's websites: the user ticks them off themselves
const MANUAL = ['portfolio', 'meta_app', 'token', 'go_live', 'templates', 'tech_provider'];

function marks(ws) {
  try {
    return JSON.parse(ws.get('setup_marks') || '{}');
  } catch {
    return {};
  }
}

module.exports = {
  'GET setup': ({ acc, ws, req }) => {
    const m = marks(ws);
    const answers = ws.faq.length + ws.products.reduce((n, p) => n + (p.answers || []).length, 0);
    const P = platform();
    return {
      owner: isOwner(acc),
      webhook_url: baseUrl(req) + '/webhook',
      verify_token: ws.get('verify_token'),
      done: {
        password: !acc.must_change_password,
        business: ws.get('business_name') !== DEFAULTS.business_name,
        portfolio: Boolean(m.portfolio),
        meta_app: Boolean(m.meta_app) || ws.connected(),
        token: Boolean(m.token) || ws.connected(),
        connected: ws.connected(),
        webhook: Boolean(ws.get('last_webhook_at')),
        go_live: Boolean(m.go_live),
        products: ws.products.length > 0,
        answers: answers > 0,
        templates: Boolean(m.templates),
        catalog: Boolean(ws.get('catalog_id')),
        tested: ws.get('setup_tested') === '1',
        workflows: ws._('workflows', []).some((w) => w.active),
        appointments: Boolean(ws.get('appt_hours')),
        tech_provider: Boolean(m.tech_provider),
        platform: Boolean(P.app_id && P.config_id && P.app_secret),
      },
      counts: {
        products: ws.products.length,
        answers,
        workflows: ws._('workflows', []).filter((w) => w.active).length,
      },
      business_type: ws.get('business_type'),
      display_phone: ws.get('display_phone') || '',
      last_webhook_at: ws.get('last_webhook_at') || null,
    };
  },

  'POST setup_mark': ({ ws, body }) => {
    if (!MANUAL.includes(body.step)) fail('Unknown step');
    const m = marks(ws);
    m[body.step] = Boolean(body.done);
    ws.set('setup_marks', JSON.stringify(m));
    return { ok: true };
  },
};
