// Berkas administrasi: validasi isi berkas (magic bytes), penamaan aman, dan pembuat ZIP tanpa kompresi (tanpa dependensi).
import zlib from 'node:zlib';

// Kenali jenis berkas dari byte awalnya — ekstensi/Content-Type dari klien tidak dipercaya.
export function sniff(b) {
  if (!b || b.length < 12) return null;
  if (b.subarray(0, 5).toString('latin1') === '%PDF-') return { mime: 'application/pdf', ext: '.pdf' };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { mime: 'image/jpeg', ext: '.jpg' };
  if (b[0] === 0x89 && b.subarray(1, 4).toString('latin1') === 'PNG' && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return { mime: 'image/png', ext: '.png' };
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return { mime: 'image/webp', ext: '.webp' };
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WAVE') return { mime: 'audio/wav', ext: '.wav' };
  if (b.subarray(0, 3).toString('latin1') === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 0x06) !== 0)) return { mime: 'audio/mpeg', ext: '.mp3' };
  return null;
}

// Nama berkas yang aman untuk ditampilkan/diunduh (tanpa path, karakter kontrol, atau panjang berlebih).
export function namaAman(s, ext = '') {
  let n = String(s || '').normalize('NFC').replace(/[\\/\u0000-\u001f\u007f"<>|:*?]/g, '_').replace(/\s+/g, ' ').trim().replace(/^\.+/, '');
  n = n.replace(/\.[A-Za-z0-9]{1,5}$/, '');
  if (!n) n = 'berkas';
  return n.slice(0, 80) + ext;
}

// Untuk jalur di dalam ZIP / nama pangkalan.
export const slugNama = (s) => String(s || '').normalize('NFC').replace(/[\\/\u0000-\u001f\u007f"<>|:*?]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'pangkalan';

const crc32 = zlib.crc32 || ((buf) => { let c, crc = 0xffffffff; for (let i = 0; i < buf.length; i++) { c = (crc ^ buf[i]) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = (crc >>> 8) ^ c; } return (crc ^ 0xffffffff) >>> 0; });

// entries: [{ name: 'folder/berkas.pdf', data: Buffer, date?: ms }]
export function zipStore(entries) {
  const parts = []; const central = []; let offset = 0;
  const seen = new Set();
  for (const e of entries) {
    let name = String(e.name).replace(/^\/+/, ''); const base = name;
    for (let i = 2; seen.has(name.toLowerCase()); i++) name = base.replace(/(\.[^./]+)?$/, ` (${i})$1`);
    seen.add(name.toLowerCase());
    const nb = Buffer.from(name, 'utf8'); const data = e.data; const crc = crc32(data);
    const d = new Date(e.date || Date.now());
    const dosTime = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1);
    const dosDate = (Math.max(0, d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(0, 8);
    lh.writeUInt16LE(dosTime, 10); lh.writeUInt16LE(dosDate, 12); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22);
    lh.writeUInt16LE(nb.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, nb, data);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(0, 10);
    ch.writeUInt16LE(dosTime, 12); ch.writeUInt16LE(dosDate, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24);
    ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(offset, 42);
    central.push(ch, nb);
    offset += lh.length + nb.length + data.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}
