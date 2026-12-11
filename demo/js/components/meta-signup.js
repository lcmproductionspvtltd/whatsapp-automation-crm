/* Meta Embedded Signup: official one-click connect, incl. coexistence. */
'use strict';

// Meta Embedded Signup — official one-click connect (new number or coexistence)
let fbReady = null;
function loadFacebookSdk(meta) {
  if (fbReady) return fbReady;
  fbReady = new Promise((resolve, reject) => {
    window.fbAsyncInit = () => {
      window.FB.init({
        appId: meta.app_id,
        autoLogAppEvents: true,
        xfbml: false,
        version: meta.graph_version || 'v25.0',
      });
      resolve(window.FB);
    };
    const s = document.createElement('script');
    s.src = 'https://connect.facebook.net/en_US/sdk.js';
    s.async = true;
    s.defer = true;
    s.crossOrigin = 'anonymous';
    s.onerror = () => {
      fbReady = null;
      reject(new Error("Could not load Meta's login window. Check your internet connection or ad-blocker."));
    };
    document.head.append(s);
  });
  return fbReady;
}
/** Opens Meta's official signup popup. coexistence = keep using the WhatsApp Business app on the phone. */
async function metaConnect(coexistence) {
  const meta = meInfo.meta;
  if (!meta) return toast('The owner needs to add the Meta app first (Accounts → Meta app).', true);
  if (!window.isSecureContext) return toast('Meta login needs https://. Open the app through its https address.', true);
  let FB;
  try {
    FB = await loadFacebookSdk(meta);
  } catch (e) {
    return fail(e);
  }
  const session = {};
  const onMsg = (ev) => {
    if (!/(^|\.)facebook\.com$/.test(new URL(ev.origin).hostname)) return;
    try {
      const d = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
      if (d && d.type === 'WA_EMBEDDED_SIGNUP') {
        if (String(d.event).startsWith('FINISH')) Object.assign(session, d.data || {});
        if (d.event === 'CANCEL') session.cancelled = d.data && d.data.current_step;
        if (d.event === 'ERROR') session.error = d.data && d.data.error_message;
      }
    } catch {
      /* not ours */
    }
  };
  window.addEventListener('message', onMsg);
  const extras = { setup: {}, sessionInfoVersion: '3' };
  if (coexistence) extras.featureType = 'whatsapp_business_app_onboarding';
  FB.login(
    (resp) => {
      // the FINISH message can arrive a moment after the login callback
      setTimeout(async () => {
        window.removeEventListener('message', onMsg);
        const code = resp && resp.authResponse && resp.authResponse.code;
        if (!code)
          return toast(
            session.error || (session.cancelled ? 'Connection cancelled.' : 'Connection was not completed.'),
            true,
          );
        const s = modal({
          title: 'Connecting your number',
          body: `<div class="empty"><div><span class="spin"></span><p style="margin-top:12px">Finishing with Meta${coexistence ? ' and starting the chat-history import' : ''}…</p></div></div>`,
        });
        try {
          const r = await api('embedded_signup', {
            body: { code, waba_id: session.waba_id, phone_number_id: session.phone_number_id, coexistence },
          });
          meInfo.connected = true;
          setDots();
          $('.sheet-body', s).innerHTML =
            `<div class="conn-ok" style="margin-top:8px"><div class="big">${ic('check', 'lg')}</div><div><b style="font-size:16px">${esc(r.info.display_phone_number || 'Number connected')}</b>
          <div class="muted small">${coexistence ? 'Your WhatsApp Business app keeps working. Contacts and up to 6 months of chats are being imported — they appear in the inbox over the next minutes.' : 'Your number is live on the official WhatsApp API.'}</div></div></div>`;
          views.connect();
        } catch (e) {
          $('.sheet-body', s).innerHTML =
            `<div class="note warn">${ic('alert', 'sm')}<span>${esc(e.message)}</span></div>`;
        }
      }, 1200);
    },
    { config_id: meta.config_id, response_type: 'code', override_default_response_type: true, extras },
  );
}
