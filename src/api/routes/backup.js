// API: Backup of this business (download / restore) and all chats as a spreadsheet file.
'use strict';
const backup = require('../../core/backup');
const { fail } = require('../http');

const slug = (s) =>
  String(s || 'business')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'business';
const day = () => new Date().toISOString().slice(0, 10);

// a value for a CSV cell (Excel-safe: no formulas from customer text)
const cell = (v) => {
  let t = String(v ?? '');
  // a leading = + - @ would make a spreadsheet run it as a formula — except a plain number like +919…
  if (/^[=@\t\r]/.test(t) || (/^[+-]/.test(t) && !/^[+-]?[\d\s]+$/.test(t))) t = "'" + t;
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const WHO = { customer: 'Customer', bot: 'Bot', agent: 'Team', phone: 'Team (phone app)', api: 'Other app', ai: 'AI' };

module.exports = {
  'GET backup': ({ ws, res }) => {
    let file;
    try {
      file = backup.encode(backup.pack(ws));
    } catch (e) {
      fail(e.message);
    }
    res.writeHead(200, {
      'Content-Type': 'application/gzip',
      'Content-Length': file.length,
      'Content-Disposition': `attachment; filename="ibill-backup-${slug(ws.get('business_name'))}-${day()}.json.gz"`,
    });
    res.end(file);
  },

  'POST restore': ({ ws, raw }) => {
    let b;
    try {
      b = backup.decode(raw);
    } catch (e) {
      fail(e.message);
    }
    const files = backup.unpack(ws, b);
    return { ok: true, files, created_at: b.created_at || null };
  },

  // Every message of every chat, oldest first — opens in Excel, Numbers or Google Sheets
  'GET export_chats': ({ ws, res }) => {
    const tz = ws.get('timezone') || 'Asia/Kolkata';
    const dfmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
    const tfmt = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
    const rows = [['Date', 'Time', 'Customer', 'Phone', 'From', 'Type', 'Message', 'Status']];
    const contacts = [...ws.contacts].sort((a, b) => a.id - b.id);
    for (const c of contacts) {
      if (c.sim) continue;
      for (const m of ws.chat(c.id)) {
        const d = new Date(m.created_at);
        const text = m.body || m.caption || (m.media_file ? `[${m.type}] ${m.media_file}` : `[${m.type}]`);
        rows.push([
          isNaN(d) ? '' : dfmt.format(d),
          isNaN(d) ? '' : tfmt.format(d),
          c.name || c.profile_name || '',
          '+' + (c.wa_id || ''),
          m.direction === 'in' ? 'Customer' : WHO[m.source] || 'Business',
          m.type || 'text',
          text,
          m.status || '',
        ]);
      }
    }
    const csv = '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="ibill-chats-${slug(ws.get('business_name'))}-${day()}.csv"`,
    });
    res.end(csv);
  },
};
