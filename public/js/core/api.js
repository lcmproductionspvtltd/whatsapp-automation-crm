/* Talks to the server (/api/...) and uploads files. */
'use strict';

async function api(action, { body, query, raw, headers } = {}) {
  if (window.DEMO_API) return window.DEMO_API(action, { body, query, raw }); // live demo: runs in the browser
  const qs = new URLSearchParams(query || {}).toString();
  const opt = { headers: { 'X-Requested-With': 'wacrm', ...(headers || {}) }, credentials: 'same-origin' };
  if (raw !== undefined) {
    opt.method = 'POST';
    opt.body = raw;
  } else if (body !== undefined) {
    opt.method = 'POST';
    opt.headers['Content-Type'] = 'application/json';
    opt.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch('/api/' + action + (qs ? '?' + qs : ''), opt);
  } catch {
    throw new Error('Cannot reach the server. Is it running?');
  }
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = { error: 'Server error (' + res.status + ')' };
  }
  if (res.status === 401 && !['login', 'me', 'signup'].includes(action)) {
    showAuth(false);
    throw new Error('Please log in');
  }
  if (!res.ok || data.error) throw new Error(data.error || 'Request failed');
  return data;
}
// Upload a file or recording; returns the stored file name
async function upload(blob, { kind, name, voice } = {}) {
  const query = { name: name || blob.name || 'file' };
  if (kind) query.kind = kind;
  if (voice) query.voice = '1';
  return (await api('upload', { raw: blob, query, headers: { 'Content-Type': 'application/octet-stream' } })).file;
}
