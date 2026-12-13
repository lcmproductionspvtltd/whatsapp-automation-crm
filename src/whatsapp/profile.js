// Your WhatsApp business profile (photo, about, description…), fetched from Meta and kept locally.
// The photo is saved as a normal media file so it loads fast and works offline.
// Note: the WhatsApp Cloud API does not share customers' profile photos — only businesses' own.
'use strict';
const fs = require('fs');
const wa = require('./cloud-api');
const { nowIso } = require('../core/util');

const REFRESH_MS = 12 * 3600e3;
const busy = new Set();

function get(ws) {
  try {
    return JSON.parse(ws.get('wa_profile') || '{}');
  } catch {
    return {};
  }
}

async function refresh(ws) {
  if (!ws.connected() || busy.has(ws.id)) return get(ws);
  busy.add(ws.id);
  try {
    const p = await wa.businessProfile(ws);
    const old = get(ws);
    const out = {
      about: p.about || '',
      description: p.description || '',
      address: p.address || '',
      email: p.email || '',
      websites: p.websites || [],
      vertical: p.vertical || '',
      photo: old.photo || null,
      at: nowIso(),
    };
    if (p.profile_picture_url) {
      try {
        const f = await wa.downloadUrl(ws, p.profile_picture_url);
        if (old.photo && old.photo !== f) fs.rmSync(ws.uploadPath(old.photo), { force: true });
        out.photo = f;
      } catch (e) {
        console.warn('[profile] photo:', e.message);
      }
    } else if (old.photo) {
      fs.rmSync(ws.uploadPath(old.photo), { force: true });
      out.photo = null;
    }
    ws.set('wa_profile', JSON.stringify(out));
    return out;
  } finally {
    busy.delete(ws.id);
  }
}

/** For the app's header: refreshed in the background at most twice a day. */
function summary(ws) {
  const p = get(ws);
  if (ws.connected() && (!p.at || Date.now() - Date.parse(p.at) > REFRESH_MS))
    refresh(ws).catch((e) => console.warn('[profile]', e.message));
  return {
    name: ws.get('business_name'),
    phone: ws.get('display_phone'),
    photo: p.photo ? `/media/${p.photo}` : null,
    about: p.about || '',
  };
}

module.exports = { get, refresh, summary };
