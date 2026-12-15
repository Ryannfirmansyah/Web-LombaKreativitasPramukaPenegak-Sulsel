// Menyiapkan web untuk pemakaian RESMI (sekali jalan, server dimatikan dulu):
//  - menghapus pangkalan uji coba (nama berawalan DEMO / SIMULASI) beserta peserta, sesi, karya, berkas
//  - bila tidak ada pangkalan lain: penomoran kode diulang dari PK001 / LN00101 dan log uji coba dibersihkan
//  - mode ujian RESMI, durasi 60 menit, jadwal ujian dikosongkan (diatur panitia setelah jam dari Giatops pasti)
//  - jendela unggah karya semua cabang non-CBT: 16 Nov 2026 00.00 – 2 Des 2026 23.59 WITA
//  - alamat situs pada kartu login: https://lkptunhas.com
// Pakai: DATA_DIR=/opt/lantara/data node scripts/siapkan-resmi.js
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openDb } from '../src/db.js';
import { LOMBA, defaultCfg } from '../src/lomba.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const ALAMAT = process.env.ALAMAT || 'https://lkptunhas.com';
const BUKA = Date.UTC(2026, 10, 15, 16, 0, 0);     // 16 Nov 2026 00.00 WITA
const TUTUP = Date.UTC(2026, 11, 2, 15, 59, 59);   // 2 Des 2026 23.59.59 WITA

const db = openDb(DATA);
db.exec('PRAGMA foreign_keys = ON');
const get = (k) => { const r = db.prepare('SELECT v FROM pengaturan WHERE k = ?').get(k); return r ? JSON.parse(r.v) : null; };
const put = (k, v) => db.prepare('INSERT INTO pengaturan(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, JSON.stringify(v));
const BERKAS_DIR = path.join(DATA, 'berkas');

const uji = db.prepare("SELECT id, kode, nama FROM pangkalan WHERE nama LIKE 'DEMO%' OR nama LIKE 'SIMULASI%' ORDER BY id").all();
const files = [];
db.exec('BEGIN');
try {
  for (const p of uji) {
    for (const r of db.prepare('SELECT file FROM berkas WHERE pangkalan_id = ?').all(p.id)) files.push(r.file);
    db.prepare('DELETE FROM sesi WHERE peserta_id IN (SELECT id FROM peserta WHERE pangkalan_id = ?)').run(p.id);
    db.prepare('DELETE FROM pangkalan WHERE id = ?').run(p.id);
  }
  const sisa = db.prepare('SELECT COUNT(*) AS n FROM pangkalan').get().n;
  if (sisa === 0) {
    for (const t of ['sesi', 'like_log', 'karya', 'berkas', 'peserta', 'log']) db.prepare(`DELETE FROM ${t}`).run();
    db.prepare("DELETE FROM sqlite_sequence WHERE name IN ('like_log','karya','berkas','peserta','pangkalan','log')").run();
  }
  put('mode', 'resmi');
  put('mulai', null);
  put('durasi', 60);
  put('pengumuman', '');
  put('alamat_publik', ALAMAT);
  put('paket_key', crypto.randomBytes(32).toString('base64'));
  const cfg = { ...defaultCfg(), ...(get('lomba_cfg') || {}) };
  for (const l of LOMBA) if (!l.cbt) cfg[l.slug] = { ...defaultCfg()[l.slug], ...(cfg[l.slug] || {}), buka: BUKA, tutup: TUTUP };
  put('lomba_cfg', cfg);
  db.prepare('INSERT INTO log(t, peserta_id, jenis, detail) VALUES(?, NULL, ?, ?)').run(Date.now(), 'siapkan-resmi', `hapus ${uji.length} pangkalan uji coba; mode resmi`);
  db.exec('COMMIT');
} catch (e) { db.exec('ROLLBACK'); throw e; }
for (const f of files) { try { fs.rmSync(path.join(BERKAS_DIR, path.basename(f)), { force: true }); } catch {} }
db.exec('PRAGMA wal_checkpoint(TRUNCATE)');

const n = (t) => db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
const fmt = (t) => new Date(t).toLocaleString('id-ID', { timeZone: 'Asia/Makassar', dateStyle: 'long', timeStyle: 'short' });
console.log('\n  WEB SIAP DIPAKAI RESMI');
console.log(`  Pangkalan uji coba dihapus : ${uji.length} (${uji.map((p) => p.kode).join(', ') || '-'})`);
console.log(`  Sisa pangkalan / peserta   : ${n('pangkalan')} / ${n('peserta')}`);
console.log(`  Mode ujian Lantara         : ${get('mode')} · durasi ${get('durasi')} menit · jadwal ${get('mulai') ? fmt(get('mulai')) : 'belum diatur'}`);
console.log(`  Bank soal resmi / latihan  : ${db.prepare("SELECT COUNT(*) n FROM soal WHERE paket='resmi' AND aktif=1").get().n} / ${db.prepare("SELECT COUNT(*) n FROM soal WHERE paket='simulasi' AND aktif=1").get().n}`);
console.log(`  Unggah karya (semua cabang): ${fmt(BUKA)} – ${fmt(TUTUP)} WITA`);
console.log(`  Alamat situs di kartu login: ${get('alamat_publik')}\n`);
