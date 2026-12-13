/* Small helpers: DOM lookups, escaping, formatting, icons, contact display. */
'use strict';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
// WhatsApp-style formatting: *bold* _italic_ ~strike~ ```mono```
const wfmt = (t) =>
  esc(t)
    .replace(/```([\s\S]+?)```/g, '<code>$1</code>')
    .replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,!?:\-])/g, '$1<b>$2</b>')
    .replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,!?:\-])/g, '$1<i>$2</i>')
    .replace(/(^|[\s(])~([^~\n]+)~(?=$|[\s).,!?:\-])/g, '$1<s>$2</s>');
const ic = (name, cls = '') => `<svg class="i ${cls}"><use href="#i-${name}"/></svg>`;
// iPhone / iPad (every browser there is Safari inside) and Safari on Mac can't reliably play WhatsApp's
// Ogg voice notes — the server hands them the same audio as WebM instead
const SAFARI_AUDIO =
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ||
  /^((?!chrome|chromium|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
const media = (f) =>
  window.DEMO_MEDIA
    ? window.DEMO_MEDIA(f)
    : '/media/' + encodeURIComponent(f) + (SAFARI_AUDIO && /\.(ogg|opus)$/i.test(f) ? '?as=webm' : '');
const STAGES = ['new', 'interested', 'hot lead', 'customer', 'lost'];
const isPhone = () => matchMedia('(max-width: 900px)').matches;

function hue(s) {
  let h = 0;
  for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}
const displayName = (c) => c.name || c.profile_name || '+' + c.wa_id;
const initials = (c) => {
  const n = (c.name || c.profile_name || '').trim();
  return n
    ? n
        .split(/\s+/)
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : ic('user', 'sm');
};
const avatar = (c, cls = '') =>
  `<div class="avatar ${cls}" style="--h:${hue(c.wa_id || c.username || '')}">${initials(c)}</div>`;
/** Service business (clinic, salon…)? Then the app says "services" instead of "products". */
const isSvc = () => Boolean(typeof meInfo !== 'undefined' && meInfo && meInfo.business_type === 'services');
const PS = (shop, svc) => (isSvc() ? svc : shop);
/** Products AND services (e.g. a salon that sells products): each item is one or the other. */
const isBoth = () => Boolean(typeof meInfo !== 'undefined' && meInfo && meInfo.business_type === 'both');
/** Appointments are possible (services, or products and services). */
const canBook = () => isSvc() || isBoth();
/** Labels for a page that lists products, services, or both. */
const PSB = (shop, svc, both) => (isBoth() ? both : PS(shop, svc));

/** A round photo when there is one (your WhatsApp business photo), otherwise coloured initials. */
const avatarHtml = (name, photo, cls = '') =>
  photo
    ? `<div class="avatar has-img ${cls}"><img src="${esc(photo)}" alt="" loading="lazy" decoding="async"></div>`
    : avatar({ name, wa_id: name }, cls);
const stagePill = (s) =>
  `<span class="pill ${{ 'hot lead': 'red', interested: 'amber', lost: 'gray', new: 'blue' }[s] || ''}">${s === 'hot lead' ? ic('flame') : ''}${esc(s || 'new')}</span>`;

function fmtTime(iso) {
  if (!iso) return '';
  const d = new Date(iso),
    now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
}
function fmtDay(iso) {
  const d = new Date(iso),
    now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric',
  });
}
const mmss = (s) => {
  s = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// Remember small UI choices (open tab, open chat) for this browser tab, so a refresh comes back to the same place
const recall = (k, d) => {
  try {
    return sessionStorage.getItem('ui:' + k) ?? d;
  } catch {
    return d;
  }
};
const remember = (k, v) => {
  try {
    if (v == null) sessionStorage.removeItem('ui:' + k);
    else sessionStorage.setItem('ui:' + k, v);
  } catch {
    /* private mode */
  }
};
