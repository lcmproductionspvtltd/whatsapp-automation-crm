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

const ATTACH_ACCEPT = 'image/jpeg,image/png,video/mp4,video/3gpp,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt';
const fileKind = (f) => (/\.(jpe?g|png)$/i.test(f) ? 'image' : /\.(mp4|3gp)$/i.test(f) ? 'video' : 'document');

/**
 * Answers editor (per product and business-wide). Each answer is a collapsible row:
 * topic · reply per language · voice note · attachment. Paged, 8 per page.
 * Returns { stop, add } — add() opens the topic picker.
 */
function answersEditor(el, list, allowed) {
  const ctls = [];
  const PER = 8;
  let open = list.findIndex((a) => !answerFilled(a)); // the first empty answer starts open
  let pg = 1;
  const summary = (a) => {
    const langs = LANGS.filter((l) => (a[langKey('text', l.code)] || '').trim()).map((l) => l.native);
    const first = LANGS.map((l) => a[langKey('text', l.code)]).find((t) => (t || '').trim()) || '';
    return `<span class="a-sum truncate">${first ? esc(first.split(/\n---\n/)[0]) : '<i>No reply yet</i>'}</span>
      <span class="a-badges">${langs.length ? `<span class="pill gray">${ic('globe')}${langs.length}</span>` : ''}${a.voice ? `<span class="pill">${ic('mic')}</span>` : ''}${a.file || a.image ? `<span class="pill blue">${ic('paperclip')}</span>` : ''}</span>`;
  };
  // Topic picker, shown inline under the list (works inside the product pop-up too)
  let picking = false;
  const addPicker = () => {
    picking = !picking;
    draw();
    if (picking) setTimeout(() => $('.topic-grid', el)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 30);
  };
  const pickerHtml = () => {
    const missing = allowed.filter((k) => k !== 'custom' && !list.some((a) => a.intent === k));
    return `<div class="picker"><div class="row"><b class="grow">What will customers ask about?</b><button type="button" class="icon-btn sm" data-pick-x title="Close">${ic('x', 'sm')}</button></div>
      <div class="topic-grid">${[...missing, 'custom']
        .map(
          (k) =>
            `<button type="button" class="topic" data-pick="${k}"><span class="aico">${ic(INTENT_ICON[k] || 'plus', 'sm')}</span><b>${k === 'custom' ? 'Something else' : intentLabel(k)}</b>${k === 'custom' ? '<small>Your own words, e.g. blouse stitching</small>' : `<small>${esc((intentMeta[k]?.words || []).slice(0, 3).join(', '))}…</small>`}</button>`,
        )
        .join('')}</div></div>`;
  };
  const pick = (k) => {
    picking = false;
    list.push({ intent: k, text: '', words: '', voice: null, file: null });
    open = list.length - 1;
    pg = Math.ceil(list.length / PER);
    draw();
    el.dispatchEvent(new Event('input', { bubbles: true }));
    setTimeout(() => {
      const t = $(`.answer[data-i="${open}"] textarea`, el);
      if (t) {
        t.scrollIntoView({ block: 'center', behavior: 'smooth' });
        t.focus({ preventScroll: true });
      }
    }, 40);
  };
  const draw = () => {
    ctls.forEach((c) => c.stop());
    ctls.length = 0;
    const langs = enabledLangs();
    pg = Math.min(pg, Math.max(1, Math.ceil(list.length / PER)));
    const from = (pg - 1) * PER;
    el.innerHTML =
      (list.length ? '' : `<div class="empty-mini">${ic('chat', 'lg')}<p>No answers yet.</p></div>`) +
      list
        .slice(from, from + PER)
        .map((a, j) => {
          const i = from + j;
          const isOpen = i === open;
          const shown = LANGS.filter((l) => langs.includes(l.code) || a[langKey('text', l.code)]);
          const file = a.file || a.image;
          const words =
            a.intent === 'custom'
              ? `<label class="field"><span>Customers ask with words like</span><input data-k="words" value="${esc(a.words || '')}" placeholder="blouse, stitching, tailor">${hint('Separate with commas. Any language.')}</label>`
              : `<div class="asks"><span>Customers ask like</span>${(intentMeta[a.intent]?.words || [])
                  .slice(0, 6)
                  .map((w) => `<em>${esc(w)}</em>`)
                  .join('')}<em>…</em></div>`;
          return `<div class="answer ${isOpen ? 'open' : ''}" data-i="${i}">
        <div class="ahead" data-toggle>
          <span class="aico">${ic(INTENT_ICON[a.intent] || 'chat', 'sm')}</span>
          <div class="a-title grow"><b>${a.intent === 'custom' ? esc(a.words ? a.words.split(',')[0] : 'Custom question') : intentLabel(a.intent)}</b>${isOpen ? '' : summary(a)}</div>
          <span class="a-chev">${ic('chevron', 'sm')}</span>
          <button type="button" class="icon-btn sm" data-rm title="Remove answer">${ic('trash', 'sm')}</button></div>
        ${
          isOpen
            ? `<div class="a-body">
          <label class="field" style="margin-top:0"><span>Topic</span><select data-k="intent">${allowed.map((k) => `<option value="${k}" ${k === a.intent ? 'selected' : ''}>${intentLabel(k)}</option>`).join('')}</select></label>
          ${words}
          <div class="lang-field">
            <div class="lf-head"><span>Bot replies</span>${langSelect(shown, (c) => Boolean(a[langKey('text', c)]), shown[0] && shown[0].code)}</div>
            ${shown
              .map(
                (l, k) =>
                  `<textarea class="lf-box ${k === 0 ? '' : 'hidden'}" data-k="${langKey('text', l.code)}" data-lc="${l.code}" rows="3" ${langAttrs(l.code)} placeholder="${l.code === 'en' ? 'e.g. ' + (EXAMPLE[a.intent] || '') : l.name + ' reply (optional — English is used if empty)'}">${esc(a[langKey('text', l.code)] || '')}</textarea>`,
              )
              .join('')}
            ${varBar(allowed.includes('price') ? 'product' : 'message')}
          </div>
          <div class="a-extras">
            <div class="a-extra"><span class="muted small">${ic('mic', 'sm')} Voice note <em>optional</em></span><div class="vslot"></div></div>
            <div class="a-extra"><span class="muted small">${ic('paperclip', 'sm')} Attachment <em>photo, video or PDF</em></span>
              <div class="att">${
                file
                  ? `${fileKind(file) === 'image' ? `<img src="${media(file)}" alt="">` : `<span class="att-file">${ic(fileKind(file) === 'video' ? 'video' : 'file', 'sm')}<span class="truncate">${esc(a.filename || file)}</span></span>`}
                     <label class="btn sm">${ic('upload', 'sm')} Replace<input type="file" hidden data-att accept="${ATTACH_ACCEPT}"></label><button type="button" class="icon-btn sm" data-att-rm title="Remove attachment">${ic('x', 'sm')}</button>`
                  : `<label class="btn sm">${ic('upload', 'sm')} Attach file<input type="file" hidden data-att accept="${ATTACH_ACCEPT}"></label>`
              }</div></div>
          </div>
          <div class="a-foot"><span class="muted small">Sent in order: text → voice note → attachment.</span><button type="button" class="btn sm" data-done>${ic('check', 'sm')} Done</button></div>
        </div>`
            : ''
        }
      </div>`;
        })
        .join('') +
      `<div id="aPager"></div>
       ${picking ? pickerHtml() : ''}
       <div class="add-topics"><button type="button" class="btn ${picking ? '' : 'primary'}" data-add-answer>${ic(picking ? 'x' : 'plus', 'sm')} ${picking ? 'Cancel' : 'Add answer'}</button>
         <span class="muted small tip">${ic('sparkle', 'xs')} Write 2–3 versions of a reply separated by a line with <code>---</code> — the bot picks one at random.</span></div>`;
    bindLangFields(el);
    pager($('#aPager', el), {
      total: list.length,
      page: pg,
      per: PER,
      label: 'answers',
      onPage: (n) => {
        pg = n;
        open = -1;
        draw();
      },
    });
    $$('.answer', el).forEach((row) => {
      const i = Number(row.dataset.i);
      const a = list[i];
      $('[data-toggle]', row).onclick = (e) => {
        if (e.target.closest('[data-rm]')) return;
        open = open === i ? -1 : i;
        draw();
      };
      $('[data-rm]', row).onclick = async () => {
        if (
          answerFilled(a) &&
          !(await ask('Remove this answer?', 'The bot stops sending it.', { ok: 'Remove', danger: true }))
        )
          return;
        list.splice(i, 1);
        if (open === i) open = -1;
        else if (open > i) open--;
        draw();
        el.dispatchEvent(new Event('input', { bubbles: true }));
      };
      if (i !== open) return;
      $$('[data-k]', row).forEach((inp) =>
        inp.addEventListener(inp.tagName === 'SELECT' ? 'change' : 'input', () => {
          a[inp.dataset.k] = inp.value;
          if (inp.dataset.k === 'intent') draw();
        }),
      );
      $('[data-done]', row).onclick = () => {
        open = -1;
        draw();
      };
      const att = $('[data-att]', row);
      att.onchange = async () => {
        const f = att.files[0];
        if (!f) return;
        toast('Uploading…');
        try {
          a.file = await upload(f, {});
          a.filename = f.name;
          a.image = null;
          draw();
          el.dispatchEvent(new Event('input', { bubbles: true }));
        } catch (err) {
          fail(err);
        }
      };
      const attRm = $('[data-att-rm]', row);
      if (attRm)
        attRm.onclick = () => {
          a.file = null;
          a.image = null;
          a.filename = '';
          draw();
          el.dispatchEvent(new Event('input', { bubbles: true }));
        };
      ctls.push(
        voiceInput($('.vslot', row), {
          file: a.voice,
          onChange: (f) => {
            a.voice = f;
            el.dispatchEvent(new Event('input', { bubbles: true }));
          },
          compact: true,
        }),
      );
    });
    $('[data-add-answer]', el).onclick = addPicker;
    $$('[data-pick]', el).forEach((b) => (b.onclick = () => pick(b.dataset.pick)));
    const px = $('[data-pick-x]', el);
    if (px) px.onclick = addPicker;
  };
  draw();
  // a language was added from any dropdown: show its box in every answer
  const onLangs = () => (el.isConnected ? draw() : document.removeEventListener('langs-changed', onLangs));
  document.addEventListener('langs-changed', onLangs);
  return {
    stop: () => {
      ctls.forEach((c) => c.stop());
      document.removeEventListener('langs-changed', onLangs);
    },
    add: addPicker,
    refresh: draw,
  };
}

/** Does an answer have anything to send? */
const answerFilled = (a) =>
  Boolean(a.voice || a.image || a.file || LANGS.some((l) => (a[langKey('text', l.code)] || '').trim()));
