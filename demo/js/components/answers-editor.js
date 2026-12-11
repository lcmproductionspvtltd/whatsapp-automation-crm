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

function answersEditor(el, list, allowed, { placeholderProduct = false } = {}) {
  const ctls = [];
  const draw = () => {
    ctls.forEach((c) => c.stop());
    ctls.length = 0;
    const missing = allowed.filter((k) => k !== 'custom' && !list.some((a) => a.intent === k));
    el.innerHTML =
      list
        .map(
          (a, i) => `
      <div class="answer" data-i="${i}">
        <div class="ahead"><span class="aico">${ic(INTENT_ICON[a.intent] || 'chat', 'sm')}</span>
          <select data-k="intent" class="grow">${allowed.map((k) => `<option value="${k}" ${k === a.intent ? 'selected' : ''}>${intentLabel(k)}</option>`).join('')}</select>
          <button type="button" class="icon-btn sm" data-rm title="Remove">${ic('trash', 'sm')}</button></div>
        ${
          a.intent === 'custom'
            ? `<input data-k="words" value="${esc(a.words || '')}" placeholder="Words customers use — comma separated, e.g. blouse, stitching, tailor">`
            : `<div class="hint">${ic('info', 'xs')} Understands: ${esc((intentMeta[a.intent]?.words || []).slice(0, 9).join(', '))}…</div>`
        }
        <textarea data-k="text" rows="2" placeholder="${placeholderProduct ? 'English reply — e.g. It comes in red, maroon and royal blue 😍' : 'English reply — e.g. We deliver all over India in 3–5 days 🚚'}">${esc(a.text || '')}</textarea>
        <textarea data-k="text_ml" rows="2" lang="ml" class="ml" placeholder="${placeholderProduct ? 'മലയാളം മറുപടി (optional) — ഉദാ: ചുവപ്പ്, മറൂൺ, നീല നിറങ്ങളിൽ ലഭ്യമാണ് 😍' : 'മലയാളം മറുപടി (optional) — ഉദാ: 3–5 ദിവസത്തിനുള്ളിൽ ഡെലിവറി 🚚'}">${esc(a.text_ml || '')}</textarea>
        <div class="vslot"></div>
      </div>`,
        )
        .join('') +
      `<div class="chips wrap" style="margin-top:10px">${missing.map((k) => `<button type="button" class="chip" data-add="${k}">${ic('plus')}${intentLabel(k)}</button>`).join('')}
        <button type="button" class="chip" data-add="custom">${ic('plus')}Custom question</button></div>
       <p class="muted small" style="margin-top:8px">Customers who write in Malayalam get the Malayalam reply (if you add one). Tip: add more versions of a reply on new lines separated by <code>---</code> and the bot picks one at random, so it never sounds repetitive.</p>`;
    $$('.answer', el).forEach((row) => {
      const a = list[Number(row.dataset.i)];
      $$('[data-k]', row).forEach(
        (inp) =>
          (inp.oninput = inp.onchange =
            () => {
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
            t && t.focus();
          }, 30);
        }),
    );
  };
  draw();
  return { stop: () => ctls.forEach((c) => c.stop()) };
}
