// Keeps Meta's webhook address up to date when the app runs on your own computer. The free tunnel gets a
// new https address on every start; this tells Meta that address for each connected WhatsApp account
// (Meta's "alternate callback URL" on the WhatsApp Business account), so messages keep arriving — no
// copying and pasting in Meta. Meta checks the address right away; a brand-new tunnel can take a few
// seconds to be reachable, so a failed check is tried again a few times.
'use strict';
const auth = require('../core/auth');
const { getWs } = require('../core/workspace');
const { nowIso } = require('../core/util');
const wa = require('./cloud-api');

const RETRY_S = [10, 30, 60, 120, 300];
let current = null; // the tunnel's address right now
const timers = new Map(); // workspace id → retry timer

const enabled = (ws) => ws.get('webhook_auto') !== '0';
const connected = (ws) => Boolean(ws.get('waba_id') && ws.get('access_token') && ws.get('verify_token'));

/** Tell Meta this workspace's webhook address. Records the result for the Connect page. */
async function syncOne(ws, attempt = 0) {
  clearTimeout(timers.get(ws.id));
  timers.delete(ws.id);
  if (!current || !enabled(ws) || !connected(ws)) return false;
  const url = `${current}/webhook`;
  try {
    await wa.setCallback(ws.get('waba_id'), ws.get('access_token'), url, ws.get('verify_token'));
    ws.set('webhook_synced_url', url);
    ws.set('webhook_synced_at', nowIso());
    ws.set('webhook_sync_error', '');
    console.log(
      `  🔗 Meta now sends WhatsApp messages for ${ws.get('business_name') || 'business ' + ws.id} to ${url}`,
    );
    return true;
  } catch (e) {
    ws.set('webhook_sync_error', e.message);
    const wait = RETRY_S[attempt];
    if (wait !== undefined && current && url === `${current}/webhook`)
      timers.set(
        ws.id,
        setTimeout(() => syncOne(ws, attempt + 1).catch(() => {}), wait * 1000),
      );
    else console.warn(`  ⚠️  Could not update the webhook address in Meta: ${e.message}`);
    return false;
  }
}

/** The tunnel has a (new) address: update every connected business. */
async function onAddress(url) {
  current = url;
  for (const b of auth.businesses()) {
    const ws = getWs(b.id);
    if (connected(ws) && enabled(ws)) await syncOne(ws);
  }
}

function status(ws) {
  return {
    available: Boolean(current), // only while running on a computer with the tunnel
    auto: enabled(ws),
    url: current ? `${current}/webhook` : '',
    synced_url: ws.get('webhook_synced_url'),
    synced_at: ws.get('webhook_synced_at'),
    error: ws.get('webhook_sync_error'),
    up_to_date: Boolean(current && ws.get('webhook_synced_url') === `${current}/webhook`),
  };
}

module.exports = { onAddress, syncOne, status, current: () => current };
