// JSON-file storage. No database: everything lives in plain .json files under DATA_DIR.
// Files are cached in memory and written atomically (write temp file -> rename), so a crash never corrupts them.
'use strict';
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', '..', 'data'));
fs.mkdirSync(DATA_DIR, { recursive: true });

const cache = new Map(); // name -> data
const timers = new Map(); // name -> pending write

const fileOf = (name) => path.join(DATA_DIR, name + '.json');

function load(name, fallback) {
  if (cache.has(name)) return cache.get(name);
  let data;
  try {
    data = JSON.parse(fs.readFileSync(fileOf(name), 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') console.error(`[store] could not read ${name}.json:`, e.message);
    data = typeof fallback === 'function' ? fallback() : JSON.parse(JSON.stringify(fallback ?? {}));
  }
  cache.set(name, data);
  return data;
}

function writeNow(name) {
  timers.delete(name);
  if (!cache.has(name)) return;
  const file = fileOf(name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cache.get(name)));
  fs.renameSync(tmp, file);
}

function save(name) {
  if (timers.has(name)) return;
  timers.set(
    name,
    setTimeout(() => writeNow(name), 400),
  );
}

function flushAll() {
  for (const [name, t] of timers) {
    clearTimeout(t);
    writeNow(name);
  }
}

function remove(name) {
  cache.delete(name);
  const t = timers.get(name);
  if (t) {
    clearTimeout(t);
    timers.delete(name);
  }
  fs.rmSync(fileOf(name), { force: true });
}

function removeDir(rel) {
  for (const key of [...cache.keys()]) if (key.startsWith(rel + '/')) remove(key);
  fs.rmSync(path.join(DATA_DIR, rel), { recursive: true, force: true });
}

// Drop cached files under a folder (after files there were replaced on disk, e.g. a restore)
function forget(rel) {
  for (const key of [...cache.keys()])
    if (key.startsWith(rel + '/')) {
      const t = timers.get(key);
      if (t) {
        clearTimeout(t);
        timers.delete(key);
      }
      cache.delete(key);
    }
}

// Drop everything cached (after the whole data folder was replaced by a server restore)
function forgetAll() {
  for (const t of timers.values()) clearTimeout(t);
  timers.clear();
  cache.clear();
}

for (const sig of ['SIGINT', 'SIGTERM'])
  process.on(sig, () => {
    flushAll();
    process.exit(0);
  });
process.on('exit', flushAll);

module.exports = { DATA_DIR, load, save, remove, removeDir, flushAll, forget, forgetAll };
