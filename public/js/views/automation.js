/* Automation: business answers, custom rules, built-in flow. */
'use strict';

const TRIGGERS = {
  contains: 'Message contains any of these words',
  exact: 'Message is exactly',
  starts_with: 'Message starts with',
  regex: 'Matches a pattern (regex)',
  first_message: "Customer's first ever message",
  button: 'Customer taps a button with ID',
};
const ACTIONS = {
  text: ['chat', 'Send text'],
  audio: ['mic', 'Send voice note'],
  image: ['image', 'Send photo'],
  video: ['video', 'Send video'],
  document: ['file', 'Send document'],
  product: ['bag', 'Send product'],
  menu: ['list', 'Send product list'],
  buttons: ['grid', 'Send buttons'],
  handoff: ['headset', 'Hand over to you'],
  tag: ['tag', 'Add tag'],
  stage: ['trend', 'Set stage'],
};

views.rules = async () => {
  $('#view').innerHTML = page(
    pageHead(
      'Automation',
      'How the bot answers customers — like a real person, 24×7.',
      `<button class="btn" id="testBot">${ic('bot', 'sm')} Test your bot</button><button class="btn primary" id="addR">${ic('plus', 'sm')} New rule</button>`,
    ),
    `<div class="card" style="margin-bottom:24px"><div class="card-head"><div class="ico">${ic('chat')}</div><div class="grow"><h3>Business answers</h3><p class="muted small">Delivery, payment, returns, address, timings — or any question you add. Product-specific answers live on each product.</p></div></div>
      <div id="faqEd">${loading()}</div><div class="row" style="margin-top:14px"><button class="btn primary" id="faqSave">${ic('check', 'sm')} Save answers</button></div></div>
     <h3 style="margin:0 0 12px">Custom rules <span class="muted small" style="font-weight:400">run first, top to bottom</span></h3>
     <div id="rlist">${loading()}</div>
     <div class="card" style="margin-top:24px"><div class="card-head"><div class="ico">${ic('sparkle')}</div><div><h3>Built-in flow</h3><p class="muted small">Always on, after your rules</p></div></div>
      <div class="flow">
        ${[
          [
            'Understands the question',
            'Finds the product (even with typos) and what is asked — price, size, colour, stock, delivery, payment… in English or Hinglish.',
          ],
          [
            'Remembers the product',
            '“What colours?” after “saree price?” is answered about the saree. If unsure, it asks which product.',
          ],
          [
            'Answers like a person',
            'Shows “typing…”, waits a natural moment, varies its wording, greets by time of day, replies with your text or voice note.',
          ],
          ['Product mentioned', 'Photo + details → video → voice note → brochure → Order / More / Agent buttons.'],
          ["Doesn't know?", 'Says it will check, and flags the chat under “Needs you” so you can answer.'],
          [
            'Always safe',
            'STOP/START opt-out, pauses when you take over, never spams, and is honest if asked “are you a bot?”.',
          ],
        ]
          .map(
            ([b, t], i) =>
              `<div class="flow-step"><span class="n">${i + 1}</span><div><b>${b}</b><span>${t}</span></div></div>`,
          )
          .join('')}
      </div>
      <div class="note">${ic('info', 'sm')}<span>“Order now” marks the customer as a <b>hot lead</b>, tags the product, and hands the chat to you. Edit all the texts in Settings.</span></div>
     </div>`,
  );
  $('#addR').onclick = () =>
    ruleModal({ trigger_type: 'contains', actions: [{ type: 'text', text: '' }], priority: 100, active: true });
  $('#testBot').onclick = botTester;
  Promise.all([loadIntents(), api('faq')])
    .then(([, r]) => {
      const faq = r.faq || [];
      if (!faq.length)
        faq.push(
          { intent: 'delivery', text: '', text_ml: '', voice: null },
          { intent: 'payment', text: '', text_ml: '', voice: null },
        );
      const ed = answersEditor($('#faqEd'), faq, BUSINESS_Q);
      cleanupView = () => ed.stop();
      $('#faqSave').onclick = async () => {
        try {
          await api('faq_save', { body: { faq: faq.filter((a) => a.text || a.text_ml || a.voice) } });
          toast('Answers saved');
        } catch (e) {
          fail(e);
        }
      };
    })
    .catch(fail);
  try {
    if (!products.length) products = (await api('products')).products;
    const rules = (await api('rules')).rules.sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100) || a.id - b.id);
    $('#rlist').innerHTML = rules.length
      ? rules
          .map(
            (r) => `
      <div class="rule ${r.active ? '' : 'off'}">
        <div class="ico">${ic('zap')}</div>
        <div class="grow"><b>${esc(r.name)}</b> ${r.active ? '' : '<span class="pill gray">Off</span>'}
          <div class="when">When ${esc(TRIGGERS[r.trigger_type].toLowerCase())}${r.trigger_value && r.trigger_type !== 'first_message' ? ` <b>“${esc(r.trigger_value)}”</b>` : ''}</div>
          <div class="then">${(r.actions || []).map((a) => `<span class="pill gray">${ic((ACTIONS[a.type] || ['zap'])[0])}${esc((ACTIONS[a.type] || [0, a.type])[1])}</span>`).join('')}</div></div>
        <button class="btn sm" data-edit="${r.id}">${ic('edit', 'sm')}<span class="hide-sm">Edit</span></button>
        <button class="icon-btn sm" data-del="${r.id}" title="Delete">${ic('trash', 'sm')}</button>
      </div>`,
          )
          .join('')
      : `<div class="card empty"><div><div class="bubble-ico">${ic('zap', 'lg')}</div><h2>No custom rules yet</h2><p>Example: when a message contains “price, rate, cost”, send your price list PDF and a voice note.</p></div></div>`;
    $$('[data-edit]').forEach((b) => (b.onclick = () => ruleModal(rules.find((r) => r.id === Number(b.dataset.edit)))));
    $$('[data-del]').forEach(
      (b) =>
        (b.onclick = async () => {
          if (!(await ask('Delete rule?', 'This automation will stop running.', { ok: 'Delete', danger: true })))
            return;
          try {
            await api('rule_delete', { body: { id: Number(b.dataset.del) } });
            views.rules();
          } catch (e) {
            fail(e);
          }
        }),
    );
  } catch (e) {
    fail(e);
  }
};

function ruleModal(rule) {
  const actions = JSON.parse(JSON.stringify(rule.actions || []));
  const voiceCtl = [];
  const s = modal({
    wide: true,
    title: rule.id ? 'Edit rule' : 'New rule',
    body: `<label class="field"><span>Rule name</span><input id="rName" value="${esc(rule.name || '')}" placeholder="e.g. Price enquiry">${hint('Only for you, to recognise the rule.')}</label>
      <div class="grid2">
        <label class="field"><span>When</span><select id="rType">${Object.entries(TRIGGERS)
          .map(([k, v]) => `<option value="${k}" ${k === rule.trigger_type ? 'selected' : ''}>${v}</option>`)
          .join('')}</select>${hint('What the customer sends that starts this rule.')}</label>
        <label class="field" id="rValWrap"><span>Words / value</span><input id="rVal" value="${esc(rule.trigger_value || '')}" placeholder="price, rate, cost">${hint('Separate several words with commas. Typos and Malayalam joined words are handled.')}</label>
      </div>
      <h3 style="margin-top:22px">Then do this, in order</h3>
      <div id="acts"></div>
      <div class="row wrap" style="margin-top:12px"><select id="newAct" style="width:auto;flex:1;min-width:200px">${Object.entries(
        ACTIONS,
      )
        .map(([k, [, t]]) => `<option value="${k}">${t}</option>`)
        .join('')}</select>
        <button class="btn" id="addAct">${ic('plus', 'sm')} Add step</button></div>
      <div class="grid2">
        <label class="field"><span>Priority <em>lower runs first</em></span><input id="rPri" type="number" value="${esc(rule.priority ?? 100)}">${hint('Rules are checked from the lowest number up; the first match wins.')}</label>
        <label class="switch" style="margin-top:38px"><input type="checkbox" id="rActive" ${rule.active ? 'checked' : ''}><span>Rule is on</span></label>
      </div>
      <div class="note">${ic('info', 'sm')}<span>Use {{name}} for the customer's name and {{business}} for your business name. A tapped button's title also counts as a typed message.</span></div>
      <p class="err" id="rErr"></p>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="rSave">${ic('check', 'sm')} Save rule</button>`,
  });
  onModalClose = () => voiceCtl.forEach((v) => v.stop());
  const syncTrigger = () => $('#rValWrap', s).classList.toggle('hidden', $('#rType', s).value === 'first_message');
  $('#rType', s).onchange = syncTrigger;
  syncTrigger();
  const accept = {
    image: 'image/jpeg,image/png',
    video: 'video/mp4,video/3gpp',
    document: '.pdf,.doc,.docx,.xls,.xlsx,.txt',
  };

  const draw = () => {
    voiceCtl.forEach((v) => v.stop());
    voiceCtl.length = 0;
    $('#acts', s).innerHTML =
      actions
        .map((a, i) => {
          const [icon, label] = ACTIONS[a.type] || ['zap', a.type];
          let f = '';
          if (a.type === 'text' || a.type === 'handoff')
            f = `<textarea data-k="text" rows="3" placeholder="${a.type === 'handoff' ? 'Message before handing over (optional)' : 'Message text'}">${esc(a.text || '')}</textarea>`;
          if (a.type === 'audio') f = '<div class="mtile" style="padding:8px"><div class="vslot"></div></div>';
          if (['image', 'video', 'document'].includes(a.type)) {
            f = `${a.file ? `<div class="row" style="margin-bottom:8px">${a.type === 'image' ? `<img src="${media(a.file)}" style="height:56px;border-radius:8px">` : ''}<span class="muted small truncate">${esc(a.filename || a.file)}</span></div>` : ''}
          <label class="btn sm">${ic('upload', 'sm')} ${a.file ? 'Replace' : 'Upload'}<input type="file" hidden data-up="${a.type}" accept="${accept[a.type]}"></label>
          <input data-k="caption" placeholder="Caption (optional)" value="${esc(a.caption || '')}" style="margin-top:8px">`;
          }
          if (a.type === 'product')
            f = `<select data-k="product_id"><option value="">Choose a product…</option>${products.map((p) => `<option value="${p.id}" ${+a.product_id === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
          if (a.type === 'buttons') {
            const b = a.buttons || [{}, {}, {}];
            f = `<textarea data-k="text" rows="2" placeholder="Message text">${esc(a.text || '')}</textarea>
          ${[0, 1, 2].map((j) => `<div class="row" style="margin-top:8px"><input data-b="${j}" data-bk="title" maxlength="20" placeholder="Button ${j + 1} (max 20 letters)" value="${esc((b[j] || {}).title || '')}"><input data-b="${j}" data-bk="id" placeholder="ID (optional)" value="${esc((b[j] || {}).id || '')}"></div>`).join('')}`;
          }
          if (a.type === 'tag') f = `<input data-k="value" placeholder="e.g. wholesale" value="${esc(a.value || '')}">`;
          if (a.type === 'stage')
            f = `<select data-k="value"><option value="">Choose…</option>${STAGES.map((x) => `<option ${x === a.value ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
          if (a.type === 'menu')
            f = '<span class="muted small">Sends the tappable list of all products shown to customers.</span>';
          return `<div class="action" data-i="${i}"><div class="ahead"><span class="num">${i + 1}</span>${ic(icon, 'sm')}<span class="grow">${label}</span>
        <button type="button" class="icon-btn sm" data-mv="-1" ${i === 0 ? 'disabled' : ''} title="Move up">${ic('up', 'sm')}</button>
        <button type="button" class="icon-btn sm" data-mv="1" ${i === actions.length - 1 ? 'disabled' : ''} title="Move down">${ic('down', 'sm')}</button>
        <button type="button" class="icon-btn sm" data-rm title="Remove">${ic('x', 'sm')}</button></div>${f}</div>`;
        })
        .join('') || '<p class="muted">No steps yet — add one below.</p>';
    $$('.action', s).forEach((el) => {
      const i = Number(el.dataset.i),
        a = actions[i];
      $$('[data-k]', el).forEach(
        (inp) =>
          (inp.oninput = inp.onchange =
            () => {
              a[inp.dataset.k] = inp.value;
            }),
      );
      $$('[data-b]', el).forEach(
        (inp) =>
          (inp.oninput = () => {
            a.buttons = a.buttons || [{}, {}, {}];
            a.buttons[inp.dataset.b] = a.buttons[inp.dataset.b] || {};
            a.buttons[inp.dataset.b][inp.dataset.bk] = inp.value;
          }),
      );
      $$('[data-up]', el).forEach(
        (inp) =>
          (inp.onchange = async () => {
            if (!inp.files[0]) return;
            toast('Uploading…');
            try {
              a.file = await upload(inp.files[0], { kind: inp.dataset.up });
              a.filename = inp.files[0].name;
              draw();
            } catch (e) {
              fail(e);
            }
          }),
      );
      const vs = $('.vslot', el);
      if (vs)
        voiceCtl.push(
          voiceInput(vs, {
            file: a.file,
            onChange: (f) => {
              a.file = f;
            },
          }),
        );
      $('[data-rm]', el).onclick = () => {
        actions.splice(i, 1);
        draw();
      };
      $$('[data-mv]', el).forEach(
        (b) =>
          (b.onclick = () => {
            const j = i + Number(b.dataset.mv);
            [actions[i], actions[j]] = [actions[j], actions[i]];
            draw();
          }),
      );
    });
  };
  draw();
  $('#addAct', s).onclick = () => {
    actions.push({ type: $('#newAct', s).value });
    draw();
  };
  $('#rSave', s).onclick = async () => {
    for (const a of actions)
      if (a.type === 'buttons' && a.buttons)
        a.buttons = a.buttons
          .filter((b) => b && b.title)
          .map((b) => ({ title: b.title, id: b.id || 'btn:' + b.title.toLowerCase().replace(/\s+/g, '_') }));
    const body = {
      id: rule.id,
      name: $('#rName', s).value,
      trigger_type: $('#rType', s).value,
      trigger_value: $('#rVal', s).value,
      priority: Number($('#rPri', s).value),
      active: $('#rActive', s).checked,
      actions,
    };
    try {
      await api('rule_save', { body });
      closeModal();
      toast('Rule saved');
      views.rules();
    } catch (e) {
      $('#rErr', s).textContent = e.message;
    }
  };
}
