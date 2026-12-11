// Accounts (username + password) and login sessions, stored in data/accounts.json and data/sessions.json.
'use strict';
const crypto = require('crypto');
const store = require('./store');
const { nowIso } = require('./util');

const TTL = 30 * 86400e3;
const COOKIE = 'wacrm';

const accounts = () => store.load('accounts', { seq: 0, list: [] });
const sessions = () => store.load('sessions', {});
const config = () => store.load('config', { allow_signup: true });

function hash(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
}
function verify(pw, stored) {
  const [salt, h] = String(stored || '').split(':');
  if (!salt || !h) return false;
  return crypto.timingSafeEqual(crypto.scryptSync(String(pw), salt, 64), Buffer.from(h, 'hex'));
}

const cleanUser = (u) => String(u || '').trim().toLowerCase();
const publicAccount = (a) => a && ({ id: a.id, username: a.username, name: a.name, business: a.business, role: a.role, created_at: a.created_at });

function createAccount({ username, password, name, business }, { byOwner = false } = {}) {
  const A = accounts();
  username = cleanUser(username);
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) throw new Error('Username: 3–32 letters, numbers, dot, dash or underscore');
  if (String(password || '').length < 6) throw new Error('Password must be at least 6 characters');
  if (A.list.some((a) => a.username === username)) throw new Error('That username is taken');
  const first = A.list.length === 0;
  if (!first && !byOwner && !config().allow_signup) throw new Error('New sign-ups are turned off. Ask the owner for an account.');
  const acc = {
    id: ++A.seq, username, name: String(name || '').trim() || username, business: String(business || '').trim(),
    password: hash(password), role: first ? 'owner' : 'user', created_at: nowIso(),
  };
  A.list.push(acc);
  store.save('accounts');
  return acc;
}

// Simple brute-force protection
const attempts = new Map();
function login(username, password, ip) {
  const key = ip + '|' + cleanUser(username);
  const a = attempts.get(key) || { n: 0, t: Date.now() };
  if (Date.now() - a.t > 15 * 60e3) { a.n = 0; a.t = Date.now(); }
  if (a.n >= 10) throw new Error('Too many attempts. Try again in 15 minutes.');
  const acc = accounts().list.find((x) => x.username === cleanUser(username));
  if (!acc || !verify(password, acc.password)) {
    a.n++; attempts.set(key, a);
    throw new Error('Wrong username or password');
  }
  attempts.delete(key);
  return startSession(acc.id);
}

function startSession(accountId) {
  const token = crypto.randomBytes(32).toString('hex');
  const S = sessions();
  S[token] = { id: accountId, exp: Date.now() + TTL };
  for (const [t, s] of Object.entries(S)) if (s.exp < Date.now()) delete S[t];
  store.save('sessions');
  return token;
}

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
  const s = t && sessions()[t];
  if (!s || s.exp < Date.now()) return null;
  return accounts().list.find((a) => a.id === s.id) || null;
}

function endSession(req) {
  const t = parseCookies(req)[COOKIE];
  if (t && sessions()[t]) { delete sessions()[t]; store.save('sessions'); }
}

function cookieHeader(token, secure) {
  if (!token) return `${COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`;
  return `${COOKIE}=${token}; HttpOnly; Path=/; Max-Age=${TTL / 1000}; SameSite=Lax${secure ? '; Secure' : ''}`;
}

function deleteAccount(id) {
  const A = accounts();
  A.list = A.list.filter((a) => a.id !== id);
  store.save('accounts');
  const S = sessions();
  for (const [t, s] of Object.entries(S)) if (s.id === id) delete S[t];
  store.save('sessions');
}

function changePassword(acc, oldPw, newPw) {
  if (!verify(oldPw, acc.password)) throw new Error('Current password is wrong');
  if (String(newPw || '').length < 6) throw new Error('New password must be at least 6 characters');
  acc.password = hash(newPw);
  store.save('accounts');
}

module.exports = { accounts, config, createAccount, login, startSession, current, endSession, cookieHeader, deleteAccount, changePassword, publicAccount, hash };
