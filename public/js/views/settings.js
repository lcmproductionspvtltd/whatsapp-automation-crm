/* Settings: bot texts, language, human-like replies, safety, password. */
'use strict';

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
  const text = (k, label) =>
    `<label class="field"><span>${label}</span><input name="${k}" value="${esc(s[k] ?? '')}">${hint(H[k])}</label>`;
  const area = (k, label, rows = 2) =>
    `<label class="field"><span>${label}</span><textarea name="${k}" rows="${rows}">${esc(s[k] ?? '')}</textarea>${hint(H[k])}</label>`;
  const num = (k, label) =>
    `<label class="field"><span>${label}</span><input name="${k}" type="number" min="0" value="${esc(s[k] ?? '')}">${hint(H[k])}</label>`;
  const sw = (k, label) =>
    `<label class="switch"><input type="checkbox" name="${k}" ${s[k] === '1' ? 'checked' : ''}><span>${label}${H[k] ? `<small>${H[k]}</small>` : ''}</span></label>`;
  $('#view').innerHTML = page(
    pageHead('Settings', `Signed in as <b>${esc(me.username)}</b>`),
    `
    <form id="sForm">
      <div class="card"><div class="card-head"><div class="ico">${ic('bot')}</div><h3>Bot replies</h3></div>
        ${text('business_name', 'Business name')}
        ${sw('bot_enabled', 'Bot is on')}
        ${sw('welcome_enabled', 'Welcome new customers')}
        ${area('welcome_text', 'Welcome message', 3)}
        <div class="grid2">${text('menu_header', 'Product list title')}${text('menu_body', 'Product list text')}</div>
        ${text('menu_keywords', 'Words that open the product list')}
        ${text('handoff_keywords', 'Words that hand the chat to you')}
        ${area('handoff_text', 'Reply when handing over')}
        ${sw('fallback_enabled', "Reply when the bot doesn't understand")}
        ${area('fallback_text', 'Fallback reply')}
        <div class="note">${ic('info', 'sm')}<span>{{name}} becomes the customer's name and {{business}} your business name.</span></div>
      </div>
      <div class="card"><div class="card-head"><div class="ico">${ic('chat')}</div><h3>Language · ഭാഷ</h3></div>
        <label class="field"><span>Reply language</span><select name="reply_language">
          ${[
            ['auto', 'Automatic — Malayalam when the customer writes in Malayalam, otherwise English'],
            ['en', 'Always English'],
            ['ml', 'Always Malayalam (മലയാളം)'],
          ]
            .map(([v, t]) => `<option value="${v}" ${s.reply_language === v ? 'selected' : ''}>${t}</option>`)
            .join('')}</select>${hint(H.reply_language)}</label>
        <div class="note">${ic('info', 'sm')}<span>The bot understands English, Hinglish, Malayalam (മലയാളം) and Manglish (“saree ethra aanu”, “delivery eppo kittum”). Add Malayalam replies to each product and business answer; built-in replies are already translated.</span></div>
        ${area('welcome_text_ml', 'Welcome message — Malayalam', 3)}
        <div class="grid2">${text('menu_header_ml', 'Product list title — Malayalam')}${text('menu_body_ml', 'Product list text — Malayalam')}</div>
        ${area('handoff_text_ml', 'Hand-over reply — Malayalam')}
        ${area('fallback_text_ml', 'Fallback reply — Malayalam')}
      </div>
      <div class="card"><div class="card-head"><div class="ico">${ic('sparkle')}</div><h3>Talk like a person</h3></div>
        ${sw('human_mode', 'Human-like replies')}
        ${sw('typing_indicator', 'Show “typing…” to customers')}
        <div class="grid2">${text('persona_name', 'Assistant name')}${text('timezone', 'Time zone')}</div>
        <div class="grid2">${num('typing_min_ms', 'Shortest typing pause (ms)')}${num('typing_max_ms', 'Longest typing pause (ms)')}</div>
        ${num('phone_reply_pause_min', 'After you reply from your phone, the bot waits (minutes)')}
        <div class="note">${ic('shield', 'sm')}<span>The assistant is friendly and natural, but always honest: if a customer asks whether they're chatting with a bot, it says so and offers a real person.</span></div>
      </div>
      <div class="card"><div class="card-head"><div class="ico">${ic('shield')}</div><h3>Keep your number safe</h3></div>
        <div class="note">${ic('shield', 'sm')}<span>Built to WhatsApp's Business policy: replies only within 24 hours, templates after that, instant opt-out and no reply loops. Numbers get restricted when customers block or report them, so keep messages useful and wanted.</span></div>
        <div class="grid2">${text('optout_keywords', 'Opt-out words')}${text('optin_keywords', 'Opt back in words')}</div>
        ${area('optout_text', 'Opt-out confirmation')}
        ${area('optin_text', 'Opt-in confirmation')}
        <div class="grid2">${num('max_bot_msgs_per_min', 'Max bot messages per customer per minute')}${num('send_delay_ms', 'Pause between bot messages (ms)')}</div>
        ${num('fallback_cooldown_min', 'Fallback reply at most once every (minutes)')}
        ${sw('mark_as_read', 'Blue ticks')}
      </div>
      <div class="row" style="margin:18px 0"><button class="btn primary">${ic('check', 'sm')} Save settings</button></div>
    </form>
    <form id="pwForm" class="card"><div class="card-head"><div class="ico">${ic('lock')}</div><h3>Change password</h3></div>
      <div class="grid2"><label class="field"><span>Current password</span><input name="current" type="password" required autocomplete="current-password"></label>
        <label class="field"><span>New password</span><input name="password" type="password" minlength="6" required autocomplete="new-password"></label></div>
      <button class="btn" style="margin-top:16px">Update password</button>
    </form>
    <div class="card" style="margin-top:18px"><div class="card-head"><div class="ico">${ic('phone')}</div><h3>App on your phone &amp; computer</h3></div>
      <p class="muted">${pwa.installed() ? '✅ You are using the installed app.' : 'Install the CRM as an app: its own icon on your home screen or desktop, full screen, and a badge with the number of chats waiting for you.'}</p>
      ${hint('Works on Android (Chrome), iPhone/iPad (Safari → Share → Add to Home Screen), Windows and Mac (Chrome or Edge → Install; Safari → File → Add to Dock). Open the CRM on each device and install it there. Needs an https address, like your Render link.')}
      <div class="row" style="margin-top:14px"><button class="btn primary hidden" data-install id="sInstall">${ic('download', 'sm')} Install app</button></div>
    </div>
    <div class="card" style="margin-top:18px"><div class="card-head"><div class="ico">${ic('download')}</div><h3>Backup &amp; restore</h3></div>
      <p class="muted">One file with everything in this account: WhatsApp connection, contacts, chats, products, voice notes, answers and settings.</p>
      ${hint("Download a backup after changing products or answers. On a free host without a disk (like Render's free plan) data is wiped when the server restarts — just restore this file afterwards.")}
      <div class="row" style="margin-top:14px;gap:10px;flex-wrap:wrap">
        <a class="btn primary" href="${window.DEMO_API ? '#options' : '/api/backup'}">${ic('download', 'sm')} Download backup</a>
        <label class="btn">${ic('upload', 'sm')} Restore from file<input type="file" id="restoreFile" accept=".json,application/json" hidden></label>
      </div>
    </div>`,
    true,
  );
  $('#sForm').onsubmit = async (e) => {
    e.preventDefault();
    const body = {};
    $$('#sForm [name]').forEach((el) => {
      body[el.name] = el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value;
    });
    try {
      await api('settings_save', { body });
      toast('Settings saved');
      meInfo.business_name = body.business_name;
    } catch (err) {
      fail(err);
    }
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
      const r = await api('restore', { raw: file });
      toast(`Restored ${r.files} files`);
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
  bot_enabled: 'Switch off to stop all automatic replies. You can still chat from the inbox.',
  welcome_enabled: 'Sent to a customer the very first time they message you.',
  welcome_text:
    'First message new customers get. {{greeting}} = Good morning/afternoon/evening, {{name}} = customer name.',
  menu_header: 'Title on top of the tappable product list (max 60 letters).',
  menu_body: 'Line of text above the "View products" button.',
  menu_keywords: 'If a customer sends only one of these words, they get the product list. Separate with commas.',
  handoff_keywords: 'Words that mean "I want a person". The bot pauses and the chat appears under "Needs you".',
  handoff_text: 'What the bot says when it hands the chat to your team.',
  fallback_enabled: 'Reply when nothing matches. The chat is also flagged under "Needs you".',
  fallback_text: 'Shown with "View products" and "Talk to agent" buttons.',
  reply_language: 'Automatic is best for Kerala: Malayalam replies for Malayalam messages, English otherwise.',
  welcome_text_ml: 'Malayalam version of the welcome message.',
  menu_header_ml: 'Malayalam title of the product list.',
  menu_body_ml: 'Malayalam text above the product list button.',
  handoff_text_ml: 'Malayalam version of the hand-over reply.',
  fallback_text_ml: 'Malayalam version of the fallback reply.',
  human_mode: 'Natural typing pauses, time-of-day greetings and varied wording.',
  typing_indicator: 'Customers see "typing…" before each reply (WhatsApp\'s official indicator).',
  persona_name: "The assistant's name, used when a customer asks who they are talking to (e.g. Riya).",
  timezone: 'Your time zone for Good morning / evening, e.g. Asia/Kolkata.',
  typing_min_ms: 'Shortest pause before a reply, in milliseconds (1000 = 1 second).',
  typing_max_ms: 'Longest pause before a reply. Keep under 20000 (WhatsApp hides "typing…" after 25 s).',
  phone_reply_pause_min:
    'Coexistence: after you reply from the WhatsApp Business app, the bot stays quiet in that chat this long.',
  optout_keywords: 'If a customer sends one of these, they stop getting automatic messages. Required by WhatsApp.',
  optin_keywords: 'Lets a customer who opted out start again.',
  optout_text: 'Confirmation sent when someone opts out.',
  optin_text: 'Confirmation sent when someone opts back in.',
  max_bot_msgs_per_min: 'Safety limit per customer. 10 is plenty for a full product card.',
  send_delay_ms: 'Used only when human-like replies are off.',
  fallback_cooldown_min: 'The "didn\'t understand" reply is sent at most once in this many minutes per customer.',
  mark_as_read: 'Customers see blue ticks when their message reaches the CRM.',
};
