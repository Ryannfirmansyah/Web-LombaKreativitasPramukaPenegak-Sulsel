// Menjalankan seluruh uji API (alur, pendaftaran/berkas/reset, dan fuzz) pada server sementara.
// Pakai: npm test   (tambahkan --peramban untuk ikut menjalankan uji tampilan, butuh Playwright)
// Aman: tiap uji memakai server, port, dan folder data sementara. Data asli tidak tersentuh.
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FLAG = '--disable-warning=ExperimentalWarning';
const DAFTAR = [
  ['Alur ujian dan karya', 'uji-e2e.js', () => []],
  ['Pendaftaran, berkas, dan reset', 'uji-simulasi.js', (data) => [data]],
  ['Operasi acak (fuzz)', 'uji-acak.js', (data) => [data, '2000']],
];
if (process.argv.includes('--peramban')) DAFTAR.push(['Tampilan di HP dan laptop', 'uji-halaman.js', () => []]);

const portKosong = () => new Promise((ok, gagal) => { const s = net.createServer(); s.once('error', gagal); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const jalankan = (args, opsi) => new Promise((ok) => { spawn(process.execPath, [FLAG, ...args], { cwd: ROOT, stdio: 'inherit', ...opsi }).on('exit', (kode) => ok(kode ?? 1)); });
async function siap(base) {
  for (let i = 0; i < 75; i++) { try { await fetch(base); return true; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  return false;
}

let gagal = 0;
for (const [nama, skrip, args] of DAFTAR) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'lantara-uji-'));
  const port = await portKosong(); const base = `http://127.0.0.1:${port}`; const sandi = crypto.randomBytes(9).toString('hex');
  const server = spawn(process.execPath, [FLAG, path.join(ROOT, 'server.js')], { cwd: ROOT, stdio: 'ignore', env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: data, ADMIN_PASSWORD: sandi } });
  const berhenti = new Promise((r) => server.once('exit', r));
  console.log(`\n=== ${nama} (${skrip})`);
  const kode = (await siap(base)) ? await jalankan([path.join('scripts', skrip), base, sandi, ...args(data)]) : (console.log('Server uji tidak menyala.'), 1);
  if (kode) gagal++;
  server.kill(); await berhenti;
  fs.rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(gagal ? `\n${gagal} dari ${DAFTAR.length} kelompok uji GAGAL.` : `\nSemua ${DAFTAR.length} kelompok uji lulus.`);
process.exit(gagal ? 1 : 0);
