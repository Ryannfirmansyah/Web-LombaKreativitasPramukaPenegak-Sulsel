// Menyiapkan data demo untuk presentasi: node scripts/siapkan-demo.js http://localhost:3000 <sandi-panitia> [--reset]
// --reset = RESET TOTAL dulu (cadangan otomatis dibuat). Membuat SATU pangkalan demo yang mengikuti 6 cabang + 10 peserta Lantara.
const BASE = process.argv[2] || 'http://localhost:3000'; const SANDI = process.argv[3]; const RESET = process.argv.includes('--reset');
let cookie = '';
async function f(m, u, b) { const r = await fetch(BASE + u, { method: m, headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: b ? JSON.stringify(b) : undefined }); const c = r.headers.getSetCookie?.() || []; if (c.length) cookie = c.map((x) => x.split(';')[0]).join('; '); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(`${m} ${u}: ${r.status} ${j.error || ''}`); return j; }
await f('POST', '/api/panitia/masuk', { sandi: SANDI });
if (RESET) { const r = await f('POST', '/api/panitia/reset', { konfirmasi: 'RESET', mode: 'total' }); console.log('Reset total selesai. Cadangan:', r.cadangan); }
const nama = ['Andi Muh. Fadil', 'Nurul Azizah', 'Muh. Rizky Ramadhan', 'St. Aisyah', 'Reski Amaliah', 'Ahmad Fauzan', 'Dewi Sartika', 'Ilham Syahputra', 'Fatimah Az-Zahra', 'Yusuf Mansyur'];
const pk = await f('POST', '/api/panitia/pangkalan', { nama: 'DEMO · SMAN 1 Contoh Makassar', gudep: '11.001-11.002', asal: 'Kota Makassar', pembina: 'Kak Demo', kontak: '0812-0000-0000', catatan: 'Data demo presentasi — hapus setelah acara', lomba: ['lantara', 'semaphore', 'tari', 'scoutpreneur', 'presentasi', 'poster'], peserta: nama });
const ps = await f('GET', '/api/panitia/peserta?pangkalan=' + pk.id);
console.log(`\nPANGKALAN DEMO\n  Alamat : ${BASE}/\n  Kode   : ${pk.kode}\n  PIN    : ${pk.pin}\n\nPESERTA LANTARA (login di halaman utama)`);
for (const p of ps.rows) console.log(`  ${p.nama.padEnd(24)} ${p.kode}  PIN ${p.pin}`);
