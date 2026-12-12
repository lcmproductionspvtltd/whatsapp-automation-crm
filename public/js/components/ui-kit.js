/* Shared building blocks: page tabs, per-language text editors, time-zone picker. */
'use strict';

// ---------- languages ----------
const LANGS = [
  { code: 'en', name: 'English', native: 'English', desc: 'English', sample: 'What is the price of the saree?' },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം', desc: 'Malayalam script', sample: 'സാരിയുടെ വില എത്രയാണ്?' },
  {
    code: 'mg',
    name: 'Manglish',
    native: 'Manglish',
    desc: 'Malayalam in English letters',
    sample: 'Saree ethra aanu?',
  },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी', desc: 'Hindi · also Hinglish', sample: 'साड़ी कितने की है?' },
  { code: 'ar', name: 'Arabic', native: 'العربية', desc: 'Arabic', sample: 'بكم سعر الساري؟', rtl: true },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்', desc: 'Tamil', sample: 'சேலை விலை என்ன?' },
  { code: 'te', name: 'Telugu', native: 'తెలుగు', desc: 'Telugu', sample: 'చీర ధర ఎంత?' },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', desc: 'Kannada', sample: 'ಸೀರೆ ಬೆಲೆ ಎಷ್ಟು?' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা', desc: 'Bengali', sample: 'শাড়ির দাম কত?' },
  { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી', desc: 'Gujarati', sample: 'સાડીની કિંમત કેટલી?' },
  { code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', desc: 'Punjabi', sample: 'ਸਾੜੀ ਦੀ ਕੀਮਤ ਕਿੰਨੀ?' },
];
const LANG = Object.fromEntries(LANGS.map((l) => [l.code, l]));
const enabledLangs = () => (meInfo.languages && meInfo.languages.length ? meInfo.languages : ['en']);
// field name of a text in a language: welcome_text (English), welcome_text_hi …
const langKey = (key, code) => (code === 'en' ? key : `${key}_${code}`);
const langAttrs = (code) => `lang="${code === 'mg' ? 'en' : code}" ${LANG[code]?.rtl ? 'dir="rtl"' : ''}`;

// ---------- tabs ----------
/** Tab bar. items: [[id, icon, label, badge?]] */
function tabBar(items, active) {
  return `<div class="tabs" role="tablist">${items
    .map(
      ([id, icon, label, badge]) =>
        `<button type="button" role="tab" class="tab ${id === active ? 'on' : ''}" data-tab="${id}" aria-selected="${id === active}">${ic(icon, 'sm')}<span>${label}</span>${badge ? `<em>${badge}</em>` : ''}</button>`,
    )
    .join('')}</div>`;
}
/** Wire a tab bar to panels with data-panel="id". Returns a function to switch tabs from code. */
function bindTabs(root, onChange) {
  const show = (id) => {
    $$('.tabs [data-tab]', root).forEach((b) => {
      const on = b.dataset.tab === id;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on);
      if (on) b.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
    $$('[data-panel]', root).forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== id));
    onChange && onChange(id);
  };
  $$('.tabs [data-tab]', root).forEach((b) => (b.onclick = () => show(b.dataset.tab)));
  return show;
}

// ---------- one text, one box per language ----------
/**
 * A field with a small language switcher. All languages are in the form (hidden ones keep their value);
 * only enabled languages get a tab. values: object with key / key_ml / key_hi …
 */
/** Language dropdown: your languages (✓ = has text), then "＋ Add a language…". */
function langSelect(shown, filled = () => false, current) {
  return `<select class="lf-select" aria-label="Language">${shown
    .map(
      (l) =>
        `<option value="${l.code}" ${l.code === current ? 'selected' : ''}>${filled(l.code) ? '✓ ' : ''}${l.native}${l.native !== l.name ? ` (${l.name})` : ''}</option>`,
    )
    .join(
      '',
    )}${LANGS.some((l) => !enabledLangs().includes(l.code)) ? '<option disabled>──────────</option><option value="__add">＋ Add a language</option>' : ''}</select>`;
}

/**
 * A field with a language dropdown. Every language has its box in the form (hidden ones keep their
 * value); the dropdown lists the languages you reply in. values: object with key / key_ml / key_hi …
 */
function langField(
  key,
  label,
  values,
  { rows = 3, hintText = '', langs = enabledLangs(), input = false, vars = false } = {},
) {
  const shown = LANGS.filter((l) => langs.includes(l.code));
  const first = shown[0] ? shown[0].code : 'en';
  return `<div class="field lang-field" data-lf="${key}">
    <div class="lf-head"><span>${label}</span>${langSelect(shown, (c) => Boolean(values[langKey(key, c)]), first)}</div>
    ${LANGS.map((l) => {
      const name = langKey(key, l.code);
      const v = esc(values[name] ?? '');
      const cls = `lf-box ${l.code === first ? '' : 'hidden'}`;
      return input
        ? `<input class="${cls}" name="${name}" data-lc="${l.code}" value="${v}" ${langAttrs(l.code)} placeholder="${l.name}">`
        : `<textarea class="${cls}" name="${name}" data-lc="${l.code}" rows="${rows}" ${langAttrs(l.code)} placeholder="${l.name} version">${v}</textarea>`;
    }).join('')}
    ${vars ? varBar(vars === true ? 'message' : vars) : ''}
    ${hint(hintText)}</div>`;
}

/** Turn a language on for the whole business (from any field's "＋ Add a language…"). */
async function addLanguage(code) {
  const langs = [...new Set([...enabledLangs(), code])];
  await api('settings_save', {
    body: {
      languages: LANGS.map((l) => l.code)
        .filter((c) => langs.includes(c))
        .join(','),
    },
  });
  meInfo.languages = LANGS.map((l) => l.code).filter((c) => langs.includes(c));
  toast(`${LANG[code].native} added — the bot now also replies in ${LANG[code].name}`);
  document.dispatchEvent(new CustomEvent('langs-changed', { detail: meInfo.languages }));
}
/**
 * A clean language chooser: a bottom sheet on phones, a small centred panel on computers. Each row shows
 * the language in its own script, its English name and a sample question (each on its own line, so
 * right-to-left scripts such as Arabic stay readable). Opens above any dialog without closing it.
 * Resolves with the chosen code, or null if cancelled.
 */
const LANG_BADGE = {
  en: 'En',
  ml: 'മ',
  mg: 'Mg',
  hi: 'हि',
  ar: 'ع',
  ta: 'த',
  te: 'తె',
  kn: 'ಕ',
  bn: 'বা',
  gu: 'ગુ',
  pa: 'ਪੰ',
};
function pickLanguage(
  available,
  { title = 'Add a language', sub = 'The bot will also understand and reply in it.' } = {},
) {
  return new Promise((resolve) => {
    const wrap = document.createElement('div');
    wrap.className = 'lang-sheet-wrap';
    wrap.innerHTML = `<div class="lang-sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="lang-sheet-grip"></div>
        <div class="lang-sheet-head"><div><h3>${esc(title)}</h3><p>${esc(sub)}</p></div>
          <button type="button" class="icon-btn" data-x aria-label="Close">${ic('x')}</button></div>
        <div class="lang-sheet-list">${
          available.length
            ? available
                .map(
                  (l) => `<button type="button" class="lang-opt" data-code="${l.code}">
                <span class="lang-opt-badge" lang="${l.code === 'mg' ? 'en' : l.code}">${esc(LANG_BADGE[l.code] || l.name.slice(0, 2))}</span>
                <span class="lang-opt-text"><b><bdi lang="${l.code === 'mg' ? 'en' : l.code}">${esc(l.native)}</bdi>${l.native !== l.name ? `<em>${esc(l.name)}</em>` : ''}</b>
                  <small dir="${l.rtl ? 'rtl' : 'ltr'}" lang="${l.code === 'mg' ? 'en' : l.code}">${esc(l.sample)}</small></span>
                <span class="lang-opt-add">${ic('plus', 'sm')}</span></button>`,
                )
                .join('')
            : `<p class="muted" style="padding:16px 4px">All languages are already added.</p>`
        }</div></div>`;
    const done = (v) => {
      wrap.classList.add('closing');
      document.removeEventListener('keydown', onKey, true);
      setTimeout(() => wrap.remove(), 160);
      resolve(v);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        done(null);
      }
    };
    wrap.addEventListener('mousedown', (e) => e.target === wrap && done(null));
    $('[data-x]', wrap).onclick = () => done(null);
    $$('.lang-opt', wrap).forEach((b) => (b.onclick = () => done(b.dataset.code)));
    document.addEventListener('keydown', onKey, true);
    document.body.append(wrap);
    requestAnimationFrame(() => wrap.classList.add('open'));
    setTimeout(() => $('.lang-opt', wrap)?.focus({ preventScroll: true }), 60);
  });
}

/** "＋ Add a language…" from any message box: choose it in the sheet, then turn it on for the business. */
async function addLanguagePicker() {
  const code = await pickLanguage(LANGS.filter((l) => !enabledLangs().includes(l.code)));
  if (!code) return;
  try {
    await addLanguage(code);
  } catch (e) {
    fail(e);
  }
}

/** Wire every .lang-field inside root: the dropdown shows that language's box. */
function bindLangFields(root) {
  $$('.lang-field', root).forEach((f) => {
    const sel = $('.lf-select', f);
    if (!sel) return;
    let current = sel.value;
    sel.onchange = () => {
      if (sel.value === '__add') {
        sel.value = current;
        return addLanguagePicker();
      }
      current = sel.value;
      $$('.lf-box', f).forEach((b) => b.classList.toggle('hidden', b.dataset.lc !== current));
      const box = $(`.lf-box[data-lc="${current}"]`, f);
      box && box.focus();
    };
    $$('.lf-box', f).forEach(
      (b) =>
        (b.oninput = () => {
          const o = $(`option[value="${b.dataset.lc}"]`, sel);
          if (o) o.textContent = (b.value.trim() ? '✓ ' : '') + o.textContent.replace(/^✓ /, '');
        }),
    );
  });
}

/** Show these languages in every .lang-field inside root (after the language choice changes). */
function setLangFieldLangs(root, langs) {
  $$('.lang-field', root).forEach((f) => {
    const sel = $('.lf-select', f);
    if (!sel || !$$('.lf-box[name]', f).length) return; // answers redraw themselves
    const cur = langs.includes(sel.value) ? sel.value : langs[0];
    const shown = LANGS.filter((l) => langs.includes(l.code));
    const filled = (c) => Boolean(($(`.lf-box[data-lc="${c}"]`, f) || {}).value);
    const tmp = document.createElement('div');
    tmp.innerHTML = langSelect(shown, filled, cur);
    sel.replaceWith(tmp.firstElementChild);
    $$('.lf-box', f).forEach((b) => b.classList.toggle('hidden', b.dataset.lc !== cur));
  });
  bindLangFields(root);
}

// ---------- time zone ----------
const POPULAR_TZ = [
  ['UTC', 'UTC — Coordinated Universal Time'],
  ['Asia/Kolkata', 'India'],
  ['Asia/Dubai', 'United Arab Emirates'],
  ['Asia/Riyadh', 'Saudi Arabia'],
  ['Asia/Qatar', 'Qatar'],
  ['Asia/Kuwait', 'Kuwait'],
  ['Asia/Bahrain', 'Bahrain'],
  ['Asia/Muscat', 'Oman'],
  ['Asia/Singapore', 'Singapore'],
  ['Asia/Kuala_Lumpur', 'Malaysia'],
  ['Asia/Colombo', 'Sri Lanka'],
  ['Asia/Kathmandu', 'Nepal'],
  ['Asia/Dhaka', 'Bangladesh'],
  ['Europe/London', 'United Kingdom'],
  ['America/New_York', 'USA — New York'],
  ['Australia/Sydney', 'Australia — Sydney'],
];
function tzOffset(tz) {
  try {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' })
      .formatToParts(new Date())
      .find((x) => x.type === 'timeZoneName');
    return p ? p.value.replace('GMT', 'UTC').replace(/^UTC$/, 'UTC+0') : '';
  } catch {
    return '';
  }
}
function tzSelect(name, value) {
  let all = [];
  try {
    all = Intl.supportedValuesOf('timeZone');
  } catch {
    all = POPULAR_TZ.map((t) => t[0]);
  }
  if (value && !all.includes(value)) all.unshift(value);
  const inPopular = POPULAR_TZ.some(([tz]) => tz === value);
  const opt = (tz, label, sel) =>
    `<option value="${esc(tz)}" ${sel ? 'selected' : ''}>${esc(label)} (${tzOffset(tz)})</option>`;
  return `<select name="${name}">
    <optgroup label="Popular">${POPULAR_TZ.map(([tz, c]) => opt(tz, tz === 'UTC' ? c : `${c} — ${tz}`, tz === value)).join('')}</optgroup>
    <optgroup label="All time zones">${all
      .filter((tz) => tz !== 'UTC')
      .map((tz) => opt(tz, tz.replace(/_/g, ' '), tz === value && !inPopular))
      .join('')}</optgroup>
  </select>`;
}

// ---------- pagination ----------
/** Items on one page. */
const pageSlice = (list, page, per) => list.slice((page - 1) * per, page * per);
/**
 * Page switcher under a list: « 1 2 3 … 9 » with "21–40 of 180".
 * Calls onPage(n) when a page is picked. Renders nothing when everything fits on one page.
 */
function pager(el, { total, page, per, onPage, label = 'items' }) {
  if (!el) return;
  const pages = Math.max(1, Math.ceil(total / per));
  if (pages <= 1) {
    el.innerHTML = '';
    return;
  }
  page = Math.min(Math.max(1, page), pages);
  const nums = [];
  for (let i = 1; i <= pages; i++)
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== '…') nums.push('…');
  el.innerHTML = `<nav class="pager" aria-label="Pages">
    <span class="muted small">${(page - 1) * per + 1}–${Math.min(page * per, total)} of ${total} ${label}</span>
    <div class="pager-btns">
      <button type="button" class="icon-btn sm" data-pg="${page - 1}" ${page === 1 ? 'disabled' : ''} aria-label="Previous page">${ic('left', 'sm')}</button>
      ${nums.map((n) => (n === '…' ? '<span class="pg-gap">…</span>' : `<button type="button" class="pg ${n === page ? 'on' : ''}" data-pg="${n}">${n}</button>`)).join('')}
      <button type="button" class="icon-btn sm" data-pg="${page + 1}" ${page === pages ? 'disabled' : ''} aria-label="Next page">${ic('right', 'sm')}</button>
    </div></nav>`;
  $$('[data-pg]', el).forEach(
    (b) =>
      (b.onclick = () => {
        onPage(Number(b.dataset.pg));
        el.closest('.page')?.scrollTo({ top: 0, behavior: 'smooth' });
      }),
  );
}

// ---------- {{variables}}: tap to insert, with what each one means ----------
const VARS = {
  message: [
    ['{{greeting}}', 'Good morning / afternoon / evening — by your time zone, in the customer’s language'],
    ['{{name}}', 'Customer’s first name (from WhatsApp, or the name you saved)'],
    ['{{business}}', 'Your business name (Settings → General)'],
    ['{{persona}}', 'Your assistant’s name, e.g. Riya'],
    ['{{phone}}', 'Customer’s WhatsApp number'],
  ],
  product: [
    ['{{name}}', 'Customer’s first name'],
    ['{{product}}', 'This product’s name'],
    ['{{price}}', 'This product’s price'],
    ['{{greeting}}', 'Good morning / afternoon / evening'],
    ['{{business}}', 'Your business name'],
  ],
};
function varBar(set = 'message') {
  const list = VARS[set] || VARS.message;
  return `<div class="vars"><span class="vars-label">${ic('braces', 'xs')} Insert</span>${list
    .map(([v, t]) => `<button type="button" class="var-chip" data-var="${v}" title="${esc(t)}">${v}</button>`)
    .join('')}
    <details class="vars-help"><summary>What do these mean?</summary><dl>${list
      .map(([v, t]) => `<div><dt><code>${v}</code></dt><dd>${esc(t)}</dd></div>`)
      .join(
        '',
      )}</dl><p class="muted small">Tap one to add it where your cursor is (it's also copied). The customer sees the real value, e.g. “Good morning Rahul! Welcome to Kerala Silks”.</p></details></div>`;
}
// One listener for every chip: insert into the visible box of that field, at the cursor
let lastBox = null;
document.addEventListener('focusin', (e) => {
  if (e.target.matches('textarea, input[type=text], input:not([type])')) lastBox = e.target;
});
document.addEventListener('click', (e) => {
  const chip = e.target.closest('.var-chip');
  if (!chip) return;
  const scope = chip.closest('.lang-field, .action, .field, .a-body') || document;
  const boxes = $$('textarea, input[type=text], input:not([type])', scope).filter(
    (b) => b.offsetParent !== null && !b.readOnly,
  );
  const box = boxes.includes(lastBox) ? lastBox : boxes[0];
  const v = chip.dataset.var;
  navigator.clipboard?.writeText(v).catch(() => {});
  if (!box) return toast(`Copied ${v}`);
  const a = box.selectionStart ?? box.value.length,
    b = box.selectionEnd ?? box.value.length;
  box.value = box.value.slice(0, a) + v + box.value.slice(b);
  box.focus();
  box.setSelectionRange(a + v.length, a + v.length);
  box.dispatchEvent(new Event('input', { bubbles: true }));
});
