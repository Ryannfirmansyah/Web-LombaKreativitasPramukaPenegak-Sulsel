// Logika ujian: paket soal terenkripsi, urutan acak per peserta, penilaian, finalisasi, rekap Top-N.
import crypto from 'node:crypto';
import { now, rng, shuffle } from './util.js';

const KAT_ORDER = ['Kepramukaan', 'Budaya & Sejarah Sulsel', 'Literasi & Wawasan Kebangsaan', 'Penalaran Logika & Umum'];
const katRank = (k) => { const i = KAT_ORDER.indexOf(k); return i < 0 ? 99 : i; };

// Status tunggal peserta (dipakai pantauan, daftar pangkalan, layar). Selalu dihitung dari data terbaru.
export function statusInfo(r, fase, jumlahSoal, t = now()) {
  const daring = !!r.terakhir && t - r.terakhir < 45000;
  const n = jumlahSoal || 0;
  if (r.status === 'selesai') {
    const d = { manual: 'Dikirim sendiri', otomatis: 'Waktu habis (dikirim otomatis)', panitia: 'Diselesaikan panitia' }[r.cara] || 'Selesai';
    return { k: 'selesai', l: 'Selesai', d: `${d} · ${r.dijawab || 0}/${n} terjawab`, tone: 'ok' };
  }
  if (r.status === 'mengerjakan') {
    if (n && (r.dijawab || 0) >= n) return { k: 'terjawab', l: 'Semua terjawab', d: daring ? 'belum menekan Kirim' : 'belum Kirim · sedang terputus', tone: 'warn' };
    return daring ? { k: 'mengerjakan', l: 'Mengerjakan', d: `${r.dijawab || 0}/${n} terjawab`, tone: 'info' }
      : { k: 'terputus', l: 'Terputus', d: `${r.dijawab || 0}/${n} terjawab · tidak ada sinyal`, tone: 'warn' };
  }
  if (fase === 'ditutup') return { k: 'tidak', l: 'Tidak mengerjakan', d: r.masuk ? 'masuk tetapi tidak memulai' : 'tidak pernah masuk', tone: 'bad' };
  if (!r.masuk) return { k: 'belum', l: 'Belum masuk', d: '', tone: 'muted' };
  if (daring) return { k: 'ruang', l: 'Di ruang tunggu', d: r.setuju ? 'sudah menyetujui pernyataan' : 'belum menyetujui pernyataan', tone: 'info' };
  return { k: 'masuk', l: 'Sudah masuk', d: 'sedang tidak aktif', tone: 'muted' };
}

export class Exam {
  constructor(store) {
    this.s = store; this.db = store.db; this._paket = null; this._soal = null;
    const q = (sql) => this.db.prepare(sql);
    this.q = {
      soalAktif: q('SELECT * FROM soal WHERE paket = ? AND aktif = 1 ORDER BY no, id'),
      sesi: q('SELECT * FROM sesi WHERE peserta_id = ?'),
      ensure: q('INSERT INTO sesi(peserta_id, status) VALUES(?, \'menunggu\') ON CONFLICT(peserta_id) DO NOTHING'),
      setuju: q('UPDATE sesi SET setuju = ? WHERE peserta_id = ? AND setuju IS NULL'),
      masuk: q('UPDATE sesi SET masuk = COALESCE(masuk, ?), terakhir = ?, ip = ?, ua = ? WHERE peserta_id = ?'),
      mulai: q("UPDATE sesi SET status = 'mengerjakan', mulai = ?, urutan = ?, terakhir = ? WHERE peserta_id = ? AND status = 'menunggu'"),
      simpan: q("UPDATE sesi SET jawaban = ?, ragu = ?, dijawab = ?, seq = ?, terakhir = ?, keluar_tab = MAX(keluar_tab, ?) WHERE peserta_id = ? AND status = 'mengerjakan' AND seq <= ?"),
      denyut: q('UPDATE sesi SET terakhir = ?, keluar_tab = MAX(keluar_tab, ?) WHERE peserta_id = ?'),
      selesai: q("UPDATE sesi SET status = 'selesai', selesai = ?, cara = ?, skor = ?, benar = ?, salah = ?, kosong = ? WHERE peserta_id = ? AND status = 'mengerjakan'"),
      berjalan: q("SELECT s.peserta_id, p.tambahan FROM sesi s JOIN peserta p ON p.id = s.peserta_id WHERE s.status = 'mengerjakan'"),
    };
  }

  invalidate() { this._paket = null; this._soal = null; }

  // Daftar soal aktif untuk mode sekarang (cache; dibuang setiap ada perubahan soal/mode).
  soal() {
    if (this._soal) return this._soal;
    const mode = this.s.get('mode');
    const rows = this.q.soalAktif.all(mode === 'simulasi' ? 'simulasi' : 'resmi').map((r) => ({ ...r, opsi: JSON.parse(r.opsi) }));
    rows.sort((a, b) => katRank(a.kategori) - katRank(b.kategori) || (a.no ?? 0) - (b.no ?? 0) || a.id - b.id);
    const map = new Map(rows.map((r) => [r.id, r]));
    this._soal = { list: rows, map };
    return this._soal;
  }

  publicSoal() {
    return this.soal().list.map((r) => ({ id: r.id, k: r.kategori, t: r.tingkat, q: r.teks, b: r.bacaan || undefined, o: r.opsi }));
  }

  // Paket soal dienkripsi AES-256-GCM agar dapat diunduh di ruang tunggu tanpa membocorkan isi.
  // Kunci baru dibagikan saat ujian dibuka → tidak ada lonjakan unduhan besar di detik pertama.
  paket() {
    if (this._paket) return this._paket;
    const key = Buffer.from(this.s.get('paket_key'), 'base64');
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', key, iv);
    const plain = Buffer.from(JSON.stringify(this.publicSoal()));
    const enc = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()]);
    const v = crypto.randomBytes(6).toString('hex');
    const body = JSON.stringify({ iv: iv.toString('base64'), data: enc.toString('base64'), n: this.soal().list.length, v });
    this._paket = { v, body, etag: '"' + crypto.createHash('sha1').update(body).digest('base64url') + '"' };
    return this._paket;
  }

  window(tambahanMenit = 0) {
    const mulai = this.s.get('mulai');
    if (!mulai) return { mulai: null, berakhir: null, lobi: null };
    const berakhir = mulai + this.s.get('durasi') * 60000 + tambahanMenit * 60000;
    return { mulai, berakhir, lobi: mulai - this.s.get('lobi_menit') * 60000 };
  }

  phase(peserta) {
    const w = this.window(peserta?.tambahan || 0); const t = now();
    if (!w.mulai) return 'belum-dijadwalkan';
    if (t < w.lobi) return 'belum-buka';
    if (t < w.mulai) return 'lobi';
    if (t < w.berakhir) return 'berlangsung';
    return 'ditutup';
  }

  ensureSesi(pid) { this.q.ensure.run(pid); return this.q.sesi.get(pid); }
  getSesi(pid) { return this.q.sesi.get(pid); }

  buildUrutan(pid) {
    const list = this.soal().list;
    const rand = rng(pid * 2654435761 + (this.s.get('mulai') || 0) % 1e9);
    let order;
    if (this.s.get('acak_soal')) {
      // acak di dalam tiap kategori agar alur materi tetap runtut
      const groups = new Map();
      for (const r of list) { if (!groups.has(r.kategori)) groups.set(r.kategori, []); groups.get(r.kategori).push(r.id); }
      order = [...groups.values()].flatMap((ids) => shuffle(ids, rand));
    } else order = list.map((r) => r.id);
    const perm = {};
    if (this.s.get('acak_opsi')) for (const r of list) perm[r.id] = shuffle(r.opsi.map((_, i) => i), rand);
    return { order, perm };
  }

  start(pid) {
    let s = this.ensureSesi(pid);
    if (s.status === 'menunggu') {
      const u = this.buildUrutan(pid);
      this.q.mulai.run(now(), JSON.stringify(u), now(), pid);
      this.s.log(pid, 'mulai');
      s = this.getSesi(pid);
    }
    return s;
  }

  sanitizeAnswers(j, r) {
    const { map } = this.soal(); const out = {}; const rg = [];
    if (j && typeof j === 'object') for (const [k, v] of Object.entries(j)) {
      const id = Number(k); const sq = map.get(id);
      if (sq && Number.isInteger(v) && v >= 0 && v < sq.opsi.length) out[id] = v;
    }
    if (Array.isArray(r)) for (const id of r) if (map.has(Number(id)) && rg.length < 500) rg.push(Number(id));
    return { j: out, r: rg };
  }

  save(pid, body) {
    const { j, r } = this.sanitizeAnswers(body.j, body.r);
    const seq = Number.isInteger(body.seq) ? body.seq : 0;
    const res = this.q.simpan.run(JSON.stringify(j), JSON.stringify(r), Object.keys(j).length, seq, now(), Math.min(9999, body.blur | 0), pid, seq);
    return res.changes > 0;
  }

  score(jawaban) {
    const { list } = this.soal(); const bobot = this.s.get('bobot') || {};
    let skor = 0, benar = 0, salah = 0, kosong = 0;
    for (const sq of list) {
      const a = jawaban[sq.id];
      if (a === undefined || a === null) kosong++;
      else if (a === sq.kunci) { benar++; skor += Number(bobot[sq.tingkat] ?? 1); }
      else salah++;
    }
    return { skor: Math.round(skor * 100) / 100, benar, salah, kosong };
  }

  finalize(pid, cara) {
    const s = this.getSesi(pid);
    if (!s || s.status !== 'mengerjakan') return s;
    const sc = this.score(JSON.parse(s.jawaban || '{}'));
    this.q.selesai.run(now(), cara, sc.skor, sc.benar, sc.salah, sc.kosong, pid);
    this.s.log(pid, 'selesai', { cara, ...sc });
    return this.getSesi(pid);
  }

  // Dipanggil berkala: tutup otomatis semua sesi yang lewat batas waktu + tenggang.
  sweep() {
    const mulai = this.s.get('mulai'); if (!mulai) return 0;
    const t = now(); const grace = this.s.get('tenggang_detik') * 1000; let n = 0;
    for (const r of this.q.berjalan.all()) {
      const w = this.window(r.tambahan || 0);
      if (t > w.berakhir + grace) { this.finalize(r.peserta_id, 'otomatis'); n++; }
    }
    return n;
  }

  // Rekap tingkat pangkalan: ambil N nilai individu tertinggi lalu dijumlahkan (Top-N Accumulation).
  rekap() {
    const topN = this.s.get('top_n'); const finalis = this.s.get('jumlah_finalis');
    const pk = this.db.prepare('SELECT * FROM pangkalan ORDER BY nama').all();
    const rows = this.db.prepare(`SELECT p.id, p.nama, p.kode, p.pangkalan_id, s.status, s.jawaban, s.mulai, s.selesai, s.cara, s.keluar_tab
      FROM peserta p LEFT JOIN sesi s ON s.peserta_id = p.id`).all();
    const by = new Map(pk.map((p) => [p.id, { ...p, peserta: [] }]));
    for (const r of rows) {
      const sc = r.status === 'selesai' || r.status === 'mengerjakan' ? this.score(JSON.parse(r.jawaban || '{}')) : null;
      const durasi = r.mulai && r.selesai ? r.selesai - r.mulai : null;
      by.get(r.pangkalan_id)?.peserta.push({ id: r.id, nama: r.nama, kode: r.kode, status: r.status || 'belum', cara: r.cara, keluar_tab: r.keluar_tab || 0, durasi, ...(sc || { skor: null, benar: null, salah: null, kosong: null }) });
    }
    const out = [];
    for (const p of by.values()) {
      const ps = p.peserta.sort((a, b) => (b.skor ?? -1) - (a.skor ?? -1) || (a.durasi ?? 9e15) - (b.durasi ?? 9e15) || a.nama.localeCompare(b.nama));
      const dinilai = ps.filter((x) => x.skor !== null);
      const top = dinilai.slice(0, topN);
      ps.forEach((x, i) => { x.top = x.skor !== null && i < topN; });
      const total = Math.round(top.reduce((a, b) => a + b.skor, 0) * 100) / 100;
      const waktuTop = top.filter((x) => x.durasi).reduce((a, b) => a + b.durasi, 0);
      out.push({ id: p.id, nama: p.nama, gudep: p.gudep, asal: p.asal, pembina: p.pembina,
        terdaftar: ps.length, mengerjakan: dinilai.length, total, tertinggi: dinilai[0]?.skor ?? 0,
        rata_top: top.length ? Math.round((total / top.length) * 100) / 100 : 0, waktu_top: waktuTop, peserta: ps });
    }
    out.sort((a, b) => b.total - a.total || b.tertinggi - a.tertinggi || (a.waktu_top || 9e15) - (b.waktu_top || 9e15) || a.nama.localeCompare(b.nama));
    out.forEach((p, i) => { p.peringkat = i + 1; p.finalis = i < finalis && p.mengerjakan > 0; });
    return { topN, finalis, maks: this.soal().list.reduce((a, s) => a + Number((this.s.get('bobot') || {})[s.tingkat] ?? 1), 0), pangkalan: out };
  }

  analisis() {
    const { list } = this.soal();
    const rows = this.db.prepare("SELECT jawaban FROM sesi WHERE status IN ('selesai','mengerjakan')").all().map((r) => JSON.parse(r.jawaban || '{}'));
    const n = rows.length;
    const items = list.map((sq) => {
      const dist = sq.opsi.map(() => 0); let kosong = 0;
      for (const j of rows) { const a = j[sq.id]; if (a === undefined) kosong++; else dist[a]++; }
      const benar = dist[sq.kunci] || 0;
      return { id: sq.id, no: sq.no, kategori: sq.kategori, tingkat: sq.tingkat, teks: sq.teks, opsi: sq.opsi, kunci: sq.kunci, dist, kosong, p: n ? benar / n : null };
    });
    return { n, items };
  }
}
