// Automation → Workflows: what to send, when, and to whom — for any business. Build a ready set for your
// type of business, or make your own: a trigger, then steps (send, wait, check, tag, alert…).
'use strict';

const WF_GROUPS = [
  ['Customers', ['contact.created', 'keyword', 'tag.added', 'stage.changed', 'no_reply', 'inactive']],
  ['Orders', ['order.received']],
  [
    'Appointments',
    [
      'booking.requested',
      'booking.confirmed',
      'booking.cancelled',
      'appointment.before',
      'appointment.done',
      'appointment.no_show',
    ],
  ],
  ['Your team', ['chat.waiting', 'manual']],
  ['Broadcast', ['schedule']],
];
const WF_TRIGGER_ICON = {
  'contact.created': 'user',
  keyword: 'hash',
  'tag.added': 'tag',
  'stage.changed': 'trend',
  'order.received': 'bag',
  'booking.requested': 'calendar',
  'booking.confirmed': 'calendar',
  'booking.cancelled': 'calendar',
  'appointment.before': 'clock',
  'appointment.done': 'check',
  'appointment.no_show': 'x',
  no_reply: 'clock',
  inactive: 'clock',
  'chat.waiting': 'bell',
  schedule: 'send',
  manual: 'user',
};
const WF_STEPS = {
  text: ['chat', 'Send a message'],
  buttons: ['grid', 'Send a message with buttons'],
  image: ['image', 'Send a photo'],
  video: ['video', 'Send a video'],
  document: ['file', 'Send a document'],
  audio: ['mic', 'Send audio / voice note'],
  product: ['bag', 'Send a product / service'],
  menu: ['list', 'Send the product / service list'],
  template: ['template', 'Send an approved template'],
  wait: ['clock', 'Wait'],
  condition: ['flow', 'Continue only if…'],
  tag: ['tag', 'Add a tag'],
  untag: ['tag', 'Remove a tag'],
  stage: ['trend', 'Set the stage'],
  assign: ['team', 'Assign to a team member'],
  notify: ['bell', 'Alert your team'],
  webhook: ['webhook', 'Send to connected apps'],
  stop: ['stop', 'Stop here'],
  reply: ['chat', 'Wait for the answer'],
  split: ['flow', 'A/B split'],
};
const WF_SEND = ['text', 'buttons', 'image', 'video', 'document', 'audio'];
VARS.workflow = [
  ['{{name}}', 'Customer’s first name'],
  ['{{business}}', 'Your business name'],
  ['{{greeting}}', 'Good morning / afternoon / evening'],
  ['{{service}}', 'The appointment’s service (appointment workflows)'],
  ['{{when}}', 'The appointment’s day and time'],
  ['{{order}}', 'What was ordered (order workflows)'],
  ['{{review_link}}', 'Your review link (Workflows → Settings); the sentence is left out until you add one'],
  ['{{phone}}', 'Customer’s WhatsApp number'],
];

let WF = null; // data from the server
let wfTemplates = null;
let wfTeam = null;

async function workflowsPanel(root) {
  root.innerHTML = loading();
  try {
    WF = await api('workflows');
  } catch (e) {
    root.innerHTML = `<div class="card empty-big"><p class="muted">${esc(e.message)}</p></div>`;
    return;
  }
  drawWorkflows(root);
}

function wfTriggerText(t) {
  if (!t) return '';
  const T = WF.triggers[t.type] || t.type;
  switch (t.type) {
    case 'keyword':
      return `Customer writes or taps: ${t.value}`;
    case 'tag.added':
      return `Tag added: ${t.value || 'any tag'}`;
    case 'stage.changed':
      return `Customer moves to: ${t.value || 'any stage'}`;
    case 'appointment.before':
      return `${t.hours || 24} hours before an appointment`;
    case 'no_reply':
      return `No reply ${t.hours || 24} hours after our last message`;
    case 'inactive':
      return `No message for ${t.days || 30} days`;
    case 'chat.waiting':
      return `A chat waits ${t.minutes || 15} minutes for your team`;
    case 'schedule':
      return `${t.repeat ? { daily: 'Every day', weekly: 'Every week', monthly: 'Every month' }[t.repeat] + ' from ' : 'On '}${(t.at || '').replace('T', ' at ')}`;
    default:
      return T;
  }
}
function wfStepChip(s) {
  const [icon] = WF_STEPS[s.type] || ['zap'];
  let t = '';
  if (s.type === 'wait')
    t = `${s.amount} ${s.unit === 'days' ? 'd' : s.unit === 'hours' ? 'h' : 'min'}${s.at ? ' · ' + s.at : ''}`;
  else if (s.type === 'condition')
    t = (s.negate ? 'not ' : '') + (WF.checks[s.check] || '').replace('The customer ', '').replace('The ', '');
  else if (s.type === 'text' || s.type === 'buttons')
    t =
      String(s.text || '')
        .replace(/\s+/g, ' ')
        .slice(0, 28) + (String(s.text || '').length > 28 ? '…' : '');
  else if (s.type === 'tag' || s.type === 'untag' || s.type === 'stage') t = s.value || '';
  else if (s.type === 'template') t = s.template || 'choose template';
  else t = (WF_STEPS[s.type] || [, s.type])[1];
  return `<span class="wf-chip ${s.type === 'wait' ? 'wait' : ''}">${ic(icon, 'xs')}<span>${esc(t)}</span></span>`;
}

function drawWorkflows(root) {
  const list = WF.workflows;
  const replies = list.filter((w) => w.trigger.type === 'keyword');
  const main = list.filter((w) => w.trigger.type !== 'keyword');
  const on = list.filter((w) => w.active).length;
  const running = list.reduce((n, w) => n + w.running, 0);
  const card = (w) => `<div class="wf-card ${w.active ? '' : 'off'}" data-id="${w.id}">
      <div class="wf-top"><div class="wf-ico">${ic(WF_TRIGGER_ICON[w.trigger.type] || 'zap')}</div>
        <div class="grow" style="min-width:0"><b class="truncate" style="display:block">${esc(w.name)}</b><span class="muted small">${esc(wfTriggerText(w.trigger))}</span></div>
        <label class="switch" title="On / off"><input type="checkbox" data-tg ${w.active ? 'checked' : ''}><span></span></label></div>
      <div class="wf-chips">${w.mode === 'graph' ? `<span class="wf-chip flow">${ic('flow', 'xs')}<span>Flow · ${w.graph.nodes.length - 1} boxes</span></span>` : ''}${w.steps.map(wfStepChip).join(`<span class="wf-arrow">→</span>`)}</div>
      ${w.needs_template ? `<div class="wf-warn">${ic('alert', 'xs')} Add an approved template so it also reaches customers who haven't written in the last 24 hours</div>` : ''}
      ${w.description ? `<p class="muted small" style="margin:6px 0 0">${esc(w.description)}</p>` : ''}
      <div class="wf-foot"><span class="muted small grow">${w.stats.started} started · ${w.stats.sent} sent${w.running ? ` · <b>${w.running} in progress</b>` : ''}</span>
        <button class="icon-btn sm" data-test title="Test">${ic('play', 'sm')}</button>
        <button class="icon-btn sm" data-hist title="History">${ic('list', 'sm')}</button>
        <button class="icon-btn sm" data-dup title="Duplicate">${ic('copy', 'sm')}</button>
        <button class="icon-btn sm" data-del title="Delete">${ic('trash', 'sm')}</button>
        <button class="btn sm" data-edit>${ic('edit', 'sm')} Edit</button></div></div>`;
  root.innerHTML = `
    <div class="explain">
      <div class="wf-demo"><span class="wf-chip">${ic('user', 'xs')}<span>New enquiry</span></span><span class="wf-arrow">→</span><span class="wf-chip wait">${ic('clock', 'xs')}<span>3 h</span></span><span class="wf-arrow">→</span><span class="wf-chip">${ic('flow', 'xs')}<span>not booked</span></span><span class="wf-arrow">→</span><span class="wf-chip">${ic('chat', 'xs')}<span>“Shall I book you?”</span></span></div>
      <div><h3>Workflows</h3><p class="muted">Decide <b>what</b> to send, <b>when</b> and <b>to whom</b>: follow-ups, reminders, reviews, broadcasts, team alerts. Safe for your number — never to people who opted out, normal messages only within WhatsApp's 24-hour window (otherwise your approved template), and quiet hours at night.</p></div>
    </div>
    <div class="row wrap" style="gap:8px;margin:4px 0 14px">
      <span class="grow muted small wf-count">${list.length ? `${list.length} workflows · ${on} on${running ? ` · ${running} customers in progress` : ''}` : ''}</span>
      <button class="btn" id="wfSet">${ic('settings', 'sm')}<span class="hide-sm">Settings</span></button>
      <button class="btn" id="wfAllHist">${ic('list', 'sm')}<span class="hide-sm">History</span></button>
      <button class="btn" id="wfBuild">${ic('sparkle', 'sm')} Build for my business</button>
      <button class="btn primary" id="wfNew">${ic('plus', 'sm')} New workflow</button>
    </div>
    ${
      list.length
        ? `<div class="wf-grid">${main.map(card).join('')}</div>
           ${replies.length ? `<h3 class="wf-h">Replies to buttons and words <span class="muted small">· answer instead of the bot when a customer taps a button or writes these words</span></h3><div class="wf-grid">${replies.map(card).join('')}</div>` : ''}`
        : `<div class="card empty-big"><div class="wf-ico big">${ic('sparkle')}</div><h3>Set up your automation in one minute</h3>
           <p class="muted">Pick your type of business and what you want — follow-ups, reminders, reviews, order alerts — and we create ready workflows and answers you can change.</p>
           <div class="row wrap" style="gap:8px;justify-content:center;margin-top:12px"><button class="btn primary" id="wfBuild2">${ic('sparkle', 'sm')} Build for my business</button><button class="btn" id="wfNew2">${ic('plus', 'sm')} Start from scratch</button></div></div>`
    }`;
  const fresh = () => ({
    name: '',
    active: true,
    trigger: { type: 'contact.created' },
    audience: {},
    steps: [
      { type: 'wait', amount: 3, unit: 'hours' },
      { type: 'text', text: '' },
    ],
    stop_on_reply: true,
    once: true,
  });
  const chooser = () => {
    const s = modal({
      title: 'New workflow',
      body: `<div class="wf-cats" style="grid-template-columns:1fr 1fr">
        <button class="wf-pick" id="pkList"><span>${ic('list')}<b>Step list</b><small>Simple: one step after another. Quick for follow-ups and reminders.</small></span></button>
        <button class="wf-pick" id="pkFlow"><span>${ic('flow')}<b>Flow designer</b><small>Drag and drop boxes and connect them — with branches (yes / no, which button was tapped) and A/B tests.</small></span></button></div>`,
    });
    $('#pkList', s).onclick = () => (closeModal(), wfEditor(fresh(), root));
    $('#pkFlow', s).onclick = () => (
      closeModal(), flowDesigner({ ...fresh(), trigger: { type: 'keyword', value: '' }, steps: [] }, root)
    );
  };
  $('#wfNew', root).onclick = chooser;
  if ($('#wfNew2', root)) $('#wfNew2', root).onclick = chooser;
  $('#wfBuild', root).onclick = () => wfBuilder(root);
  if ($('#wfBuild2', root)) $('#wfBuild2', root).onclick = () => wfBuilder(root);
  $('#wfSet', root).onclick = () => wfSettings(root);
  $('#wfAllHist', root).onclick = () => wfHistory(null);
  $$('.wf-card', root).forEach((el) => {
    const w = list.find((x) => x.id === Number(el.dataset.id));
    $('[data-edit]', el).onclick = () =>
      w.mode === 'graph' ? flowDesigner(w, root) : wfEditor(JSON.parse(JSON.stringify(w)), root);
    $('[data-test]', el).onclick = () => wfTest(w);
    $('[data-hist]', el).onclick = () => wfHistory(w);
    $('[data-tg]', el).onchange = async (e) => {
      try {
        if (
          e.target.checked &&
          w.needs_template &&
          !(await ask(
            'Switch on?',
            'Some steps need an approved template to reach customers outside WhatsApp’s 24-hour window; without one those steps are skipped. Switch on anyway?',
            { ok: 'Switch on' },
          ))
        )
          return (e.target.checked = false);
        await api('workflow_toggle', { body: { id: w.id, active: e.target.checked } });
        w.active = e.target.checked;
        el.classList.toggle('off', !w.active);
        toast(w.active ? 'Workflow on' : 'Workflow off');
      } catch (err) {
        e.target.checked = !e.target.checked;
        fail(err);
      }
    };
    $('[data-dup]', el).onclick = async () => {
      try {
        await api('workflow_duplicate', { body: { id: w.id } });
        toast('Copied — the copy is off until you switch it on');
        workflowsPanel(root);
      } catch (e) {
        fail(e);
      }
    };
    $('[data-del]', el).onclick = async () => {
      if (
        !(await ask('Delete workflow?', `“${w.name}” will be deleted and customers in it stop where they are.`, {
          ok: 'Delete',
          danger: true,
        }))
      )
        return;
      try {
        await api('workflow_delete', { body: { id: w.id } });
        toast('Deleted');
        workflowsPanel(root);
      } catch (e) {
        fail(e);
      }
    };
  });
}

// ---------- editor ----------
async function wfEditor(w, root) {
  const steps = w.steps || [];
  w.audience = w.audience || {};
  const s = modal({
    wide: true,
    title: w.id ? 'Edit workflow' : 'New workflow',
    body: `<div class="rm-sec"><span class="rm-n">1</span><b>Name</b></div>
      <label class="field" style="margin-top:6px"><span>Workflow name</span><input id="wName" value="${esc(w.name || '')}" maxlength="80" placeholder="e.g. Follow up new enquiries"></label>
      <div class="rm-sec"><span class="rm-n">2</span><b>When</b></div>
      <div class="grid2"><label class="field"><span>Starts when</span><select id="wTrig">${WF_GROUPS.map(
        ([g, keys]) =>
          `<optgroup label="${g}">${keys.map((k) => `<option value="${k}" ${k === w.trigger.type ? 'selected' : ''}>${esc(WF.triggers[k])}</option>`).join('')}</optgroup>`,
      ).join('')}</select></label><div id="wTrigX"></div></div>
      <div class="note hidden" id="wWin">${ic('info', 'sm')}<span>This usually happens <b>outside WhatsApp's 24-hour window</b> (the customer hasn't written in the last 24 hours). Messages then need an approved template — add one to each message step (“If the 24-hour window is closed”) or use a <b>template</b> step.</span></div>
      <details class="wf-aud" ${w.audience.tags_any || w.audience.tags_none || (w.audience.stages || []).length ? 'open' : ''}><summary><span class="rm-n">3</span><b>Who</b> <span class="muted small">— everyone, or only some customers</span></summary>
        <div class="grid2" style="margin-top:8px">
          <label class="field"><span>Only customers with any of these tags</span><input id="wTagsAny" value="${esc(w.audience.tags_any || '')}" placeholder="e.g. vip, wholesale"></label>
          <label class="field"><span>Not customers with these tags</span><input id="wTagsNone" value="${esc(w.audience.tags_none || '')}" placeholder="e.g. unhappy"></label></div>
        <div class="field"><span>Only in these stages <em>none = all</em></span><div class="row wrap" style="gap:6px">${STAGES.map((st) => `<label class="chk-pill"><input type="checkbox" data-stage="${st}" ${(w.audience.stages || []).includes(st) ? 'checked' : ''}><span>${st}</span></label>`).join('')}</div></div>
      </details>
      <div class="rm-sec"><span class="rm-n">4</span><b>Then, in order</b></div>
      <div id="wSteps" class="wf-steps"></div>
      <div class="row wrap" style="margin-top:12px"><select id="wNew" style="width:auto;flex:1;min-width:220px">${Object.entries(
        WF_STEPS,
      )
        .map(([k, [, t]]) => `<option value="${k}">${t}</option>`)
        .join('')}</select><button class="btn" id="wAdd">${ic('plus', 'sm')} Add step</button></div>
      <div class="rm-sec"><span class="rm-n">5</span><b>Options</b></div>
      <div class="row wrap" style="gap:18px">
        <label class="switch"><input type="checkbox" id="wStop" ${w.stop_on_reply ? 'checked' : ''}><span>Stop when the customer replies</span></label>
        <label class="switch"><input type="checkbox" id="wOnce" ${w.once ? 'checked' : ''}><span>Only once per customer</span></label>
        <label class="switch"><input type="checkbox" id="wOn" ${w.active ? 'checked' : ''}><span>Workflow is on</span></label></div>
      <p class="err" id="wErr"></p>`,
    foot: `<button class="btn" id="wTest">${ic('play', 'sm')} Test</button><button class="btn" id="wFlow" title="Open this workflow in the drag-and-drop designer to add branches">${ic('flow', 'sm')}<span class="hide-sm">Flow designer</span></button><span class="grow"></span><button class="btn" data-close>Cancel</button><button class="btn primary" id="wSave">${ic('check', 'sm')} Save</button>`,
  });

  const trigX = () => {
    const t = $('#wTrig', s).value;
    const v = w.trigger.type === t ? w.trigger : { type: t };
    const f = {
      keyword: `<label class="field"><span>Words or button IDs <em>commas = any</em></span><input id="tVal" value="${esc(v.value || '')}" placeholder="price list, wholesale, appt:change"></label>`,
      'tag.added': `<label class="field"><span>Tag</span><input id="tVal" value="${esc(v.value || '')}" placeholder="e.g. vip (empty = any tag)"></label>`,
      'stage.changed': `<label class="field"><span>Stage</span><select id="tVal"><option value="">Any stage</option>${STAGES.map((x) => `<option ${x === v.value ? 'selected' : ''}>${x}</option>`).join('')}</select></label>`,
      'appointment.before': `<label class="field"><span>Hours before</span><input id="tHours" type="number" min="1" max="720" value="${esc(v.hours || 24)}"></label><label class="switch" style="margin-top:4px"><input type="checkbox" id="tReq" ${v.include_requests ? 'checked' : ''}><span>Also unconfirmed requests</span></label>`,
      no_reply: `<label class="field"><span>After how many hours</span><input id="tHours" type="number" min="1" max="720" value="${esc(v.hours || 24)}"></label>`,
      inactive: `<label class="field"><span>Days without a message</span><input id="tDays" type="number" min="1" max="365" value="${esc(v.days || 30)}"></label>`,
      'chat.waiting': `<label class="field"><span>Minutes waiting</span><input id="tMin" type="number" min="1" max="1440" value="${esc(v.minutes || 15)}"></label>`,
      schedule: `<div class="grid2"><label class="field"><span>Date and time</span><input id="tAt" type="datetime-local" value="${esc(v.at || '')}"></label><label class="field"><span>Repeat</span><select id="tRep">${[
        ['', 'Once'],
        ['daily', 'Every day'],
        ['weekly', 'Every week'],
        ['monthly', 'Every month'],
      ]
        .map(([k, l]) => `<option value="${k}" ${k === (v.repeat || '') ? 'selected' : ''}>${l}</option>`)
        .join(
          '',
        )}</select></label></div><small class="hint">Sent to everyone in “Who” (all customers if empty), one every 1.5 seconds.</small>`,
    }[t];
    $('#wTrigX', s).innerHTML = f || '';
    $('#wWin', s).classList.toggle('hidden', !WF.outside_window.includes(t));
  };
  $('#wTrig', s).onchange = trigX;
  trigX();

  if (!wfTemplates)
    api('templates')
      .then((r) => {
        wfTemplates = (r.templates || []).filter((t) => t.status === 'APPROVED');
        draw();
      })
      .catch(() => (wfTemplates = []));
  if (!wfTeam)
    api('team')
      .then((r) => {
        wfTeam = r.members || r.team || [];
        draw();
      })
      .catch(() => (wfTeam = []));

  const draw = () => {
    $('#wSteps', s).innerHTML =
      steps
        .map((st, i) => {
          const [icon, label] = WF_STEPS[st.type] || ['zap', st.type];
          const f = wfStepFields(st);
          return `<div class="wf-step ${st.type === 'wait' ? 'is-wait' : ''}" data-i="${i}"><div class="ahead"><span class="num">${i + 1}</span>${ic(icon, 'sm')}<span class="grow">${label}</span>
            <button type="button" class="icon-btn sm" data-mv="-1" ${i === 0 ? 'disabled' : ''} title="Move up">${ic('up', 'sm')}</button>
            <button type="button" class="icon-btn sm" data-mv="1" ${i === steps.length - 1 ? 'disabled' : ''} title="Move down">${ic('down', 'sm')}</button>
            <button type="button" class="icon-btn sm" data-rm title="Remove">${ic('x', 'sm')}</button></div><div class="a-body">${f}</div></div>`;
        })
        .join('') || '<p class="muted">No steps yet — add one below.</p>';
    $$('.wf-step', s).forEach((el) => {
      const st = steps[Number(el.dataset.i)];
      wfBindFields(el, st, draw);
      $$('[data-mv]', el).forEach(
        (b) =>
          (b.onclick = () => {
            const i = Number(el.dataset.i),
              j = i + Number(b.dataset.mv);
            [steps[i], steps[j]] = [steps[j], steps[i]];
            draw();
          }),
      );
      $('[data-rm]', el).onclick = () => {
        steps.splice(Number(el.dataset.i), 1);
        draw();
      };
    });
  };
  draw();
  $('#wAdd', s).onclick = () => {
    const t = $('#wNew', s).value;
    steps.push(
      t === 'wait'
        ? { type: 'wait', amount: 1, unit: 'hours' }
        : t === 'condition'
          ? { type: 'condition', check: 'replied', negate: true }
          : { type: t },
    );
    draw();
    $('#wSteps', s).lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  const collect = () => {
    const t = { type: $('#wTrig', s).value };
    const v = (id) => ($('#' + id, s) ? $('#' + id, s).value : undefined);
    if (v('tVal') !== undefined) t.value = v('tVal');
    if (v('tHours') !== undefined) t.hours = Number(v('tHours'));
    if (v('tDays') !== undefined) t.days = Number(v('tDays'));
    if (v('tMin') !== undefined) t.minutes = Number(v('tMin'));
    if (v('tAt') !== undefined) t.at = v('tAt');
    if (v('tRep') !== undefined) t.repeat = v('tRep');
    if ($('#tReq', s)) t.include_requests = $('#tReq', s).checked;
    return {
      id: w.id,
      name: $('#wName', s).value.trim(),
      description: w.description || '',
      category: w.category || '',
      active: $('#wOn', s).checked,
      trigger: t,
      audience: {
        tags_any: $('#wTagsAny', s).value,
        tags_none: $('#wTagsNone', s).value,
        stages: $$('[data-stage]', s)
          .filter((x) => x.checked)
          .map((x) => x.dataset.stage),
      },
      steps,
      stop_on_reply: $('#wStop', s).checked,
      once: $('#wOnce', s).checked,
    };
  };
  $('#wTest', s).onclick = () => wfTest(collect(), true);
  $('#wFlow', s).onclick = () => {
    const w2 = collect();
    closeModal();
    flowDesigner(w2, root); // becomes a flow when you save it there
  };
  $('#wSave', s).onclick = async () => {
    const body = collect();
    if (!body.name) return ($('#wErr', s).textContent = 'Give the workflow a name');
    try {
      await api('workflow_save', { body });
      closeModal();
      toast('Workflow saved');
      workflowsPanel(root);
    } catch (e) {
      $('#wErr', s).textContent = e.message;
    }
  };
}

// ---------- the settings form of one step (shared by the step list and the flow designer) ----------
const tplPick = (st, key = 'template') => {
  const opts = (wfTemplates || [])
    .map(
      (t) =>
        `<option value="${esc(t.name)}" data-lang="${esc(t.language)}" ${t.name === st[key] ? 'selected' : ''}>${esc(t.name)} · ${esc(t.language)}</option>`,
    )
    .join('');
  return (wfTemplates || []).length
    ? `<select data-k="${key}"><option value="">${key === 'template' && st.type !== 'template' ? 'Skip the message' : 'Choose…'}</option>${opts}</select>`
    : `<input data-k="${key}" value="${esc(st[key] || '')}" placeholder="Template name, e.g. appointment_reminder">`;
};
const tplExtra = (st) =>
  `<div class="grid2" style="margin-top:6px"><input data-k="template_lang" value="${esc(st.template_lang || '')}" placeholder="Language code, e.g. en_US"><input data-k="template_params" value="${esc(st.template_params || '')}" placeholder="Values {{1}}|{{2}}… e.g. {{name}}|{{when}}"></div>`;
const accept = {
  image: 'image/jpeg,image/png',
  video: 'video/mp4,video/3gpp',
  document: '.pdf,.doc,.docx,.xls,.xlsx,.txt',
  audio: 'audio/*',
};
const wfProds = () => (typeof products !== 'undefined' && Array.isArray(products) ? products : []);

function wfStepFields(st) {
  let f = '';
  if (st.type === 'text')
    f = `<textarea data-k="text" rows="3" placeholder="Message — use --- on its own line between versions to vary it">${esc(st.text || '')}</textarea>${varBar('workflow')}`;
  if (st.type === 'buttons')
    f = `<textarea data-k="text" rows="2" placeholder="Message text">${esc(st.text || '')}</textarea>${varBar('workflow')}
      ${[0, 1, 2].map((j) => `<div class="row" style="margin-top:6px"><input data-b="${j}" data-bk="title" maxlength="20" placeholder="Button ${j + 1} (max 20 letters)" value="${esc(((st.buttons || [])[j] || {}).title || '')}"><input data-b="${j}" data-bk="id" placeholder="ID for a reply workflow (optional)" value="${esc(((st.buttons || [])[j] || {}).id || '')}"></div>`).join('')}
      <small class="hint">IDs <code>menu</code> (your list) and <code>agent</code> (a person) work by themselves. Give another ID, e.g. <code>review:bad</code>, and make a “Replies to buttons and words” workflow for it.</small>`;
  if (['image', 'video', 'document', 'audio'].includes(st.type))
    f = `<div class="row wrap" style="gap:8px">${st.file ? `${st.type === 'image' ? `<img src="${media(st.file)}" style="height:52px;border-radius:8px">` : ''}<span class="muted small truncate">${esc(st.filename || st.file)}</span>` : ''}
      <label class="btn sm">${ic('upload', 'sm')} ${st.file ? 'Replace' : 'Upload'}<input type="file" hidden data-up="${st.type}" accept="${accept[st.type]}"></label></div>
      ${st.type !== 'audio' ? `<input data-k="caption" placeholder="Caption (optional)" value="${esc(st.caption || '')}" style="margin-top:6px">` : ''}`;
  if (WF_SEND.includes(st.type))
    f += `<details class="wf-tpl" ${st.template ? 'open' : ''}><summary>If the 24-hour window is closed: ${st.template ? `send template <b>${esc(st.template)}</b>` : 'skip this message'}</summary>${tplPick(st)}${tplExtra(st)}</details>`;
  if (st.type === 'product')
    f = `<select data-k="product_id"><option value="">Choose…</option>${wfProds()
      .map((p) => `<option value="${p.id}" ${+st.product_id === p.id ? 'selected' : ''}>${esc(p.name)}</option>`)
      .join('')}</select>`;
  if (st.type === 'menu') f = '<span class="muted small">Sends the tappable list of your products or services.</span>';
  if (st.type === 'template')
    f = `${tplPick(st)}${tplExtra(st)}<small class="hint">Approved templates in your WhatsApp account (Templates page). They reach customers even outside the 24-hour window.</small>`;
  if (st.type === 'wait')
    f = `<div class="row wrap" style="gap:8px"><input data-k="amount" type="number" min="0" max="10000" value="${esc(st.amount ?? 1)}" style="width:96px"><select data-k="unit" style="width:auto">${['minutes', 'hours', 'days'].map((u) => `<option ${u === (st.unit || 'hours') ? 'selected' : ''}>${u}</option>`).join('')}</select>
      <span class="muted small">then at</span><input data-k="at" type="time" value="${esc(st.at || '')}" style="width:auto"><span class="muted small">(optional time of day)</span></div>
      <small class="hint">Tip: waits under 24 hours after the customer's last message keep normal messages possible.</small>`;
  if (st.type === 'condition')
    f = `<div class="row wrap" style="gap:8px"><select data-k="negate" style="width:auto"><option value="">Continue only if</option><option value="1" ${st.negate ? 'selected' : ''}>Continue only if NOT</option></select>
      <select data-k="check" style="width:auto;flex:1">${Object.entries(WF.checks)
        .map(([k, t]) => `<option value="${k}" ${k === st.check ? 'selected' : ''}>${t}</option>`)
        .join('')}</select>
      ${['tag', 'stage', 'lang'].includes(st.check) ? (st.check === 'stage' ? `<select data-k="value" style="width:auto">${STAGES.map((x) => `<option ${x === st.value ? 'selected' : ''}>${x}</option>`).join('')}</select>` : st.check === 'lang' ? `<select data-k="value" style="width:auto">${LANGS.map((l) => `<option value="${l.code}" ${l.code === st.value ? 'selected' : ''}>${l.name}</option>`).join('')}</select>` : `<input data-k="value" value="${esc(st.value || '')}" placeholder="tag" style="width:160px">`) : ''}</div>
      <small class="hint">Otherwise the workflow stops for this customer. “Replied / ordered / booked” count from when the workflow started.</small>`;
  if (st.type === 'tag' || st.type === 'untag')
    f = `<input data-k="value" value="${esc(st.value || '')}" placeholder="e.g. follow-up sent">`;
  if (st.type === 'stage')
    f = `<select data-k="value"><option value="">Choose…</option>${STAGES.map((x) => `<option ${x === st.value ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
  if (st.type === 'assign')
    f = `<select data-k="value"><option value="">Nobody (unassign)</option>${(wfTeam || []).map((m) => `<option value="${m.id}" ${+st.value === m.id ? 'selected' : ''}>${esc(m.name || m.username)}</option>`).join('')}</select>`;
  if (st.type === 'notify')
    f = `<input data-k="text" value="${esc(st.text || '')}" placeholder="e.g. {{name}} wants a call back">${varBar('workflow')}<label class="switch" style="margin-top:6px"><input type="checkbox" data-k="pause_bot" ${st.pause_bot ? 'checked' : ''}><span>Pause the bot for this chat (a person takes over)</span></label>
      <small class="hint">Shows the chat under <b>Needs you</b> and tells your connected apps (Slack, Teams, Telegram…).</small>`;
  if (st.type === 'webhook')
    f = `<input data-k="value" value="${esc(st.value || '')}" placeholder="Label, e.g. send brochure by email"><small class="hint">Event <code>workflow.event</code> to Integrations → Connected apps and your webhook.</small>`;
  if (st.type === 'stop') f = '<span class="muted small">The workflow ends here for this customer.</span>';
  return f;
}
function wfBindFields(el, st, redraw) {
  $$('[data-k]', el).forEach(
    (inp) =>
      (inp.oninput = inp.onchange =
        () => {
          const k = inp.dataset.k;
          st[k] = inp.type === 'checkbox' ? inp.checked : k === 'negate' ? Boolean(inp.value) : inp.value;
          if (k === 'template' && inp.selectedOptions && inp.selectedOptions[0] && inp.selectedOptions[0].dataset.lang)
            st.template_lang = inp.selectedOptions[0].dataset.lang;
          if (k === 'check' || k === 'template') redraw();
        }),
  );
  $$('[data-b]', el).forEach(
    (inp) =>
      (inp.oninput = () => {
        st.buttons = st.buttons || [{}, {}, {}];
        st.buttons[inp.dataset.b] = st.buttons[inp.dataset.b] || {};
        st.buttons[inp.dataset.b][inp.dataset.bk] = inp.value;
      }),
  );
  $$('[data-up]', el).forEach(
    (inp) =>
      (inp.onchange = async () => {
        if (!inp.files[0]) return;
        toast('Uploading…');
        try {
          st.file = await upload(inp.files[0], { kind: inp.dataset.up });
          st.filename = inp.files[0].name;
          redraw();
        } catch (e) {
          fail(e);
        }
      }),
  );
}

// ---------- test: a pretend chat, waits skipped, nothing sent ----------
async function wfTest(w, unsaved = false) {
  let r;
  try {
    r = await api('workflow_test', { body: unsaved ? { workflow: w } : { id: w.id } });
  } catch (e) {
    return fail(e);
  }
  const bubbles = r.messages
    .map((m) => {
      const text = m.text || m.body || m.caption || (m.type === 'template' ? `📋 Template ${m.name}` : `[${m.type}]`);
      const btns = (m.buttons || []).map((b) => `<span class="wf-btn">${esc(b.title)}</span>`).join('');
      return `<div class="wf-bub">${esc(text).replace(/\n/g, '<br>')}${btns ? `<div class="wf-btns">${btns}</div>` : ''}</div>`;
    })
    .join('');
  const log = r.log.map((l) => `<li>${esc(l.msg)}</li>`).join('');
  const box = modal({
    title: `Test: ${esc(w.name || 'workflow')}`,
    body: `<p class="muted small">A pretend customer “Test Customer” — waits are skipped and nothing is sent. Sample values: service “Back Pain Therapy”, time “Mon, 14 Dec, 10:00 am”.</p>
      <div class="wf-phone">${bubbles || '<p class="muted small" style="text-align:center">No messages</p>'}</div>
      <h4 style="margin:14px 0 6px">What happened</h4><ol class="wf-log">${log}</ol>`,
    foot: `<button class="btn primary" data-close>Close</button>`,
  });
  return box;
}

// ---------- history ----------
async function wfHistory(w) {
  let runs;
  try {
    runs = (await api('workflow_runs' + (w ? `?id=${w.id}` : ''))).runs;
  } catch (e) {
    return fail(e);
  }
  const pill = (st) =>
    `<span class="pill ${st === 'failed' ? 'red' : st === 'stopped' ? 'gray' : st === 'done' ? '' : 'amber'}">${{ waiting: 'in progress', running: 'running', done: 'done', stopped: 'stopped', failed: 'failed' }[st] || st}</span>`;
  const rows = runs
    .map((r) => {
      const last = r.log[r.log.length - 1];
      return `<div class="wf-run"><div class="grow" style="min-width:0"><b>${esc(r.contact ? r.contact.name || '+' + r.contact.phone : 'Deleted customer')}</b>${w ? '' : ` <span class="muted small">· ${esc(r.workflow)}</span>`}
        <div class="muted small truncate">${last ? esc(last.msg) : ''}</div>
        <div class="muted small">${fmtDay(r.started_at)} ${fmtTime(r.started_at)}${r.status === 'waiting' && r.next_at ? ` · next step ${fmtDay(r.next_at)} ${fmtTime(r.next_at)}` : ''}</div></div>
        ${pill(r.status)}${r.status === 'waiting' ? `<button class="icon-btn sm" data-stop="${r.id}" title="Stop for this customer">${ic('stop', 'sm')}</button>` : ''}
        ${r.contact ? `<button class="icon-btn sm" data-chat="${r.contact.id}" title="Open chat">${ic('chat', 'sm')}</button>` : ''}</div>`;
    })
    .join('');
  const s = modal({
    wide: true,
    title: w ? `History: ${esc(w.name)}` : 'Workflow history',
    body: rows ? `<div class="wf-runs">${rows}</div>` : '<p class="muted">Nobody has gone through this yet.</p>',
    foot: `<button class="btn primary" data-close>Close</button>`,
  });
  $$('[data-stop]', s).forEach(
    (b) =>
      (b.onclick = async () => {
        try {
          await api('workflow_run_stop', { body: { id: Number(b.dataset.stop) } });
          toast('Stopped for this customer');
          closeModal();
          wfHistory(w);
        } catch (e) {
          fail(e);
        }
      }),
  );
  $$('[data-chat]', s).forEach(
    (b) =>
      (b.onclick = () => {
        closeModal();
        remember('chat', b.dataset.chat);
        go('inbox');
      }),
  );
}

// ---------- settings ----------
function wfSettings(root) {
  const st = WF.settings;
  const s = modal({
    title: 'Workflow settings',
    body: `<label class="switch"><input type="checkbox" id="qOn" ${st.quiet ? 'checked' : ''}><span><b>Quiet hours</b> — no automatic messages at night</span></label>
      <div class="grid2" style="margin-top:8px"><label class="field"><span>From</span><input id="qFrom" type="time" value="${esc(st.quiet_from)}"></label><label class="field"><span>Until</span><input id="qTo" type="time" value="${esc(st.quiet_to)}"></label></div>
      <small class="hint">Messages due in quiet hours go out when they end. Someone chatting with you right now still gets answers.</small>
      <label class="field" style="margin-top:14px"><span>Review link <em>{{review_link}}</em></span><input id="qRev" value="${esc(st.review_link || '')}" placeholder="https://g.page/r/…/review"></label>
      <small class="hint">Your Google review link (Google Business Profile → Ask for reviews) or any other page.</small><p class="err" id="qErr"></p>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="qSave">${ic('check', 'sm')} Save</button>`,
  });
  $('#qSave', s).onclick = async () => {
    try {
      await api('workflow_settings', {
        body: {
          quiet: $('#qOn', s).checked,
          quiet_from: $('#qFrom', s).value,
          quiet_to: $('#qTo', s).value,
          review_link: $('#qRev', s).value,
        },
      });
      closeModal();
      toast('Saved');
      workflowsPanel(root);
    } catch (e) {
      $('#qErr', s).textContent = e.message;
    }
  };
}

// ---------- build for my business ----------
function wfBuilder(root) {
  let cat = WF.settings.category || '';
  const s = modal({
    wide: true,
    title: 'Build automation for your business',
    body: `<div id="bStep"></div>`,
    foot: `<button class="btn" id="bBack">${ic('left', 'sm')} Back</button><span class="grow"></span><button class="btn" data-close>Cancel</button><button class="btn primary" id="bNext">Next ${ic('right', 'sm')}</button>`,
  });
  let step = 1;
  const draw = () => {
    $('#bBack', s).classList.toggle('hidden', step === 1);
    if (step === 1) {
      $('#bNext', s).innerHTML = `Next ${ic('right', 'sm')}`;
      $('#bStep', s).innerHTML =
        `<p class="muted" style="margin-top:0">What kind of business is it? This picks the right wording (products or services), answers and workflows.</p>
        <div class="wf-cats">${Object.entries(WF.categories)
          .map(
            ([k, c]) =>
              `<label class="wf-cat"><input type="radio" name="cat" value="${k}" ${k === cat ? 'checked' : ''}><span>${ic(c.icon)}<b>${esc(c.label)}</b><small>${{ services: 'Services & appointments', both: 'Products, services & appointments' }[c.type] || 'Products & orders'}</small></span></label>`,
          )
          .join('')}</div>`;
      $$('[name=cat]', s).forEach((r) => (r.onchange = () => (cat = r.value)));
    } else if (step === 2) {
      const c = WF.categories[cat];
      $('#bNext', s).innerHTML = `${ic('sparkle', 'sm')} Create`;
      const goals = Object.entries(WF.goals).sort(
        ([a], [b]) => (c.goals.includes(b) ? 1 : 0) - (c.goals.includes(a) ? 1 : 0),
      );
      const svcGoal = (g) => ['reminder', 'after', 'noshow'].includes(g);
      $('#bStep', s).innerHTML =
        `<p class="muted" style="margin-top:0"><b>${esc(c.label)}</b> — what should happen automatically? The recommended ones are ticked.</p>
        <div class="wf-goals">${goals
          .filter(([g]) => c.type !== 'shop' || !svcGoal(g))
          .map(
            ([g, x]) =>
              `<label class="wf-goal"><input type="checkbox" value="${g}" ${c.goals.includes(g) ? 'checked' : ''}><span><b>${esc(x.label)}</b><small>${esc(x.desc)}</small></span></label>`,
          )
          .join('')}</div>
        ${c.answers_count ? `<label class="switch" style="margin-top:12px"><input type="checkbox" id="bAns" checked><span>Also add ${c.answers_count} starter answers (${esc(c.answers_preview.slice(0, 5).join(', '))}…)</span></label>` : ''}
        <label class="switch" style="margin-top:8px"><input type="checkbox" id="bType" checked><span>Bot talks about <b>${{ services: 'services, fees and appointments', both: 'products and services — orders and appointments' }[c.type] || 'products, prices and orders'}</b></span></label>
        <label class="field" style="margin-top:12px"><span>Review link <em>optional, for review requests</em></span><input id="bRev" value="${esc(WF.settings.review_link || '')}" placeholder="https://g.page/r/…/review"></label>`;
    }
  };
  draw();
  $('#bBack', s).onclick = () => {
    step = 1;
    draw();
  };
  $('#bNext', s).onclick = async () => {
    if (step === 1) {
      if (!cat) return toast('Choose your type of business', true);
      step = 2;
      return draw();
    }
    const goals = $$('.wf-goal input', s)
      .filter((x) => x.checked)
      .map((x) => x.value);
    try {
      const r = await api('workflow_build', {
        body: {
          category: cat,
          goals,
          answers: $('#bAns', s) ? $('#bAns', s).checked : false,
          set_type: $('#bType', s).checked,
          review_link: $('#bRev', s).value,
        },
      });
      if (typeof meInfo !== 'undefined' && meInfo && meInfo.business_type !== r.business_type) {
        meInfo.business_type = r.business_type;
        syncNav(); // menu: Products ↔ Services, Appointments
      }
      closeModal();
      modal({
        title: 'Your automation is ready ✨',
        body: `<p>${r.created.length ? `Created <b>${r.created.length} workflows</b>` : 'Your workflows were already there'}${r.answers ? ` and <b>${r.answers} answers</b>` : ''}.</p>
          ${r.created.length ? `<ul class="plain-list">${r.created.map((n) => `<li>${ic('check', 'xs')} ${esc(n)}</li>`).join('')}</ul>` : ''}
          <div class="note">${ic('info', 'sm')}<span>Read each message and change it to your own words (<b>Edit</b>), then press <b>Test</b>. Workflows marked “Needs an approved template” stay off until you choose a template.</span></div>`,
        foot: `<button class="btn primary" data-close>Got it</button>`,
      });
      workflowsPanel(root);
    } catch (e) {
      fail(e);
    }
  };
}

// ---------- Inbox: workflows for one customer ----------
async function wfForContact(c) {
  let data, runs;
  try {
    [data, runs] = await Promise.all([api('workflows'), api('workflow_runs?contact_id=' + c.id)]);
  } catch (e) {
    return fail(e);
  }
  const startable = data.workflows.filter((w) => w.active && w.trigger.type === 'manual');
  const active = runs.runs.filter((r) => r.status === 'waiting');
  const s = modal({
    title: `Workflows · ${esc(displayName(c))}`,
    body: `${active.length ? `<h4 style="margin-top:0">In progress</h4>${active.map((r) => `<div class="wf-run"><div class="grow"><b>${esc(r.workflow)}</b><div class="muted small">${r.next_at ? `next step ${fmtDay(r.next_at)} ${fmtTime(r.next_at)}` : ''}</div></div><button class="btn sm" data-stop="${r.id}">${ic('stop', 'sm')} Stop</button></div>`).join('')}` : '<p class="muted small" style="margin-top:0">Not in any workflow right now.</p>'}
      <h4>Start a workflow</h4>${startable.length ? `<select id="wfPick">${startable.map((w) => `<option value="${w.id}">${esc(w.name)}</option>`).join('')}</select>` : '<p class="muted small">Make a workflow that “Starts when: Started by hand” (Automation → Workflows) to send it to chosen customers.</p>'}`,
    foot: `<button class="btn" data-close>Close</button>${startable.length ? `<button class="btn primary" id="wfGo">${ic('play', 'sm')} Start</button>` : ''}`,
  });
  $$('[data-stop]', s).forEach(
    (b) =>
      (b.onclick = async () => {
        try {
          await api('workflow_run_stop', { body: { id: Number(b.dataset.stop) } });
          toast('Stopped');
          closeModal();
        } catch (e) {
          fail(e);
        }
      }),
  );
  if ($('#wfGo', s))
    $('#wfGo', s).onclick = async () => {
      try {
        const r = await api('workflow_start', { body: { id: Number($('#wfPick', s).value), contact_ids: [c.id] } });
        toast(r.started ? 'Workflow started ✅' : 'Not started — already in it, opted out, or not in its audience');
        closeModal();
      } catch (e) {
        fail(e);
      }
    };
}
