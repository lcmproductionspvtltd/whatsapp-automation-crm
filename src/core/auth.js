// Accounts (username + password) and login sessions, stored in data/accounts.json and data/sessions.json.
'use strict';
const crypto = require('crypto');
const store = require('./store');
const { nowIso } = require('./util');

const TTL = 30 * 86400e3;
const COOKIE = 'wacrm';

const accounts = () => store.load('accounts', { seq: 0, list: [] });
const sessions = () => store.load('sessions', {});
const config = () => store.load('config', { allow_signup: false });

// The first login on a fresh install. Change it right after logging in (the app reminds you).
const DEFAULT_ADMIN = {
  username: process.env.ADMIN_USERNAME || 'admin',
  password: process.env.ADMIN_PASSWORD || 'Admin@1234',
};

function hash(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
}
function verify(pw, stored) {
  const [salt, h] = String(stored || '').split(':');
  if (!salt || !h) return false;
  return crypto.timingSafeEqual(crypto.scryptSync(String(pw), salt, 64), Buffer.from(h, 'hex'));
}

const cleanUser = (u) =>
  String(u || '')
    .trim()
    .toLowerCase();
const publicAccount = (a) =>
  a && {
    id: a.id,
    username: a.username,
    name: a.name,
    business: a.business,
    role: a.role,
    team_role: a.team_role || null, // team members: 'manager' | 'agent'
    workspace_id: a.workspace_id || null,
    created_at: a.created_at,
    must_change_password: Boolean(a.must_change_password),
  };

// Team members (agents / managers) work inside their business's workspace
const wsIdOf = (acc) => (acc && acc.workspace_id) || (acc && acc.id);
const businesses = () => accounts().list.filter((a) => !a.workspace_id);
const teamOf = (wsId) => accounts().list.filter((a) => a.workspace_id === wsId);

/** Add a team member to a business: same inbox, own login. */
function createMember(wsId, { username, password, name, team_role }) {
  const acc = createAccount({ username, password, name }, { byOwner: true, role: 'member' });
  acc.workspace_id = wsId;
  acc.team_role = team_role === 'manager' ? 'manager' : 'agent';
  acc.must_change_password = true;
  store.save('accounts');
  return acc;
}

/** Passwords: at least 8 characters with a letter and a number. */
function checkPassword(pw) {
  pw = String(pw || '');
  if (pw.length < 8 || !/[a-z]/i.test(pw) || !/\d/.test(pw))
    throw new Error('Password needs at least 8 characters, with letters and numbers');
  return pw;
}

function createAccount({ username, password, name, business }, { byOwner = false, role } = {}) {
  const A = accounts();
  username = cleanUser(username);
  if (!/^[a-z0-9._-]{3,32}$/.test(username))
    throw new Error('Username: 3–32 letters, numbers, dot, dash or underscore');
  checkPassword(password);
  if (A.list.some((a) => a.username === username)) throw new Error('That username is taken');
  const first = A.list.length === 0;
  if (!first && !byOwner && !config().allow_signup)
    throw new Error('New sign-ups are turned off. Ask the owner for an account.');
  const acc = {
    id: ++A.seq,
    username,
    name: String(name || '').trim() || username,
    business: String(business || '').trim(),
    password: hash(password),
    role: role || (first ? 'owner' : 'user'),
    created_at: nowIso(),
  };
  A.list.push(acc);
  store.save('accounts');
  return acc;
}

// Simple brute-force protection
const attempts = new Map();
// 10 wrong passwords from one address, or 50 for one username from anywhere, lock it for 15 minutes.
function counter(key) {
  const a = attempts.get(key) || { n: 0, t: Date.now() };
  if (Date.now() - a.t > 15 * 60e3) {
    a.n = 0;
    a.t = Date.now();
  }
  return a;
}
function login(username, password, ip) {
  const user = cleanUser(username);
  const key = ip + '|' + user;
  const a = counter(key);
  const u = counter('*|' + user);
  if (a.n >= 10 || u.n >= 50) throw new Error('Too many attempts. Try again in 15 minutes.');
  const acc = accounts().list.find((x) => x.username === user);
  if (!acc || !verify(password, acc.password)) {
    a.n++;
    u.n++;
    attempts.set(key, a);
    attempts.set('*|' + user, u);
    if (attempts.size > 5000) for (const k of [...attempts.keys()].slice(0, 1000)) attempts.delete(k); // bounded memory
    throw new Error('Wrong username or password');
  }
  attempts.delete(key);
  return startSession(acc.id);
}

// ---------- sessions: signed cookies ----------
// The cookie carries "who and until when", signed with a server secret, so a login survives page
// refreshes AND server restarts (Render's free plan wipes files on every restart). Changing a
// password bumps the account's version, which signs out every other device.
function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  // same secret after every restart when the owner password comes from the environment
  if (process.env.ADMIN_PASSWORD)
    return 'wacrm:' + crypto.createHash('sha256').update(process.env.ADMIN_PASSWORD).digest('hex');
  const C = config();
  if (!C.session_secret) {
    C.session_secret = crypto.randomBytes(32).toString('hex');
    store.save('config');
  }
  return C.session_secret;
}
const stamp = (acc) =>
  crypto
    .createHash('sha256')
    .update(`${acc.id}:${acc.username}:${acc.pv || 0}`)
    .digest('hex')
    .slice(0, 12);
const signPart = (data) => crypto.createHmac('sha256', sessionSecret()).update(data).digest('base64url');

function startSession(accountId) {
  const acc = accounts().list.find((a) => a.id === accountId);
  const data = Buffer.from(
    JSON.stringify({
      i: accountId,
      e: Date.now() + TTL,
      v: acc ? stamp(acc) : '',
      n: crypto.randomBytes(6).toString('hex'),
    }),
  ).toString('base64url');
  return `${data}.${signPart(data)}`;
}

/** Signed out tokens (until they expire anyway) */
const revoked = () => store.load('revoked', {});

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function current(req) {
  const t = parseCookies(req)[COOKIE];
  if (!t) return null;
  if (!t.includes('.')) {
    // logins from before signed cookies
    const s = sessions()[t];
    if (!s || s.exp < Date.now()) return null;
    return accounts().list.find((a) => a.id === s.id) || null;
  }
  const [data, sig] = t.split('.');
  const good = signPart(data);
  if (!sig || sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  let p;
  try {
    p = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!p || p.e < Date.now() || revoked()[p.n]) return null;
  const acc = accounts().list.find((a) => a.id === p.i);
  return acc && stamp(acc) === p.v ? acc : null;
}

function endSession(req) {
  const t = parseCookies(req)[COOKIE];
  if (t && sessions()[t]) {
    delete sessions()[t];
    store.save('sessions');
  }
  if (t && t.includes('.')) {
    try {
      const p = JSON.parse(Buffer.from(t.split('.')[0], 'base64url').toString('utf8'));
      const R = revoked();
      R[p.n] = p.e;
      for (const [k, e] of Object.entries(R)) if (e < Date.now()) delete R[k];
      store.save('revoked');
    } catch {
      /* */
    }
  }
}

function cookieHeader(token, secure) {
  if (!token) return `${COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`;
  return `${COOKIE}=${token}; HttpOnly; Path=/; Max-Age=${TTL / 1000}; SameSite=Lax${secure ? '; Secure' : ''}`;
}

function deleteAccount(id) {
  const A = accounts();
  const gone = new Set([id, ...A.list.filter((a) => a.workspace_id === id).map((a) => a.id)]); // a business takes its team with it
  A.list = A.list.filter((a) => !gone.has(a.id));
  store.save('accounts');
  const S = sessions();
  for (const [t, s] of Object.entries(S)) if (gone.has(s.id)) delete S[t];
  store.save('sessions');
}

function changePassword(acc, oldPw, newPw) {
  if (!verify(oldPw, acc.password)) throw new Error('Current password is wrong');
  if (verify(newPw, acc.password)) throw new Error('Choose a password different from the current one');
  acc.password = hash(checkPassword(newPw));
  acc.must_change_password = false;
  acc.pv = (acc.pv || 0) + 1; // other devices are signed out
  store.save('accounts');
}

function setPassword(acc, pw) {
  acc.password = hash(checkPassword(pw));
  acc.pv = (acc.pv || 0) + 1;
  acc.must_change_password = true; // they should pick their own after logging in
  store.save('accounts');
}

/** Fresh install: create the admin account (admin / Admin@1234 unless ADMIN_USERNAME / ADMIN_PASSWORD are set). */
function ensureAdmin() {
  if (accounts().list.length) return null;
  const acc = createAccount(
    { ...DEFAULT_ADMIN, name: 'Administrator', business: '' },
    { byOwner: true, role: 'owner' },
  );
  // A password set by the owner in the environment (e.g. on Render) is already private: no forced change.
  // The built-in default is public, so it must be changed at first login.
  const fromEnv = Boolean(process.env.ADMIN_PASSWORD);
  acc.must_change_password = !fromEnv;
  store.save('accounts');
  console.log(
    fromEnv
      ? `  🔑 Owner login: ${DEFAULT_ADMIN.username} / (password from ADMIN_PASSWORD)`
      : `  🔑 First login: ${DEFAULT_ADMIN.username} / ${DEFAULT_ADMIN.password}  (you'll be asked to change it)`,
  );
  return acc;
}

module.exports = {
  wsIdOf,
  businesses,
  teamOf,
  createMember,
  accounts,
  config,
  createAccount,
  ensureAdmin,
  login,
  startSession,
  current,
  endSession,
  cookieHeader,
  deleteAccount,
  changePassword,
  setPassword,
  publicAccount,
};
