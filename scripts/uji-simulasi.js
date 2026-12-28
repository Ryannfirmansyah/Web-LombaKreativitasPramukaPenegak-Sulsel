// Simulasi menyeluruh pendaftaran cabang, berkas pendaftaran (satu set per pangkalan), dan reset total.
// Pakai: node scripts/uji-simulasi.js http://localhost:3921 <sandi-panitia> <folder-data>
// PERINGATAN: skrip ini memanggil RESET TOTAL pada server target. Jalankan hanya pada server uji dengan DATA_DIR sementara.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { LOMBA, BERKAS_SEMUA, defaultCfg, berkasUntuk } from '../src/lomba.js';
const BASE = process.argv[2] || 'http://localhost:3921'; const SANDI = process.argv[3]; const DATA = process.argv[4];
if (!SANDI || !DATA) { console.log('Pakai: node scripts/uji-simulasi.js <base> <sandi> <folder-data>'); process.exit(2); }
let ok = 0, gagal = 0;
const cek = (n, c, d = '') => { if (c) ok++; else { gagal++; console.log('  ✗', n, d); } };
class Jar {
  constructor() { this.c = {}; }
  async raw(m, u, body, headers = {}) {
    const r = await fetch(BASE + u, { method: m, headers: { Cookie: Object.entries(this.c).map(([k, v]) => k + '=' + v).join('; '), ...headers }, body });
    for (const sc of r.headers.getSetCookie?.() || []) { const [kv] = sc.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (/Max-Age=0/i.test(sc) || !v) delete this.c[k]; else this.c[k] = v; }
    return r;
  }
  async f(m, u, b) { const r = await this.raw(m, u, b === undefined ? undefined : JSON.stringify(b), b === undefined ? {} : { 'Content-Type': 'application/json' }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j }; }
  async up(u, buf, ct = 'application/octet-stream') { const r = await this.raw('POST', u, buf, { 'Content-Type': ct }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j }; }
  async bin(u) { const r = await this.raw('GET', u); return { s: r.status, buf: Buffer.from(await r.arrayBuffer()), ct: r.headers.get('content-type'), cd: r.headers.get('content-disposition') }; }
}
const mk = {
  pdf: (n = 2000) => Buffer.concat([Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\n'), Buffer.alloc(n, 0x20), Buffer.from('\n%%EOF')]),
  jpg: (n = 2000) => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]), Buffer.from('JFIF'), Buffer.alloc(n, 1), Buffer.from([0xff, 0xd9])]),
  png: (n = 2000) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(n, 2)]),
  webp: (n = 2000) => Buffer.concat([Buffer.from('RIFF'), Buffer.from([0, 0, 0, 0]), Buffer.from('WEBP'), Buffer.alloc(n, 3)]),
};
const slugs = LOMBA.map((l) => l.slug);
const files = () => (fs.existsSync(path.join(DATA, 'berkas')) ? fs.readdirSync(path.join(DATA, 'berkas')) : []);

const adm = new Jar();
let r = await adm.f('POST', '/api/panitia/masuk', { sandi: SANDI }); cek('admin masuk', r.s === 200, JSON.stringify(r.j));
const SOAL_AWAL = (await adm.f('GET', '/api/panitia/soal?paket=resmi')).j.length;
// bersihkan lebih dulu agar hasil deterministik
r = await adm.f('POST', '/api/panitia/reset', { konfirmasi: 'RESET', mode: 'total' }); cek('reset awal', r.s === 200, JSON.stringify(r.j));

// ============ 1. matriks pendaftaran: semua kombinasi cabang ============
console.log('1. matriks pendaftaran 64 kombinasi');
const subsets = []; for (let m = 0; m < 64; m++) subsets.push(slugs.filter((_, i) => m & (1 << i)));
const made = [];
for (const sub of subsets) {
  const nama = 'Uji ' + (sub.join('+') || 'kosong');
  const body = { nama, lomba: sub }; if (sub.includes('lantara')) body.peserta = ['Ani', 'Budi', 'Cici'];
  r = await adm.f('POST', '/api/panitia/pangkalan', body); cek('buat ' + nama, r.s === 200, JSON.stringify(r.j));
  if (r.s !== 200) continue;
  const row = { sub, ...r.j, jar: new Jar() };
  cek('lomba tersimpan persis ' + nama, [...r.j.lomba.split(',').filter(Boolean)].sort().join() === [...sub].sort().join(), r.j.lomba);
  made.push(row);
}
cek('64 pangkalan', made.length === 64);
for (const m of made) {
  const label = m.sub.join('+') || 'kosong';
  r = await m.jar.f('POST', '/api/masuk', { kode: m.kode, pin: m.pin }); cek('login ' + label, r.s === 200 && r.j.tipe === 'pangkalan', JSON.stringify(r.j));
  r = await m.jar.f('GET', '/api/pk/saya');
  cek('ikut persis ' + label, r.s === 200 && [...r.j.ikut].sort().join() === [...m.sub].sort().join(), JSON.stringify(r.j.ikut));
  cek('lantara ' + label, m.sub.includes('lantara') ? (r.j.lantara && r.j.lantara.peserta.length === 3) : r.j.lantara === null, JSON.stringify(r.j.lantara)?.slice(0, 120));
  cek('adm satu ringkasan ' + label, r.j.adm && r.j.adm.status === 'kosong' && r.j.adm.terdaftar === false, JSON.stringify(r.j.adm));
  cek('daftar berkas sesuai cabang ' + label, r.j.berkasJenis.map((b) => b.k + (b.wajib ? '!' : '')).join() === berkasUntuk(m.sub).map((b) => b.k + (b.wajib ? '!' : '')).join(), r.j.berkasJenis.map((b) => b.k).join());
  // berkas: satu kali per pangkalan (tanpa cabang)
  const up = await m.jar.up('/api/pk/berkas?jenis=surat_mandat&nama=mandat.pdf', mk.pdf());
  cek('berkas sekali utk ' + label, up.s === 200 && up.j.berkas.length === 1 && up.j.adm.ada === 1, `${up.s} ${JSON.stringify(up.j).slice(0, 100)}`);
  const up2 = await m.jar.up('/api/pk/berkas?lomba=poster&jenis=surat_mandat&nama=mandat2.pdf', mk.pdf());
  cek('param cabang diabaikan, tetap satu baris ' + label, up2.s === 200 && up2.j.berkas.filter((b) => b.jenis === 'surat_mandat').length === 1);
  for (const l of LOMBA) {
    const ikut = m.sub.includes(l.slug);
    // karya
    if (!l.cbt) { const k = await m.jar.f('POST', '/api/pk/karya', { lomba: l.slug, kategori: l.kategori[0], data: { judul: 'x' } }); cek(`karya ${l.slug} utk ${label}`, ikut ? k.s === 200 : k.s === 403, `${k.s} ${JSON.stringify(k.j).slice(0, 100)}`); }
  }
  // endpoint peserta Lantara
  const pp = await m.jar.f('POST', '/api/pk/peserta', { nama: 'Tambahan' });
  cek('tambah peserta Lantara ' + label, m.sub.includes('lantara') ? pp.s === 200 : pp.s === 403, String(pp.s));
}
// admin melihat sesuai pendaftaran
for (const l of LOMBA) {
  const exp = made.filter((m) => m.sub.includes(l.slug)).length;
  r = await adm.f('GET', '/api/panitia/berkas?lomba=' + l.slug); cek('admin berkas rows (saring cabang) ' + l.slug, r.s === 200 && r.j.rows.length === exp, `${r.j.rows?.length} vs ${exp}`);
  cek('semua baris admin punya mandat ' + l.slug, r.j.rows.every((x) => x.berkas.surat_mandat && x.berkas.surat_mandat.status === 'menunggu'));
  if (!l.cbt) { r = await adm.f('GET', '/api/panitia/karya?lomba=' + l.slug); cek('karya rows ' + l.slug, r.s === 200 && r.j.rows.length === exp, `${r.j.rows?.length} vs ${exp}`); }
}
r = await adm.f('GET', '/api/panitia/berkas'); cek('admin berkas semua pangkalan', r.j.rows.length === 64 && r.j.jenis.length === BERKAS_SEMUA.length, `${r.j.rows.length} baris, ${r.j.jenis.length} jenis`);
r = await adm.f('GET', '/api/panitia/lomba'); for (const l of r.j.lomba) cek('ringkasan ikut ' + l.slug, l.ikut === made.filter((m) => m.sub.includes(l.slug)).length);
// peserta Lantara hanya ada pada pangkalan Lantara
r = await adm.f('GET', '/api/panitia/peserta'); const pesertaPk = new Set(r.j.rows.map((x) => x.pangkalan_id));
cek('peserta hanya dari pangkalan Lantara', made.every((m) => m.sub.includes('lantara') === pesertaPk.has(m.id)));
cek('jumlah peserta', r.j.rows.length === made.filter((m) => m.sub.includes('lantara')).length * 4, String(r.j.rows.length));

// ============ 2. kasus "hanya poster" & jalur diam-diam ============
console.log('2. poster saja tidak boleh membuka Lantara');
r = await adm.f('POST', '/api/panitia/pangkalan', { nama: 'Poster Saja', lomba: ['poster'], peserta: ['X'] }); cek('nama peserta tanpa Lantara ditolak', r.s === 400, JSON.stringify(r.j));
r = await adm.f('POST', '/api/panitia/pangkalan', { nama: 'Poster Saja', lomba: ['poster'] }); const PS = r.j; cek('poster saja dibuat', r.s === 200 && PS.lomba === 'poster');
r = await adm.f('POST', '/api/panitia/peserta', { pangkalan_id: PS.id, nama: 'Y' }); cek('admin tambah peserta ke non-Lantara ditolak', r.s === 409, String(r.s));
r = await adm.f('PUT', '/api/panitia/pangkalan/' + PS.id, { lomba: ['poster', 'tari'] }); cek('tambah tari tetap tanpa lantara', r.s === 200 && r.j.lomba === 'poster,tari', r.j.lomba);
const psj = new Jar(); await psj.f('POST', '/api/masuk', { kode: PS.kode, pin: PS.pin }); r = await psj.f('GET', '/api/pk/saya'); cek('portal poster+tari tanpa lantara', r.j.ikut.join() === 'poster,tari' && r.j.lantara === null);
r = await adm.f('POST', '/api/panitia/pangkalan/impor', { csv: 'pangkalan,gudep,lomba,nama\nImpor Poster,1,poster,Ali\nImpor Poster,1,poster,Budi\nImpor Lantara,2,,Citra\nImpor Lantara,2,,Dedi\nImpor Campur,3,"poster,lantara",Eka\n' });
cek('impor ok', r.s === 200 && r.j.pangkalan === 3 && r.j.peserta === 3 && r.j.dilewati === 2, JSON.stringify(r.j));
r = await adm.f('GET', '/api/panitia/pangkalan'); const byN = Object.fromEntries(r.j.map((p) => [p.nama, p]));
cek('impor poster tanpa lantara', byN['Impor Poster'].lomba === 'poster' && byN['Impor Poster'].jumlah === 0, JSON.stringify(byN['Impor Poster']));
cek('impor tanpa kolom lomba = lantara', byN['Impor Lantara'].lomba === 'lantara' && byN['Impor Lantara'].jumlah === 2);
cek('impor campur', byN['Impor Campur'].lomba === 'poster,lantara' && byN['Impor Campur'].jumlah === 1);
// cabut Lantara dari pangkalan yang punya peserta → ditolak; tanpa peserta → boleh
r = await adm.f('PUT', '/api/panitia/pangkalan/' + byN['Impor Lantara'].id, { lomba: ['poster'] }); cek('cabut Lantara yg punya peserta ditolak', r.s === 409, String(r.s));
const eP = made.find((m) => m.sub.join() === 'lantara');
r = await adm.f('GET', '/api/panitia/peserta?pangkalan=' + eP.id); for (const x of r.j.rows) await adm.f('DELETE', '/api/panitia/peserta/' + x.id);
r = await adm.f('PUT', '/api/panitia/pangkalan/' + eP.id, { lomba: ['poster'] }); cek('cabut Lantara tanpa peserta ok', r.s === 200 && r.j.lomba === 'poster');
r = await adm.f('PUT', '/api/panitia/pangkalan/' + eP.id, { nama: 'Uji lantara ganti nama' }); cek('ganti nama tidak mengubah cabang', r.s === 200 && r.j.lomba === 'poster');
// pindah peserta ke pangkalan non-Lantara ditolak
r = await adm.f('GET', '/api/panitia/peserta?pangkalan=' + byN['Impor Lantara'].id); const pid0 = r.j.rows[0].id;
r = await adm.f('PUT', '/api/panitia/peserta/' + pid0, { pangkalan_id: PS.id }); cek('pindah peserta ke non-Lantara ditolak', r.s === 409, String(r.s));

// ============ 3. berkas ============
console.log('3. berkas administrasi');
const T = made.find((m) => m.sub.join() === 'tari'); const TJ = T.jar;
const tari = LOMBA.find((l) => l.slug === 'tari');
const upT = (jenis, buf, nama = 'berkas.pdf') => TJ.up(`/api/pk/berkas?jenis=${jenis}&nama=${encodeURIComponent(nama)}`, buf);
// bukan berkas valid
for (const [n, buf, st] of [['teks', Buffer.from('halo dunia, ini bukan pdf sama sekali'), 415], ['html', Buffer.from('<html><script>alert(1)</script></html>   '), 415], ['exe', Buffer.concat([Buffer.from('MZ'), Buffer.alloc(100)]), 415], ['zip', Buffer.concat([Buffer.from('PK\x03\x04'), Buffer.alloc(100)]), 415], ['kosong', Buffer.alloc(0), 400], ['pendek', Buffer.from('%PDF'), 415], ['svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 415]]) {
  const x = await upT('biodata', buf, n + '.pdf'); cek('tolak ' + n, x.s === st, `${x.s} ${JSON.stringify(x.j).slice(0, 80)}`);
}
let x = await upT('biodata', Buffer.concat([mk.pdf(), Buffer.alloc(5 * 1024 * 1024 + 5000)])); cek('tolak > 5MB', x.s === 413, String(x.s));
x = await upT('biodata', Buffer.alloc(5 * 1024 * 1024 - 100, 0x20).fill(Buffer.from('%PDF-1.4\n'), 0, 9)); cek('terima ~5MB', x.s === 200, `${x.s} ${JSON.stringify(x.j).slice(0, 100)}`);
x = await upT('biodata', mk.pdf(300)); cek('ganti ukuran kecil', x.s === 200);
x = await TJ.up('/api/pk/berkas?jenis=ngawur&nama=a.pdf', mk.pdf()); cek('jenis tak dikenal', x.s === 400, String(x.s));
x = await TJ.up('/api/pk/berkas', mk.pdf()); cek('tanpa jenis', x.s === 400);
const noAuth = new Jar(); x = await noAuth.up('/api/pk/berkas?jenis=biodata&nama=a.pdf', mk.pdf()); cek('tanpa login 401', x.s === 401, String(x.s));
// orisinalitas: tidak berlaku untuk pangkalan Lantara saja, opsional bila ikut cabang karya non-Tari
const IL = new Jar(); await IL.f('POST', '/api/masuk', { kode: byN['Impor Lantara'].kode, pin: byN['Impor Lantara'].pin });
x = await IL.up('/api/pk/berkas?jenis=orisinalitas&nama=a.pdf', mk.pdf()); cek('orisinalitas tidak berlaku utk Lantara saja', x.s === 400, String(x.s));
r = await IL.f('GET', '/api/pk/saya'); cek('Lantara saja: 6 wajib', r.j.adm.wajib === 6 && !r.j.berkasJenis.some((b) => b.k === 'orisinalitas'), JSON.stringify(r.j.adm));
const LJ = made.find((m) => m.sub.join() === 'lantara,semaphore');
x = await LJ.jar.up('/api/pk/berkas?jenis=orisinalitas&nama=a.pdf', mk.pdf()); cek('orisinalitas opsional utk semaphore', x.s === 200 && x.j.adm.wajib === 6, `${x.s} ${JSON.stringify(x.j.adm)}`);
// semua format
const fmt = { surat_mandat: [mk.pdf(), 'application/pdf', 'x.pdf'], formulir: [mk.png(), 'image/png', 'x.png'], pakta: [mk.pdf(), 'application/pdf', 'pakta.pdf'], orisinalitas: [mk.jpg(), 'image/jpeg', 'o.jpg'], biodata: [mk.webp(), 'image/webp', 'b.webp'], izin_ortu: [mk.jpg(), 'image/jpeg', 'i.jpeg'], kta: [mk.png(), 'image/png', 'kta.png'] };
for (const [jenis, [buf, mime, nm]] of Object.entries(fmt)) { x = await upT(jenis, buf, nm); cek('unggah ' + jenis, x.s === 200, JSON.stringify(x.j).slice(0, 100)); }
r = await TJ.f('GET', '/api/pk/saya'); const ad = r.j.adm; cek('adm tari: 7 wajib terunggah, bukti bayar opsional', ad.status === 'diperiksa' && ad.ada === 7 && ad.wajib === 7 && !ad.terdaftar, JSON.stringify(ad));
x = await upT('bukti_bayar', mk.jpg(), '../../etc/passwd'); cek('bukti bayar + nama traversal', x.s === 200);
r = await TJ.f('GET', '/api/pk/saya'); const bb = r.j.berkas.find((b) => b.jenis === 'bukti_bayar'); cek('nama traversal dibersihkan', !/[\\/]/.test(bb.nama_asli) && bb.nama_asli.endsWith('.jpg'), bb.nama_asli);
cek('adm tari diperiksa', r.j.adm.status === 'diperiksa', JSON.stringify(r.j.adm));
cek('mime sesuai isi (bukan klaim klien)', r.j.berkas.find((b) => b.jenis === 'formulir').mime === 'image/png' && r.j.berkas.find((b) => b.jenis === 'biodata').mime === 'image/webp');
// unduh
const bid = r.j.berkas.find((b) => b.jenis === 'pakta').id;
let dl = await TJ.bin(`/api/pk/berkas/${bid}/unduh`); cek('pemilik bisa unduh', dl.s === 200 && dl.ct === 'application/pdf' && dl.buf.slice(0, 5).toString() === '%PDF-', `${dl.s} ${dl.ct}`);
const other = made.find((m) => m.sub.join() === 'poster'); await other.jar.f('POST', '/api/masuk', { kode: other.kode, pin: other.pin });
dl = await other.jar.bin(`/api/pk/berkas/${bid}/unduh`); cek('pangkalan lain tidak bisa unduh', dl.s === 404, String(dl.s));
dl = await noAuth.bin(`/api/pk/berkas/${bid}/unduh`); cek('tanpa login tidak bisa unduh', dl.s === 401, String(dl.s));
dl = await other.jar.f('DELETE', `/api/pk/berkas/${bid}`); cek('pangkalan lain tidak bisa hapus', dl.s === 404, String(dl.s));
dl = await adm.bin(`/api/panitia/berkas/${bid}/unduh`); cek('admin bisa unduh', dl.s === 200 && /inline/.test(dl.cd) && dl.buf.length > 100, `${dl.s} ${dl.cd}`);
dl = await adm.bin(`/api/panitia/berkas/${bid}/unduh?dl=1`); cek('admin unduh attachment', /attachment/.test(dl.cd));
dl = await noAuth.bin(`/api/panitia/berkas/${bid}/unduh`); cek('publik tidak bisa unduh versi admin', dl.s === 401, String(dl.s));
// verifikasi panitia
r = await adm.f('GET', '/api/panitia/berkas?lomba=tari'); const rowT = r.j.rows.find((q) => q.pangkalan_id === T.id); cek('admin lihat 8 berkas', Object.keys(rowT.berkas).length === 8 && rowT.adm.status === 'diperiksa');
const idOf = (j) => rowT.berkas[j].id;
x = await adm.f('PUT', '/api/panitia/berkas/' + idOf('kta'), { status: 'revisi', catatan: '' }); cek('revisi wajib catatan', x.s === 400, String(x.s));
x = await adm.f('PUT', '/api/panitia/berkas/' + idOf('kta'), { status: 'ngawur' }); cek('status ngawur', x.s === 400);
x = await adm.f('PUT', '/api/panitia/berkas/' + idOf('kta'), { status: 'revisi', catatan: 'KTA buram, foto ulang' }); cek('revisi dengan catatan', x.s === 200 && x.j.status === 'revisi');
r = await TJ.f('GET', '/api/pk/saya'); cek('pembina lihat catatan', r.j.berkas.find((b) => b.jenis === 'kta').catatan === 'KTA buram, foto ulang' && r.j.adm.status === 'revisi');
for (const j of Object.keys(rowT.berkas).filter((j) => j !== 'kta')) await adm.f('PUT', '/api/panitia/berkas/' + idOf(j), { status: 'sesuai' });
r = await TJ.f('GET', '/api/pk/saya'); cek('status revisi selama ada yg revisi', r.j.adm.status === 'revisi' && r.j.adm.sesuai === 6, JSON.stringify(r.j.adm));
const fKta = files().length;
x = await upT('kta', mk.png(3000), 'kta-baru.png'); cek('unggah ulang setelah revisi', x.s === 200);
cek('berkas lama dihapus dari disk (jumlah file tetap)', files().length === fKta, `${files().length} vs ${fKta}`);
r = await TJ.f('GET', '/api/pk/saya'); const kt = r.j.berkas.find((b) => b.jenis === 'kta'); cek('reset ke menunggu & catatan hilang', kt.status === 'menunggu' && !kt.catatan, JSON.stringify(kt)); cek('adm diperiksa lagi', r.j.adm.status === 'diperiksa');
x = await adm.f('PUT', '/api/panitia/berkas/' + kt.id, { status: 'sesuai' }); r = await TJ.f('GET', '/api/pk/saya'); cek('lengkap = terdaftar', r.j.adm.status === 'lengkap' && r.j.adm.sesuai === 7 && r.j.adm.terdaftar === true, JSON.stringify(r.j.adm));
r = await adm.f('GET', '/api/panitia/pangkalan'); cek('daftar pangkalan memuat status terdaftar', r.j.find((p) => p.id === T.id).adm.terdaftar === true);
x = await upT('kta', mk.pdf()); cek('berkas sesuai tidak bisa diganti', x.s === 409, String(x.s));
x = await TJ.f('DELETE', '/api/pk/berkas/' + kt.id); cek('berkas sesuai tidak bisa dihapus', x.s === 409);
x = await adm.f('PUT', '/api/panitia/berkas/' + kt.id, { status: 'menunggu' }); x = await upT('kta', mk.pdf()); cek('dibuka lagi oleh panitia → bisa ganti', x.s === 200);
x = await TJ.f('DELETE', '/api/pk/berkas/' + (await TJ.f('GET', '/api/pk/saya')).j.berkas.find((b) => b.jenis === 'kta').id); cek('hapus oleh pembina', x.s === 200 && !x.j.berkas.some((b) => b.jenis === 'kta'));
r = await TJ.f('GET', '/api/pk/saya'); cek('adm kembali sebagian', r.j.adm.status === 'sebagian' && !r.j.adm.terdaftar);
// ZIP
let z = await adm.bin('/api/panitia/berkas.zip?pangkalan=' + T.id); cek('zip pangkalan', z.s === 200 && z.ct === 'application/zip' && z.buf.slice(0, 2).toString() === 'PK', `${z.s} ${z.ct}`);
fs.writeFileSync('/tmp/uji-berkas.zip', z.buf);
try { const o = execFileSync('python3', ['-c', "import zipfile,sys; z=zipfile.ZipFile('/tmp/uji-berkas.zip'); assert z.testzip() is None; print(len(z.namelist())); print('\\n'.join(z.namelist()))"]).toString().trim().split('\n'); cek('zip valid & 7 berkas', o[0] === '7', o.join('|')); cek('zip nama berfolder pangkalan', o.slice(1).every((n) => n.startsWith('Uji tari/')), o[1]); } catch (e) { cek('zip valid', false, e.message.slice(0, 200)); }
z = await adm.bin('/api/panitia/berkas.zip?lomba=tari'); cek('zip cabang', z.s === 200); z = await adm.bin('/api/panitia/berkas.zip'); cek('zip semua', z.s === 200);
z = await adm.bin('/api/panitia/berkas.zip?lomba=ngawur'); cek('zip cabang ngawur', z.s === 400);
z = await noAuth.bin('/api/panitia/berkas.zip'); cek('zip tanpa login', z.s === 401);
// admin hapus berkas
r = await adm.f('GET', '/api/panitia/berkas?lomba=tari'); const kontrol = r.j.rows.find((q) => q.pangkalan_id === T.id).berkas.pakta.id; const sebelum = files().length;
x = await adm.f('DELETE', '/api/panitia/berkas/' + kontrol); cek('admin hapus berkas', x.s === 200 && files().length === sebelum - 1);
// hapus pangkalan menghapus berkasnya
const sebelum2 = files().length; const nBerkasT = (await adm.f('GET', '/api/panitia/berkas?lomba=tari')).j.rows.find((q) => q.pangkalan_id === T.id).berkas;
x = await adm.f('DELETE', '/api/panitia/pangkalan/' + T.id); cek('hapus pangkalan', x.s === 200); cek('file berkas ikut terhapus', files().length === sebelum2 - Object.keys(nBerkasT).length, `${files().length} vs ${sebelum2} - ${Object.keys(nBerkasT).length}`);
// konkurensi: 64 pangkalan unggah 6 berkas paralel
console.log('   konkurensi unggah');
const par = []; for (const m of made.slice(0, 40).filter((q) => q !== T && q !== eP)) for (let rep = 0; rep < 2; rep++) for (const j of ['pakta', 'biodata', 'kta']) par.push(m.jar.up(`/api/pk/berkas?jenis=${j}&nama=p.pdf`, mk.pdf(1500 + Math.floor(Math.random() * 500))).then((q) => q.s));
const hasil = await Promise.all(par); cek('semua unggah paralel ok (termasuk jenis sama bersamaan)', hasil.every((s) => s === 200), JSON.stringify([...new Set(hasil)]));
const dbCount = (await adm.f('GET', '/api/panitia/berkas?lomba=semaphore')).j.rows.reduce((a, q) => a + Object.keys(q.berkas).length, 0); cek('data berkas konsisten', dbCount > 0);
// konsistensi disk ↔ DB
const totalDb = (await adm.f('GET', '/api/panitia/berkas')).j.rows.reduce((a, q) => a + Object.keys(q.berkas).length, 0);
{ const { DatabaseSync } = await import('node:sqlite'); const d = new DatabaseSync(path.join(DATA, 'lantara.db'), { readOnly: true });
  const inDb = new Set(d.prepare('SELECT file FROM berkas').all().map((q) => q.file)); const d2 = d.prepare('SELECT COUNT(DISTINCT pangkalan_id || \':\' || jenis) AS n FROM berkas').get().n; d.close(); const fl = files();
  cek('tiap file di disk punya baris DB (tanpa yatim)', fl.every((f) => inDb.has(f)), fl.filter((f) => !inDb.has(f)).join(','));
  cek('tiap baris DB punya file di disk', [...inDb].every((f) => fl.includes(f)), String(fl.length - inDb.size));
  cek('jumlah file = baris DB', fl.length === inDb.size, `${fl.length} vs ${inDb.size}`);
  cek('admin melihat semua baris DB', totalDb === inDb.size, `${totalDb} vs ${inDb.size}`);
  cek('satu baris per (pangkalan, jenis)', d2 === inDb.size, `${d2} vs ${inDb.size}`); }

// ============ 4. jendela karya & berkas independen ============
console.log('4. kunci cabang tidak mengganggu administrasi');
const S = made.find((m) => m.sub.join() === 'semaphore');
await adm.f('PUT', '/api/panitia/lomba/semaphore', { kunci: true });
x = await S.jar.up('/api/pk/berkas?jenis=formulir&nama=f.pdf', mk.pdf()); cek('berkas tetap bisa diunggah saat karya dikunci', x.s === 200, String(x.s));
x = await S.jar.f('POST', '/api/pk/karya', { lomba: 'semaphore', data: { judul: 'x' } }); cek('karya dikunci', x.s === 403);
await adm.f('PUT', '/api/panitia/lomba/semaphore', { kunci: false });
cek('Tari tanpa tanggal buka/tutup bawaan', (await adm.f('GET', '/api/panitia/lomba')).j.cfg.tari.buka === null);

// ============ 5. RESET TOTAL ============
console.log('5. reset total');
await adm.f('PUT', '/api/panitia/pengaturan', { pengumuman: 'Tes pengumuman', mode: 'simulasi', mulai: Date.now() + 3600000 });
await adm.f('PUT', '/api/panitia/lomba/poster', { buka: Date.now() + 1000, min_like: 123 });
const sesPk = made[0]; const oldCookie = { ...sesPk.jar.c };
r = await adm.f('POST', '/api/panitia/reset', { konfirmasi: 'reset', mode: 'total' }); cek('reset tanpa konfirmasi benar ditolak', r.s === 400);
r = await adm.f('GET', '/api/panitia/pangkalan'); const nSebelum = r.j.length; cek('data masih ada setelah ditolak', nSebelum > 60);
r = await adm.f('POST', '/api/panitia/reset', { konfirmasi: 'RESET', mode: 'total' }); cek('reset total ok', r.s === 200 && r.j.mode === 'total' && r.j.cadangan, JSON.stringify(r.j));
r = await adm.f('GET', '/api/panitia/pangkalan'); cek('pangkalan kosong', r.s === 200 && r.j.length === 0, String(r.j.length));
r = await adm.f('GET', '/api/panitia/peserta'); cek('peserta kosong', r.j.rows.length === 0);
for (const l of LOMBA) { r = await adm.f('GET', '/api/panitia/berkas?lomba=' + l.slug); cek('berkas kosong ' + l.slug, r.j.rows.length === 0); if (!l.cbt) { r = await adm.f('GET', '/api/panitia/karya?lomba=' + l.slug); cek('karya kosong ' + l.slug, r.j.rows.length === 0 && r.j.belum.length === 0); } }
cek('folder berkas kosong', files().length === 0, String(files().length));
r = await adm.f('GET', '/api/panitia/log?n=50'); cek('log hanya catatan reset', r.j.length === 1 && r.j[0].jenis === 'reset' && r.j[0].detail === 'TOTAL', JSON.stringify(r.j).slice(0, 200));
r = await adm.f('GET', '/api/panitia/pengaturan'); cek('pengumuman & jadwal bersih', !r.j.pengumuman && !r.j.mulai, JSON.stringify({ p: r.j.pengumuman, m: r.j.mulai }));
r = await adm.f('GET', '/api/panitia/lomba'); cek('cfg lomba default', r.j.cfg.poster.buka === null && r.j.cfg.poster.min_like === null && r.j.cfg.semaphore.min_like === defaultCfg().semaphore.min_like && !r.j.cfg.semaphore.kunci, JSON.stringify(r.j.cfg.poster));
cek('ringkasan semua 0', r.j.lomba.every((l) => l.ikut === 0 && Object.values(l.status).every((v) => v === 0) && Object.values(l.adm).every((v) => v === 0)));
r = await adm.f('GET', '/api/panitia/soal?paket=resmi'); cek('bank soal tetap', r.s === 200 && r.j.length === SOAL_AWAL && SOAL_AWAL > 0, String(r.j.length));
r = await adm.f('GET', '/api/panitia/lomba'); cek('admin tetap login', r.s === 200);
// cookie lama tidak berlaku bagi pangkalan baru
r = await adm.f('POST', '/api/panitia/pangkalan', { nama: 'Pangkalan Baru', lomba: ['lantara'], peserta: ['Satu', 'Dua'] }); const PB = r.j; cek('kode mulai dari PK001 lagi', PB.kode === 'PK001', PB.kode);
const stale = new Jar(); stale.c = oldCookie; r = await stale.f('GET', '/api/pk/saya'); cek('cookie pangkalan lama tidak berlaku', r.s === 401 || r.s === 409, String(r.s));
r = await adm.f('GET', '/api/panitia/peserta'); cek('kode peserta mulai lagi', r.j.rows[0].kode === 'LN00101', r.j.rows[0].kode);
const stale2 = new Jar(); stale2.c = { lnl_k: oldCookie.lnl_k }; r = await stale2.f('GET', '/api/pk/saya'); cek('cookie lama (hanya lnl_k) ditolak', r.s !== 200, String(r.s));
cek('cadangan sebelum reset ada', fs.readdirSync(path.join(DATA, 'cadangan')).some((f) => f.includes('sebelum-reset-total')));
// reset sesi saja tidak menyentuh pangkalan
r = await adm.f('POST', '/api/panitia/reset', { konfirmasi: 'RESET', mode: 'sesi' }); cek('reset sesi ok', r.s === 200 && r.j.mode === 'sesi');
r = await adm.f('GET', '/api/panitia/pangkalan'); cek('reset sesi mempertahankan pangkalan', r.j.length === 1);
r = await adm.f('POST', '/api/panitia/reset', { konfirmasi: 'RESET', peserta: true }); cek('flag lama peserta:true = total', r.j.mode === 'total'); r = await adm.f('GET', '/api/panitia/pangkalan'); cek('kosong lagi', r.j.length === 0);

console.log(`\nSelesai: ${ok} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
