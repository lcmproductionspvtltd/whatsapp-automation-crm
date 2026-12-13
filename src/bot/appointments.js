// Appointments for service businesses: opening hours, slot length, patients per slot,
// reading a day / time from a message (11 languages) and finding free slots.
// Times are local to the business (Settings → time zone) and stored as 'YYYY-MM-DD' + 'HH:MM'.
'use strict';

const DEFAULT_HOURS = {
  0: null,
  1: ['09:00', '18:00'],
  2: ['09:00', '18:00'],
  3: ['09:00', '18:00'],
  4: ['09:00', '18:00'],
  5: ['09:00', '18:00'],
  6: ['09:00', '18:00'],
};

function hours(ws) {
  try {
    const h = JSON.parse(ws.get('appt_hours') || '{}');
    return Object.keys(h).length ? h : DEFAULT_HOURS;
  } catch {
    return DEFAULT_HOURS;
  }
}
const slotMin = (ws) => Math.max(5, Math.min(480, Number(ws.get('appt_slot_min')) || 30));
const capacity = (ws) => Math.max(1, Math.min(50, Number(ws.get('appt_capacity')) || 1));
const toMin = (hm) => {
  const [h, m] = String(hm).split(':').map(Number);
  return h * 60 + (m || 0);
};
const toHM = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const pad = (n) => String(n).padStart(2, '0');

/** Today's date and the time now, in the business's time zone. */
function now(ws, at = Date.now()) {
  const tz = ws.get('timezone') || 'Asia/Kolkata';
  let parts;
  try {
    parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      })
        .formatToParts(new Date(at))
        .map((p) => [p.type, p.value]),
    );
  } catch {
    const d = new Date(at);
    parts = {
      year: d.getFullYear(),
      month: pad(d.getMonth() + 1),
      day: pad(d.getDate()),
      hour: pad(d.getHours()),
      minute: pad(d.getMinutes()),
    };
  }
  return { date: `${parts.year}-${parts.month}-${parts.day}`, min: Number(parts.hour) * 60 + Number(parts.minute) };
}
const addDays = (date, n) => {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const weekday = (date) => new Date(date + 'T12:00:00Z').getUTCDay();

// ---------- reading a day and a time from text ----------
const DAY_WORDS = [
  [0, /\b(sun(day)?|njayar|ravivar|raviwar)\b|ഞായർ|रविवार|الأحد|ஞாயிறு|ఆదివారం|ಭಾನುವಾರ|রবিবার|રવિવાર|ਐਤਵਾਰ/i],
  [1, /\b(mon(day)?|thinkal|somvar|somwar)\b|തിങ്കൾ|सोमवार|الاثنين|திங்கள்|సోమవారం|ಸೋಮವಾರ|সোমবার|સોમવાર|ਸੋਮਵਾਰ/i],
  [
    2,
    /\b(tue(s|sday)?|chovva|mangalvar|mangalwar)\b|ചൊവ്വ|मंगलवार|الثلاثاء|செவ்வாய்|మంగళవారం|ಮಂಗಳವಾರ|মঙ্গলবার|મંગળવાર|ਮੰਗਲਵਾਰ/i,
  ],
  [3, /\b(wed(nesday)?|budhan|budhvar|budhwar)\b|ബുധൻ|बुधवार|الأربعاء|புதன்|బుధవారం|ಬುಧವಾರ|বুধবার|બુધવાર|ਬੁੱਧਵਾਰ/i],
  [
    4,
    /\b(thu(r|rs|rsday)?|vyazham|guruvar|guruwar)\b|വ്യാഴം|गुरुवार|الخميس|வியாழன்|గురువారం|ಗುರುವಾರ|বৃহস্পতিবার|ગુરુવાર|ਵੀਰਵਾਰ/i,
  ],
  [
    5,
    /\b(fri(day)?|velli|shukravar|shukrawar)\b|വെള്ളി|शुक्रवार|الجمعة|வெள்ளி|శుక్రవారం|ಶುಕ್ರವಾರ|শুক্রবার|શુક્રવાર|ਸ਼ੁੱਕਰਵਾਰ/i,
  ],
  [6, /\b(sat(urday)?|shani|shanivar|shaniwar)\b|ശനി|शनिवार|السبت|சனி|శనివారం|ಶನಿವಾರ|শনিবার|શનિવાર|ਸ਼ਨੀਵਾਰ/i],
];
const TODAY = /\b(today|tonight|innu|aaj|ippol)\b|ഇന്ന്|आज|اليوم|இன்று|ఈరోజు|ಇಂದು|আজ|આજે|ਅੱਜ/i;
const DAY_AFTER = /\b(day after( tomorrow)?|mattannal|parso|parson)\b|മറ്റന്നാൾ|परसों|بعد غد/i;
const TOMORROW = /\b(tomorrow|tmrw|tmr|tomo|naale|nale|kal)\b|നാളെ|कल|غدا|غداً|بكرة|நாளை|రేపు|ನಾಳೆ|কাল|કાલે|ਕੱਲ੍ਹ/i;
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const PARTS = [
  [
    'morning',
    /\b(morning|am|a\.m|raavile|ravile|subah|subha)\b|രാവിലെ|सुबह|صباح|காலை|ఉదయం|ಬೆಳಿಗ್ಗೆ|সকাল|સવારે|ਸਵੇਰੇ/i,
    [7 * 60, 12 * 60],
  ],
  [
    'afternoon',
    /\b(afternoon|noon|uchakku|uchaykku|uchakk|dopahar)\b|ഉച്ച|दोपहर|ظهر|மதியம்|మధ్యాహ్నం|ಮಧ್ಯಾಹ್ನ|দুপুর|બપોરે|ਦੁਪਹਿਰ/i,
    [12 * 60, 16 * 60],
  ],
  [
    'evening',
    /\b(evening|pm|p\.m|vaikittu|vaikunneram|vaikunnaram|vaikit|shaam|sham)\b|വൈകിട്ട്|വൈകുന്നേരം|शाम|مساء|மாலை|సాయంత్రం|ಸಂಜೆ|সন্ধ্যা|বিকাল|સાંજે|ਸ਼ਾਮ/i,
    [16 * 60, 21 * 60],
  ],
  [
    'night',
    /\b(night|tonight|raathri|rathri|raat)\b|രാത്രി|रात|ليل|இரவு|రాత్రి|ರಾತ್ರಿ|রাত|રાત્રે|ਰਾਤ/i,
    [19 * 60, 23 * 60],
  ],
];

/** { date: 'YYYY-MM-DD' | null, time: 'HH:MM' | null, part: 'morning' | … | null } */
function parse(ws, text) {
  const t = ` ${String(text || '').toLowerCase()} `;
  const today = now(ws).date;
  let date = null;
  if (DAY_AFTER.test(t)) date = addDays(today, 2);
  else if (TOMORROW.test(t)) date = addDays(today, 1);
  else if (TODAY.test(t)) date = today;
  else {
    const day = DAY_WORDS.find(([, re]) => re.test(t));
    if (day) {
      let n = (day[0] - weekday(today) + 7) % 7;
      if (/\bnext\b/.test(t) && n === 0) n = 7;
      date = addDays(today, n);
    }
  }
  // 14/12, 14-12-2026, 14 dec, dec 14, 14th
  let m = t.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  if (!date && m) date = makeDate(today, Number(m[1]), Number(m[2]), m[3]);
  if (!date && (m = t.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/)))
    date = makeDate(today, Number(m[1]), MONTHS.indexOf(m[2]) + 1);
  if (!date && (m = t.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s*(\d{1,2})(?:st|nd|rd|th)?\b/)))
    date = makeDate(today, Number(m[2]), MONTHS.indexOf(m[1]) + 1);
  if (!date && (m = t.match(/\b(\d{1,2})(st|nd|rd|th)\b/))) {
    const [y, mo] = today.split('-').map(Number);
    date = makeDate(today, Number(m[1]), mo, y);
    if (date && date < today) date = makeDate(today, Number(m[1]), mo === 12 ? 1 : mo + 1, mo === 12 ? y + 1 : y);
  }

  const part = (PARTS.find(([, re]) => re.test(t)) || [])[0] || null;
  // time: 6pm, 6:30 pm, 18:00, 10 manikku, 5 बजे, الساعة 6
  let time = null;
  const cleaned = t.replace(/\b\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?\b/g, ' ').replace(/\b\d{1,2}(st|nd|rd|th)\b/g, ' ');
  m =
    cleaned.match(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?)/) ||
    cleaned.match(/\b(\d{1,2})[:.](\d{2})\b/) ||
    cleaned.match(/\b(\d{1,2})\s*(?:o'?clock|manikku|monikku|mani|baje|hrs|hours)\b/) ||
    cleaned.match(/(\d{1,2})\s*(?:മണി|बजे|மணி|గంటల|ಗಂಟೆ|টায়|વાગ્યે|ਵਜੇ)/) ||
    cleaned.match(/(?:at|@|الساعة)\s*(\d{1,2})\b/) ||
    (date || part ? cleaned.match(/(?:^|\s)(\d{1,2})(?=\s|$)/) : null); // "today 3", "Monday 11"
  if (m) {
    let h = Number(m[1]);
    const min = Number(m[2] && /^\d{2}$/.test(m[2]) ? m[2] : 0);
    const ap = (m[3] || '').replace(/\./g, '');
    if (ap.startsWith('p') && h < 12) h += 12;
    else if (ap.startsWith('a') && h === 12) h = 0;
    else if (!ap) {
      if (part === 'evening' || part === 'night' || part === 'afternoon') {
        if (h < 12) h += 12;
      } else if (part !== 'morning' && h >= 1 && h <= 7) h += 12; // "come at 5" = 5 pm
    }
    if (h <= 23 && min <= 59) time = toHM(h * 60 + min);
  }
  return { date, time, part };
}
function makeDate(today, d, mo, y) {
  const [ty] = today.split('-').map(Number);
  let year = y ? Number(String(y).length === 2 ? '20' + y : y) : ty;
  if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
  let s = `${year}-${pad(mo)}-${pad(d)}`;
  if (!y && s < today) s = `${year + 1}-${pad(mo)}-${pad(d)}`;
  const check = new Date(s + 'T12:00:00Z');
  return check.getUTCDate() === d ? s : null;
}

// ---------- availability ----------
const active = (b) => b.status === 'requested' || b.status === 'confirmed';
function taken(ws, date, time) {
  const start = toMin(time),
    len = slotMin(ws);
  return ws.bookings.filter((b) => active(b) && b.date === date && b.time && Math.abs(toMin(b.time) - start) < len)
    .length;
}
/** null when bookable, otherwise why not: 'past' | 'closed_day' | 'closed_time' | 'full' */
function problem(ws, date, time) {
  const n = now(ws);
  const h = hours(ws)[weekday(date)];
  if (date < n.date || (time && date === n.date && toMin(time) <= n.min + 15)) return 'past';
  if (!h) return 'closed_day';
  if (!time) return null;
  if (toMin(time) < toMin(h[0]) || toMin(time) + slotMin(ws) > toMin(h[1])) return 'closed_time';
  if (taken(ws, date, time) >= capacity(ws)) return 'full';
  return null;
}
/** Free slots, starting from a day (and a part of the day), up to `max`, looking ahead up to 14 days. */
function freeSlots(ws, { date, part, near, max = 9, days = 14 } = {}) {
  const n = now(ws);
  const out = [];
  const first = date && date >= n.date ? date : n.date;
  const range = part ? (PARTS.find((p) => p[0] === part) || [])[2] : null;
  for (let i = 0; i < days && out.length < max; i++) {
    const d = addDays(first, i);
    const h = hours(ws)[weekday(d)];
    if (!h) continue;
    let slots = [];
    for (let m = toMin(h[0]); m + slotMin(ws) <= toMin(h[1]); m += slotMin(ws)) {
      const t = toHM(m);
      if (range && i === 0 && date && (m < range[0] || m >= range[1])) continue;
      if (!problem(ws, d, t)) slots.push(t);
    }
    if (near && i === 0) slots.sort((a, b) => Math.abs(toMin(a) - toMin(near)) - Math.abs(toMin(b) - toMin(near)));
    for (const t of slots) {
      if (out.length >= max) break;
      out.push({ date: d, time: t });
    }
  }
  return out.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

// ---------- formatting ----------
const LOCALE = {
  en: 'en-IN',
  ml: 'ml-IN',
  mg: 'en-IN',
  hi: 'hi-IN',
  ar: 'ar',
  ta: 'ta-IN',
  te: 'te-IN',
  kn: 'kn-IN',
  bn: 'bn-IN',
  gu: 'gu-IN',
  pa: 'pa-IN',
};
function label(date, time, lang = 'en') {
  const d = new Date(`${date}T${time || '12:00'}:00Z`);
  const loc = LOCALE[lang] || 'en-IN';
  const day = d.toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  if (!time) return day;
  const t = d.toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
  return `${day}, ${t}`;
}
function hoursText(ws) {
  const h = hours(ws);
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const fmt = (hm) => label('2026-01-05', hm).split(', ').pop();
  const groups = [];
  for (const i of [1, 2, 3, 4, 5, 6, 0]) {
    const key = h[i] ? h[i].join('-') : 'closed';
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.days.push(names[i]);
    else groups.push({ key, days: [names[i]], h: h[i] });
  }
  return groups
    .filter((g) => g.h)
    .map(
      (g) =>
        `${g.days.length > 1 ? g.days[0] + '–' + g.days[g.days.length - 1] : g.days[0]} ${fmt(g.h[0])}–${fmt(g.h[1])}`,
    )
    .join(' · ');
}

module.exports = {
  hours,
  slotMin,
  capacity,
  now,
  parse,
  problem,
  freeSlots,
  label,
  hoursText,
  addDays,
  DEFAULT_HOURS,
  active,
};
