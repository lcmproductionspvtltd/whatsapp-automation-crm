// Every outgoing message goes through send(): policy check -> WhatsApp API -> saved in the chat history.
'use strict';
const path = require('path');
const wa = require('./cloud-api');
const { nowIso } = require('../core/util');

const windowOpen = (c) => Boolean(c.last_inbound_at && Date.now() - Date.parse(c.last_inbound_at) < 86400e3);

function preview(s) {
  switch (s.type) {
    case 'text':
      return s.text;
    case 'image':
      return '📷 ' + (s.caption || 'Photo');
    case 'audio':
      return /\.(ogg|opus)$/i.test(s.file || '') ? '🎤 Voice note' : '🎵 Audio';
    case 'video':
      return '🎬 ' + (s.caption || 'Video');
    case 'document':
      return '📄 ' + (s.filename || 'Document');
    case 'buttons':
      return s.text + '\n' + s.buttons.map((b) => `[${b.title}]`).join(' | ');
    case 'list':
      return s.body + `\n[${s.button || 'View'}]`;
    case 'template':
      return `📋 Template: ${s.name}` + (s.params && s.params.length ? ` (${s.params.join(', ')})` : '');
    case 'product':
      return `🛍️ Catalog item: ${s.name || s.retailer_id}` + (s.text ? `\n${s.text}` : '');
    case 'catalog':
      return `🛍️ Catalog\n${s.text || ''}`.trim();
    default:
      return s.type;
  }
}

async function payload(ws, s) {
  const cut = (t, n) => String(t ?? '').slice(0, n);
  switch (s.type) {
    case 'text':
      return { type: 'text', text: { body: s.text, preview_url: /https?:\/\//.test(s.text) } };
    case 'image':
    case 'audio':
    case 'video':
    case 'document': {
      const o = { id: await wa.mediaId(ws, s.file) };
      if (s.caption && s.type !== 'audio') o.caption = cut(s.caption, 1024);
      if (s.type === 'document') o.filename = s.filename || path.basename(s.file);
      // Ogg/Opus audio is delivered as a native voice note (mic icon, transcription)
      if (s.type === 'audio' && /\.(ogg|opus)$/i.test(s.file)) o.voice = true;
      return { type: s.type, [s.type]: o };
    }
    case 'buttons':
      return {
        type: 'interactive',
        interactive: {
          type: 'button',
          body: { text: cut(s.text, 1024) },
          action: {
            buttons: s.buttons
              .slice(0, 3)
              .map((b) => ({ type: 'reply', reply: { id: cut(b.id, 256), title: cut(b.title, 20) } })),
          },
        },
      };
    case 'list': {
      const i = {
        type: 'list',
        body: { text: cut(s.body, 1024) },
        action: { button: cut(s.button || 'View', 20), sections: s.sections },
      };
      if (s.header) i.header = { type: 'text', text: cut(s.header, 60) };
      return { type: 'interactive', interactive: i };
    }
    // Native WhatsApp catalog item (photo, price, "View", add to cart)
    case 'product': {
      const i = {
        type: 'product',
        action: { catalog_id: String(s.catalog_id), product_retailer_id: String(s.retailer_id) },
      };
      if (s.text) i.body = { text: cut(s.text, 1024) };
      return { type: 'interactive', interactive: i };
    }
    // "View catalog" message: opens your whole WhatsApp catalog
    case 'catalog': {
      const action = { name: 'catalog_message' };
      if (s.thumb) action.parameters = { thumbnail_product_retailer_id: String(s.thumb) };
      return {
        type: 'interactive',
        interactive: { type: 'catalog_message', body: { text: cut(s.text || 'Browse our catalog 🛍️', 1024) }, action },
      };
    }
    case 'template': {
      const t = { name: s.name, language: { code: s.language || 'en_US' } };
      const comps = [];
      // templates with a photo or PDF header (e.g. a payslip) take its link
      if (s.header_image)
        comps.push({ type: 'header', parameters: [{ type: 'image', image: { link: s.header_image } }] });
      if (s.header_document)
        comps.push({
          type: 'header',
          parameters: [
            { type: 'document', document: { link: s.header_document, filename: s.header_filename || 'document.pdf' } },
          ],
        });
      if (s.params && s.params.length)
        comps.push({ type: 'body', parameters: s.params.map((p) => ({ type: 'text', text: String(p) })) });
      if (comps.length) t.components = comps;
      return { type: 'template', template: t };
    }
  }
  throw new Error('Unknown message type ' + s.type);
}

function addMessage(ws, contact, msg) {
  const m = { id: ws.nextId('message'), contact_id: contact.id, created_at: nowIso(), ...msg };
  ws.chat(contact.id).push(m);
  ws.saveChat(contact.id);
  if (m.wa_message_id) indexWa(ws, m.wa_message_id, contact.id, m.id);
  contact.last_message_at = m.created_at;
  if (m.direction === 'out') contact.last_outbound_at = m.created_at;
  if (m.direction === 'out' && (m.source === 'agent' || m.source === 'phone')) contact.last_agent_at = m.created_at;
  contact.last_message_preview = String(m.body || '').slice(0, 120);
  ws.save('contacts');
  return m;
}

function indexWa(ws, wamid, contactId, msgId) {
  ws.waIndex[wamid] = [contactId, msgId];
  ws.save('wa_index');
}

/**
 * Send one message. source = 'bot' | 'agent'.
 * Rules that keep the number in good standing:
 *  - normal messages only within 24h of the customer's last message, otherwise approved templates only
 *  - the bot never messages someone who opted out
 */
async function send(ws, contactId, spec, source = 'agent', meta = {}) {
  const c = ws.contact(contactId);
  if (!c) throw new Error('Contact not found');
  if (source === 'bot' && c.opted_out && !spec.allowOptedOut) throw new Error('Contact opted out');
  if (spec.type !== 'template' && !windowOpen(c)) {
    throw new Error('The 24-hour window is closed. WhatsApp only allows an approved template message now.');
  }
  const m = addMessage(ws, c, {
    direction: 'out',
    source,
    type: spec.type,
    body: preview(spec),
    media_file: spec.file || null,
    status: 'pending',
    ...meta, // who sent it: agent_id / agent_name, or api_key / reference for the API
  });
  try {
    const p = await payload(ws, spec);
    const res = await wa.send(ws, c.wa_id, p);
    m.wa_message_id = res.messages && res.messages[0] && res.messages[0].id;
    if (m.status === 'pending') m.status = 'sent';
    if (m.wa_message_id) indexWa(ws, m.wa_message_id, c.id, m.id);
  } catch (e) {
    m.status = 'failed';
    m.error = e.message;
    throw e;
  } finally {
    ws.saveChat(c.id);
  }
  return m;
}

module.exports = { send, windowOpen, addMessage, indexWa };
