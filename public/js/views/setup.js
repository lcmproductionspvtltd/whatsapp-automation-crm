// Setup guide: step by step from a fresh install to a live WhatsApp bot, with live progress.
'use strict';

// Meta's pages (the settings page is the current one; the steps say where to click from there)
const META = {
  suite: 'https://business.facebook.com',
  settings: 'https://business.facebook.com/latest/settings',
  apps: 'https://developers.facebook.com/apps',
  waManager: 'https://business.facebook.com/wa/manage/home/',
  templates: 'https://business.facebook.com/wa/manage/message-templates/',
  commerce: 'https://business.facebook.com/commerce',
};
const ext = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text} ${ic('external', 'xs')}</a>`;

/**
 * The guide. `auto` steps are ticked by the app itself; the others are ticked by you ("Mark as done").
 * `optional` steps don't count towards finishing. Each step: id, phase, title, why, how, actions.
 */
function setupSteps(d) {
  const type = d.business_type || 'shop';
  const things = { shop: 'products', services: 'services', both: 'products and services' }[type];
  const menu = { shop: 'Products', services: 'Services', both: 'Catalog' }[type];
  return [
    // ---------- 1. Your CRM ----------
    {
      id: 'password',
      phase: 1,
      auto: true,
      title: 'Secure your login',
      why: 'The default admin password is public. Use your own.',
      how: [
        'Open <b>Settings</b> → <b>Account</b> → <b>Change password</b>.',
        'Use at least 8 characters with letters and numbers. Keep it private.',
      ],
      actions: [{ label: 'Change password', settings: 'account' }],
    },
    {
      id: 'business',
      phase: 1,
      auto: true,
      title: 'Add your business details',
      why: 'Your business name is used in greetings: “Welcome to <i>Your Shop</i>”.',
      how: [
        'Open <b>Settings</b> → <b>General</b> → <b>Business name</b>.',
        'On the same tab choose <b>What does your business offer?</b> — products, services &amp; appointments, or both — and your <b>Time zone</b>. Optionally give the assistant a name (e.g. Riya).',
        'Choose the languages you reply in under <b>Settings → Languages</b> — 11 to pick from, including English, Malayalam, Manglish, Hindi, Tamil and Arabic.',
      ],
      actions: [
        { label: 'Business details', settings: 'general' },
        { label: 'Languages', settings: 'languages' },
      ],
    },

    // ---------- 2. Meta Business Suite ----------
    {
      id: 'portfolio',
      phase: 2,
      title: 'Create and verify your Meta business portfolio',
      why: 'WhatsApp’s official API belongs to a Meta business portfolio. Verification raises your sending limits and is needed for some features.',
      how: [
        `Open ${ext(META.suite, 'Meta Business Suite')} and log in with your Facebook account.`,
        'If you have no business yet: <b>Create a business portfolio</b> → enter your business name, your name and work email.',
        `Open ${ext(META.settings, 'Business settings')} → <b>Security centre</b> → <b>Business verification</b> → <b>Start verification</b>.`,
        'Enter your legal business name, address, phone and website exactly as on your documents, then upload a proof (e.g. GST certificate, certificate of incorporation, utility bill).',
        'Verification usually takes 1–3 working days. You can continue with the next steps meanwhile.',
      ],
      actions: [{ label: 'Open Meta Business Suite', href: META.suite }],
    },
    {
      id: 'meta_app',
      phase: 2,
      title: 'Create a Meta app with WhatsApp',
      why: 'The app is what connects this CRM to WhatsApp.',
      how: [
        `Open ${ext(META.apps, 'Meta for Developers → My Apps')} → <b>Create app</b>.`,
        'Choose the use case <b>Connect with customers through WhatsApp</b> (or type <b>Business</b> → add the <b>WhatsApp</b> product).',
        'Select your business portfolio from step 3 and finish.',
        'Open <b>App settings → Basic</b>: add a <b>Privacy policy URL</b> (your website’s privacy page) and copy the <b>App secret</b> — you will paste it in Connect.',
      ],
      actions: [{ label: 'Open Meta for Developers', href: META.apps }],
    },
    {
      id: 'token',
      phase: 2,
      title: 'Add your number and create a permanent token',
      why: 'The token lets the CRM send messages for you. The test token on the API page expires after 24 hours, so make a permanent one.',
      how: [
        'In your app: <b>WhatsApp → API Setup</b> → <b>Add phone number</b>. Enter your business display name, then verify the number with the SMS or call code.',
        '<b>Number already on the WhatsApp Business app and you want to keep the app?</b> Skip adding it here and use one-click connect on the <b>Connect</b> page (“I already use this number in the WhatsApp Business app”) — the owner sets it up under <b>Extras</b>.',
        'On the same page copy the <b>Phone number ID</b> and <b>WhatsApp Business Account ID</b>.',
        `Open ${ext(META.settings, 'Business settings')} → <b>Users</b> → <b>System users</b> → <b>Add</b> → name it “CRM”, role <b>Admin</b>.`,
        '<b>Assign assets</b>: your app (Full control) and your WhatsApp account (Full control).',
        '<b>Generate token</b> → choose your app → expiry <b>Never</b> → tick <b>whatsapp_business_messaging</b> and <b>whatsapp_business_management</b> → copy the token.',
      ],
      actions: [{ label: 'Open Business settings', href: META.settings }],
    },

    // ---------- 3. Connect ----------
    {
      id: 'connected',
      phase: 3,
      auto: true,
      title: 'Connect your number to this CRM',
      why: 'Paste the four values from Meta; the CRM checks them with WhatsApp right away.',
      how: [
        'Open <b>Connect</b> and paste <b>Phone number ID</b>, <b>WhatsApp Business Account ID</b>, the <b>permanent token</b> and the <b>App secret</b>.',
        'Click <b>Connect my WhatsApp number</b>. You will see your number and its quality rating.',
      ],
      actions: [{ label: 'Open Connect', go: 'connect' }],
    },
    {
      id: 'webhook',
      phase: 3,
      auto: true,
      title: 'Tell Meta where to send messages (webhook)',
      why: 'Without this, customer messages never reach the CRM.',
      how: [
        'In your app: <b>WhatsApp → Configuration → Webhook → Edit</b>.',
        `Callback URL: <code>${esc(d.webhook_url)}</code>`,
        `Verify token: <code>${esc(d.verify_token)}</code>`,
        'Click <b>Verify and save</b>, then under <b>Webhook fields</b> press <b>Subscribe</b> next to <b>messages</b>.',
        'Running on your own computer? Start it with the launcher (<b>Setup.command</b> / <b>Setup-Windows.bat</b>): it gets a public <b>https://</b> address — use that here once. It changes on every start, and the app tells Meta the new one by itself (see <b>Connect</b>).',
        'Send “hi” to your business number from another phone — this step turns green when the first message arrives.',
      ],
      actions: [
        { label: 'Copy callback URL', copy: d.webhook_url },
        { label: 'Copy verify token', copy: d.verify_token },
      ],
    },
    {
      id: 'go_live',
      phase: 3,
      title: 'Add a payment method and go live',
      why: 'Meta charges per conversation it bills. Without a payment method, and while the app is in development mode, you can only message test numbers.',
      how: [
        `Open ${ext(META.waManager, 'WhatsApp Manager')} → <b>Settings</b> → <b>Payment settings</b> → add a card or other payment method.`,
        'In your Meta app, switch <b>App mode</b> from <b>Development</b> to <b>Live</b> (top of the app dashboard).',
        'Check your number’s <b>display name</b> is approved in WhatsApp Manager → Phone numbers.',
      ],
      actions: [{ label: 'Open WhatsApp Manager', href: META.waManager }],
    },

    // ---------- 4. Teach the bot ----------
    {
      id: 'products',
      phase: 4,
      auto: true,
      title: `Add your ${things}`,
      why: 'The bot answers questions with the photo, price or fee, details and your voice note.',
      how: [
        `Open <b>${menu}</b> → <b>Add</b>.${type === 'both' ? ' Mark each one as a <b>Product</b> (customers order it) or a <b>Service</b> (customers book a time).' : ''}`,
        'Add a photo, price, short description and the <b>keywords</b> customers type, in your languages.',
        'Record a <b>voice note</b> about it — it is sent automatically with the details.',
      ],
      actions: [{ label: `Open ${menu}`, go: 'products' }],
    },
    ...(type !== 'shop'
      ? [
          {
            id: 'appointments',
            phase: 4,
            auto: true,
            optional: true,
            title: 'Set your opening hours for appointments (optional)',
            why: 'The bot only offers free times inside your opening hours, so customers never book a closed day or a full slot.',
            how: [
              'Open <b>Appointments</b> → <b>Opening hours</b>.',
              'Set the days and times you are open, how long one appointment takes and how many people fit in one slot.',
              'Choose whether bookings are confirmed automatically or by your team.',
            ],
            actions: [{ label: 'Open Appointments', go: 'appointments' }],
          },
        ]
      : []),
    {
      id: 'answers',
      phase: 4,
      auto: true,
      title: 'Add answers to common questions',
      why: 'Price and availability are answered automatically; add size, colours, delivery, payment and anything else customers ask.',
      how: [
        'In a product: <b>Answers to customer questions</b> → add Colours, Size, Material… (text and/or voice, in each of your languages).',
        'For the whole business: <b>Automation → Answers</b> → Delivery, Payment, Returns, Address, Timings — or press <b>Starter answers</b> for ready ones for your kind of business.',
        '<b>Automation → Guide</b> walks you through the whole bot step by step.',
      ],
      actions: [{ label: 'Automation guide', go: 'rules', tab: 'guide' }],
    },
    {
      id: 'workflows',
      phase: 4,
      auto: true,
      optional: true,
      title: 'Build your automation — workflows (optional)',
      why: 'Follow-ups, appointment reminders, review requests, order alerts and team alerts — made for your type of business in one minute.',
      how: [
        'Open <b>Automation → Workflows → Build for my business</b>.',
        'Choose your type of business (shop, online store, clinic, salon, restaurant, coaching, real estate…) and what should happen automatically.',
        'Read each workflow, change the words to yours, press <b>Test</b>, and switch it on.',
      ],
      actions: [{ label: 'Open Workflows', go: 'rules', tab: 'workflows' }],
    },
    {
      id: 'tested',
      phase: 4,
      auto: true,
      title: 'Test your bot',
      why: 'Chat as a customer and see exactly what the bot replies — nothing is sent.',
      how: [
        'Open <b>Automation</b> → <b>Test your bot</b>.',
        'Try: “hi”, “saree price?”, “ഡെലിവറി എത്ര ദിവസം?”, “delivery eppo kittum”, “कितने का है?”, “بكم السعر؟”.',
      ],
      actions: [{ label: 'Test your bot', tester: true }],
    },
    {
      id: 'templates',
      phase: 4,
      optional: true,
      title: 'Create message templates (optional)',
      why: 'WhatsApp lets you start a chat, or reply after 24 hours, only with a template Meta approved.',
      how: [
        `Open ${ext(META.templates, 'WhatsApp Manager → Message templates')} → <b>Create template</b>.`,
        'Pick <b>Utility</b> for order updates or <b>Marketing</b> for offers. Add {{1}} where the customer name goes.',
        'Approval usually takes minutes. Approved templates appear in <b>Templates</b> here.',
      ],
      actions: [{ label: 'Open Templates', go: 'templates' }],
    },
    {
      id: 'catalog',
      phase: 4,
      auto: true,
      optional: true,
      title: 'Show your WhatsApp catalog (optional)',
      why: 'Customers browse your products inside WhatsApp, see prices and send you a cart.',
      how: [
        `Create a catalog in ${ext(META.commerce, 'Commerce Manager')} and connect it to your number in WhatsApp Manager → <b>Catalog</b>.`,
        `Open <b>${menu} → WhatsApp Catalog</b> → <b>Find my catalog</b> → <b>Import products</b>.`,
        'Choose whether the bot sends the native catalog item, and switch on the cart.',
      ],
      actions: [{ label: 'WhatsApp Catalog', go: 'products', productsTab: 'catalog' }],
    },

    // ---------- 5. Owner: one-click connect & coexistence ----------
    ...(d.owner
      ? [
          {
            id: 'tech_provider',
            phase: 5,
            optional: true,
            title: 'Become a Meta Tech Provider (for one-click connect)',
            why: 'Needed to keep using the WhatsApp Business app on the same number (coexistence), and to let client businesses connect with one click.',
            how: [
              'Your business portfolio must be <b>verified</b> (step 3).',
              'In your Meta app open <b>App Review → Permissions and features</b> and request <b>Advanced access</b> for <b>whatsapp_business_management</b> and <b>whatsapp_business_messaging</b>.',
              'Until it is approved, only people with a role on your app (admins, developers, testers) can use one-click connect.',
            ],
            actions: [{ label: 'Open Meta for Developers', href: META.apps }],
          },
          {
            id: 'platform',
            phase: 5,
            auto: true,
            optional: true,
            title: 'Set up one-click connect & coexistence',
            why: 'Adds “Connect in one click” to the Connect page, including “I already use this number in the WhatsApp Business app”.',
            how: [
              'In your app: <b>Facebook Login for Business → Configurations → Create configuration</b> → login variation <b>Embedded Signup</b> → choose WhatsApp Cloud API and the two permissions → copy the <b>Configuration ID</b>.',
              'In <b>App settings → Basic</b> add your CRM domain to <b>App domains</b>; under Facebook Login for Business → Settings add it to <b>Allowed domains for the JavaScript SDK</b> (https only).',
              'Webhook (WhatsApp → Configuration): use the URL and verify token from <b>Accounts → Meta app</b> and subscribe to <b>messages, smb_message_echoes, history, smb_app_state_sync, account_update</b>.',
              'Open <b>Accounts → Meta app</b> here and paste the App ID, Configuration ID and App secret.',
              'Then <b>Connect → I already use this number in the WhatsApp Business app</b>: log in, enter the number and confirm on your phone. Keep opening the Business app at least once every 13 days.',
            ],
            actions: [{ label: 'Open Accounts', go: 'accounts' }],
          },
        ]
      : []),
  ];
}

const PHASES = {
  1: ['Your CRM', 'user', 'CRM'],
  2: ['Meta Business Suite', 'shield', 'Meta'],
  3: ['Connect WhatsApp', 'plug', 'Connect'],
  4: ['Teach the bot', 'bot', 'Bot'],
  5: ['Keep the WhatsApp Business app (coexistence)', 'phone', 'Extras'],
};
// Where you are in the wizard: a step id, 'finish', or null (= the next step still to do)
let setupAt = recall('setupStep', null);
const setupGo = (at) => {
  setupAt = at;
  remember('setupStep', at);
  views.setup().then(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
};
const plural = (k, one, many) => `${k} ${k === 1 ? one : many}`;

views.setup = async () => {
  $('#view').innerHTML = page('', loading(), true);
  let d;
  try {
    d = await api('setup');
  } catch (e) {
    return fail(e);
  }
  const steps = setupSteps(d);
  const required = steps.filter((s) => !s.optional);
  const isDone = (s) => Boolean(d.done[s.id]);
  const doneCount = required.filter(isDone).length;
  const pct = Math.round((doneCount / required.length) * 100);
  const next = required.find((s) => !isDone(s)); // the next step that still has to be done
  const finished = !next;

  // which screen: a step, or the finish screen
  let at = setupAt;
  if (at !== 'finish' && !steps.some((s) => s.id === at)) at = finished ? 'finish' : next.id;
  const idx = steps.findIndex((s) => s.id === at);
  const cur = steps[idx];

  // ---------- the step bar: every step as a numbered dot, grouped by phase ----------
  const phases = [...new Set(steps.map((s) => s.phase))];
  const bar = `<nav class="wiz-bar" aria-label="Setup steps">${phases
    .map(
      (ph) => `<div class="wiz-group ${cur && cur.phase === ph ? 'on' : ''}">
        <small>${ic(PHASES[ph][1], 'xs')} ${PHASES[ph][2]}</small>
        <div class="wiz-dots">${steps
          .filter((s) => s.phase === ph)
          .map((s) => {
            const n = steps.indexOf(s) + 1;
            const cls = [isDone(s) ? 'done' : '', s === cur ? 'on' : '', s.optional ? 'opt' : ''].join(' ');
            return `<button type="button" class="wiz-dot ${cls}" data-step="${s.id}" title="${n}. ${esc(s.title.replace(/<[^>]+>/g, ''))}${isDone(s) ? ' — done' : s.optional ? ' — optional' : ''}" aria-label="Step ${n}: ${esc(s.title)}" ${s === cur ? 'aria-current="step"' : ''}>${isDone(s) ? ic('check', 'xs') : n}</button>`;
          })
          .join('')}</div></div>`,
    )
    .join('')}
    <div class="wiz-group ${at === 'finish' ? 'on' : ''}"><small>${ic('check', 'xs')} Finish</small>
      <div class="wiz-dots"><button type="button" class="wiz-dot fin ${finished ? 'done' : ''} ${at === 'finish' ? 'on' : ''}" data-step="finish" title="Finish">${ic('check', 'xs')}</button></div></div>
  </nav>`;

  const progress = `<div class="wiz-progress">
      <div class="row"><b class="grow">${finished ? 'All required steps done' : `${doneCount} of ${required.length} required steps done`}</b><b class="pct">${pct}%</b></div>
      <div class="bar"><i style="width:${pct}%"></i></div>
      ${d.last_webhook_at ? `<p class="muted small" style="margin-top:6px">${ic('check', 'xs')} Last message from Meta: ${fmtWhen(d.last_webhook_at)}</p>` : ''}
    </div>`;

  let body;
  if (at === 'finish') {
    // ---------- finish screen ----------
    const left = required.filter((s) => !isDone(s));
    const extras = steps.filter((s) => s.optional);
    const things = { services: ['service', 'services'], both: ['item', 'items'] }[d.business_type] || [
      'product',
      'products',
    ];
    const row = (s) =>
      `<li class="${isDone(s) ? 'done' : ''}"><span class="fin-ic">${isDone(s) ? ic('check', 'xs') : steps.indexOf(s) + 1}</span>
        <button type="button" class="link" data-step="${s.id}">${s.title}</button>${isDone(s) ? '' : s.optional ? '<span class="pill gray">Optional</span>' : '<span class="pill amber">To do</span>'}</li>`;
    body = finished
      ? `<div class="card wiz-card wiz-finish">
          <div class="fin-badge">🎉</div>
          <h2>Setup complete — your WhatsApp bot is live</h2>
          <p class="muted">${[
            d.display_phone ? `Connected to <b>${esc(d.display_phone)}</b>` : 'WhatsApp connected',
            plural(d.counts.products, ...things),
            plural(d.counts.answers, 'answer', 'answers'),
            d.counts.workflows ? plural(d.counts.workflows, 'workflow on', 'workflows on') : '',
          ]
            .filter(Boolean)
            .join(' · ')}</p>
          <div class="row wrap fin-go">
            <button class="btn primary" data-goto="inbox">${ic('chat', 'sm')} Open Inbox</button>
            <button class="btn" data-goto="tester">${ic('play', 'sm')} Test your bot</button>
            <button class="btn" data-goto="workflows">${ic('flow', 'sm')} Workflows</button>
          </div>
          <h4>Your steps</h4><ol class="fin-list">${required.map(row).join('')}</ol>
          ${extras.length ? `<h4>Optional extras</h4><ol class="fin-list">${extras.map(row).join('')}</ol>` : ''}
        </div>`
      : `<div class="card wiz-card wiz-finish">
          <div class="fin-badge todo">${ic('list')}</div>
          <h2>Almost there — ${plural(left.length, 'step', 'steps')} left</h2>
          <p class="muted">Finish ${left.length === 1 ? 'this step' : 'these steps'} and your bot goes live. Click one to open it.</p>
          <ol class="fin-list">${left.map(row).join('')}</ol>
          <div class="row wrap fin-go"><button class="btn primary" data-step="${next.id}">${ic('right', 'sm')} Continue with step ${steps.indexOf(next) + 1}</button></div>
        </div>`;
    body += `<div class="row wiz-nav static"><button class="btn" data-step="${steps[steps.length - 1].id}">${ic('left', 'sm')} Back</button><span></span></div>`;
  } else {
    // ---------- one step ----------
    const done = isDone(cur);
    const n = idx + 1;
    const buttons = cur.actions
      .map((a, i) =>
        a.href
          ? `<a class="btn" href="${a.href}" target="_blank" rel="noopener">${ic('external', 'sm')} ${a.label}</a>`
          : `<button type="button" class="btn ${i === 0 && !done ? 'primary' : ''}" data-act="${i}">${a.copy ? ic('copy', 'sm') + ' ' : ''}${a.label}</button>`,
      )
      .join('');
    const status = done
      ? `<span class="pill">${ic('check', 'xs')} Done</span>`
      : cur.auto
        ? `<span class="pill gray">Ticks itself when done</span>`
        : cur.optional
          ? '<span class="pill gray">Optional</span>'
          : '<span class="pill amber">To do</span>';
    const prev = steps[idx - 1];
    const after = steps[idx + 1];
    const nextTarget = after ? after.id : 'finish';
    const nextLabel = after ? `Next` : 'Finish';
    // a step you tick yourself: "Done — next" ticks it and moves on
    const manualOpen = !cur.auto && !done;
    body = `<div class="card wiz-card" id="step-${cur.id}">
        <div class="wiz-head">
          <span class="wiz-n ${done ? 'done' : ''}">${done ? ic('check') : n}</span>
          <div class="grow"><small class="muted">Step ${n} of ${steps.length} · ${PHASES[cur.phase][0]}${cur.optional ? ' · optional' : ''}</small>
            <h2>${cur.title}</h2></div>
          ${status}
        </div>
        <p class="wiz-why">${cur.why}</p>
        <ol class="wiz-how">${cur.how.map((h, i) => `<li><span class="wiz-k">${i + 1}</span><div>${h}</div></li>`).join('')}</ol>
        <div class="row wrap wiz-actions">${buttons}</div>
        ${
          cur.auto
            ? done
              ? ''
              : `<p class="muted small wiz-hint">${ic('info', 'xs')} This step turns green by itself once it's done — come back any time.</p>`
            : `<label class="switch wiz-mark"><input type="checkbox" data-mark="${cur.id}" ${done ? 'checked' : ''}><span>I've done this step</span></label>`
        }
      </div>
      <div class="row wiz-nav">
        ${prev ? `<button class="btn" data-step="${prev.id}">${ic('left', 'sm')} Back</button>` : '<span></span>'}
        <span class="grow"></span>
        ${cur.optional && !done ? `<button class="btn" data-step="${nextTarget}">Skip</button>` : ''}
        ${
          manualOpen
            ? `<button class="btn primary" id="wizDoneNext" data-to="${nextTarget}">${ic('check', 'sm')} Done — ${after ? 'next' : 'finish'}</button>`
            : `<button class="btn primary" data-step="${nextTarget}">${after ? '' : ic('check', 'sm') + ' '}${nextLabel} ${after ? ic('right', 'sm') : ''}</button>`
        }
      </div>`;
  }

  // ---------- phone header: progress ring + a step strip that fits the screen ----------
  const R = 22;
  const C = 2 * Math.PI * R;
  const label = at === 'finish' ? (finished ? 'All done' : 'Finish') : `Step ${idx + 1} of ${steps.length}`;
  const sub = at === 'finish' ? 'Setup' : PHASES[cur.phase][0];
  const mini = `<div class="wiz-mini">
      <div class="wiz-ring" aria-label="${pct}% done">
        <svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="${R}" class="trk"/><circle cx="26" cy="26" r="${R}" class="val" stroke-dasharray="${C}" stroke-dashoffset="${C - (C * pct) / 100}"/></svg>
        <b>${pct}<small>%</small></b>
      </div>
      <div class="grow"><b>${label}</b><span>${sub}</span><small>${finished ? 'Every required step is done' : `${doneCount} of ${required.length} required steps done`}</small></div>
    </div>
    <div class="wiz-seg" role="list">${steps
      .map(
        (s, i) =>
          `<button type="button" role="listitem" data-step="${s.id}" class="${[isDone(s) ? 'done' : '', s === cur ? 'on' : '', s.optional ? 'opt' : '', i && s.phase !== steps[i - 1].phase ? 'gap' : ''].join(' ')}" aria-label="Step ${i + 1}${isDone(s) ? ', done' : ''}"></button>`,
      )
      .join(
        '',
      )}<button type="button" data-step="finish" class="fin gap ${finished ? 'done' : ''} ${at === 'finish' ? 'on' : ''}" aria-label="Finish"></button></div>`;

  $('#view').innerHTML = page(
    pageHead('Setup', 'From a fresh install to a live WhatsApp bot, one step at a time.'),
    `${mini}${progress}${bar}${body}
      <div class="note" style="margin-top:22px">${ic('shield', 'sm')}<span>This CRM uses only Meta’s official WhatsApp Business Platform. It never logs in to WhatsApp Web or uses unofficial tools, follows the 24-hour rule and opt-outs, and limits bot messages — so your number stays in good standing.</span></div>`,
    true,
  );
  $('.wiz-dot.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });

  $$('[data-step]').forEach((b) => (b.onclick = () => setupGo(b.dataset.step)));
  $$('[data-goto]').forEach(
    (b) =>
      (b.onclick = () => {
        const g = b.dataset.goto;
        if (g === 'tester') return botTester();
        if (g === 'workflows') {
          automationTab = 'workflows';
          return go('rules');
        }
        go(g);
      }),
  );
  $$('[data-act]').forEach((b) => {
    b.onclick = () => {
      const a = cur.actions[Number(b.dataset.act)];
      if (a.settings) return openSettings(a.settings);
      if (a.tab) automationTab = a.tab;
      if (a.productsTab) productsTab = a.productsTab;
      if (a.go) go(a.go);
      else if (a.tester) botTester();
      else if (a.copy)
        navigator.clipboard?.writeText(a.copy).then(
          () => toast('Copied'),
          () => toast(a.copy),
        );
    };
  });
  const mark = async (id, on) => api('setup_mark', { body: { step: id, done: on } });
  $$('[data-mark]').forEach((c) => {
    c.onchange = async () => {
      try {
        await mark(c.dataset.mark, c.checked);
        views.setup();
      } catch (e) {
        fail(e);
      }
    };
  });
  const dn = $('#wizDoneNext');
  if (dn)
    dn.onclick = async () => {
      dn.disabled = true;
      try {
        await mark(cur.id, true);
        setupGo(dn.dataset.to);
      } catch (e) {
        dn.disabled = false;
        fail(e);
      }
    };
};

// ← → move between steps on the Setup page (not while typing)
document.addEventListener('keydown', (e) => {
  if (current !== 'setup' || e.altKey || e.ctrlKey || e.metaKey || $('#modal:not(.hidden)')) return;
  if (/input|textarea|select/i.test(document.activeElement?.tagName || '')) return;
  const go =
    e.key === 'ArrowRight' ? $('.wiz-nav .btn.primary') : e.key === 'ArrowLeft' ? $('.wiz-nav [data-step]') : null;
  if (go && (e.key === 'ArrowRight' ? go.dataset.step || go.dataset.to : go.textContent.includes('Back'))) {
    e.preventDefault();
    if (go.id === 'wizDoneNext')
      setupGo(go.dataset.to); // keys only move; ticking stays a click
    else go.click();
  }
});
