// Uji tampilan & alur lewat peramban: semua halaman utama di HP (375 px) dan laptop (1280 px),
// tanpa galat konsol dan tanpa geser-samping; alur pembina (berkas, karya) dan panitia (verifikasi, jadwal).
// Pakai: node scripts/uji-halaman.js http://127.0.0.1:3951 <sandi-panitia>
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const req = createRequire(import.meta.url);
let chromium;
for (const p of ['playwright', '/opt/npm-tools/node_modules/playwright']) { try { ({ chromium } = req(p)); break; } catch {} }
if (!chromium) { console.error('Playwright tidak ditemukan'); process.exit(2); }
const BASE = process.argv[2] || 'http://127.0.0.1:3951'; const SANDI = process.argv[3];
const SHOT = process.argv[4] || '';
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
await adm.f('POST', '/api/panitia/masuk', { sandi: SANDI });
const LOMBA = ['lantara', 'semaphore', 'tari', 'scoutpreneur', 'presentasi', 'poster'];
const pk = (await adm.f('POST', '/api/panitia/pangkalan', { nama: 'SIMULASI Halaman', lomba: LOMBA, peserta: ['Uji Halaman 1', 'Uji Halaman 2'] })).j;
const ps = (await adm.f('GET', '/api/panitia/peserta?pangkalan=' + pk.id)).j.rows;
await adm.f('PUT', '/api/panitia/pengaturan', { mode: 'simulasi', durasi: 20, lobi_menit: 10, mulai: Date.now() + 5 * 60000 });

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'uji-hal-'));
const pdf = path.join(tmp, 'surat-mandat.pdf'); fs.writeFileSync(pdf, '%PDF-1.4\n' + 'x'.repeat(4000) + '\n%%EOF');
const jpg = path.join(tmp, 'foto.jpg'); fs.writeFileSync(jpg, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000, 1)]));
const txt = path.join(tmp, 'bukan.pdf'); fs.writeFileSync(txt, 'ini bukan pdf sungguhan');

const browser = await chromium.launch();
const VP = { hp: { viewport: { width: 375, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, laptop: { viewport: { width: 1280, height: 860 } } };
async function ctxFor(vp, label) {
  const ctx = await browser.newContext(VP[vp]); ctx._vpw = VP[vp].viewport.width; const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push('console: ' + m.text()); });
  page.on('response', (r) => { const u = r.url(); if (r.status() >= 500) errs.push(`HTTP ${r.status()} ${u}`); });
  return { ctx, page, errs, label: `${label}@${vp}` };
}
async function periksa(t, nama) {
  await t.page.waitForTimeout(700);
  const W = t.ctx._vpw;
  const lebar = await t.page.evaluate((W) => {
    const scrollable = (el) => { for (let e = el.parentElement; e; e = e.parentElement) { const o = getComputedStyle(e).overflowX; if (o === 'auto' || o === 'scroll') return true; } return false; };
    const luar = [];
    for (const el of document.querySelectorAll('body *')) { const cs = getComputedStyle(el); if (cs.position === 'fixed' || cs.display === 'none' || cs.visibility === 'hidden') continue; const r = el.getBoundingClientRect(); if (r.width && r.right > W + 1 && !scrollable(el)) luar.push(el.tagName + '.' + [...el.classList].join('.')); }
    return { sw: document.documentElement.scrollWidth, w: W, luar: luar.slice(0, 5) };
  }, W);
  cek(`${nama} [${t.label}] tidak geser-samping`, lebar.sw <= W + 1 && !lebar.luar.length, JSON.stringify(lebar));
  if (SHOT) await t.page.screenshot({ path: path.join(SHOT, `${t.label}-${nama.replace(/[^a-z0-9]+/gi, '_')}.png`), fullPage: true });
}

for (const vp of ['hp', 'laptop']) {
  // --- publik
  const pub = await ctxFor(vp, 'publik');
  for (const u of ['/', '/lomba', '/lomba?c=lantara', '/lomba?c=tari', '/lomba?c=poster', '/layar']) { await pub.page.goto(BASE + u); await periksa(pub, 'publik ' + u); }
  cek(`publik [${vp}] tanpa galat`, pub.errs.length === 0, pub.errs.join(' | '));
  await pub.ctx.close();

  // --- pembina
  const pb = await ctxFor(vp, 'pembina');
  await pb.page.goto(BASE + '/'); await pb.page.fill('#kode', pk.kode); await pb.page.fill('#pin', pk.pin); await pb.page.click('#loginBtn');
  await pb.page.waitForURL('**/portal**'); await pb.page.waitForSelector('.adm-item:visible');
  await periksa(pb, 'portal pendaftaran');
  if (vp === 'hp') {
    // unggah berkas: pdf sah, foto sah, berkas palsu ditolak
    await pb.page.setInputFiles('.adm-item[data-jenis="surat_mandat"] input[type=file]', pdf);
    cek('unggah surat mandat (PDF)', await pb.page.waitForSelector('.adm-item[data-jenis="surat_mandat"].ada', { timeout: 10000 }).then(() => true).catch(() => false));
    await pb.page.setInputFiles('.adm-item[data-jenis="kta"] input[type=file]', jpg);
    cek('unggah KTA (foto)', await pb.page.waitForSelector('.adm-item[data-jenis="kta"].ada', { timeout: 10000 }).then(() => true).catch(() => false));
    await pb.page.setInputFiles('.adm-item[data-jenis="pakta"] input[type=file]', txt);
    await pb.page.waitForTimeout(1200);
    cek('berkas palsu (.pdf isinya teks) ditolak', !(await pb.page.$('.adm-item[data-jenis="pakta"].ada')) && /tidak didukung/i.test(await pb.page.textContent('body')));
  }
  for (const tab of ['Lantara', 'Semaphore', 'Tari', 'Scoutpreneur', 'Presentasi', 'Poster']) {
    await pb.page.click(`.pt-tab:has-text("${tab}")`); await periksa(pb, 'portal tab ' + tab);
  }
  if (vp === 'laptop') {
    // kirim karya poster lewat formulir
    await pb.page.click('.pt-tab:has-text("Poster")');
    const form = pb.page.locator('.pt-pane:not([hidden]) section.kf').first();
    const fields = form.locator('label.field');
    const n = await fields.count();
    for (let i = 0; i < n; i++) {
      const lab = (await fields.nth(i).locator('span').first().textContent()) || '';
      const inp = fields.nth(i).locator('input, textarea').first();
      if (/instagram/i.test(lab)) await inp.fill('https://www.instagram.com/p/SIMULASI' + Date.now().toString(36) + '/');
      else if (/canva/i.test(lab)) await inp.fill('https://www.canva.com/design/DAF-simulasi/view');
      else if (/nama|pembuat|anggota/i.test(lab)) await inp.fill('Uji Halaman 1\nUji Halaman 2');
      else if (await inp.getAttribute('type') === 'url') await inp.fill('https://example.com/simulasi');
      else await inp.fill('Poster Simulasi Budaya Sulsel');
    }
    await form.locator('button:has-text("Kirim karya")').click();
    await pb.page.click('.modal-wrap button:has-text("Kirim karya")');
    await pb.page.waitForTimeout(1500);
    const kirimOk = /Terkirim|Menunggu|Diperiksa|dikirim/i.test(await form.textContent());
    cek('kirim karya Poster lewat formulir', kirimOk, (await form.locator('.alert, .kf-msg, p[hidden=false]').allTextContents()).join('|') + ' ' + (await form.textContent()).slice(0, 300));
  }
  cek(`pembina [${vp}] tanpa galat`, pb.errs.length === 0, pb.errs.join(' | '));
  await pb.ctx.close();

  // --- peserta (ruang tunggu)
  const pp = await ctxFor(vp, 'peserta');
  await pp.page.goto(BASE + '/'); await pp.page.fill('#kode', ps[vp === 'hp' ? 0 : 1].kode); await pp.page.fill('#pin', ps[vp === 'hp' ? 0 : 1].pin); await pp.page.click('#loginBtn');
  await pp.page.waitForURL('**/ujian**'); await pp.page.waitForSelector('.lobby');
  await periksa(pp, 'ujian ruang tunggu');
  cek(`peserta [${vp}] tanpa galat`, pp.errs.length === 0, pp.errs.join(' | '));
  await pp.ctx.close();

  // --- panitia
  const pa = await ctxFor(vp, 'panitia');
  await pa.page.goto(BASE + '/panitia'); await pa.page.fill('input[type=password]', SANDI); await pa.page.keyboard.press('Enter'); await pa.page.waitForTimeout(1200);
  const views = ['ringkasan', 'pangkalan', 'berkas', 'lomba', 'lantara', 'jadwal', 'pantau', 'soal', 'rekap', 'analisis', 'final', 'pengaturan', 'log', 'layar', 'karya?lomba=poster', 'berkas?lomba=lantara'];
  for (const v of views) { await pa.page.goto(BASE + '/panitia#' + v); await pa.page.waitForTimeout(900); await periksa(pa, 'panitia #' + v); }
  if (vp === 'laptop') {
    // verifikasi berkas: tandai sesuai lewat UI
    await pa.page.goto(BASE + '/panitia#berkas'); await pa.page.waitForSelector('.bk-cell');
    await pa.page.click('.bk-cell >> nth=0'); await pa.page.waitForSelector('.modal-wrap');
    await pa.page.click('.modal-wrap button:has-text("Tandai sesuai")'); await pa.page.waitForTimeout(1200);
    const v1 = (await adm.f('GET', '/api/panitia/berkas')).j.rows.find((x) => x.pangkalan_id === pk.id);
    cek('panitia menandai berkas sesuai lewat UI', Object.values(v1.berkas).some((b) => b.status === 'sesuai'), JSON.stringify(v1.adm));
    // revisi tanpa catatan ditolak
    await pa.page.click('.bk-cell.nila >> nth=0'); await pa.page.waitForSelector('.modal-wrap');
    await pa.page.click('.modal-wrap button:has-text("Perlu revisi")'); await pa.page.waitForTimeout(800);
    cek('revisi tanpa catatan ditolak', /catatan/i.test(await pa.page.textContent('body')));
    await pa.page.keyboard.press('Escape').catch(() => {});
    // jadwal: tombol perpanjang & cadangkan tersedia
    await pa.page.goto(BASE + '/panitia#lantara'); await pa.page.waitForTimeout(1000);
    cek('ringkasan Lantara menampilkan kontrol ujian (Buka sekarang)', /Buka sekarang/i.test(await pa.page.textContent('body')));
  }
  cek(`panitia [${vp}] tanpa galat`, pa.errs.length === 0, pa.errs.join(' | '));
  await pa.ctx.close();
}
// cetak kartu akun
const ct = await ctxFor('laptop', 'cetak');
await ct.page.goto(BASE + '/panitia'); await ct.page.fill('input[type=password]', SANDI); await ct.page.keyboard.press('Enter'); await ct.page.waitForTimeout(1000);
await ct.page.goto(BASE + '/cetak?jenis=kartu'); await periksa(ct, 'cetak kartu');
cek('cetak tanpa galat', ct.errs.length === 0, ct.errs.join(' | '));
await browser.close();
console.log(`\nSelesai: ${ok} lulus, ${gagal} gagal`);
process.exit(gagal ? 1 : 0);
