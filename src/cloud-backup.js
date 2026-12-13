// Cloud backup for hosts without a disk (Render free plan): the whole server's data — every account,
// chat, product, answer, voice note and setting — is saved, compressed, to a file in a PRIVATE GitHub
// repository a few minutes after changes and when the server stops, and loaded back when it starts empty.
//
//   BACKUP_GITHUB_REPO   owner/repo of a private repository you own (e.g. lcmproductionspvtltd/ibill-crm-data)
//   BACKUP_GITHUB_TOKEN  fine-grained token for that repository only, "Contents: Read and write"
//   BACKUP_GITHUB_PATH   optional file name (default ibill-crm-data.json.gz)
//   BACKUP_GITHUB_BRANCH optional branch (default: the repository's default branch)
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const store = require('./store');

const REPO = (process.env.BACKUP_GITHUB_REPO || '').trim();
const TOKEN = (process.env.BACKUP_GITHUB_TOKEN || '').trim();
const FILE = (process.env.BACKUP_GITHUB_PATH || 'ibill-crm-data.json.gz').trim();
const BRANCH = (process.env.BACKUP_GITHUB_BRANCH || '').trim();
const API = (process.env.BACKUP_GITHUB_API || 'https://api.github.com').replace(/\/$/, ''); // tests only
const MAX_BYTES = 45 * 1024 * 1024; // GitHub's file API limit is a little higher
const EVERY_MS = 5 * 60 * 1000;
const enabled = () => Boolean(/^[\w.-]+\/[\w.-]+$/.test(REPO) && TOKEN);

const state = { enabled: enabled(), repo: REPO, file: FILE, last_ok: null, last_error: null, bytes: 0, restored: null };
let lastSig = '';
let sha = null;
let running = null;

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
/** Cheap "has anything changed?" check: names, sizes and times only. */
function signature() {
  let sig = '';
  for (const rel of walk(store.DATA_DIR)) {
    const st = fs.statSync(path.join(store.DATA_DIR, rel));
    sig += `${rel}:${st.size}:${Math.round(st.mtimeMs)};`;
  }
  return require('crypto').createHash('sha1').update(sig).digest('hex');
}
function pack() {
  const files = {};
  for (const rel of walk(store.DATA_DIR))
    files[rel] = fs.readFileSync(path.join(store.DATA_DIR, rel)).toString('base64');
  return zlib.gzipSync(
    JSON.stringify({ app: 'ibill-crm-server', version: 1, created_at: new Date().toISOString(), files }),
  );
}

async function gh(method, url, body, accept = 'application/vnd.github+json') {
  const res = await fetch(`${API}/repos/${REPO}/contents/${encodeURIComponent(FILE)}${url}`, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: accept,
      'User-Agent': 'iBill-WhatsApp-CRM-backup',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60000),
  });
  return res;
}
const ref = () => (BRANCH ? `?ref=${encodeURIComponent(BRANCH)}` : '');

async function currentSha() {
  const r = await gh('GET', ref());
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  return (await r.json()).sha || null;
}

/** Save to GitHub if anything changed (or always, with force). */
async function save(force = false) {
  if (!enabled()) return false;
  if (running) return running;
  running = (async () => {
    try {
      store.flushAll();
      const sig = signature();
      if (!force && sig === lastSig) return false;
      const buf = pack();
      if (buf.length > MAX_BYTES)
        throw new Error(`Data is ${Math.round(buf.length / 1048576)} MB — over the 45 MB the backup can hold.`);
      if (sha === null) sha = await currentSha();
      const put = async () =>
        gh('PUT', '', {
          message: `Backup ${new Date().toISOString()}`,
          content: buf.toString('base64'),
          ...(sha ? { sha } : {}),
          ...(BRANCH ? { branch: BRANCH } : {}),
        });
      let r = await put();
      if (r.status === 409 || r.status === 422) {
        sha = await currentSha(); // someone else (or an older run) changed it: retry once
        r = await put();
      }
      if (!r.ok) throw new Error(`GitHub answered ${r.status}: ${(await r.text()).slice(0, 160)}`);
      sha = (await r.json()).content?.sha || null;
      lastSig = sig;
      Object.assign(state, { last_ok: new Date().toISOString(), last_error: null, bytes: buf.length });
      return true;
    } catch (e) {
      state.last_error = e.message;
      console.error('  ⚠️  Cloud backup failed:', e.message);
      return false;
    } finally {
      running = null;
    }
  })();
  return running;
}

/** On a fresh start with no data: load the last backup. Must run before anything reads the data. */
async function restoreIfEmpty() {
  if (!enabled()) return false;
  if (fs.existsSync(path.join(store.DATA_DIR, 'accounts.json'))) return false;
  try {
    const r = await gh('GET', ref(), null, 'application/vnd.github.raw');
    if (r.status === 404) {
      console.log('  ☁️  Cloud backup: no backup yet — it will be created after the first changes.');
      return false;
    }
    if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
    const b = JSON.parse(zlib.gunzipSync(Buffer.from(await r.arrayBuffer())).toString());
    if (b.app !== 'ibill-crm-server' || !b.files) throw new Error('not an iBill WhatsApp CRM server backup');
    let n = 0;
    for (const [rel, data] of Object.entries(b.files)) {
      const clean = path.posix.normalize(rel);
      if (clean.startsWith('..') || path.posix.isAbsolute(clean) || !/^[\w./-]+$/.test(clean)) continue;
      const file = path.join(store.DATA_DIR, clean);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(String(data), 'base64'));
      n++;
    }
    state.restored = { at: new Date().toISOString(), files: n, from: b.created_at };
    lastSig = signature();
    console.log(`  ☁️  Restored ${n} files from the cloud backup of ${b.created_at}`);
    return true;
  } catch (e) {
    state.last_error = 'Restore failed: ' + e.message;
    console.error('  ⚠️  Could not restore the cloud backup:', e.message);
    return false;
  }
}

function start() {
  if (!enabled()) return;
  lastSig = signature(); // just restored or unchanged: nothing to save yet
  setInterval(() => save(), EVERY_MS).unref();
  store.onShutdown(() => save());
  console.log(`  ☁️  Cloud backup on: ${REPO}/${FILE} (every 5 minutes after changes, and when the server stops)`);
}

const status = () => ({ ...state, enabled: enabled() });

module.exports = { restoreIfEmpty, start, save, status };
