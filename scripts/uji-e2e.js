// Uji menyeluruh: node scripts/uji-e2e.js http://localhost:3911 <sandi-panitia>
import { ekstrak, parseAngka } from '../src/ig.js';
const BASE = process.argv[2] || 'http://localhost:3911'; const SANDI = process.argv[3];
let ok = 0, gagal = 0;
const cek = (n, c, d = '') => { if (c) ok++; else { gagal++; console.log('  ✗', n, d); } };
class Jar { constructor() { this.c = {}; } async f(m, u, b) { const r = await fetch(BASE + u, { method: m, headers: { 'Content-Type': 'application/json', Cookie: Object.entries(this.c).map(([k, v]) => k + '=' + v).join('; ') }, body: b ? JSON.stringify(b) : undefined });
  for (const sc of r.headers.getSetCookie?.() || []) { const [kv] = sc.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (/Max-Age=0/i.test(sc) || !v) delete this.c[k]; else this.c[k] = v; }
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j }; } }
const adm = new Jar(), pk = new Jar(), ps = new Jar();

// --- unit: pembaca like
cek('parseAngka 1,234', parseAngka('1,234') === 1234); cek('parseAngka 1.2K', parseAngka('1.2K') === 1200); cek('parseAngka 2,5rb', parseAngka('2,5rb') === 2500);
cek('ekstrak og', ekstrak('<meta property="og:description" content="1,234 likes, 56 comments - lkpt on October 1, 2026: &quot;x&quot;" />').likes === 1234);
cek('ekstrak json', ekstrak('..."edge_media_preview_like":{"count":777}...').likes === 777);
cek('ekstrak sembunyi', ekstrak('<meta property="og:description" content="Foto oleh lkpt" />').sembunyi === true);

let r = await adm.f('POST', '/api/panitia/masuk', { sandi: SANDI }); cek('admin masuk', r.s === 200, JSON.stringify(r.j));
// pangkalan: poster saja
r = await adm.f('POST', '/api/panitia/pangkalan', { nama: 'SMAN Uji 1', gudep: '01.001', lomba: ['poster'] }); cek('buat pangkalan', r.s === 200); const A1 = r.j;
cek('kode PK', /^PK\d{3}$/.test(A1.kode) && /^\d{6}$/.test(A1.pin), JSON.stringify(A1));
r = await adm.f('POST', '/api/panitia/pangkalan', { nama: 'SMAN Uji 2', lomba: ['lantara', 'tari'], peserta: ['Andi', 'Budi', 'Cici'] }); const A2 = r.j; cek('lantara auto', A2.lomba.includes('lantara'));
// login pangkalan
r = await pk.f('POST', '/api/masuk', { kode: A1.kode, pin: A1.pin }); cek('login pangkalan', r.s === 200 && r.j.tipe === 'pangkalan', JSON.stringify(r.j));
r = await pk.f('GET', '/api/pk/saya'); cek('pk saya', r.s === 200 && r.j.ikut.join() === 'poster' && r.j.lantara === null, JSON.stringify(r.j).slice(0, 200));
// cabang terkunci
r = await pk.f('POST', '/api/pk/karya', { lomba: 'tari', data: {} }); cek('tari terkunci utk non-peserta', r.s === 403, r.s);
r = await pk.f('POST', '/api/pk/karya', { lomba: 'poster', kategori: 'putra', kirim: true, data: { judul: 'Poster X', ig: 'https://example.com/abc', canva: 'canva.com/x', anggota: ['A', 'B'] } }); cek('ig salah ditolak', r.s === 400, JSON.stringify(r.j));
r = await pk.f('POST', '/api/pk/karya', { lomba: 'poster', kategori: 'putra', kirim: true, data: { judul: 'Poster X', ig: 'https://www.instagram.com/p/ABCdef12345/?igsh=zz', canva: 'canva.com/x', anggota: ['A'] } }); cek('anggota kurang ditolak', r.s === 400);
r = await pk.f('POST', '/api/pk/karya', { lomba: 'poster', kategori: 'putra', kirim: true, data: { judul: 'Poster X', ig: 'https://www.instagram.com/p/ABCdef12345/?igsh=zz', canva: 'canva.com/x', anggota: ['A', 'B'] } }); cek('kirim karya', r.s === 200 && r.j.karya.status === 'terkirim' && r.j.karya.ig === 'https://www.instagram.com/p/ABCdef12345/', JSON.stringify(r.j));
// panitia
r = await adm.f('GET', '/api/panitia/karya?lomba=poster'); cek('admin list karya', r.s === 200 && r.j.rows.length === 1 && r.j.belum.some((b) => b.kategori === 'putri'), JSON.stringify(r.j).slice(0, 200)); const kid = r.j.rows[0].id;
r = await adm.f('PUT', '/api/panitia/karya/' + kid, { likes: 321 }); cek('like manual', r.s === 200 && r.j.likes === 321 && r.j.likes_sumber === 'manual');
r = await adm.f('PUT', '/api/panitia/karya/' + kid, { status: 'perlu-revisi', catatan: 'Tolong ganti ratio', cek: [true, false] }); cek('status', r.j.status === 'perlu-revisi');
r = await pk.f('GET', '/api/pk/saya'); cek('pk lihat catatan', r.j.karya[0].catatan === 'Tolong ganti ratio' && r.j.karya[0].likes === 321);
r = await adm.f('PUT', '/api/panitia/lomba/poster', { kunci: true }); r = await pk.f('POST', '/api/pk/karya', { lomba: 'poster', kategori: 'putra', data: { judul: 'x' } }); cek('kunci cabang', r.s === 403);
await adm.f('PUT', '/api/panitia/lomba/poster', { kunci: false });
r = await pk.f('POST', '/api/pk/karya', { lomba: 'poster', kategori: 'putra', data: { judul: 'Poster Y', ig: 'https://www.instagram.com/p/ABCdef12345/', canva: 'c.com/z', anggota: ['A', 'B'] } }); cek('simpan draf tetap status revisi, like tetap', r.s === 200 && r.j.karya.status === 'perlu-revisi' && r.j.karya.likes === 321);
r = await pk.f('POST', '/api/pk/karya', { lomba: 'poster', kategori: 'putra', data: { judul: 'Poster Y', ig: 'https://www.instagram.com/p/ZZZZZ99999/', canva: 'c.com/z', anggota: ['A', 'B'] } }); cek('ganti link reset like', r.j.karya.likes === null);
await adm.f('PUT', '/api/panitia/pengaturan', { mode: 'simulasi', mulai: Date.now() + 3600000, durasi: 10, lobi_menit: 5 });
// tari belum dibuka (14 Nov) → pangkalan 2
const pk2 = new Jar(); await pk2.f('POST', '/api/masuk', { kode: A2.kode, pin: A2.pin });
r = await pk2.f('GET', '/api/pk/saya'); cek('lantara roster', r.j.lantara.peserta.length === 3 && r.j.lantara.peserta[0].st.k === 'belum', JSON.stringify(r.j.lantara).slice(0, 200));
const lj = r.j.lomba.find((x) => x.slug === 'tari').jendela; cek('tari jendela', ['belum', 'buka', 'tutup'].includes(lj.s));
r = await pk2.f('POST', '/api/pk/peserta', { nama: 'Dedi' }); cek('tambah peserta', r.s === 200 && r.j.lantara.peserta.length === 4);
// peserta login & status
const P = r.j.lantara.peserta[0];
r = await ps.f('POST', '/api/masuk', { kode: P.kode, pin: P.pin }); cek('login peserta', r.s === 200 && r.j.tipe === 'peserta', JSON.stringify(r.j).slice(0, 100));
r = await adm.f('GET', '/api/panitia/pantau'); let row = r.j.rows.find((x) => x.kode === P.kode); cek('status ruang tunggu', row.st.k === 'ruang', JSON.stringify(row.st));
// jadwal: mulai 20 detik lagi, lobi 5 mnt
await adm.f('PUT', '/api/panitia/pengaturan', { mode: 'simulasi', mulai: Date.now() + 3600000, durasi: 10, lobi_menit: 5 });
r = await ps.f('POST', '/api/denyut', {}); cek('denyut lobi + info', r.j.fase === 'belum-buka' && r.j.durasi === 10 && r.j.pv && r.j.jumlahSoal > 0, JSON.stringify(r.j));
await adm.f('PUT', '/api/panitia/pengaturan', { mulai: Date.now() + 4 * 60000 }); r = await ps.f('POST', '/api/denyut', {}); cek('fase lobi', r.j.fase === 'lobi');
const m1 = r.j.mulai; await adm.f('PUT', '/api/panitia/pengaturan', { mulai: Date.now() + 2 * 60000 }); r = await ps.f('POST', '/api/denyut', {}); cek('jadwal baru terbaca', r.j.mulai !== m1 && r.j.mulai - Date.now() < 125000);
await adm.f('PUT', '/api/panitia/pengaturan', { mulai: Date.now() - 1000 }); r = await ps.f('POST', '/api/denyut', {}); cek('berlangsung', r.j.fase === 'berlangsung');
r = await ps.f('POST', '/api/setuju'); r = await ps.f('POST', '/api/mulai'); cek('mulai', r.s === 200 && r.j.pv, JSON.stringify(r.j).slice(0, 80));
r = await adm.f('GET', '/api/panitia/pantau'); row = r.j.rows.find((x) => x.kode === P.kode); cek('status mengerjakan', row.st.k === 'mengerjakan', JSON.stringify(row.st));
const urut = r.j && (await ps.f('POST', '/api/mulai')).j.urutan.order; const jw = {}; urut.forEach((id) => (jw[id] = 0));
await ps.f('POST', '/api/jawab', { j: jw, r: [], seq: 5, blur: 0 }); r = await adm.f('GET', '/api/panitia/pantau'); row = r.j.rows.find((x) => x.kode === P.kode); cek('status semua terjawab', row.st.k === 'terjawab', JSON.stringify(row.st));
await ps.f('POST', '/api/selesai', { j: jw, seq: 6 }); r = await adm.f('GET', '/api/panitia/pantau'); row = r.j.rows.find((x) => x.kode === P.kode); cek('status selesai', row.st.k === 'selesai' && /sendiri/.test(row.st.d), JSON.stringify(row.st));
r = await adm.f('GET', '/api/panitia/ringkasan'); cek('ringkasan rinci', r.j.rinci?.selesai === 1 && !('pakta' in r.j), JSON.stringify(r.j.rinci));
// layar
for (const mode of ['penyisihan', 'like', 'final']) { await adm.f('PUT', '/api/panitia/layar', { mode, lomba: 'poster', reveal: 2 }); r = await adm.f('GET', '/api/layar'); cek('layar ' + mode, r.j.mode === mode, JSON.stringify(r.j).slice(0, 100)); if (mode === 'penyisihan') cek('layar penyisihan data', r.j.hitung.selesai === 1 && Array.isArray(r.j.peringkat) && r.j.pangkalan.length >= 1, JSON.stringify(r.j.hitung)); if (mode === 'like') cek('layar like data', r.j.daftar.length === 1 && r.j.lomba.slug === 'poster'); }
// ekspor
r = await adm.f('GET', '/api/panitia/ekspor/karya-poster.csv'); cek('ekspor karya', r.s === 200 && String(r.j).includes('SMAN Uji 1'));
r = await adm.f('GET', '/api/panitia/ekspor/akun-pangkalan.csv'); cek('ekspor akun pangkalan', r.s === 200 && String(r.j).includes(A1.kode));
// login salah
r = await new Jar().f('POST', '/api/masuk', { kode: A1.kode, pin: '000000' }); cek('pin salah 401', r.s === 401);
r = await adm.f('GET', '/api/panitia/log?n=50'); cek('login gagal tercatat', r.j.some((x) => x.jenis === 'masuk-gagal' && x.detail.includes(A1.kode)), JSON.stringify(r.j).slice(0, 200));
r = await new Jar().f('POST', '/api/masuk', { kode: 'PK999', pin: '000000' }); cek('kode tidak dikenal 401', r.s === 401);
// berkas final Presentasi: slot putra dan putri terpisah, dihitung satu syarat
r = await adm.f('POST', '/api/panitia/pangkalan', { nama: 'SMAN Uji 3', lomba: ['presentasi'] }); const A3 = r.j; const pk3 = new Jar();
await pk3.f('POST', '/api/masuk', { kode: A3.kode, pin: A3.pin }); r = await pk3.f('GET', '/api/pk/saya'); const slot = (r.j.berkasFinal || []).filter((b) => b.lomba === 'presentasi');
cek('slot presentasi putra & putri', slot.map((b) => b.k).join() === 'final_ppt_presentasi_putra,final_ppt_presentasi_putri' && slot.every((b) => b.opsional && b.grup === 'ppt_presentasi'), JSON.stringify(slot).slice(0, 200));
// peserta pangkalan non-lantara tidak bisa login (hapus lantara dari A2 lalu coba)
r = await adm.f('PUT', '/api/panitia/pangkalan/' + A2.id, { lomba: ['tari'] }); cek('Lantara tak bisa dicabut dari pangkalan berpeserta', r.s === 409, r.s);
console.log(`\n  ${ok} lulus, ${gagal} gagal`); process.exit(gagal ? 1 : 0);
