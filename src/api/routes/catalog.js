// API: Products and file uploads.
'use strict';
const ogg = require('../../whatsapp/ogg');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ALLOWED, kindOf, nowIso } = require('../../util');
const { fail, cleanAnswers } = require('../http');

module.exports = {
  'GET products': ({ ws }) => ({ products: ws.products }),

  'POST product_save': ({ ws, body }) => {
    if (!String(body.name || '').trim()) fail('Product name is required');
    let p = body.id ? ws.products.find((x) => x.id === Number(body.id)) : null;
    if (!p) {
      p = { id: ws.nextId('product'), created_at: nowIso() };
      ws.products.push(p);
    }
    for (const f of ['name', 'sku', 'price', 'description', 'keywords', 'link']) p[f] = String(body[f] ?? '').trim();
    p.active = Boolean(body.active);
    if (Array.isArray(body.answers)) p.answers = cleanAnswers(body.answers);
    p.sort = Number(body.sort) || 0;
    for (const k of ['image', 'audio', 'video', 'document']) {
      const v = body[k + '_file'];
      if (v === null || v === '') p[k + '_file'] = null;
      else if (typeof v === 'string') p[k + '_file'] = path.basename(v);
    }
    ws.save('products');
    return { ok: true, product: p };
  },

  'POST product_delete': ({ ws, body }) => {
    const i = ws.products.findIndex((p) => p.id === Number(body.id));
    if (i >= 0) ws.products.splice(i, 1);
    ws.save('products');
    return { ok: true };
  },

  // Raw file upload: POST /api/upload?kind=audio&name=voice.mp3  (body = the file bytes)
  'POST upload': ({ ws, query, raw }) => {
    const name = String(query.get('name') || 'file');
    const kind = query.get('kind') || kindOf(name) || fail('WhatsApp does not accept this file type');
    const rule = ALLOWED[kind] || fail('Unknown file type');
    const ext = path.extname(name).toLowerCase();
    if (!rule.exts.includes(ext)) fail(`For ${kind}, WhatsApp accepts: ${rule.exts.join(', ')}`);
    if (!raw || !raw.length) fail('Empty file');
    if (raw.length > rule.mb * 1024 * 1024) fail(`${kind} files must be under ${rule.mb} MB`);
    let data = raw,
      outExt = ext,
      seconds = null;
    // Browser recordings (Chrome/Edge record WebM) -> Ogg/Opus so WhatsApp shows a real voice note
    if (kind === 'audio' && (ext === '.webm' || ext === '.weba' || ogg.isWebm(raw))) {
      try {
        const r = ogg.webmToOgg(raw);
        data = r.ogg;
        outExt = '.ogg';
        seconds = r.seconds;
      } catch (e) {
        fail('Could not convert this recording: ' + e.message);
      }
    }
    const prefix = query.get('voice') === '1' ? 'voice' : kind;
    const file = `${prefix}_${crypto.randomBytes(10).toString('hex')}${outExt}`;
    fs.writeFileSync(ws.uploadPath(file), data);
    return { ok: true, file, kind, seconds };
  },
};
