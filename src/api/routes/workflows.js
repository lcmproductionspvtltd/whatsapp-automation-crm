// API: Workflows — what to send, when, to whom. Create, test, switch on/off, see who is going through them,
// start one for a customer by hand, or build a whole set for a type of business in one go.
'use strict';
const { fail } = require('../http');
const W = require('../../automation/workflows');
const P = require('../../automation/presets');
const { nowIso } = require('../../core/util');

const needsTemplate = (wf) =>
  (wf.steps || []).some((s) => s.type === 'template' && !s.template) ||
  (W.OUTSIDE_WINDOW.includes(wf.trigger && wf.trigger.type) &&
    !(wf.steps || []).some((s) => s.type === 'template' || s.template) &&
    (wf.steps || []).some((s) => ['text', 'buttons', 'image', 'video', 'document', 'audio'].includes(s.type)));

function summary(ws, wf) {
  const runs = W.runsOf(ws).filter((r) => r.wf === wf.id);
  return {
    ...wf,
    fired: undefined,
    stats: wf.stats || { started: 0, done: 0, stopped: 0, sent: 0, failed: 0 },
    running: runs.filter((r) => r.status === 'waiting' || r.status === 'running').length,
    needs_template: needsTemplate(wf),
  };
}
const find = (ws, id) => W.flows(ws).find((w) => w.id === Number(id)) || fail('Workflow not found', 404);
const contactView = (c) => (c ? { id: c.id, name: c.name || c.profile_name || '', phone: c.wa_id } : null);

module.exports = {
  'GET workflows': ({ ws }) => ({
    workflows: W.flows(ws).map((w) => summary(ws, w)),
    triggers: W.TRIGGERS,
    outside_window: W.OUTSIDE_WINDOW,
    checks: W.CHECKS,
    categories: Object.fromEntries(
      Object.entries(P.CATEGORIES).map(([k, v]) => [
        k,
        {
          ...v,
          answers_count: (P.ANSWERS[v.answers] || []).length,
          answers_preview: (P.ANSWERS[v.answers] || []).map((a) => a[0].split(',')[0]),
        },
      ]),
    ),
    goals: P.GOALS,
    settings: {
      quiet: ws.get('wf_quiet') === '1',
      quiet_from: ws.get('wf_quiet_from') || '21:00',
      quiet_to: ws.get('wf_quiet_to') || '08:00',
      review_link: ws.get('review_link'),
      category: ws.get('business_category'),
      business_type: ws.get('business_type'),
    },
  }),

  'POST workflow_save': ({ ws, body }) => {
    let clean;
    try {
      clean = W.clean(body, ws);
    } catch (e) {
      fail(e.message);
    }
    const list = W.flows(ws);
    let wf;
    if (body.id) {
      wf = find(ws, body.id);
      Object.assign(wf, clean, { updated_at: nowIso() });
      // switched off: runs in progress stop at their next step
    } else {
      if (list.length >= 200) fail('You can have up to 200 workflows');
      wf = {
        id: ws.nextId('workflow'),
        ...clean,
        created_at: nowIso(),
        stats: { started: 0, done: 0, stopped: 0, sent: 0, failed: 0 },
      };
      list.push(wf);
    }
    W.saveFlows(ws);
    return { ok: true, workflow: summary(ws, wf) };
  },

  'POST workflow_toggle': ({ ws, body }) => {
    const wf = find(ws, body.id);
    wf.active = Boolean(body.active);
    W.saveFlows(ws);
    return { ok: true, workflow: summary(ws, wf) };
  },

  'POST workflow_duplicate': ({ ws, body }) => {
    const src = find(ws, body.id);
    const copy = JSON.parse(JSON.stringify({ ...src, fired: undefined }));
    Object.assign(copy, {
      id: ws.nextId('workflow'),
      name: (src.name + ' (copy)').slice(0, 80),
      active: false,
      created_at: nowIso(),
      stats: { started: 0, done: 0, stopped: 0, sent: 0, failed: 0 },
    });
    W.flows(ws).push(copy);
    W.saveFlows(ws);
    return { ok: true, workflow: summary(ws, copy) };
  },

  'POST workflow_delete': ({ ws, body }) => {
    const list = W.flows(ws);
    const i = list.findIndex((w) => w.id === Number(body.id));
    if (i < 0) fail('Workflow not found', 404);
    list.splice(i, 1);
    for (const r of W.runsOf(ws))
      if (r.wf === Number(body.id) && (r.status === 'waiting' || r.status === 'running'))
        W.finish(ws, r, 'stopped', 'Workflow deleted');
    W.saveFlows(ws);
    W.saveRuns(ws);
    return { ok: true };
  },

  // Try it in a pretend chat: waits are skipped, nothing is sent
  'POST workflow_test': async ({ ws, body }) => {
    let wf;
    if (body.workflow) {
      try {
        wf = W.clean({ ...body.workflow, active: true }, ws);
      } catch (e) {
        fail(e.message);
      }
    } else wf = find(ws, body.id);
    return W.test(ws, wf, { name: body.name, tags: body.tags, stage: body.stage });
  },

  'GET workflow_runs': ({ ws, query }) => {
    const id = Number(query.get('id')) || null;
    const cid = Number(query.get('contact_id')) || null;
    const runs = W.runsOf(ws)
      .filter((r) => (!id || r.wf === id) && (!cid || r.contact_id === cid))
      .slice(-300)
      .reverse()
      .map((r) => ({
        ...r,
        contact: contactView(ws.contact(r.contact_id)),
        workflow: (W.flows(ws).find((w) => w.id === r.wf) || {}).name || '',
      }));
    return { runs };
  },

  'POST workflow_run_stop': ({ ws, body }) => {
    const r = W.runsOf(ws).find((x) => x.id === Number(body.id)) || fail('Not found', 404);
    if (r.status === 'waiting' || r.status === 'running') W.finish(ws, r, 'stopped', 'Stopped by your team');
    W.saveRuns(ws);
    return { ok: true };
  },

  // Start a workflow for chosen customers (Inbox, Contacts, or another app through the API)
  'POST workflow_start': ({ ws, acc, body }) => {
    const wf = find(ws, body.id);
    if (!wf.active) fail('Switch the workflow on first');
    const ids = []
      .concat(body.contact_ids || body.contact_id || [])
      .map(Number)
      .slice(0, 5000);
    if (!ids.length) fail('Choose at least one customer');
    let started = 0,
      skipped = 0,
      i = 0;
    for (const id of ids) {
      const c = ws.contact(id);
      const visible = c && (!acc.workspace_id || acc.role !== 'agent' || !c.assigned_to || c.assigned_to === acc.id);
      if (visible && W.start(ws, wf, c, { by: acc.name || acc.username }, Date.now() + i * 1500)) started++, i++;
      else skipped++;
    }
    return { ok: true, started, skipped };
  },

  'POST workflow_settings': ({ ws, body }) => {
    const hm = /^\d{2}:\d{2}$/;
    if ('quiet' in body) ws.set('wf_quiet', body.quiet ? '1' : '0');
    if (hm.test(body.quiet_from || '')) ws.set('wf_quiet_from', body.quiet_from);
    if (hm.test(body.quiet_to || '')) ws.set('wf_quiet_to', body.quiet_to);
    if ('review_link' in body) {
      const l = String(body.review_link || '').trim();
      if (l && !/^https?:\/\/\S+$/.test(l)) fail('The review link must start with https://');
      ws.set('review_link', l);
    }
    return { ok: true };
  },

  // "Build for my business": business type + goals → workflows (+ starter answers)
  'POST workflow_build': ({ ws, body }) => {
    const key = String(body.category || '');
    const cat = P.CATEGORIES[key] || fail('Choose your type of business');
    const goals = [].concat(body.goals || []).filter((g) => P.GOALS[g]);
    if (!goals.length && !body.answers) fail('Choose at least one goal');
    const have = new Set(W.flows(ws).map((w) => w.name.toLowerCase()));
    const made = [];
    for (const w of P.build(key, goals)) {
      if (have.has(w.name.toLowerCase())) continue;
      const clean = W.clean(w, ws);
      const wf = {
        id: ws.nextId('workflow'),
        ...clean,
        created_at: nowIso(),
        stats: { started: 0, done: 0, stopped: 0, sent: 0, failed: 0 },
      };
      W.flows(ws).push(wf);
      made.push(wf.name);
    }
    W.saveFlows(ws);
    let answers = 0;
    if (body.answers && P.ANSWERS[cat.answers]) {
      const faq = ws.faq;
      const first = (w) =>
        String(w || '')
          .split(',')[0]
          .trim()
          .toLowerCase();
      const known = new Set(faq.filter((a) => a.intent === 'custom').map((a) => first(a.words)));
      for (const [words, text] of P.ANSWERS[cat.answers])
        if (!known.has(first(words))) faq.push({ intent: 'custom', words, text, voice: null }), answers++;
      ws.save('faq');
    }
    ws.set('business_category', key);
    if (body.set_type !== false) ws.set('business_type', cat.type);
    if (body.review_link !== undefined) {
      const l = String(body.review_link || '').trim();
      if (l && /^https?:\/\/\S+$/.test(l)) ws.set('review_link', l);
    }
    return { ok: true, created: made, answers, business_type: ws.get('business_type') };
  },
};
