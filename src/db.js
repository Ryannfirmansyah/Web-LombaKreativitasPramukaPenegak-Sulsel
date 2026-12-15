// Lapisan data: SQLite bawaan Node (node:sqlite), mode WAL agar baca-tulis serentak tetap cepat.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { hashPassword, randomWords, now, randomPin } from './util.js';
import { defaultCfg } from './lomba.js';

export const DEFAULTS = {
  judul: 'Laga Nalar Lantara',
  subjudul: 'Babak Final · Ujian CBT di Lokasi',
  penyelenggara: 'LKPT 2026 · Racana Putra Putri Hasanuddin',
  mode: 'resmi', // resmi | simulasi
  mulai: null, // epoch ms, waktu buka serentak
  durasi: 60, // menit
  lobi_menit: 60, // peserta boleh masuk ruang tunggu sekian menit sebelum mulai
  tenggang_detik: 20, // toleransi jaringan untuk kiriman terakhir setelah waktu habis
  acak_soal: true,
  acak_opsi: true,
  tampilkan_nilai: false,
  bobot: { Mudah: 1, Sedang: 1, Sulit: 1 },
  top_n: 8,
  jumlah_finalis: 5,
  min_peserta: 8,
  maks_peserta: 12,
  pengumuman: '',
  kontak: 'Sekretariat LKPT 2026 · Instagram @pramukaunhas',
  alamat_publik: '', // alamat situs yang dicetak di kartu peserta, mis. https://lantara.pramukaunhas.id
  final_konten: null,
  final_state: null,
  lomba_cfg: null, // konfigurasi per cabang (buka/tutup pengumpulan, min like, cek otomatis)
  layar_mode: 'final', // final | penyisihan | like | peringkat | pengumuman
  layar_reveal: 0, // jumlah peringkat teratas yang sudah diungkap di layar (0 = sembunyikan)
  layar_lomba: 'poster', // cabang yang ditampilkan pada layar like
  layar_jeda: 180, // detik: selang pembaruan skor di layar peringkat (0 = langsung). Mencegah peserta menguji jawaban lewat layar.
  layar_beku: 10, // menit terakhir ujian: papan skor dibekukan sampai pengumuman (0 = tidak dibekukan)
  layar_tab: true, // tampilkan jumlah keluar aplikasi tiap peserta di layar peringkat
  layar_rincian: false, // layar pengumuman: tampilkan rincian Top-N tiap pangkalan
  like_interval_menit: 10, // selang cek like otomatis per postingan
  berkas_final_tutup: 1797523140000, // batas unggah berkas babak final: 17 Des 2026 23.59 WITA
};
export const HIDDEN = /^(final_|lomba_cfg$|layar_|berkas_final_)/;

export function openDb(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const file = path.join(dataDir, 'lantara.db');
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA busy_timeout = 5000;
    PRAGMA foreign_keys = ON;
    PRAGMA temp_store = MEMORY;
    PRAGMA cache_size = -16000;

    CREATE TABLE IF NOT EXISTS pengaturan (k TEXT PRIMARY KEY, v TEXT);

    CREATE TABLE IF NOT EXISTS pangkalan (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nama TEXT NOT NULL,
      gudep TEXT DEFAULT '',
      asal TEXT DEFAULT '',
      pembina TEXT DEFAULT '',
      kontak TEXT DEFAULT '',
      pakta INTEGER DEFAULT 0,
      catatan TEXT DEFAULT '',
      dibuat INTEGER
    );

    CREATE TABLE IF NOT EXISTS peserta (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pangkalan_id INTEGER NOT NULL REFERENCES pangkalan(id) ON DELETE CASCADE,
      nama TEXT NOT NULL,
      kode TEXT NOT NULL UNIQUE,
      pin TEXT NOT NULL,
      ver INTEGER DEFAULT 0,
      tambahan INTEGER DEFAULT 0,
      dibuat INTEGER
    );
    CREATE INDEX IF NOT EXISTS ix_peserta_pk ON peserta(pangkalan_id);

    CREATE TABLE IF NOT EXISTS soal (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      paket TEXT NOT NULL DEFAULT 'resmi',
      no INTEGER,
      kategori TEXT,
      tingkat TEXT,
      teks TEXT NOT NULL,
      bacaan TEXT DEFAULT '',
      opsi TEXT NOT NULL,
      kunci INTEGER NOT NULL,
      aktif INTEGER DEFAULT 1,
      diubah INTEGER
    );
    CREATE INDEX IF NOT EXISTS ix_soal_paket ON soal(paket, aktif, no);

    CREATE TABLE IF NOT EXISTS sesi (
      peserta_id INTEGER PRIMARY KEY REFERENCES peserta(id) ON DELETE CASCADE,
      status TEXT DEFAULT 'menunggu',
      setuju INTEGER,
      masuk INTEGER,
      mulai INTEGER,
      selesai INTEGER,
      cara TEXT,
      urutan TEXT,
      jawaban TEXT DEFAULT '{}',
      ragu TEXT DEFAULT '[]',
      dijawab INTEGER DEFAULT 0,
      seq INTEGER DEFAULT 0,
      skor REAL,
      benar INTEGER,
      salah INTEGER,
      kosong INTEGER,
      keluar_tab INTEGER DEFAULT 0,
      terakhir INTEGER,
      ip TEXT,
      ua TEXT
    );
    CREATE INDEX IF NOT EXISTS ix_sesi_status ON sesi(status);

    CREATE TABLE IF NOT EXISTS log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      t INTEGER, peserta_id INTEGER, jenis TEXT, detail TEXT
    );

    CREATE TABLE IF NOT EXISTS karya (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pangkalan_id INTEGER NOT NULL REFERENCES pangkalan(id) ON DELETE CASCADE,
      lomba TEXT NOT NULL,
      kategori TEXT NOT NULL DEFAULT 'tim',
      judul TEXT DEFAULT '',
      data TEXT DEFAULT '{}',
      ig TEXT DEFAULT '',
      status TEXT DEFAULT 'draf',
      catatan TEXT DEFAULT '',
      cek TEXT DEFAULT '[]',
      likes INTEGER,
      komentar INTEGER,
      likes_at INTEGER,
      likes_sumber TEXT,
      likes_galat TEXT,
      galat_n INTEGER DEFAULT 0,
      cek_at INTEGER,
      dikirim INTEGER,
      diubah INTEGER,
      UNIQUE(pangkalan_id, lomba, kategori)
    );
    CREATE INDEX IF NOT EXISTS ix_karya_lomba ON karya(lomba, status);

    CREATE TABLE IF NOT EXISTS like_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      karya_id INTEGER NOT NULL REFERENCES karya(id) ON DELETE CASCADE,
      t INTEGER, jumlah INTEGER, sumber TEXT
    );
    CREATE INDEX IF NOT EXISTS ix_likelog ON like_log(karya_id, t);

    CREATE TABLE IF NOT EXISTS berkas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pangkalan_id INTEGER NOT NULL REFERENCES pangkalan(id) ON DELETE CASCADE,
      lomba TEXT NOT NULL,
      jenis TEXT NOT NULL,
      nama_asli TEXT DEFAULT '',
      file TEXT NOT NULL,
      mime TEXT,
      ukuran INTEGER,
      status TEXT DEFAULT 'menunggu',
      catatan TEXT DEFAULT '',
      diunggah INTEGER,
      diperiksa INTEGER,
      UNIQUE(pangkalan_id, lomba, jenis)
    );
    CREATE INDEX IF NOT EXISTS ix_berkas_lomba ON berkas(lomba, status);
  `);
  migrate(db);
  return db;
}

// Migrasi ringan (tidak merusak data lama): kolom akun pangkalan & cabang yang diikuti.
function migrate(db) {
  const cols = new Set(db.prepare('PRAGMA table_info(pangkalan)').all().map((c) => c.name));
  const add = (n, def) => { if (!cols.has(n)) db.exec(`ALTER TABLE pangkalan ADD COLUMN ${n} ${def}`); };
  add('kode', 'TEXT'); add('pin', 'TEXT'); add('ver', 'INTEGER DEFAULT 0'); add('lomba', "TEXT DEFAULT ''"); add('lomba_diatur', 'INTEGER DEFAULT 0');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS ux_pangkalan_kode ON pangkalan(kode)');
  const rows = db.prepare('SELECT id, kode, pin FROM pangkalan WHERE kode IS NULL OR pin IS NULL').all();
  const up = db.prepare('UPDATE pangkalan SET kode = COALESCE(kode, ?), pin = COALESCE(pin, ?) WHERE id = ?');
  for (const r of rows) up.run('PK' + String(r.id).padStart(3, '0'), randomPin(6), r.id);
  // Catatan: pangkalan lama yang belum pernah diatur cabangnya (lomba_diatur = 0) dan sudah punya peserta CBT
  // dianggap mengikuti Lantara sekali saja; setelah itu panitia yang menentukan secara eksplisit.
  db.exec("UPDATE pangkalan SET lomba = 'lantara', lomba_diatur = 1 WHERE lomba_diatur = 0 AND (lomba IS NULL OR lomba = '') AND EXISTS (SELECT 1 FROM peserta p WHERE p.pangkalan_id = pangkalan.id)");
  db.exec("UPDATE pangkalan SET lomba_diatur = 1 WHERE lomba_diatur = 0");
}

export class Store {
  constructor(db, dataDir) {
    this.db = db; this.dataDir = dataDir; this.cache = new Map();
    const q = (sql) => db.prepare(sql);
    this.q = {
      getSet: q('SELECT v FROM pengaturan WHERE k = ?'),
      putSet: q('INSERT INTO pengaturan(k, v) VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v'),
      log: q('INSERT INTO log(t, peserta_id, jenis, detail) VALUES(?, ?, ?, ?)'),
    };
    this.ensureSecrets();
    if (!this.get('lomba_cfg')) this.set('lomba_cfg', defaultCfg());
  }
  get(k) {
    if (this.cache.has(k)) return this.cache.get(k);
    const r = this.q.getSet.get(k);
    const v = r ? JSON.parse(r.v) : structuredClone(DEFAULTS[k] ?? null);
    this.cache.set(k, v);
    return v;
  }
  set(k, v) { this.q.putSet.run(k, JSON.stringify(v)); this.cache.set(k, v); }
  settings() {
    const o = {};
    for (const k of Object.keys(DEFAULTS)) if (!HIDDEN.test(k)) o[k] = this.get(k);
    return o;
  }
  log(pid, jenis, detail = '') { this.q.log.run(now(), pid ?? null, jenis, typeof detail === 'string' ? detail : JSON.stringify(detail)); }

  ensureSecrets() {
    if (!this.get('secret')) this.set('secret', crypto.randomBytes(32).toString('hex'));
    if (!this.get('paket_key')) this.set('paket_key', crypto.randomBytes(32).toString('base64'));
    if (!this.get('admin_hash')) {
      const pw = process.env.ADMIN_PASSWORD || randomWords();
      this.set('admin_hash', hashPassword(pw));
      const f = path.join(this.dataDir, 'KATA-SANDI-PANITIA.txt');
      fs.writeFileSync(f, `Kata sandi panel panitia Laga Nalar Lantara:\n\n    ${pw}\n\nGanti segera di menu Pengaturan setelah masuk, lalu hapus berkas ini.\n`);
      console.log(`\n  Kata sandi panitia awal: ${pw}\n  (disimpan juga di ${f})\n`);
    }
  }

  seedSoal(file, paket) {
    const n = this.db.prepare('SELECT COUNT(*) AS n FROM soal WHERE paket = ?').get(paket).n;
    if (n > 0 || !fs.existsSync(file)) return 0;
    const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
    const ins = this.db.prepare('INSERT INTO soal(paket, no, kategori, tingkat, teks, bacaan, opsi, kunci, aktif, diubah) VALUES(?,?,?,?,?,?,?,?,1,?)');
    this.tx(() => { for (const r of rows) ins.run(paket, r.no, r.kategori, r.tingkat, r.teks, r.bacaan || '', JSON.stringify(r.opsi), r.kunci, now()); });
    return rows.length;
  }

  tx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  backup(label = 'otomatis') {
    const dir = path.join(this.dataDir, 'cadangan');
    fs.mkdirSync(dir, { recursive: true });
    const d = new Date(); const pad = (x) => String(x).padStart(2, '0');
    const name = `lantara-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}-${label}.db`;
    let file = name; for (let i = 2; fs.existsSync(path.join(dir, file)); i++) file = name.replace(/\.db$/, `-${i}.db`);
    const target = path.join(dir, file).replace(/'/g, "''");
    this.db.exec(`VACUUM INTO '${target}'`);
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.db')).sort();
    while (files.length > 30) fs.rmSync(path.join(dir, files.shift()));
    return file;
  }
}
