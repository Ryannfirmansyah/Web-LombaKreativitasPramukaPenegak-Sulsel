// Pembaca jumlah like dari halaman publik Instagram (upaya terbaik — Instagram sering membatasi akses otomatis).
// Cara kerja: meminta halaman publik postingan dengan agen pengguna "pratinjau tautan" lalu membaca meta og:description
// (“1,234 likes, 56 comments …”) atau JSON tertanam. Jika diblokir/disembunyikan, hasilnya galat dan panitia mengisi manual.
import { parseIg } from './lomba.js';

const UA = ['facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'Mozilla/5.0 (compatible; Twitterbot/1.0)'];

export function parseAngka(s) {
  if (s == null) return null;
  let t = String(s).trim().toLowerCase().replace(/\s+/g, '');
  const m = t.match(/^([\d.,]+)(k|m|rb|jt|b)?$/);
  if (!m) return null;
  let num = m[1]; const suf = m[2];
  if (suf) {
    // “1,2K” / “1.2K” → desimal; “1,2rb” → desimal
    num = num.replace(',', '.'); const f = parseFloat(num); if (Number.isNaN(f)) return null;
    return Math.round(f * ({ k: 1e3, rb: 1e3, m: 1e6, jt: 1e6, b: 1e9 }[suf]));
  }
  // tanpa akhiran: titik/koma = pemisah ribuan
  const clean = num.replace(/[.,](?=\d{3}(\D|$))/g, '').replace(/[.,]/g, '');
  const n = parseInt(clean, 10); return Number.isNaN(n) ? null : n;
}

export function ekstrak(html) {
  const out = { likes: null, komentar: null };
  const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&#039;|&#x27;/g, "'").replace(/&amp;/g, '&');
  const meta = html.match(/<meta[^>]+(?:property|name)=["']og:description["'][^>]+content=["']([^"']*)["']/i) || html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']og:description["']/i);
  const desc = meta ? unesc(meta[1]) : '';
  let m = desc.match(/([\d.,]+\s?[kKmM]?|[\d.,]+\s?(?:rb|jt))\s+(?:likes?|suka|menyukai)/i);
  if (m) out.likes = parseAngka(m[1]);
  m = desc.match(/([\d.,]+\s?[kKmM]?|[\d.,]+\s?(?:rb|jt))\s+(?:comments?|komentar)/i);
  if (m) out.komentar = parseAngka(m[1]);
  if (out.likes == null) {
    const j = html.match(/"edge_media_preview_like"\s*:\s*\{\s*"count"\s*:\s*(\d+)/) || html.match(/"edge_liked_by"\s*:\s*\{\s*"count"\s*:\s*(\d+)/) || html.match(/"like_count"\s*:\s*(\d+)/) || html.match(/"userInteractionCount"\s*:\s*"?(\d+)"?[^}]*LikeAction/i) || html.match(/LikeAction[^}]*"userInteractionCount"\s*:\s*"?(\d+)"?/i);
    if (j) out.likes = Number(j[1]);
  }
  if (out.likes == null && /like/i.test(desc) === false && desc) out.sembunyi = true;
  return out;
}

export async function ambilLike(link) {
  const p = parseIg(link);
  if (!p) return { ok: false, galat: 'Tautan bukan postingan Instagram.' };
  const urls = [p.url, p.url.replace('/reel/', '/p/')].filter((v, i, a) => a.indexOf(v) === i);
  let terakhir = 'Tidak ada respons.';
  for (const ua of UA) for (const u of urls) {
    try {
      const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 12000);
      const res = await fetch(u, { headers: { 'User-Agent': ua, 'Accept-Language': 'en-US,en;q=0.8', Accept: 'text/html,application/xhtml+xml' }, redirect: 'follow', signal: ctl.signal });
      clearTimeout(tm);
      if (res.status === 404) return { ok: false, galat: 'Postingan tidak ditemukan (tautan salah atau dihapus).', tetap: true };
      if (res.status === 429) { terakhir = 'Instagram membatasi permintaan (429). Coba lagi nanti.'; continue; }
      if (!res.ok) { terakhir = `Instagram membalas ${res.status}.`; continue; }
      if (/\/accounts\/login/.test(res.url)) { terakhir = 'Instagram meminta login (akses otomatis diblokir).'; continue; }
      const html = (await res.text()).slice(0, 2_000_000);
      const r = ekstrak(html);
      if (r.likes != null) return { ok: true, likes: r.likes, komentar: r.komentar };
      terakhir = r.sembunyi ? 'Jumlah like tidak tampil di halaman publik (mungkin disembunyikan pemilik atau akun privat).' : 'Jumlah like tidak ditemukan di halaman.';
    } catch (e) { terakhir = e.name === 'AbortError' ? 'Waktu habis saat menghubungi Instagram.' : 'Tidak dapat menghubungi Instagram.'; }
  }
  return { ok: false, galat: terakhir };
}
