// Backup & restore — files you download and keep yourself (nothing is sent anywhere).
//  • Business backup: one business with everything — WhatsApp connection, contacts, all chats and messages,
//    products / services, voice notes and files, answers, workflows, appointments, settings.
//  • Server backup (owner): every business, all logins and team members — e.g. to move to a new computer.
// Files are compressed (.json.gz). Old uncompressed .json backups still restore.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const store = require('./store');
const { reloadWs } = require('./workspace');

const MAX_BYTES = 400 * 1024 * 1024; // before compression
const SKIP = (rel) => /(^|\/)\.local-key$|\.tmp$|\.safari\.webm$/.test(rel);

function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    const rel = path.relative(base, full).split(path.sep).join('/');
    if (e.isDirectory()) walk(full, base, out);
    else if (e.isFile() && !SKIP(rel)) out.push(rel);
  }
  return out;
}
function readAll(dir) {
  store.flushAll();
  const files = {};
  let total = 0;
  for (const rel of walk(dir)) {
    const data = fs.readFileSync(path.join(dir, rel));
    total += data.length;
    if (total > MAX_BYTES) throw new Error('Your data is over 400 MB — too big for one backup file.');
    files[rel] = data.toString('base64');
  }
  return files;
}
function cleanEntries(files) {
  return Object.entries(files || {})
    .map(([rel, data]) => [path.posix.normalize(rel), data])
    .filter(([rel]) => !rel.startsWith('..') && !path.posix.isAbsolute(rel) && /^[\w./-]+$/.test(rel) && !SKIP(rel));
}
function writeAll(dir, entries) {
  for (const [rel, data] of entries) {
    const file = path.join(dir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(String(data), 'base64'));
  }
}

/** Backup object → compressed file contents. */
const encode = (obj) => zlib.gzipSync(JSON.stringify(obj));
/** File contents (compressed or not) → backup object. */
function decode(buf) {
  let b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf || '');
  try {
    if (b[0] === 0x1f && b[1] === 0x8b) b = zlib.gunzipSync(b);
    return JSON.parse(b.toString('utf8'));
  } catch {
    throw new Error('This is not an iBill WhatsApp CRM backup file.');
  }
}

// ---------- one business ----------
function pack(ws) {
  return {
    app: 'whatsapp-crm',
    version: 2,
    created_at: new Date().toISOString(),
    files: readAll(path.join(store.DATA_DIR, ws.base)),
  };
}
function unpack(ws, b) {
  if (b && b.app === 'ibill-crm-server')
    throw new Error('This is a server backup (all businesses). Restore it under Accounts → Server backup.');
  if (!b || b.app !== 'whatsapp-crm' || !b.files || typeof b.files !== 'object')
    throw new Error('This is not an iBill WhatsApp CRM backup file.');
  const entries = cleanEntries(b.files);
  if (!entries.length) throw new Error('The backup file is empty.');
  const dir = path.join(store.DATA_DIR, ws.base);
  store.flushAll();
  store.forget(ws.base);
  fs.rmSync(dir, { recursive: true, force: true });
  writeAll(dir, entries);
  reloadWs(ws.id);
  return entries.length;
}

// ---------- the whole server (owner) ----------
function packServer() {
  return { app: 'ibill-crm-server', version: 1, created_at: new Date().toISOString(), files: readAll(store.DATA_DIR) };
}
function unpackServer(b) {
  if (b && b.app === 'whatsapp-crm')
    throw new Error('This is a business backup. Restore it in Settings → Backup & restore of that business.');
  if (!b || b.app !== 'ibill-crm-server' || !b.files)
    throw new Error('This is not an iBill WhatsApp CRM server backup.');
  const entries = cleanEntries(b.files);
  if (!entries.some(([rel]) => rel === 'accounts.json')) throw new Error('This server backup has no accounts in it.');
  store.flushAll();
  // replace everything except this computer's own updater key
  for (const e of fs.readdirSync(store.DATA_DIR))
    if (e !== '.local-key') fs.rmSync(path.join(store.DATA_DIR, e), { recursive: true, force: true });
  writeAll(store.DATA_DIR, entries);
  store.forgetAll();
  require('./workspace').forgetAll();
  return entries.length;
}

// On a fresh start (e.g. Render free plan after a restart) load the owner's data from RESTORE_URL
async function restoreFromUrl(ws, url) {
  try {
    // RESTORE_TOKEN: optional, for private links
    const headers = process.env.RESTORE_TOKEN ? { Authorization: 'Bearer ' + process.env.RESTORE_TOKEN } : {};
    const r = await fetch(url, { redirect: 'follow', headers });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const n = unpack(ws, decode(Buffer.from(await r.arrayBuffer())));
    console.log(`  ♻️  Restored ${n} files from RESTORE_URL`);
    return true;
  } catch (e) {
    console.error('  ⚠️  Could not restore from RESTORE_URL:', e.message);
    return false;
  }
}

module.exports = { pack, unpack, packServer, unpackServer, encode, decode, restoreFromUrl };
