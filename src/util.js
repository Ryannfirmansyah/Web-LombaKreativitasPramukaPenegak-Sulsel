// Utilitas kecil tanpa dependensi: token bertanda tangan, hash kata sandi, cookie, acak terseed.
import crypto from 'node:crypto';

export const now = () => Date.now();

export function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  const h = crypto.scryptSync(String(pw), salt, 32).toString('hex');
  return `${salt}:${h}`;
}
export function verifyPassword(pw, stored) {
  if (!stored) return false;
  const [salt, h] = stored.split(':');
  const cand = crypto.scryptSync(String(pw), salt, 32);
  const ref = Buffer.from(h, 'hex');
  return ref.length === cand.length && crypto.timingSafeEqual(ref, cand);
}

export function makeSigner(secret) {
  const sig = (s) => crypto.createHmac('sha256', secret).update(s).digest('base64url').slice(0, 32);
  return {
    sign(parts) { const body = parts.join('.'); return `${body}.${sig(body)}`; },
    verify(token) {
      if (typeof token !== 'string') return null;
      const i = token.lastIndexOf('.');
      if (i < 1) return null;
      const body = token.slice(0, i), s = token.slice(i + 1);
      const exp = sig(body);
      if (s.length !== exp.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(exp))) return null;
      return body.split('.');
    },
  };
}

export function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function cookie(name, value, { maxAge, secure } = {}) {
  let c = `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax`;
  if (maxAge !== undefined) c += `; Max-Age=${maxAge}`;
  if (secure) c += '; Secure';
  return c;
}

// PRNG terseed (mulberry32) agar urutan acak per peserta stabil & bisa direproduksi.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(arr, rand) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function randomPin(len = 6) {
  let s = '';
  while (s.length < len) s += crypto.randomInt(0, 10);
  return s;
}
export function randomWords() {
  const w = ['siri', 'pacce', 'pinisi', 'lontara', 'tunas', 'sangga', 'bantara', 'laksana', 'losari', 'gowa', 'tallo', 'bone', 'wajo', 'badik', 'kecapi', 'pakarena'];
  const pick = () => w[crypto.randomInt(0, w.length)];
  return `${pick()}-${pick()}-${crypto.randomInt(100, 1000)}`;
}

export function csvEscape(v) {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
export function toCSV(rows) {
  return '﻿' + rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
}
// Parser CSV sederhana yang menghormati tanda kutip; pemisah koma, titik koma, atau tab terdeteksi otomatis.
export function parseCSV(text) {
  text = String(text || '').replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const delim = (first.match(/\t/g) || []).length > 0 ? '\t' : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = []; let cur = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(cur); cur = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    } else cur += c;
  }
  row.push(cur);
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows.map((r) => r.map((x) => x.trim()));
}

export function normKode(k) { return String(k || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

export class RateLimiter {
  constructor(limit, windowMs) { this.limit = limit; this.windowMs = windowMs; this.map = new Map(); }
  hit(key) {
    const t = now(); let e = this.map.get(key);
    if (!e || t > e.reset) { e = { n: 0, reset: t + this.windowMs }; this.map.set(key, e); }
    e.n++;
    if (this.map.size > 20000) for (const [k, v] of this.map) if (t > v.reset) this.map.delete(k);
    return e.n <= this.limit;
  }
  peek(key) { const e = this.map.get(key); return e && now() <= e.reset ? e.n : 0; }
  clear(key) { this.map.delete(key); }
}
