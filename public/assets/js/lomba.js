// Halaman publik ketentuan tiap cabang lomba
(function () {
  'use strict';
  const { h, $, api, fill, toast } = L;
  const KAT = { tim: 'Tim', putra: 'Putra', putri: 'Putri' };
  const salin = async (t) => { try { await navigator.clipboard.writeText(t); toast('Disalin', 'ok'); } catch { toast('Salin manual: ' + t, 'warn', 6000); } };
  const tgl = (t) => L.fmtTanggal(t);
  (async function main() {
    let d; try { d = await api('GET', '/api/lomba'); } catch (e) { fill($('#app'), h('p', 'Gagal memuat: ' + e.message)); return; }
    const slug = new URLSearchParams(location.search).get('c'); const l = d.lomba.find((x) => x.slug === slug) || d.lomba[0];
    document.title = `${l.nama} · LKPT 2026`;
    const j = l.jendela; const jt = l.cbt ? 'Penyisihan CBT serentak' : { buka: 'Pengumpulan dibuka' + (l.cfg.tutup ? ` · tutup ${tgl(l.cfg.tutup)}` : ''), belum: l.cfg.buka ? `Dibuka ${tgl(l.cfg.buka)}` : 'Segera dibuka', tutup: 'Pengumpulan ditutup', dikunci: 'Pengumpulan dikunci sementara' }[j.s];
    const sec = (judul, ...isi) => h('section.pt-card', h('h2.h2', judul), ...isi);
    const list = (a) => h('ul.pt-list', a.map((x) => h('li', x)));
    const kolab = l.kolaborator ? sec('Kolaborator & tagar wajib',
      h('p.small', 'Unggah ke Instagram pangkalan dan tambahkan akun berikut sebagai kolaborator:'), h('div.chips', l.kolaborator.map((k) => h('button.chip.chip-nila.chip-btn', { type: 'button', onclick: () => salin(k) }, k + ' ⧉'))),
      h('p.small', 'Tagar resmi (ketuk untuk menyalin semuanya):'), h('button.tagbox', { type: 'button', onclick: () => salin(l.tagar.join(' ')) }, l.tagar.join(' ')),
      l.captionWajib?.length ? h('p.small', 'Caption wajib memuat: ', l.captionWajib.join(', '), '.') : null, l.captionLarang ? h('p.alert.small', l.captionLarang) : null) : null;
    fill($('#app'),
      h('div.pt-tabs', d.lomba.map((x) => h('a.pt-tab' + (x.slug === l.slug ? '.on' : ''), { href: '/lomba?c=' + x.slug }, x.ikon + ' ' + x.singkat))),
      h('section.pt-hero', h('span.pt-ic', l.ikon), h('div', h('p.eyebrow', 'LKPT 2026 · Cabang lomba'), h('h1.display', l.nama), h('p.lead', l.ringkas),
        h('div.chips', h('span.chip.chip-nila', l.kategori.map((k) => KAT[k]).join(' / ')), h('span.chip.chip-abu', jt), l.cfg?.min_like ? h('span.chip.chip-emas', `Minimal ${l.cfg.min_like} like`) : null, l.rasio ? h('span.chip.chip-abu', 'Rasio ' + l.rasio) : null))),
      h('div.pt-two',
        sec('Peserta', h('p', l.peserta)), sec('Tahap online', h('p', l.tahap_online)), sec('Babak final', h('p', l.tahap_final))),
      sec('Ketentuan', list(l.ketentuan)), sec('Kriteria penilaian', list(l.kriteria)), kolab,
      l.engagement ? sec('Keterlibatan publik (like)', h('p', 'Jumlah like postingan Anda dibaca panitia langsung dari sistem setelah tautan dikirim lewat portal. Anda tidak perlu melaporkan jumlah like.')) : null,
      h('div.pt-cta', l.cbt ? h('a.btn.btn-primary.btn-lg', { href: '/' }, 'Masuk ke ruang ujian') : h('a.btn.btn-primary.btn-lg', { href: '/portal' }, 'Kumpulkan karya di portal pangkalan'), h('a.btn.btn-lg', { href: '/' }, 'Kembali ke beranda')));
  })();
})();
