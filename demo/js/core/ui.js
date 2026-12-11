/* Toasts, dialogs and page building blocks shared by every screen. */
'use strict';

// ---------------- toasts & dialogs ----------------
function toast(msg, error = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (error ? ' error' : '');
  t.innerHTML = ic(error ? 'alert' : 'check') + `<span>${esc(msg)}</span>`;
  $('#toasts').append(t);
  setTimeout(() => t.remove(), error ? 6000 : 2600);
}
const fail = (e) => toast(e.message || String(e), true);

let onModalClose = null;
function modal({ title, body, foot = '', wide = false }) {
  const sheet = $('#sheet');
  sheet.style.maxWidth = wide ? '760px' : '';
  sheet.innerHTML = `${title !== undefined ? `<div class="sheet-head"><h2>${title}</h2><button class="icon-btn" data-close aria-label="Close">${ic('x')}</button></div>` : ''}
    <div class="sheet-body">${body}</div>${foot ? `<div class="sheet-foot">${foot}</div>` : ''}`;
  $('#modal').classList.remove('hidden');
  $$('[data-close]', sheet).forEach((b) => (b.onclick = closeModal));
  return sheet;
}
function closeModal() {
  $('#modal').classList.add('hidden');
  $('#sheet').innerHTML = '';
  if (onModalClose) {
    const f = onModalClose;
    onModalClose = null;
    f();
  }
}
$('#modal').addEventListener('mousedown', (e) => {
  if (e.target.id === 'modal') closeModal();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !$('#modal').classList.contains('hidden')) closeModal();
});

function ask(title, text, { ok = 'OK', danger = false } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const s = modal({
      title,
      body: `<p class="muted" style="margin-top:8px">${text}</p>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn ${danger ? 'danger solid' : 'primary'}" id="askOk">${ok}</button>`,
    });
    onModalClose = () => {
      if (!done) resolve(false);
    };
    $('#askOk', s).onclick = () => {
      done = true;
      closeModal();
      resolve(true);
    };
  });
}
function askText(title, label, { type = 'text', ok = 'Save' } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const s = modal({
      title,
      body: `<label class="field"><span>${label}</span><input id="askIn" type="${type}"></label>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="askOk">${ok}</button>`,
    });
    onModalClose = () => {
      if (!done) resolve(null);
    };
    const go = () => {
      done = true;
      const v = $('#askIn', s).value;
      closeModal();
      resolve(v);
    };
    $('#askOk', s).onclick = go;
    $('#askIn', s).onkeydown = (e) => {
      if (e.key === 'Enter') go();
    };
    setTimeout(() => $('#askIn', s).focus(), 50);
  });
}

/** Small grey help text shown under a form field. */
const hint = (text) => (text ? `<small class="hint">${text}</small>` : '');
