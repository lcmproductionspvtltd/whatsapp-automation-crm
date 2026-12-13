// API: Appointments (service businesses) — list, add, confirm, cancel, move; the patient gets a WhatsApp message.
'use strict';
const { fail } = require('../http');
const messenger = require('../../whatsapp/messenger');
const outbound = require('../../integrations/outbound');
const appt = require('../../bot/appointments');
const { SVC } = require('../../bot/services');
const { nowIso } = require('../../core/util');

const sender = (acc) => ({ agent_id: acc.id, agent_name: acc.name || acc.username });
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;

function view(ws, b) {
  const c = ws.contact(b.contact_id);
  return {
    ...b,
    name: (c && (c.name || c.profile_name)) || b.name || '',
    phone: (c && c.wa_id) || b.phone || '',
    when_label: b.date ? appt.label(b.date, b.time, 'en') : b.when_text || '',
  };
}

/** Tell the patient (in their language). Returns null when sent, otherwise the reason it wasn't. */
async function notify(ws, acc, b, key) {
  const c = ws.contact(b.contact_id);
  if (!c) return 'No WhatsApp contact for this appointment.';
  const lang = c.lang && SVC[c.lang] && SVC[c.lang][key] ? c.lang : 'en';
  const name = (c.name || c.profile_name || '').split(' ')[0];
  const when = b.date ? appt.label(b.date, b.time, lang) : b.when_text || '';
  const text = SVC[lang][key]
    .replace(/\{\{\s*name\s*\}\}/g, name)
    .replace(/\{\{\s*product\s*\}\}/g, b.service || '')
    .replace(/\{\{\s*when\s*\}\}/g, when)
    .replace(/ ,/g, ',')
    .replace(/ {2,}/g, ' ');
  try {
    await messenger.send(ws, c.id, { type: 'text', text }, 'agent', sender(acc));
    return null;
  } catch (e) {
    return e.message;
  }
}

function emit(ws, event, b) {
  outbound.emit(ws, event, { contact: { id: b.contact_id, phone: b.phone, name: b.name }, booking: b });
}

function checkSlot(ws, date, time, ignoreId) {
  if (!DATE.test(date) || !TIME.test(time)) fail('Choose a date and a time.');
  const saved = ws.bookings.find((x) => x.id === ignoreId);
  const prev = saved && saved.status;
  if (saved) saved.status = 'checking'; // don't count the appointment being moved
  const why = appt.problem(ws, date, time);
  if (saved) saved.status = prev;
  return why;
}
const WHY = {
  past: 'That time has already passed.',
  closed_day: 'You are closed on that day (see opening hours).',
  closed_time: 'That time is outside your opening hours.',
  full: 'That slot is already full.',
};

module.exports = {
  'GET appointments': ({ ws }) => {
    const today = appt.now(ws).date;
    const list = ws.bookings.map((b) => view(ws, b));
    return {
      appointments: list.sort((a, b) =>
        `${a.date || '9999'}${a.time || ''}${a.created_at}`.localeCompare(
          `${b.date || '9999'}${b.time || ''}${b.created_at}`,
        ),
      ),
      today,
      hours: appt.hours(ws),
      hours_text: appt.hoursText(ws),
      slot_min: appt.slotMin(ws),
      capacity: appt.capacity(ws),
      check: ws.get('appt_check') === '1',
      auto_confirm: ws.get('appt_auto_confirm') === '1',
      free: appt.freeSlots(ws, { max: 6 }).map((s) => ({ ...s, label: appt.label(s.date, s.time) })),
    };
  },

  // Free times on one day (for the "move" and "add" pickers)
  'GET appointment_slots': ({ ws, query }) => {
    const date = DATE.test(query.get('date') || '') ? query.get('date') : appt.now(ws).date;
    return { slots: appt.freeSlots(ws, { date, max: 40, days: 1 }).map((s) => s.time) };
  },

  'POST appointment_update': async ({ ws, acc, body }) => {
    const b = ws.bookings.find((x) => x.id === Number(body.id)) || fail('Appointment not found', 404);
    const action = String(body.action || '');
    let event, key;
    if (action === 'confirm') {
      if (!b.date) {
        if (!body.date || !body.time) fail('Choose the date and time to confirm.');
      }
      if (body.date && body.time) {
        const why = !body.force && checkSlot(ws, body.date, body.time, b.id);
        if (why) fail(WHY[why]);
        b.date = body.date;
        b.time = body.time;
        b.when_text = appt.label(b.date, b.time);
      }
      b.status = 'confirmed';
      (event = 'booking.confirmed'), (key = 'appt_ok');
    } else if (action === 'cancel') {
      b.status = 'cancelled';
      (event = 'booking.cancelled'), (key = 'appt_cancel');
    } else if (action === 'move') {
      const why = !body.force && checkSlot(ws, body.date, body.time, b.id);
      if (why) fail(WHY[why]);
      b.date = body.date;
      b.time = body.time;
      b.when_text = appt.label(b.date, b.time);
      b.status = 'confirmed';
      (event = 'booking.moved'), (key = 'appt_moved');
    } else if (action === 'done' || action === 'no_show') {
      b.status = action;
      event = action === 'done' ? 'booking.done' : 'booking.no_show'; // e.g. a feedback or "we missed you" workflow
    } else fail('Unknown action');
    b.updated_at = nowIso();
    b.updated_by = acc.name || acc.username;
    ws.save('bookings');
    const c = ws.contact(b.contact_id);
    if (c && key) {
      c.notes = [
        String(c.notes || '').trim(),
        `📅 ${action === 'cancel' ? 'Cancelled' : action === 'move' ? 'Moved' : 'Confirmed'}: ${b.service} — ${b.when_text}`,
      ]
        .filter(Boolean)
        .join('\n');
      if (action !== 'cancel') c.needs_reply = false;
      ws.save('contacts');
    }
    if (event) emit(ws, event, view(ws, b));
    const notSent = key && body.notify !== false ? await notify(ws, acc, b, key) : null;
    return { ok: true, appointment: view(ws, b), not_sent: notSent };
  },

  // Staff add an appointment (phone call, walk-in) for an existing or new contact
  'POST appointment_create': async ({ ws, acc, body }) => {
    const phone = String(body.phone || '').replace(/\D/g, '');
    if (phone.length < 8 || phone.length > 15) fail('Enter the WhatsApp number with country code.');
    const why = !body.force && checkSlot(ws, body.date, body.time);
    if (why) fail(WHY[why]);
    let c = ws.contacts.find((x) => x.wa_id === phone);
    if (!c) {
      c = {
        id: ws.nextId('contact'),
        wa_id: phone,
        name: String(body.name || '').slice(0, 80),
        profile_name: '',
        stage: 'new',
        tags: '',
        notes: '',
        opted_out: false,
        bot_paused: false,
        unread: 0,
        source: 'appointment',
        created_at: nowIso(),
      };
      ws.contacts.push(c);
    }
    const p = ws.products.find((x) => x.id === Number(body.service_id));
    const b = {
      id: ws.nextId('booking'),
      contact_id: c.id,
      name: c.name || body.name || '',
      phone,
      service_id: p ? p.id : null,
      service: p ? p.name : String(body.service || '').slice(0, 80),
      date: body.date,
      time: body.time,
      when_text: appt.label(body.date, body.time),
      status: 'confirmed',
      created_at: nowIso(),
      created_by: acc.name || acc.username,
    };
    ws.bookings.push(b);
    ws.save('bookings');
    c.notes = [String(c.notes || '').trim(), `📅 Appointment: ${b.service} — ${b.when_text}`]
      .filter(Boolean)
      .join('\n');
    ws.save('contacts');
    emit(ws, 'booking.confirmed', view(ws, b));
    const notSent = body.notify ? await notify(ws, acc, b, 'appt_ok') : null;
    return { ok: true, appointment: view(ws, b), not_sent: notSent };
  },

  // Opening hours, slot length, people per slot, auto-confirm, availability checking
  'POST appointment_settings': ({ ws, body }) => {
    if (body.hours) {
      const h = {};
      for (let d = 0; d < 7; d++) {
        const v = body.hours[d];
        if (!v) {
          h[d] = null;
          continue;
        }
        if (!TIME.test(v[0] || '') || !TIME.test(v[1] || '') || v[0] >= v[1])
          fail('Each open day needs a start time before its end time.');
        h[d] = [v[0], v[1]];
      }
      ws.set('appt_hours', JSON.stringify(h));
    }
    if (body.slot_min !== undefined)
      ws.set('appt_slot_min', String(Math.max(5, Math.min(480, Number(body.slot_min) || 30))));
    if (body.capacity !== undefined)
      ws.set('appt_capacity', String(Math.max(1, Math.min(50, Number(body.capacity) || 1))));
    if (body.auto_confirm !== undefined) ws.set('appt_auto_confirm', body.auto_confirm ? '1' : '0');
    if (body.check !== undefined) ws.set('appt_check', body.check ? '1' : '0');
    return { ok: true, hours_text: appt.hoursText(ws) };
  },
};
