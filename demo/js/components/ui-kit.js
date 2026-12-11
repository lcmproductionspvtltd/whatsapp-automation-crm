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
function langField(
  key,
  label,
  values,
  { rows = 3, hintText = '', langs = enabledLangs(), input = false, vars = false } = {},
) {
  const shown = LANGS.filter((l) => langs.includes(l.code));
  const first = shown[0] ? shown[0].code : 'en';
  return `<div class="field lang-field" data-lf="${key}">
    <div class="lf-head"><span>${label}</span>
      <div class="lf-tabs ${shown.length < 2 ? 'hidden' : ''}">${LANGS.map(
        (l) =>
          `<button type="button" class="lf-tab ${l.code === first ? 'on' : ''} ${langs.includes(l.code) ? '' : 'hidden'}" data-lc="${l.code}" title="${l.name}">${l.native}<i class="${values[langKey(key, l.code)] ? 'full' : ''}"></i></button>`,
      ).join('')}</div></div>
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
/** Make every .lang-field inside root switch boxes, and mark languages that have text. */
function bindLangFields(root) {
  $$('.lang-field', root).forEach((f) => {
    $$('.lf-tab', f).forEach(
      (t) =>
        (t.onclick = () => {
          $$('.lf-tab', f).forEach((x) => x.classList.toggle('on', x === t));
          $$('.lf-box', f).forEach((b) => b.classList.toggle('hidden', b.dataset.lc !== t.dataset.lc));
          const box = $(`.lf-box[data-lc="${t.dataset.lc}"]`, f);
          box && box.focus();
        }),
    );
    $$('.lf-box', f).forEach(
      (b) =>
        (b.oninput = () => $(`.lf-tab[data-lc="${b.dataset.lc}"] i`, f).classList.toggle('full', !!b.value.trim())),
    );
  });
}
/** Show only these languages in every .lang-field inside root (after the language choice changes). */
function setLangFieldLangs(root, langs) {
  $$('.lang-field', root).forEach((f) => {
    $$('.lf-tab', f).forEach((t) => t.classList.toggle('hidden', !langs.includes(t.dataset.lc)));
    $('.lf-tabs', f).classList.toggle('hidden', langs.length < 2);
    const cur = $('.lf-tab.on', f);
    if (!cur || !langs.includes(cur.dataset.lc)) $(`.lf-tab[data-lc="${langs[0]}"]`, f)?.click();
  });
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
