// API: Conversations, messages and contacts.
'use strict';
const auth = require('../../core/auth');
const languages = require('../../bot/languages');
const store = require('../../core/store');
const bot = require('../../bot/engine');
const messenger = require('../../whatsapp/messenger');
const path = require('path');
const { kindOf, nowIso } = require('../../core/util');
const { fail, STAGES, clearNeeds } = require('../http');

// Team members: who can see a chat, and who sent a message
const canSee = (ws, acc, c) =>
  !acc.workspace_id ||
  acc.team_role === 'manager' ||
  ws.get('team_visibility') !== 'assigned' ||
  !c.assigned_to ||
  c.assigned_to === acc.id;
const sender = (acc) => ({ agent_id: acc.id, agent_name: acc.name || acc.username });
function visibleContact(ws, acc, id) {
  const c = ws.contact(id) || fail('Contact not found', 404);
  if (!canSee(ws, acc, c)) fail('This chat is assigned to someone else', 403);
  return c;
}
// Replying to an unassigned chat makes it yours
function claim(ws, acc, c) {
  if (!c.assigned_to) {
    c.assigned_to = acc.id;
    ws.save('contacts');
  }
}

module.exports = {
  'GET conversations': ({ ws, acc, query }) => {
    // polling: nothing changed since the last call → tiny answer, no work
    const rev = String(ws.rev || 0);
    if (query.get('rev') === rev) return { same: true, rev };
    const q = (query.get('q') || '').toLowerCase().trim();
    const f = query.get('filter') || 'all';
    let list = ws.contacts.filter((c) => {
      if (!canSee(ws, acc, c)) return false;
      if (q && ![c.name, c.profile_name, c.wa_id, c.tags, c.notes].join(' ').toLowerCase().includes(q)) return false;
      if (f === 'mine') return c.assigned_to === acc.id;
      if (f === 'unread') return c.unread > 0;
      if (f === 'human') return c.bot_paused || c.needs_reply;
      if (f === 'hot') return c.stage === 'hot lead';
      return true;
    });
    list = list
      .sort((a, b) =>
        String(b.last_message_at || b.created_at).localeCompare(String(a.last_message_at || a.created_at)),
      )
      .slice(0, 500);
    const total = list.length;
    const limit = Number(query.get('limit')) || 500;
    return {
      rev,
      total,
      contacts: list.slice(0, limit).map((c) => ({ ...c, window_open: messenger.windowOpen(c) })),
      human_waiting: ws.contacts.filter((c) => c.needs_reply || (c.bot_paused && c.unread > 0)).length,
    };
  },

  'GET messages': ({ ws, acc, query }) => {
    const rev = String(ws.rev || 0);
    if (query.get('rev') === rev) return { same: true, rev };
    const c = visibleContact(ws, acc, query.get('contact_id'));
    const after = Number(query.get('after') || 0);
    const chat = ws.chat(c.id);
    const msgs = after ? chat.filter((m) => m.id > after) : chat.slice(-300);
    if (c.unread) {
      c.unread = 0;
      ws.save('contacts');
    }
    // latest status + media of recent messages (ticks and downloads change after the fact)
    const recent = after ? chat.slice(-60).filter((m) => m.id <= after) : [];
    return {
      rev: String(ws.rev || 0),
      contact: { ...c, window_open: messenger.windowOpen(c) },
      messages: msgs,
      recent,
    };
  },

  'POST send': async ({ ws, acc, body }) => {
    const target = visibleContact(ws, acc, body.contact_id);
    let spec;
    if (body.file) {
      const kind = kindOf(body.file) || 'document';
      spec = {
        type: kind,
        file: path.basename(body.file),
        caption: String(body.text || '').trim() || null,
        filename: body.filename,
      };
    } else {
      const text = String(body.text || '').trim();
      if (!text) fail('Type a message');
      spec = { type: 'text', text };
    }
    const m = await messenger.send(ws, target.id, spec, 'agent', sender(acc));
    claim(ws, acc, target);
    clearNeeds(ws, body.contact_id);
    return { ok: true, id: m.id };
  },

  'POST send_product': async ({ ws, acc, body }) => {
    const c = visibleContact(ws, acc, body.contact_id);
    if (!messenger.windowOpen(c)) fail('The 24-hour window is closed. Send a template first.');
    const paused = c.bot_paused;
    c.bot_paused = false;
    c._lang = c.lang || languages.defaultLang(ws); // product card in the customer's language
    try {
      await bot.sendProduct(ws, c, body.product_id, { intro: false });
    } finally {
      c.bot_paused = paused;
      ws.save('contacts');
    }
    clearNeeds(ws, c.id);
    return { ok: true };
  },

  'POST send_template': async ({ ws, acc, body }) => {
    let c = body.contact_id ? visibleContact(ws, acc, body.contact_id) : null;
    if (!c) {
      const phone = String(body.phone || '').replace(/\D+/g, '');
      if (phone.length < 8) fail('Enter the phone number with country code, digits only (country code first)');
      c = ws.contactByWa(phone);
      if (!c) {
        c = {
          id: ws.nextId('contact'),
          wa_id: phone,
          name: String(body.contact_name || '').trim(),
          profile_name: '',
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
      }
    }
    const params = (body.params || []).map((p) => String(p).trim()).filter(Boolean);
    const m = await messenger.send(
      ws,
      c.id,
      { type: 'template', name: body.name, language: body.language || 'en_US', params },
      'agent',
      sender(acc),
    );
    claim(ws, acc, c);
    clearNeeds(ws, c.id);
    return { ok: true, id: m.id, contact_id: c.id };
  },

  'POST contact_update': ({ ws, acc, body }) => {
    const c = visibleContact(ws, acc, body.id);
    const before = require('../../automation/workflows').snapshot(c);
    if ('assigned_to' in body) {
      const to = body.assigned_to ? Number(body.assigned_to) : null;
      if (to && to !== ws.id && !auth.teamOf(ws.id).some((m) => m.id === to)) fail('Unknown team member');
      c.assigned_to = to;
    }
    for (const f of ['name', 'tags', 'notes']) if (f in body) c[f] = String(body[f] ?? '').trim();
    if ('stage' in body && STAGES.includes(body.stage)) c.stage = body.stage;
    if (body.bot_paused === 0 || body.bot_paused === false) c.needs_reply = false;
    for (const f of ['bot_paused', 'opted_out', 'needs_reply'])
      if (f in body) c[f] = Boolean(Number(body[f]) || body[f] === true);
    ws.save('contacts');
    require('../../automation/workflows').changed(ws, c, before); // e.g. tag "vip" → VIP welcome workflow
    return { ok: true, contact: c };
  },

  'POST contact_delete': ({ ws, body }) => {
    const id = Number(body.id);
    const i = ws.contacts.findIndex((c) => c.id === id);
    if (i >= 0) ws.contacts.splice(i, 1);
    ws.save('contacts');
    store.remove(`ws/${ws.id}/chats/${id}`);
    return { ok: true };
  },

  'GET export_contacts': ({ ws, res }) => {
    const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      ['phone', 'name', 'whatsapp_name', 'stage', 'tags', 'notes', 'opted_out', 'created_at', 'last_message_at'].join(
        ',',
      ),
    ];
    for (const c of ws.contacts)
      lines.push(
        [
          c.wa_id,
          c.name,
          c.profile_name,
          c.stage,
          c.tags,
          c.notes,
          c.opted_out ? 'yes' : '',
          c.created_at,
          c.last_message_at,
        ]
          .map(cell)
          .join(','),
      );
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="contacts.csv"',
    });
    res.end('﻿' + lines.join('\n'));
    return undefined;
  },

  'GET stats': ({ ws }) => {
    const day = Date.now() - 86400e3;
    let inn = 0,
      botN = 0,
      failed = 0;
    for (const c of ws.contacts)
      for (const m of ws.chat(c.id)) {
        if (Date.parse(m.created_at) < day) continue;
        if (m.direction === 'in') inn++;
        if (m.source === 'bot') botN++;
        if (m.status === 'failed') failed++;
      }
    return {
      contacts: ws.contacts.length,
      hot: ws.contacts.filter((c) => c.stage === 'hot lead').length,
      in_24h: inn,
      bot_24h: botN,
      failed_24h: failed,
    };
  },
};
