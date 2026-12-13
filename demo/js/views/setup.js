/* Setup guide: step by step from a fresh install to a live WhatsApp bot, with live progress. */
'use strict';

const META = {
  suite: 'https://business.facebook.com',
  security: 'https://business.facebook.com/settings/security',
  systemUsers: 'https://business.facebook.com/settings/system-users',
  apps: 'https://developers.facebook.com/apps',
  waManager: 'https://business.facebook.com/wa/manage/home/',
  templates: 'https://business.facebook.com/wa/manage/message-templates/',
  payment: 'https://business.facebook.com/billing_hub/payment_settings',
};
const ext = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text} ${ic('external', 'xs')}</a>`;

/**
 * The guide. `auto` steps are ticked by the app itself; the others are ticked by you ("Mark as done").
 * Each step: id, phase, title, why, how (list of instructions), actions.
 */
function setupSteps(d) {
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
        'Optionally set an <b>Assistant name</b> (e.g. Riya) and pick your <b>Time zone</b> on the same tab.',
        'Choose the languages you reply in under <b>Settings → Languages</b> — English, Malayalam, Manglish, Hindi, Arabic.',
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
        `Go to ${ext(META.security, 'Business settings → Security centre')} → <b>Business verification</b> → <b>Start verification</b>.`,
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
        '<b>Number already on the WhatsApp Business app and you want to keep the app?</b> Skip adding it here and use the one-click connect with coexistence (step 14).',
        'On the same page copy the <b>Phone number ID</b> and <b>WhatsApp Business Account ID</b>.',
        `Open ${ext(META.systemUsers, 'Business settings → Users → System users')} → <b>Add</b> → name it “CRM”, role <b>Admin</b>.`,
        '<b>Assign assets</b>: your app (Full control) and your WhatsApp account (Full control).',
        '<b>Generate token</b> → choose your app → expiry <b>Never</b> → tick <b>whatsapp_business_messaging</b> and <b>whatsapp_business_management</b> → copy the token.',
      ],
      actions: [{ label: 'Open System users', href: META.systemUsers }],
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
        'Running on your own computer? Start the CRM with the desktop launcher so it gets a public <b>https://</b> address, and use that address here.',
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
      title: 'Add your products',
      why: 'The bot answers product questions with the photo, price, details and your voice note.',
      how: [
        'Open <b>Products → Add product</b>.',
        'Add a photo, price, short description and the <b>keywords</b> customers type (English and Malayalam).',
        'Record a <b>voice note</b> about the product — it is sent automatically with the details.',
      ],
      actions: [{ label: 'Open Products', go: 'products' }],
    },
    {
      id: 'answers',
      phase: 4,
      auto: true,
      title: 'Add answers to common questions',
      why: 'Price and availability are answered automatically; add size, colours, delivery, payment and anything else customers ask.',
      how: [
        'In a product: <b>Answers to customer questions</b> → add Colours, Size, Material… (text and/or voice, in each of your languages).',
        'For the whole business: <b>Automation → Answers</b> → Delivery, Payment, Returns, Address, Timings.',
        '<b>Automation → Setup guide</b> walks you through the whole bot step by step.',
      ],
      actions: [{ label: 'Automation guide', go: 'rules', tab: 'guide' }],
    },
    {
      id: 'workflows',
      phase: 4,
      auto: true,
      title: 'Build your automation (workflows)',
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
      title: 'Show your WhatsApp catalog (optional)',
      why: 'Customers browse your products inside WhatsApp, see prices and send you a cart.',
      how: [
        `Create a catalog in ${ext('https://business.facebook.com/commerce', 'Commerce Manager')} and connect it to your number in WhatsApp Manager → <b>Catalog</b>.`,
        'Open <b>Products → WhatsApp Catalog</b> → <b>Find my catalog</b> → <b>Import products</b>.',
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
  5: ['Optional: keep the WhatsApp Business app (coexistence)', 'phone', 'Extras'],
};
let setupPhase = Number(recall('setup', 0)) || null; // phase shown in Setup (null = the one with the next step)

views.setup = async () => {
  $('#view').innerHTML = page('', loading(), true);
  let d;
  try {
    d = await api('setup');
  } catch (e) {
    return fail(e);
  }
  const steps = setupSteps(d);
  const required = steps.filter((s) => s.phase < 5 && s.id !== 'templates' && s.id !== 'catalog');
  const doneCount = required.filter((s) => d.done[s.id]).length;
  const pct = Math.round((doneCount / required.length) * 100);
  const next = steps.find((s) => !d.done[s.id] && s.phase < 5);

  const stepHtml = (s, n) => {
    const done = Boolean(d.done[s.id]);
    const buttons = s.actions
      .map((a, i) =>
        a.href
          ? `<a class="btn sm" href="${a.href}" target="_blank" rel="noopener">${ic('external', 'sm')} ${a.label}</a>`
          : `<button type="button" class="btn sm ${i === 0 && !done ? 'primary' : ''}" data-act="${s.id}:${i}">${a.copy ? ic('copy', 'sm') : ''} ${a.label}</button>`,
      )
      .join('');
    return `
      <details class="step ${done ? 'done' : ''}" ${s === next ? 'open' : ''} id="step-${s.id}">
        <summary>
          <span class="step-n">${done ? ic('check', 'sm') : n}</span>
          <span class="grow"><b>${s.title}</b><small>${s.why}</small></span>
          ${done ? '<span class="pill">Done</span>' : s.auto ? '<span class="pill gray">Checks itself</span>' : '<span class="pill amber">To do</span>'}
        </summary>
        <ol class="step-how">${s.how.map((h) => `<li>${h}</li>`).join('')}</ol>
        <div class="row wrap step-actions">${buttons}
          ${s.auto ? '' : `<label class="switch" style="margin:0 0 0 auto"><input type="checkbox" data-mark="${s.id}" ${d.done[s.id] ? 'checked' : ''}><span>Mark as done</span></label>`}
        </div>
      </details>`;
  };

  // number the steps once, across phases
  const numbers = {};
  steps.forEach((s, i) => (numbers[s.id] = i + 1));
  const phases = [...new Set(steps.map((s) => s.phase))];
  const phaseDone = (ph) =>
    steps.filter((s) => s.phase === ph).every((s) => d.done[s.id] || s.id === 'templates' || s.id === 'catalog');
  const showPhase = setupPhase && phases.includes(setupPhase) ? setupPhase : next ? next.phase : phases[0];
  $('#view').innerHTML = page(
    pageHead('Setup', 'From a fresh install to a live WhatsApp bot — one phase at a time.'),
    `<div class="card setup-progress">
        <div class="row"><div class="grow"><b>${doneCount} of ${required.length} steps done</b>
          <p class="muted small">${next ? `Next: ${next.title}` : 'All set — your WhatsApp bot is live 🎉'}</p></div><b class="pct">${pct}%</b></div>
        <div class="bar"><i style="width:${pct}%"></i></div>
        ${d.last_webhook_at ? `<p class="muted small" style="margin-top:8px">${ic('check', 'xs')} Last message from Meta: ${new Date(d.last_webhook_at).toLocaleString()}</p>` : ''}
      </div>
      <ol class="phase-stepper">${phases
        .map(
          (
            ph,
            i,
          ) => `<li><button type="button" class="ph ${ph === showPhase ? 'on' : ''} ${phaseDone(ph) ? 'done' : ''}" data-phase="${ph}">
            <span class="ph-dot">${phaseDone(ph) ? ic('check', 'sm') : i + 1}</span><span class="ph-name"><b>${PHASES[ph][2]}</b><small>${steps.filter((s) => s.phase === ph && d.done[s.id]).length}/${steps.filter((s) => s.phase === ph).length}</small></span></button></li>`,
        )
        .join('')}</ol>
      <h3 class="phase">${ic(PHASES[showPhase][1], 'sm')} ${PHASES[showPhase][0]}</h3>
      ${steps
        .filter((s) => s.phase === showPhase)
        .map((s) => stepHtml(s, numbers[s.id]))
        .join('')}
      <div class="row phase-nav">
        ${phases.indexOf(showPhase) > 0 ? `<button class="btn" data-phase="${phases[phases.indexOf(showPhase) - 1]}">${ic('left', 'sm')} ${PHASES[phases[phases.indexOf(showPhase) - 1]][2]}</button>` : '<span></span>'}
        ${phases.indexOf(showPhase) < phases.length - 1 ? `<button class="btn primary" data-phase="${phases[phases.indexOf(showPhase) + 1]}">${PHASES[phases[phases.indexOf(showPhase) + 1]][2]} ${ic('right', 'sm')}</button>` : ''}
      </div>
      <div class="note" style="margin-top:22px">${ic('shield', 'sm')}<span>This CRM uses only Meta’s official WhatsApp Business Platform. It never logs in to WhatsApp Web or uses unofficial tools, follows the 24-hour rule and opt-outs, and limits bot messages — so your number stays in good standing.</span></div>`,
    true,
  );
  $$('[data-phase]').forEach(
    (b) =>
      (b.onclick = () => {
        setupPhase = Number(b.dataset.phase);
        remember('setup', setupPhase);
        views.setup();
      }),
  );

  $$('[data-act]').forEach((b) => {
    b.onclick = () => {
      const [id, i] = b.dataset.act.split(':');
      const a = steps.find((s) => s.id === id).actions[Number(i)];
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
  $$('[data-mark]').forEach((c) => {
    c.onchange = async () => {
      try {
        await api('setup_mark', { body: { step: c.dataset.mark, done: c.checked } });
        views.setup();
      } catch (e) {
        fail(e);
      }
    };
  });
};
