/* Login, optional sign-up, and the required password change after the first login. */
'use strict';

let me = null;
let meInfo = {};
let signupMode = false;

/** Shared two-column layout: brand panel + form panel. */
function authLayout(formHtml) {
  return `
    <div class="auth">
      <section class="auth-hero">
        <div class="brand-row"><div class="logo"><img src="icons/logo.png" alt=""></div><span>iBill <b>WhatsApp CRM</b></span></div>
        <div>
          <h1>Turn WhatsApp chats into <em>sales</em> — on autopilot.</h1>
          <p class="lead">Answer every product question instantly with photos, prices and your own recorded voice notes. Step in yourself whenever you want.</p>
          <div class="features">
            <div class="feature"><div class="ico">${ic('bot')}</div><div><b>Smart auto-replies</b><span>11 languages — English, Malayalam, Manglish, Hindi, Arabic, Tamil and more. Optional AI.</span></div></div>
            <div class="feature"><div class="ico">${ic('mic')}</div><div><b>Voice notes</b><span>Record once; the bot sends it to every interested customer.</span></div></div>
            <div class="feature"><div class="ico">${ic('shield')}</div><div><b>Official WhatsApp API</b><span>Built-in limits keep your business number in good standing.</span></div></div>
          </div>
        </div>
        <div class="auth-foot">${ic('lock', 'sm')} Your data stays on your own server.</div>
      </section>
      <section class="auth-panel">${formHtml}</section>
    </div>`;
}

const passwordField = (name, label, autocomplete, help = '') => `
  <label class="field"><span>${label}</span>
    <div class="input-icon pw-wrap">${ic('lock', 'sm')}<input name="${name}" type="password" required autocomplete="${autocomplete}">
      <button type="button" class="icon-btn" data-eye aria-label="Show password">${ic('eye', 'sm')}</button></div>${hint(help)}</label>`;

function bindEyes(root) {
  $$('[data-eye]', root).forEach((b) => {
    b.onclick = () => {
      const input = b.parentElement.querySelector('input');
      input.type = input.type === 'password' ? 'text' : 'password';
    };
  });
}

function showAuth(signup = false) {
  signupMode = Boolean(signup && meInfo.allow_signup);
  stopPolling();
  $('#root').innerHTML = authLayout(`
    <form class="auth-card" id="authForm" method="post" action="/login" autocomplete="on">
      <div class="auth-card-head"><img src="icons/logo.png" alt="" class="auth-logo"><span>iBill <b>WhatsApp CRM</b></span></div>
      <h2>${signupMode ? 'Create your account' : 'Welcome back'}</h2>
      <p class="sub">${signupMode ? 'Then connect your WhatsApp number.' : 'Log in to your WhatsApp inbox.'}</p>
      ${
        signupMode
          ? `
        <label class="field"><span>Business name</span><input name="business">${hint('Your shop or company name, used in greetings.')}</label>
        <label class="field"><span>Your name</span><input name="name" autocomplete="name"></label>`
          : ''
      }
      <label class="field"><span>Username</span><div class="input-icon">${ic('user', 'sm')}<input name="username" id="username" required autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"></div>
        ${signupMode ? hint('3–32 letters, numbers, dot, dash or underscore.') : ''}</label>
      ${passwordField('password', 'Password', signupMode ? 'new-password' : 'current-password', signupMode ? 'At least 8 characters, with letters and numbers.' : '')}
      <button class="btn primary block auth-btn" id="authBtn">${signupMode ? 'Create account' : 'Log in'}${ic('right', 'sm')}</button>
      <p class="err" id="authErr"></p>
      <p class="auth-switch">${
        signupMode
          ? 'Already have an account? <button type="button" class="link" id="authToggle">Log in</button>'
          : meInfo.allow_signup
            ? 'New here? <button type="button" class="link" id="authToggle">Create an account</button>'
            : ''
      }</p>
      <div class="auth-trust"><span>${ic('shield', 'sm')}Official WhatsApp Business API</span><i></i><span>${ic('lock', 'sm')}Secure login</span></div>
    </form>`);
  bindEyes($('#authForm'));
  const toggle = $('#authToggle');
  if (toggle) toggle.onclick = () => showAuth(!signupMode);
  $('#authForm').onsubmit = async (e) => {
    e.preventDefault();
    $('#authErr').textContent = '';
    const btn = $('#authBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spin"></span>';
    try {
      const f = Object.fromEntries(new FormData(e.target));
      await api(signupMode ? 'signup' : 'login', { body: f });
      await savePassword(f.username, f.password, f.name);
      await boot(signupMode ? 'setup' : null);
    } catch (err) {
      $('#authErr').textContent = err.message;
      btn.disabled = false;
      btn.innerHTML = (signupMode ? 'Create account' : 'Log in') + ic('right', 'sm');
    }
  };
  setTimeout(() => {
    const first = $('#authForm input');
    if (first && !isPhone()) first.focus();
  }, 50);
  if (!signupMode) offerSavedLogin();
}

// ---------- browser password managers (Google Password Manager, iCloud Keychain, others) ----------
// Fields carry autocomplete="username" / "current-password" so every browser offers to save and fill.
// Chrome / Android also get the Credential Management API: a clean "Save password?" prompt after login
// and the saved login filled in on the next visit.
async function savePassword(id, password, name) {
  try {
    if (window.PasswordCredential && id && password)
      await navigator.credentials.store(new PasswordCredential({ id, password, name: name || id }));
  } catch {
    /* the browser's own save prompt still works */
  }
  // Safari / iCloud Keychain offer to save when the page moves on after a login form
  try {
    history.pushState(null, '', location.pathname + location.search + '#inbox');
  } catch {}
}
async function offerSavedLogin() {
  try {
    if (!window.PasswordCredential || !navigator.credentials) return;
    const c = await navigator.credentials.get({ password: true, mediation: 'optional' });
    const f = $('#authForm');
    if (c && c.password && f && !f.username.value) {
      f.username.value = c.id;
      f.password.value = c.password;
    }
  } catch {}
}

/** First login with the default password: choose your own before using the app. */
function showChangePassword() {
  stopPolling();
  $('#root').innerHTML = authLayout(`
    <form class="auth-card" id="pwForm">
      <div class="auth-card-head"><img src="icons/logo.png" alt="" class="auth-logo"><span>iBill <b>WhatsApp CRM</b></span></div>
      <h2>Set your own password</h2>
      <p class="sub">You logged in with the default password. Choose a new one to protect your WhatsApp inbox.</p>
      <input type="text" name="username" value="${esc((me && me.username) || '')}" autocomplete="username" hidden readonly>
      ${passwordField('current', 'Current password', 'current-password', 'The password you just used to log in.')}
      ${passwordField('password', 'New password', 'new-password', 'At least 8 characters, with letters and numbers.')}
      ${passwordField('confirm', 'Repeat new password', 'new-password')}
      <button class="btn primary block auth-btn" id="pwBtn">Save and continue${ic('right', 'sm')}</button>
      <p class="err" id="pwErr"></p>
      <p class="auth-switch"><button type="button" class="link" id="pwLogout">Log out</button></p>
    </form>`);
  bindEyes($('#pwForm'));
  $('#pwLogout').onclick = logout;
  $('#pwForm').onsubmit = async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target));
    if (f.password !== f.confirm) {
      $('#pwErr').textContent = 'The new passwords do not match';
      return;
    }
    try {
      await api('password', { body: { current: f.current, password: f.password } });
      await savePassword(f.username, f.password);
      toast('Password saved');
      await boot('setup');
    } catch (err) {
      $('#pwErr').textContent = err.message;
    }
  };
}
