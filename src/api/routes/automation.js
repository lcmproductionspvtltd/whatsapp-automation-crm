// API: Business answers, custom rules and the bot tester.
'use strict';
const bot = require('../../bot/engine');
const nlu = require('../../bot/nlu');
const { nowIso } = require('../../core/util');
const { fail, cleanAnswers } = require('../http');

// One pretend customer per account for "Test your bot" (kept in memory only)
const sims = new Map();
module.exports = {
  'POST ai_test': async ({ ws }) => ({ ok: true, reply: await require('../../bot/ai').test(ws) }),
  // Providers for the AI settings page, and whether the owner shares an AI with this business
  'GET ai_info': () => {
    const ai = require('../../bot/ai');
    const P = ai.platformAi();
    return {
      providers: Object.fromEntries(
        Object.entries(ai.PROVIDERS).map(([k, v]) => [
          k,
          { name: v.name, base: v.base, model: v.model, keys: v.keys, nokey: Boolean(v.nokey) },
        ]),
      ),
      platform: ai.platformReady()
        ? { provider: (ai.PROVIDERS[P.provider] || {}).name || P.provider, model: P.model, limit: P.limit }
        : null,
    };
  },
  // "Load models": ask the provider which models this key can use
  'POST ai_models': async ({ ws, body }) => {
    const ai = require('../../bot/ai');
    const provider = String(body.provider || ws.get('ai_provider'));
    const P = ai.PROVIDERS[provider] || ai.PROVIDERS.custom;
    let key = String(body.api_key || '');
    if (!key || key.startsWith('••••')) key = provider === ws.get('ai_provider') ? ws.get('ai_api_key') : '';
    const base = (String(body.base_url || '').trim() || P.base).replace(/\/$/, '');
    if (!base) fail('Enter the API address first.');
    if (!key && !P.nokey) fail('Paste your API key first.');
    try {
      return { models: await ai.models({ kind: provider === 'anthropic' ? 'anthropic' : 'openai', base, key }) };
    } catch (e) {
      fail('Could not load models: ' + e.message);
    }
  },
  'GET faq': ({ ws }) => ({
    faq: ws.faq,
    intents: Object.fromEntries(
      Object.entries(nlu.INTENTS).map(([k, v]) => [
        k,
        { label: v.label, product: Boolean(v.product), chat: Boolean(v.chat), words: v.words },
      ]),
    ),
  }),

  'POST faq_save': ({ ws, body }) => {
    const list = ws.faq;
    list.splice(0, list.length, ...cleanAnswers(body.faq || []));
    ws.save('faq');
    return { ok: true };
  },

  'POST simulate': async ({ ws, acc, body }) => {
    const key = ws.id;
    if (body.reset || !sims.has(key)) {
      sims.set(key, {
        id: -1,
        wa_id: '910000000000',
        name: body.name || acc.name || 'Test',
        profile_name: '',
        stage: 'new',
        tags: '',
        opted_out: false,
        bot_paused: false,
        created_at: nowIso(),
      });
      if (body.reset && !body.text && !body.button) return { replies: [], contact: sims.get(key) };
    }
    const c = sims.get(key);
    ws.set('setup_tested', '1');
    const replies = await bot.simulate(ws, c, { text: String(body.text || ''), button: body.button || null });
    return {
      replies,
      contact: {
        stage: c.stage,
        tags: c.tags,
        bot_paused: c.bot_paused,
        needs_reply: Boolean(c.needs_reply),
        opted_out: c.opted_out,
        product: (ws.products.find((p) => p.id === c.ctx_product) || {}).name || null,
      },
    };
  },

  'GET rules': ({ ws }) => ({ rules: ws.rules }),

  'POST rule_save': ({ ws, body }) => {
    if (!String(body.name || '').trim()) fail('Give the rule a name');
    if (!['contains', 'exact', 'starts_with', 'regex', 'first_message', 'button'].includes(body.trigger_type))
      fail('Pick a trigger');
    if (body.trigger_type === 'regex') {
      try {
        new RegExp(body.trigger_value, 'iu');
      } catch {
        fail('That pattern is not valid');
      }
    }
    let r = body.id ? ws.rules.find((x) => x.id === Number(body.id)) : null;
    if (!r) {
      r = { id: ws.nextId('rule'), created_at: nowIso() };
      ws.rules.push(r);
    }
    Object.assign(r, {
      name: String(body.name).trim(),
      trigger_type: body.trigger_type,
      trigger_value: String(body.trigger_value || '').trim(),
      actions: Array.isArray(body.actions) ? body.actions : [],
      priority: Number(body.priority ?? 100),
      active: Boolean(body.active),
    });
    ws.save('rules');
    return { ok: true };
  },

  'POST rule_delete': ({ ws, body }) => {
    const i = ws.rules.findIndex((r) => r.id === Number(body.id));
    if (i >= 0) ws.rules.splice(i, 1);
    ws.save('rules');
    return { ok: true };
  },
};
