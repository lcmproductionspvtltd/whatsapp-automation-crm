#!/usr/bin/env node
// WhatsApp Automation CRM — zero dependencies. Run:  node server.js
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const store = require('./src/store');
const api = require('./src/api');
const auth = require('./src/auth');
const webhook = require('./src/whatsapp/webhook');
const restApi = require('./src/integrations/rest-api');
const { oggToWebm } = require('./src/whatsapp/ogg');
const tunnel = require('./src/tunnel');
const { getWs, initWs, applyEnv } = require('./src/workspace');
const { mimeOf } = require('./src/util');

const PORT = Number(process.env.PORT || 3000);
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

function sendFile(req, res, file, { cache = 'no-cache', download = false } = {}) {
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
      const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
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
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405);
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
    return sendFile(req, res, fs.existsSync(file) ? file : path.join(PUBLIC_DIR, 'index.html'));
  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error(e);
    sendJson(res, status, { error: e.message || 'Server error' });
  }
});

// Fresh install: create the admin login
const admin = auth.ensureAdmin();
const owner = admin || auth.accounts().list.find((a) => a.role === 'owner');
if (owner) {
  applyEnv(getWs(owner.id)); // before initWs, so WA_VERIFY_TOKEN wins over a random one
  initWs(owner.id);
  // Hosts without a disk start empty: reload the owner's data from a backup link if one is set
  if (admin && process.env.RESTORE_URL)
    require('./src/backup')
      .restoreFromUrl(getWs(owner.id), process.env.RESTORE_URL)
      .then((ok) => ok && applyEnv(initWs(owner.id)));
}

server.listen(PORT, HOST, () => {
  const lan = Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
  console.log('\n  ✅ WhatsApp CRM is running');
  console.log(`     On this computer:   http://localhost:${PORT}`);
  for (const ip of lan) console.log(`     On your phone (same Wi-Fi): http://${ip}:${PORT}`);
  console.log(`     Data folder:        ${store.DATA_DIR}\n`);
  if (process.argv.includes('--tunnel') || process.env.TUNNEL === '1') tunnel.start(PORT);
  if (process.argv.includes('--open')) {
    const cmd = process.platform === 'win32' ? 'start ""' : process.platform === 'darwin' ? 'open' : 'xdg-open';
    require('child_process').exec(`${cmd} http://localhost:${PORT}`);
  }
});
