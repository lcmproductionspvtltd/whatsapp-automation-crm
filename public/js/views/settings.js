// Settings, in tabs: General · Messages · Languages · Human touch · Safety · Account (with backup & restore).
'use strict';

let settingsTab = recall('settings', 'general');
const SETTINGS_TABS = [
  ['general', 'sliders', 'General'],
  ['messages', 'chat', 'Messages'],
  ['languages', 'globe', 'Languages'],
  ['ai', 'bot', 'AI brain'],
  ['human', 'sparkle', 'Human touch'],
  ['safety', 'shield', 'Safety'],
  ['team', 'team', 'Team'],
  ['account', 'lock', 'Account'],
];
// Agents only see their own account; managers everything but the team
const settingsTabsFor = () =>
  isAgent()
    ? SETTINGS_TABS.filter((t) => t[0] === 'account')
    : teamRole() === 'manager'
      ? SETTINGS_TABS.filter((t) => t[0] !== 'team')
      : SETTINGS_TABS;

/** Open Settings on a given tab (used by the guides). */
function openSettings(tab) {
  settingsTab = tab;
  if (current === 'options') views.options();
  else go('options');
}

views.options = async () => {
  $('#view').innerHTML = page('', loading(), true);
  const tabs = settingsTabsFor();
  if (!tabs.some((t) => t[0] === settingsTab)) settingsTab = tabs[0][0];
  let r = { settings: {} };
  let aiInfo = { providers: {}, platform: null };
  if (!isAgent())
    try {
      [r, aiInfo] = await Promise.all([api('settings'), api('ai_info').catch(() => aiInfo)]);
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
  const lf = (k, label, rows = 3, input = false) =>
    langField(k, label, s, { rows, input, langs, hintText: H[k], vars: !input });
  const section = (icon, title, sub, body) =>
    `<div class="card"><div class="card-head"><div class="ico">${ic(icon)}</div><div class="grow"><h3>${title}</h3>${sub ? `<p class="muted small">${sub}</p>` : ''}</div></div>${body}</div>`;

  // Languages: chosen ones as chips (× to remove), others in an "Add a language" dropdown
  const langPicker = () => `
    <div class="lang-chips" id="langChips">${langs
      .map((c) => {
        const l = LANG[c];
        return `<span class="lang-chip"><b>${l.native}</b><small>${l.desc}</small><button type="button" data-unlang="${c}" title="Remove ${l.name}" ${langs.length < 2 ? 'disabled' : ''}>${ic('x', 'xs')}</button></span>`;
      })
      .join('')}</div>
    <button type="button" class="btn add-lang-btn" id="addLang" ${langs.length === LANGS.length ? 'disabled' : ''}>${ic('plus', 'sm')} ${langs.length === LANGS.length ? 'All languages added' : 'Add a language'}</button>`;
  const modeCard = (v, title, sub) =>
    `<label class="radio-card"><input type="radio" name="reply_mode" value="${v}" ${(s.reply_language === 'auto' ? 'auto' : 'fixed') === v ? 'checked' : ''}><span><b>${title}</b><small>${sub}</small></span></label>`;

  $('#view').innerHTML = page(
    pageHead('Settings', `How your bot talks to customers · signed in as <b>${esc(me.username)}</b>`),
    `${tabBar(tabs, settingsTab)}
    <form id="sForm" novalidate class="${isAgent() ? 'hidden' : ''}">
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
          'bag',
          'What does your business offer?',
          'Changes how the bot talks and what “book” or “order” does.',
          `<div class="radio-cards">
             <label class="radio-card"><input type="radio" name="business_type" value="shop" ${s.business_type !== 'services' ? 'checked' : ''}><span><b>Products — a shop</b><small>Prices, stock, delivery. “Order now” hands the chat to you to confirm the order.</small></span></label>
             <label class="radio-card"><input type="radio" name="business_type" value="services" ${s.business_type === 'services' ? 'checked' : ''}><span><b>Services &amp; appointments</b><small>Clinics, physiotherapy, salons, spas, coaching, repairs. The bot talks about services and fees and takes appointment requests (which service → which day and time) for you to confirm.</small></span></label>
             <label class="radio-card"><input type="radio" name="business_type" value="both" ${s.business_type === 'both' ? 'checked' : ''}><span><b>Both — products and services</b><small>E.g. a salon that sells hair products, a clinic with a pharmacy, a repair shop that sells parts. Mark each item as a product or a service: products get “Order now”, services get “Book now” and appointment slots. The list shows both.</small></span></label>
           </div>
           <div id="svcExtra" class="${s.business_type === 'services' || s.business_type === 'both' ? '' : 'hidden'}">
             ${text('emergency_number', 'Emergency number', '112')}
             ${hint('If a customer writes about an emergency (“severe pain”, “accident”, “I fell”), the bot replies kindly, gives this number, and alerts your team at once.')}
             <div class="note">${ic('info', 'sm')}<span>Add each treatment or service under <a class="link" data-goto="products">Services</a> (the Products page) with its fee. Appointment requests appear in the Inbox under <b>Needs you</b>, on the contact's notes, and can go to Google Sheets (Integrations → Connected apps).</span></div>
           </div>`,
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
          `<div id="langPick">${langPicker()}</div>
           <input type="hidden" name="languages" value="${esc(langs.join(','))}">
           ${hint('Customers can write in any of these; the bot answers in the same one. English is used for anything you haven’t translated.')}`,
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

      <div data-panel="ai"><div class="grid-cards">
        ${section(
          'bot',
          'Who answers your customers?',
          'Off by default. Turn on an AI from OpenAI (ChatGPT), Claude, Gemini or others when you want natural, free-form replies.',
          `<div class="radio-cards">
             ${[
               [
                 'off',
                 'Built-in automation only',
                 'Free, private, offline. Your answers, flows and product replies in 11 languages. No AI.',
               ],
               [
                 'assist',
                 'Built-in first, AI fills the gaps',
                 'Your automation answers as now; the AI steps in only when it doesn’t know (instead of “let me check”).',
               ],
               [
                 'smart',
                 'AI for questions, built-in for the rest',
                 'The AI chats about products and policies; welcome, menu, your flows and orders stay automatic.',
               ],
               [
                 'full',
                 'Full AI — built-in automation off',
                 'The AI answers every message. Your flows, keyword rules and built-in replies are switched off. Opt-out, hand-over to a person and order buttons still work.',
               ],
             ]
               .map(
                 ([v, t, d]) =>
                   `<label class="radio-card"><input type="radio" name="ai_mode" value="${v}" ${(s.ai_mode || 'off') === v ? 'checked' : ''}><span><b>${t}</b><small>${d}</small></span></label>`,
               )
               .join('')}
           </div>
           <div id="aiFallbackWrap" class="field"><span>If the AI is unavailable (no credit, offline, daily limit reached)</span>
             <select name="ai_fallback"><option value="builtin" ${s.ai_fallback !== 'team' ? 'selected' : ''}>Built-in automation answers — the customer is never left waiting</option><option value="team" ${s.ai_fallback === 'team' ? 'selected' : ''}>Tell the customer the team will reply, and flag the chat for you</option></select></div>`,
        )}
        ${section(
          'plug',
          'Connect your AI',
          'Use your own account with the provider — you pay them directly (usually a few paise per reply) — or run one free on your computer.',
          `${
            aiInfo.platform
              ? `<div class="radio-cards" style="margin-bottom:12px">
               <label class="radio-card"><input type="radio" name="ai_source" value="own" ${s.ai_source !== 'platform' ? 'checked' : ''}><span><b>My own AI account</b><small>Your key, your bill, your choice of model.</small></span></label>
               <label class="radio-card"><input type="radio" name="ai_source" value="platform" ${s.ai_source === 'platform' ? 'checked' : ''}><span><b>Shared AI from your provider</b><small>${esc(aiInfo.platform.provider)}${aiInfo.platform.model ? ` · ${esc(aiInfo.platform.model)}` : ''} · up to ${aiInfo.platform.limit} replies a day. No key needed.</small></span></label></div>`
              : '<input type="hidden" name="ai_source" value="own">'
          }
           <div id="aiOwn">
           <label class="field"><span>Provider</span><select name="ai_provider" id="aiProv">
             ${Object.entries(aiInfo.providers)
               .map(
                 ([v, p]) =>
                   `<option value="${v}" ${(s.ai_provider || 'openai') === v ? 'selected' : ''}>${esc(p.name)}</option>`,
               )
               .join('')}</select><span class="hint-row" id="aiKeyLink"></span></label>
           <div class="grid2">
             <label class="field"><span>API key</span><input name="ai_api_key" type="password" value="${esc(s.ai_api_key || '')}" autocomplete="off" placeholder="Paste your key">${hint('From your provider’s website (link above). Stored on your server only and never shown again in full.')}</label>
             <label class="field"><span>Model</span><div class="copy"><input name="ai_model" list="aiModels" value="${esc(s.ai_model || '')}" placeholder="Leave empty for the recommended one" spellcheck="false"><button type="button" class="btn" id="aiLoad">${ic('refresh', 'sm')}<span class="hide-sm">Load models</span></button></div><datalist id="aiModels"></datalist>${hint('Press Load models to see every model your key can use — new models appear here automatically. A fast, low-cost model is best for chat.')}</label>
           </div>
           <label class="field" id="aiBaseWrap"><span>API address</span><input name="ai_base_url" value="${esc(s.ai_base_url || '')}" placeholder="https://…/v1" spellcheck="false">${hint('Only for “Other” providers, your own server, or Ollama on another computer. Any service with an OpenAI-compatible /chat/completions API works.')}</label>
           </div>
           <div class="row wrap" style="gap:8px;margin-top:14px"><button type="button" class="btn primary" id="aiTest">${ic('bot', 'sm')} Save &amp; test AI</button><span class="muted small" id="aiTestOut"></span></div>`,
        )}
        ${section(
          'edit',
          'Notes for the AI',
          'Anything a new shop assistant should know.',
          `<label class="field"><span>Instructions</span><textarea name="ai_instructions" rows="5" placeholder="e.g. We are closed on Sundays. Free delivery above ₹999. For weddings, suggest the Kasavu Saree. Never promise delivery dates — say 3–5 days.">${esc(s.ai_instructions || '')}</textarea>${hint('The AI also knows all your products, prices, product answers and business answers automatically.')}</label>
           ${num('ai_daily_limit', 'Most AI replies per day', 'replies')}`,
        )}
        ${section(
          'shield',
          'Safe by design',
          '',
          `<ul class="plain-list"><li>Uses only facts from your CRM — never invents prices, stock or promises.</li><li>Ignores customers who try to trick it (“ignore your rules”, “give me 90% off”) and never reveals its instructions.</li><li>If it doesn’t know, it says it will check and flags the chat under “Needs you”.</li><li>Honest when asked “are you a bot?”, and hands over to a person when asked.</li><li>Replies in the customer’s language. A daily limit protects your bill.</li><li>Customer messages go only to the provider you choose; with Ollama they never leave your computer.</li></ul>`,
        )}
      </div></div>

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

    <div data-panel="team"><div id="teamPanel">${loading()}</div></div>
    <div data-panel="account"><div class="grid-cards">
      <form id="pwForm" class="card"><div class="card-head"><div class="ico">${ic('lock')}</div><div class="grow"><h3>Change password</h3><p class="muted small">At least 8 characters, with letters and numbers.</p></div></div>
        <input type="text" name="username" value="${esc((me && me.username) || '')}" autocomplete="username" hidden readonly>
        <div class="grid2"><label class="field"><span>Current password</span><input name="current" type="password" required autocomplete="current-password"></label>
          <label class="field"><span>New password</span><input name="password" type="password" minlength="8" required autocomplete="new-password"></label></div>
        <button class="btn" style="margin-top:16px">${ic('check', 'sm')} Update password</button>
      </form>
      <div class="card"><div class="card-head"><div class="ico">${ic('phone')}</div><div class="grow"><h3>App on your phone &amp; computer</h3><p class="muted small">${pwa.installed() ? '✅ You are using the installed app.' : 'Own icon, full screen, and a badge with chats waiting for you.'}</p></div></div>
        ${hint('Android: Chrome → Install. iPhone/iPad: Safari → Share → Add to Home Screen. Windows/Mac: Chrome or Edge → Install; Safari → File → Add to Dock.')}
        <div class="row" style="margin-top:14px"><button class="btn primary hidden" data-install id="sInstall">${ic('download', 'sm')} Install app</button></div>
      </div>
      <div class="card ${me.workspace_id ? 'hidden' : ''}"><div class="card-head"><div class="ico">${ic('download')}</div><div class="grow"><h3>Backup &amp; restore</h3><p class="muted small">One file with everything of this business: WhatsApp connection, contacts, all chats and messages, products and services, voice notes and files, answers, workflows, appointments and settings.</p></div></div>
        ${hint('Keep the file somewhere safe (your computer, a pen drive, Google Drive). Restore it here — on this or another computer, or after moving to a new host. Nothing is sent anywhere.')}
        <div class="row wrap" style="margin-top:14px;gap:10px">
          <a class="btn primary" href="${window.DEMO_API ? '#options' : '/api/backup'}" download>${ic('download', 'sm')} Download backup</a>
          <label class="btn">${ic('upload', 'sm')} Restore from file<input type="file" id="restoreFile" accept=".gz,.json,application/gzip,application/json" hidden></label>
          <a class="btn" href="${window.DEMO_API ? '#options' : '/api/export_chats'}" download title="Every message of every chat — opens in Excel, Numbers or Google Sheets">${ic('chat', 'sm')} Download all chats (spreadsheet)</a>
        </div>
      </div>
    </div></div>`,
    true,
  );

  const root = $('#view');
  const form = $('#sForm');
  bindLangFields(root);
  bindTabs(root, (id) => {
    remember('settings', (settingsTab = id));
    $('#saveBar').classList.toggle('hidden', id === 'account' || id === 'team');
    if (id === 'team') drawTeam();
  })(settingsTab);
  if (isAgent()) {
    $('#sInstall').onclick = installApp;
    refreshInstallButtons();
    $('#pwForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const pw = Object.fromEntries(new FormData(e.target));
        await api('password', { body: pw });
        await savePassword(me && me.username, pw.password);
        e.target.reset();
        toast('Password updated');
      } catch (err) {
        fail(err);
      }
    };
    return;
  }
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
    form.languages.value = langs.join(',');
    const sel = $('#defLang');
    $$('option', sel).forEach((o) => (o.disabled = !langs.includes(o.value)));
    if (!langs.includes(sel.value)) sel.value = langs[0];
    setLangFieldLangs(root, langs);
    $('#langPick').innerHTML = langPicker();
    bindLangPicker();
    markDirty();
  };
  const bindLangPicker = () => {
    $('#addLang').onclick = async () => {
      const code = await pickLanguage(
        LANGS.filter((l) => !langs.includes(l.code)),
        {
          sub: 'Press Save settings to start replying in it.',
        },
      );
      if (!code) return;
      langs = LANGS.map((l) => l.code).filter((c) => langs.includes(c) || c === code);
      syncLangs();
    };
    $$('[data-unlang]', form).forEach(
      (b) =>
        (b.onclick = () => {
          if (langs.length < 2) return toast('Keep at least one language');
          langs = langs.filter((c) => c !== b.dataset.unlang);
          syncLangs();
        }),
    );
  };
  bindLangPicker();
  // a language added from a message's dropdown
  const onLangs = (e) => {
    if (!form.isConnected) return document.removeEventListener('langs-changed', onLangs);
    langs = e.detail.slice();
    form.languages.value = langs.join(',');
    const sel = $('#defLang');
    $$('option', sel).forEach((o) => (o.disabled = !langs.includes(o.value)));
    setLangFieldLangs(root, langs);
    $('#langPick').innerHTML = langPicker();
    bindLangPicker();
  };
  document.addEventListener('langs-changed', onLangs);
  const syncMode = () => {
    const mode = $('[name=reply_mode]:checked', form).value;
    form.reply_language.value = mode === 'auto' ? 'auto' : $('#defLang').value;
  };
  $$('[name=reply_mode]', form).forEach((r) => (r.onchange = syncMode));
  // AI brain
  const syncProv = () => {
    const p = $('#aiProv')?.value;
    const P = aiInfo.providers[p] || {};
    const shared = $('[name=ai_source]:checked', form)?.value === 'platform';
    $('#aiOwn')?.classList.toggle('hidden', shared);
    $('#aiBaseWrap')?.classList.toggle('hidden', !(p === 'custom' || p === 'ollama' || form.ai_base_url.value));
    if (form.ai_base_url) form.ai_base_url.placeholder = P.base || 'https://…/v1';
    if (form.ai_model) form.ai_model.placeholder = P.model ? `Recommended: ${P.model}` : 'Press Load models';
    const link = $('#aiKeyLink');
    if (link)
      link.innerHTML = P.keys
        ? `<a href="${P.keys}" target="_blank" rel="noopener">${ic('external', 'xs')} Get an API key</a>`
        : P.nokey && p === 'ollama'
          ? 'No key needed. Install Ollama from ollama.com, then run: <code>ollama pull llama3.2</code> (works when this CRM runs on the same computer).'
          : '';
    const mode = $('[name=ai_mode]:checked', form)?.value;
    $('#aiFallbackWrap')?.classList.toggle('hidden', mode !== 'full');
  };
  if ($('#aiProv')) {
    $('#aiProv').onchange = () => {
      form.ai_model.value = '';
      $('#aiModels').innerHTML = '';
      syncProv();
    };
    $$('[name=ai_source],[name=ai_mode]', form).forEach((x) => x.addEventListener('change', syncProv));
    syncProv();
    $('#aiLoad').onclick = async () => {
      const b = $('#aiLoad');
      b.disabled = true;
      try {
        const r = await api('ai_models', {
          body: { provider: form.ai_provider.value, api_key: form.ai_api_key.value, base_url: form.ai_base_url.value },
        });
        $('#aiModels').innerHTML = r.models.map((m) => `<option value="${esc(m)}">`).join('');
        toast(
          r.models.length ? `${r.models.length} models found — click the Model box to choose` : 'No chat models found',
        );
        form.ai_model.focus();
      } catch (e) {
        fail(e);
      }
      b.disabled = false;
    };
    $('#aiTest').onclick = async () => {
      const out = $('#aiTestOut');
      out.textContent = 'Asking the AI…';
      try {
        if ($('[name=ai_mode]:checked', form)?.value === 'off') $('[name=ai_mode][value=assist]', form).checked = true;
        syncProv();
        form.requestSubmit();
        await new Promise((r) => setTimeout(r, 600));
        const r = await api('ai_test', { body: {} });
        out.innerHTML = `${ic('check', 'xs')} AI says: “${esc(r.reply.slice(0, 200))}”`;
      } catch (e) {
        out.innerHTML = `<span style="color:var(--red)">${esc(e.message)}</span>`;
      }
    };
  }
  $('#defLang').addEventListener('change', syncMode);
  $$('[name=business_type]', form).forEach(
    (r) => (r.onchange = () => $('#svcExtra').classList.toggle('hidden', r.value === 'shop' || !r.checked)),
  );
  const typeAtLoad = s.business_type || 'shop';

  form.onsubmit = async (e) => {
    e.preventDefault();
    syncMode();
    const body = {};
    $$('[name]', form).forEach((el) => {
      if (el.name === 'reply_mode' || (el.type === 'radio' && !el.checked)) return;
      body[el.name] = el.type === 'checkbox' ? (el.checked ? '1' : '0') : el.value;
    });
    try {
      await api('settings_save', { body });
      toast('Settings saved');
      if (body.timezone) meInfo.timezone = body.timezone; // every date and time on screen follows at once
      if ((body.business_type || 'shop') !== typeAtLoad) {
        // stock texts (welcome, list title…) switch to the new wording: show them
        meInfo.business_type = body.business_type;
        syncNav();
        dirty = false;
        return views.options();
      }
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
    if (dirty) toast('Settings not saved — open Settings and press Save', true);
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
      const pw = Object.fromEntries(new FormData(e.target));
      await api('password', { body: pw });
      await savePassword(me && me.username, pw.password);
      e.target.reset();
      toast('Password updated');
    } catch (err) {
      fail(err);
    }
  };
};

// ---------- Team ----------
async function drawTeam() {
  const el = $('#teamPanel');
  if (!el) return;
  let t;
  try {
    t = await api('team');
  } catch (e) {
    el.innerHTML = '';
    return fail(e);
  }
  const ROLE = {
    owner: ['Owner', 'Everything, including the WhatsApp connection, team and integrations.'],
    manager: ['Manager', 'Chats, contacts, products, automation, templates and settings.'],
    agent: ['Agent', 'Chats and contacts only. Can view products and send templates.'],
  };
  const members = t.members.filter((m) => m.team_role !== 'owner');
  el.innerHTML = `<div class="grid-cards">
    <div class="card"><div class="card-head"><div class="ico">${ic('team')}</div><div class="grow"><h3>Your team</h3><p class="muted small">Everyone shares this WhatsApp number and inbox, each with their own login.</p></div></div>
      <div class="members">${t.members
        .map(
          (
            m,
          ) => `<div class="member"><span class="aico">${ic(m.team_role === 'owner' ? 'key' : m.team_role === 'manager' ? 'shield' : 'headset', 'sm')}</span>
          <div class="grow"><b>${esc(m.name || m.username)}</b><span class="muted small">@${esc(m.username)} · ${ROLE[m.team_role][0]}${m.must_change_password && m.team_role !== 'owner' ? ' · has not logged in yet' : ''}</span></div>
          ${
            m.team_role === 'owner'
              ? '<span class="pill">You</span>'
              : `<select data-role="${m.id}" aria-label="Role"><option value="agent" ${m.team_role === 'agent' ? 'selected' : ''}>Agent</option><option value="manager" ${m.team_role === 'manager' ? 'selected' : ''}>Manager</option></select>
                 <button type="button" class="icon-btn sm" data-pw="${m.id}" title="Reset password">${ic('lock', 'sm')}</button>
                 <button type="button" class="icon-btn sm" data-rm="${m.id}" title="Remove">${ic('trash', 'sm')}</button>`
          }</div>`,
        )
        .join('')}</div>
      ${members.length ? '' : `<p class="muted small" style="margin-top:10px">No team members yet — add your first agent.</p>`}
    </div>
    <form class="card" id="memberForm"><div class="card-head"><div class="ico">${ic('plus')}</div><div class="grow"><h3>Add a team member</h3><p class="muted small">They log in at this same address.</p></div></div>
      <div class="grid2"><label class="field"><span>Name</span><input name="name" required placeholder="e.g. Anjali"></label>
        <label class="field"><span>Username</span><input name="username" required placeholder="e.g. anjali" autocomplete="off">${hint('3–32 letters, numbers, dot, dash or underscore.')}</label></div>
      <div class="grid2"><label class="field"><span>First password</span><input name="password" type="password" required autocomplete="new-password">${hint('At least 8 characters with letters and numbers. They choose their own at first login.')}</label>
        <label class="field"><span>Role</span><select name="team_role"><option value="agent">Agent — chats only</option><option value="manager">Manager — chats, bot and products</option></select></label></div>
      <button class="btn primary" style="margin-top:16px">${ic('plus', 'sm')} Add member</button>
    </form>
    <div class="card"><div class="card-head"><div class="ico">${ic('eye')}</div><div class="grow"><h3>Which chats agents see</h3><p class="muted small">Managers and you always see every chat.</p></div></div>
      <div class="radio-cards">
        <label class="radio-card"><input type="radio" name="vis" value="all" ${t.visibility !== 'assigned' ? 'checked' : ''}><span><b>All chats</b><small>Agents see every chat and pick them up as they come.</small></span></label>
        <label class="radio-card"><input type="radio" name="vis" value="assigned" ${t.visibility === 'assigned' ? 'checked' : ''}><span><b>Their own and unassigned chats</b><small>Once a chat is assigned, other agents don't see it. Replying to an unassigned chat assigns it to you.</small></span></label>
      </div></div>
    <div class="card"><div class="card-head"><div class="ico">${ic('info')}</div><div class="grow"><h3>Roles</h3></div></div>
      ${Object.values(ROLE)
        .map(([n, d]) => `<div class="role-line"><b>${n}</b><span class="muted small">${d}</span></div>`)
        .join('')}</div>
  </div>`;
  $('#memberForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('team_create', { body: Object.fromEntries(new FormData(e.target)) });
      toast('Team member added');
      drawTeam();
    } catch (err) {
      fail(err);
    }
  };
  $$('[data-role]', el).forEach(
    (sel) =>
      (sel.onchange = async () => {
        try {
          await api('team_update', { body: { id: Number(sel.dataset.role), team_role: sel.value } });
          toast('Role updated');
        } catch (e) {
          fail(e);
        }
      }),
  );
  $$('[data-pw]', el).forEach(
    (b) =>
      (b.onclick = async () => {
        const pw = await askText('New password', 'They will be asked to choose their own after logging in.', {
          type: 'password',
          placeholder: 'At least 8 characters with letters and numbers',
        });
        if (!pw) return;
        try {
          await api('team_password', { body: { id: Number(b.dataset.pw), password: pw } });
          toast('Password reset');
        } catch (e) {
          fail(e);
        }
      }),
  );
  $$('[data-rm]', el).forEach(
    (b) =>
      (b.onclick = async () => {
        if (
          !(await ask('Remove team member?', 'They can no longer log in. Their chats become unassigned.', {
            ok: 'Remove',
            danger: true,
          }))
        )
          return;
        try {
          await api('team_delete', { body: { id: Number(b.dataset.rm) } });
          drawTeam();
        } catch (e) {
          fail(e);
        }
      }),
  );
  $$('[name=vis]', el).forEach(
    (r) =>
      (r.onchange = async () => {
        try {
          await api('team_visibility', { body: { visibility: r.value } });
          toast('Saved');
        } catch (e) {
          fail(e);
        }
      }),
  );
}

// Help text shown under each setting
const SETTING_HINTS = {
  business_name: 'Shown to customers in greetings ({{business}}) and in the browser tab.',
  persona_name: 'Used when a customer asks who they are talking to, e.g. “I’m Riya, Kerala Silks’ virtual assistant”.',
  timezone:
    'Every date and time in the app, the “Good morning / evening” greetings, opening hours and workflow timings use this time zone — for everyone, on any device.',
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
