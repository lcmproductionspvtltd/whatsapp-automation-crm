// Workflows: "when X happens → send this, wait, check, send that…" for any business — shops, online stores,
// clinics, salons, restaurants, coaching… Built from simple pieces so each business can make its own.
//
// A workflow  = { id, name, active, trigger: {type, value, hours, days, minutes, at, repeat, audience…},
//                 audience: {tags_any, tags_none, stages, langs}, steps: [...], options… }
// A run       = one contact going through one workflow: { id, wf, contact_id, step, status, next_at, ctx, log }
//
// Safe for the number: never messages people who opted out; normal messages only inside WhatsApp's 24-hour
// window (outside it a step sends its approved template, or is skipped); quiet hours; a gentle pace for
// broadcasts. Light on CPU: one timer every 20 s that only looks at what is due.
'use strict';
const auth = require('../auth');
const { getWs } = require('../workspace');
const { nowIso } = require('../util');
const appt = require('../bot/appointments');

const engine = () => require('../bot/engine'); // loaded late: the bot engine also uses this file
const messenger = () => require('../whatsapp/messenger');
const apps = () => require('../integrations/apps');

// ---------- what can start a workflow ----------
const TRIGGERS = {
  'contact.created': 'A new customer writes for the first time',
  keyword: 'A message contains words (or a button is tapped)',
  'tag.added': 'A tag is added to the customer',
  'stage.changed': 'The customer moves to a stage',
  'order.received': 'An order arrives from the WhatsApp catalog',
  'booking.requested': 'An appointment is requested',
  'booking.confirmed': 'An appointment is confirmed',
  'booking.cancelled': 'An appointment is cancelled',
  'appointment.before': 'Before an appointment (reminder)',
  'appointment.done': 'After a visit is marked done',
  'appointment.no_show': 'A patient / client did not come',
  no_reply: "The customer hasn't replied to our last message",
  inactive: "The customer hasn't written for a number of days",
  'chat.waiting': 'A chat waits for your team too long',
  schedule: 'On a date and time (broadcast to a group)',
  manual: 'Started by hand (Inbox) or by another app (API)',
};
// Triggers that usually happen outside the 24-hour window: the UI asks for a template step
const OUTSIDE_WINDOW = ['appointment.before', 'inactive', 'schedule', 'no_reply', 'appointment.done', 'manual'];

const STEP_TYPES = [
  'text',
  'buttons',
  'image',
  'video',
  'document',
  'audio',
  'product',
  'menu',
  'template',
  'wait',
  'condition',
  'tag',
  'untag',
  'stage',
  'assign',
  'notify',
  'webhook',
  'stop',
];
const SEND_TYPES = new Set(['text', 'buttons', 'image', 'video', 'document', 'audio', 'product', 'menu', 'template']);

const MAX_STEPS = 30;
const MAX_LOG = 25;
const KEEP_DONE_DAYS = 30;
const TICK_MS = Number(process.env.WF_TICK_MS) || 20000;
const SCAN_MS = Number(process.env.WF_SCAN_MS) || 5 * 60000;
const PACE_MS = Number(process.env.WF_PACE_MS) || 1500; // broadcasts: one message every 1.5 s
const SCALE = Number(process.env.WF_TIME_SCALE) || 1; // tests only: run waits faster

// ---------- small helpers ----------
const list = (s) =>
  (Array.isArray(s) ? s : String(s || '').split(',')).map((x) => String(x).trim().toLowerCase()).filter(Boolean);
const tagsOf = (c) => list(c.tags);
const flows = (ws) => ws._('workflows', []);
const runsOf = (ws) => ws._('runs', []);
const saveFlows = (ws) => ws.save('workflows');
const saveRuns = (ws) => ws.save('runs');

/** Epoch ms of a local date + time in the business time zone. */
function localEpoch(ws, date, time = '00:00') {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const n = appt.now(ws, guess); // local wall clock at that instant
  const [ly, lm, ld] = n.date.split('-').map(Number);
  const shown = Date.UTC(ly, lm - 1, ld, Math.floor(n.min / 60), n.min % 60);
  return guess - (shown - guess);
}
function waitMs(step) {
  const n = Math.max(0, Number(step.amount) || 0);
  return (n * ({ minutes: 60000, hours: 3600000, days: 86400000 }[step.unit] || 60000)) / SCALE;
}
/** Next time of day hh:mm (business time zone) at or after `from`. */
function nextAt(ws, from, hm) {
  const today = appt.now(ws, from).date;
  let t = localEpoch(ws, today, hm);
  if (t < from) t = localEpoch(ws, appt.addDays(today, 1), hm);
  return t;
}
/** Quiet hours (no automatic messages at night): returns when sending may happen. */
function afterQuiet(ws, t) {
  const from = ws.get('wf_quiet_from'),
    to = ws.get('wf_quiet_to');
  if (ws.get('wf_quiet') !== '1' || !from || !to || from === to) return t;
  const min = appt.now(ws, t).min;
  const f = toMin(from),
    e = toMin(to);
  const inQuiet = f < e ? min >= f && min < e : min >= f || min < e;
  return inQuiet ? nextAt(ws, t, to) : t;
}
const toMin = (hm) => {
  const [h, m] = String(hm).split(':').map(Number);
  return h * 60 + (m || 0);
};

function inAudience(ws, wf, c) {
  if (!c || c.opted_out) return false;
  const a = wf.audience || {};
  const tags = tagsOf(c);
  const any = list(a.tags_any),
    none = list(a.tags_none);
  if (any.length && !any.some((t) => tags.includes(t))) return false;
  if (none.some((t) => tags.includes(t))) return false;
  if (a.stages && a.stages.length && !a.stages.includes(c.stage || 'new')) return false;
  if (a.langs && a.langs.length && !a.langs.includes(c.lang || '')) return false;
  return true;
}
function keywordHit(value, text, button) {
  const nlu = require('../bot/nlu');
  const words = String(value || '')
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean);
  if (!words.length) return false;
  const id = String((button && button.id) || button || '').toLowerCase();
  if (id && words.some((w) => w.toLowerCase() === id)) return true;
  const a = nlu.analyse(String(text || ''), 'en');
  if (!a.text) return false;
  return words.some((w) => !/^[\w-]+:[\w-]+$/.test(w) && nlu.contains(a.text, a.tokens, w));
}

// ---------- starting runs ----------
function start(ws, wf, c, ctx = {}, at = Date.now()) {
  if (!wf || !c || c.sim || !inAudience(ws, wf, c)) return null;
  const runs = runsOf(ws);
  if (runs.some((r) => r.wf === wf.id && r.contact_id === c.id && (r.status === 'waiting' || r.status === 'running')))
    return null; // already going through it
  if (wf.once && runs.some((r) => r.wf === wf.id && r.contact_id === c.id)) return null;
  const r = {
    id: ws.nextId('run'),
    wf: wf.id,
    contact_id: c.id,
    step: 0,
    ...(wf.graph ? { node: firstNode(wf) } : {}),
    status: 'waiting',
    started_at: nowIso(),
    next_at: new Date(at).toISOString(),
    ctx: { ...ctx, since: nowIso() },
    log: [],
  };
  runs.push(r);
  wf.stats = wf.stats || { started: 0, done: 0, stopped: 0, sent: 0, failed: 0 };
  wf.stats.started++;
  saveRuns(ws);
  saveFlows(ws);
  if (at <= Date.now()) setImmediate(() => tick(ws).catch(() => {}));
  return r;
}

const depth = new Map(); // guards against a workflow re-triggering itself in a loop

/** Events from the rest of the app (messages, orders, bookings, tags, stages…). */
function onEvent(ws, event, data = {}) {
  try {
    const list_ = flows(ws).filter((w) => w.active);
    if (!list_.length && event !== 'message.received') return;
    const cid = data.contact && data.contact.id;
    const c = cid ? ws.contact(cid) : null;
    if (!c || c.sim) return;
    // A reply stops runs that should stop when the customer answers
    if (event === 'message.received') {
      let changed = false;
      for (const r of runsOf(ws))
        if (r.contact_id === c.id && r.status === 'waiting') {
          r.ctx.replied = true;
          const wf = flows(ws).find((w) => w.id === r.wf);
          // (the message that started a run is handled before the run exists, so any message here is a reply)
          if (wf && wf.stop_on_reply && !r.await) {
            finish(ws, r, 'stopped', 'The customer replied');
            changed = true;
          }
        }
      if (changed) saveRuns(ws);
      return;
    }
    const key = `${ws.id}:${c.id}`;
    if ((depth.get(key) || 0) > 3) return;
    for (const wf of list_) {
      const t = wf.trigger || {};
      if (t.type !== mapEvent(event)) continue;
      if (data.from_wf === wf.id) continue;
      if (event === 'tag.added' && list(t.value).length && !list(t.value).includes(String(data.tag).toLowerCase()))
        continue;
      if (event === 'stage.changed' && t.value && t.value !== data.stage) continue;
      depth.set(key, (depth.get(key) || 0) + 1);
      try {
        start(ws, wf, c, ctxFrom(ws, data));
      } finally {
        depth.set(key, depth.get(key) - 1);
      }
    }
  } catch (e) {
    console.error('[workflows]', e.message);
  }
}
const mapEvent = (e) => ({ 'booking.done': 'appointment.done', 'booking.no_show': 'appointment.no_show' })[e] || e;
function ctxFrom(ws, data) {
  const ctx = {};
  const b = data.booking;
  if (b) Object.assign(ctx, { booking: b.id, service: b.service || '', when: b.when_text || b.when_label || '' });
  if (data.order) ctx.order = String(data.order.summary || '').slice(0, 600);
  if (data.tag) ctx.tag = data.tag;
  return ctx;
}

/** Keyword workflows answer a message instead of the bot (like a rule). Returns true if one started. */
async function startByKeyword(ws, c, text, button, { buttonOnly = false } = {}) {
  const id = String(button || '').toLowerCase();
  const wf = flows(ws).find(
    (w) =>
      w.active &&
      w.trigger &&
      w.trigger.type === 'keyword' &&
      (buttonOnly
        ? id && list(w.trigger.value).includes(id) // only an exact button ID (e.g. review:great)
        : keywordHit(w.trigger.value, text, button)),
  );
  if (!wf || !inAudience(ws, wf, c)) return false;
  if (c.sim) {
    await runInline(ws, wf, c, { simulate: true });
    return true;
  }
  const r = start(ws, wf, c, { text: String(text || '').slice(0, 200) });
  if (!r) return false;
  await advance(ws, r); // reply right away, in this message's turn
  saveRuns(ws);
  return true;
}

/** Tags or stage changed (by the bot, your team, an import or the API): fire tag/stage triggers. */
function snapshot(c) {
  return c ? { tags: tagsOf(c), stage: c.stage || 'new' } : null;
}
function changed(ws, c, before, from_wf) {
  if (!before || !c || c.sim) return;
  const contact = { id: c.id, phone: c.wa_id, name: c.name || c.profile_name || '' };
  for (const t of tagsOf(c)) if (!before.tags.includes(t)) onEvent(ws, 'tag.added', { contact, tag: t, from_wf });
  if ((c.stage || 'new') !== before.stage) onEvent(ws, 'stage.changed', { contact, stage: c.stage, from_wf });
}

// ---------- running ----------
function finish(ws, r, status, why) {
  r.status = status;
  r.next_at = null;
  r.ended_at = nowIso();
  if (why) note(r, why);
  const wf = flows(ws).find((w) => w.id === r.wf);
  if (wf && wf.stats) {
    wf.stats[status === 'done' ? 'done' : status === 'failed' ? 'failed' : 'stopped']++;
    saveFlows(ws);
  }
}
function note(r, msg) {
  r.log.push({ at: nowIso(), step: r.step, msg: String(msg).slice(0, 200) });
  if (r.log.length > MAX_LOG) r.log.splice(0, r.log.length - MAX_LOG);
}
const vars = (ws, r) => ({
  when: r.ctx.when || '',
  product: r.ctx.service || '',
  topic: r.ctx.tag || '',
  hours: appt.hoursText(ws),
});
function fillText(ws, c, r, text) {
  const e = engine();
  const link = ws.get('review_link');
  // no review link yet: leave out the sentence that would show it
  if (!link) text = String(text).replace(/\s*[^.!?\n]*\{\{\s*review_link\s*\}\}[.!]?/gi, '');
  return e
    .fill(ws, text, c, vars(ws, r))
    .replace(/\{\{\s*review_link\s*\}\}/gi, link)
    .replace(/\{\{\s*service\s*\}\}/gi, r.ctx.service || '')
    .replace(/\{\{\s*order\s*\}\}/gi, r.ctx.order || '')
    .replace(/\{\{\s*answer\s*\}\}/gi, r.ctx.answer || '');
}

/** Run steps until a wait, the end, or a stop. */
async function advance(ws, r, { simulate = false } = {}) {
  const wf = flows(ws).find((w) => w.id === r.wf) || r._wf;
  const c = r._contact || ws.contact(r.contact_id);
  if (!wf || !c) return finish(ws, r, 'stopped', 'Workflow or contact was deleted');
  if (!simulate && !wf.active) return finish(ws, r, 'stopped', 'Workflow was switched off');
  if (!simulate && c.opted_out) return finish(ws, r, 'stopped', 'The customer opted out');
  r.status = 'running';
  const before = snapshot(c);
  if (wf.graph) {
    try {
      return await advanceGraph(ws, wf, r, c, simulate);
    } catch (e) {
      note(r, '⚠️ ' + e.message);
      return finish(ws, r, 'failed');
    } finally {
      if (!simulate) {
        changed(ws, c, before, wf.id);
        ws.save('contacts');
      }
    }
  }
  try {
    for (let guard = 0; r.step < (wf.steps || []).length && guard < MAX_STEPS; guard++) {
      const s = wf.steps[r.step];
      if (s.type === 'wait') {
        r.step++;
        if (simulate) {
          note(r, `⏳ Waits ${waitText(s)}`);
          continue;
        }
        let t = Date.now() + waitMs(s);
        if (s.at && SCALE === 1) t = nextAt(ws, t, s.at);
        r.next_at = new Date(t).toISOString();
        r.status = 'waiting';
        note(r, `Waiting until ${new Date(t).toISOString()}`);
        return;
      }
      // quiet hours — but someone chatting right now always gets an answer
      if (SEND_TYPES.has(s.type) && !simulate && Date.now() - Date.parse(c.last_inbound_at || 0) > 30 * 60000) {
        const ok = afterQuiet(ws, Date.now());
        if (ok > Date.now() + 1000) {
          r.next_at = new Date(ok).toISOString();
          r.status = 'waiting';
          note(r, 'Quiet hours — sending later');
          return;
        }
      }
      const res = await doStep(ws, wf, r, c, s, simulate);
      if (res === 'stop') return finish(ws, r, 'stopped', r._why || 'Stopped');
      r.step++;
    }
    finish(ws, r, 'done');
  } catch (e) {
    note(r, '⚠️ ' + e.message);
    finish(ws, r, 'failed');
  } finally {
    if (!simulate) {
      changed(ws, c, before, wf.id);
      ws.save('contacts');
    }
  }
}
// ---------- flow designer workflows (nodes + connections) ----------
// Ports: most nodes "next"; condition "yes"/"no"; reply "o0".."o9", "other", "timeout"; split "a"/"b".
const NODE_TYPES = [...STEP_TYPES, 'reply', 'split'];
const nodeOf = (wf, id) => (wf.graph.nodes || []).find((n) => n.id === id) || null;
const nextOf = (wf, id, port = 'next') => {
  const e = (wf.graph.edges || []).find((x) => x.from === id && (x.port || 'next') === port);
  return e ? e.to : null;
};
const firstNode = (wf) => {
  const t = (wf.graph.nodes || []).find((n) => n.type === 'trigger');
  return t ? nextOf(wf, t.id) : null;
};
function portsOf(n) {
  if (n.type === 'stop') return [];
  if (n.type === 'condition') return ['yes', 'no'];
  if (n.type === 'split') return ['a', 'b'];
  if (n.type === 'reply') return [...(n.options || []).map((_, i) => 'o' + i), 'other', 'timeout'];
  return ['next'];
}
const replyMs = (n) => waitMs({ amount: n.amount ?? 24, unit: n.unit || 'hours' }) || 86400000 / SCALE;

async function advanceGraph(ws, wf, r, c, simulate) {
  // an answer we were waiting for never came: follow "no answer in time"
  if (r.await && !simulate) {
    const n = nodeOf(wf, r.await);
    r.await = null;
    note(r, 'No answer in time');
    r.node = n ? nextOf(wf, n.id, 'timeout') : null;
  }
  for (let guard = 0; guard < 80; guard++) {
    const n = r.node ? nodeOf(wf, r.node) : null;
    if (!n) return finish(ws, r, 'done');
    if (n.type === 'wait') {
      r.node = nextOf(wf, n.id);
      if (simulate) {
        note(r, `⏳ Waits ${waitText(n)}`);
        continue;
      }
      let t = Date.now() + waitMs(n);
      if (n.at && SCALE === 1) t = nextAt(ws, t, n.at);
      r.next_at = new Date(t).toISOString();
      r.status = 'waiting';
      note(r, `Waiting until ${r.next_at}`);
      return;
    }
    if (n.type === 'reply') {
      const opts = (n.options || []).map((o) => o.label).filter(Boolean);
      if (simulate) {
        // the test follows the first answer that leads somewhere
        const i = (n.options || []).findIndex((_, k) => nextOf(wf, n.id, 'o' + k));
        note(
          r,
          `💬 Waits for the answer (${opts.join(' / ') || 'any'}) — test follows “${i >= 0 ? n.options[i].label : 'no answer in time'}”`,
        );
        r.node = i >= 0 ? nextOf(wf, n.id, 'o' + i) : nextOf(wf, n.id, 'timeout');
        continue;
      }
      r.await = n.id;
      r.status = 'waiting';
      r.next_at = new Date(Date.now() + replyMs(n)).toISOString();
      note(r, `Waiting for the answer (${opts.join(' / ') || 'any answer'})`);
      return;
    }
    if (n.type === 'condition') {
      const ok = check(ws, c, r, n) !== Boolean(n.negate);
      note(r, `${ok ? '✓' : '✗'} ${condText(n)}`);
      r.node = nextOf(wf, n.id, ok ? 'yes' : 'no');
      continue;
    }
    if (n.type === 'split') {
      const a = Math.random() * 100 < (Number(n.percent) || 50);
      note(r, `A/B split → ${a ? 'A' : 'B'}`);
      r.ctx.variant = a ? 'A' : 'B';
      r.node = nextOf(wf, n.id, a ? 'a' : 'b');
      continue;
    }
    // quiet hours — but someone chatting right now always gets an answer
    if (SEND_TYPES.has(n.type) && !simulate && Date.now() - Date.parse(c.last_inbound_at || 0) > 30 * 60000) {
      const ok = afterQuiet(ws, Date.now());
      if (ok > Date.now() + 1000) {
        r.next_at = new Date(ok).toISOString();
        r.status = 'waiting';
        note(r, 'Quiet hours — sending later');
        return;
      }
    }
    const res = await doStep(ws, wf, r, c, n, simulate);
    if (res === 'stop' || n.type === 'stop') return finish(ws, r, 'stopped', r._why || 'Stop step');
    r.node = nextOf(wf, n.id);
  }
  finish(ws, r, 'failed', 'Too many steps in a row — check the flow for a loop');
}

/** The customer answered a "Wait for the answer" node: follow the matching branch. */
async function takeReply(ws, c, text, button) {
  if (!c || c.sim) return false;
  const r = runsOf(ws).find((x) => x.contact_id === c.id && x.status === 'waiting' && x.await);
  if (!r) return false;
  const wf = flows(ws).find((w) => w.id === r.wf);
  const n = wf && wf.graph && nodeOf(wf, r.await);
  if (!n) return false;
  let port = null;
  (n.options || []).some((o, i) => {
    const words = [o.label, o.match].filter(Boolean).join(',');
    if (keywordHit(words, text, button)) return (port = 'o' + i);
    return false;
  });
  if (!port && nextOf(wf, n.id, 'other')) port = 'other';
  if (!port) return false; // not an answer to our question: the bot answers as usual, we keep waiting
  r.await = null;
  r.ctx.replied = true;
  r.ctx.answer = String((button && text) || text || '').slice(0, 200);
  note(r, `Answer: “${r.ctx.answer}”`);
  r.node = nextOf(wf, n.id, port);
  r.next_at = nowIso();
  await advance(ws, r);
  saveRuns(ws);
  return true;
}

const waitText = (s) => `${Number(s.amount) || 0} ${s.unit || 'minutes'}${s.at ? `, then at ${s.at}` : ''}`;

async function send(ws, c, r, spec, simulate) {
  if (simulate) {
    c.sim.push(spec);
    return true;
  }
  const m = messenger();
  if (spec.type !== 'template' && !m.windowOpen(c)) return false;
  await m.send(ws, c.id, spec, 'bot', { workflow: r.wf });
  const wf = flows(ws).find((w) => w.id === r.wf);
  if (wf && wf.stats) wf.stats.sent = (wf.stats.sent || 0) + 1;
  return true;
}

async function doStep(ws, wf, r, c, s, simulate) {
  const e = engine();
  c._lang = c.lang || require('../bot/languages').defaultLang(ws);
  const sendOr = async (spec, what) => {
    if (await send(ws, c, r, spec, simulate)) return note(r, `✓ Sent ${what}`);
    // 24-hour window closed: use the step's approved template if it has one
    if (s.template) {
      await send(ws, c, r, tmpl(ws, c, r, s.template, s.template_lang, s.template_params), simulate);
      return note(r, `✓ Sent template ${s.template} (24-hour window closed)`);
    }
    note(r, `Skipped ${what}: the 24-hour window is closed and no template is set`);
  };
  switch (s.type) {
    case 'text':
      if (s.text) await sendOr({ type: 'text', text: fillText(ws, c, r, pickOne(s.text)) }, 'a message');
      return;
    case 'buttons': {
      const buttons = (s.buttons || [])
        .filter((b) => b && b.title)
        .slice(0, 3)
        .map((b, i) => ({
          id: b.id || `wf:${wf.id}:${i}:${b.title}`.slice(0, 200),
          title: String(b.title).slice(0, 20),
        }));
      if (s.text && buttons.length)
        await sendOr({ type: 'buttons', text: fillText(ws, c, r, pickOne(s.text)), buttons }, 'buttons');
      return;
    }
    case 'image':
    case 'video':
    case 'document':
    case 'audio':
      if (s.file)
        await sendOr(
          { type: s.type, file: s.file, filename: s.filename, caption: s.caption ? fillText(ws, c, r, s.caption) : '' },
          'a ' + s.type,
        );
      return;
    case 'product':
    case 'menu':
      if (simulate || messenger().windowOpen(c)) {
        const was = c.bot_paused;
        c.bot_paused = false;
        try {
          if (s.type === 'product') await e.sendProduct(ws, c, s.product_id, { intro: false });
          else await e.sendMenu(ws, c);
        } finally {
          c.bot_paused = was;
        }
        note(r, s.type === 'product' ? '✓ Sent a product' : '✓ Sent the list');
      } else note(r, 'Skipped: the 24-hour window is closed');
      return;
    case 'template':
      if (!s.template) return note(r, 'Skipped: no template chosen');
      await send(ws, c, r, tmpl(ws, c, r, s.template, s.template_lang, s.template_params), simulate);
      return note(r, `✓ Sent template ${s.template}`);
    case 'condition': {
      const ok = check(ws, c, r, s);
      if (s.negate ? ok : !ok) {
        r._why = `Condition not met: ${condText(s)}`;
        return 'stop';
      }
      return note(r, `✓ ${condText(s)}`);
    }
    case 'tag':
      if (s.value && !simulate) for (const t of list(s.value)) e.addTagPublic(ws, c, t);
      return note(r, `Tag added: ${s.value}`);
    case 'untag':
      if (s.value && !simulate) {
        const rm = list(s.value);
        c.tags = String(c.tags || '')
          .split(',')
          .map((t) => t.trim())
          .filter((t) => t && !rm.includes(t.toLowerCase()))
          .join(', ');
      }
      return note(r, `Tag removed: ${s.value}`);
    case 'stage':
      if (s.value && !simulate) c.stage = s.value;
      return note(r, `Stage: ${s.value}`);
    case 'assign':
      if (!simulate) c.assigned_to = s.value ? Number(s.value) : null;
      return note(r, 'Assigned to a team member');
    case 'notify': {
      const text = fillText(ws, c, r, s.text || `Workflow “${wf.name}” needs you`);
      if (!simulate) {
        c.needs_reply = true;
        if (s.pause_bot) c.bot_paused = true; // only ever pauses; never switches the bot back on
        apps().emit(ws, 'workflow.alert', {
          contact: { id: c.id, phone: c.wa_id, name: c.name || c.profile_name || '' },
          workflow: wf.name,
          message: text,
        });
        require('../integrations/outbound').emit(ws, 'chat.needs_reply', {
          contact: { id: c.id, phone: c.wa_id, name: c.name || c.profile_name || '' },
          reason: text,
        });
      }
      return note(r, `🔔 Team alerted: ${text}`);
    }
    case 'webhook':
      if (!simulate)
        require('../integrations/outbound').emit(ws, 'workflow.event', {
          contact: { id: c.id, phone: c.wa_id, name: c.name || c.profile_name || '' },
          workflow: wf.name,
          label: s.value || '',
        });
      return note(r, `Sent to connected apps: ${s.value || wf.name}`);
    case 'stop':
      r._why = 'Stop step';
      return 'stop';
  }
}
const pickOne = (t) => require('../bot/nlu').variant(t) || t;
function tmpl(ws, c, r, name, language, params) {
  return {
    type: 'template',
    name,
    language: language || 'en_US',
    params: list(params || '').length
      ? String(params)
          .split('|')
          .map((p) => fillText(ws, c, r, p.trim()))
          .filter(Boolean)
      : [],
  };
}
function check(ws, c, r, s) {
  const tags = tagsOf(c);
  const since = Date.parse(r.ctx.since || r.started_at);
  switch (s.check) {
    case 'replied':
      return Boolean(r.ctx.replied) || Date.parse(c.last_inbound_at || 0) > since + 2000;
    case 'tag':
      return list(s.value).some((t) => tags.includes(t));
    case 'stage':
      return (c.stage || 'new') === s.value;
    case 'ordered':
      return Date.parse(c.last_order_at || 0) >= since - 1000;
    case 'booked':
      return ws.bookings.some(
        (b) => b.contact_id === c.id && Date.parse(b.created_at) >= since - 1000 && b.status !== 'cancelled',
      );
    case 'window':
      return c.sim ? true : messenger().windowOpen(c);
    case 'lang':
      return (c.lang || '') === s.value;
    default:
      return true;
  }
}
const CHECKS = {
  replied: 'The customer replied',
  tag: 'The customer has the tag',
  stage: 'The customer is in the stage',
  ordered: 'The customer ordered',
  booked: 'The customer booked an appointment',
  window: 'The 24-hour window is open',
  lang: 'The customer writes in the language',
};
const condText = (s) => `${s.negate ? 'NOT: ' : ''}${CHECKS[s.check] || s.check}${s.value ? ' ' + s.value : ''}`;

/** Test a workflow in a pretend chat: waits are skipped, nothing is sent or saved. */
async function runInline(ws, wf, c, { simulate = true } = {}) {
  const r = {
    id: 0,
    wf: wf.id,
    _wf: wf,
    _contact: c,
    contact_id: c.id,
    step: 0,
    ...(wf.graph ? { node: firstNode(wf) } : {}),
    status: 'running',
    started_at: nowIso(),
    ctx: { since: nowIso(), service: 'Back Pain Therapy', when: 'Mon, 14 Dec, 10:00 am', order: '1 × Silk Saree' },
    log: [],
  };
  c.sim = c.sim || [];
  await advance(ws, r, { simulate });
  return r;
}
async function test(ws, wf, opts = {}) {
  const c = {
    id: -1,
    wa_id: '919999999999',
    name: opts.name || 'Test Customer',
    stage: opts.stage || 'new',
    tags: opts.tags || '',
    lang: opts.lang || '',
    sim: [],
    last_inbound_at: nowIso(),
  };
  const r = await runInline(ws, { ...wf, id: wf.id || 0, active: true }, c);
  return { messages: c.sim, log: r.log, status: r.status };
}

// ---------- the clock ----------
const busy = new Set();
async function tick(ws) {
  if (busy.has(ws.id)) return;
  busy.add(ws.id);
  try {
    const now = Date.now();
    const due = runsOf(ws).filter((r) => r.status === 'waiting' && r.next_at && Date.parse(r.next_at) <= now);
    for (const r of due) {
      await advance(ws, r);
      if (due.length > 1) await new Promise((res) => setTimeout(res, PACE_MS));
    }
    if (due.length) saveRuns(ws);
  } finally {
    busy.delete(ws.id);
  }
}

/** Time-based triggers: reminders, no reply, inactive, waiting chats, schedules. Every 5 minutes. */
function scan(ws) {
  const active = flows(ws).filter((w) => w.active && w.trigger);
  if (!active.length) return;
  const now = Date.now();
  for (const wf of active) {
    const t = wf.trigger;
    wf.fired = wf.fired || {};
    if (t.type === 'appointment.before') {
      const ahead = (Number(t.hours) || 24) * 3600000;
      for (const b of ws.bookings) {
        if (!b.date || !b.time || !['confirmed', 'requested'].includes(b.status)) continue;
        if (b.status === 'requested' && !t.include_requests) continue;
        const at = localEpoch(ws, b.date, b.time);
        const key = `b${b.id}@${b.date} ${b.time}`;
        if (at > now && at - now <= ahead && !wf.fired[key]) {
          wf.fired[key] = 1;
          start(ws, wf, ws.contact(b.contact_id), {
            booking: b.id,
            service: b.service,
            when: appt.label(b.date, b.time, ws.contact(b.contact_id)?.lang || 'en'),
          });
        }
      }
    } else if (t.type === 'no_reply' || t.type === 'inactive' || t.type === 'chat.waiting') {
      for (const c of ws.contacts) {
        if (c.opted_out || c.source === 'api') continue;
        const lastIn = Date.parse(c.last_inbound_at || 0);
        const lastOut = Date.parse(c.last_outbound_at || c.last_message_at || 0);
        let key = null;
        if (t.type === 'no_reply') {
          const h = ((Number(t.hours) || 24) * 3600000) / SCALE;
          if (lastOut > lastIn && now - lastOut >= h && now - lastOut < h + 7 * 86400000) key = `c${c.id}@${lastOut}`;
        } else if (t.type === 'inactive') {
          const d = ((Number(t.days) || 30) * 86400000) / SCALE;
          if (lastIn && now - lastIn >= d && now - lastIn < d + 7 * 86400000) key = `c${c.id}@${lastIn}`;
        } else {
          const m = ((Number(t.minutes) || 15) * 60000) / SCALE;
          const team = Date.parse(c.last_agent_at || 0); // the bot's own messages don't count as an answer
          if (c.needs_reply && lastIn > team && now - lastIn >= m && now - lastIn < m + 86400000)
            key = `c${c.id}@${lastIn}`;
        }
        if (key && !wf.fired[key]) {
          wf.fired[key] = 1;
          start(ws, wf, c, {});
        }
      }
    } else if (t.type === 'schedule' && t.at) {
      const [date, time] = String(t.at).split('T');
      let at = localEpoch(ws, date, time || '10:00');
      const step = { daily: 1, weekly: 7, monthly: 30 }[t.repeat];
      while (step && at + step * 86400000 <= now) at += step * 86400000;
      const key = 's' + at;
      if (at <= now && now - at < (step ? step * 86400000 : 2 * 86400000) && !wf.fired[key]) {
        wf.fired[key] = 1;
        let i = 0;
        for (const c of ws.contacts)
          if (!c.opted_out && c.source !== 'api' && inAudience(ws, wf, c))
            if (start(ws, wf, c, {}, now + i * PACE_MS)) i++;
        note2(wf, `Broadcast started for ${i} customers`);
      }
    }
    // forget old markers (keep the newest 3000)
    const keys = Object.keys(wf.fired);
    if (keys.length > 3000) for (const k of keys.slice(0, keys.length - 3000)) delete wf.fired[k];
  }
  saveFlows(ws);
  prune(ws);
}
const note2 = (wf, msg) => (wf.last_note = `${nowIso()} ${msg}`);
function prune(ws) {
  const runs = runsOf(ws);
  const old = Date.now() - KEEP_DONE_DAYS * 86400000;
  const keep = runs.filter(
    (r) => r.status === 'waiting' || r.status === 'running' || Date.parse(r.ended_at || r.started_at) > old,
  );
  const finished = keep.filter((r) => r.status !== 'waiting' && r.status !== 'running');
  if (finished.length > 3000) {
    const drop = new Set(finished.slice(0, finished.length - 3000).map((r) => r.id));
    for (let i = keep.length - 1; i >= 0; i--) if (drop.has(keep[i].id)) keep.splice(i, 1);
  }
  if (keep.length !== runs.length) {
    runs.length = 0;
    runs.push(...keep);
    saveRuns(ws);
  }
}

let started = false;
function startClock() {
  if (started) return;
  started = true;
  let lastScan = 0;
  setInterval(async () => {
    const scanNow = Date.now() - lastScan >= SCAN_MS;
    if (scanNow) lastScan = Date.now();
    for (const b of auth.businesses()) {
      const ws = getWs(b.id);
      if (!ws._('workflows', []).length) continue;
      try {
        if (scanNow) scan(ws);
        await tick(ws);
      } catch (e) {
        console.error('[workflows]', e.message);
      }
    }
  }, TICK_MS).unref();
}

// ---------- checking a workflow before saving ----------
function clean(body, ws) {
  const s = (v, n = 2000) => String(v ?? '').slice(0, n);
  const t = body.trigger || {};
  if (!TRIGGERS[t.type]) throw new Error('Choose what starts the workflow');
  const trigger = {
    type: t.type,
    value: s(t.value, 500),
    hours: Math.min(24 * 30, Math.max(0, Number(t.hours) || 0)),
    days: Math.min(365, Math.max(0, Number(t.days) || 0)),
    minutes: Math.min(24 * 60, Math.max(1, Number(t.minutes) || 15)),
    at: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t.at || '') ? t.at : '',
    repeat: ['', 'daily', 'weekly', 'monthly'].includes(t.repeat) ? t.repeat : '',
    include_requests: Boolean(t.include_requests),
  };
  if (trigger.type === 'keyword' && !trigger.value.trim()) throw new Error('Add the words that start it');
  if (trigger.type === 'schedule' && !trigger.at) throw new Error('Choose the date and time to send');
  const cleanStep = (x) => {
    if (!STEP_TYPES.includes(x.type)) throw new Error('Unknown step');
    const o = { type: x.type };
    for (const k of [
      'text',
      'caption',
      'value',
      'file',
      'filename',
      'template',
      'template_lang',
      'template_params',
      'check',
      'at',
      'unit',
    ])
      if (x[k] != null && x[k] !== '') o[k] = s(x[k]);
    if (x.amount != null) o.amount = Math.max(0, Math.min(10000, Number(x.amount) || 0));
    if (x.product_id) o.product_id = Number(x.product_id);
    if (x.negate) o.negate = true;
    if (x.pause_bot) o.pause_bot = true;
    if (o.at && !/^\d{2}:\d{2}$/.test(o.at)) delete o.at;
    if (o.file && !/^[\w.-]+$/.test(o.file)) delete o.file;
    if (Array.isArray(x.buttons))
      o.buttons = x.buttons.slice(0, 3).map((b) => ({ title: s(b && b.title, 20), id: s(b && b.id, 100) }));
    return o;
  };
  let graph = null;
  let steps;
  if (body.graph) {
    graph = cleanGraph(body.graph, cleanStep, s);
    steps = linearView(graph);
  } else {
    steps = (Array.isArray(body.steps) ? body.steps : []).slice(0, MAX_STEPS).map(cleanStep);
    if (!steps.length) throw new Error('Add at least one step');
  }
  const a = body.audience || {};
  return {
    name: s(body.name, 80).trim() || 'Workflow',
    description: s(body.description, 300),
    active: Boolean(body.active),
    trigger,
    audience: {
      tags_any: s(a.tags_any, 300),
      tags_none: s(a.tags_none, 300),
      stages: (Array.isArray(a.stages) ? a.stages : []).map((x) => s(x, 30)).slice(0, 10),
      langs: (Array.isArray(a.langs) ? a.langs : []).map((x) => s(x, 5)).slice(0, 12),
    },
    stop_on_reply: Boolean(body.stop_on_reply),
    once: Boolean(body.once),
    steps,
    ...(graph ? { graph, mode: 'graph' } : { graph: undefined, mode: undefined }),
    category: s(body.category, 40),
  };
}

function cleanGraph(g, cleanStep, s) {
  const nodes = (Array.isArray(g.nodes) ? g.nodes : []).slice(0, 80).map((x) => {
    const id = String(x.id || '');
    if (!/^[\w-]{1,24}$/.test(id)) throw new Error('Bad node id');
    const pos = { x: Math.round(Number(x.x) || 0), y: Math.round(Number(x.y) || 0) };
    if (x.type === 'trigger') return { id, type: 'trigger', ...pos };
    if (x.type === 'reply') {
      const options = (Array.isArray(x.options) ? x.options : [])
        .slice(0, 10)
        .map((o) => ({ label: s(o && o.label, 40).trim(), match: s(o && o.match, 300) }));
      return {
        id,
        type: 'reply',
        ...pos,
        options,
        amount: Math.max(1, Math.min(10000, Number(x.amount) || 24)),
        unit: ['minutes', 'hours', 'days'].includes(x.unit) ? x.unit : 'hours',
      };
    }
    if (x.type === 'split')
      return { id, type: 'split', ...pos, percent: Math.max(1, Math.min(99, Number(x.percent) || 50)) };
    return { id, ...pos, ...cleanStep(x) };
  });
  const ids = new Set(nodes.map((n) => n.id));
  if (ids.size !== nodes.length) throw new Error('Two nodes have the same id');
  if (nodes.filter((n) => n.type === 'trigger').length !== 1) throw new Error('A flow needs exactly one start');
  const edges = [];
  const used = new Set();
  for (const e of Array.isArray(g.edges) ? g.edges : []) {
    const from = nodes.find((n) => n.id === e.from);
    const port = String(e.port || 'next');
    if (!from || !ids.has(e.to) || e.to === e.from) continue;
    if (!(from.type === 'trigger' ? ['next'] : portsOf(from)).includes(port)) continue;
    if (used.has(from.id + ':' + port)) continue; // one connection per output
    used.add(from.id + ':' + port);
    edges.push({ from: from.id, port, to: e.to });
  }
  const graph = { nodes, edges };
  if (!firstNode({ graph })) throw new Error('Connect the start to a first step');
  return graph;
}
/** The main path (first outputs) as a step list — for the cards, checks and the list view. */
function linearView(graph) {
  const wf = { graph };
  const out = [];
  let id = firstNode(wf);
  const seen = new Set();
  while (id && !seen.has(id) && out.length < 12) {
    seen.add(id);
    const n = nodeOf(wf, id);
    if (!n) break;
    const { x, y, id: _i, ...step } = n;
    out.push(step);
    id = nextOf(wf, id, portsOf(n)[0] || 'next');
  }
  return out;
}

module.exports = {
  TRIGGERS,
  OUTSIDE_WINDOW,
  STEP_TYPES,
  CHECKS,
  flows,
  runsOf,
  start,
  onEvent,
  startByKeyword,
  takeReply,
  NODE_TYPES,
  snapshot,
  changed,
  test,
  tick,
  scan,
  startClock,
  clean,
  localEpoch,
  finish,
  saveRuns,
  saveFlows,
};
