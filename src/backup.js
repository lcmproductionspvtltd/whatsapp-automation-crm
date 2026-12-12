// Backup & restore of one workspace (settings, contacts, chats, products, answers, media) as one JSON object.
'use strict';
const fs = require('fs');
const path = require('path');
const store = require('./store');
const { reloadWs } = require('./workspace');

const MAX_BYTES = 100 * 1024 * 1024;

function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, base, out);
    else if (e.isFile() && !e.name.endsWith('.tmp')) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

function pack(ws) {
  store.flushAll();
  const dir = path.join(store.DATA_DIR, ws.base);
  const files = {};
  let total = 0;
  for (const rel of walk(dir)) {
    const data = fs.readFileSync(path.join(dir, rel));
    total += data.length;
    if (total > MAX_BYTES) throw new Error('Your data is over 100 MB — too big for one backup file.');
    files[rel] = data.toString('base64');
  }
  return { app: 'whatsapp-crm', version: 1, created_at: new Date().toISOString(), files };
}

function unpack(ws, b) {
  if (!b || b.app !== 'whatsapp-crm' || !b.files || typeof b.files !== 'object')
    throw new Error('This is not an iBill WhatsApp CRM backup file.');
  const entries = Object.entries(b.files)
    .map(([rel, data]) => [path.posix.normalize(rel), data])
    .filter(([rel]) => !rel.startsWith('..') && !path.posix.isAbsolute(rel) && /^[\w./-]+$/.test(rel));
  if (!entries.length) throw new Error('The backup file is empty.');
  const dir = path.join(store.DATA_DIR, ws.base);
  store.flushAll();
  store.forget(ws.base);
  fs.rmSync(dir, { recursive: true, force: true });
  for (const [rel, data] of entries) {
    const file = path.join(dir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(String(data), 'base64'));
  }
  reloadWs(ws.id);
  return entries.length;
}

// On a fresh start (e.g. Render free plan after a restart) load the owner's data from RESTORE_URL
async function restoreFromUrl(ws, url) {
  try {
    // RESTORE_TOKEN: optional, for private links (e.g. a file in a private GitHub repo + a read-only token)
    const headers = process.env.RESTORE_TOKEN ? { Authorization: 'Bearer ' + process.env.RESTORE_TOKEN } : {};
    const r = await fetch(url, { redirect: 'follow', headers });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const n = unpack(ws, await r.json());
    console.log(`  ♻️  Restored ${n} files from RESTORE_URL`);
    return true;
  } catch (e) {
    console.error('  ⚠️  Could not restore from RESTORE_URL:', e.message);
    return false;
  }
}

module.exports = { pack, unpack, restoreFromUrl };
