// Automation: guide, workflows, business answers, own rules (quick replies) and how the bot decides.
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

let automationTab = recall('automation', 'guide');
const AUTOMATION_TABS = [
  ['guide', 'flag', 'Guide'],
  ['workflows', 'flow', 'Workflows'],
  ['answers', 'chat', 'Answers'],
  ['rules', 'zap', 'Rules'],
  ['flow', 'help', 'How it works'],
];

views.rules = async () => {
  $('#view').innerHTML = page(
    pageHead(
      'Automation',
      'Your 24×7 assistant: answers product questions with text and voice notes, like a real person.',
      `<button class="btn primary" id="testBot">${ic('bot', 'sm')} Test your bot</button>`,
    ),
    `${tabBar(AUTOMATION_TABS, automationTab)}
     <div data-panel="guide"><div id="guide">${loading()}</div></div>
     <div data-panel="workflows"><div id="wfRoot">${loading()}</div></div>
     <div data-panel="answers">
       <div class="explain">
         <div class="ex-chat"><div class="ex-in">Do you deliver to Kochi?</div><div class="ex-out">We deliver all over India in 3–5 days 🚚</div></div>
         <div><h3>Business answers</h3><p class="muted">Questions about your shop in general — delivery, payment, returns, address, timings. The bot recognises the question in every language and sends your reply (and voice note).</p>
           <p class="muted small" style="margin-top:6px">Answers about one product (its price, colours, sizes) go on that product: <a class="link" data-goto="products">Products</a>.</p></div>
       </div>
       <div class="row section-head"><h3 class="grow">Your answers <span class="muted small" id="faqCount"></span></h3><button class="btn" id="starterAns" title="Starter answers" aria-label="Starter answers">${ic('flow', 'sm')}<span class="hide-sm">Starter answers</span></button><button class="btn primary" id="addAns">${ic('plus', 'sm')} Add answer</button></div>
       <div class="card"><div id="faqEd">${loading()}</div></div>
       <div class="savebar"><span class="muted small grow" id="faqState">Changes are saved when you press Save</span><button class="btn primary" id="faqSave">${ic('check', 'sm')} Save answers</button></div>
     </div>
     <div data-panel="rules">
       <div class="explain">
         <div class="ex-rule"><span class="pill gray">${ic('zap')}When</span> message contains <b>“wholesale”</b><br><span class="pill">${ic('send')}Then</span> send price-list PDF + voice note</div>
         <div><h3>Custom rules</h3><p class="muted">For special cases the built-in assistant doesn't cover. Rules run <b>first</b>, top to bottom; the first one that matches wins.</p></div>
       </div>
       <div class="row" style="margin:4px 0 12px"><span class="grow muted small" id="rCount"></span><button class="btn primary" id="addR">${ic('plus', 'sm')} New rule</button></div>
       <div id="rlist">${loading()}</div><div id="rPager"></div>
     </div>
     <div data-panel="flow">${flowHtml()}</div>`,
  );
  const root = $('#view');
  const showTab = bindTabs(root, (id) => remember('automation', (automationTab = id)));
  showTab(automationTab);
  $$('[data-goto]', root).forEach((a) => (a.onclick = () => go(a.dataset.goto)));
  $('#testBot').onclick = botTester;
  $('#addR').onclick = () =>
    ruleModal({ trigger_type: 'contains', actions: [{ type: 'text', text: '' }], priority: 100, active: true });

  // ---- data ----
  let faq = [],
    rules = [],
    settings = {},
    setup = { done: {}, counts: {} };
  try {
    const [, f, r, st, su, pr] = await Promise.all([
      loadIntents(),
      api('faq'),
      api('rules'),
      api('settings'),
      api('setup'),
      api('products'),
    ]);
    faq = f.faq || [];
    rules = r.rules.sort((a, b) => (a.priority ?? 100) - (b.priority ?? 100) || a.id - b.id);
    settings = st.settings;
    setup = su;
    products = pr.products;
  } catch (e) {
    return fail(e);
  }

  workflowsPanel($('#wfRoot'));

  // ---- answers ----
  if (!faq.length)
    faq.push({ intent: 'delivery', text: '', voice: null }, { intent: 'payment', text: '', voice: null });
  const ed = answersEditor($('#faqEd'), faq, BUSINESS_Q);
  cleanupView = () => ed.stop();
  const countFaq = () => ($('#faqCount').textContent = faq.length ? `· ${faq.length}` : '');
  countFaq();
  $('#addAns').onclick = ed.add;
  $('#starterAns').onclick = () =>
    starterAnswers(faq, (n) => {
      ed.refresh();
      countFaq();
      $('#faqState').textContent = 'Starter answers added — read and edit each one, then press Save';
      toast(
        n
          ? `Added ${n} starter answers — edit them to match your business, then Save`
          : 'You already have these answers',
      );
    });
  $('#faqEd').addEventListener('input', () => {
    $('#faqState').textContent = 'You have unsaved changes';
    countFaq();
  });
  $('#faqSave').onclick = async () => {
    try {
      await api('faq_save', { body: { faq: faq.filter(answerFilled) } });
      $('#faqState').textContent = 'All answers saved';
      toast('Answers saved');
    } catch (e) {
      fail(e);
    }
  };

  // ---- rules ----
  $('#rCount').textContent = rules.length ? `${rules.length} rule${rules.length > 1 ? 's' : ''}` : '';
  let rpg = 1;
  const drawRules = () => {
    const PER = 10;
    pager($('#rPager'), {
      total: rules.length,
      page: rpg,
      per: PER,
      label: 'rules',
      onPage: (n) => {
        rpg = n;
        drawRules();
      },
    });
    $('#rlist').innerHTML = rules.length
      ? pageSlice(rules, rpg, PER)
          .map(
            (r, j) => `
      <div class="rule ${r.active ? '' : 'off'}">
        <span class="rule-n">${(rpg - 1) * PER + j + 1}</span>
        <div class="grow"><b>${esc(r.name || 'Rule')}</b> ${r.active ? '' : '<span class="pill gray">Off</span>'}
          <div class="when">${ic('zap', 'xs')} When ${esc(TRIGGERS[r.trigger_type].toLowerCase())}${r.trigger_value && r.trigger_type !== 'first_message' ? ` <b>“${esc(r.trigger_value)}”</b>` : ''}</div>
          <div class="then">${(r.actions || []).map((a) => `<span class="pill gray">${ic((ACTIONS[a.type] || ['zap'])[0])}${esc((ACTIONS[a.type] || [0, a.type])[1])}</span>`).join('')}</div></div>
        <div class="rule-act"><button class="btn sm" data-edit="${r.id}">${ic('edit', 'sm')}<span class="hide-sm">Edit</span></button>
        <button class="icon-btn sm" data-del="${r.id}" title="Delete">${ic('trash', 'sm')}</button></div>
      </div>`,
          )
          .join('')
      : `<div class="card empty"><div><div class="bubble-ico">${ic('zap', 'lg')}</div><h2>No custom rules — and that's fine</h2><p>The built-in assistant already answers prices, sizes, colours, delivery and more. Add a rule only for special cases, like sending your wholesale price list.</p></div></div>`;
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
  };
  drawRules();

  // ---- guide ----
  drawGuide({ settings, setup, faq: faq.filter(answerFilled), rules, showTab });
};

/** Step-by-step automation guide with live progress. */
function drawGuide({ settings, setup, faq, rules, showTab }) {
  const langs = String(settings.languages || 'en')
    .split(',')
    .map((x) => x.trim())
    .filter((x) => LANG[x]);
  const withAnswers = products.filter((p) => (p.answers || []).length).length;
  const withVoice = products.filter((p) => p.voice || (p.answers || []).some((a) => a.voice)).length;
  const steps = [
    {
      id: 'bot',
      icon: 'bot',
      title: 'Switch the bot on',
      why: 'Nothing is sent automatically while it is off. You can switch it off any time.',
      done: settings.bot_enabled === '1',
      status: settings.bot_enabled === '1' ? 'On' : 'Off',
      action: `<label class="switch" style="margin:0"><input type="checkbox" id="gBot" ${settings.bot_enabled === '1' ? 'checked' : ''}><span>Bot is on</span></label>`,
    },
    {
      id: 'lang',
      icon: 'globe',
      title: 'Choose your languages',
      why: 'The bot replies in the language each customer writes in.',
      done: true,
      status: langs.map((c) => LANG[c].native).join(' · '),
      action: `<button class="btn sm" data-set="languages">${ic('globe', 'sm')} Change languages</button>`,
    },
    {
      id: 'welcome',
      icon: 'chat',
      title: 'Write your welcome message',
      why: 'The first thing new customers see. Make it sound like you.',
      done: settings.welcome_enabled === '1' && Boolean(settings.welcome_text),
      status: settings.welcome_enabled === '1' ? 'On' : 'Off',
      preview: settings.welcome_text,
      action: `<button class="btn sm" data-set="messages">${ic('edit', 'sm')} Edit messages</button>`,
    },
    {
      id: 'products',
      icon: 'bag',
      title: 'Add your products',
      why: 'Name, price, photos and a short description. The bot finds a product even when it is misspelt.',
      done: products.length > 0,
      status: `${products.length} product${products.length === 1 ? '' : 's'}`,
      action: `<button class="btn sm" data-go="products">${ic('plus', 'sm')} Add products</button>`,
    },
    {
      id: 'panswers',
      icon: 'mic',
      title: 'Record product answers & voice notes',
      why: 'Open a product and add answers for price, colours, sizes… with your own recorded voice note. This is what makes the bot sound personal.',
      done: withAnswers > 0 || withVoice > 0,
      status: `${withAnswers} with answers · ${withVoice} with voice`,
      action: `<button class="btn sm" data-go="products">${ic('mic', 'sm')} Open products</button>`,
    },
    {
      id: 'faq',
      icon: 'chat',
      title: 'Answer common questions',
      why: 'Delivery, payment, returns, address, timings — asked every day.',
      done: faq.length > 0,
      status: `${faq.length} answer${faq.length === 1 ? '' : 's'}`,
      action: `<button class="btn sm" data-tab="answers">${ic('edit', 'sm')} Write answers</button>`,
    },
    {
      id: 'rules',
      icon: 'zap',
      title: 'Special rules',
      optional: true,
      why: 'Only if you need something special, like sending a PDF when someone says “wholesale”.',
      done: rules.length > 0,
      status: rules.length ? `${rules.length} rule${rules.length > 1 ? 's' : ''}` : 'None',
      action: `<button class="btn sm" data-tab="rules">${ic('zap', 'sm')} Rules</button>`,
    },
    {
      id: 'test',
      icon: 'bot',
      title: 'Test your bot',
      why: 'Chat with it like a customer — in any language. Nothing is sent to WhatsApp.',
      done: Boolean(setup.done.tested),
      status: setup.done.tested ? 'Tested' : 'Not yet',
      action: `<button class="btn sm primary" data-test>${ic('bot', 'sm')} Open test chat</button>`,
    },
    {
      id: 'live',
      icon: 'plug',
      title: 'Go live on WhatsApp',
      why: 'Connect your number — then real customers get these replies.',
      done: Boolean(meInfo.connected),
      status: meInfo.connected ? 'Connected' : 'Not connected',
      action: `<button class="btn sm" data-go="${meInfo.connected ? 'connect' : 'setup'}">${ic('plug', 'sm')} ${meInfo.connected ? 'Connection' : 'Setup guide'}</button>`,
    },
  ];
  const req = steps.filter((x) => !x.optional);
  const doneN = req.filter((x) => x.done).length;
  const next = steps.find((x) => !x.done && !x.optional);
  const pct = Math.round((doneN / req.length) * 100);
  $('#guide').innerHTML = `
    <div class="guide-top card">
      <div class="ring" style="--p:${pct}"><span>${doneN}/${req.length}</span></div>
      <div class="grow"><h3>${next ? 'Set up your assistant' : 'Your assistant is ready 🎉'}</h3>
        <p class="muted small">${next ? `Next: <b>${next.title}</b>` : 'Every step is done. Keep improving answers as customers ask new things.'}</p></div>
      ${next ? `<button class="btn primary" data-jump="${next.id}">${ic('flag', 'sm')} Continue</button>` : ''}
    </div>
    <ol class="stepper">${steps
      .map(
        (x, i) => `<li class="st ${x.done ? 'done' : ''} ${next && next.id === x.id ? 'current' : ''}" id="st-${x.id}">
          <span class="st-dot">${x.done ? ic('check', 'sm') : i + 1}</span>
          <div class="st-body">
            <div class="st-head"><b>${x.title}</b>${x.optional ? '<span class="pill gray">Optional</span>' : ''}<span class="st-status">${esc(x.status)}</span></div>
            <p>${x.why}</p>
            ${x.preview ? `<div class="st-preview">${wfmt(samplePlaceholders(x.preview.split(/\n---\n/)[0], settings))}</div>` : ''}
            <div class="st-actions">${x.action}</div>
          </div></li>`,
      )
      .join('')}</ol>`;
  const g = $('#guide');
  $$('[data-go]', g).forEach((b) => (b.onclick = () => go(b.dataset.go)));
  $$('[data-set]', g).forEach((b) => (b.onclick = () => openSettings(b.dataset.set)));
  $$('[data-tab]', g).forEach((b) => (b.onclick = () => showTab(b.dataset.tab)));
  $$('[data-test]', g).forEach((b) => (b.onclick = botTester));
  $$('[data-jump]', g).forEach(
    (b) =>
      (b.onclick = () => {
        const el = $('#st-' + b.dataset.jump);
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('flash');
        setTimeout(() => el.classList.remove('flash'), 1200);
      }),
  );
  const bot = $('#gBot', g);
  if (bot)
    bot.onchange = async () => {
      try {
        await api('settings_save', { body: { bot_enabled: bot.checked ? '1' : '0' } });
        toast(bot.checked ? 'Bot switched on' : 'Bot switched off');
        settings.bot_enabled = bot.checked ? '1' : '0';
        drawGuide({ settings, setup, faq, rules, showTab });
      } catch (e) {
        fail(e);
      }
    };
}

/** Show a saved text the way a customer would see it. */
function samplePlaceholders(t, settings) {
  const h = bizHour(); // the business's time of day, like the bot uses
  return String(t || '')
    .replace(/\{\{\s*greeting\s*\}\}/gi, h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening')
    .replace(/\{\{\s*name\s*\}\}/gi, 'Rahul')
    .replace(/\{\{\s*business\s*\}\}/gi, settings.business_name || 'your business');
}

function flowHtml() {
  const steps = [
    [
      'chat',
      'Understands the question',
      'Finds the product (even with typos) and what is asked — price, size, colour, stock, delivery, payment… in English, Malayalam, Manglish, Hindi, Hinglish and Arabic.',
    ],
    [
      'refresh',
      'Remembers the product',
      '“What colours?” after “saree price?” is answered about the saree. If unsure, it asks which product.',
    ],
    [
      'sparkle',
      'Answers like a person',
      'Shows “typing…”, waits a natural moment, varies its wording, greets by time of day, and replies in the customer’s language with your text or voice note.',
    ],
    ['bag', 'Product mentioned', 'Photo + details → video → voice note → brochure → Order / More / Agent buttons.'],
    ['headset', "Doesn't know?", 'Says it will check, and flags the chat under “Needs you” so you can answer.'],
    [
      'shield',
      'Always safe',
      'STOP/START opt-out, pauses when you take over, never spams, and is honest if asked “are you a bot?”.',
    ],
  ];
  return `<div class="card"><div class="card-head"><div class="ico">${ic('flow')}</div><div class="grow"><h3>What happens when a customer writes</h3><p class="muted small">Always on, after your custom rules.</p></div></div>
    <ol class="flow">${steps.map(([icon, b, t], i) => `<li class="flow-step"><span class="n">${i + 1}</span><div><b>${ic(icon, 'sm')} ${b}</b><span>${t}</span></div></li>`).join('')}</ol>
    <div class="note">${ic('info', 'sm')}<span>“Order now” marks the customer as a <b>hot lead</b>, tags the product, and hands the chat to you. Edit the bot's own texts in <a class="link" onclick="openSettings('messages')">Settings → Messages</a>.</span></div></div>`;
}

function ruleModal(rule) {
  const actions = JSON.parse(JSON.stringify(rule.actions || []));
  const voiceCtl = [];
  const s = modal({
    wide: true,
    title: rule.id ? 'Edit rule' : 'New rule',
    body: `<div class="rm-sec"><span class="rm-n">1</span><b>Name</b></div><label class="field" style="margin-top:6px"><span>Rule name</span><input id="rName" value="${esc(rule.name || '')}" placeholder="e.g. Price enquiry">${hint('Only for you, to recognise the rule.')}</label>
      <div class="rm-sec"><span class="rm-n">2</span><b>When the customer…</b></div>
      <div class="grid2">
        <label class="field"><span>Trigger</span><select id="rType">${Object.entries(TRIGGERS)
          .map(([k, v]) => `<option value="${k}" ${k === rule.trigger_type ? 'selected' : ''}>${v}</option>`)
          .join('')}</select>${hint('What the customer sends that starts this rule.')}</label>
        <label class="field" id="rValWrap"><span>Words / value</span><input id="rVal" value="${esc(rule.trigger_value || '')}" placeholder="price, rate, cost">${hint('Separate several words with commas. Typos and Malayalam joined words are handled.')}</label>
      </div>
      <div class="rm-sec"><span class="rm-n">3</span><b>Then the bot does this, in order</b></div>
      <div id="acts"></div>
      <div class="row wrap" style="margin-top:12px"><select id="newAct" style="width:auto;flex:1;min-width:200px">${Object.entries(
        ACTIONS,
      )
        .map(([k, [, t]]) => `<option value="${k}">${t}</option>`)
        .join('')}</select>
        <button class="btn" id="addAct">${ic('plus', 'sm')} Add step</button></div>
      <div class="rm-sec"><span class="rm-n">4</span><b>Options</b></div>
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
            f = `<textarea data-k="text" rows="3" placeholder="${a.type === 'handoff' ? 'Message before handing over (optional)' : 'Message text'}">${esc(a.text || '')}</textarea>${varBar('message')}`;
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

// ---------- starter answers: common questions for clinics and salons, to edit before saving ----------
const STARTERS = {
  clinic: {
    label: 'Clinic / physiotherapy',
    items: [
      [
        'how many sessions, number of sessions, how many days, how many visits, recovery time, how long treatment',
        'It depends on your condition — most patients need 6 to 10 sessions, 2–3 times a week. Your physiotherapist will tell you exactly after the first assessment.',
      ],
      [
        'how long is a session, session duration, session time, how long does a session take',
        'A session takes about 45 minutes. The first visit (assessment) takes 30–40 minutes.',
      ],
      [
        'prescription, referral, doctor letter, need a doctor',
        "You don't need a prescription — you can book directly. Please bring any reports or prescriptions you already have.",
      ],
      [
        'what to wear, what should i bring, what to bring, reports, x-ray, mri, scan',
        'Please wear loose, comfortable clothes and bring any X-ray, MRI or scan reports and prescriptions.',
      ],
      [
        'insurance, cashless, mediclaim, claim',
        'Yes, we give bills you can claim from your health insurance. Ask us if your insurer offers cashless treatment here.',
      ],
      [
        'cancel, reschedule, change appointment, postpone, change time',
        "No problem — tell us the new day and time here, at least 2 hours before your appointment, and we'll move it.",
      ],
      [
        'female, lady, woman therapist, female doctor, lady physio',
        'Yes, we have female physiotherapists. Just mention it when you book.',
      ],
      [
        'hurt, hurts, does it hurt, painful, is it painful',
        "Physiotherapy is usually comfortable. You may feel mild soreness after the first sessions — that's normal and settles quickly.",
      ],
    ],
  },
  salon: {
    label: 'Salon / spa',
    items: [
      [
        'walk in, walk-in, without appointment, without booking',
        'Walk-ins are welcome when a chair is free, but booking ahead guarantees your time.',
      ],
      [
        'how long, how much time, duration',
        "Most services take 30–60 minutes — we'll tell you the exact time when you book.",
      ],
      [
        'cancel, reschedule, change appointment, postpone, change time',
        "No problem — tell us the new day and time here, at least 2 hours before, and we'll move it.",
      ],
      [
        'which products, brand, products used',
        'We use professional, skin-friendly products. Ask us about a specific brand anytime.',
      ],
      [
        'bridal, wedding makeup, bride, party makeup',
        'Yes, we do bridal and party makeup — please book at least a week ahead.',
      ],
    ],
  },
};
function starterAnswers(faq, done) {
  const s = modal({
    title: 'Starter answers',
    body: `<p class="muted">Adds answers to questions customers often ask. They're written in general terms — <b>read and change each one to match your business</b>, then press Save. Nothing is sent until you save.</p>
      <div class="radio-cards" style="margin-top:12px">${Object.entries(STARTERS)
        .map(
          ([k, v], i) =>
            `<label class="radio-card"><input type="radio" name="starter" value="${k}" ${i === 0 ? 'checked' : ''}><span><b>${v.label}</b><small>${v.items.length} answers: ${esc(v.items.map((x) => x[0].split(',')[0]).join(', '))}</small></span></label>`,
        )
        .join('')}</div>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="starterAdd">${ic('plus', 'sm')} Add answers</button>`,
  });
  $('#starterAdd', s).onclick = () => {
    const set = STARTERS[$('[name=starter]:checked', s).value];
    const have = new Set(
      faq
        .filter((a) => a.intent === 'custom')
        .map((a) =>
          String(a.words || '')
            .split(',')[0]
            .trim()
            .toLowerCase(),
        ),
    );
    let n = 0;
    for (const [words, text] of set.items) {
      if (have.has(words.split(',')[0].trim().toLowerCase())) continue;
      faq.push({ intent: 'custom', words, text, voice: null });
      n++;
    }
    closeModal();
    done(n);
  };
}
