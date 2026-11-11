// Uji beban: menjalankan server terpisah (data sementara) lalu mensimulasikan ratusan peserta serentak.
// Pakai: npm run uji-beban -- --peserta 600 --menit 2
// Tidak menyentuh data asli di folder data/.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? Number(process.argv[i + 1]) : d; };
const N = arg('peserta', 600); const PER = 12; const MENIT = arg('menit', 2); const PORT = arg('port', 3901);
const SIMPAN_TIAP = arg('simpan', 4); // rata-rata detik antar jawaban
const B = `http://127.0.0.1:${PORT}`;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lantara-uji-'));

const lat = []; const errs = new Map(); let reqs = 0;
async function call(method, url, body, cookie) {
  const t0 = performance.now(); reqs++;
  try {
    const r = await fetch(B + url, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const txt = await r.text(); lat.push(performance.now() - t0);
    if (!r.ok) { const k = `${r.status} ${url}`; errs.set(k, (errs.get(k) || 0) + 1); }
    return { r, data: txt ? JSON.parse(txt) : null, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
  } catch (e) { const k = `NET ${url} ${e.cause?.code || e.message}`; errs.set(k, (errs.get(k) || 0) + 1); lat.push(performance.now() - t0); return { r: null, data: null }; }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] || 0; };

async function main() {
  console.log(`\n  Uji beban Laga Nalar Lantara — ${N} peserta, ujian ${MENIT} menit\n  Data sementara: ${tmp}\n`);
  const srv = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(ROOT, 'server.js')], { env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: tmp, ADMIN_PASSWORD: 'uji-beban-123' }, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise((res) => srv.stdout.on('data', (d) => { if (String(d).includes('siap')) res(); }));
  try {
    const adm = (await call('POST', '/api/panitia/masuk', { sandi: 'uji-beban-123' })).cookie;
    for (let i = 0; i < Math.ceil(N / PER); i++) {
      const names = Array.from({ length: Math.min(PER, N - i * PER) }, (_, j) => `Peserta ${i + 1}-${j + 1}`);
      await call('POST', '/api/panitia/pangkalan', { nama: `Pangkalan Uji ${String(i + 1).padStart(3, '0')}`, lomba: ['lantara'], peserta: names, pakta: true }, adm);
    }
    const akun = (await call('GET', '/api/panitia/peserta', null, adm)).data.rows;
    const mulai = Date.now() + 20000 + N * 8; // beri waktu login dulu
    await call('PUT', '/api/panitia/pengaturan', { mulai, durasi: MENIT, lobi_menit: 30 }, adm);
    console.log(`  ${akun.length} akun dibuat. Ujian serentak mulai ${new Date(mulai).toLocaleTimeString('id-ID')}…`);

    const t0 = Date.now(); lat.length = 0; reqs = 0;
    let selesai = 0; let mulaiOk = 0; let simpan = 0;
    await Promise.all(akun.map(async (a, idx) => {
      await sleep(Math.random() * Math.max(1000, mulai - Date.now() - 6000));
      const login = await call('POST', '/api/masuk', { kode: a.kode, pin: a.pin }); const ck = login.cookie;
      if (!ck) return;
      await call('POST', '/api/setuju', {}, ck);
      await call('GET', '/api/paket', null, ck);
      await sleep(Math.max(0, mulai - Date.now()) + Math.random() * 900);
      const m = await call('POST', '/api/mulai', {}, ck); if (!m.data?.urutan) return; mulaiOk++;
      const ids = m.data.urutan.order; const j = {}; let seq = 0;
      const akhir = m.data.berakhir - 3000 - Math.random() * 15000;
      let nextHb = Date.now() + 25000;
      while (Date.now() < akhir && Object.keys(j).length < ids.length) {
        await sleep(SIMPAN_TIAP * 1000 * (0.4 + Math.random() * 1.2));
        j[ids[Object.keys(j).length]] = Math.floor(Math.random() * 4); seq++;
        await call('POST', '/api/jawab', { j, r: [], seq, blur: 0 }, ck); simpan++;
        if (Date.now() > nextHb) { nextHb += 25000; await call('POST', '/api/denyut', { blur: 0 }, ck); }
      }
      if (idx % 5 !== 0) { await call('POST', '/api/selesai', { j, r: [], seq: seq + 1 }, ck); selesai++; } // 20% dibiarkan auto-submit
    }));
    await sleep(25000); // tunggu auto-submit server
    const rk = (await call('GET', '/api/panitia/rekap', null, adm)).data;
    const pan = (await call('GET', '/api/panitia/pantau', null, adm)).data;
    const dur = (Date.now() - t0) / 1000;
    const st = pan.rows.reduce((o, r) => ((o[r.status || 'belum'] = (o[r.status || 'belum'] || 0) + 1), o), {});
    console.log(`\n  Hasil (${dur.toFixed(0)} dtk):`);
    console.log(`  • Permintaan: ${reqs} (${(reqs / dur).toFixed(0)}/dtk rata-rata), simpan jawaban: ${simpan}`);
    console.log(`  • Latensi  p50 ${pct(lat, 50).toFixed(1)} ms · p95 ${pct(lat, 95).toFixed(1)} ms · p99 ${pct(lat, 99).toFixed(1)} ms · maks ${Math.max(...lat).toFixed(0)} ms`);
    console.log(`  • Masuk soal serentak: ${mulaiOk}/${akun.length}; kirim manual ${selesai}; status akhir: ${JSON.stringify(st)}`);
    console.log(`  • Pangkalan di rekap: ${rk.pangkalan.length}, finalis: ${rk.pangkalan.filter((p) => p.finalis).map((p) => p.nama).join(', ')}`);
    console.log(`  • Galat: ${errs.size ? [...errs].map(([k, v]) => `${k} ×${v}`).join('; ') : 'tidak ada'}\n`);
  } finally { srv.kill('SIGTERM'); await sleep(500); fs.rmSync(tmp, { recursive: true, force: true }); }
}
main().catch((e) => { console.error(e); process.exit(1); });
