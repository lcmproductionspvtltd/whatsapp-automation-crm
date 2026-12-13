// API: Products, file uploads and the WhatsApp catalog (Meta Commerce Manager).
'use strict';
const ogg = require('../../whatsapp/ogg');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { ALLOWED, kindOf, nowIso } = require('../../core/util');
const { fail, cleanAnswers } = require('../http');
const wa = require('../../whatsapp/cloud-api');

module.exports = {
  'GET products': ({ ws }) => ({ products: ws.products }),

  'POST product_save': ({ ws, body }) => {
    if (!String(body.name || '').trim()) fail('Product name is required');
    let p = body.id ? ws.products.find((x) => x.id === Number(body.id)) : null;
    if (!p) {
      p = { id: ws.nextId('product'), created_at: nowIso() };
      ws.products.push(p);
    }
    for (const f of ['name', 'sku', 'price', 'description', 'keywords', 'link', 'retailer_id'])
      if (f !== 'retailer_id' || body[f] !== undefined) p[f] = String(body[f] ?? '').trim();
    p.active = Boolean(body.active);
    // products and services in one business: each item is one or the other ("Order now" or "Book now")
    if (body.kind !== undefined) p.kind = body.kind === 'service' ? 'service' : 'product';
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

  // ---------- WhatsApp catalog ----------
  'GET catalog_info': async ({ ws }) => {
    const out = {
      connected: ws.connected(),
      waba: Boolean(ws.get('waba_id')),
      catalog_id: ws.get('catalog_id'),
      catalog_name: ws.get('catalog_name'),
      catalog_send: ws.get('catalog_send'),
      catalog_menu: ws.get('catalog_menu'),
      synced_at: ws.get('catalog_synced_at') || null,
      linked_products: ws.products.filter((p) => p.retailer_id).length,
      commerce: null,
    };
    if (out.connected && out.catalog_id)
      out.commerce = await wa.commerceSettings(ws).catch((e) => ({ error: e.message }));
    return out;
  },

  // Find the catalogs connected to this WhatsApp Business Account
  'POST catalog_detect': async ({ ws }) => {
    if (!ws.connected()) fail('Connect your WhatsApp number first.');
    let list;
    try {
      list = await wa.catalogs(ws);
    } catch (e) {
      fail(
        `${e.message} — make sure a catalog is connected to your WhatsApp Business Account (Commerce Manager → Catalog → Settings → WhatsApp) and your token has the catalog_management permission.`,
      );
    }
    if (list.length === 1) {
      ws.set('catalog_id', list[0].id);
      ws.set('catalog_name', list[0].name || '');
    }
    return { catalogs: list, catalog_id: ws.get('catalog_id') };
  },

  'POST catalog_set': ({ ws, body }) => {
    const id = String(body.catalog_id || '').trim();
    if (id && !/^\d{5,}$/.test(id)) fail('Catalog ID is a long number from Commerce Manager → Catalog → Settings.');
    ws.set('catalog_id', id);
    ws.set('catalog_name', String(body.catalog_name || '').trim());
    if (!id) {
      ws.set('catalog_send', 'card');
      ws.set('catalog_menu', '0');
    }
    if (body.catalog_send) ws.set('catalog_send', body.catalog_send === 'catalog' ? 'catalog' : 'card');
    if (body.catalog_menu !== undefined)
      ws.set('catalog_menu', body.catalog_menu === '1' || body.catalog_menu === true ? '1' : '0');
    return { ok: true };
  },

  // Import / update products from the WhatsApp catalog. Your voice notes, answers and keywords are kept.
  'POST catalog_sync': async ({ ws }) => {
    const id = ws.get('catalog_id') || fail('Link a catalog first.');
    let items;
    try {
      items = await wa.catalogProducts(ws, id);
    } catch (e) {
      fail(`Could not read the catalog: ${e.message}`);
    }
    let added = 0,
      updated = 0,
      images = 0;
    const errors = [];
    for (const it of items) {
      const rid = String(it.retailer_id || it.id);
      let p =
        ws.products.find((x) => x.retailer_id === rid) ||
        ws.products.find(
          (x) =>
            !x.retailer_id &&
            x.name.trim().toLowerCase() ===
              String(it.name || '')
                .trim()
                .toLowerCase(),
        );
      const isNew = !p;
      if (isNew) {
        p = { id: ws.nextId('product'), created_at: nowIso(), keywords: '', answers: [], sort: 0 };
        ws.products.push(p);
        added++;
      } else updated++;
      p.retailer_id = rid;
      p.catalog_product_id = it.id;
      p.name = String(it.name || p.name || rid).trim();
      if (it.price) p.price = String(it.price).replace(/\.00$/, '');
      if (it.description) p.description = String(it.description).trim();
      if (it.url && !p.link) p.link = it.url;
      if (isNew) p.active = it.availability !== 'out of stock' && it.visibility !== 'hidden';
      p.in_stock = it.availability !== 'out of stock';
      if (it.image_url && (it.image_url !== p.catalog_image_url || !p.image_file)) {
        try {
          p.image_file = await wa.downloadUrl(ws, it.image_url);
          p.catalog_image_url = it.image_url;
          images++;
        } catch (e) {
          errors.push(`${p.name}: ${e.message}`);
        }
      }
    }
    ws.set('catalog_synced_at', nowIso());
    ws.save('products');
    return { ok: true, total: items.length, added, updated, images, errors: errors.slice(0, 5) };
  },

  // Catalog icon on your WhatsApp profile, and the cart
  'POST commerce_save': async ({ ws, body }) => {
    try {
      await wa.setCommerceSettings(ws, { cart: body.cart, visible: body.visible });
    } catch (e) {
      fail(e.message);
    }
    return { ok: true };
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
