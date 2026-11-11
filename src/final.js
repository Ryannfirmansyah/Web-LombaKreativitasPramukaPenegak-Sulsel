// Gelanggang Nalar (Babak Final Offline): papan skor 3 babak sesuai juknis, dikendalikan operator.
import { now } from './util.js';

const PANDORA_POIN = [100, 75, 50, 25];
const PENALTI = -50;
const uid = () => Math.random().toString(36).slice(2, 9);

export const DEFAULT_KONTEN = {
  estafet: [
    { q: 'Golongan dalam Gerakan Pramuka untuk usia 16–20 tahun disebut?', a: 'Penegak' },
    { q: 'Kelompok kecil dalam satuan Penegak disebut?', a: 'Sangga' },
    { q: 'Ibu kota Provinsi Sulawesi Selatan?', a: 'Makassar' },
    { q: 'Sultan Hasanuddin dijuluki?', a: 'Ayam Jantan dari Timur' },
  ],
  pandora: [
    { topik: 'Tokoh', clues: ['Raja Gowa ke-16', 'Lahir 12 Januari 1631', 'Menentang monopoli VOC', 'Dijuluki Ayam Jantan dari Timur'], a: 'Sultan Hasanuddin' },
    { topik: 'Tarian', clues: ['Berasal dari Gowa', 'Penarinya perempuan bergerak lembut', 'Diiringi gendang yang dinamis', 'Memakai kipas'], a: 'Tari Pakarena' },
    { topik: 'Peristiwa Sejarah', clues: ['Terjadi tahun 1667', 'Di sebuah desa di pesisir Makassar', 'Melibatkan Kerajaan Gowa dan VOC', 'Mengakhiri Perang Makassar'], a: 'Perjanjian Bongaya' },
    { topik: 'Sandi', clues: ['Memakai dua bendera', 'Posisi lengan menunjukkan huruf', 'Biasa digunakan untuk jarak pandang', 'Bendera merah-kuning'], a: 'Semaphore' },
    { topik: 'Tokoh', clues: ['Bapak Pandu Sedunia', 'Berkebangsaan Inggris', 'Menulis Scouting for Boys', 'Mengadakan perkemahan di Pulau Brownsea'], a: 'Robert Baden-Powell' },
  ],
  lelang: [
    { kategori: 'Sandi Kepramukaan Lanjutan', q: 'Dalam sandi Morse, huruf SOS ditulis sebagai?', a: '··· ––– ···' },
    { kategori: 'Sejarah Kerajaan Gowa-Tallo', q: 'Siapakah raja Gowa pertama yang memeluk Islam?', a: 'Sultan Alauddin (I Mangngarangi Daeng Manrabbia)' },
    { kategori: 'Literasi Budaya Sulsel', q: 'Epos mitologi Bugis yang tercatat sebagai salah satu karya sastra terpanjang di dunia?', a: 'I La Galigo' },
  ],
};

export function newState() {
  return {
    v: 1, tampil: 'skor', judul: 'Gelanggang Nalar', tim: [], riwayat: [],
    estafet: { tim: null, durasi: 120, berjalan: false, mulaiAt: null, sisa: 120000, idx: 0, jawab: [] },
    pandora: { giliran: null, kotak: [], aktif: null },
    lelang: { idx: null, tahap: 'kategori', tawar: {}, urutan: [], penjawab: 0, selesai: [] },
  };
}

export function totals(st) {
  const t = {}; for (const tm of st.tim) t[tm.id] = { total: 0, b1: 0, b2: 0, b3: 0 };
  for (const r of st.riwayat) if (t[r.tim]) { t[r.tim].total += r.d; t[r.tim]['b' + r.b] += r.d; }
  return t;
}

function syncKotak(st, konten) {
  // pertahankan status kotak yang sudah dibuka; tambahkan kotak baru dari konten
  const old = st.pandora.kotak; st.pandora.kotak = konten.pandora.map((_, i) => old[i] || { buka: false, selesai: false, oleh: null, poin: 0 });
}

export function estafetSisa(e) {
  if (!e.berjalan) return e.sisa;
  return Math.max(0, e.sisa - (now() - e.mulaiAt));
}

export function reduce(st, a, konten) {
  const add = (tim, b, d, ket) => st.riwayat.push({ id: uid(), t: now(), tim, b, d, ket });
  const e = st.estafet, p = st.pandora, l = st.lelang;
  switch (a.type) {
    case 'tampil': st.tampil = a.v; break;
    case 'judul': st.judul = String(a.v || '').slice(0, 80); break;
    case 'tim:set': st.tim = (a.tim || []).slice(0, 8).map((x) => ({ id: x.id || uid(), nama: String(x.nama || '').slice(0, 80), anggota: (x.anggota || []).slice(0, 3).map(String) })); break;
    case 'skor:manual': add(a.tim, a.b || 0, Number(a.d) || 0, a.ket || 'Koreksi juri'); break;
    case 'undo': st.riwayat.pop(); break;
    case 'reset': return { ...newState(), tim: st.tim };

    // Babak 1 — Estafet Pengetahuan
    case 'e:tim': if (!e.berjalan) { e.tim = a.tim; e.sisa = e.durasi * 1000; e.jawab = []; } st.tampil = 'estafet'; break;
    case 'e:durasi': if (!e.berjalan) { e.durasi = Math.max(10, Math.min(600, a.v | 0)); e.sisa = e.durasi * 1000; } break;
    case 'e:mulai': if (!e.berjalan && e.tim && e.sisa > 0) { e.berjalan = true; e.mulaiAt = now(); } break;
    case 'e:jeda': if (e.berjalan) { e.sisa = estafetSisa(e); e.berjalan = false; } break;
    case 'e:ulang': e.berjalan = false; e.sisa = e.durasi * 1000; e.jawab = []; break;
    case 'e:benar': case 'e:pass': {
      if (!e.tim) break;
      if (e.berjalan && estafetSisa(e) <= 0) { e.sisa = 0; e.berjalan = false; break; }
      const ok = a.type === 'e:benar';
      e.jawab.push({ idx: e.idx, ok });
      if (ok) add(e.tim, 1, 10, 'Estafet: jawaban benar');
      e.idx = (e.idx + 1) % Math.max(1, konten.estafet.length);
      break;
    }
    case 'e:soal': e.idx = Math.max(0, Math.min(konten.estafet.length - 1, a.v | 0)); break;

    // Babak 2 — Kotak Pandora Literasi
    case 'p:giliran': p.giliran = a.tim; st.tampil = 'pandora'; break;
    case 'p:pilih': {
      syncKotak(st, konten); const k = p.kotak[a.i];
      if (!k || k.selesai || p.aktif) break;
      k.buka = true; p.aktif = { i: a.i, clue: 1, tim: p.giliran, gugur: [], jawabanTampil: false };
      st.tampil = 'pandora'; break;
    }
    case 'p:clue': if (p.aktif && p.aktif.clue < 4) p.aktif.clue++; break;
    case 'p:penjawab': if (p.aktif && !p.aktif.gugur.includes(a.tim)) p.aktif.tim = a.tim; break;
    case 'p:benar': {
      if (!p.aktif || !p.aktif.tim) break;
      const poin = PANDORA_POIN[p.aktif.clue - 1];
      add(p.aktif.tim, 2, poin, `Pandora kotak ${p.aktif.i + 1}: benar di clue ${p.aktif.clue}`);
      Object.assign(p.kotak[p.aktif.i], { selesai: true, oleh: p.aktif.tim, poin });
      p.aktif.jawabanTampil = true; p.aktif.tuntas = true; break;
    }
    case 'p:salah': {
      if (!p.aktif || !p.aktif.tim) break;
      add(p.aktif.tim, 2, PENALTI, `Pandora kotak ${p.aktif.i + 1}: salah di clue ${p.aktif.clue}`);
      p.aktif.gugur.push(p.aktif.tim); p.aktif.tim = null; break;
    }
    case 'p:ungkap': if (p.aktif) { p.aktif.jawabanTampil = true; p.aktif.tuntas = true; p.kotak[p.aktif.i].selesai = true; } break;
    case 'p:tutup': p.aktif = null; break;

    // Babak 3 — Lelang Poin
    case 'l:kategori': {
      if (!konten.lelang[a.i]) break;
      st.lelang = { ...l, idx: a.i, tahap: 'tawar', tawar: {}, urutan: [], penjawab: 0, soalTampil: false, jawabanTampil: false, pemenang: null };
      st.tampil = 'lelang'; break;
    }
    case 'l:tawar': {
      if (l.tahap !== 'tawar') break;
      const tot = totals(st)[a.tim]?.total ?? 0;
      const v = Math.max(0, Math.min(Math.max(0, tot), Math.floor(Number(a.v) || 0))); // maksimal all-in
      l.tawar[a.tim] = v; break;
    }
    case 'l:ungkap': {
      if (l.tahap !== 'tawar') break;
      const tot = totals(st);
      // urut: tawaran tertinggi; jika sama, tim dengan poin lebih kecil didahulukan (memberi kesempatan mengejar)
      l.urutan = st.tim.map((t) => t.id).filter((id) => l.tawar[id] !== undefined)
        .sort((x, y) => l.tawar[y] - l.tawar[x] || tot[x].total - tot[y].total);
      l.tahap = 'jawab'; l.penjawab = 0; break;
    }
    case 'l:urutan': if (l.tahap === 'jawab' && Array.isArray(a.v)) l.urutan = a.v.filter((id) => l.tawar[id] !== undefined); break;
    case 'l:soal': l.soalTampil = true; break;
    case 'l:benar': case 'l:salah': {
      if (l.tahap !== 'jawab') break;
      const tim = l.urutan[l.penjawab]; if (!tim) break;
      const bid = l.tawar[tim] || 0; const kat = konten.lelang[l.idx]?.kategori || '';
      if (a.type === 'l:benar') { add(tim, 3, bid, `Lelang "${kat}": benar (taruhan ${bid})`); l.tahap = 'selesai'; l.jawabanTampil = true; l.pemenang = tim; if (!l.selesai.includes(l.idx)) l.selesai.push(l.idx); }
      else {
        add(tim, 3, -bid, `Lelang "${kat}": salah (taruhan ${bid})`);
        l.penjawab++;
        if (l.penjawab >= l.urutan.length) { l.tahap = 'selesai'; l.jawabanTampil = true; if (!l.selesai.includes(l.idx)) l.selesai.push(l.idx); }
      }
      break;
    }
    case 'l:ungkapJawaban': l.jawabanTampil = true; l.tahap = 'selesai'; if (l.idx !== null && !l.selesai.includes(l.idx)) l.selesai.push(l.idx); break;
    default: throw new Error('Aksi tidak dikenal');
  }
  if (a.type !== 'reset') syncKotak(st, konten);
  return st;
}

// Versi publik untuk layar proyektor: kunci jawaban & clue yang belum dibuka disembunyikan.
export function publicView(st, konten) {
  const tot = totals(st);
  const e = st.estafet, p = st.pandora, l = st.lelang;
  const pv = {
    tampil: st.tampil, judul: st.judul, now: now(),
    tim: st.tim.map((t) => ({ ...t, ...tot[t.id] })),
    riwayat: st.riwayat.slice(-6),
    estafet: { tim: e.tim, durasi: e.durasi, berjalan: e.berjalan, sisa: estafetSisa(e), benar: e.jawab.filter((x) => x.ok).length, pass: e.jawab.filter((x) => !x.ok).length, nomor: e.jawab.length + 1 },
    pandora: {
      giliran: p.giliran,
      kotak: p.kotak.map((k, i) => ({ ...k, topik: k.buka ? konten.pandora[i]?.topik : null })),
      aktif: p.aktif ? { ...p.aktif, topik: konten.pandora[p.aktif.i]?.topik, clues: (konten.pandora[p.aktif.i]?.clues || []).slice(0, p.aktif.clue), jawaban: p.aktif.jawabanTampil ? konten.pandora[p.aktif.i]?.a : null } : null,
      poin: PANDORA_POIN,
    },
    lelang: {
      tahap: l.tahap, idx: l.idx, kategori: l.idx !== null ? konten.lelang[l.idx]?.kategori : null,
      sudahTawar: Object.keys(l.tawar),
      tawar: l.tahap === 'tawar' ? null : l.tawar, urutan: l.urutan, penjawab: l.urutan[l.penjawab] || null,
      soal: l.soalTampil && l.idx !== null ? konten.lelang[l.idx]?.q : null,
      jawaban: l.jawabanTampil && l.idx !== null ? konten.lelang[l.idx]?.a : null,
      pemenang: l.pemenang || null, daftar: konten.lelang.map((x, i) => ({ kategori: x.kategori, selesai: l.selesai.includes(i) })),
    },
  };
  return pv;
}
