// Dokumen cetak: kartu login peserta & pangkalan, lembar rekap Top 8, lembar penilaian final.
(function () {
  'use strict';
  const { h, $, api, fill } = L;
  const q = new URLSearchParams(location.search);
  const jenis = q.get('jenis') || 'kartu'; const pkId = q.get('pangkalan');
  const doc = $('#doc');
  $('#printBtn').addEventListener('click', () => window.print());
  let origin = location.origin;
  const tgl = (t) => (t ? L.fmtTanggal(t) : '…………………… 2026');
  const kop = (title, sub) => h('header.kop', h('img', { src: '/assets/img/logo-192.png', alt: '' }),
    h('div', h('p.kop-1', 'Lomba Kreativitas Pramuka Penegak (LKPT) 2026'), h('p.kop-2', 'Racana Putra Putri Hasanuddin · Gudep 11.075–11.076 Universitas Hasanuddin'), h('h1', title), sub ? h('p.kop-3', sub) : null));
  const ttd = (kiri, kanan) => h('div.ttd', [kiri, kanan].map((x) => h('div', h('p', x[0]), h('div.ttd-space'), h('p.ttd-n', x[1] || '(…………………………………)'))));

  async function main() {
    let S, pk, ps;
    try { S = await api('GET', '/api/panitia/pengaturan'); }
    catch (e) { fill(doc, h('div.page', h('p', 'Silakan masuk ke panel panitia terlebih dahulu, lalu buka kembali halaman ini.'), h('a.btn', { href: '/panitia' }, 'Masuk panitia'))); return; }
    if (S.alamat_publik) origin = S.alamat_publik.replace(/\/+$/, '');
    const W = S.mulai ? { mulai: S.mulai, berakhir: S.mulai + S.durasi * 60000 } : null;

    if (jenis === 'kartu') {
      [pk, ps] = await Promise.all([api('GET', '/api/panitia/pangkalan'), api('GET', '/api/panitia/peserta' + (pkId ? '?pangkalan=' + pkId : ''))]);
      if (pkId) pk = pk.filter((p) => String(p.id) === pkId);
    }

    if (jenis === 'kartu') {
      $('#ptitle').textContent = `Kartu login peserta (${ps.rows.length} kartu)`;
      fill(doc, pk.map((p) => {
        const rows = ps.rows.filter((r) => r.pangkalan_id === p.id);
        if (!rows.length) return null;
        const pages = []; for (let i = 0; i < rows.length; i += 12) pages.push(rows.slice(i, i + 12));
        return pages.map((pg, pi) => h('section.page.kartu-page',
          h('p.kp-head', h('b', p.nama), ` · ${rows.length} peserta${pages.length > 1 ? ` · hal. ${pi + 1}/${pages.length}` : ''}`, h('span', 'Gunting di garis putus-putus. Berikan kepada peserta melalui pembina.')),
          h('div.kartu-grid', pg.map((r) => h('div.kartu',
            h('div.k-top', h('img', { src: '/assets/img/logo-192.png', alt: '' }), h('div', h('b', 'Kartu Peserta'), h('small', 'Laga Nalar Lantara · LKPT 2026'))),
            h('p.k-nama', r.nama), h('p.k-pk', p.nama + (p.gudep ? ` · Gudep ${p.gudep}` : '')),
            h('div.k-cred', h('div', h('small', 'Kode peserta'), h('b', r.kode)), h('div', h('small', 'PIN'), h('b', r.pin))),
            h('p.k-url', 'Masuk di ', h('b', origin.replace(/^https?:\/\//, ''))),
            h('p.k-when', W ? `${L.fmtTanggal(W.mulai)} · ${L.fmtJam(W.mulai)}–${L.fmtJam(W.berakhir)} WITA` : 'Jadwal: menyusul dari panitia'),
            h('p.k-note', 'Rahasiakan PIN. Satu akun hanya aktif di satu perangkat.'))))));
      }));
    }

    if (jenis === 'kartu-pangkalan') {
      const [lm, pks] = await Promise.all([api('GET', '/api/lomba'), api('GET', '/api/panitia/pangkalan')]);
      const list = pks.filter((p) => !pkId || String(p.id) === pkId);
      $('#ptitle').textContent = `Kartu akun pangkalan (${list.length} kartu)`;
      const pages = []; for (let i = 0; i < list.length; i += 8) pages.push(list.slice(i, i + 8));
      fill(doc, pages.map((pg, pi) => h('section.page.kartu-page',
        h('p.kp-head', h('b', 'Kartu akun pangkalan'), ` · hal. ${pi + 1}/${pages.length}`, h('span', 'Gunting di garis putus-putus. Berikan kepada Pembina Pendamping.')),
        h('div.kartu-grid', pg.map((p) => h('div.kartu',
          h('div.k-top', h('img', { src: '/assets/img/logo-192.png', alt: '' }), h('div', h('b', 'Akun Pangkalan'), h('small', 'LKPT 2026 · Portal Lomba'))),
          h('p.k-nama', p.nama), h('p.k-pk', [p.gudep && `Gudep ${p.gudep}`, p.asal].filter(Boolean).join(' · ') || ' '),
          h('div.k-cred', h('div', h('small', 'Kode pangkalan'), h('b', p.kode)), h('div', h('small', 'PIN'), h('b', p.pin))),
          h('p.k-url', 'Masuk di ', h('b', origin.replace(/^https?:\/\//, ''))),
          h('p.k-when', 'Cabang: ' + (String(p.lomba || '').split(',').filter(Boolean).map((x) => lm.lomba.find((l) => l.slug === x)?.singkat || x).join(', ') || 'belum dipilih')),
          h('p.k-note', 'Untuk mengumpulkan karya & mengelola peserta. Rahasiakan PIN.')))))));
    }

    if (jenis === 'rekap') {
      const d = await api('GET', '/api/panitia/rekap');
      $('#ptitle').textContent = `Lembar rekapitulasi Top ${d.topN}`;
      const ring = h('section.page', kop(`Rekapitulasi Tahap Penyisihan Online (Top ${d.topN} Accumulation)`, `Lomba Cerdas Lantara “Laga Nalar Lantara” · ${W ? tgl(W.mulai) : ''}`),
        h('table.tbl-print', h('thead', h('tr', h('th', 'Peringkat'), h('th', 'Pangkalan'), h('th', 'Gudep'), h('th', 'Asal'), h('th', 'Mengerjakan'), h('th', `Total Top ${d.topN}`), h('th', 'Keterangan'))),
          h('tbody', d.pangkalan.map((p) => h('tr' + (p.finalis ? '.hl' : ''), h('td.c', p.peringkat), h('td', p.nama), h('td', p.gudep), h('td', p.asal), h('td.c', `${p.mengerjakan}/${p.terdaftar}`), h('td.c', h('b', p.total)), h('td', p.finalis ? 'Lolos ke Final' : ''))))),
        h('p.small', `Penentuan peringkat: (1) total ${d.topN} nilai tertinggi, (2) nilai individu tertinggi, (3) total waktu pengerjaan ${d.topN} terbaik lebih singkat. ${d.finalis} pangkalan teratas berhak mengikuti Babak Final (Gelanggang Nalar) dengan mengutus 3 orang perwakilan.`),
        ttd(['Penanggung Jawab Lomba,', ''], ['Sekretaris Panitia,', '']));
      const per = d.pangkalan.map((p) => {
        const rows = [...p.peserta]; while (rows.length < Math.max(12, d.topN)) rows.push(null);
        return h('section.page', kop(`Lembar Rekapitulasi Panitia (Tahap Online · Top ${d.topN} Accumulation)`),
          h('table.isian', h('tbody', h('tr', h('td', 'Pangkalan'), h('td', ':'), h('td', h('b', p.nama), p.gudep ? ` · Gudep ${p.gudep}` : '')), h('tr', h('td', 'Jumlah Peserta Mengerjakan'), h('td', ':'), h('td', `${p.mengerjakan} orang (terdaftar ${p.terdaftar})`)), h('tr', h('td', 'Peringkat'), h('td', ':'), h('td', `${p.peringkat} dari ${d.pangkalan.length}${p.finalis ? ' — Lolos ke Final' : ''}`)))),
          h('table.tbl-print', h('thead', h('tr', h('th', 'No'), h('th', 'Nama Peserta'), h('th', 'Skor Individu (Sistem CBT)'), h('th', 'Keterangan'))),
            h('tbody', rows.map((s, i) => h('tr' + (s?.top ? '.hl' : ''), h('td.c', i + 1), h('td', s ? s.nama : ''), h('td.c', s && s.skor !== null ? s.skor : s ? '—' : ''), h('td', s ? (s.skor === null ? 'Tidak mengerjakan' : s.top ? `Masuk Top ${d.topN}` : 'Tidak Dihitung') : '')))),
            h('tfoot', h('tr', h('td', { colspan: 2 }, `TOTAL SKOR PANGKALAN (Akumulasi ${d.topN} Terbaik)`), h('td.c', h('b', p.total + ' POIN')), h('td', '')))),
          ttd(['Diperiksa oleh,', ''], ['Panitia Pelaksana,', '']));
      });
      fill(doc, ring, per);
    }

    if (jenis === 'final') {
      const f = await api('GET', '/api/panitia/final');
      const tim = f.state.tim.length ? f.state.tim : Array.from({ length: S.jumlah_finalis }, (_, i) => ({ nama: 'Pangkalan ' + String.fromCharCode(65 + i) + ':' }));
      $('#ptitle').textContent = 'Lembar penilaian juri — Gelanggang Nalar';
      const rowsDef = [['Babak 1: Estafet Pengetahuan', '(+10 poin per jawaban benar dalam 2 menit)'], ['Babak 2: Kotak Pandora Literasi', 'Soal 1 (+100/75/50/25 atau −50)'], [null, 'Soal 2 (+100/75/50/25 atau −50)'], [null, 'Soal 3 (+100/75/50/25 atau −50)'], ['Total Sementara (Babak 1 + 2)', null, true], ['Babak 3: Lelang Poin', 'Pertaruhan Kategori 1 (+/− poin)'], [null, 'Pertaruhan Kategori 2 (+/− poin)'], [null, 'Pertaruhan Kategori 3 (+/− poin)'], ['TOTAL SKOR AKHIR OFFLINE', null, true], ['PERINGKAT JUARA', null, true]];
      fill(doc, h('section.page.landscape', kop('Lembar Penilaian Juri / Skoring (Tahap Offline)', 'Babak Final · Gelanggang Nalar — Sistem Zero-Based Scoring (nilai online hangus)'),
        h('table.tbl-print.final', h('thead', h('tr', h('th', 'Tahapan Babak'), tim.map((t) => h('th', t.nama)))),
          h('tbody', rowsDef.map(([a, b, bold]) => h('tr' + (bold ? '.hl' : ''), h('td', a ? h('b', a) : null, a && b ? h('br') : null, b ? h('small', b) : null), tim.map(() => h('td', bold && a?.startsWith('PERINGKAT') ? 'JUARA ….' : '')))))),
        h('p.small', 'Taruhan Babak 3 tidak boleh melebihi total poin riil tim saat itu (maksimal all-in). Keputusan Dewan Juri bersifat mutlak.'),
        ttd(['Dewan Juri 1,', ''], ['Dewan Juri 2,', ''])));
    }
    document.title = $('#ptitle').textContent + ' · Laga Nalar Lantara';
  }
  main().catch((e) => fill(doc, h('div.page', h('p', 'Gagal memuat: ' + e.message))));
})();
