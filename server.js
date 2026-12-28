// Laga Nalar Lantara — CBT Tahap Penyisihan Online LKPT 2026
// Server HTTP mandiri (tanpa framework), SQLite bawaan Node. Jalankan: npm start
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { openDb, Store, DEFAULTS } from './src/db.js';
import { Exam, statusInfo } from './src/exam.js';
import { reduce, publicView, newState, totals, DEFAULT_KONTEN } from './src/final.js';
import { LOMBA, LOMBA_MAP, KATEGORI_LABEL, BERKAS_FORMAT, BERKAS_MAKS, BERKAS_UMUM, BERKAS_SEMUA, berkasUntuk, BERKAS_FINAL, BERKAS_FINAL_MAKS, berkasFinalUntuk, defaultCfg, parseIg, validasiKarya, hitungKata, captionSiap } from './src/lomba.js';
import { sniff, namaAman, slugNama, zipStore } from './src/berkas.js';
import { ambilLike } from './src/ig.js';
import { now, makeSigner, parseCookies, cookie, verifyPassword, hashPassword, randomPin, normKode, toCSV, parseCSV, RateLimiter } from './src/util.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const DATA = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));

const db = openDb(DATA);
const store = new Store(db, DATA);
if (/Penyisihan/i.test(store.get('subjudul') || '')) store.set('subjudul', 'Babak Final · Ujian CBT di Lokasi');
const exam = new Exam(store);
const seeded = store.seedSoal(path.join(ROOT, 'data', 'soal-awal.json'), 'resmi') + store.seedSoal(path.join(ROOT, 'data', 'soal-simulasi.json'), 'simulasi');
if (seeded) console.log(`  Bank soal awal dimuat: ${seeded} soal`);
const signer = makeSigner(store.get('secret'));

// ---------- Berkas statis (dikompresi & di-cache di memori) ----------
const PUB = path.join(ROOT, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const statics = new Map();
let BUILD = '';
function loadStatics() {
  statics.clear();
  const walk = (dir) => { for (const f of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, f.name); if (f.isDirectory()) walk(p); else statics.set('/' + path.relative(PUB, p).split(path.sep).join('/'), { file: p }); } };
  walk(PUB);
  const h = crypto.createHash('sha1');
  for (const [k, v] of [...statics].sort()) { v.raw = fs.readFileSync(v.file); h.update(k).update(v.raw); }
  BUILD = h.digest('hex').slice(0, 10);
  for (const [k, v] of statics) {
    const ext = path.extname(k); v.type = MIME[ext] || 'application/octet-stream';
    if (ext === '.html') v.raw = Buffer.from(v.raw.toString('utf8').replaceAll('{{V}}', BUILD));
    v.etag = '"' + crypto.createHash('sha1').update(v.raw).digest('base64url').slice(0, 20) + '"';
    if (/\.(html|css|js|json|svg|txt|webmanifest)$/.test(ext)) { v.br = zlib.brotliCompressSync(v.raw); v.gz = zlib.gzipSync(v.raw, { level: 9 }); }
  }
}
loadStatics();
const PAGES = { '/': '/index.html', '/portal': '/portal.html', '/lomba': '/lomba.html', '/ujian': '/ujian.html', '/panitia': '/panitia.html', '/layar': '/layar.html', '/cetak': '/cetak.html' };

function serveStatic(req, res, pathname, query) {
  const f = statics.get(PAGES[pathname] || pathname);
  if (!f) return false;
  const isHtml = f.type.startsWith('text/html');
  res.setHeader('Content-Type', f.type);
  res.setHeader('ETag', f.etag);
  res.setHeader('Cache-Control', isHtml ? 'no-cache' : query.has('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
  res.setHeader('Vary', 'Accept-Encoding');
  if (req.headers['if-none-match'] === f.etag) { res.writeHead(304); res.end(); return true; }
  const ae = req.headers['accept-encoding'] || '';
  let body = f.raw;
  if (f.br && ae.includes('br')) { res.setHeader('Content-Encoding', 'br'); body = f.br; }
  else if (f.gz && ae.includes('gzip')) { res.setHeader('Content-Encoding', 'gzip'); body = f.gz; }
  res.setHeader('Content-Length', body.length);
  res.writeHead(200); res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}

// ---------- Helper HTTP ----------
class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const err = (s, m) => { throw new HttpError(s, m); };

function send(req, res, status, data, extraHeaders = {}) {
  const body = typeof data === 'string' ? data : JSON.stringify(data);
  const buf = Buffer.from(body);
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Server-Time': String(now()), ...extraHeaders };
  if (buf.length > 1400 && (req.headers['accept-encoding'] || '').includes('gzip')) {
    const z = zlib.gzipSync(buf, { level: 5 }); headers['Content-Encoding'] = 'gzip'; headers['Vary'] = 'Accept-Encoding'; headers['Content-Length'] = z.length;
    res.writeHead(status, headers); res.end(z);
  } else { headers['Content-Length'] = buf.length; res.writeHead(status, headers); res.end(buf); }
}

function readBody(req, limit = 1 << 20) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new HttpError(413, 'Data terlalu besar')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!size) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new HttpError(400, 'Format data tidak valid')); }
    });
    req.on('error', reject);
  });
}

function readRaw(req, limit) {
  return new Promise((resolve, reject) => {
    const len = Number(req.headers['content-length'] || 0);
    if (len > limit) { req.resume(); return reject(new HttpError(413, `Berkas terlalu besar (maks. ${Math.round(limit / 1048576)} MB).`)); }
    let size = 0; const chunks = []; let dead = false;
    req.on('data', (c) => { if (dead) return; size += c.length; if (size > limit) { dead = true; chunks.length = 0; req.resume(); reject(new HttpError(413, `Berkas terlalu besar (maks. ${Math.round(limit / 1048576)} MB).`)); } else chunks.push(c); });
    req.on('end', () => { if (!dead) resolve(Buffer.concat(chunks)); });
    req.on('error', reject);
  });
}

const isSecure = (req) => req.headers['x-forwarded-proto'] === 'https' || req.socket.encrypted;
const clientIp = (req) => (req.headers['cf-connecting-ip'] || (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '').slice(0, 64);

// ---------- Autentikasi ----------
const qPeserta = db.prepare('SELECT p.*, k.nama AS pangkalan, k.gudep, k.asal FROM peserta p JOIN pangkalan k ON k.id = p.pangkalan_id WHERE p.id = ?');
const qPesertaKode = db.prepare('SELECT * FROM peserta WHERE kode = ?');

function authPeserta(req) {
  const t = parseCookies(req.headers.cookie).lnl_p;
  const parts = signer.verify(t);
  if (!parts || parts[0] !== 'p') err(401, 'Sesi berakhir. Silakan masuk kembali.');
  const p = qPeserta.get(Number(parts[1]));
  if (!p) err(401, 'Akun tidak ditemukan.');
  if (String(p.ver) !== parts[2]) err(409, 'Akun ini baru saja dipakai masuk di perangkat lain. Jika itu bukan Anda, hubungi panitia.');
  return p;
}
const qPk = db.prepare('SELECT * FROM pangkalan WHERE id = ?');
function authPangkalan(req) {
  const parts = signer.verify(parseCookies(req.headers.cookie).lnl_k);
  if (!parts || parts[0] !== 'k') err(401, 'Sesi berakhir. Silakan masuk kembali.');
  const k = qPk.get(Number(parts[1]));
  if (!k) err(401, 'Akun pangkalan tidak ditemukan.');
  if (String(k.ver) !== parts[2]) err(409, 'Akun pangkalan ini baru saja dipakai masuk di perangkat lain.');
  return k;
}
function authAdmin(req) {
  const parts = signer.verify(parseCookies(req.headers.cookie).lnl_a);
  if (!parts || parts[0] !== 'a' || Number(parts[2]) < now()) err(401, 'Silakan masuk sebagai panitia.');
  if (parts[3] !== store.get('admin_epoch')?.toString()) err(401, 'Sesi panitia sudah tidak berlaku.');
  return true;
}
if (store.get('admin_epoch') === null) store.set('admin_epoch', 1);

const loginFailIp = new RateLimiter(60, 10 * 60000); // hanya percobaan GAGAL yang dihitung
const loginFailKode = new RateLimiter(8, 10 * 60000);
const adminLimit = new RateLimiter(10, 10 * 60000);

// ---------- SSE (layar final & pantauan) ----------
const sse = new Set();
function sseOpen(req, res, channel) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 2000\n\n');
  const c = { res, channel }; sse.add(c);
  req.on('close', () => sse.delete(c));
  return c;
}
function sseSend(c, event, data) { c.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); }
function broadcast(channel, event, dataFn) { let d; for (const c of sse) if (c.channel === channel) sseSend(c, event, d ??= dataFn()); }
setInterval(() => { for (const c of sse) c.res.write(': ping\n\n'); }, 25000).unref();

// ---------- Status final ----------
function finalKonten() { return store.get('final_konten') || structuredClone(DEFAULT_KONTEN); }
function finalState() { let s = store.get('final_state'); if (!s) { s = newState(); store.set('final_state', s); } return s; }
function finalPublic() { return publicView(finalState(), finalKonten()); }
function finalAdmin() { const st = finalState(); return { state: st, konten: finalKonten(), totals: totals(st), view: publicView(st, finalKonten()) }; }

// ---------- Router ----------
const routes = [];
const route = (method, pattern, handler, opts = {}) => {
  const keys = []; const re = new RegExp('^' + pattern.replace(/\./g, '\\.').replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
  routes.push({ method, re, keys, handler, raw: opts.raw || 0 });
};

function pesertaView(p) {
  const s = exam.ensureSesi(p.id);
  const w = exam.window(p.tambahan || 0);
  const st = store.settings();
  return {
    peserta: { id: p.id, nama: p.nama, kode: p.kode, pangkalan: p.pangkalan, gudep: p.gudep, asal: p.asal },
    status: s.status, setuju: !!s.setuju, fase: exam.phase(p),
    mulai: w.mulai, berakhir: w.berakhir, lobi: w.lobi, now: now(), tenggang: st.tenggang_detik,
    jumlahSoal: exam.soal().list.length, durasi: st.durasi, mode: st.mode,
    pengumuman: st.pengumuman, kontak: st.kontak, judul: st.judul, topN: st.top_n, finalis: st.jumlah_finalis,
    hasil: s.status === 'selesai' ? { dijawab: s.dijawab, selesai: s.selesai, cara: s.cara, ...(st.tampilkan_nilai ? { skor: s.skor, benar: s.benar, salah: s.salah, kosong: s.kosong } : {}) } : null,
  };
}

// --- Publik ---
route('GET', '/api/info', () => {
  const st = store.settings(); const w = exam.window();
  return { judul: st.judul, subjudul: st.subjudul, penyelenggara: st.penyelenggara, mode: st.mode, mulai: w.mulai, berakhir: w.berakhir, lobi: w.lobi, durasi: st.durasi, jumlahSoal: exam.soal().list.length, topN: st.top_n, finalis: st.jumlah_finalis, pengumuman: st.pengumuman, kontak: st.kontak, now: now() };
});

const lombaDari = (k) => String(k?.lomba || '').split(',').filter((x) => LOMBA_MAP.has(x));
route('POST', '/api/masuk', async (req, res, { body }) => {
  const ip = clientIp(req); const kode = normKode(body.kode); const pin = String(body.pin || '').replace(/\D/g, '');
  if (loginFailIp.peek(ip) >= 60) err(429, 'Terlalu banyak percobaan gagal dari jaringan ini. Tunggu beberapa menit.');
  const ket = () => `${String(kode).slice(0, 16)} (${ip}, ${String(req.headers['user-agent'] || '').replace(/^Mozilla\/5\.0 /, '').slice(0, 60)})`;
  if (loginFailKode.peek(kode) >= 8) { store.log(null, 'masuk-terkunci', ket()); err(429, 'Terlalu banyak PIN salah untuk kode ini. Tunggu 10 menit atau hubungi panitia.'); }
  const p = qPesertaKode.get(kode);
  if (p && p.pin === pin) {
    loginFailKode.clear(kode);
    const pk = qPk.get(p.pangkalan_id);
    if (!lombaDari(pk).includes('lantara')) err(403, 'Pangkalan Anda tidak terdaftar pada Laga Nalar Lantara. Hubungi panitia.');
    const s = exam.ensureSesi(p.id);
    const ver = p.ver + 1;
    db.prepare('UPDATE peserta SET ver = ? WHERE id = ?').run(ver, p.id);
    exam.q.masuk.run(now(), now(), ip, String(req.headers['user-agent'] || '').slice(0, 200), p.id);
    store.log(p.id, 'masuk', { ip, ulang: s.masuk ? true : false });
    const token = signer.sign(['p', p.id, ver]);
    res.setHeader('Set-Cookie', cookie('lnl_p', token, { maxAge: 86400 * 3, secure: isSecure(req) }));
    return { tipe: 'peserta', ...pesertaView(qPeserta.get(p.id)) };
  }
  const k = db.prepare('SELECT * FROM pangkalan WHERE kode = ?').get(kode);
  if (k && k.pin === pin) {
    loginFailKode.clear(kode);
    const ver = k.ver || 0; // tidak menendang perangkat lain: pembina boleh memakai HP dan laptop sekaligus
    store.log(null, 'pangkalan-masuk', `${k.nama} (${ip})`);
    res.setHeader('Set-Cookie', cookie('lnl_k', signer.sign(['k', k.id, ver]), { maxAge: 86400 * 14, secure: isSecure(req) }));
    return { tipe: 'pangkalan', nama: k.nama };
  }
  loginFailKode.hit(kode); loginFailIp.hit(ip);
  store.log(null, 'masuk-gagal', (k ? 'PIN salah · ' : p ? 'PIN peserta salah · ' : 'kode tidak dikenal · ') + ket());
  err(401, 'Kode atau PIN tidak cocok. Periksa kembali kartu akun Anda.');
});
route('POST', '/api/keluar', (req, res) => { res.setHeader('Set-Cookie', [cookie('lnl_p', '', { maxAge: 0 }), cookie('lnl_k', '', { maxAge: 0 })]); return { ok: true }; });

route('GET', '/api/saya', (req) => pesertaView(authPeserta(req)));
route('POST', '/api/setuju', (req) => { const p = authPeserta(req); exam.ensureSesi(p.id); exam.q.setuju.run(now(), p.id); store.log(p.id, 'pakta-digital'); return pesertaView(p); });

route('GET', '/api/paket', (req, res) => {
  const p = authPeserta(req); const fase = exam.phase(p);
  if (!['lobi', 'berlangsung'].includes(fase)) err(403, 'Paket soal belum tersedia.');
  const pk = exam.paket();
  if (req.headers['if-none-match'] === pk.etag) { res.writeHead(304); res.end(); return; }
  return send(req, res, 200, pk.body, { ETag: pk.etag, 'Cache-Control': 'private, no-cache' });
});

route('POST', '/api/mulai', (req) => {
  const p = authPeserta(req); const fase = exam.phase(p);
  let s = exam.ensureSesi(p.id);
  if (s.status === 'selesai') err(409, 'Anda sudah menyelesaikan ujian.');
  if (fase !== 'berlangsung') err(403, fase === 'ditutup' ? 'Waktu ujian sudah berakhir.' : 'Ujian belum dibuka.');
  if (!s.setuju) err(403, 'Setujui pernyataan kejujuran terlebih dahulu.');
  s = exam.start(p.id);
  const w = exam.window(p.tambahan || 0);
  return { kunci: store.get('paket_key'), pv: exam.paket().v, urutan: JSON.parse(s.urutan), jawaban: JSON.parse(s.jawaban || '{}'), ragu: JSON.parse(s.ragu || '[]'), seq: s.seq, berakhir: w.berakhir, now: now() };
});

// cadangan bila peramban tidak mendukung WebCrypto (mis. http non-localhost)
route('GET', '/api/soal', (req) => {
  const p = authPeserta(req); const s = exam.getSesi(p.id);
  if (!s || s.status !== 'mengerjakan') err(403, 'Soal hanya tersedia saat ujian berlangsung.');
  return { soal: exam.publicSoal() };
});

route('POST', '/api/jawab', (req, res, { body }) => {
  const p = authPeserta(req); const s = exam.getSesi(p.id);
  if (!s || s.status !== 'mengerjakan') return { ok: false, status: s?.status || 'menunggu', now: now() };
  const w = exam.window(p.tambahan || 0);
  if (now() > w.berakhir + store.get('tenggang_detik') * 1000) { exam.finalize(p.id, 'otomatis'); return { ok: false, status: 'selesai', now: now() }; }
  const saved = exam.save(p.id, body);
  return { ok: true, saved, berakhir: w.berakhir, now: now(), pengumuman: store.get('pengumuman') };
});

route('POST', '/api/denyut', (req, res, { body }) => {
  const p = authPeserta(req);
  exam.q.denyut.run(now(), Math.min(9999, body.blur | 0), p.id);
  if (body.blurEvent) store.log(p.id, 'keluar-tab', String(body.blurEvent).slice(0, 40));
  const s = exam.getSesi(p.id); const w = exam.window(p.tambahan || 0);
  return { status: s?.status, setuju: !!s?.setuju, berakhir: w.berakhir, mulai: w.mulai, lobi: w.lobi, fase: exam.phase(p), now: now(), pengumuman: store.get('pengumuman'), durasi: store.get('durasi'), mode: store.get('mode'), jumlahSoal: exam.soal().list.length, pv: exam.paket().v };
});

route('POST', '/api/selesai', (req, res, { body }) => {
  const p = authPeserta(req); const s = exam.getSesi(p.id);
  if (s?.status === 'mengerjakan') {
    const w = exam.window(p.tambahan || 0);
    if (now() <= w.berakhir + store.get('tenggang_detik') * 1000 && body.j && (body.seq | 0) >= s.seq) exam.save(p.id, body);
    exam.finalize(p.id, body.otomatis ? 'otomatis' : 'manual');
  }
  return pesertaView(p);
});

// --- Panitia ---
route('POST', '/api/panitia/masuk', (req, res, { body }) => {
  if (!adminLimit.hit(clientIp(req))) err(429, 'Terlalu banyak percobaan. Tunggu 10 menit.');
  if (!verifyPassword(String(body.sandi || ''), store.get('admin_hash'))) err(401, 'Kata sandi salah.');
  adminLimit.clear(clientIp(req));
  const token = signer.sign(['a', crypto.randomBytes(6).toString('hex'), now() + 14 * 3600000, store.get('admin_epoch')]);
  res.setHeader('Set-Cookie', cookie('lnl_a', token, { maxAge: 14 * 3600, secure: isSecure(req) }));
  store.log(null, 'panitia-masuk', clientIp(req));
  return { ok: true };
});
route('POST', '/api/panitia/keluar', (req, res) => { res.setHeader('Set-Cookie', cookie('lnl_a', '', { maxAge: 0 })); return { ok: true }; });

const A = (method, p, h) => route(method, '/api/panitia' + p, (req, res, ctx) => { authAdmin(req); return h(req, res, ctx); });

A('GET', '/ringkasan', () => {
  const c = db.prepare(`SELECT COUNT(*) AS peserta,
    SUM(CASE WHEN s.status = 'mengerjakan' THEN 1 ELSE 0 END) AS mengerjakan,
    SUM(CASE WHEN s.status = 'selesai' THEN 1 ELSE 0 END) AS selesai,
    SUM(CASE WHEN s.masuk IS NOT NULL THEN 1 ELSE 0 END) AS pernah_masuk,
    SUM(CASE WHEN s.terakhir > ? THEN 1 ELSE 0 END) AS daring
    FROM peserta p LEFT JOIN sesi s ON s.peserta_id = p.id`).get(now() - 45000);
  const pk = db.prepare('SELECT COUNT(*) AS n FROM pangkalan').get();
  const soal = db.prepare("SELECT paket, COUNT(*) AS n, SUM(aktif) AS aktif FROM soal GROUP BY paket").all();
  const fase0 = exam.phase(null); const nSoal = exam.soal().list.length; const rinci = {};
  for (const r of db.prepare('SELECT s.status, s.setuju, s.masuk, s.terakhir, s.dijawab, s.cara FROM peserta p LEFT JOIN sesi s ON s.peserta_id = p.id').all()) { const k = statusInfo(r, fase0, nSoal).k; rinci[k] = (rinci[k] || 0) + 1; }
  return { ...c, rinci, pangkalan: pk.n, soal, pengaturan: store.settings(), window: exam.window(), fase: exam.phase(null), now: now(), build: BUILD, sse: sse.size };
});

A('GET', '/pengaturan', () => store.settings());
A('PUT', '/pengaturan', (req, res, { body }) => {
  const allowed = ['judul', 'subjudul', 'penyelenggara', 'mode', 'mulai', 'durasi', 'lobi_menit', 'tenggang_detik', 'acak_soal', 'acak_opsi', 'tampilkan_nilai', 'bobot', 'top_n', 'jumlah_finalis', 'min_peserta', 'maks_peserta', 'pengumuman', 'kontak', 'alamat_publik'];
  const berjalan = db.prepare("SELECT COUNT(*) AS n FROM sesi WHERE status = 'mengerjakan'").get().n;
  for (const k of allowed) if (k in body) {
    let v = body[k];
    if (['durasi', 'lobi_menit', 'tenggang_detik', 'top_n', 'jumlah_finalis', 'min_peserta', 'maks_peserta'].includes(k)) v = Math.max(0, Math.min(100000, Number(v) || 0));
    if (k === 'mulai') v = v ? Number(v) : null;
    if (k === 'mode') { v = v === 'simulasi' ? 'simulasi' : 'resmi'; if (v !== store.get('mode') && berjalan) err(409, 'Tidak bisa mengganti mode saat ada peserta yang sedang mengerjakan.'); }
    if (['acak_soal', 'acak_opsi', 'tampilkan_nilai'].includes(k)) v = !!v;
    if (k === 'bobot') v = { Mudah: Number(v?.Mudah ?? 1), Sedang: Number(v?.Sedang ?? 1), Sulit: Number(v?.Sulit ?? 1) };
    if (typeof v === 'string') v = v.slice(0, 2000);
    store.set(k, v);
  }
  if ('mode' in body || 'acak_soal' in body) exam.invalidate();
  if (body.sandi_baru) {
    if (String(body.sandi_baru).length < 8) err(400, 'Kata sandi baru minimal 8 karakter.');
    store.set('admin_hash', hashPassword(body.sandi_baru)); store.set('admin_epoch', (store.get('admin_epoch') || 1) + 1);
    const token = signer.sign(['a', crypto.randomBytes(6).toString('hex'), now() + 14 * 3600000, store.get('admin_epoch')]);
    res.setHeader('Set-Cookie', cookie('lnl_a', token, { maxAge: 14 * 3600, secure: isSecure(req) }));
    try { fs.rmSync(path.join(DATA, 'KATA-SANDI-PANITIA.txt')); } catch {}
  }
  store.log(null, 'pengaturan', Object.keys(body).filter((k) => k !== 'sandi_baru').join(','));
  return store.settings();
});

A('POST', '/kontrol', (req, res, { body }) => {
  const t = now(); const w = exam.window();
  if (body.aksi === 'buka-sekarang') { store.set('mulai', t); }
  else if (body.aksi === 'tutup-sekarang') { if (!w.mulai) err(400, 'Jadwal belum diatur.'); store.set('durasi', Math.max(0, (t - w.mulai) / 60000)); }
  else if (body.aksi === 'perpanjang') { const m = Number(body.menit) || 0; store.set('durasi', Math.max(1, store.get('durasi') + m)); }
  else if (body.aksi === 'cadangkan') { return { file: store.backup('manual') }; }
  else err(400, 'Aksi tidak dikenal');
  store.log(null, 'kontrol', body);
  return { window: exam.window(), pengaturan: store.settings() };
});

// Bank soal
const soalRow = (r) => ({ ...r, opsi: JSON.parse(r.opsi), aktif: !!r.aktif });
A('GET', '/soal', (req, res, { query }) => db.prepare('SELECT * FROM soal WHERE paket = ? ORDER BY no, id').all(query.get('paket') === 'simulasi' ? 'simulasi' : 'resmi').map(soalRow));
function validSoal(b) {
  const opsi = (b.opsi || []).map((x) => String(x || '').trim()).filter(Boolean);
  if (!String(b.teks || '').trim()) err(400, 'Teks soal wajib diisi.');
  if (opsi.length < 2 || opsi.length > 6) err(400, 'Opsi jawaban 2–6 buah.');
  const kunci = Number(b.kunci); if (!(kunci >= 0 && kunci < opsi.length)) err(400, 'Kunci jawaban tidak valid.');
  return { paket: b.paket === 'simulasi' ? 'simulasi' : 'resmi', no: Number(b.no) || null, kategori: String(b.kategori || 'Umum').slice(0, 80), tingkat: ['Mudah', 'Sedang', 'Sulit'].includes(b.tingkat) ? b.tingkat : 'Sedang', teks: String(b.teks).trim(), bacaan: String(b.bacaan || '').trim(), opsi: JSON.stringify(opsi), kunci, aktif: b.aktif === false ? 0 : 1 };
}
A('POST', '/soal', (req, res, { body }) => {
  const v = validSoal(body);
  if (!v.no) v.no = (db.prepare('SELECT MAX(no) AS m FROM soal WHERE paket = ?').get(v.paket).m || 0) + 1;
  const r = db.prepare('INSERT INTO soal(paket,no,kategori,tingkat,teks,bacaan,opsi,kunci,aktif,diubah) VALUES(?,?,?,?,?,?,?,?,?,?)').run(v.paket, v.no, v.kategori, v.tingkat, v.teks, v.bacaan, v.opsi, v.kunci, v.aktif, now());
  exam.invalidate(); store.log(null, 'soal-tambah', String(r.lastInsertRowid));
  return soalRow(db.prepare('SELECT * FROM soal WHERE id = ?').get(r.lastInsertRowid));
});
A('PUT', '/soal/:id', (req, res, { body, params }) => {
  const old = db.prepare('SELECT * FROM soal WHERE id = ?').get(params.id); if (!old) err(404, 'Soal tidak ditemukan');
  const v = validSoal({ ...soalRow(old), ...body, paket: old.paket });
  db.prepare('UPDATE soal SET no=?,kategori=?,tingkat=?,teks=?,bacaan=?,opsi=?,kunci=?,aktif=?,diubah=? WHERE id=?').run(v.no, v.kategori, v.tingkat, v.teks, v.bacaan, v.opsi, v.kunci, v.aktif, now(), params.id);
  exam.invalidate(); store.log(null, 'soal-ubah', params.id);
  return soalRow(db.prepare('SELECT * FROM soal WHERE id = ?').get(params.id));
});
A('DELETE', '/soal/:id', (req, res, { params }) => { db.prepare('DELETE FROM soal WHERE id = ?').run(params.id); exam.invalidate(); store.log(null, 'soal-hapus', params.id); return { ok: true }; });
A('POST', '/soal/impor', (req, res, { body }) => {
  const paket = body.paket === 'simulasi' ? 'simulasi' : 'resmi';
  let items = [];
  if (Array.isArray(body.data)) items = body.data;
  else {
    const rows = parseCSV(body.csv);
    const head = rows[0].map((h) => h.toLowerCase());
    const has = (n) => head.indexOf(n);
    if (has('teks') < 0) err(400, 'Kolom wajib: no, kategori, tingkat, teks, a, b, c, d, kunci (bacaan opsional).');
    for (const r of rows.slice(1)) {
      const g = (n) => (has(n) >= 0 ? r[has(n)] : '');
      const opsi = ['a', 'b', 'c', 'd', 'e'].map(g).filter(Boolean);
      const k = String(g('kunci')).trim().toUpperCase();
      items.push({ no: g('no'), kategori: g('kategori'), tingkat: g('tingkat'), teks: g('teks'), bacaan: g('bacaan'), opsi, kunci: /^[A-E]$/.test(k) ? k.charCodeAt(0) - 65 : Number(k) - 1 });
    }
  }
  const vs = items.map((it, i) => { try { return validSoal({ ...it, paket }); } catch (e) { err(400, `Baris ${i + 2}: ${e.message}`); } });
  store.tx(() => {
    if (body.ganti) db.prepare('DELETE FROM soal WHERE paket = ?').run(paket);
    const ins = db.prepare('INSERT INTO soal(paket,no,kategori,tingkat,teks,bacaan,opsi,kunci,aktif,diubah) VALUES(?,?,?,?,?,?,?,?,?,?)');
    for (const v of vs) ins.run(v.paket, v.no, v.kategori, v.tingkat, v.teks, v.bacaan, v.opsi, v.kunci, v.aktif, now());
  });
  exam.invalidate(); store.log(null, 'soal-impor', `${vs.length} soal (${paket})`);
  return { ok: true, jumlah: vs.length };
});

// Pangkalan & peserta
A('GET', '/pangkalan', () => db.prepare(`SELECT k.*, COUNT(p.id) AS jumlah, (SELECT COUNT(*) FROM karya z WHERE z.pangkalan_id = k.id AND z.status <> 'draf') AS karya FROM pangkalan k LEFT JOIN peserta p ON p.pangkalan_id = k.id GROUP BY k.id ORDER BY k.nama`).all().map((k) => ({ ...k, adm: admPk(k) })));
const pkFields = (b) => ({ nama: String(b.nama || '').trim().slice(0, 120), gudep: String(b.gudep || '').slice(0, 60), asal: String(b.asal || '').slice(0, 80), pembina: String(b.pembina || '').slice(0, 120), kontak: String(b.kontak || '').slice(0, 80), catatan: String(b.catatan || '').slice(0, 500) });
function makeKode(pkId) {
  const base = 'LN' + String(pkId).padStart(3, '0');
  for (let n = 1; n < 1000; n++) { const k = base + String(n).padStart(2, '0'); if (!qPesertaKode.get(k)) return k; }
  err(500, 'Kode habis');
}
function addPeserta(pkId, nama) {
  // Pangkalan harus SUDAH terdaftar pada Lantara (dipilih eksplisit); tidak ada pendaftaran cabang diam-diam.
  if (!lombaDari(qPk.get(pkId)).includes('lantara')) err(409, 'Pangkalan ini belum terdaftar pada Laga Nalar Lantara.');
  const kode = makeKode(pkId);
  const r = db.prepare('INSERT INTO peserta(pangkalan_id, nama, kode, pin, dibuat, ver) VALUES(?,?,?,?,?,?)').run(pkId, String(nama).trim().slice(0, 120), kode, randomPin(6), now(), crypto.randomInt(1, 1e9));
  return r.lastInsertRowid;
}
const lombaStr = (v) => (Array.isArray(v) ? v : String(v || '').split(/[,;\s]+/)).map((x) => String(x).trim().toLowerCase()).filter((x, i, a) => LOMBA_MAP.has(x) && a.indexOf(x) === i).join(',');
function buatPangkalan(f, lomba) {
  const r = db.prepare('INSERT INTO pangkalan(nama,gudep,asal,pembina,kontak,catatan,dibuat,lomba,lomba_diatur,ver) VALUES(?,?,?,?,?,?,?,?,1,?)').run(f.nama, f.gudep, f.asal, f.pembina, f.kontak, f.catatan, now(), lomba, crypto.randomInt(1, 1e9));
  const id = Number(r.lastInsertRowid);
  let kode = 'PK' + String(id).padStart(3, '0');
  db.prepare('UPDATE pangkalan SET kode = ?, pin = ? WHERE id = ?').run(kode, randomPin(6), id);
  return id;
}
function aktifkanLantara(pkId) {
  const k = qPk.get(pkId); const l = lombaDari(k);
  if (!l.includes('lantara')) db.prepare('UPDATE pangkalan SET lomba = ?, lomba_diatur = 1 WHERE id = ?').run([...l, 'lantara'].join(','), pkId);
}
A('POST', '/pangkalan', (req, res, { body }) => {
  const f = pkFields(body); if (!f.nama) err(400, 'Nama pangkalan wajib diisi.');
  const peserta = (body.peserta || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 50);
  const lomba = lombaStr(body.lomba);
  if (peserta.length && !lomba.split(',').includes('lantara')) err(400, 'Nama peserta hanya untuk Laga Nalar Lantara. Centang cabang Lantara, atau kosongkan daftar nama.');
  const id = store.tx(() => { const pid = buatPangkalan(f, lomba); for (const n of peserta) addPeserta(pid, n); return pid; });
  store.log(null, 'pangkalan-tambah', f.nama);
  return db.prepare('SELECT * FROM pangkalan WHERE id = ?').get(id);
});
A('PUT', '/pangkalan/:id', (req, res, { body, params }) => {
  const old = db.prepare('SELECT * FROM pangkalan WHERE id = ?').get(params.id); if (!old) err(404, 'Pangkalan tidak ditemukan');
  const f = pkFields({ ...old, ...body }); if (!f.nama) err(400, 'Nama pangkalan wajib diisi.');
  const lomba = 'lomba' in body ? lombaStr(body.lomba) : old.lomba;
  if (lombaDari(old).includes('lantara') && !lomba.split(',').includes('lantara')) {
    const n = db.prepare('SELECT COUNT(*) AS n FROM peserta WHERE pangkalan_id = ?').get(old.id).n;
    if (n) err(409, `Lantara tidak bisa dicabut: pangkalan ini masih punya ${n} peserta Lantara. Hapus pesertanya terlebih dulu.`);
  }
  db.prepare('UPDATE pangkalan SET nama=?,gudep=?,asal=?,pembina=?,kontak=?,catatan=?,lomba=?,lomba_diatur=1 WHERE id=?').run(f.nama, f.gudep, f.asal, f.pembina, f.kontak, f.catatan, lomba, params.id);
  return db.prepare('SELECT * FROM pangkalan WHERE id = ?').get(params.id);
});
A('POST', '/pangkalan/:id/aksi', (req, res, { body, params }) => {
  const k = qPk.get(params.id); if (!k) err(404, 'Pangkalan tidak ditemukan');
  if (body.aksi === 'pin-baru') db.prepare('UPDATE pangkalan SET pin = ?, ver = ver + 1 WHERE id = ?').run(randomPin(6), k.id);
  else if (body.aksi === 'keluarkan') db.prepare('UPDATE pangkalan SET ver = ver + 1 WHERE id = ?').run(k.id);
  else err(400, 'Aksi tidak dikenal');
  store.log(null, 'pangkalan:' + body.aksi, k.nama);
  return qPk.get(k.id);
});
A('DELETE', '/pangkalan/:id', (req, res, { params }) => {
  const n = db.prepare("SELECT COUNT(*) AS n FROM sesi s JOIN peserta p ON p.id = s.peserta_id WHERE p.pangkalan_id = ? AND s.status <> 'menunggu'").get(params.id).n;
  if (n) err(409, 'Pangkalan ini sudah punya peserta yang mengerjakan; tidak bisa dihapus.');
  hapusFileBerkas(db.prepare('SELECT * FROM berkas WHERE pangkalan_id = ?').all(params.id));
  db.prepare('DELETE FROM pangkalan WHERE id = ?').run(params.id); store.log(null, 'pangkalan-hapus', params.id); return { ok: true };
});
A('POST', '/pangkalan/impor', (req, res, { body }) => {
  // CSV: pangkalan, gudep, asal, pembina, nama_peserta  (satu baris per peserta)
  const rows = parseCSV(body.csv); if (!rows.length) err(400, 'Data kosong');
  const head = rows[0].map((h) => h.toLowerCase().replace(/\s+/g, '_'));
  const idx = (names) => head.findIndex((h) => names.includes(h));
  const iPk = idx(['pangkalan', 'nama_pangkalan', 'sekolah', 'gudep_pangkalan']), iNama = idx(['nama', 'nama_peserta', 'peserta']);
  if (iPk < 0 || iNama < 0) err(400, 'Butuh kolom "pangkalan" dan "nama".');
  const iL = idx(['lomba', 'cabang']); const iG = idx(['gudep', 'gugus_depan', 'no_gudep']), iA = idx(['asal', 'kabupaten', 'kota', 'kwarcab']), iP = idx(['pembina', 'nama_pembina']);
  let nPk = 0, nPs = 0, lewat = 0;
  store.tx(() => {
    const cache = new Map();
    for (const r of rows.slice(1)) {
      const nama = (r[iPk] || '').trim(); const ps = (r[iNama] || '').trim(); if (!nama || !ps) continue;
      let id = cache.get(nama.toLowerCase());
      if (!id) {
        id = db.prepare('SELECT id FROM pangkalan WHERE lower(nama) = lower(?)').get(nama)?.id;
        if (!id) { id = buatPangkalan({ nama, gudep: iG >= 0 ? r[iG] : '', asal: iA >= 0 ? r[iA] : '', pembina: iP >= 0 ? r[iP] : '', kontak: '', catatan: '' }, lombaStr(iL >= 0 ? r[iL] : '') || 'lantara'); nPk++; }
        cache.set(nama.toLowerCase(), id);
      }
      // Kolom lomba kosong = peserta Lantara. Bila kolom lomba terisi tetapi tanpa lantara, nama dilewati (tidak membuka Lantara diam-diam).
      const cabang = iL >= 0 ? lombaStr(r[iL]) : '';
      if (cabang && !cabang.split(',').includes('lantara')) { lewat++; continue; }
      aktifkanLantara(id);
      if (!db.prepare('SELECT 1 FROM peserta WHERE pangkalan_id = ? AND lower(nama) = lower(?)').get(id, ps)) { addPeserta(id, ps); nPs++; }
    }
  });
  store.log(null, 'impor-peserta', `${nPk} pangkalan, ${nPs} peserta`);
  return { pangkalan: nPk, peserta: nPs, dilewati: lewat };
});

const pesertaSql = `SELECT p.id, p.nama, p.kode, p.pin, p.tambahan, p.pangkalan_id, k.nama AS pangkalan, k.gudep, k.asal,
  s.status, s.setuju, s.masuk, s.mulai, s.selesai, s.cara, s.dijawab, s.skor, s.benar, s.salah, s.kosong, s.keluar_tab, s.terakhir, s.ip, s.ua
  FROM peserta p JOIN pangkalan k ON k.id = p.pangkalan_id LEFT JOIN sesi s ON s.peserta_id = p.id`;
A('GET', '/peserta', (req, res, { query }) => {
  const pk = query.get('pangkalan');
  const rows = pk ? db.prepare(pesertaSql + ' WHERE p.pangkalan_id = ? ORDER BY p.kode').all(pk) : db.prepare(pesertaSql + ' ORDER BY k.nama, p.kode').all();
  const fase = exam.phase(null); const n = exam.soal().list.length;
  for (const r of rows) r.st = statusInfo(r, fase, n);
  return { now: now(), fase, jumlahSoal: n, rows };
});
A('POST', '/peserta', (req, res, { body }) => {
  const pk = db.prepare('SELECT * FROM pangkalan WHERE id = ?').get(body.pangkalan_id); if (!pk) err(404, 'Pangkalan tidak ditemukan');
  const names = (Array.isArray(body.nama) ? body.nama : String(body.nama || '').split(/\r?\n/)).map((x) => String(x).trim()).filter(Boolean);
  if (!names.length) err(400, 'Nama peserta wajib diisi.');
  const ids = store.tx(() => names.slice(0, 50).map((n) => addPeserta(pk.id, n)));
  store.log(null, 'peserta-tambah', `${ids.length} → ${pk.nama}`);
  return { ids };
});
A('PUT', '/peserta/:id', (req, res, { body, params }) => {
  const p = db.prepare('SELECT * FROM peserta WHERE id = ?').get(params.id); if (!p) err(404, 'Peserta tidak ditemukan');
  const nama = body.nama !== undefined ? String(body.nama).trim().slice(0, 120) : p.nama;
  const pkId = body.pangkalan_id !== undefined ? Number(body.pangkalan_id) : p.pangkalan_id;
  if (pkId !== p.pangkalan_id) { const tujuan = qPk.get(pkId); if (!tujuan) err(404, 'Pangkalan tujuan tidak ditemukan.'); if (!lombaDari(tujuan).includes('lantara')) err(409, 'Pangkalan tujuan belum terdaftar pada Lantara.'); }
  db.prepare('UPDATE peserta SET nama = ?, pangkalan_id = ? WHERE id = ?').run(nama || p.nama, pkId, p.id);
  return { ok: true };
});
A('DELETE', '/peserta/:id', (req, res, { params }) => { db.prepare('DELETE FROM peserta WHERE id = ?').run(params.id); store.log(null, 'peserta-hapus', params.id); return { ok: true }; });
A('POST', '/peserta/:id/aksi', (req, res, { body, params }) => {
  const id = Number(params.id); const p = db.prepare('SELECT * FROM peserta WHERE id = ?').get(id); if (!p) err(404, 'Peserta tidak ditemukan');
  switch (body.aksi) {
    case 'pin-baru': db.prepare('UPDATE peserta SET pin = ?, ver = ver + 1 WHERE id = ?').run(randomPin(6), id); break;
    case 'keluarkan': db.prepare('UPDATE peserta SET ver = ver + 1 WHERE id = ?').run(id); break;
    case 'tambah-waktu': db.prepare('UPDATE peserta SET tambahan = MAX(0, tambahan + ?) WHERE id = ?').run(Math.round(Number(body.menit) || 0), id); break;
    case 'paksa-selesai': exam.finalize(id, 'panitia'); break;
    case 'buka-kembali': db.prepare("UPDATE sesi SET status = 'mengerjakan', selesai = NULL, cara = NULL WHERE peserta_id = ? AND status = 'selesai'").run(id); break;
    case 'reset-sesi': db.prepare('DELETE FROM sesi WHERE peserta_id = ?').run(id); break;
    default: err(400, 'Aksi tidak dikenal');
  }
  store.log(id, 'panitia:' + body.aksi, body.menit ? `${body.menit} menit` : '');
  return { ok: true };
});

A('GET', '/pantau', () => {
  const rows = db.prepare(`SELECT p.id, p.nama, p.kode, p.tambahan, k.id AS pk, k.nama AS pangkalan, s.status, s.setuju, s.masuk, s.mulai, s.selesai, s.cara, s.dijawab, s.keluar_tab, s.terakhir, s.ip
    FROM peserta p JOIN pangkalan k ON k.id = p.pangkalan_id LEFT JOIN sesi s ON s.peserta_id = p.id ORDER BY k.nama, p.kode`).all();
  const fase = exam.phase(null); const n = exam.soal().list.length;
  for (const r of rows) r.st = statusInfo(r, fase, n);
  return { now: now(), window: exam.window(), fase, jumlahSoal: n, rows };
});
A('GET', '/rekap', () => exam.rekap());
A('GET', '/analisis', () => exam.analisis());
A('GET', '/log', (req, res, { query }) => db.prepare(`SELECT l.*, p.nama, p.kode FROM log l LEFT JOIN peserta p ON p.id = l.peserta_id ORDER BY l.id DESC LIMIT ?`).all(Math.min(2000, Number(query.get('n')) || 300)));

// Reset: 'sesi' = hanya jawaban/status ujian; 'total' = SEMUA data kegiatan (pangkalan, peserta, karya, berkas, log, jadwal, layar, final).
// Yang dipertahankan pada reset total: kata sandi panitia, bank soal, dan pengaturan aturan lomba.
const RESET_KEYS = ['mulai', 'pengumuman', 'final_state', 'final_konten', 'layar_mode', 'layar_reveal', 'layar_lomba'];
A('POST', '/reset', (req, res, { body }) => {
  if (body.konfirmasi !== 'RESET') err(400, 'Ketik RESET untuk konfirmasi.');
  const mode = body.mode === 'total' || body.peserta ? 'total' : 'sesi';
  const cadangan = store.backup(mode === 'total' ? 'sebelum-reset-total' : 'sebelum-reset-sesi');
  let berkasFiles = [];
  store.tx(() => {
    db.prepare('DELETE FROM sesi').run();
    if (mode === 'total') {
      berkasFiles = db.prepare('SELECT file FROM berkas').all();
      for (const t of ['like_log', 'karya', 'berkas', 'peserta', 'pangkalan', 'log']) db.prepare(`DELETE FROM ${t}`).run();
      db.prepare("DELETE FROM sqlite_sequence WHERE name IN ('like_log','karya','berkas','peserta','pangkalan','log')").run();
    }
  });
  if (mode === 'total') {
    hapusFileBerkas(berkasFiles);
    try { for (const f of fs.readdirSync(BERKAS_DIR)) fs.rmSync(path.join(BERKAS_DIR, f), { force: true, recursive: true }); } catch {}
    for (const k of RESET_KEYS) store.set(k, structuredClone(DEFAULTS[k] ?? null));
    store.set('lomba_cfg', defaultCfg());
    for (const l of [loginFailIp, loginFailKode]) l.map.clear();
    igCooldown = 0; igGagalBeruntun = 0;
  }
  store.set('paket_key', crypto.randomBytes(32).toString('base64')); exam.invalidate();
  store.log(null, 'reset', mode === 'total' ? 'TOTAL' : 'sesi');
  pushLayar(); broadcast('final', 'state', finalPublic);
  return { ok: true, mode, cadangan };
});

// Ekspor CSV
const fmtT = (t) => (t ? new Date(t).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' }) : '');
route('GET', '/api/panitia/ekspor/:jenis', (req, res, { params }) => {
  authAdmin(req);
  let rows, name;
  if (params.jenis === 'akun.csv') {
    name = 'akun-peserta-lantara.csv';
    rows = [['Pangkalan', 'Gudep', 'Nama Peserta', 'Kode Peserta', 'PIN']].concat(db.prepare(pesertaSql + ' ORDER BY k.nama, p.kode').all().map((r) => [r.pangkalan, r.gudep, r.nama, r.kode, r.pin]));
  } else if (params.jenis === 'hasil.csv') {
    name = 'hasil-individu-lantara.csv';
    const rk = exam.rekap();
    rows = [['Peringkat Pangkalan', 'Pangkalan', 'Nama Peserta', 'Kode', 'Status', 'Skor', 'Benar', 'Salah', 'Kosong', 'Durasi (menit)', 'Keluar tab', 'Dihitung (Top ' + rk.topN + ')']];
    for (const p of rk.pangkalan) for (const s of p.peserta) rows.push([p.peringkat, p.nama, s.nama, s.kode, s.status, s.skor ?? '', s.benar ?? '', s.salah ?? '', s.kosong ?? '', s.durasi ? (s.durasi / 60000).toFixed(1) : '', s.keluar_tab, s.top ? 'Ya' : 'Tidak']);
  } else if (params.jenis === 'rekap.csv') {
    name = 'rekap-pangkalan-lantara.csv';
    const rk = exam.rekap();
    rows = [['Peringkat', 'Pangkalan', 'Gudep', 'Asal', 'Terdaftar', 'Mengerjakan', `Total Top ${rk.topN}`, 'Skor tertinggi', 'Status']].concat(rk.pangkalan.map((p) => [p.peringkat, p.nama, p.gudep, p.asal, p.terdaftar, p.mengerjakan, p.total, p.tertinggi, p.finalis ? 'FINALIS' : '']));
  } else if (params.jenis === 'jawaban.csv') {
    name = 'lembar-jawaban-lantara.csv';
    const list = exam.soal().list;
    rows = [['Kode', 'Nama', 'Pangkalan', ...list.map((s, i) => `S${s.no ?? i + 1}`)]];
    for (const r of db.prepare(pesertaSql + ' ORDER BY k.nama, p.kode').all()) {
      const j = JSON.parse(db.prepare('SELECT jawaban FROM sesi WHERE peserta_id = ?').get(r.id)?.jawaban || '{}');
      rows.push([r.kode, r.nama, r.pangkalan, ...list.map((s) => (j[s.id] === undefined ? '' : String.fromCharCode(65 + j[s.id])))]);
    }
  } else if (params.jenis === 'log.csv') {
    name = 'log-lantara.csv';
    rows = [['Waktu', 'Kode', 'Nama', 'Jenis', 'Detail']].concat(db.prepare('SELECT l.*, p.nama, p.kode FROM log l LEFT JOIN peserta p ON p.id = l.peserta_id ORDER BY l.id').all().map((r) => [fmtT(r.t), r.kode || '', r.nama || '', r.jenis, r.detail]));
  } else if (/^karya-[a-z]+\.csv$/.test(params.jenis)) {
    const slug = params.jenis.slice(6, -4); const l = LOMBA_MAP.get(slug); if (!l || l.cbt) err(404, 'Cabang tidak dikenal');
    name = `karya-${slug}.csv`;
    const fs0 = l.isian.filter((f) => f.jenis !== 'anggota' && f.k !== 'judul' && f.k !== 'ig');
    rows = [['Pangkalan', 'Gudep', 'Kategori', 'Judul', 'Link Instagram', 'Like', 'Komentar', 'Like diperbarui', 'Sumber like', 'Status', ...fs0.map((f) => f.label), 'Anggota', 'Catatan panitia']];
    for (const r of db.prepare('SELECT z.*, k.nama AS pangkalan, k.gudep FROM karya z JOIN pangkalan k ON k.id = z.pangkalan_id WHERE z.lomba = ? ORDER BY k.nama').all(slug)) {
      const d = JSON.parse(r.data || '{}');
      rows.push([r.pangkalan, r.gudep, KATEGORI_LABEL[r.kategori], r.judul, r.ig, r.likes ?? '', r.komentar ?? '', fmtT(r.likes_at), r.likes_sumber || '', r.status, ...fs0.map((f) => d[f.k] ?? ''), (d.anggota || []).join('; '), r.catatan]);
    }
  } else if (params.jenis === 'akun-pangkalan.csv') {
    name = 'akun-pangkalan-lkpt.csv';
    rows = [['Pangkalan', 'Gudep', 'Kode Pangkalan', 'PIN', 'Cabang diikuti']].concat(db.prepare('SELECT * FROM pangkalan ORDER BY nama').all().map((k) => [k.nama, k.gudep, k.kode, k.pin, lombaDari(k).map((x) => LOMBA_MAP.get(x).singkat).join(', ')]));
  } else if (params.jenis === 'cadangan.db') {
    const f = store.backup('unduh'); const buf = fs.readFileSync(path.join(DATA, 'cadangan', f));
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${f}"`, 'Content-Length': buf.length }); res.end(buf); return;
  } else err(404, 'Jenis ekspor tidak dikenal');
  const buf = Buffer.from(toCSV(rows));
  res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Content-Length': buf.length, 'Cache-Control': 'no-store' }); res.end(buf);
});

// Final (Gelanggang Nalar)
route('GET', '/api/final', () => finalPublic());
route('GET', '/api/final/stream', (req, res) => { const c = sseOpen(req, res, 'final'); sseSend(c, 'state', finalPublic()); });
A('GET', '/final', () => finalAdmin());
A('POST', '/final/aksi', (req, res, { body }) => {
  const st = finalState(); const k = finalKonten();
  const next = reduce(st, body, k);
  store.set('final_state', next);
  broadcast('final', 'state', finalPublic); pushLayar();
  if (body.type === 'e:mulai' || body.type === 'e:jeda') store.log(null, 'final', body.type);
  return finalAdmin();
});
A('PUT', '/final/konten', (req, res, { body }) => {
  const clean = {
    estafet: (body.estafet || []).filter((x) => x.q).map((x) => ({ q: String(x.q).slice(0, 500), a: String(x.a || '').slice(0, 300) })),
    pandora: (body.pandora || []).filter((x) => x.topik || x.a).map((x) => ({ topik: String(x.topik || '').slice(0, 80), clues: [0, 1, 2, 3].map((i) => String(x.clues?.[i] || '').slice(0, 300)), a: String(x.a || '').slice(0, 200) })),
    lelang: (body.lelang || []).filter((x) => x.kategori).map((x) => ({ kategori: String(x.kategori).slice(0, 120), q: String(x.q || '').slice(0, 600), a: String(x.a || '').slice(0, 300) })),
  };
  store.set('final_konten', clean);
  const st = finalState(); reduce(st, { type: 'tampil', v: st.tampil }, clean); store.set('final_state', st);
  broadcast('final', 'state', finalPublic); pushLayar();
  return finalAdmin();
});
A('POST', '/final/tim-dari-rekap', () => {
  const rk = exam.rekap(); const st = finalState();
  st.tim = rk.pangkalan.filter((p) => p.finalis).map((p) => ({ id: 'pk' + p.id, nama: p.nama, anggota: p.peserta.slice(0, 3).map((x) => x.nama) }));
  store.set('final_state', st); broadcast('final', 'state', finalPublic); pushLayar();
  return finalAdmin();
});

// =====================================================================
// Multi-lomba: akun pangkalan, kumpul karya (Instagram), pembaca like, layar
// =====================================================================
const cfgAll = () => { const d = defaultCfg(); const c = store.get('lomba_cfg') || {}; for (const k of Object.keys(d)) c[k] = { ...d[k], ...(c[k] || {}) }; return c; };
const cfgOf = (slug) => cfgAll()[slug] || { buka: null, tutup: null, min_like: null, auto_cek: true, kunci: false };
function jendela(slug) {
  const l = LOMBA_MAP.get(slug); if (l?.cbt) return { s: 'cbt' };
  const c = cfgOf(slug); const t = now();
  if (c.kunci) return { s: 'dikunci' };
  if (c.buka && t < c.buka) return { s: 'belum', buka: c.buka, tutup: c.tutup };
  if (c.tutup && t > c.tutup) return { s: 'tutup', buka: c.buka, tutup: c.tutup };
  return { s: 'buka', buka: c.buka, tutup: c.tutup };
}
const KARYA_STATUS = ['draf', 'terkirim', 'perlu-revisi', 'lolos', 'gugur'];
const karyaRow = (r) => ({ id: r.id, pangkalan_id: r.pangkalan_id, lomba: r.lomba, kategori: r.kategori, judul: r.judul, data: JSON.parse(r.data || '{}'), ig: r.ig, status: r.status, catatan: r.catatan, cek: JSON.parse(r.cek || '[]'), likes: r.likes, komentar: r.komentar, likes_at: r.likes_at, likes_sumber: r.likes_sumber, likes_galat: r.likes_galat, cek_at: r.cek_at, dikirim: r.dikirim, diubah: r.diubah });

// --- Info publik semua cabang
function lombaPublik() {
  const cfg = cfgAll();
  return LOMBA.map((l) => { const { verifikasi, ...o } = l; return { ...o, cfg: l.cbt ? null : { buka: cfg[l.slug].buka, tutup: cfg[l.slug].tutup, min_like: cfg[l.slug].min_like }, jendela: jendela(l.slug) }; });
}
route('GET', '/api/lomba', () => ({ now: now(), lomba: lombaPublik(), kategori: KATEGORI_LABEL }));

// --- Portal pangkalan
function lantaraInfo(k) {
  const ps = db.prepare('SELECT p.id, p.nama, p.kode, p.pin, s.status, s.masuk, s.setuju, s.terakhir, s.dijawab, s.cara FROM peserta p LEFT JOIN sesi s ON s.peserta_id = p.id WHERE p.pangkalan_id = ? ORDER BY p.kode').all(k.id);
  const fase = exam.phase(null); const n = exam.soal().list.length; const w = exam.window(); const st = store.settings();
  for (const r of ps) r.st = statusInfo(r, fase, n);
  return { peserta: ps, min: st.min_peserta, maks: st.maks_peserta, fase, mulai: w.mulai, berakhir: w.berakhir, lobi: w.lobi, mode: st.mode, durasi: st.durasi, jumlahSoal: n, bolehTambah: ['belum-dijadwalkan', 'belum-buka', 'lobi'].includes(fase) };
}
function pkView(k) {
  const mine = lombaDari(k);
  const karya = db.prepare('SELECT * FROM karya WHERE pangkalan_id = ?').all(k.id).map(karyaRow);
  const cfg = cfgAll();
  return { now: now(), pangkalan: { id: k.id, nama: k.nama, gudep: k.gudep, asal: k.asal, pembina: k.pembina, kontak: k.kontak, kode: k.kode },
    ikut: mine, lomba: lombaPublik(), karya, berkas: berkasPk(k.id), berkasJenis: berkasUntuk(mine), berkasInfo: { format: BERKAS_FORMAT, maks: BERKAS_MAKS }, berkasFinal: berkasFinalUntuk(mine, berkasPk(k.id).map((b) => b.jenis)), finalTutup: finalTutup(),
    adm: admPk(k), minLike: Object.fromEntries(LOMBA.filter((l) => !l.cbt).map((l) => [l.slug, cfg[l.slug].min_like])),
    lantara: mine.includes('lantara') ? lantaraInfo(k) : null, kontakPanitia: store.get('kontak'), pengumuman: store.get('pengumuman') };
}
route('GET', '/api/pk/saya', (req) => pkView(authPangkalan(req)));

route('POST', '/api/pk/karya', (req, res, { body }) => {
  const k = authPangkalan(req); const l = LOMBA_MAP.get(body.lomba);
  if (!l || l.cbt) err(400, 'Cabang lomba tidak dikenal.');
  if (!lombaDari(k).includes(l.slug)) err(403, `Pangkalan Anda belum terdaftar pada cabang ${l.nama}. Hubungi panitia untuk mendaftar.`);
  const kat = l.kategori.includes(body.kategori) ? body.kategori : l.kategori[0];
  const j = jendela(l.slug);
  if (j.s === 'dikunci') err(403, 'Pengumpulan cabang ini sedang dikunci oleh panitia.');
  if (j.s === 'belum') err(403, 'Pengumpulan belum dibuka.');
  if (j.s === 'tutup') err(403, 'Pengumpulan sudah ditutup.');
  const old = db.prepare('SELECT * FROM karya WHERE pangkalan_id = ? AND lomba = ? AND kategori = ?').get(k.id, l.slug, kat);
  if (old && ['lolos', 'gugur'].includes(old.status)) err(409, 'Karya ini sudah diputuskan panitia dan tidak dapat diubah lagi.');
  const { data, galat } = validasiKarya(l, body.data, { final: !!body.kirim });
  if (galat.length) err(400, galat.join(' '));
  const ig = data.ig || ''; const judul = data.judul || '';
  const status = body.kirim ? 'terkirim' : (old && old.status !== 'draf' ? old.status : 'draf');
  const berubahIg = !old || old.ig !== ig;
  const t = now();
  if (!old) db.prepare('INSERT INTO karya(pangkalan_id,lomba,kategori,judul,data,ig,status,dikirim,diubah) VALUES(?,?,?,?,?,?,?,?,?)').run(k.id, l.slug, kat, judul, JSON.stringify(data), ig, status, body.kirim ? t : null, t);
  else db.prepare(`UPDATE karya SET judul=?, data=?, ig=?, status=?, dikirim=CASE WHEN ? THEN ? ELSE dikirim END, diubah=?,
      likes=CASE WHEN ? THEN NULL ELSE likes END, komentar=CASE WHEN ? THEN NULL ELSE komentar END, likes_at=CASE WHEN ? THEN NULL ELSE likes_at END, likes_galat=CASE WHEN ? THEN NULL ELSE likes_galat END, galat_n=CASE WHEN ? THEN 0 ELSE galat_n END, cek_at=CASE WHEN ? THEN NULL ELSE cek_at END WHERE id=?`)
    .run(judul, JSON.stringify(data), ig, status, body.kirim ? 1 : 0, t, t, berubahIg ? 1 : 0, berubahIg ? 1 : 0, berubahIg ? 1 : 0, berubahIg ? 1 : 0, berubahIg ? 1 : 0, berubahIg ? 1 : 0, old?.id);
  const row = db.prepare('SELECT * FROM karya WHERE pangkalan_id = ? AND lomba = ? AND kategori = ?').get(k.id, l.slug, kat);
  store.log(null, body.kirim ? 'karya-kirim' : 'karya-simpan', `${k.nama} · ${l.singkat} · ${kat}`);
  if (body.kirim && ig && cfgOf(l.slug).auto_cek) setTimeout(() => cekLikeKarya(row.id).catch(() => {}), 500);
  pushLayar();
  return { karya: karyaRow(db.prepare('SELECT * FROM karya WHERE id = ?').get(row.id)) };
});

// Kelola daftar peserta Lantara oleh pangkalan (sebelum ruang tunggu dibuka)
function pkLantara(req) { const k = authPangkalan(req); if (!lombaDari(k).includes('lantara')) err(403, 'Pangkalan belum terdaftar pada Laga Nalar Lantara.'); return k; }
route('POST', '/api/pk/peserta', (req, res, { body }) => {
  const k = pkLantara(req); const info = lantaraInfo(k);
  if (!info.bolehTambah) err(403, 'Pendaftaran peserta ditutup karena ujian sudah dimulai. Hubungi panitia.');
  const names = (Array.isArray(body.nama) ? body.nama : String(body.nama || '').split(/\r?\n/)).map((x) => String(x).trim()).filter(Boolean);
  if (!names.length) err(400, 'Nama peserta wajib diisi.');
  if (info.peserta.length + names.length > info.maks) err(400, `Maksimal ${info.maks} peserta per pangkalan (sekarang ${info.peserta.length}).`);
  store.tx(() => names.forEach((n) => addPeserta(k.id, n)));
  store.log(null, 'pk-peserta-tambah', `${names.length} → ${k.nama}`);
  return pkView(qPk.get(k.id));
});
route('PUT', '/api/pk/peserta/:id', (req, res, { body, params }) => {
  const k = pkLantara(req); const p = db.prepare('SELECT * FROM peserta WHERE id = ? AND pangkalan_id = ?').get(params.id, k.id); if (!p) err(404, 'Peserta tidak ditemukan.');
  const nama = String(body.nama || '').trim().slice(0, 120); if (!nama) err(400, 'Nama tidak boleh kosong.');
  db.prepare('UPDATE peserta SET nama = ? WHERE id = ?').run(nama, p.id);
  return pkView(qPk.get(k.id));
});
route('DELETE', '/api/pk/peserta/:id', (req, res, { params }) => {
  const k = pkLantara(req); const p = db.prepare('SELECT * FROM peserta WHERE id = ? AND pangkalan_id = ?').get(params.id, k.id); if (!p) err(404, 'Peserta tidak ditemukan.');
  const s = exam.getSesi(p.id); const fase = exam.phase(null);
  if (s && s.status !== 'menunggu') err(409, 'Peserta ini sudah mengerjakan; hubungi panitia.');
  if (fase === 'berlangsung' || fase === 'ditutup') err(403, 'Ujian sudah berjalan; hubungi panitia untuk perubahan peserta.');
  db.prepare('DELETE FROM peserta WHERE id = ?').run(p.id);
  store.log(null, 'pk-peserta-hapus', `${p.nama} (${k.nama})`);
  return pkView(qPk.get(k.id));
});


// =====================================================================
// Berkas pendaftaran: SATU set per pangkalan (berlaku untuk semua cabang), diperiksa panitia
// =====================================================================
const BERKAS_DIR = path.join(DATA, 'berkas');
fs.mkdirSync(BERKAS_DIR, { recursive: true });
const BERKAS_QUOTA = 400 * 1048576; // per pangkalan (termasuk audio babak final)
const BERKAS_STATUS = ['menunggu', 'sesuai', 'revisi'];
const berkasRow = (r) => ({ id: r.id, pangkalan_id: r.pangkalan_id, jenis: r.jenis, nama_asli: r.nama_asli, mime: r.mime, ukuran: r.ukuran, status: r.status, catatan: r.catatan, diunggah: r.diunggah, diperiksa: r.diperiksa });
const berkasPath = (r) => path.join(BERKAS_DIR, path.basename(r.file));
function hapusFileBerkas(rows) { for (const r of rows) { if (!r.file) continue; try { fs.rmSync(berkasPath(r), { force: true }); } catch {} } }
const finalTutup = () => Number(store.get('berkas_final_tutup')) || 0;
const jenisPk = (k, kode) => berkasUntuk(lombaDari(k)).find((b) => b.k === kode) || berkasFinalUntuk(lombaDari(k), db.prepare('SELECT jenis FROM berkas WHERE pangkalan_id = ?').all(k.id).map((r) => r.jenis)).find((b) => b.k === kode);
function cekJendelaFinal(jenis) { if (jenis.final && finalTutup() && now() > finalTutup()) err(403, 'Batas unggah berkas babak final sudah lewat. Hubungi panitia.'); }
const namaJenis = (k) => BERKAS_SEMUA.find((b) => b.k === k)?.nama || k;

// Migrasi dari versi lama (berkas per cabang) -> satu set per pangkalan. Per jenis dipilih berkas terbaik:
// yang sudah "sesuai" > "menunggu" > "revisi", lalu yang terbaru. Sisanya dihapus (baris + file).
(function migrasiBerkasUmum() {
  const lama = db.prepare('SELECT * FROM berkas WHERE lomba <> ?').all(BERKAS_UMUM);
  if (!lama.length) return;
  const rank = { sesuai: 3, menunggu: 2, revisi: 1 };
  const grup = new Map();
  for (const r of db.prepare('SELECT * FROM berkas').all()) { const key = r.pangkalan_id + ':' + r.jenis; if (!grup.has(key)) grup.set(key, []); grup.get(key).push(r); }
  try { store.backup('sebelum-migrasi-berkas'); } catch (e) { console.error('cadangan gagal', e.message); }
  const buang = [];
  store.tx(() => {
    for (const rows of grup.values()) {
      rows.sort((x, y) => (rank[y.status] || 0) - (rank[x.status] || 0) || (y.diunggah || 0) - (x.diunggah || 0));
      const [pilih, ...sisa] = rows;
      for (const r of sisa) { db.prepare('DELETE FROM berkas WHERE id = ?').run(r.id); buang.push(r); }
      if (pilih.lomba !== BERKAS_UMUM) db.prepare('UPDATE berkas SET lomba = ? WHERE id = ?').run(BERKAS_UMUM, pilih.id);
    }
  });
  hapusFileBerkas(buang);
  console.log(`Berkas dimigrasi ke satu set per pangkalan (${lama.length} baris lama, ${buang.length} duplikat dibuang).`);
})();

// Status pendaftaran satu pangkalan.
//  kosong/sebagian -> belum terdaftar; diperiksa -> berkas lengkap, menunggu verifikasi;
//  revisi -> ada yang harus diperbaiki; lengkap -> TERDAFTAR sebagai peserta.
function admRingkas(k, rows) {
  const daftar = berkasUntuk(lombaDari(k)); const by = new Map(rows.map((r) => [r.jenis, r]));
  const wajib = daftar.filter((b) => b.wajib);
  const ada = wajib.filter((b) => by.has(b.k)).length; const sesuai = wajib.filter((b) => by.get(b.k)?.status === 'sesuai').length;
  const revisi = daftar.filter((b) => by.get(b.k)?.status === 'revisi').length; const menunggu = daftar.filter((b) => by.get(b.k)?.status === 'menunggu').length;
  const status = wajib.length && sesuai === wajib.length ? 'lengkap' : revisi ? 'revisi' : ada === wajib.length ? 'diperiksa' : ada ? 'sebagian' : 'kosong';
  return { wajib: wajib.length, ada, sesuai, revisi, menunggu, status, terdaftar: status === 'lengkap' };
}
const qBerkasPk = db.prepare('SELECT * FROM berkas WHERE pangkalan_id = ?');
function berkasPk(pkId) { return qBerkasPk.all(pkId).map(berkasRow); }
const admPk = (k) => admRingkas(k, berkasPk(k.id));
const ukuranTotal = (pkId) => db.prepare('SELECT COALESCE(SUM(ukuran),0) AS n FROM berkas WHERE pangkalan_id = ?').get(pkId).n;
function kirimBerkas(req, res, r, nama, dl) {
  if (r.mime === 'text/uri-list') { res.writeHead(302, { Location: r.nama_asli, 'Cache-Control': 'no-store' }); return res.end(); }
  const f = berkasPath(r); let st; try { st = fs.statSync(f); } catch { err(410, 'Berkas hilang dari penyimpanan. Unggah ulang.'); }
  const fn = encodeURIComponent(nama || 'berkas').replace(/['()]/g, escape);
  res.writeHead(200, { 'Content-Type': r.mime || 'application/octet-stream', 'Content-Length': st.size, 'Cache-Control': 'private, no-store', 'Content-Disposition': `${dl ? 'attachment' : 'inline'}; filename*=UTF-8''${fn}` });
  fs.createReadStream(f).pipe(res);
}

route('POST', '/api/pk/berkas', async (req, res, { query, raw }) => {
  const k = authPangkalan(req);
  const jenis = jenisPk(k, query.get('jenis')); if (!jenis) err(400, 'Jenis berkas tidak dikenal untuk pangkalan Anda.');
  if (jenis.tipe === 'link') err(400, 'Berkas ini berupa tautan. Tempel tautannya di kolom yang tersedia.');
  cekJendelaFinal(jenis);
  const qOld = () => db.prepare('SELECT * FROM berkas WHERE pangkalan_id = ? AND jenis = ?').get(k.id, jenis.k);
  const terkunci = 'Berkas ini sudah dinyatakan sesuai oleh panitia dan tidak dapat diganti. Hubungi panitia bila perlu perubahan.';
  if (qOld()?.status === 'sesuai') err(409, terkunci);
  const buf = await raw();
  // baca ulang setelah body diterima: unggahan paralel untuk jenis yang sama tidak boleh bentrok
  const old = qOld(); if (old?.status === 'sesuai') err(409, terkunci);
  if (!buf.length) err(400, 'Berkas kosong.');
  const tipe = sniff(buf);
  if (jenis.final) {
    const boleh = { pdf: ['application/pdf'], audio: ['audio/mpeg', 'audio/wav'], mp3: ['audio/mpeg'] }[jenis.tipe] || [];
    if (!tipe || !boleh.includes(tipe.mime)) err(415, `Format berkas tidak sesuai. Gunakan ${jenis.format}.`);
    if (buf.length > jenis.maks) err(413, `Berkas terlalu besar. Batas ${jenis.format}.`);
  } else {
    if (!tipe || tipe.mime.startsWith('audio/')) err(415, `Format berkas tidak didukung. Gunakan ${BERKAS_FORMAT}.`);
    if (buf.length > BERKAS_MAKS) err(413, `Berkas terlalu besar (maks. ${Math.round(BERKAS_MAKS / 1048576)} MB).`);
  }
  if (ukuranTotal(k.id) - (old?.ukuran || 0) + buf.length > BERKAS_QUOTA) err(413, 'Kuota penyimpanan berkas pangkalan Anda penuh. Hapus berkas yang tidak perlu atau hubungi panitia.');
  const file = crypto.randomBytes(18).toString('hex') + tipe.ext;
  const asli = namaAman(query.get('nama') || jenis.nama, tipe.ext);
  fs.writeFileSync(path.join(BERKAS_DIR, file), buf);
  const t = now();
  try {
    if (old) db.prepare("UPDATE berkas SET nama_asli=?, file=?, mime=?, ukuran=?, status='menunggu', catatan='', diunggah=?, diperiksa=NULL WHERE id=?").run(asli, file, tipe.mime, buf.length, t, old.id);
    else db.prepare('INSERT INTO berkas(pangkalan_id,lomba,jenis,nama_asli,file,mime,ukuran,status,catatan,diunggah) VALUES(?,?,?,?,?,?,?,?,?,?)').run(k.id, BERKAS_UMUM, jenis.k, asli, file, tipe.mime, buf.length, 'menunggu', '', t);
  } catch (e) { fs.rmSync(path.join(BERKAS_DIR, file), { force: true }); throw e; }
  if (old) hapusFileBerkas([old]);
  store.log(null, 'berkas-unggah', `${k.nama} · ${jenis.nama}`);
  return { berkas: berkasPk(k.id), adm: admPk(k) };
}, { raw: BERKAS_FINAL_MAKS });
// Berkas final berupa tautan (mis. file kerja Canva)
route('POST', '/api/pk/berkas-link', (req, res, { query, body }) => {
  const k = authPangkalan(req);
  const jenis = jenisPk(k, query.get('jenis')); if (!jenis || jenis.tipe !== 'link') err(400, 'Jenis tautan tidak dikenal untuk pangkalan Anda.');
  cekJendelaFinal(jenis);
  let u; try { u = new URL(String(body.url || '').trim()); } catch { err(400, 'Tautan tidak valid. Salin tautan lengkap yang diawali https://'); }
  if (u.protocol !== 'https:') err(400, 'Tautan harus diawali https://');
  const url = u.toString().slice(0, 1000);
  const old = db.prepare('SELECT * FROM berkas WHERE pangkalan_id = ? AND jenis = ?').get(k.id, jenis.k);
  if (old?.status === 'sesuai') err(409, 'Tautan ini sudah dinyatakan sesuai oleh panitia. Hubungi panitia bila perlu perubahan.');
  const t = now();
  if (old) db.prepare("UPDATE berkas SET nama_asli=?, file='', mime='text/uri-list', ukuran=0, status='menunggu', catatan='', diunggah=?, diperiksa=NULL WHERE id=?").run(url, t, old.id);
  else db.prepare('INSERT INTO berkas(pangkalan_id,lomba,jenis,nama_asli,file,mime,ukuran,status,catatan,diunggah) VALUES(?,?,?,?,?,?,?,?,?,?)').run(k.id, BERKAS_UMUM, jenis.k, url, '', 'text/uri-list', 0, 'menunggu', '', t);
  if (old) hapusFileBerkas([old]);
  store.log(null, 'berkas-tautan', `${k.nama} · ${jenis.nama}`);
  return { berkas: berkasPk(k.id), adm: admPk(k) };
});
route('GET', '/api/pk/berkas/:id/unduh', (req, res, { params }) => {
  const k = authPangkalan(req); const r = db.prepare('SELECT * FROM berkas WHERE id = ? AND pangkalan_id = ?').get(params.id, k.id); if (!r) err(404, 'Berkas tidak ditemukan.');
  kirimBerkas(req, res, r, r.nama_asli);
});
route('DELETE', '/api/pk/berkas/:id', (req, res, { params }) => {
  const k = authPangkalan(req); const r = db.prepare('SELECT * FROM berkas WHERE id = ? AND pangkalan_id = ?').get(params.id, k.id); if (!r) err(404, 'Berkas tidak ditemukan.');
  if (r.status === 'sesuai') err(409, 'Berkas yang sudah dinyatakan sesuai tidak dapat dihapus. Hubungi panitia.');
  db.prepare('DELETE FROM berkas WHERE id = ?').run(r.id); hapusFileBerkas([r]);
  store.log(null, 'berkas-hapus', `${k.nama} · ${namaJenis(r.jenis)}`);
  return { berkas: berkasPk(k.id), adm: admPk(k) };
});

// Admin: matriks berkas pendaftaran semua pangkalan (opsional disaring per cabang yang diikuti)
A('GET', '/berkas', (req, res, { query }) => {
  const slug = query.get('lomba'); const fl = slug && LOMBA_MAP.has(slug) ? slug : null;
  const all = db.prepare('SELECT * FROM berkas').all().map(berkasRow);
  const rows = [];
  for (const k of db.prepare('SELECT id, nama, gudep, asal, kode, kontak, lomba FROM pangkalan ORDER BY nama').all()) {
    const ikut = lombaDari(k); if (fl && !ikut.includes(fl)) continue;
    const mine = all.filter((b) => b.pangkalan_id === k.id);
    const daftar = berkasUntuk(ikut);
    rows.push({ pangkalan_id: k.id, nama: k.nama, gudep: k.gudep, asal: k.asal, kode: k.kode, kontak: k.kontak, ikut,
      berlaku: Object.fromEntries([...daftar, ...berkasFinalUntuk(ikut, mine.map((b) => b.jenis))].map((b) => [b.k, b.wajib ? 'wajib' : 'opsional'])),
      berkas: Object.fromEntries(mine.map((b) => [b.jenis, b])), adm: admRingkas(k, mine) });
  }
  return { jenis: BERKAS_SEMUA, lomba: fl, rows, now: now() };
});
A('GET', '/berkas/:id/unduh', (req, res, { params, query }) => {
  const r = db.prepare('SELECT b.*, k.nama AS pk FROM berkas b JOIN pangkalan k ON k.id = b.pangkalan_id WHERE b.id = ?').get(params.id); if (!r) err(404, 'Berkas tidak ditemukan.');
  kirimBerkas(req, res, r, `${slugNama(r.pk)} - ${r.nama_asli}`, query.get('dl') === '1');
});
A('PUT', '/berkas/:id', (req, res, { params, body }) => {
  const r = db.prepare('SELECT b.*, k.nama AS pk FROM berkas b JOIN pangkalan k ON k.id = b.pangkalan_id WHERE b.id = ?').get(params.id); if (!r) err(404, 'Berkas tidak ditemukan.');
  const status = BERKAS_STATUS.includes(body.status) ? body.status : err(400, 'Status tidak valid.');
  const catatan = String(body.catatan || '').trim().slice(0, 500);
  if (status === 'revisi' && !catatan) err(400, 'Tulis catatan perbaikan agar pembina tahu apa yang harus diperbaiki.');
  db.prepare('UPDATE berkas SET status = ?, catatan = ?, diperiksa = ? WHERE id = ?').run(status, status === 'sesuai' ? '' : catatan, status === 'menunggu' ? null : now(), r.id);
  store.log(null, 'berkas-' + status, `${r.pk} · ${namaJenis(r.jenis)}`);
  return berkasRow(db.prepare('SELECT * FROM berkas WHERE id = ?').get(r.id));
});
A('DELETE', '/berkas/:id', (req, res, { params }) => {
  const r = db.prepare('SELECT b.*, k.nama AS pk FROM berkas b JOIN pangkalan k ON k.id = b.pangkalan_id WHERE b.id = ?').get(params.id); if (!r) err(404, 'Berkas tidak ditemukan.');
  db.prepare('DELETE FROM berkas WHERE id = ?').run(r.id); hapusFileBerkas([r]); store.log(null, 'berkas-hapus-panitia', `${r.pk} · ${namaJenis(r.jenis)}`);
  return { ok: true };
});
A('GET', '/berkas.zip', (req, res, { query }) => {
  const slug = query.get('lomba'); if (slug && !LOMBA_MAP.has(slug)) err(400, 'Cabang tidak dikenal.');
  const pkId = Number(query.get('pangkalan')) || null;
  let rows = db.prepare(`SELECT b.*, k.nama AS pk, k.lomba AS ikut FROM berkas b JOIN pangkalan k ON k.id = b.pangkalan_id WHERE (? IS NULL OR b.pangkalan_id = ?) ORDER BY k.nama, b.id`).all(pkId, pkId);
  if (slug) rows = rows.filter((r) => lombaDari({ lomba: r.ikut }).includes(slug));
  if (!rows.length) err(404, 'Belum ada berkas untuk diunduh.');
  const ent = [];
  for (const r of rows) {
    if (r.mime === 'text/uri-list') { ent.push({ name: `${slugNama(r.pk)}/${slugNama(namaJenis(r.jenis))}.url`, data: Buffer.from(`[InternetShortcut]\r\nURL=${r.nama_asli}\r\n`), date: r.diunggah }); continue; }
    let data; try { data = fs.readFileSync(berkasPath(r)); } catch { continue; }
    ent.push({ name: `${slugNama(r.pk)}/${slugNama(namaJenis(r.jenis))} - ${r.nama_asli}`, data, date: r.diunggah });
  }
  const zip = zipStore(ent);
  const nm = pkId && rows[0] ? slugNama(rows[0].pk) : slug || 'semua';
  res.writeHead(200, { 'Content-Type': 'application/zip', 'Content-Length': zip.length, 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="berkas-pendaftaran-${encodeURIComponent(nm)}.zip"` });
  res.end(zip);
});

// --- Pembaca like
let igCooldown = 0; let igGagalBeruntun = 0;
function simpanLike(id, r, sumber) {
  const old = db.prepare('SELECT likes FROM karya WHERE id = ?').get(id); const t = now();
  db.prepare('UPDATE karya SET likes=?, komentar=COALESCE(?, komentar), likes_at=?, likes_sumber=?, likes_galat=NULL, galat_n=0, cek_at=? WHERE id=?').run(r.likes, r.komentar ?? null, t, sumber, t, id);
  const last = db.prepare('SELECT jumlah, t FROM like_log WHERE karya_id = ? ORDER BY id DESC LIMIT 1').get(id);
  if (!last || last.jumlah !== r.likes || t - last.t > 30 * 60000) db.prepare('INSERT INTO like_log(karya_id,t,jumlah,sumber) VALUES(?,?,?,?)').run(id, t, r.likes, sumber);
  if (!old || old.likes !== r.likes) pushLayar();
}
async function cekLikeKarya(id) {
  const kr = db.prepare('SELECT * FROM karya WHERE id = ?').get(id); if (!kr || !kr.ig) return { ok: false, galat: 'Belum ada tautan Instagram.' };
  const r = await ambilLike(kr.ig); const t = now();
  if (r.ok) { igGagalBeruntun = 0; simpanLike(id, r, 'otomatis'); return { ok: true, likes: r.likes }; }
  igGagalBeruntun++; if (igGagalBeruntun >= 5) igCooldown = t + 15 * 60000;
  db.prepare('UPDATE karya SET likes_galat=?, galat_n=galat_n+1, cek_at=? WHERE id=?').run(r.galat, t, id);
  return r;
}
async function jalankanAntrean() {
  if (jalankanAntrean.sibuk) return; jalankanAntrean.sibuk = true;
  try { while (antreanLike.length) { const id = antreanLike.shift(); await cekLikeKarya(id); await new Promise((r) => setTimeout(r, 1500 + Math.random() * 2000)); } } finally { jalankanAntrean.sibuk = false; }
}
const antreanLike = [];

function likeBerikut() {
  const cfg = cfgAll(); const t = now(); const iv = Math.max(2, Number(store.get('like_interval_menit')) || 10) * 60000;
  const rows = db.prepare("SELECT id, lomba, cek_at, galat_n FROM karya WHERE ig <> '' AND status IN ('terkirim','lolos','perlu-revisi')").all();
  let best = null, bestDue = Infinity;
  for (const r of rows) {
    const c = cfg[r.lomba]; if (!c || !c.auto_cek) continue;
    if (c.tutup && t > c.tutup + 2 * 3600000) continue;
    const due = (r.cek_at || 0) + iv * Math.pow(2, Math.min(r.galat_n || 0, 4));
    if (due <= t && due < bestDue) { best = r; bestDue = due; }
  }
  return best;
}
(function loopLike() {
  setTimeout(async () => {
    try { if (now() > igCooldown && !jalankanAntrean.sibuk) { const b = likeBerikut(); if (b) await cekLikeKarya(b.id); } } catch (e) { console.error('like', e.message); }
    loopLike();
  }, 7000 + Math.random() * 6000).unref();
})();

// --- Admin: cabang & karya
function admStat(slug) {
  const o = { lengkap: 0, diperiksa: 0, revisi: 0, sebagian: 0, kosong: 0, menunggu: 0 };
  const rows = db.prepare('SELECT * FROM berkas').all();
  for (const k of db.prepare('SELECT id, lomba FROM pangkalan').all()) {
    if (!lombaDari(k).includes(slug)) continue;
    const r = admRingkas(k, rows.filter((b) => b.pangkalan_id === k.id)); o[r.status]++; o.menunggu += r.menunggu;
  }
  return o;
}
A('GET', '/lomba', () => {
  const cfg = cfgAll();
  const stat = db.prepare("SELECT lomba, status, COUNT(*) AS n FROM karya GROUP BY lomba, status").all();
  const pk = db.prepare('SELECT lomba FROM pangkalan').all();
  return { now: now(), cfg, interval: store.get('like_interval_menit'), cooldown: igCooldown > now() ? igCooldown : 0, lomba: LOMBA.map((l) => ({ slug: l.slug, nama: l.nama, singkat: l.singkat, ikon: l.ikon, cbt: !!l.cbt, kategori: l.kategori, min_like: l.min_like, engagement: !!l.engagement, verifikasi: l.verifikasi || [],
    ikut: pk.filter((r) => String(r.lomba || '').split(',').includes(l.slug)).length, adm: admStat(l.slug), status: Object.fromEntries(stat.filter((x) => x.lomba === l.slug).map((x) => [x.status, x.n])) })) };
});
A('PUT', '/lomba/:slug', (req, res, { body, params }) => {
  const l = LOMBA_MAP.get(params.slug); if (!l || l.cbt) err(404, 'Cabang tidak ditemukan.');
  const cfg = cfgAll(); const c = cfg[l.slug];
  if ('buka' in body) c.buka = body.buka ? Number(body.buka) : null;
  if ('tutup' in body) c.tutup = body.tutup ? Number(body.tutup) : null;
  if ('min_like' in body) c.min_like = body.min_like === '' || body.min_like == null ? null : Math.max(0, Number(body.min_like) || 0);
  if ('auto_cek' in body) c.auto_cek = !!body.auto_cek;
  if ('kunci' in body) c.kunci = !!body.kunci;
  if (c.buka && c.tutup && c.tutup <= c.buka) err(400, 'Batas tutup harus setelah waktu buka.');
  store.set('lomba_cfg', cfg); store.log(null, 'lomba-cfg', l.slug); pushLayar();
  return { cfg };
});
A('PUT', '/like-interval', (req, res, { body }) => { store.set('like_interval_menit', Math.max(2, Math.min(180, Number(body.menit) || 10))); return { menit: store.get('like_interval_menit') }; });

A('GET', '/karya', (req, res, { query }) => {
  const slug = query.get('lomba'); const l = LOMBA_MAP.get(slug); if (!l || l.cbt) err(400, 'Pilih cabang lomba.');
  const rows = db.prepare('SELECT z.*, k.nama AS pangkalan, k.gudep, k.asal, k.kontak, k.lomba AS ikut FROM karya z JOIN pangkalan k ON k.id = z.pangkalan_id WHERE z.lomba = ? ORDER BY k.nama, z.kategori').all(slug)
    .map((r) => ({ ...karyaRow(r), pangkalan: r.pangkalan, gudep: r.gudep, asal: r.asal, kontak: r.kontak, adm: admRingkas({ lomba: r.ikut }, berkasPk(r.pangkalan_id)) }));
  const ada = new Set(rows.map((r) => r.pangkalan_id + ':' + r.kategori));
  const belum = [];
  for (const k of db.prepare('SELECT id, nama, gudep, kontak, lomba FROM pangkalan ORDER BY nama').all()) if (lombaDari(k).includes(slug)) for (const kat of l.kategori) if (!ada.has(k.id + ':' + kat)) belum.push({ pangkalan_id: k.id, pangkalan: k.nama, gudep: k.gudep, kontak: k.kontak, kategori: kat });
  return { now: now(), cfg: cfgOf(slug), jendela: jendela(slug), rows, belum, cooldown: igCooldown > now() ? igCooldown : 0 };
});
A('GET', '/karya/:id/riwayat', (req, res, { params }) => ({ rows: db.prepare('SELECT t, jumlah, sumber FROM like_log WHERE karya_id = ? ORDER BY id DESC LIMIT 200').all(params.id).reverse() }));
A('PUT', '/karya/:id', (req, res, { body, params }) => {
  const r = db.prepare('SELECT * FROM karya WHERE id = ?').get(params.id); if (!r) err(404, 'Karya tidak ditemukan.');
  if ('status' in body) { if (!KARYA_STATUS.includes(body.status)) err(400, 'Status tidak valid.'); db.prepare('UPDATE karya SET status = ?, diubah = ? WHERE id = ?').run(body.status, now(), r.id); }
  if ('catatan' in body) db.prepare('UPDATE karya SET catatan = ? WHERE id = ?').run(String(body.catatan || '').slice(0, 1000), r.id);
  if ('cek' in body) db.prepare('UPDATE karya SET cek = ? WHERE id = ?').run(JSON.stringify((Array.isArray(body.cek) ? body.cek : []).slice(0, 20).map((x) => !!x)), r.id);
  if ('likes' in body && body.likes !== '' && body.likes !== null) { const n = Math.max(0, Math.round(Number(body.likes))); if (Number.isNaN(n)) err(400, 'Jumlah like tidak valid.'); simpanLike(r.id, { likes: n }, 'manual'); }
  store.log(null, 'karya-ubah', `${r.id}: ${Object.keys(body).join(',')}`);
  pushLayar();
  return karyaRow(db.prepare('SELECT * FROM karya WHERE id = ?').get(r.id));
});
A('POST', '/karya/:id/cek-like', async (req, res, { params }) => {
  const r = await cekLikeKarya(Number(params.id));
  return { hasil: r, karya: karyaRow(db.prepare('SELECT * FROM karya WHERE id = ?').get(params.id)) };
});
A('POST', '/lomba/:slug/cek-like', (req, res, { params }) => {
  const ids = db.prepare("SELECT id FROM karya WHERE lomba = ? AND ig <> '' AND status <> 'draf'").all(params.slug).map((r) => r.id);
  igCooldown = 0; igGagalBeruntun = 0;
  for (const id of ids) if (!antreanLike.includes(id)) antreanLike.push(id);
  jalankanAntrean();
  return { antrean: ids.length };
});
A('DELETE', '/karya/:id', (req, res, { params }) => { db.prepare('DELETE FROM karya WHERE id = ?').run(params.id); store.log(null, 'karya-hapus', params.id); pushLayar(); return { ok: true }; });

// --- Layar peringkat langsung (final Lantara di lokasi)
// Skor diambil dari "potret" yang diperbarui tiap layar_jeda detik dan dibekukan pada layar_beku menit terakhir,
// supaya peserta tidak bisa menguji benar-salah jawabannya dengan melihat skor di layar. Progres (soal dijawab) tetap langsung.
let potret = null; // { t, rk }
function peringkatPayload(st) {
  const t = now(); const fase = exam.phase(null); const w = exam.window(); const n = exam.soal().list.length;
  const jeda = Math.max(0, Number(store.get('layar_jeda')) || 0) * 1000; const bekuMs = Math.max(0, Number(store.get('layar_beku')) || 0) * 60000;
  const mulai = w.mulai || 0; const berakhir = w.berakhir || 0;
  const beku = !!(mulai && bekuMs && t >= berakhir - bekuMs);
  const jalan = !!(mulai && t >= mulai);
  if (!jalan) potret = null;
  else if (!potret || potret.mulai !== mulai || (!beku && t - potret.t >= jeda)) potret = { t, mulai, rk: exam.rekap() };
  const rk = potret ? potret.rk : exam.rekap();
  const live = new Map(db.prepare('SELECT peserta_id, dijawab, status, keluar_tab FROM sesi').all().map((r) => [r.peserta_id, r]));
  const tab = !!store.get('layar_tab');
  const ind = [];
  for (const p of rk.pangkalan) for (const x of p.peserta) {
    const l = live.get(x.id); if (x.skor === null && !(l && ['mengerjakan', 'selesai'].includes(l.status))) continue;
    ind.push({ id: x.id, nama: x.nama, pangkalan: p.nama, skor: x.skor ?? 0, benar: x.benar ?? 0, dijawab: l?.dijawab || 0, selesai: l?.status === 'selesai', top: !!x.top, tab: tab ? (l?.keluar_tab || 0) : 0, durasi: x.durasi });
  }
  ind.sort((a, b) => b.skor - a.skor || b.benar - a.benar || (a.durasi ?? 9e15) - (b.durasi ?? 9e15) || a.nama.localeCompare(b.nama));
  let prevS = null, prevR = 0; ind.forEach((x, i) => { if (x.skor !== prevS) { prevR = i + 1; prevS = x.skor; } x.peringkat = prevR; delete x.durasi; });
  // progres pangkalan selalu langsung
  const prog = new Map();
  for (const r of db.prepare('SELECT p.pangkalan_id, s.status FROM peserta p LEFT JOIN sesi s ON s.peserta_id = p.id').all()) {
    const o = prog.get(r.pangkalan_id) || { terdaftar: 0, mengerjakan: 0, selesai: 0 }; o.terdaftar++;
    if (r.status === 'mengerjakan') o.mengerjakan++; if (r.status === 'selesai') o.selesai++; prog.set(r.pangkalan_id, o);
  }
  const pk = rk.pangkalan.filter((p) => p.terdaftar > 0).map((p) => ({ id: p.id, peringkat: p.peringkat, nama: p.nama, gudep: p.gudep, total: p.total, dihitung: p.peserta.filter((x) => x.top).length, tertinggi: p.tertinggi, ...(prog.get(p.id) || { terdaftar: 0, mengerjakan: 0, selesai: 0 }) }));
  let tot = 0, dj = 0; for (const l of live.values()) if (['mengerjakan', 'selesai'].includes(l.status)) { tot++; dj += l.dijawab || 0; }
  return { fase, mulai: w.mulai, berakhir: w.berakhir, lobi: w.lobi, durasi: st.durasi, modeUjian: st.mode, jumlahSoal: n, maks: rk.maks, topN: rk.topN,
    individu: ind.slice(0, 60), jumlahIndividu: ind.length, pangkalan: pk, jeda: jeda / 1000, beku, bekuMenit: bekuMs / 60000, potretT: potret?.t || null,
    berikut: potret && !beku && jeda ? potret.t + jeda : null, progres: { peserta: tot, dijawab: dj, selesai: ind.filter((x) => x.selesai).length } };
}

// --- Layar pengumuman: akumulasi pangkalan dibuka satu per satu dari peringkat terbawah
function pengumumanPayload(st) {
  const rk = exam.rekap(); const reveal = Number(store.get('layar_reveal')) || 0;
  const pool = rk.pangkalan.filter((p) => p.mengerjakan > 0); const N = pool.length;
  const dibuka = reveal < 0 ? N : Math.min(N, reveal);
  const daftar = pool.map((p, i) => (i >= N - dibuka
    ? { id: p.id, peringkat: p.peringkat, nama: p.nama, gudep: p.gudep, total: p.total, tertinggi: p.tertinggi, rata: p.rata_top, terdaftar: p.terdaftar,
      anggota: p.peserta.filter((x) => x.skor !== null).map((x) => ({ nama: x.nama, skor: x.skor, benar: x.benar, top: x.top })) }
    : { id: 'x' + p.peringkat, peringkat: p.peringkat, tertutup: true }));
  return { fase: exam.phase(null), modeUjian: st.mode, jumlahSoal: exam.soal().list.length, maks: rk.maks, topN: rk.topN, jumlah: N, dibuka, rincian: !!store.get('layar_rincian'), daftar };
}

// --- Layar besar: penyisihan, final, like
function layarPayload() {
  const st = store.settings(); const mode = store.get('layar_mode') || 'final'; const base = { mode, now: now(), judul: st.judul, penyelenggara: st.penyelenggara };
  if (mode === 'final') return { ...base, final: finalPublic() };
  if (mode === 'penyisihan') {
    const fase = exam.phase(null); const w = exam.window(); const n = exam.soal().list.length;
    const rows = db.prepare('SELECT p.pangkalan_id, s.status, s.masuk, s.terakhir, s.dijawab, s.setuju, s.cara FROM peserta p LEFT JOIN sesi s ON s.peserta_id = p.id').all();
    const c = { terdaftar: rows.length, masuk: 0, daring: 0, mengerjakan: 0, selesai: 0, tidak: 0 }; const per = new Map();
    for (const r of rows) {
      const i = statusInfo(r, fase, n); const o = per.get(r.pangkalan_id) || { terdaftar: 0, masuk: 0, mengerjakan: 0, selesai: 0 };
      o.terdaftar++; c.masuk += r.masuk ? 1 : 0; c.daring += r.terakhir && now() - r.terakhir < 45000 ? 1 : 0;
      if (['mengerjakan', 'terjawab', 'terputus'].includes(i.k)) { c.mengerjakan++; o.mengerjakan++; } if (i.k === 'selesai') { c.selesai++; o.selesai++; } if (i.k === 'tidak') c.tidak++;
      if (r.masuk) o.masuk++; per.set(r.pangkalan_id, o);
    }
    const rk = exam.rekap(); const reveal = Number(store.get('layar_reveal')) || 0; const K = Math.max(st.jumlah_finalis + 2, 7);
    const pool = rk.pangkalan.filter((p) => p.mengerjakan > 0).slice(0, K);
    const tampil = pool.map((p, i) => ({ peringkat: p.peringkat, nama: p.nama, gudep: p.gudep, total: p.total, finalis: p.finalis, terbuka: reveal < 0 || i >= pool.length - reveal }));
    return { ...base, fase, mulai: w.mulai, berakhir: w.berakhir, lobi: w.lobi, durasi: st.durasi, modeUjian: st.mode, jumlahSoal: n, topN: st.top_n, finalis: st.jumlah_finalis, reveal, hitung: c,
      pangkalan: rk.pangkalan.map((p) => ({ nama: p.nama, ...(per.get(p.id) || { terdaftar: 0, masuk: 0, mengerjakan: 0, selesai: 0 }) })).filter((p) => p.terdaftar).sort((a, b) => b.selesai - a.selesai || b.mengerjakan - a.mengerjakan || a.nama.localeCompare(b.nama)),
      peringkat: tampil, nilaiDibuka: tampil.filter((x) => x.terbuka).length };
  }
  if (mode === 'peringkat') return { ...base, ...peringkatPayload(st) };
  if (mode === 'pengumuman') return { ...base, ...pengumumanPayload(st) };
  // like
  const slug = LOMBA_MAP.has(store.get('layar_lomba')) ? store.get('layar_lomba') : 'poster'; const l = LOMBA_MAP.get(slug); const c = cfgOf(slug);
  const rows = db.prepare("SELECT z.id, z.kategori, z.judul, z.likes, z.likes_at, z.status, k.nama AS pangkalan FROM karya z JOIN pangkalan k ON k.id = z.pangkalan_id WHERE z.lomba = ? AND z.status <> 'draf' AND z.ig <> ''").all(slug);
  rows.sort((a, b) => (b.likes ?? -1) - (a.likes ?? -1) || a.pangkalan.localeCompare(b.pangkalan));
  return { ...base, lomba: { slug, nama: l.nama, ikon: l.ikon, kategori: l.kategori, min_like: c.min_like, tutup: c.tutup, kategoriLabel: KATEGORI_LABEL },
    daftar: rows.map((r, i) => ({ no: i + 1, pangkalan: r.pangkalan, kategori: r.kategori, judul: r.judul, likes: r.likes, status: r.status, lolos: c.min_like ? (r.likes ?? 0) >= c.min_like : null })),
    lomba_semua: LOMBA.filter((x) => !x.cbt).map((x) => ({ slug: x.slug, singkat: x.singkat })) };
}
let layarTimer = null;
function pushLayar() { if (layarTimer) return; layarTimer = setTimeout(() => { layarTimer = null; broadcast('layar', 'state', layarPayload); }, 250); }
route('GET', '/api/layar', () => layarPayload());
route('GET', '/api/layar/stream', (req, res) => { const c = sseOpen(req, res, 'layar'); sseSend(c, 'state', layarPayload()); });
setInterval(() => { try { if ([...sse].some((c) => c.channel === 'layar') && (store.get('layar_mode') || 'final') !== 'final') broadcast('layar', 'state', layarPayload); } catch (e) { console.error(e.message); } }, 2000).unref();
const layarCfg = () => ({ mode: store.get('layar_mode'), reveal: store.get('layar_reveal'), lomba: store.get('layar_lomba'), jeda: store.get('layar_jeda'), beku: store.get('layar_beku'), tab: !!store.get('layar_tab'), rincian: !!store.get('layar_rincian'), fase: exam.phase(null), jumlahPangkalan: exam.rekap().pangkalan.filter((p) => p.mengerjakan > 0).length });
A('GET', '/layar', () => layarCfg());
A('PUT', '/layar', (req, res, { body }) => {
  if ('mode' in body) { const m = ['final', 'penyisihan', 'like', 'peringkat', 'pengumuman'].includes(body.mode) ? body.mode : 'final'; if (m === 'pengumuman' && store.get('layar_mode') !== 'pengumuman') { store.set('layar_reveal', 0); store.set('layar_rincian', false); } store.set('layar_mode', m); }
  if ('jeda' in body) { store.set('layar_jeda', Math.max(0, Math.min(900, Math.round(Number(body.jeda) || 0)))); potret = null; }
  if ('beku' in body) store.set('layar_beku', Math.max(0, Math.min(60, Math.round(Number(body.beku) || 0))));
  if ('tab' in body) store.set('layar_tab', !!body.tab);
  if ('rincian' in body) store.set('layar_rincian', !!body.rincian);
  if ('reveal' in body) store.set('layar_reveal', Math.max(-1, Math.min(999, Number(body.reveal) || 0)));
  if ('lomba' in body && LOMBA_MAP.has(body.lomba)) store.set('layar_lomba', body.lomba);
  store.log(null, 'layar', JSON.stringify(body).slice(0, 200)); pushLayar();
  return layarCfg();
});

// ---------- Server ----------
const SEC_HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; script-src 'self'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'",
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

const server = http.createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SEC_HEADERS)) res.setHeader(k, v);
  let url;
  try { url = new URL(req.url, 'http://x'); } catch { res.writeHead(400); return res.end(); }
  const pathname = decodeURIComponent(url.pathname).replace(/\/+$/, '') || '/';
  try {
    if (pathname.startsWith('/api/')) {
      const r = routes.find((x) => x.method === req.method && x.re.test(pathname));
      if (!r) err(404, 'Tidak ditemukan');
      if (req.method !== 'GET' && req.method !== 'HEAD' && !r.raw) {
        // permintaan tanpa isi (mis. DELETE) tidak wajib membawa Content-Type; yang membawa isi harus JSON
        const adaIsi = req.method !== 'DELETE' || Number(req.headers['content-length'] || 0) > 0 || !!req.headers['transfer-encoding'];
        const ct = req.headers['content-type'] || '';
        if (adaIsi && !ct.includes('application/json')) err(415, 'Gunakan JSON');
      }
      const m = pathname.match(r.re); const params = {}; r.keys.forEach((k, i) => (params[k] = m[i + 1]));
      let body = {}; let raw = null;
      if (r.raw) { if (!['POST', 'PUT'].includes(req.method)) err(405, 'Metode tidak didukung'); raw = () => readRaw(req, r.raw); }
      else if (req.method === 'POST' || req.method === 'PUT') body = await readBody(req, pathname.includes('impor') || pathname.includes('konten') ? 8 << 20 : 256 << 10);
      const out = await r.handler(req, res, { params, body, raw, query: url.searchParams });
      if (out !== undefined && !res.headersSent) send(req, res, 200, out);
      return;
    }
    if ((req.method === 'GET' || req.method === 'HEAD') && serveStatic(req, res, pathname, url.searchParams)) return;
    res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<meta charset="utf-8"><title>Tidak ditemukan</title><body style="font-family:sans-serif;padding:40px">Halaman tidak ditemukan. <a href="/">Kembali ke beranda</a>');
  } catch (e) {
    const status = e.status || 500;
    if (status === 500) console.error(new Date().toISOString(), req.method, pathname, e);
    if (!res.headersSent) send(req, res, status, { error: status === 500 ? 'Terjadi kesalahan pada server. Coba lagi sebentar.' : e.message });
    else res.end();
  }
});
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.requestTimeout = 10 * 60000; // unggahan audio babak final bisa besar

// Tutup otomatis sesi yang lewat waktu + cadangan berkala saat ujian berjalan
setInterval(() => { try { const n = exam.sweep(); if (n) console.log(`  Auto-submit ${n} sesi`); } catch (e) { console.error(e); } }, 2000).unref();
let lastBackup = 0;
setInterval(() => {
  try {
    const berjalan = db.prepare("SELECT COUNT(*) AS n FROM sesi WHERE status = 'mengerjakan'").get().n;
    if (berjalan && now() - lastBackup > 5 * 60000) { store.backup('berkala'); lastBackup = now(); }
  } catch (e) { console.error('Cadangan gagal', e.message); }
}, 30000).unref();

function shutdown() { console.log('\n  Menutup server…'); server.close(); try { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); db.close(); } catch {} process.exit(0); }
process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown);

server.listen(PORT, HOST, () => {
  const nets = Object.values(os.networkInterfaces()).flat().filter((n) => n && n.family === 'IPv4' && !n.internal).map((n) => n.address);
  console.log(`\n  Laga Nalar Lantara siap`);
  console.log(`  Peserta : http://localhost:${PORT}/`);
  console.log(`  Panitia : http://localhost:${PORT}/panitia`);
  console.log(`  Layar   : http://localhost:${PORT}/layar`);
  for (const ip of nets) console.log(`  Jaringan: http://${ip}:${PORT}/`);
  console.log('');
});
export { server, store, exam, DEFAULTS };
