// Uji 5 skenario simulasi (peramban sungguhan + API), di server uji TERPISAH.
// Pakai: node scripts/uji-skenario.js http://127.0.0.1:3941 <sandi-panitia>
// Butuh Playwright (npm i -D playwright). Tidak menyentuh data asli bila server uji memakai DATA_DIR sementara.
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
let chromium;
for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright']) { try { ({ chromium } = req(p)); break; } catch {} }
if (!chromium) { console.error('Playwright tidak ditemukan'); process.exit(2); }

const BASE = process.argv[2] || 'http://127.0.0.1:3941'; const SANDI = process.argv[3];
let ok = 0, gagal = 0; const cek = (n, c, d = '') => { if (c) ok++; else { gagal++; console.log('  ✗', n, d); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class Jar {
  constructor() { this.c = {}; }
  async f(m, u, b) {
    const r = await fetch(BASE + u, { method: m, headers: { 'Content-Type': 'application/json', Cookie: Object.entries(this.c).map(([k, v]) => k + '=' + v).join('; ') }, body: b ? JSON.stringify(b) : undefined });
    for (const sc of r.headers.getSetCookie?.() || []) { const [kv] = sc.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (/Max-Age=0/i.test(sc) || !v) delete this.c[k]; else this.c[k] = v; }
    const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j };
  }
}
const adm = new Jar();
const until = async (fn, ms = 20000, step = 400) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch {} await sleep(step); } return null; };
const pantau = async () => (await adm.f('GET', '/api/panitia/pantau')).j;
const row = async (kode) => (await pantau()).rows.find((r) => r.kode === kode);

let r = await adm.f('POST', '/api/panitia/masuk', { sandi: SANDI }); cek('panitia masuk', r.s === 200);
// soal latihan 20 & pengaturan
const soal = Array.from({ length: 20 }, (_, i) => ({ no: i + 1, kategori: ['Kepramukaan', 'Budaya & Sejarah Sulsel', 'Literasi & Wawasan Kebangsaan', 'Penalaran Logika & Umum'][i % 4], tingkat: ['Mudah', 'Sedang', 'Sulit'][i % 3], teks: `Soal latihan ${i + 1}?`, opsi: ['A benar', 'B', 'C', 'D'], kunci: 0 }));
r = await adm.f('POST', '/api/panitia/soal/impor', { paket: 'simulasi', ganti: true, data: soal }); cek('impor soal latihan', r.s === 200 && r.j.jumlah === 20);
const LOMBA = ['lantara', 'semaphore', 'tari', 'scoutpreneur', 'presentasi', 'poster'];
const peserta = [];
for (const [i, n] of [[1, 10], [2, 10], [3, 10], [4, 10]]) {
  const pk = (await adm.f('POST', '/api/panitia/pangkalan', { nama: `SIMULASI ${i}`, lomba: LOMBA, peserta: Array.from({ length: n }, (_, k) => `Uji ${i}-${k + 1}`) })).j;
  const ps = (await adm.f('GET', '/api/panitia/peserta?pangkalan=' + pk.id)).j.rows;
  peserta.push(...ps.map((p) => ({ ...p, pk })));
}
cek('40 peserta dibuat', peserta.length === 40);
const DUR = 2.5; // menit
const MULAI = Date.now() + 40000;
r = await adm.f('PUT', '/api/panitia/pengaturan', { mode: 'simulasi', durasi: DUR, lobi_menit: 1, tenggang_detik: 15, mulai: MULAI, tampilkan_nilai: false }); cek('jadwal diatur', r.s === 200);

const browser = await chromium.launch();
const errors = [];
async function pesertaPage(p, mobile) {
  const ctx = await browser.newContext(mobile ? { viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 860 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`[${p.kode}] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR_INTERNET_DISCONNECTED/.test(m.text())) errors.push(`[${p.kode}] console: ${m.text()}`); });
  await page.goto(BASE + '/');
  await page.fill('#kode', p.kode); await page.fill('#pin', p.pin); await page.click('#loginBtn');
  await page.waitForURL('**/ujian**', { timeout: 15000 });
  await page.waitForSelector('.pakta input[type=checkbox]', { timeout: 15000 });
  return { ctx, page, p };
}

// ---------------- SKENARIO 2 (awal): status sebelum masuk
const P = peserta.slice(0, 6); const API = peserta.slice(6, 38); const TIDAK = peserta.slice(38);
let pr = await pantau();
cek('S2 status awal "belum masuk"', pr.rows.filter((x) => x.st.k === 'belum').length === 40, JSON.stringify(pr.rows.map((x) => x.st.k)));

// ---------------- SKENARIO 1: 6 peramban + 32 sesi API serentak
const pages = await Promise.all(P.map((p, i) => pesertaPage(p, i % 2 === 1)));
for (const { page } of pages) await page.check('.pakta input[type=checkbox]');
const jars = await Promise.all(API.map(async (p) => { const j = new Jar(); const x = await j.f('POST', '/api/masuk', { kode: p.kode, pin: p.pin }); await j.f('POST', '/api/setuju', {}); await j.f('POST', '/api/denyut', { blur: 0 }); return { j, p, ok: x.s === 200 }; }));
cek('S1 32 sesi API masuk', jars.every((x) => x.ok));
pr = await pantau();
const ruang = pr.rows.filter((x) => x.st.k === 'ruang').length;
cek('S2 status "di ruang tunggu" untuk yang sudah masuk', ruang >= 36, `ruang=${ruang} ${JSON.stringify(pr.rows.map((x) => x.st.k))}`);

// panitia: halaman pantau di peramban (berubah tanpa dimuat ulang)
const actx = await browser.newContext({ viewport: { width: 1366, height: 900 } }); const apage = await actx.newPage();
apage.on('pageerror', (e) => errors.push(`[panitia] ${e.message}`));
await apage.goto(BASE + '/panitia'); await apage.fill('input[type=password]', SANDI); await apage.keyboard.press('Enter'); await apage.waitForTimeout(1200);
await apage.goto(BASE + '/panitia#pantau'); await apage.waitForTimeout(1500);
const sebelum = await apage.textContent('body');
cek('S2 panel pantau menampilkan ruang tunggu', /ruang tunggu/i.test(sebelum));

// tunggu ujian mulai → peramban otomatis masuk soal
await sleep(Math.max(0, MULAI - Date.now() + 1500));
const masukSoal = await Promise.all(pages.map(({ page }) => page.waitForSelector('.opt', { timeout: 20000 }).then(() => true).catch(() => false)));
cek('S1 semua peramban otomatis masuk soal', masukSoal.every(Boolean), JSON.stringify(masukSoal));
// API mulai serentak
const mulai = await Promise.all(jars.map(({ j }) => j.f('POST', '/api/mulai', {})));
cek('S1 32 sesi API mulai serentak', mulai.every((x) => x.s === 200 && x.j.urutan), JSON.stringify(mulai.filter((x) => x.s !== 200).map((x) => x.j)).slice(0, 200));

async function jawab(page, n) { for (let i = 0; i < n; i++) { await page.click('.opt >> nth=0'); await page.waitForTimeout(120); if (await page.isEnabled('.navbtn >> nth=1')) await page.click('.navbtn >> nth=1'); } }
// API: jawab terus-menerus (beban serentak)
let apiStop = false; const apiLoop = (async () => {
  const st = new Map(); jars.forEach((x, i) => st.set(x, { j: {}, seq: 0, ids: mulai[i].j.urutan.order }));
  while (!apiStop) {
    await Promise.all(jars.map(async (x) => { const s = st.get(x); if (s.done) return; const id = s.ids[Object.keys(s.j).length]; if (id === undefined) return; s.j[id] = 0; s.seq++; await x.j.f('POST', '/api/jawab', { j: s.j, r: [], seq: s.seq, blur: 0 }); }));
    await sleep(2500);
  }
  return st;
})();

const [A, B, C, D, E, F] = pages;
// ---------------- SKENARIO 2: status mengerjakan & jumlah terjawab
await jawab(A.page, 5);
const rA = await until(async () => { const x = await row(A.p.kode); return x.st.k === 'mengerjakan' && x.dijawab === 5 ? x : null; });
cek('S2 status "mengerjakan" & 5 terjawab tercatat', !!rA, JSON.stringify(await row(A.p.kode)));
const tampil = await until(async () => /Mengerjakan/.test(await apage.textContent('body')), 15000);
cek('S2 panel pantau berubah sendiri ke "Mengerjakan" (tanpa muat ulang)', !!tampil);

// ---------------- SKENARIO 3: koneksi terputus
await jawab(B.page, 2);
await until(async () => (await row(B.p.kode)).dijawab === 2);
await B.ctx.setOffline(true);
await jawab(B.page, 3);
const offBanner = await until(async () => B.page.isVisible('#offline'), 15000);
cek('S3 peringatan "offline" tampil', !!offBanner);
await sleep(1500);
cek('S3 saat offline server masih 2 jawaban', (await row(B.p.kode)).dijawab === 2);
await B.ctx.setOffline(false);
const sinkron = await until(async () => (await row(B.p.kode)).dijawab === 5, 25000);
cek('S3 setelah tersambung lagi, 5 jawaban tersinkron', !!sinkron, JSON.stringify(await row(B.p.kode)));
// putus lagi, jawab 2, tutup halaman, buka lagi saat online → jawaban lokal ikut terkirim
await B.ctx.setOffline(true); await jawab(B.page, 2); await sleep(300);
await B.page.close({ runBeforeUnload: false }); await B.ctx.setOffline(false);
const B2 = await B.ctx.newPage(); B2.on('pageerror', (e) => errors.push(`[B2] ${e.message}`));
await B2.goto(BASE + '/ujian'); await B2.waitForSelector('.opt', { timeout: 15000 });
const pulih = await until(async () => (await row(B.p.kode)).dijawab === 7, 20000);
cek('S3 buka ulang halaman: jawaban saat offline (tersimpan lokal) ikut terkirim', !!pulih, JSON.stringify(await row(B.p.kode)));

// ---------------- SKENARIO 4: pindah tab / aplikasi
await jawab(C.page, 1);
await C.page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
await sleep(1800);
await C.page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); });
// pindah ke jendela/tab lain sungguhan
const lain = await C.ctx.newPage(); await lain.goto(BASE + '/'); await lain.bringToFront(); await sleep(1200); await C.page.bringToFront(); await lain.close();
const tab = await until(async () => { const x = await row(C.p.kode); return x.keluar_tab >= 1 ? x : null; }, 15000);
cek('S4 pindah tab tercatat (keluar_tab ≥ 1)', !!tab, JSON.stringify(await row(C.p.kode)));
const log = (await adm.f('GET', '/api/panitia/log?n=500')).j;
cek('S4 log "keluar-tab" tercatat', log.some((l) => l.jenis === 'keluar-tab' && l.kode === C.p.kode));
await apage.reload(); await apage.waitForTimeout(1500);
cek('S4 panel pantau menampilkan kolom/angka pindah tab', /pindah|tab/i.test(await apage.textContent('body')));

// ---------------- SKENARIO 5a: kirim manual
await jawab(D.page, 3);
await D.page.click('.finish-btn').catch(async () => { await D.page.click('.grid-btn'); await D.page.click('.finish-btn'); });
await D.page.check('.modal-wrap input[type=checkbox]'); await D.page.click('.modal-wrap button:has-text("Kirim jawaban")');
await D.page.waitForSelector('.done', { timeout: 15000 });
const rD = await row(D.p.kode);
cek('S5a kirim manual → selesai, 3 jawaban tersimpan', rD.status === 'selesai' && rD.cara === 'manual' && rD.dijawab === 3, JSON.stringify(rD));
// login ulang setelah selesai tidak bisa mengerjakan lagi
const D2 = await D.ctx.newPage(); await D2.goto(BASE + '/ujian'); await D2.waitForSelector('.done', { timeout: 15000 }).catch(() => {});
cek('S5a buka lagi setelah kirim → tetap halaman selesai', await D2.isVisible('.done'));
// setengah peserta API kirim manual
const half = jars.slice(0, 16);
const kirim = await Promise.all(half.map(({ j }) => j.f('POST', '/api/selesai', {})));
cek('S5a 16 peserta API kirim manual', kirim.every((x) => x.s === 200 && x.j.status === 'selesai'), JSON.stringify(kirim.map((x) => x.j.status)));

// ---------------- SKENARIO 5b: menutup halaman saat mengerjakan → otomatis terkirim saat waktu habis
await jawab(E.page, 4);
await until(async () => (await row(E.p.kode)).dijawab === 4);
await E.ctx.close();
// ---------------- SKENARIO 5c: tetap di halaman sampai waktu habis (F & A) → terkirim otomatis
await jawab(F.page, 2);
const sisa = MULAI + DUR * 60000 - Date.now();
console.log(`  … menunggu waktu habis (${Math.round(sisa / 1000)} dtk)`);
await sleep(Math.max(0, sisa + 4000));
const doneF = await F.page.waitForSelector('.done', { timeout: 30000 }).then(() => true).catch(() => false);
cek('S5c peramban yang masih terbuka otomatis mengirim saat waktu habis', doneF);
apiStop = true; await apiLoop;
await sleep(20000); // tenggang 15 dtk + sapuan 2 dtk
pr = await pantau();
const rE = pr.rows.find((x) => x.kode === E.p.kode), rF = pr.rows.find((x) => x.kode === F.p.kode), rA2 = pr.rows.find((x) => x.kode === A.p.kode);
cek('S5b halaman ditutup → otomatis selesai dengan 4 jawaban', rE.status === 'selesai' && rE.cara === 'otomatis' && rE.dijawab === 4, JSON.stringify(rE));
cek('S5c waktu habis → otomatis, 2 jawaban', rF.status === 'selesai' && rF.cara === 'otomatis' && rF.dijawab === 2, JSON.stringify(rF));
cek('S5c peserta A selesai otomatis dengan 5 jawaban', rA2.status === 'selesai' && rA2.dijawab === 5, JSON.stringify(rA2));
const masihJalan = pr.rows.filter((x) => x.status === 'mengerjakan');
cek('S5 tidak ada sesi tertinggal "mengerjakan"', masihJalan.length === 0, JSON.stringify(masihJalan.map((x) => x.kode)));
cek('S2 yang tidak pernah masuk berstatus "tidak mengerjakan"', TIDAK.every((p) => pr.rows.find((x) => x.kode === p.kode).st.k === 'tidak'));
const rk = (await adm.f('GET', '/api/panitia/rekap')).j;
cek('rekap terhitung 4 pangkalan', rk.pangkalan.filter((p) => p.nama.startsWith('SIMULASI')).length === 4);
cek('S2 panel pantau menampilkan "Selesai"', await until(async () => /Selesai/.test(await apage.textContent('body')), 15000));

await browser.close();
cek('tidak ada galat JavaScript di peramban', errors.length === 0, errors.slice(0, 8).join(' | '));
console.log(`\nSelesai: ${ok} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
