/* Editor for answers to customer questions (per product and business-wide). */
'use strict';

// Answers editor (per product, and business-wide)
let intentMeta = null;
async function loadIntents() {
  if (!intentMeta) {
    const r = await api('faq');
    intentMeta = r.intents;
  }
  return intentMeta;
}
const PRODUCT_Q = [
  'price',
  'stock',
  'size',
  'colour',
  'material',
  'discount',
  'delivery',
  'payment',
  'returns',
  'custom',
];
const BUSINESS_Q = ['delivery', 'payment', 'returns', 'location', 'hours', 'discount', 'custom'];
const intentLabel = (k) => (k === 'custom' ? 'Custom question' : intentMeta && intentMeta[k] ? intentMeta[k].label : k);
const INTENT_ICON = {
  price: 'tag',
  stock: 'check',
  size: 'grid',
  colour: 'sparkle',
  material: 'shield',
  discount: 'flame',
  media: 'image',
  order: 'bag',
  delivery: 'send',
  payment: 'key',
  returns: 'refresh',
  location: 'pin',
  hours: 'clock',
  custom: 'chat',
};

const EXAMPLE = {
  delivery: 'We deliver all over India in 3–5 days 🚚',
  payment: 'UPI, Google Pay, cards and cash on delivery 💳',
  returns: 'Easy 7-day returns if anything is not right 🙏',
  location: 'MG Road, Kochi — open 10 am to 8 pm 📍',
  hours: 'We are open every day, 10 am to 8 pm ⏰',
  discount: '10% off on your first order 🎉',
  price: 'Just ₹3,250 — free delivery included 😊',
  stock: 'Yes, in stock and ready to ship ✅',
  size: 'Free size, 5.5 m with blouse piece',
  colour: 'Red, maroon and royal blue 😍',
  material: 'Pure handloom cotton',
  custom: 'Your reply…',
};

function answersEditor(el, list, allowed) {
  const ctls = [];
  const draw = () => {
    ctls.forEach((c) => c.stop());
    ctls.length = 0;
    const langs = enabledLangs();
    const missing = allowed.filter((k) => k !== 'custom' && !list.some((a) => a.intent === k));
    el.innerHTML =
      (list.length
        ? ''
        : `<div class="empty-mini">${ic('chat', 'lg')}<p>No answers yet — tap a topic below to add one.</p></div>`) +
      list
        .map((a, i) => {
          // languages with a tab: the ones you reply in, plus any that already have text
          const shown = LANGS.filter((l) => langs.includes(l.code) || a[langKey('text', l.code)]);
          const words =
            a.intent === 'custom'
              ? `<label class="field"><span>Customers ask with words like</span><input data-k="words" value="${esc(a.words || '')}" placeholder="blouse, stitching, tailor">${hint('Separate with commas. Any language.')}</label>`
              : `<div class="asks"><span>Customers ask like</span>${(intentMeta[a.intent]?.words || [])
                  .slice(0, 6)
                  .map((w) => `<em>${esc(w)}</em>`)
                  .join('')}<em>…</em></div>`;
          return `<div class="answer" data-i="${i}">
        <div class="ahead"><span class="aico">${ic(INTENT_ICON[a.intent] || 'chat', 'sm')}</span>
          <select data-k="intent" class="grow" aria-label="Topic">${allowed.map((k) => `<option value="${k}" ${k === a.intent ? 'selected' : ''}>${intentLabel(k)}</option>`).join('')}</select>
          <button type="button" class="icon-btn sm" data-rm title="Remove answer">${ic('trash', 'sm')}</button></div>
        ${words}
        <div class="lang-field">
          <div class="lf-head"><span>Bot replies</span><div class="lf-tabs ${shown.length < 2 ? 'hidden' : ''}">${shown
            .map(
              (l, j) =>
                `<button type="button" class="lf-tab ${j === 0 ? 'on' : ''}" data-lc="${l.code}" title="${l.name}">${l.native}<i class="${a[langKey('text', l.code)] ? 'full' : ''}"></i></button>`,
            )
            .join('')}</div></div>
          ${shown
            .map(
              (l, j) =>
                `<textarea class="lf-box ${j === 0 ? '' : 'hidden'}" data-k="${langKey('text', l.code)}" data-lc="${l.code}" rows="2" ${langAttrs(l.code)} placeholder="${l.code === 'en' ? 'e.g. ' + (EXAMPLE[a.intent] || '') : l.name + ' reply (optional — English is used if empty)'}">${esc(a[langKey('text', l.code)] || '')}</textarea>`,
            )
            .join('')}
        </div>
        <div class="voice-row"><span class="muted small">${ic('mic', 'sm')} Voice note <em>optional</em></span><div class="vslot"></div></div>
      </div>`;
        })
        .join('') +
      `<div class="add-topics"><span class="muted small">Add an answer about</span><div class="chips wrap">${missing.map((k) => `<button type="button" class="chip" data-add="${k}">${ic(INTENT_ICON[k] || 'plus')}${intentLabel(k)}</button>`).join('')}
        <button type="button" class="chip" data-add="custom">${ic('plus')}Something else</button></div></div>
       <p class="muted small tip">${ic('sparkle', 'xs')} Tip: write 2–3 versions of a reply separated by a line with <code>---</code> — the bot picks one at random, so it never sounds repetitive.</p>`;
    bindLangFields(el);
    $$('.answer', el).forEach((row) => {
      const a = list[Number(row.dataset.i)];
      $$('[data-k]', row).forEach((inp) =>
        inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => {
          a[inp.dataset.k] = inp.value;
          if (inp.dataset.k === 'intent') draw();
        }),
      );
      $('[data-rm]', row).onclick = () => {
        list.splice(Number(row.dataset.i), 1);
        draw();
      };
      ctls.push(
        voiceInput($('.vslot', row), {
          file: a.voice,
          onChange: (f) => {
            a.voice = f;
          },
          compact: true,
        }),
      );
    });
    $$('[data-add]', el).forEach(
      (b) =>
        (b.onclick = () => {
          list.push({ intent: b.dataset.add, text: '', words: '', voice: null });
          draw();
          setTimeout(() => {
            const t = $$('.answer textarea', el).pop();
            if (t) {
              t.scrollIntoView({ block: 'center', behavior: 'smooth' });
              t.focus({ preventScroll: true });
            }
          }, 30);
        }),
    );
  };
  draw();
  return { stop: () => ctls.forEach((c) => c.stop()) };
}

/** Does an answer have anything to send? */
const answerFilled = (a) => Boolean(a.voice || a.image || LANGS.some((l) => (a[langKey('text', l.code)] || '').trim()));
