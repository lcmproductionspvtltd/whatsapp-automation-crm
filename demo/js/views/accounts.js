/* Owner: accounts and the Meta app. */
'use strict';

// ACCOUNTS (owner)
views.accounts = async () => {
  $('#view').innerHTML = page(
    pageHead(
      'Accounts',
      'Each account has its own login, WhatsApp number, chats, products and flows.',
      `<button class="btn primary" id="addA">${ic('plus', 'sm')} Create account</button>`,
    ),
    `<div class="card" style="margin-bottom:16px;padding:6px 20px 18px"><label class="switch"><input type="checkbox" id="allowSignup"><span>Open sign-up<small>Anyone can create an account from the login page</small></span></label></div>
     <div class="card" id="metaCard" style="margin-bottom:16px">${loading()}</div>
     <div class="card" id="aiCard" style="margin-bottom:16px">${loading()}</div>
     <div class="card" id="cloudCard" style="margin-bottom:16px">${loading()}</div>
     <div id="alist">${loading()}</div>`,
  );
  api('platform')
    .then((P) => {
      $('#metaCard').innerHTML =
        `<div class="card-head"><div class="ico">${ic('plug')}</div><div class="grow"><h3>Meta app — one-click connect & coexistence</h3><p class="muted small">${P.app_id && P.config_id ? '✅ Active: every account sees “Connect in one click”.' : 'Add your Meta Tech Provider app so accounts can connect with Meta’s official popup, including numbers already on the WhatsApp Business app.'}</p></div></div>
      <form id="pForm2"><div class="grid2">
        <label class="field"><span>App ID</span><input name="app_id" value="${esc(P.app_id)}" inputmode="numeric" placeholder="From App settings → Basic">${hint('Meta for Developers → your app → App settings → Basic → App ID.')}</label>
        <label class="field"><span>Embedded Signup configuration ID</span><input name="config_id" value="${esc(P.config_id)}" inputmode="numeric" placeholder="From Facebook Login for Business">${hint('Facebook Login for Business → Configurations → your “Embedded Signup” configuration → Configuration ID.')}</label>
        <label class="field"><span>App secret</span><input name="app_secret" value="${P.has_secret ? '••••••••' : ''}" placeholder="From App settings → Basic" autocomplete="off">${hint('App settings → Basic → App secret (click Show). Used to finish sign-ups and to verify webhooks.')}</label>
        <label class="field"><span>Graph API version</span><input name="graph_version" value="${esc(P.graph_version)}">${hint('Leave as is unless Meta retires this version.')}</label></div>
        <label class="field"><span>Webhook callback URL</span><div class="copy"><input readonly id="pwh" value="${esc(P.webhook_url)}"><button type="button" class="btn" data-copy2="pwh">${ic('copy', 'sm')}</button></div>${hint('Paste in Meta app → WhatsApp → Configuration → Webhook → Callback URL.')}</label>
        <label class="field"><span>Verify token</span><div class="copy"><input readonly id="pvt" value="${esc(P.verify_token)}"><button type="button" class="btn" data-copy2="pvt">${ic('copy', 'sm')}</button></div>${hint('Paste in the same Webhook form → Verify token.')}</label>
        <div class="note">${ic('info', 'sm')}<span>Subscribe the webhook to: <b>messages, smb_message_echoes, history, smb_app_state_sync, account_update</b>. Add <b>${esc(P.origin.replace(/^https?:\/\//, ''))}</b> to App Domains and to “Allowed domains for the JavaScript SDK”.</span></div>
        <button class="btn primary" style="margin-top:14px">${ic('check', 'sm')} Save Meta app</button></form>`;
      $$('[data-copy2]', $('#metaCard')).forEach(
        (b) =>
          (b.onclick = () => {
            const i = $('#' + b.dataset.copy2);
            i.select();
            navigator.clipboard?.writeText(i.value).catch(() => {});
            toast('Copied');
          }),
      );
      drawSharedAi(P.ai);
      drawCloudBackup();
      $('#pForm2').onsubmit = async (e) => {
        e.preventDefault();
        try {
          await api('platform_save', { body: Object.fromEntries(new FormData(e.target)) });
          meInfo = await api('me');
          toast('Meta app saved');
          views.accounts();
        } catch (err) {
          fail(err);
        }
      };
    })
    .catch((e) => {
      $('#metaCard').innerHTML = `<p class="err">${esc(e.message)}</p>`;
    });
  $('#addA').onclick = accountModal;
  try {
    const r = await api('accounts');
    $('#allowSignup').checked = r.allow_signup;
    $('#allowSignup').onchange = async (e) => {
      try {
        await api('signup_toggle', { body: { allow_signup: e.target.checked } });
        toast(e.target.checked ? 'Sign-up is open' : 'Sign-up is closed');
      } catch (err) {
        fail(err);
      }
    };
    $('#alist').innerHTML =
      `<div class="tbl-wrap"><table><thead><tr><th>Account</th><th class="hide-sm">WhatsApp</th><th class="hide-sm">Contacts</th><th></th></tr></thead><tbody>${r.accounts
        .map(
          (a) => `
      <tr><td><div class="cell-user">${avatar({ ...a, wa_id: a.username, name: a.business || a.name }, 'sm')}<div><b>${esc(a.username)}</b> ${a.role === 'owner' ? '<span class="pill">owner</span>' : ''}<div class="muted small">${esc(a.business || a.name || '')}</div></div></div></td>
      <td class="hide-sm">${a.connected ? `<span class="pill">${ic('check')}${esc(a.phone || 'connected')}</span>` : '<span class="pill gray">not connected</span>'}</td><td class="hide-sm">${a.contacts}</td>
      <td style="white-space:nowrap;text-align:right"><button class="btn sm" data-pw="${a.id}">${ic('key', 'sm')}<span class="hide-sm">Reset password</span></button>
      ${a.id !== me.id ? `<button class="icon-btn sm" data-del="${a.id}" title="Delete">${ic('trash', 'sm')}</button>` : ''}</td></tr>`,
        )
        .join('')}</tbody></table></div>`;
    $$('[data-pw]').forEach(
      (b) =>
        (b.onclick = async () => {
          const pw = await askText('Reset password', 'New password (at least 6 characters)', { type: 'password' });
          if (!pw) return;
          try {
            await api('account_password', { body: { id: Number(b.dataset.pw), password: pw } });
            toast('Password changed');
          } catch (e) {
            fail(e);
          }
        }),
    );
    $$('[data-del]').forEach(
      (b) =>
        (b.onclick = async () => {
          if (
            !(await ask(
              'Delete account?',
              'This deletes the account and ALL its chats, contacts and products. It cannot be undone.',
              { ok: 'Delete account', danger: true },
            ))
          )
            return;
          try {
            await api('account_delete', { body: { id: Number(b.dataset.del) } });
            views.accounts();
          } catch (e) {
            fail(e);
          }
        }),
    );
  } catch (e) {
    fail(e);
  }
};
function accountModal() {
  const s = modal({
    title: 'Create account',
    body: `<form id="aForm"><label class="field"><span>Business name</span><input name="business"></label>
      <label class="field"><span>Person's name</span><input name="name"></label>
      <div class="grid2"><label class="field"><span>Username</span><input name="username" required autocapitalize="none"></label>
      <label class="field"><span>Password</span><input name="password" type="password" minlength="6" required autocomplete="new-password"></label></div>
      <p class="err" id="aErr"></p></form>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="aSave">Create account</button>`,
  });
  $('#aSave', s).onclick = async () => {
    const f = $('#aForm', s);
    if (!f.reportValidity()) return;
    try {
      await api('account_create', { body: Object.fromEntries(new FormData(f)) });
      closeModal();
      toast('Account created');
      views.accounts();
    } catch (err) {
      $('#aErr', s).textContent = err.message;
    }
  };
}

// Owner: one AI account shared with every business on this server
async function drawSharedAi(A) {
  const box = $('#aiCard');
  if (!box) return;
  const info = await api('ai_info').catch(() => ({ providers: {} }));
  const P = info.providers;
  box.innerHTML = `<div class="card-head"><div class="ico">${ic('bot')}</div><div class="grow"><h3>Shared AI for all businesses</h3><p class="muted small">Connect one AI account (OpenAI / ChatGPT, Claude, Gemini…) and let every business use it — they just pick “Shared AI” in Settings → AI brain. Off until you switch it on.</p></div></div>
    <form id="sharedAi">
      <label class="switch"><input type="checkbox" name="share" ${A.share ? 'checked' : ''}><span>Share this AI with all businesses<small>Each business still decides if and how the AI answers its customers.</small></span></label>
      <div class="grid2">
        <label class="field"><span>Provider</span><select name="provider">${Object.entries(P)
          .map(([k, v]) => `<option value="${k}" ${A.provider === k ? 'selected' : ''}>${esc(v.name)}</option>`)
          .join('')}</select></label>
        <label class="field"><span>API key</span><input name="api_key" type="password" autocomplete="off" value="${esc(A.api_key)}" placeholder="Paste the key"></label>
        <label class="field"><span>Model</span><div class="copy"><input name="model" list="sharedModels" value="${esc(A.model || '')}" placeholder="Leave empty for the recommended one"><button type="button" class="btn" id="sharedLoad">${ic('refresh', 'sm')}<span class="hide-sm">Load models</span></button></div><datalist id="sharedModels"></datalist></label>
        <label class="field"><span>Replies per business per day</span><div class="unit-input"><input name="limit" type="number" min="1" value="${esc(A.limit || 200)}"><em>replies</em></div>${hint('Protects your bill: each business can use at most this many AI replies a day.')}</label>
      </div>
      <label class="field"><span>API address (only for “Other” or Ollama)</span><input name="base_url" value="${esc(A.base_url || '')}" placeholder="https://…/v1"></label>
      <div class="row wrap" style="gap:8px;margin-top:10px"><button class="btn primary">${ic('check', 'sm')} Save</button><button type="button" class="btn" id="sharedTest">${ic('bot', 'sm')} Test</button><span class="muted small" id="sharedOut"></span></div>
    </form>`;
  const f = $('#sharedAi');
  const body = () => ({
    provider: f.provider.value,
    api_key: f.api_key.value,
    model: f.model.value,
    base_url: f.base_url.value,
    limit: f.limit.value,
    share: f.share.checked,
  });
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api('platform_ai_save', { body: body() });
      toast(f.share.checked ? 'Shared AI saved and switched on' : 'Saved (sharing is off)');
    } catch (err) {
      fail(err);
    }
  };
  $('#sharedLoad').onclick = async () => {
    try {
      const r = await api('platform_ai_models', { body: body() });
      $('#sharedModels').innerHTML = r.models.map((m) => `<option value="${esc(m)}">`).join('');
      toast(`${r.models.length} models found`);
      f.model.focus();
    } catch (e) {
      fail(e);
    }
  };
  $('#sharedTest').onclick = async () => {
    const out = $('#sharedOut');
    out.textContent = 'Asking the AI…';
    try {
      await api('platform_ai_save', { body: body() });
      const r = await api('platform_ai_test', { body: {} });
      out.innerHTML = `${ic('check', 'xs')} AI says: “${esc(r.reply.slice(0, 160))}”`;
    } catch (e) {
      out.innerHTML = `<span style="color:var(--red)">${esc(e.message)}</span>`;
    }
  };
}

// Owner: cloud backup to a private GitHub repository — keeps data safe on hosts without a disk
async function drawCloudBackup() {
  const box = $('#cloudCard');
  if (!box) return;
  let st;
  try {
    st = await api('cloud_backup');
  } catch (e) {
    box.innerHTML = '';
    return;
  }
  const ago = (t) => (t ? `${fmtDay(t)} ${fmtTime(t)}` : '');
  box.innerHTML = `<div class="card-head"><div class="ico">${ic('shield')}</div><div class="grow"><h3>Cloud backup</h3><p class="muted small">For hosting without a disk (Render's free plan wipes files on every restart). Everything — accounts, chats, products, answers, voice notes — is saved to a private GitHub repository a few minutes after changes and when the server stops, and loaded back when it starts.</p></div>
      ${st.enabled ? `<span class="pill ${st.last_error ? 'red' : ''}">${st.last_error ? 'Problem' : 'On'}</span>` : '<span class="pill gray">Off</span>'}</div>
    ${
      st.enabled
        ? `<div class="plain-list"><div>Saving to <code>${esc(st.repo)}</code> · <code>${esc(st.file)}</code></div>
           ${st.last_ok ? `<div>Last saved ${esc(ago(st.last_ok))} · ${Math.max(1, Math.round(st.bytes / 1024))} KB</div>` : '<div>Not saved yet — it saves a few minutes after the next change.</div>'}
           ${st.restored ? `<div>Restored at start-up from the backup of ${esc(ago(st.restored.from))}</div>` : ''}
           ${st.last_error ? `<div style="color:var(--red)">${esc(st.last_error)}</div>` : ''}</div>
           <div class="row wrap" style="gap:8px;margin-top:12px"><button class="btn" id="cloudNow">${ic('refresh', 'sm')} Back up now</button></div>`
        : `<ol class="steps-list">
            <li>On GitHub create a new <b>private</b> repository, e.g. <code>ibill-crm-data</code> (only for backups — never the app's code repository).</li>
            <li>GitHub → Settings → Developer settings → <b>Fine-grained tokens</b> → Generate: only that repository, <b>Contents: Read and write</b>.</li>
            <li>In Render → your service → <b>Environment</b>, add <code>BACKUP_GITHUB_REPO</code> = <code>owner/ibill-crm-data</code> and <code>BACKUP_GITHUB_TOKEN</code> = the token, then Save.</li>
            <li>Render restarts the app; this card then shows <b>On</b>. Keep the repository private — it holds customer chats and your WhatsApp token.</li></ol>`
    }`;
  const now = $('#cloudNow');
  if (now)
    now.onclick = async () => {
      now.disabled = true;
      try {
        await api('cloud_backup_now', { body: {} });
        toast('Backed up ✅');
      } catch (e) {
        fail(e);
      }
      drawCloudBackup();
    };
}
