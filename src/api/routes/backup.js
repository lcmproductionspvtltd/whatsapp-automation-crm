// API: Download a backup of this account / restore one.
'use strict';
const backup = require('../../backup');
const { fail } = require('../http');

module.exports = {
  'GET backup': ({ ws, res }) => {
    let data;
    try {
      data = backup.pack(ws);
    } catch (e) {
      fail(e.message);
    }
    const day = new Date().toISOString().slice(0, 10);
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Content-Disposition': `attachment; filename="whatsapp-crm-backup-${day}.json"`,
    });
    res.end(JSON.stringify(data));
  },

  'POST restore': ({ ws, raw }) => {
    let b;
    try {
      b = JSON.parse((raw || '').toString('utf8'));
    } catch {
      fail('This is not an iBill WhatsApp CRM backup file.');
    }
    const files = backup.unpack(ws, b);
    return { ok: true, files, created_at: b.created_at || null };
  },
};
