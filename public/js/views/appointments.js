// Appointments (service businesses): requests from WhatsApp + bookings you add; confirm, move, cancel —
// the patient gets a WhatsApp message each time. Opening hours and slots live here too.
'use strict';

let apptTab = recall('appointments', 'requests');
let apptData = null;
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const STATUS = {
  requested: ['amber', 'Request'],
  confirmed: ['', 'Confirmed'],
  cancelled: ['gray', 'Cancelled'],
  done: ['blue', 'Done'],
  no_show: ['red', 'No-show'],
};
const apptDayLabel = (d) =>
  new Date(d + 'T12:00:00Z').toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
const fmtHM = (t) =>
  t
    ? new Date(`2026-01-05T${t}:00Z`).toLocaleTimeString('en-IN', {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'UTC',
      })
    : '';

views.appointments = async () => {
  $('#view').innerHTML = page(
    pageHead(
      'Appointments',
      'Requests from WhatsApp and bookings you add. Confirm, move or cancel — the patient gets a WhatsApp message.',
      `<button class="btn primary" id="apptAdd">${ic('plus', 'sm')} Add appointment</button>`,
    ),
    `<div id="apptBody">${loading()}</div>`,
  );
  $('#apptAdd').onclick = () => apptEditor();
  await drawAppointments();
};

async function drawAppointments() {
  const box = $('#apptBody');
  if (!box) return;
  try {
    apptData = await api('appointments');
  } catch (e) {
    box.innerHTML = `<div class="empty-mini">${ic('alert', 'lg')}<p>${esc(e.message)}</p></div>`;
    return;
  }
  const d = apptData;
  const all = d.appointments;
  const requests = all.filter((a) => a.status === 'requested');
  const upcoming = all.filter((a) => a.status === 'confirmed' && (!a.date || a.date >= d.today));
  const past = all
    .filter((a) => !requests.includes(a) && !upcoming.includes(a))
    .sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
  const tabs = [
    ['requests', 'bell', 'Requests', requests.length || ''],
    ['upcoming', 'calendar', 'Upcoming', upcoming.length || ''],
    ['past', 'clock', 'Past & cancelled'],
    ['hours', 'settings', 'Opening hours'],
  ];
  box.innerHTML = `${tabBar(tabs, apptTab)}
    <div data-panel="requests">${apptList(requests, 'No new requests. When a patient asks to book on WhatsApp, the request appears here for you to confirm.')}</div>
    <div data-panel="upcoming">${apptList(upcoming, 'Nothing booked yet.')}</div>
    <div data-panel="past">${apptList(past.slice(0, 200), 'No past appointments yet.')}</div>
    <div data-panel="hours">${hoursForm(d)}</div>`;
  bindTabs(box, (id) => remember('appointments', (apptTab = id)))(apptTab);
  bindAppt(box);
}

function apptList(list, empty) {
  if (!list.length) return `<div class="card empty-mini">${ic('calendar', 'lg')}<p class="muted">${empty}</p></div>`;
  const groups = [];
  for (const a of list) {
    const key = a.date || 'nodate';
    let g = groups.find((x) => x.key === key);
    if (!g) groups.push((g = { key, items: [] }));
    g.items.push(a);
  }
  return groups
    .map(
      (
        g,
      ) => `<div class="appt-day"><h4>${g.key === 'nodate' ? 'Time to agree' : esc(apptDayLabel(g.key))}${g.key === apptData.today ? ' <span class="pill blue">Today</span>' : ''}</h4>
      <div class="card appt-card">${g.items.map(apptRow).join('')}</div></div>`,
    )
    .join('');
}

function apptRow(a) {
  const [cls, label] = STATUS[a.status] || ['gray', a.status];
  const actions = [];
  if (a.status === 'requested')
    actions.push(
      `<button class="btn sm primary" data-appt="confirm" data-id="${a.id}">${ic('check', 'sm')} Confirm</button>`,
    );
  if (a.status === 'requested' || a.status === 'confirmed') {
    actions.push(
      `<button class="btn sm" data-appt="move" data-id="${a.id}">${ic('calendar', 'sm')}<span class="hide-sm">Move</span></button>`,
    );
    actions.push(
      `<button class="btn sm" data-appt="cancel" data-id="${a.id}">${ic('x', 'sm')}<span class="hide-sm">Cancel</span></button>`,
    );
  }
  if (a.status === 'confirmed' && a.date && a.date <= apptData.today)
    actions.push(
      `<button class="btn sm" data-appt="done" data-id="${a.id}">Done</button><button class="btn sm" data-appt="no_show" data-id="${a.id}">No-show</button>`,
    );
  actions.push(
    `<button class="icon-btn sm" data-appt="chat" data-id="${a.contact_id}" title="Open chat">${ic('chat', 'sm')}</button>`,
  );
  return `<div class="appt-row">
    <div class="appt-time">${a.time ? esc(fmtHM(a.time)) : `<small class="muted">asked</small>${esc(a.when_text || '—')}`}</div>
    <div class="grow"><b>${esc(a.name || '+' + a.phone)}</b><span class="muted small">${esc(a.service || 'Service to confirm')}${a.name ? ` · +${esc(a.phone)}` : ''}</span></div>
    <span class="pill ${cls}">${label}</span>
    <div class="appt-actions">${actions.join('')}</div></div>`;
}

function hoursForm(d) {
  const h = d.hours;
  return `<form class="card" id="hoursForm"><div class="card-head"><div class="ico">${ic('clock')}</div><div class="grow"><h3>Opening hours &amp; slots</h3><p class="muted small">The bot only offers times inside these hours that still have room. Now: ${esc(d.hours_text || 'closed every day')}</p></div></div>
    <div class="hours-grid">${[1, 2, 3, 4, 5, 6, 0]
      .map(
        (
          i,
        ) => `<div class="hours-row"><label class="switch"><input type="checkbox" name="open${i}" ${h[i] ? 'checked' : ''}><span>${DAY_NAMES[i]}</span></label>
        <input type="time" name="from${i}" value="${h[i] ? h[i][0] : '09:00'}" ${h[i] ? '' : 'disabled'}><span class="muted">to</span><input type="time" name="to${i}" value="${h[i] ? h[i][1] : '18:00'}" ${h[i] ? '' : 'disabled'}></div>`,
      )
      .join('')}</div>
    <div class="grid2" style="margin-top:14px">
      <label class="field"><span>Length of one appointment</span><select name="slot_min">${[
        10, 15, 20, 30, 45, 60, 90, 120,
      ]
        .map((m) => `<option value="${m}" ${Number(d.slot_min) === m ? 'selected' : ''}>${m} minutes</option>`)
        .join('')}</select></label>
      <label class="field"><span>Patients at the same time</span><input type="number" name="capacity" min="1" max="50" value="${d.capacity}">${hint('How many people you can see at once — e.g. the number of therapists or chairs.')}</label>
    </div>
    <label class="switch"><input type="checkbox" name="check" ${apptCheck() ? 'checked' : ''}><span>Bot offers free times<small>Checks these hours and existing bookings before taking a request. Off = the bot just notes the time the patient asked for.</small></span></label>
    <label class="switch"><input type="checkbox" name="auto_confirm" ${apptAuto() ? 'checked' : ''}><span>Bot confirms free times itself<small>Off (recommended at first): every request waits here for you to confirm. On: a free slot is booked straight away.</small></span></label>
    <div class="row wrap" style="gap:8px;margin-top:14px"><button class="btn primary">${ic('check', 'sm')} Save hours</button></div></form>`;
}
const apptCheck = () => (apptData && apptData.check !== undefined ? apptData.check : true);
const apptAuto = () => Boolean(apptData && apptData.auto_confirm);

function bindAppt(box) {
  $$('[data-appt]', box).forEach(
    (b) =>
      (b.onclick = async () => {
        const id = Number(b.dataset.id);
        const a = apptData.appointments.find((x) => x.id === id);
        const act = b.dataset.appt;
        if (act === 'chat') {
          remember('chat', id);
          if (typeof chat !== 'undefined') chat.id = id; // open this chat (also on phones)
          return go('inbox');
        }
        if (act === 'move' || (act === 'confirm' && !a.date)) return apptPicker(a, act === 'move' ? 'move' : 'confirm');
        if (
          act === 'cancel' &&
          !(await ask(
            'Cancel this appointment?',
            `${esc(a.name || a.phone)} gets a WhatsApp message that it is cancelled.`,
            { ok: 'Cancel appointment', danger: true },
          ))
        )
          return;
        await apptAction({ id, action: act });
      }),
  );
  const f = $('#hoursForm', box);
  if (!f) return;
  for (let i = 0; i < 7; i++) {
    f[`open${i}`].onchange = () => {
      f[`from${i}`].disabled = f[`to${i}`].disabled = !f[`open${i}`].checked;
    };
  }
  f.onsubmit = async (e) => {
    e.preventDefault();
    const hours = {};
    for (let i = 0; i < 7; i++) hours[i] = f[`open${i}`].checked ? [f[`from${i}`].value, f[`to${i}`].value] : null;
    try {
      const r = await api('appointment_settings', {
        body: {
          hours,
          slot_min: f.slot_min.value,
          capacity: f.capacity.value,
          check: f.check.checked,
          auto_confirm: f.auto_confirm.checked,
        },
      });
      toast('Saved — ' + r.hours_text);
      drawAppointments();
    } catch (err) {
      fail(err);
    }
  };
}

async function apptAction(body) {
  try {
    const r = await api('appointment_update', { body });
    toast(
      r.not_sent ? `Saved. WhatsApp message not sent: ${r.not_sent}` : 'Saved — the patient was told on WhatsApp ✅',
      Boolean(r.not_sent),
    );
    closeModal();
    drawAppointments();
    return true;
  } catch (e) {
    fail(e);
    return false;
  }
}

/** Date + free time picker, used to confirm a request without a time, to move, and to add. */
function slotPickerHtml(date) {
  return `<div class="grid2"><label class="field"><span>Date</span><input type="date" name="date" value="${date}" min="${apptData.today}" required></label>
    <label class="field"><span>Time</span><select name="time" required><option value="">Loading…</option></select></label></div>
    <p class="muted small" id="slotNote"></p>`;
}
async function fillSlots(f, keep) {
  const sel = f.time;
  sel.innerHTML = '<option value="">Loading…</option>';
  try {
    const r = await api('appointment_slots?date=' + encodeURIComponent(f.date.value));
    sel.innerHTML = r.slots.length
      ? r.slots.map((t) => `<option value="${t}" ${t === keep ? 'selected' : ''}>${esc(fmtHM(t))}</option>`).join('')
      : '<option value="">No free times this day</option>';
    $('#slotNote').textContent = r.slots.length
      ? `${r.slots.length} free times`
      : 'Closed or fully booked — choose another date.';
  } catch (e) {
    sel.innerHTML = '<option value="">—</option>';
  }
}

function apptPicker(a, action) {
  const s = modal({
    title: action === 'move' ? 'Move appointment' : 'Confirm appointment',
    body: `<form id="pickForm"><p class="muted">${esc(a.name || '+' + a.phone)} · ${esc(a.service || 'Service')}${a.when_text && !a.date ? ` · asked for <b>${esc(a.when_text)}</b>` : ''}</p>
      ${slotPickerHtml(a.date && a.date >= apptData.today ? a.date : apptData.today)}
      <label class="switch"><input type="checkbox" name="notify" checked><span>Tell the patient on WhatsApp</span></label></form>`,
    foot: `<button class="btn" data-close>Back</button><button class="btn primary" id="pickSave">${ic('check', 'sm')} ${action === 'move' ? 'Move' : 'Confirm'}</button>`,
  });
  const f = $('#pickForm', s);
  f.date.onchange = () => fillSlots(f);
  fillSlots(f, a.time);
  $('#pickSave', s).onclick = () => {
    if (!f.date.value || !f.time.value) return toast('Choose a date and a free time', true);
    apptAction({ id: a.id, action, date: f.date.value, time: f.time.value, notify: f.notify.checked });
  };
}

async function apptEditor() {
  if (!apptData) return;
  const products = await api('products')
    .then((r) => r.products.filter((p) => p.active))
    .catch(() => []);
  const s = modal({
    title: 'Add appointment',
    body: `<form id="addForm" autocomplete="off">
      <div class="grid2"><label class="field"><span>Name</span><input name="name" placeholder="e.g. Meera Nair"></label>
      <label class="field"><span>WhatsApp number</span><input name="phone" inputmode="tel" placeholder="919876543210" required>${hint('With country code, e.g. 91 for India.')}</label></div>
      <label class="field"><span>Service</span><select name="service_id">${products.map((p) => `<option value="${p.id}">${esc(p.name)}${p.price ? ' · ' + esc(p.price) : ''}</option>`).join('')}<option value="">Other</option></select></label>
      ${slotPickerHtml(apptData.today)}
      <label class="switch"><input type="checkbox" name="notify" checked><span>Send a WhatsApp confirmation<small>WhatsApp allows this only if the patient messaged you in the last 24 hours; otherwise just save it.</small></span></label></form>`,
    foot: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="addSave">${ic('check', 'sm')} Add</button>`,
  });
  const f = $('#addForm', s);
  f.date.onchange = () => fillSlots(f);
  fillSlots(f);
  $('#addSave', s).onclick = async () => {
    if (!f.phone.value || !f.date.value || !f.time.value)
      return toast('Fill in the number, date and a free time', true);
    try {
      const r = await api('appointment_create', {
        body: {
          name: f.name.value,
          phone: f.phone.value,
          service_id: f.service_id.value,
          date: f.date.value,
          time: f.time.value,
          notify: f.notify.checked,
        },
      });
      toast(
        r.not_sent && f.notify.checked ? `Added. WhatsApp message not sent: ${r.not_sent}` : 'Appointment added ✅',
        Boolean(r.not_sent && f.notify.checked),
      );
      closeModal();
      apptTab = 'upcoming';
      drawAppointments();
    } catch (e) {
      fail(e);
    }
  };
}
