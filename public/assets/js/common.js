// Utilitas bersama: pemanggil API dengan sinkronisasi jam server, pembuat elemen, toast, modal.
(function () {
  'use strict';
  const L = (window.L = {});

  // --- jam server: offset = waktu server - waktu lokal (diperhalus dari banyak sampel) ---
  let offset = 0; let best = Infinity;
  L.now = () => Date.now() + offset;
  L.syncClock = (serverNow, t0, t1) => {
    if (!serverNow) return;
    const rtt = t1 - t0;
    if (rtt <= best * 1.5 || rtt < 400) { best = Math.min(best, rtt); offset = serverNow - (t0 + rtt / 2); }
  };
  L.offset = () => offset;

  class ApiError extends Error { constructor(status, msg, data) { super(msg); this.status = status; this.data = data; } }
  L.ApiError = ApiError;

  L.api = async function (method, url, body, opt = {}) {
    const t0 = Date.now();
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), opt.timeout || 15000);
    let res;
    try {
      res = await fetch(url, {
        method, credentials: 'same-origin', signal: ctl.signal, keepalive: !!opt.keepalive,
        headers: method !== 'GET' || body !== undefined ? { 'Content-Type': 'application/json' } : {},
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw new ApiError(0, e.name === 'AbortError' ? 'Koneksi lambat, permintaan dibatalkan.' : 'Tidak dapat terhubung ke server.');
    } finally { clearTimeout(timer); }
    const t1 = Date.now();
    const st = Number(res.headers.get('X-Server-Time')); if (st) L.syncClock(st, t0, t1);
    if (res.status === 304) return null;
    const ct = res.headers.get('Content-Type') || '';
    const data = ct.includes('json') ? await res.json().catch(() => ({})) : await res.text();
    if (!res.ok) throw new ApiError(res.status, (data && data.error) || `Galat ${res.status}`, data);
    return data;
  };

  // --- pembuat elemen kecil: L.h('div.kelas#id', {attr}, ...anak) ---
  L.h = function (sel, attrs, ...kids) {
    const m = sel.match(/^([a-z0-9-]+)?((?:[.#][\w-]+)*)$/i);
    const el = document.createElement(m[1] || 'div');
    (m[2].match(/[.#][\w-]+/g) || []).forEach((t) => (t[0] === '.' ? el.classList.add(t.slice(1)) : (el.id = t.slice(1))));
    if (attrs !== undefined && attrs !== null && attrs !== false && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
    if (attrs === false) attrs = null;
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className += ' ' + v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; }
      else if (k in el && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    const add = (k) => { if (k === null || k === undefined || k === false) return; if (Array.isArray(k)) k.forEach(add); else el.append(k instanceof Node ? k : document.createTextNode(String(k))); };
    kids.forEach(add);
    return el;
  };
  L.fill = (el, ...kids) => { el.replaceChildren(...kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false && k !== '')); return el; };
  L.$ = (s, r = document) => r.querySelector(s);
  L.$$ = (s, r = document) => [...r.querySelectorAll(s)];
  L.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // --- format waktu (WITA) ---
  const TZ = 'Asia/Makassar';
  L.fmtTanggal = (t) => new Date(t).toLocaleDateString('id-ID', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  L.fmtJam = (t, detik) => new Date(t).toLocaleTimeString('id-ID', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: detik ? '2-digit' : undefined }).replace(/\./g, ':');
  L.fmtLengkap = (t) => `${L.fmtTanggal(t)}, ${L.fmtJam(t)} WITA`;
  L.pad = (n) => String(n).padStart(2, '0');
  L.durasi = (ms) => {
    ms = Math.max(0, ms); const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), d = s % 60;
    return h ? `${h}:${L.pad(m)}:${L.pad(d)}` : `${L.pad(m)}:${L.pad(d)}`;
  };
  L.relatif = (ms) => {
    const s = Math.round(ms / 1000);
    if (s < 60) return `${s} dtk`; if (s < 3600) return `${Math.floor(s / 60)} mnt`; return `${Math.floor(s / 3600)} jam ${Math.floor((s % 3600) / 60)} mnt`;
  };
  // WITA <-> nilai input datetime-local
  L.toLocalInput = (t) => { if (!t) return ''; const d = new Date(t + 8 * 3600000); return d.toISOString().slice(0, 16); };
  L.fromLocalInput = (s) => (s ? Date.parse(s + ':00Z') - 8 * 3600000 : null);

  // --- toast ---
  L.toast = function (msg, type = '', ms = 3800) {
    let box = L.$('.toasts'); if (!box) { box = L.h('div.toasts', { role: 'status', 'aria-live': 'polite' }); document.body.append(box); }
    const t = L.h('div.toast' + (type ? '.' + type : ''), msg); box.append(t);
    setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 320); }, ms);
  };

  // --- modal ---
  L.modal = function ({ title, body, actions = [], wide, onClose, dismissable = true }) {
    const close = (v) => { wrap.remove(); document.removeEventListener('keydown', onKey); onClose && onClose(v); };
    const onKey = (e) => { if (e.key === 'Escape' && dismissable) close(); };
    const footer = L.h('footer', actions.map((a) => L.h('button.btn' + (a.cls ? '.' + a.cls.split(' ').join('.') : ''), { type: 'button', onclick: async (e) => { if (a.onClick) { const r = await a.onClick(e, close); if (r === false) return; } if (a.close !== false) close(a.value); } }, a.label)));
    const m = L.h('div.modal' + (wide ? '.modal-lg' : ''), { role: 'dialog', 'aria-modal': 'true' }, L.h('header', L.h('h3', title)), L.h('div.body', body), actions.length ? footer : null);
    const wrap = L.h('div.modal-wrap', { onclick: (e) => { if (e.target === wrap && dismissable) close(); } }, m);
    document.body.append(wrap); document.addEventListener('keydown', onKey);
    setTimeout(() => (L.$('input,textarea,select,button.btn-primary', m) || m).focus(), 30);
    return { close, el: m };
  };
  L.confirm = (title, body, { ok = 'Ya, lanjutkan', cls = 'btn-primary', cancel = 'Batal' } = {}) => new Promise((res) => {
    L.modal({ title, body, onClose: (v) => res(v === true), actions: [{ label: cancel, cls: 'btn-ghost', value: false }, { label: ok, cls, value: true }] });
  });
})();
