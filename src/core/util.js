// Small shared helpers: time, sleep, text normalising for matching, file types.
'use strict';
const path = require('path');

const MIME = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.webm': 'audio/webm',
  '.opus': 'audio/ogg',
  '.amr': 'audio/amr',
  '.mp4': 'video/mp4',
  '.3gp': 'video/3gpp',
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.txt': 'text/plain',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};
const mimeOf = (file) => MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';

function extForMime(mime) {
  const m = String(mime || '')
    .split(';')[0]
    .trim();
  for (const [ext, v] of Object.entries(MIME))
    if (v === m) return ext === '.jpeg' ? '.jpg' : ext === '.opus' ? '.ogg' : ext;
  return '.bin';
}

// What WhatsApp accepts, and the size limits it enforces (MB)
const ALLOWED = {
  image: { exts: ['.jpg', '.jpeg', '.png'], mb: 5 },
  audio: { exts: ['.mp3', '.m4a', '.aac', '.ogg', '.opus', '.amr', '.webm', '.weba'], mb: 16 }, // .webm recordings are converted to .ogg voice notes
  video: { exts: ['.mp4', '.3gp'], mb: 16 },
  document: { exts: ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.txt'], mb: 100 },
};
function kindOf(filename) {
  const ext = path.extname(filename).toLowerCase();
  for (const [k, v] of Object.entries(ALLOWED)) if (v.exts.includes(ext)) return k;
  return null;
}

const nowIso = (ms) => new Date(ms ?? Date.now()).toISOString();
// keeps letters, numbers and combining marks (needed for Malayalam / Hindi vowel signs); removes ZWJ/ZWNJ
const norm = (s) =>
  String(s || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[‌‍]/g, '')
    // Arabic: one spelling for alef / ya / ta marbuta, no tatweel or short-vowel marks
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[ـ\u064B-\u065F\u0670]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = { mimeOf, extForMime, ALLOWED, kindOf, nowIso, norm, sleep };
