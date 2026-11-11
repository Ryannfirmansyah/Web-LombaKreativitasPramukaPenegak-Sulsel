// Uji acak (fuzz): ribuan operasi acak pada server uji, lalu cek invarian.
// Pakai: node scripts/uji-acak.js <base> <sandi> <folder-data> [jumlahOperasi] [seed]
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { LOMBA, berkasUntuk } from '../src/lomba.js';
const BASE = process.argv[2]; const SANDI = process.argv[3]; const DATA = process.argv[4]; const N = Number(process.argv[5] || 2000); let seed = Number(process.argv[6] || 12345);
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)]; const chance = (p) => rnd() < p;
let ok = 0, gagal = 0; const cek = (n, c, d = '') => { if (c) ok++; else { gagal++; if (gagal < 30) console.log('  ✗', n, d); } };
class Jar { constructor() { this.c = {}; } async raw(m, u, body, h = {}) { const r = await fetch(BASE + u, { method: m, headers: { Cookie: Object.entries(this.c).map(([k, v]) => k + '=' + v).join('; '), ...h }, body }); for (const sc of r.headers.getSetCookie?.() || []) { const [kv] = sc.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (/Max-Age=0/i.test(sc) || !v) delete this.c[k]; else this.c[k] = v; } const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j }; }
  f(m, u, b) { return this.raw(m, u, b === undefined ? undefined : JSON.stringify(b), b === undefined ? {} : { 'Content-Type': 'application/json' }); } up(u, buf) { return this.raw('POST', u, buf, { 'Content-Type': 'application/octet-stream' }); } }
const pdf = () => Buffer.from('%PDF-1.4\n' + 'x'.repeat(100 + Math.floor(rnd() * 3000)) + '\n%%EOF'); const junk = () => Buffer.from('bukan berkas ' + 'z'.repeat(50));
const slugs = LOMBA.map((l) => l.slug); const adm = new Jar();
let r = await adm.f('POST', '/api/panitia/masuk', { sandi: SANDI }); if (r.s !== 200) { console.log('login gagal'); process.exit(2); }
await adm.f('POST', '/api/panitia/reset', { konfirmasi: 'RESET', mode: 'total' });
const pks = []; // model lokal: {id, kode, pin, lomba:Set, peserta:n, jar, berkas:Map}
const ops = { buat: 0, ubah: 0, hapus: 0, peserta: 0, unggah: 0, junk: 0, hapusBerkas: 0, verif: 0, reset: 0, impor: 0 };
for (let i = 0; i < N; i++) {
  const o = rnd();
  try {
    if (o < 0.10 || !pks.length) { // buat
      const sub = slugs.filter(() => chance(0.4)); const n = sub.includes('lantara') ? Math.floor(rnd() * 5) : 0;
      const resp = await adm.f('POST', '/api/panitia/pangkalan', { nama: 'F' + i, lomba: sub, peserta: Array.from({ length: n }, (_, k) => 'P' + k) });
      cek('buat', resp.s === 200, JSON.stringify(resp.j)); if (resp.s === 200) pks.push({ id: resp.j.id, kode: resp.j.kode, pin: resp.j.pin, lomba: new Set(sub), peserta: n, jar: new Jar(), berkas: new Map() }); ops.buat++;
      // peserta tanpa lantara harus ditolak
      const bad = await adm.f('POST', '/api/panitia/pangkalan', { nama: 'X' + i, lomba: slugs.filter((s) => s !== 'lantara' && chance(0.5)), peserta: ['A'] }); cek('peserta tanpa lantara ditolak', bad.s === 400, String(bad.s));
    } else if (o < 0.22) { // ubah cabang
      const p = pick(pks); const sub = slugs.filter(() => chance(0.4)); const resp = await adm.f('PUT', '/api/panitia/pangkalan/' + p.id, { lomba: sub });
      const bolehCabut = !(p.lomba.has('lantara') && !sub.includes('lantara') && p.peserta > 0);
      cek('ubah cabang', bolehCabut ? resp.s === 200 : resp.s === 409, `${resp.s} peserta=${p.peserta}`); if (resp.s === 200) p.lomba = new Set(sub); ops.ubah++;
    } else if (o < 0.27) { // hapus pangkalan
      const k = Math.floor(rnd() * pks.length); const p = pks[k]; const resp = await adm.f('DELETE', '/api/panitia/pangkalan/' + p.id); cek('hapus pangkalan', resp.s === 200, String(resp.s)); if (resp.s === 200) pks.splice(k, 1); ops.hapus++;
    } else if (o < 0.40) { // tambah peserta (admin)
      const p = pick(pks); const resp = await adm.f('POST', '/api/panitia/peserta', { pangkalan_id: p.id, nama: 'Q' + i });
      cek('peserta admin', p.lomba.has('lantara') ? resp.s === 200 : resp.s === 409, `${resp.s} ${[...p.lomba]}`); if (resp.s === 200) p.peserta++; ops.peserta++;
    } else if (o < 0.50) { // tambah/hapus peserta lewat portal
      const p = pick(pks); if (!p.jar.c.lnl_k) await p.jar.f('POST', '/api/masuk', { kode: p.kode, pin: p.pin });
      const resp = await p.jar.f('POST', '/api/pk/peserta', { nama: 'R' + i }); const exp = p.lomba.has('lantara') ? (p.peserta < 12 ? 200 : 400) : 403; cek('peserta portal', resp.s === exp, `${resp.s} exp ${exp}`); if (resp.s === 200) p.peserta++; ops.peserta++;
    } else if (o < 0.72) { // unggah berkas
      const p = pick(pks); if (!p.jar.c.lnl_k) await p.jar.f('POST', '/api/masuk', { kode: p.kode, pin: p.pin });
      const semua = Object.keys({ surat_mandat: 1, formulir: 1, pakta: 1, biodata: 1, izin_ortu: 1, kta: 1, orisinalitas: 1, bukti_bayar: 1 });
      const k = pick(semua); const berlaku = berkasUntuk([...p.lomba]).some((b) => b.k === k); const baik = chance(0.85); const key = k;
      const resp = await p.jar.up(`/api/pk/berkas?jenis=${k}&nama=${encodeURIComponent('f' + i + '.pdf')}`, baik ? pdf() : junk());
      const dikunci = p.berkas.get(key) === 'sesuai';
      const exp = !berlaku ? 400 : dikunci ? 409 : baik ? 200 : 415; cek('unggah', resp.s === exp, `${resp.s} exp ${exp} ${k} ${[...p.lomba]}`);
      if (resp.s === 200) p.berkas.set(key, 'menunggu'); baik ? ops.unggah++ : ops.junk++;
    } else if (o < 0.80) { // verifikasi panitia
      const p = pick(pks); const rows = (await adm.f('GET', '/api/panitia/berkas')).j.rows || []; const row = rows.find((x) => x.pangkalan_id === p.id);
      if (row) { const js = Object.keys(row.berkas); if (js.length) { const j = pick(js); const st = pick(['sesuai', 'revisi', 'menunggu']); const resp = await adm.f('PUT', '/api/panitia/berkas/' + row.berkas[j].id, { status: st, catatan: st === 'revisi' ? 'perbaiki' : '' }); cek('verif', resp.s === 200, String(resp.s)); if (resp.s === 200) p.berkas.set(j, st); ops.verif++; } }
    } else if (o < 0.86) { // hapus berkas lewat pembina
      const p = pick(pks); if (!p.jar.c.lnl_k) await p.jar.f('POST', '/api/masuk', { kode: p.kode, pin: p.pin });
      const s = (await p.jar.f('GET', '/api/pk/saya')).j; const bs = s.berkas || []; if (bs.length) { const b = pick(bs); const resp = await p.jar.f('DELETE', '/api/pk/berkas/' + b.id); cek('hapus berkas pembina', b.status === 'sesuai' ? resp.s === 409 : resp.s === 200, `${resp.s} ${b.status}`); if (resp.s === 200) p.berkas.delete(b.jenis); ops.hapusBerkas++; }
    } else if (o < 0.90) { // impor CSV
      const nm = 'Imp' + i; const lom = pick(['', 'poster', 'lantara', '"tari,lantara"']); const resp = await adm.f('POST', '/api/panitia/pangkalan/impor', { csv: `pangkalan,lomba,nama\n${nm},${lom},Ana\n${nm},${lom},Bob\n` });
      cek('impor', resp.s === 200, String(resp.s)); const lt = lom === '' || lom.includes('lantara'); const list = (await adm.f('GET', '/api/panitia/pangkalan')).j; const row = list.find((x) => x.nama === nm);
      cek('impor lantara konsisten', row && (lt ? row.lomba.split(',').includes('lantara') && row.jumlah === 2 : !row.lomba.includes('lantara') && row.jumlah === 0), JSON.stringify(row));
      if (row) pks.push({ id: row.id, kode: row.kode, pin: row.pin, lomba: new Set(row.lomba.split(',').filter(Boolean)), peserta: row.jumlah, jar: new Jar(), berkas: new Map() }); ops.impor++;
    } else if (o < 0.905) { // reset total sesekali
      const resp = await adm.f('POST', '/api/panitia/reset', { konfirmasi: 'RESET', mode: 'total' }); cek('reset', resp.s === 200); pks.length = 0; ops.reset++;
    }
  } catch (e) { cek('tanpa pengecualian', false, e.message); }
  if (i % 100 === 99 || i === N - 1) { // cek invarian
    const list = (await adm.f('GET', '/api/panitia/pangkalan')).j; cek('jumlah pangkalan cocok model', list.length === pks.length, `${list.length} vs ${pks.length}`);
    for (const p of pks) { const row = list.find((x) => x.id === p.id); if (!row) { cek('pangkalan ada', false, String(p.id)); continue; }
      cek('cabang cocok', row.lomba.split(',').filter(Boolean).sort().join() === [...p.lomba].sort().join(), `${row.lomba} vs ${[...p.lomba]}`);
      cek('peserta>0 hanya bila Lantara', row.jumlah === 0 || row.lomba.includes('lantara'), `${row.nama} ${row.jumlah} ${row.lomba}`); cek('jumlah peserta cocok', row.jumlah === p.peserta, `${row.jumlah} vs ${p.peserta}`); }
    const d = new DatabaseSync(path.join(DATA, 'lantara.db'), { readOnly: true }); const inDb = new Set(d.prepare('SELECT file FROM berkas').all().map((q) => q.file)); const orphan = d.prepare('SELECT COUNT(*) AS n FROM peserta p WHERE NOT EXISTS (SELECT 1 FROM pangkalan k WHERE k.id = p.pangkalan_id AND (\',\' || k.lomba || \',\') LIKE \'%,lantara,%\')').get().n; d.close();
    const fl = fs.existsSync(path.join(DATA, 'berkas')) ? fs.readdirSync(path.join(DATA, 'berkas')) : [];
    cek('disk = DB', fl.length === inDb.size && fl.every((f) => inDb.has(f)), `${fl.length} vs ${inDb.size}`); cek('tidak ada peserta di pangkalan non-Lantara', orphan === 0, String(orphan));
  }
}
console.log('operasi:', JSON.stringify(ops)); console.log(`Selesai: ${ok} lulus, ${gagal} gagal`); process.exit(gagal ? 1 : 0);
