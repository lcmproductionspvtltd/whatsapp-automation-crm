// Meta calls /webhook for every WhatsApp event. One URL serves all accounts:
// each event carries the business phone_number_id, which tells us which account it belongs to.
'use strict';
const crypto = require('crypto');
const auth = require('../core/auth');
const { getWs } = require('../core/workspace');
const wa = require('./cloud-api');
const bot = require('../bot/engine');
const outbound = require('../integrations/outbound');
const messenger = require('./messenger');
const { nowIso } = require('../core/util');

const allWs = () => auth.businesses().map((a) => getWs(a.id));
const wsByPhoneId = (pid) => allWs().find((w) => w.get('phone_number_id') && w.get('phone_number_id') === String(pid));

function verify(query) {
  const token = query.get('hub.verify_token');
  const platformToken = (auth.config().meta || {}).verify_token;
  if (
    query.get('hub.mode') === 'subscribe' &&
    token &&
    (token === platformToken || allWs().some((w) => w.get('verify_token') === token))
  ) {
    return { status: 200, body: query.get('hub.challenge') || '' };
  }
  return { status: 403, body: 'Verify token mismatch' };
}

function validSignature(ws, raw, header) {
  const secret = ws.get('app_secret');
  if (!secret) return true;
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(raw).digest('hex');
  return (
    typeof header === 'string' &&
    header.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(header), Buffer.from(expected))
  );
}

function upsertContact(ws, waId, profile) {
  let c = ws.contactByWa(waId);
  if (!c) {
    c = {
      id: ws.nextId('contact'),
      wa_id: waId,
      name: '',
      profile_name: profile || '',
      stage: 'new',
      tags: '',
      notes: '',
      opted_out: false,
      bot_paused: false,
      unread: 0,
      created_at: nowIso(),
    };
    ws.contacts.push(c);
    ws.save('contacts');
    return [c, true];
  }
  if (profile && profile !== c.profile_name) {
    c.profile_name = profile;
    ws.save('contacts');
  }
  return [c, false];
}

function describe(m) {
  const t = m.type;
  switch (t) {
    case 'text':
      return { type: t, body: m.text.body, text: m.text.body };
    case 'image':
    case 'video':
    case 'document':
    case 'sticker':
    case 'audio': {
      const o = m[t] || {};
      const label = {
        image: '📷 Photo',
        video: '🎬 Video',
        document: '📄 ' + (o.filename || 'Document'),
        sticker: 'Sticker',
        audio: o.voice ? '🎤 Voice note' : '🎵 Audio',
      }[t];
      return {
        type: t,
        body: o.caption ? `${label}: ${o.caption}` : label,
        mediaId: o.id,
        mime: o.mime_type,
        text: o.caption || '',
      };
    }
    case 'interactive': {
      const r = m.interactive.button_reply || m.interactive.list_reply || {};
      return { type: t, body: r.title || '[interactive]', button: r.id, text: r.title || '' };
    }
    case 'button':
      return { type: t, body: m.button.text, button: m.button.payload, text: m.button.text };
    case 'location': {
      const l = m.location;
      return { type: t, body: `📍 ${l.name || 'Location'} https://maps.google.com/?q=${l.latitude},${l.longitude}` };
    }
    case 'contacts':
      return {
        type: t,
        body: '👤 Contact card: ' + (m.contacts || []).map((c) => c.name && c.name.formatted_name).join(', '),
      };
    case 'reaction':
      return { type: t, body: `Reacted ${m.reaction.emoji || ''}` };
    case 'order': {
      const items = (m.order && m.order.product_items) || [];
      return {
        type: t,
        body: `🛒 Cart order: ${items.length} item(s)`,
        order: m.order || {},
        text: (m.order && m.order.text) || '',
      };
    }
  }
  return { type: t || 'unknown', body: `[${t || 'unsupported'} message]` };
}

/** "🛒 Cart order: 2 × Kasavu Saree (₹3,250) … Total ₹6,500" */
function orderSummary(ws, order) {
  const items = (order && order.product_items) || [];
  let total = 0,
    currency = '';
  const lines = items.map((it) => {
    const p = ws.products.find((x) => x.retailer_id && x.retailer_id === it.product_retailer_id);
    const qty = Number(it.quantity) || 1;
    const price = Number(it.item_price) || 0;
    total += qty * price;
    currency = it.currency || currency;
    return `${qty} × ${p ? p.name : it.product_retailer_id}${price ? ` (${money(price, it.currency)})` : ''}`;
  });
  return `🛒 Cart order\n${lines.join('\n')}${total ? `\nTotal: ${money(total, currency)}` : ''}${order && order.text ? `\nNote: ${order.text}` : ''}`;
}
function money(n, currency) {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || 'INR',
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return `${n} ${currency || ''}`.trim();
  }
}

async function onMessage(ws, m, profile) {
  if (ws.waIndex[m.id]) return; // Meta retries the same event — ignore duplicates
  const [c, created] = upsertContact(ws, m.from, profile);
  const d = describe(m);
  const first = created || !ws.chat(c.id).some((x) => x.direction === 'in');
  const msg = messenger.addMessage(ws, c, {
    wa_message_id: m.id,
    direction: 'in',
    source: 'customer',
    type: d.type,
    body: d.body,
    media_file: null,
    status: 'received',
  });
  if (m.timestamp) msg.created_at = nowIso(Number(m.timestamp) * 1000);
  c.last_inbound_at = nowIso();
  c.last_in_wamid = m.id;
  c.unread = (c.unread || 0) + 1;
  ws.save('contacts');

  // Blue ticks (the typing indicator marks it read too, so skip when the bot will reply "typing…")
  if (
    ws.get('mark_as_read') === '1' &&
    !(
      ws.get('human_mode') === '1' &&
      ws.get('typing_indicator') === '1' &&
      !c.bot_paused &&
      ws.get('bot_enabled') === '1'
    )
  )
    wa.markRead(ws, m.id);
  if (d.mediaId) {
    wa.downloadMedia(ws, d.mediaId, d.mime)
      .then((f) => {
        msg.media_file = f;
        ws.saveChat(c.id);
      })
      .catch((e) => console.error('[media]', e.message));
  }
  outbound.emit(ws, 'message.received', {
    contact: { id: c.id, phone: c.wa_id, name: c.name || c.profile_name || '' },
    message: {
      id: msg.id,
      type: d.type,
      text: d.text || d.body || '',
      wa_message_id: m.id,
      created_at: msg.created_at,
    },
  });
  if (created)
    outbound.emit(ws, 'contact.created', {
      contact: { id: c.id, phone: c.wa_id, name: c.name || c.profile_name || '' },
      message: { type: d.type, text: d.text || d.body || '' },
    });
  if (d.type === 'reaction') return; // never auto-reply to reactions
  if (d.type === 'order') {
    // cart sent from the WhatsApp catalog: show what was ordered, mark as hot lead, confirm to the customer
    msg.body = orderSummary(ws, d.order);
    ws.saveChat(c.id);
    outbound.emit(ws, 'order.received', {
      contact: { id: c.id, phone: c.wa_id, name: c.name || c.profile_name || '' },
      order: { summary: msg.body, items: (d.order && d.order.product_items) || [] },
    });
    await bot.order(ws, c.id, d.order);
    return;
  }
  await bot.handle(ws, c.id, { text: d.text || '', button: d.button || null, first });
}

function onStatus(ws, s) {
  const ref = ws.waIndex[s.id];
  if (!ref) return;
  const m = ws.chat(ref[0]).find((x) => x.id === ref[1]);
  if (!m) return;
  const rank = { pending: 0, sent: 1, delivered: 2, read: 3, failed: 4 };
  if ((rank[s.status] ?? 0) < (rank[m.status] ?? 0)) return;
  m.status = s.status;
  if (s.errors && s.errors[0]) {
    const e = s.errors[0];
    m.error = `${e.code}: ${e.title}${e.error_data && e.error_data.details ? ' – ' + e.error_data.details : ''}`;
  }
  ws.saveChat(ref[0]);
  outbound.emit(ws, 'message.status', {
    message: {
      id: m.id,
      wa_message_id: s.id,
      status: m.status,
      error: m.error || null,
      reference: m.reference || null,
      source: m.source,
    },
    contact: { id: ref[0], phone: s.recipient_id || null },
  });
}

// Coexistence mode: messages you send from the WhatsApp Business app on your phone
function onEcho(ws, e) {
  if (ws.waIndex[e.id]) return;
  const [c] = upsertContact(ws, e.to);
  const d = describe(e);
  const msg = messenger.addMessage(ws, c, {
    wa_message_id: e.id,
    direction: 'out',
    source: 'phone',
    type: d.type,
    body: d.body,
    media_file: null,
    status: 'sent',
  });
  if (e.timestamp) msg.created_at = nowIso(Number(e.timestamp) * 1000);
  // You answered from your phone: the bot steps back in this chat for a while, so you two don't talk over each other
  const min = Number(ws.get('phone_reply_pause_min') || 0);
  if (min > 0) c.paused_until = nowIso(Date.now() + min * 60000);
  c.needs_reply = false;
  ws.save('contacts');
  if (d.mediaId) {
    wa.downloadMedia(ws, d.mediaId, d.mime)
      .then((f) => {
        msg.media_file = f;
        ws.saveChat(c.id);
      })
      .catch(() => {});
  }
}

// Coexistence: contacts saved in the WhatsApp Business app
function onStateSync(ws, items) {
  for (const it of items || []) {
    const ct = it.contact || {};
    const phone = String(ct.phone_number || '').replace(/\D+/g, '');
    if (!phone || it.action === 'remove') continue;
    const [c] = upsertContact(ws, phone);
    const name = ct.full_name || ct.first_name;
    if (name && !c.name) {
      c.name = name;
      ws.save('contacts');
    }
  }
}

// Coexistence: up to 6 months of past chats from the phone, delivered in chunks
function onHistory(ws, value) {
  const business = String(
    (value.metadata && value.metadata.display_phone_number) || ws.get('display_phone') || '',
  ).replace(/\D+/g, '');
  for (const h of value.history || []) {
    for (const t of h.threads || []) {
      const [c] = upsertContact(ws, String(t.id));
      const chat = ws.chat(c.id);
      for (const m of t.messages || []) {
        if (!m.id || ws.waIndex[m.id]) continue;
        const fromBusiness = String(m.from || '').replace(/\D+/g, '') === business || m.from === undefined;
        const d = describe(m);
        const msg = {
          id: ws.nextId('message'),
          contact_id: c.id,
          wa_message_id: m.id,
          direction: fromBusiness ? 'out' : 'in',
          source: fromBusiness ? 'phone' : 'customer',
          type: d.type,
          body: d.body,
          media_file: null,
          status: fromBusiness ? ((m.history_context && m.history_context.status) || 'sent').toLowerCase() : 'received',
          created_at: nowIso(Number(m.timestamp || 0) * 1000),
          imported: true,
        };
        chat.push(msg);
        messenger.indexWa(ws, m.id, c.id, msg.id);
      }
      chat.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || a.id - b.id);
      const last = chat[chat.length - 1];
      if (last && (!c.last_message_at || last.created_at > c.last_message_at)) {
        c.last_message_at = last.created_at;
        c.last_message_preview = String(last.body || '').slice(0, 120);
      }
      ws.saveChat(c.id);
    }
  }
  ws.save('contacts');
}

async function receive(raw, headers) {
  let body;
  try {
    body = JSON.parse(raw.toString('utf8'));
  } catch {
    return;
  }
  if (process.env.WA_LOG_WEBHOOKS === '1') console.log('[webhook]', raw.toString('utf8'));
  for (const entry of body.entry || []) {
    for (const change of entry.changes || []) {
      const v = change.value || {};
      const ws = wsByPhoneId(v.metadata && v.metadata.phone_number_id);
      if (!ws) {
        console.warn('[webhook] no account for phone_number_id', v.metadata && v.metadata.phone_number_id);
        continue;
      }
      if (!validSignature(ws, raw, headers['x-hub-signature-256'])) {
        console.warn('[webhook] bad signature for account', ws.id);
        continue;
      }
      ws.set('last_webhook_at', nowIso()); // shown in Setup: Meta is reaching us
      try {
        const names = Object.fromEntries((v.contacts || []).map((c) => [c.wa_id, c.profile && c.profile.name]));
        for (const m of v.messages || []) await onMessage(ws, m, names[m.from]);
        for (const s of v.statuses || []) onStatus(ws, s);
        for (const e of v.message_echoes || []) onEcho(ws, e);
        if (change.field === 'smb_app_state_sync' || v.state_sync) onStateSync(ws, v.state_sync);
        if (change.field === 'history' || v.history) onHistory(ws, v);
        if (
          change.field === 'account_update' &&
          /PARTNER_REMOVED|ACCOUNT_OFFBOARDED|DISCONNECT/i.test(String(v.event || ''))
        ) {
          console.warn('[webhook] number disconnected from Cloud API for account', ws.id, v.event);
          ws.set('access_token', '');
        }
      } catch (e) {
        console.error('[webhook]', e);
      }
    }
  }
}

module.exports = { verify, receive };
