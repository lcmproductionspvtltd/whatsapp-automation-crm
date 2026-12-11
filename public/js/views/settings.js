/* Settings, in tabs: General · Messages · Languages · Human touch · Safety · Account. */
'use strict';

let settingsTab = 'general';
const SETTINGS_TABS = [
  ['general', 'sliders', 'General'],
  ['messages', 'chat', 'Messages'],
  ['languages', 'globe', 'Languages'],
  ['human', 'sparkle', 'Human touch'],
  ['safety', 'shield', 'Safety'],
  ['account', 'lock', 'Account'],
];

/** Open Settings on a given tab (used by the guides). */
function openSettings(tab) {
  settingsTab = tab;
  if (current === 'options') views.options();
  else go('options');
}

views.options = async () => {
  $('#view').innerHTML = page('', loading(), true);
  let r;
  try {
    r = await api('settings');
  } catch (e) {
    return fail(e);
  }
  const s = r.settings;
  const H = SETTING_HINTS;
  let langs = String(s.languages || 'en')
    .split(',')
    .map((x) => x.trim())
    .filter((x) => LANG[x]);
  if (!langs.length) langs = ['en'];

  const text = (k, label, ph = '') =>
    `<label class="field"><span>${label}</span><input name="${k}" value="${esc(s[k] ?? '')}" placeholder="${esc(ph)}">${hint(H[k])}</label>`;
  const num = (k, label, unit) =>
    `<label class="field"><span>${label}</span><div class="unit-input"><input name="${k}" type="number" min="0" value="${esc(s[k] ?? '')}"><em>${unit}</em></div>${hint(H[k])}</label>`;
  const sw = (k, label) =>
    `<label class="switch"><input type="checkbox" name="${k}" ${s[k] === '1' ? 'checked' : ''}><span>${label}${H[k] ? `<small>${H[k]}</small>` : ''}</span></label>`;
  const lf = (k, label, rows = 3, input = false) => langField(k, label, s, { rows, input, langs, hintText: H[k] });
  const section = (icon, title, sub, body) =>
    `<div class="card"><div class="card-head"><div class="ico">${ic(icon)}</div><div class="grow"><h3>${title}</h3>${sub ? `<p class="muted small">${sub}</p>` : ''}</div></div>${body}</div>`;

  const langCards = LANGS.map(
    (l) => `<label class="lang-card ${langs.includes(l.code) ? 'on' : ''}">
      <input type="checkbox" data-lang="${l.code}" ${langs.includes(l.code) ? 'checked' : ''}>
      <span class="lc-check">${ic('check', 'sm')}</span>
      <span class="lc-body"><b>${l.native}</b><small>${l.desc}</small>
      <span class="lc-sample"><bdi ${langAttrs(l.code)}>${l.sample}</bdi></span></span></label>`,
  ).join('');
  const modeCard = (v, title, sub) =>
    `<label class="radio-card"><input type="radio" name="reply_mode" value="${v}" ${(s.reply_language === 'auto' ? 'auto' : 'fixed') === v ? 'checked' : ''}><span><b>${title}</b><small>${sub}</small></span></label>`;

  $('#view').innerHTML = page(
    pageHead('Settings', `How your bot talks to customers · signed in as <b>${esc(me.username)}</b>`),
    `${tabBar(SETTINGS_TABS, settingsTab)}
    <form id="sForm" novalidate>
      <div data-panel="general"><div class="grid-cards">
        ${section(
          'sliders',
          'Your business',
          'The basics customers see.',
          `${text('business_name', 'Business name', 'e.g. Kerala Silks')}
           <div class="grid2">${text('persona_name', 'Assistant name', 'e.g. Riya')}
             <label class="field"><span>Time zone</span>${tzSelect('timezone', s.timezone || 'Asia/Kolkata')}${hint(H.timezone)}</label></div>`,
        )}
        ${section(
          'bot',
          'Automatic replies',
          'Switch the whole bot on or off.',
          `${sw('bot_enabled', 'Bot is on')}
           <div class="note">${ic('info', 'sm')}<span>Set up what the bot says under <a class="link" data-goto="rules">Automation</a> — step-by-step guide included.</span></div>`,
        )}
      </div></div>

      <div data-panel="messages"><div class="grid-cards">
        ${section(
          'chat',
          'Welcome message',
          'The first message a new customer gets.',
          `${sw('welcome_enabled', 'Welcome new customers')}${lf('welcome_text', 'Welcome message', 4)}`,
        )}
        ${section(
          'list',
          'Product list',
          'The tappable list of your products.',
          `<div class="grid2">${lf('menu_header', 'List title', 1, true)}${lf('menu_body', 'Text above the button', 1, true)}</div>
           ${text('menu_keywords', 'Words that open the product list', 'menu, products, catalogue')}`,
        )}
        ${section(
          'headset',
          'Hand over to you',
          'When a customer wants a real person.',
          `${text('handoff_keywords', 'Words that hand the chat to you', 'agent, human, call me')}${lf('handoff_text', 'Reply when handing over', 2)}`,
        )}
        ${section(
          'help',
          "When the bot doesn't understand",
          'A polite reply, and the chat is flagged under “Needs you”.',
          `${sw('fallback_enabled', 'Send a reply')}${lf('fallback_text', 'Fallback reply', 3)}`,
        )}
        </div>
        <div class="note">${ic('info', 'sm')}<span>You can use <code>{{name}}</code> (customer's first name), <code>{{business}}</code> and <code>{{greeting}}</code> (Good morning / evening). Write several versions separated by a line with <code>---</code> and the bot picks one at random.</span></div>
      </div>

      <div data-panel="languages"><div class="grid-cards">
        ${section(
          'globe',
          'Languages you reply in',
          'Tick every language your customers use. You can pick several.',
          `<div class="lang-cards">${langCards}</div>
           <input type="hidden" name="languages" value="${esc(langs.join(','))}">`,
        )}
        ${section(
          'chat',
          'Which language to reply in',
          '',
          `<div class="radio-cards">
             ${modeCard('auto', 'Match the customer (recommended)', 'Replies in the language the customer writes in — Malayalam to Malayalam, Arabic to Arabic, Manglish to Manglish.')}
             ${modeCard('fixed', 'Always the main language', 'Every reply uses your main language, whatever the customer writes.')}
           </div>
           <label class="field"><span>Main language</span><select name="default_language" id="defLang">${LANGS.map((l) => `<option value="${l.code}" ${s.default_language === l.code ? 'selected' : ''} ${langs.includes(l.code) ? '' : 'disabled'}>${l.native}${l.native !== l.name ? ` — ${l.name}` : ''}</option>`).join('')}</select>${hint(H.default_language)}</label>
           <input type="hidden" name="reply_language" value="${esc(s.reply_language || 'auto')}">`,
        )}
        </div>
        <div class="note">${ic('info', 'sm')}<span>Built-in replies (prices, “typing…”, buttons, thanks, goodbye…) are already translated. For <b>your own</b> answers, add each language on the product or answer — any language you leave empty uses English.</span></div>
      </div>

      <div data-panel="human">
        ${section(
          'sparkle',
          'Talk like a person',
          'Natural pauses and wording, so chats feel personal.',
          `${sw('human_mode', 'Human-like replies')}
           ${sw('typing_indicator', 'Show “typing…” to customers')}
           <div class="grid2">${num('typing_min_ms', 'Shortest pause', 'ms')}${num('typing_max_ms', 'Longest pause', 'ms')}</div>
           ${num('phone_reply_pause_min', 'After you reply from your phone, the bot stays quiet for', 'minutes')}`,
        )}
        <div class="note">${ic('shield', 'sm')}<span>Friendly but always honest: if a customer asks “are you a bot?”, the assistant says so and offers a real person.</span></div>
      </div>

      <div data-panel="safety"><div class="grid-cards">
        ${section(
          'shield',
          'Opt-out (required by WhatsApp)',
          'Customers can stop automatic messages at any time.',
          `<div class="grid2">${text('optout_keywords', 'Opt-out words')}${text('optin_keywords', 'Opt back in words')}</div>
           ${lf('optout_text', 'Opt-out confirmation', 2)}${lf('optin_text', 'Opt-in confirmation', 2)}`,
        )}
        ${section(
          'zap',
          'Limits',
          'Stops reply loops and keeps your quality rating high.',
          `<div class="grid2">${num('max_bot_msgs_per_min', 'Max bot messages per customer', 'per min')}${num('fallback_cooldown_min', 'Fallback reply at most once every', 'minutes')}</div>
           ${num('send_delay_ms', 'Pause between bot messages', 'ms')}
           ${sw('mark_as_read', 'Blue ticks')}`,
        )}
        </div>
        <div class="note">${ic('shield', 'sm')}<span>Built to WhatsApp's Business policy: free replies only within 24 hours, templates after that, instant opt-out and no reply loops. Numbers get restricted when customers block or report them — keep messages useful and wanted.</span></div>
      </div>

      <div class="savebar" id="saveBar"><span class="muted small grow" id="dirty">All changes saved</span><button class="btn primary">${ic('check', 'sm')} Save settings</button></div>
    </form>

    <div data-panel="account"><div class="grid-cards">
      <form id="pwForm" class="card"><div class="card-head"><div class="ico">${ic('lock')}</div><div class="grow"><h3>Change password</h3><p class="muted small">At least 8 characters, with letters and numbers.</p></div></div>
        <div class="grid2"><label class="field"><span>Current password</span><input name="current" type="password" required autocomplete="current-password"></label>
          <label class="field"><span>New password</span><input name="password" type="password" minlength="8" required autocomplete="new-password"></label></div>
        <button class="btn" style="margin-top:16px">${ic('check', 'sm')} Update password</button>
      </form>
      <div class="card"><div class="card-head"><div class="ico">${ic('phone')}</div><div class="grow"><h3>App on your phone &amp; computer</h3><p class="muted small">${pwa.installed() ? '✅ You are using the installed app.' : 'Own icon, full screen, and a badge with chats waiting for you.'}</p></div></div>
        ${hint('Android: Chrome → Install. iPhone/iPad: Safari → Share → Add to Home Screen. Windows/Mac: Chrome or Edge → Install; Safari → File → Add to Dock.')}
        <div class="row" style="margin-top:14px"><button class="btn primary hidden" data-install id="sInstall">${ic('download', 'sm')} Install app</button></div>
      </div>
      <div class="card"><div class="card-head"><div class="ico">${ic('download')}</div><div class="grow"><h3>Backup &amp; restore</h3><p class="muted small">One file with everything: connection, contacts, chats, products, voice notes, answers, settings.</p></div></div>
        ${hint("Download a backup after changing products or answers. On a free host without a disk (like Render's free plan) data is wiped when the server restarts — restore this file afterwards.")}
        <div class="row wrap" style="margin-top:14px;gap:10px">
          <a class="btn primary" href="${window.DEMO_API ? '#options' : '/api/backup'}">${ic('download', 'sm')} Download backup</a>
          <label class="btn">${ic('upload', 'sm')} Restore from file<input type="file" id="restoreFile" accept=".json,application/json" hidden></label>
        </div>
      </div>
    </div></div>`,
    true,
  );

  const root = $('#view');
  const form = $('#sForm');
  bindLangFields(root);
  bindTabs(root, (id) => {
    settingsTab = id;
    $('#saveBar').classList.toggle('hidden', id === 'account');
  })(settingsTab);
  $$('[data-goto]', root).forEach((a) => (a.onclick = () => go(a.dataset.goto)));

  // unsaved-changes hint
  let dirty = false;
  const markDirty = () => {
    dirty = true;
    $('#dirty').textContent = 'You have unsaved changes';
    $('#saveBar').classList.add('dirty');
  };
  form.addEventListener('input', markDirty);
  form.addEventListener('change', markDirty);

  // languages
  const syncLangs = () => {
    langs = LANGS.map((l) => l.code).filter((c) => $(`[data-lang="${c}"]`, form).checked);
    if (!langs.length) {
      $('[data-lang="en"]', form).checked = true;
      langs = ['en'];
      toast('Keep at least one language');
    }
    $$('.lang-card', form).forEach((c) => c.classList.toggle('on', $('input', c).checked));
    form.languages.value = langs.join(',');
    const sel = $('#defLang');
    $$('option', sel).forEach((o) => (o.disabled = !langs.includes(o.value)));
    if (!langs.includes(sel.value)) sel.value = langs[0];
    setLangFieldLangs(root, langs);
  };
  $$('[data-lang]', form).forEach((cb) => (cb.onchange = syncLangs));
  const syncMode = () => {
    const mode = $('[name=reply_mode]:checked', form).value;
    form.reply_language.value = mode === 'auto' ? 'auto' : $('#defLang').value;
  };
  $$('[name=reply_mode]', form).forEach((r) => (r.onchange = syncMode));
  $('#defLang').addEventListener('change', syncMode);

  form.onsubmit = async (e) => {
    e.preventDefault();
    syncMode();
    const body = {};
    $$('[name]', form).forEach((el) => {
      if (el.name === 'reply_mode') return;
      body[el.name] = el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value;
    });
    try {
      await api('settings_save', { body });
      toast('Settings saved');
      meInfo.business_name = body.business_name;
      meInfo.languages = langs.slice();
      dirty = false;
      $('#dirty').textContent = 'All changes saved';
      $('#saveBar').classList.remove('dirty');
    } catch (err) {
      fail(err);
    }
  };
  cleanupView = () => {
    if (dirty) toast('Settings not saved — open Settings and press Save');
  };

  $('#sInstall').onclick = installApp;
  refreshInstallButtons();
  $('#restoreFile').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const yes = await ask(
      'Restore this backup?',
      `Everything in this account will be replaced with <b>${esc(file.name)}</b>. Download a backup first if you want to keep what is here now.`,
      { ok: 'Restore', danger: true },
    );
    if (!yes) return;
    try {
      const res = await api('restore', { raw: file });
      toast(`Restored ${res.files} files`);
      setTimeout(() => location.reload(), 800);
    } catch (err) {
      fail(err);
    }
  };
  $('#pwForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('password', { body: Object.fromEntries(new FormData(e.target)) });
      e.target.reset();
      toast('Password updated');
    } catch (err) {
      fail(err);
    }
  };
};

// Help text shown under each setting
const SETTING_HINTS = {
  business_name: 'Shown to customers in greetings ({{business}}) and in the browser tab.',
  persona_name: 'Used when a customer asks who they are talking to, e.g. “I’m Riya, Kerala Silks’ virtual assistant”.',
  timezone: 'Used for “Good morning / afternoon / evening” greetings.',
  bot_enabled: 'Switch off to stop all automatic replies. You can still chat from the inbox.',
  welcome_enabled: 'Sent the very first time a customer messages you.',
  welcome_text: 'Shown with a “View products” button.',
  menu_header: 'Title on top of the list (max 60 letters).',
  menu_body: 'Line of text above the “View products” button.',
  menu_keywords: 'A customer who sends only one of these words gets the product list. Separate with commas.',
  handoff_keywords: 'Words that mean “I want a person”. The bot pauses and the chat appears under “Needs you”.',
  handoff_text: 'What the bot says when it hands the chat to your team.',
  fallback_enabled: 'Reply when nothing matches. The chat is also flagged under “Needs you”.',
  fallback_text: 'Shown with “View products” and “Talk to agent” buttons.',
  default_language: 'Used when a message gives no clue (like “ok” or 👍) or is in a language you switched off.',
  human_mode: 'Natural typing pauses, time-of-day greetings and varied wording.',
  typing_indicator: 'Customers see “typing…” before each reply (WhatsApp’s official indicator).',
  typing_min_ms: '1000 ms = 1 second.',
  typing_max_ms: 'Keep under 20000 — WhatsApp hides “typing…” after 25 seconds.',
  phone_reply_pause_min:
    'If you also use the WhatsApp Business app on this number: after you reply from your phone, the bot leaves that chat to you for this long.',
  optout_keywords: 'If a customer sends one of these, they stop getting automatic messages.',
  optin_keywords: 'Lets a customer who opted out start again.',
  optout_text: 'Confirmation sent when someone opts out.',
  optin_text: 'Confirmation sent when someone opts back in.',
  max_bot_msgs_per_min: 'Safety limit. 10 is plenty for a full product card.',
  send_delay_ms: 'Used only when human-like replies are off.',
  fallback_cooldown_min: 'Per customer, so they never get the same “didn’t understand” twice in a row.',
  mark_as_read: 'Customers see blue ticks when their message reaches the CRM.',
};
