#!/usr/bin/env node
// iBill WhatsApp CRM — zero dependencies. Run:  node server.js
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const zlib = require('zlib');

const store = require('./src/core/store');
const api = require('./src/api');
const auth = require('./src/core/auth');
const webhook = require('./src/whatsapp/webhook');
const restApi = require('./src/integrations/rest-api');
const { oggToWebm } = require('./src/whatsapp/ogg');
const tunnel = require('./src/core/tunnel');
const { getWs, initWs, applyEnv } = require('./src/core/workspace');
const { mimeOf } = require('./src/core/util');

const PORT = Number(process.env.PORT || 3000);
const TRUST_PROXY = Boolean(process.env.RENDER || process.env.TRUST_PROXY);
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY = 110 * 1024 * 1024;

function readBody(req, limit = MAX_BODY) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('File too large'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendJson(res, status, data) {
  if (res.headersSent) return;
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

// The app's own text files are compressed once and kept in memory: ~70% fewer bytes to every
// phone, and no compression work per request.
const gzCache = new Map(); // file -> { etag, buf }
const COMPRESS = /^(text\/|application\/(javascript|json|manifest\+json)|image\/svg)/;
function gzipped(file, etag) {
  const hit = gzCache.get(file);
  if (hit && hit.etag === etag) return hit.buf;
  const buf = zlib.gzipSync(fs.readFileSync(file), { level: 9 });
  gzCache.set(file, { etag, buf });
  return buf;
}

function sendFile(req, res, file, { cache = 'no-cache', download = false, compress = false } = {}) {
  let st;
  try {
    st = fs.statSync(file);
  } catch {
    res.writeHead(404);
    return res.end('Not found');
  }
  if (!st.isFile()) {
    res.writeHead(404);
    return res.end('Not found');
  }
  const type = mimeOf(file);
  // Unchanged files are answered with "304 Not Modified" — no bytes sent, almost no CPU
  const etag = `W/"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
  if (req.headers['if-none-match'] === etag && !req.headers.range) {
    res.writeHead(304, { ETag: etag, 'Cache-Control': cache });
    return res.end();
  }
  const headers = {
    ETag: etag,
    'Content-Type': type,
    'Cache-Control': cache,
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
  };
  if (download) headers['Content-Disposition'] = `attachment; filename="${path.basename(file)}"`;
  if (
    compress &&
    st.size > 1024 &&
    !req.headers.range &&
    COMPRESS.test(type) &&
    /\bgzip\b/.test(req.headers['accept-encoding'] || '')
  ) {
    const buf = gzipped(file, etag);
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = buf.length;
    headers.Vary = 'Accept-Encoding';
    delete headers['Accept-Ranges'];
    res.writeHead(200, headers);
    return res.end(req.method === 'HEAD' ? undefined : buf);
  }
  let start = 0,
    end = st.size - 1,
    status = 200;
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (m && st.size) {
    if (m[1]) start = Number(m[1]);
    if (m[2]) end = Math.min(Number(m[2]), st.size - 1);
    if (!m[1] && m[2]) {
      start = Math.max(0, st.size - Number(m[2]));
      end = st.size - 1;
    }
    if (start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
      return res.end();
    }
    status = 206;
    headers['Content-Range'] = `bytes ${start}-${end}/${st.size}`;
  }
  headers['Content-Length'] = st.size ? end - start + 1 : 0;
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || !st.size) return res.end();
  fs.createReadStream(file, { start, end }).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = decodeURIComponent(url.pathname);
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  try {
    // ---- WhatsApp webhook (Meta) ----
    if (p === '/webhook') {
      if (req.method === 'GET') {
        const r = webhook.verify(url.searchParams);
        res.writeHead(r.status, { 'Content-Type': 'text/plain' });
        return res.end(r.body);
      }
      if (req.method === 'POST') {
        const raw = await readBody(req, 5 * 1024 * 1024);
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('OK'); // answer Meta immediately, then process
        webhook.receive(raw, req.headers).catch((e) => console.error('[webhook]', e));
        return;
      }
    }

    // ---- Public REST API for other software (API keys) ----
    if (p.startsWith('/api/v1/')) {
      const raw = req.method === 'POST' ? await readBody(req, 2 * 1024 * 1024) : null;
      return restApi.handle(req, res, p.slice(8), url.searchParams, raw);
    }

    // ---- JSON API (dashboard) ----
    if (p.startsWith('/api/')) {
      const action = p.slice(5);
      // Behind a hosting proxy (Render…) the real address is the one the proxy added last; locally the header
      // is ignored, so nobody can dodge the login lock by sending a made-up X-Forwarded-For.
      const xff = String(req.headers['x-forwarded-for'] || '');
      const ip = (TRUST_PROXY && xff ? xff.split(',').pop().trim() : '') || req.socket.remoteAddress || '';
      const secure = (req.headers['x-forwarded-proto'] || '').startsWith('https') || Boolean(req.socket.encrypted);
      let raw = null,
        body = {};
      if (req.method === 'POST') {
        raw = await readBody(req);
        if (String(req.headers['content-type'] || '').includes('application/json')) {
          try {
            body = JSON.parse(raw.toString('utf8') || '{}');
          } catch {
            return sendJson(res, 400, { error: 'Invalid JSON' });
          }
        }
      }
      const out = await api.handle({ req, res, action, query: url.searchParams, body, raw, ip, secure });
      if (out !== undefined) sendJson(res, 200, out);
      return;
    }

    // ---- uploaded / received media (logged-in users, own account only) ----
    if (p.startsWith('/media/')) {
      const acc = auth.current(req);
      if (!acc) {
        res.writeHead(401);
        return res.end('Login required');
      }
      let file = getWs(auth.wsIdOf(acc)).uploadPath(p.slice(7));
      // iPhone / Safari: WhatsApp voice notes (Ogg/Opus) are served as WebM/Opus, converted once and cached
      if (url.searchParams.get('as') === 'webm' && /\.(ogg|opus)$/i.test(file) && fs.existsSync(file)) {
        const cached = file.replace(/\.(ogg|opus)$/i, '.safari.webm');
        if (!fs.existsSync(cached)) {
          try {
            fs.writeFileSync(cached, oggToWebm(fs.readFileSync(file)));
          } catch {
            /* not Opus: serve the original */
          }
        }
        if (fs.existsSync(cached)) file = cached;
      }
      const mime = mimeOf(file);
      return sendFile(req, res, file, {
        cache: 'private, max-age=86400',
        download: !/^(image|audio|video)\//.test(mime),
      });
    }

    // ---- the dashboard (static files) ----
    // Local updater only: save everything and stop (from this computer, with the secret in the data folder)
    if (p === '/__local/shutdown' && req.method === 'POST') {
      const local = /^(127\.|::1$|::ffff:127\.)/.test(req.socket.remoteAddress || '');
      if (!local || !LOCAL_KEY || req.headers['x-local-key'] !== LOCAL_KEY) {
        res.writeHead(403);
        return res.end();
      }
      store.flushAll();
      res.writeHead(200);
      res.end('bye');
      return setTimeout(() => process.exit(0), 200);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
      return res.end();
    }
    // Password managers (iCloud Keychain, Google, 1Password…) jump straight to the change-password page
    if (p === '/.well-known/change-password') {
      res.writeHead(302, { Location: '/#options' });
      return res.end();
    }
    if (p === '/health') {
      res.writeHead(200);
      return res.end('ok');
    }
    const file = path.normalize(path.join(PUBLIC_DIR, p === '/' ? 'index.html' : p));
    if (!file.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      return res.end();
    }
    const isIcon = p.startsWith('/icons/');
    return sendFile(req, res, fs.existsSync(file) ? file : path.join(PUBLIC_DIR, 'index.html'), {
      compress: true,
      cache: isIcon ? 'public, max-age=604800' : 'no-cache',
    });
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error(e);
    sendJson(res, status, { error: e.message || 'Server error' });
  }
});

let LOCAL_KEY = '';

(async () => {
  // Fresh install: create the admin login
  const admin = auth.ensureAdmin();
  const owner = admin || auth.accounts().list.find((a) => a.role === 'owner');
  if (owner) {
    applyEnv(getWs(owner.id)); // before initWs, so WA_VERIFY_TOKEN wins over a random one
    initWs(owner.id);
    // Hosts without a disk start empty: reload the owner's data from a backup link if one is set
    if (admin && process.env.RESTORE_URL)
      require('./src/core/backup')
        .restoreFromUrl(getWs(owner.id), process.env.RESTORE_URL)
        .then((ok) => ok && applyEnv(initWs(owner.id)));
  }

  // Secret for the local updater's safe shutdown, kept in the data folder (readable only by you)
  try {
    LOCAL_KEY = require('crypto').randomBytes(24).toString('hex');
    fs.writeFileSync(path.join(store.DATA_DIR, '.local-key'), LOCAL_KEY, { mode: 0o600 });
  } catch {
    LOCAL_KEY = '';
  }

  server.listen(PORT, HOST, () => {
    const lan = Object.values(os.networkInterfaces())
      .flat()
      .filter((i) => i && i.family === 'IPv4' && !i.internal)
      .map((i) => i.address);
    console.log('\n  ✅ iBill WhatsApp CRM is running');
    console.log(`     On this computer:   http://localhost:${PORT}`);
    for (const ip of lan) console.log(`     On your phone (same Wi-Fi): http://${ip}:${PORT}`);
    console.log(`     Data folder:        ${store.DATA_DIR}\n`);
    if (process.argv.includes('--tunnel') || process.env.TUNNEL === '1')
      // every new tunnel address is sent to Meta for each connected WhatsApp account
      tunnel.start(PORT, (url) => require('./src/whatsapp/webhook-address').onAddress(url));
    if (process.argv.includes('--open')) {
      const cmd = process.platform === 'win32' ? 'start ""' : process.platform === 'darwin' ? 'open' : 'xdg-open';
      require('child_process').exec(`${cmd} http://localhost:${PORT}`);
    }
  });

  require('./src/automation/workflows').startClock(); // timed workflows: reminders, follow-ups, broadcasts
})();
