// Panel panitia: cabang lomba (kumpul karya & like Instagram) dan kontrol layar proyektor
(function () {
  'use strict';
  const { h, $, $$, api, toast, modal, fill, now } = L;
  const A = window.ADM; const V = A.views;
  const STATUS = { draf: ['Draf', 'abu'], terkirim: ['Terkirim', 'nila'], 'perlu-revisi': ['Perlu revisi', 'emas'], lolos: ['Lolos administrasi', 'hijau'], gugur: ['Gugur', 'merah'] };
  const KAT = { tim: 'Tim', putra: 'Putra', putri: 'Putri' };
  const nf = (n) => (n == null ? '–' : Number(n).toLocaleString('id-ID'));
  const stChip = (s) => h('span.chip.chip-' + (STATUS[s]?.[1] || 'abu'), STATUS[s]?.[0] || s);
  const busy = () => $('.menu:not([hidden])') || $('.modal-wrap') || document.activeElement?.matches?.('.like-in');
  const slugNow = () => new URLSearchParams(location.hash.split('?')[1] || '').get('lomba');

  // pemilih tanggal + jam 24 jam (WITA); nilai null = kosong
  function dtPick(ms) {
    const pad = L.pad; const tgl = h('input.input', { type: 'date' });
    const jam = h('select.select', Array.from({ length: 24 }, (_, i) => h('option', { value: i }, pad(i))));
    const mnt = h('select.select', Array.from({ length: 60 }, (_, i) => h('option', { value: i }, pad(i))));
    const set = (t) => { if (!t) { tgl.value = ''; jam.value = '0'; mnt.value = '0'; return; } const [d, tt] = L.toLocalInput(t).split('T'); tgl.value = d; jam.value = String(Number(tt.slice(0, 2))); mnt.value = String(Number(tt.slice(3, 5))); };
    set(ms);
    return { el: h('div.dt-pick', tgl, jam, h('span', ':'), mnt, h('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: () => set(null) }, 'Kosongkan')), val: () => (tgl.value ? L.fromLocalInput(`${tgl.value}T${pad(jam.value)}:${pad(mnt.value)}`) : null) };
  }

  // ======== ringkasan semua cabang ========
  V.lomba = async (el) => {
    const d = await api('GET', '/api/panitia/lomba');
    const jendela = (c) => { const t = now(); if (c.kunci) return ['Dikunci', 'merah']; if (c.buka && t < c.buka) return [`Buka ${L.fmtTanggal(c.buka)}`, 'abu']; if (c.tutup && t > c.tutup) return ['Ditutup', 'abu']; return [c.tutup ? `Dibuka · tutup ${L.fmtTanggal(c.tutup)}` : 'Dibuka', 'hijau']; };
    fill(el, A.head('Cabang lomba', 'Tiap cabang punya formulir pengumpulan sendiri sesuai juknis. Pangkalan hanya bisa membuka cabang yang diikuti; cabang lain terkunci di portal mereka.', h('a.btn.btn-sm', { href: '/', target: '_blank' }, 'Lihat halaman publik ↗')),
      h('div.lomba-cards', d.lomba.map((l) => {
        const st = l.status; const kirim = (st.terkirim || 0) + (st['perlu-revisi'] || 0) + (st.lolos || 0) + (st.gugur || 0);
        const c = d.cfg[l.slug]; const j = l.cbt ? ['Ujian CBT', 'nila'] : jendela(c);
        return h('article.lomba-card', h('div.lc-top', h('span.lc-ic', l.ikon), h('div', h('h3', l.nama), h('small', l.cbt ? 'Penyisihan CBT serentak' : `Kategori: ${l.kategori.map((k) => KAT[k]).join(' / ')}`))),
          h('div.lc-stats', h('div', h('b', l.ikut), h('small', 'pangkalan ikut')), l.cbt ? null : h('div', h('b', kirim), h('small', 'karya terkirim')), l.cbt ? null : h('div', h('b', st.draf || 0), h('small', 'masih draf'))),
          h('p', h('span.chip.chip-' + j[1], j[0]), !l.cbt && c.min_like ? h('span.chip.chip-emas', `min. ${c.min_like} like`) : null),
          h('div.row-gap', l.cbt ? h('a.btn.btn-sm.btn-primary', { href: '#lantara' }, 'Buka Lantara') : h('a.btn.btn-sm.btn-primary', { href: '#karya?lomba=' + l.slug }, 'Karya & like'), h('a.btn.btn-sm', { href: '#berkas?lomba=' + l.slug }, 'Berkas pendaftaran' + (l.adm && (l.adm.diperiksa || l.adm.revisi) ? ` (${l.adm.diperiksa + l.adm.revisi})` : '')), h('a.btn.btn-sm', { href: '#pangkalan' }, 'Pangkalan')));
      })));
  };

  // ======== ringkasan umum (semua lomba) ========
  V.ringkasan = async (el) => {
    const [d, pk] = await Promise.all([api('GET', '/api/panitia/lomba'), api('GET', '/api/panitia/pangkalan')]);
    const st = A.settings || {};
    const jendela = (c) => { const t = now(); if (c.kunci) return ['Dikunci', 'merah']; if (c.buka && t < c.buka) return [`Buka ${L.fmtTanggal(c.buka)}`, 'abu']; if (c.tutup && t > c.tutup) return ['Ditutup', 'abu']; return [c.tutup ? `Dibuka · tutup ${L.fmtTanggal(c.tutup)}` : 'Dibuka', 'hijau']; };
    const non = d.lomba.filter((l) => !l.cbt); const sum = (f) => non.reduce((a, l) => a + f(l), 0);
    const kirim = (l) => (l.status.terkirim || 0) + (l.status['perlu-revisi'] || 0) + (l.status.lolos || 0) + (l.status.gugur || 0);
    const cek = (ok, title, note, link) => h('li.cek' + (ok === true ? '.ok' : ok === 'warn' ? '.warn' : '.bad'), h('span.cek-ic'), h('div', h('b', title), note ? h('small', note) : null), link ? h('a.btn.btn-sm', { href: link }, 'Atur') : null);
    const tanpa = pk.filter((p) => !(p.lomba || '').split(',').filter(Boolean).length);
    fill(el,
      A.head('Ringkasan LKPT 2026', 'Semua cabang lomba dalam satu tempat. Pengaturan ujian Lantara ada di menu Laga Nalar Lantara.', h('a.btn.btn-sm', { href: '/', target: '_blank' }, 'Lihat halaman publik ↗'), h('button.btn.btn-sm', { onclick: async () => { try { const r = await api('POST', '/api/panitia/kontrol', { aksi: 'cadangkan' }); toast('Cadangan dibuat: ' + r.file, 'ok'); } catch (e) { A.err(e); } } }, 'Cadangkan database')),
      h('div.stats', A.stat('Pangkalan', pk.length), A.stat('Karya terkirim', sum(kirim), 'hijau'), A.stat('Masih draf', sum((l) => l.status.draf || 0), 'jingga'), A.stat('Perlu revisi', sum((l) => l.status['perlu-revisi'] || 0), 'merah')),
      h('div.lomba-cards', d.lomba.map((l) => {
        const c = d.cfg[l.slug]; const j = l.cbt ? ['Ujian CBT', 'nila'] : jendela(c);
        return h('article.lomba-card', h('div.lc-top', h('span.lc-ic', l.ikon), h('div', h('h3', l.nama), h('small', l.cbt ? 'Penyisihan CBT serentak' : `Kategori: ${l.kategori.map((k) => KAT[k]).join(' / ')}`))),
          h('div.lc-stats', h('div', h('b', l.ikut), h('small', 'pangkalan ikut')), l.cbt ? null : h('div', h('b', kirim(l)), h('small', 'karya terkirim')), l.cbt ? null : h('div', h('b', l.status.draf || 0), h('small', 'masih draf'))),
          h('p', h('span.chip.chip-' + j[1], j[0])),
          h('div.row-gap', l.cbt ? h('a.btn.btn-sm.btn-primary', { href: '#lantara' }, 'Buka Lantara') : h('a.btn.btn-sm.btn-primary', { href: '#karya?lomba=' + l.slug }, 'Karya & like'), h('a.btn.btn-sm', { href: '#berkas?lomba=' + l.slug }, 'Berkas pendaftaran' + (l.adm && (l.adm.diperiksa || l.adm.revisi) ? ` (${l.adm.diperiksa + l.adm.revisi})` : '')), h('a.btn.btn-sm', { href: '#lomba' }, 'Jendela & aturan')));
      })),
      h('section.two',
        h('div.panel.card-pad', h('h2.h2', 'Kesiapan umum'),
          h('ul.ceks',
            cek(pk.length > 0, 'Pangkalan terdaftar', `${pk.length} pangkalan`, '#pangkalan'),
            cek(!tanpa.length ? true : 'warn', 'Setiap pangkalan punya cabang', tanpa.length ? `${tanpa.length} pangkalan belum punya cabang: ${tanpa.slice(0, 4).map((p) => p.nama).join(', ')}` : 'Semua pangkalan sudah memilih cabang', '#pangkalan'),
            cek(st.alamat_publik ? true : 'warn', 'Alamat situs di kartu login', st.alamat_publik || `Belum diisi — kartu akan memakai ${location.origin}`, '#pengaturan'),
            cek(st.kontak ? true : 'warn', 'Kontak bantuan untuk peserta', st.kontak || 'Belum diisi', '#pengaturan'))),
        h('div.panel.card-pad', h('h2.h2', 'Cetak & unduh'),
          h('div.linklist',
            h('a.btn.btn-block', { href: '/cetak?jenis=kartu-pangkalan', target: '_blank' }, 'Kartu akun pangkalan (portal)'),
            h('button.btn.btn-block', { onclick: () => A.download('/api/panitia/ekspor/akun-pangkalan.csv') }, 'Ekspor akun pangkalan (CSV)'),
            h('button.btn.btn-block', { onclick: () => A.download('/api/panitia/ekspor/cadangan.db') }, 'Unduh cadangan database')))));
  };


  // ======== berkas pendaftaran (satu set per pangkalan, untuk semua cabang) ========
  const BST = { menunggu: ['Menunggu', 'nila', '●'], sesuai: ['Sesuai', 'hijau', '✓'], revisi: ['Perlu revisi', 'emas', '!'] };
  const ADM = { lengkap: ['Terdaftar ✓', 'hijau'], diperiksa: ['Perlu diperiksa', 'nila'], revisi: ['Ada revisi', 'emas'], sebagian: ['Belum lengkap', 'abu'], kosong: ['Belum unggah', 'merah'] };
  const ukuran = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  V.berkas = async (el) => {
    const info = await api('GET', '/api/lomba'); const semua = info.lomba;
    const slug = semua.some((l) => l.slug === slugNow()) ? slugNow() : '';
    const url = () => '/api/panitia/berkas' + (slug ? '?lomba=' + slug : '');
    let d = await api('GET', url()); let fAdm = '';
    const tiles = h('div.stats'); const tbody = h('tbody'); const q = h('input.input', { type: 'search', placeholder: 'Cari pangkalan…' });
    const fs = h('select.select', h('option', { value: '' }, 'Semua status'), Object.entries(ADM).map(([k, [l]]) => h('option', { value: k }, l)));
    const fc = h('select.select', { onchange: () => { location.hash = '#berkas' + (fc.value ? '?lomba=' + fc.value : ''); } }, h('option', { value: '' }, 'Semua cabang'), semua.map((l) => h('option', { value: l.slug, selected: l.slug === slug }, `Ikut ${l.singkat}`)));
    const head = h('thead');
    const buka = (row, b) => {
      const f = row.berkas[b.k]; if (!f) return;
      const cat = h('textarea.textarea', { rows: 2, placeholder: 'Catatan perbaikan untuk pembina (wajib bila "Perlu revisi")' }); cat.value = f.status === 'revisi' ? f.catatan : '';
      const u = `/api/panitia/berkas/${f.id}/unduh`;
      const pratinjau = f.mime === 'application/pdf' ? h('iframe.bk-frame', { src: u, title: f.nama_asli }) : h('img.bk-img', { src: u, alt: f.nama_asli });
      const set = async (status, close) => { try { await api('PUT', '/api/panitia/berkas/' + f.id, { status, catatan: cat.value }); toast(status === 'sesuai' ? 'Ditandai sesuai' : status === 'revisi' ? 'Dikembalikan untuk diperbaiki' : 'Dikembalikan ke menunggu', 'ok'); close(); await refresh(true); } catch (e) { A.err(e); } };
      return modal({ title: `${b.nama} — ${row.nama}`, wide: true, body: h('div',
        h('p.small', h('b', f.nama_asli), ` · ${ukuran(f.ukuran)} · diunggah ${L.fmtLengkap(f.diunggah)} · status: `, h('span.chip.chip-' + BST[f.status][1], BST[f.status][0])),
        h('p.small', h('a', { href: u, target: '_blank', rel: 'noopener' }, 'Buka di tab baru ↗'), ' · ', h('a', { href: u + '?dl=1', download: '' }, 'Unduh berkas')),
        pratinjau, h('p.hint', b.petunjuk), cat),
        actions: [{ label: 'Hapus berkas', cls: 'btn-ghost danger-text', onClick: async (e, close) => { if (!(await L.confirm('Hapus berkas ini?', 'Pembina harus mengunggah ulang.', { cls: 'btn-danger', ok: 'Hapus' }))) return false; try { await api('DELETE', '/api/panitia/berkas/' + f.id); close(); await refresh(true); } catch (er) { A.err(er); return false; } } },
          { label: 'Perlu revisi', cls: 'btn-ghost', onClick: async (e, close) => { await set('revisi', close); return false; } },
          { label: 'Tandai sesuai', cls: 'btn-primary', onClick: async (e, close) => { await set('sesuai', close); return false; } }] });
    };
    const singkat = (x) => semua.find((l) => l.slug === x)?.singkat || x;
    const draw = () => {
      const s = q.value.toLowerCase(); const rows = d.rows.filter((r) => (!fAdm || r.adm.status === fAdm) && (!s || (r.nama + r.gudep + r.kode).toLowerCase().includes(s)));
      const cnt = (st) => d.rows.filter((r) => r.adm.status === st).length;
      fill(tiles, A.stat('Pangkalan', d.rows.length), A.stat('Terdaftar (sesuai)', cnt('lengkap'), 'hijau'), A.stat('Perlu diperiksa', cnt('diperiksa'), 'nila'), A.stat('Ada revisi', cnt('revisi'), 'jingga'), A.stat('Belum lengkap', cnt('sebagian') + cnt('kosong'), 'merah'));
      fill(head, h('tr', h('th', 'Pangkalan'), h('th', 'Status'), d.jenis.map((b) => h('th.c', { title: b.petunjuk }, b.nama.replace(/^Surat /, '').replace(/ Karya$/, '').replace(/ Pendaftaran$/, ''))), h('th', '')));
      fill(tbody, rows.map((r) => h('tr',
        h('td', h('b', r.nama), h('small.block', [r.kode, r.gudep && 'Gudep ' + r.gudep].filter(Boolean).join(' · ')), h('small.block.muted', r.ikut.map(singkat).join(', ') || 'belum pilih cabang')),
        h('td', h('span.chip.chip-' + ADM[r.adm.status][1], ADM[r.adm.status][0]), h('small.block', `${r.adm.sesuai}/${r.adm.wajib} sesuai`)),
        d.jenis.map((b) => { const f = r.berkas[b.k]; const ber = r.berlaku[b.k];
          return h('td.c', f ? h('button.bk-cell.' + BST[f.status][1], { type: 'button', title: `${f.nama_asli} · ${BST[f.status][0]}`, onclick: () => buka(r, b) }, BST[f.status][2]) : h('span.bk-none', { title: ber === 'wajib' ? 'Wajib, belum diunggah' : ber ? 'Opsional' : 'Tidak berlaku' }, ber === 'wajib' ? '–' : ber ? '·' : '')); }),
        h('td.act', Object.keys(r.berkas).length ? h('button.btn.btn-sm.btn-ghost', { onclick: () => A.download(`/api/panitia/berkas.zip?pangkalan=${r.pangkalan_id}`) }, 'ZIP') : null))));
      if (!rows.length) fill(tbody, h('tr', h('td', { colspan: d.jenis.length + 3 }, h('p.empty.small', d.rows.length ? 'Tidak ada pangkalan yang cocok.' : 'Belum ada pangkalan.'))));
    };
    const refresh = async (force) => { if (!force && (busy() || document.activeElement === q)) return; try { d = await api('GET', url()); draw(); } catch (e) { if (e.status === 401) location.reload(); } };
    q.addEventListener('input', draw); fs.addEventListener('change', () => { fAdm = fs.value; draw(); });
    fill(el, A.head('Berkas pendaftaran', 'Satu set berkas per pangkalan, berlaku untuk semua cabang. Klik tanda status untuk melihat berkas, lalu tandai sesuai atau minta perbaikan. Pangkalan berstatus Terdaftar bila semua berkas wajib sesuai.',
      h('button.btn.btn-sm', { onclick: () => A.download('/api/panitia/berkas.zip' + (slug ? '?lomba=' + slug : '')) }, slug ? `Unduh ZIP (ikut ${singkat(slug)})` : 'Unduh semua (ZIP)')),
      tiles, h('div.toolbar', q, fs, fc), h('div.table-wrap', h('table.tbl.tbl-bk', head, tbody)),
      h('p.hint', 'Tanda: ● menunggu diperiksa · ✓ sesuai · ! perlu revisi · – wajib, belum diunggah · · opsional · kosong = tidak berlaku. Surat Orisinalitas hanya untuk pangkalan yang ikut cabang karya (wajib bila ikut Tari Kreasi). Bukti bayar bersifat arsip (opsional) karena sudah diverifikasi narahubung sebelum kode akses diberikan.'));
    draw(); A.every(() => refresh(false), 8000);
  };

  // ======== karya per cabang ========
  V.karya = async (el) => {
    const info = await api('GET', '/api/panitia/lomba'); const nonCbt = info.lomba.filter((l) => !l.cbt);
    const slug = nonCbt.some((l) => l.slug === slugNow()) ? slugNow() : nonCbt[0].slug; const meta = info.lomba.find((l) => l.slug === slug);
    const pub = (await api('GET', '/api/lomba')).lomba.find((l) => l.slug === slug);
    let d = await api('GET', '/api/panitia/karya?lomba=' + slug); let sortLike = true; const filter = { st: '' };
    const tiles = h('div.stats'); const banner = h('div.kb'); const tbody = h('tbody'); const belumEl = h('div'); const infoEl = h('span.muted.small');
    const fst = h('select.select', h('option', { value: '' }, 'Semua status'), Object.entries(STATUS).map(([k, [l]]) => h('option', { value: k }, l)));
    const q = h('input.input', { type: 'search', placeholder: 'Cari pangkalan / judul…' });
    const min = () => d.cfg.min_like;

    const refresh = async () => { if (busy()) return; try { d = await api('GET', '/api/panitia/karya?lomba=' + slug); draw(); } catch (e) { if (e.status === 401) location.reload(); } };
    const patch = async (id, body, ok) => { try { const r = await api('PUT', '/api/panitia/karya/' + id, body); const i = d.rows.findIndex((x) => x.id === id); if (i >= 0) d.rows[i] = { ...d.rows[i], ...r }; draw(); if (ok) toast(ok, 'ok'); return r; } catch (e) { A.err(e); } };
    const cekLike = async (r, btn) => { btn.disabled = true; btn.textContent = '…'; try { const x = await api('POST', `/api/panitia/karya/${r.id}/cek-like`, {}); const i = d.rows.findIndex((y) => y.id === r.id); d.rows[i] = { ...d.rows[i], ...x.karya }; draw(); x.hasil.ok ? toast(`Like terbaca: ${nf(x.hasil.likes)}`, 'ok') : toast(x.hasil.galat + ' Isi manual bila perlu.', 'warn', 6000); } catch (e) { A.err(e); } finally { btn.disabled = false; btn.textContent = 'Cek like'; } };
    const editLike = (r) => {
      const inp = h('input.input.like-in', { type: 'number', min: 0, value: r.likes ?? '', placeholder: 'Jumlah like' });
      modal({ title: `Isi like manual — ${r.pangkalan}`, body: h('div', h('p.small', 'Lihat jumlah like di Instagram lalu ketik di sini. Nilai manual tersimpan dengan tanda “manual” dan akan diganti bila pembacaan otomatis berhasil.'), inp), actions: [{ label: 'Batal', cls: 'btn-ghost' }, { label: 'Simpan', cls: 'btn-primary', onClick: async () => { if (inp.value === '') return false; await patch(r.id, { likes: Number(inp.value) }, 'Like tersimpan'); } }] });
    };
    const detail = async (r) => {
      const defs = pub.isian; const cek = [...(r.cek || [])]; const catatan = h('textarea.textarea', { rows: 3, placeholder: 'Catatan untuk pangkalan (tampil di portal mereka), mis. “Rasio video belum 9:16”.' }, r.catatan || '');
      const stSel = h('select.select', Object.entries(STATUS).map(([k, [l]]) => h('option', { value: k, selected: k === r.status }, l)));
      const riwayat = (await api('GET', `/api/panitia/karya/${r.id}/riwayat`).catch(() => ({ rows: [] }))).rows;
      const spark = () => { if (riwayat.length < 2) return h('p.hint', 'Riwayat like akan tampil setelah ada dua pembacaan atau lebih.'); const W = 320, H = 70, max = Math.max(...riwayat.map((x) => x.jumlah), 1); const t0 = riwayat[0].t, t1 = riwayat[riwayat.length - 1].t || t0 + 1;
        const pts = riwayat.map((x) => `${((x.t - t0) / Math.max(1, t1 - t0)) * W},${H - (x.jumlah / max) * (H - 8) - 4}`).join(' ');
        return h('div', { html: `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Grafik like"><polyline fill="none" stroke="currentColor" stroke-width="2" points="${pts}"/></svg>` }, h('small.hint', `${riwayat.length} titik · ${L.fmtJam(t0)} → ${L.fmtJam(t1)} · naik ${nf(riwayat[riwayat.length - 1].jumlah - riwayat[0].jumlah)}`)); };
      const val = (f) => { const v = r.data?.[f.k]; if (f.jenis === 'anggota') return (v || []).length ? h('ol.mini-ol', v.map((x) => h('li', x))) : '–'; if (!v) return '–'; if (f.jenis === 'url') return h('a', { href: v, target: '_blank', rel: 'noopener noreferrer' }, v); return h('span.pre', v); };
      modal({ title: `${r.pangkalan} · ${KAT[r.kategori]}`, wide: true, body: h('div.kd',
        h('div.kd-like', h('div', h('small', 'Like'), h('b.big', nf(r.likes)), r.likes_at ? h('small', `${r.likes_sumber} · ${L.relatif(now() - r.likes_at)} lalu`) : null), h('div.kd-spark', spark())),
        h('dl.kd-dl', defs.map((f) => [h('dt', f.label), h('dd', val(f))])),
        h('p.label', 'Daftar verifikasi panitia'), h('div.kd-cek', meta.verifikasi.map((t, i) => h('label.check', h('input', { type: 'checkbox', checked: !!cek[i], onchange: (e) => { cek[i] = e.target.checked; } }), h('span', t)))),
        h('div.row2', h('label.field', h('span', 'Status karya'), stSel), h('div')), h('label.field', h('span', 'Catatan untuk pangkalan'), catatan)),
        actions: [{ label: 'Hapus karya', cls: 'btn-ghost danger-text', onClick: async () => { if (!(await L.confirm('Hapus karya?', 'Karya pangkalan ini dihapus dan harus diunggah ulang.', { cls: 'btn-danger', ok: 'Hapus' }))) return false; await api('DELETE', '/api/panitia/karya/' + r.id); d.rows = d.rows.filter((x) => x.id !== r.id); draw(); } },
          { label: 'Tutup', cls: 'btn-ghost' }, { label: 'Simpan', cls: 'btn-primary', onClick: async () => { await patch(r.id, { status: stSel.value, catatan: catatan.value, cek: meta.verifikasi.map((_, i) => !!cek[i]) }, 'Tersimpan'); } }] });
    };
    const cfgDlg = () => {
      const bk = dtPick(d.cfg.buka), tt = dtPick(d.cfg.tutup); const ml = h('input.input', { type: 'number', min: 0, value: d.cfg.min_like ?? '', placeholder: 'kosong = tanpa syarat' });
      const auto = h('input', { type: 'checkbox', checked: d.cfg.auto_cek }); const kunci = h('input', { type: 'checkbox', checked: d.cfg.kunci });
      const iv = h('input.input', { type: 'number', min: 2, max: 180, value: info.interval });
      modal({ title: `Pengaturan ${meta.nama}`, wide: true, body: h('div', h('p.small', 'Pangkalan hanya bisa mengirim/mengubah karya selama jendela pengumpulan terbuka. Semua jam WITA, 24 jam.'),
        A.fld('Pengumpulan dibuka', bk.el), A.fld('Pengumpulan ditutup', tt.el), A.fld('Syarat minimal like', ml, 'Dipakai untuk penanda lolos/kurang dan layar proyektor.'),
        h('label.check.tog', kunci, h('span', h('b', 'Kunci pengumpulan sekarang'), h('small.hint', h('br'), 'Pangkalan tidak bisa mengirim atau mengubah karya sampai dibuka lagi.'))),
        h('label.check.tog', auto, h('span', h('b', 'Cek like otomatis'), h('small.hint', h('br'), 'Sistem membaca halaman publik Instagram secara berkala. Bila gagal/diblokir, isi manual.'))),
        A.fld('Selang cek otomatis per postingan (menit, berlaku semua cabang)', iv)),
        actions: [{ label: 'Batal', cls: 'btn-ghost' }, { label: 'Simpan', cls: 'btn-primary', onClick: async () => { try { await api('PUT', '/api/panitia/lomba/' + slug, { buka: bk.val(), tutup: tt.val(), min_like: ml.value, auto_cek: auto.checked, kunci: kunci.checked }); await api('PUT', '/api/panitia/like-interval', { menit: Number(iv.value) }); toast('Tersimpan', 'ok'); route(); } catch (e) { A.err(e); return false; } } }] });
    };
    const route = () => A.route();

    function draw() {
      const rows = d.rows; const m = min(); const t = now();
      const kirim = rows.filter((r) => r.status !== 'draf');
      const lolos = m ? kirim.filter((r) => (r.likes ?? 0) >= m).length : null;
      fill(tiles, A.stat('Pangkalan ikut', meta.ikut), A.stat('Karya terkirim', kirim.length, 'hijau'), A.stat('Masih draf', rows.length - kirim.length), A.stat('Belum mengumpulkan', d.belum.length, d.belum.length ? 'merah' : ''), m ? A.stat(`Capai ${m} like`, lolos, 'jingga', `dari ${kirim.length} terkirim`) : null);
      const j = d.jendela; const jt = { buka: ['Pengumpulan dibuka' + (j.tutup ? ` · tutup ${L.fmtLengkap(j.tutup)}` : ''), 'hijau'], belum: [`Belum dibuka · buka ${L.fmtLengkap(j.buka)}`, 'abu'], tutup: ['Pengumpulan sudah ditutup', 'abu'], dikunci: ['Dikunci panitia', 'merah'] }[j.s];
      fill(banner, h('span.chip.chip-' + jt[1], jt[0]), h('span.chip.chip-' + (d.cfg.auto_cek ? 'nila' : 'abu'), d.cfg.auto_cek ? `Cek otomatis tiap ±${info.interval} menit` : 'Cek otomatis mati'),
        d.cooldown > t ? h('span.chip.chip-merah', { title: 'Instagram beberapa kali menolak permintaan. Sistem istirahat sebentar; isi like manual bila mendesak.' }, `Instagram membatasi akses · jeda sampai ${L.fmtJam(d.cooldown)}`) : null);
      const s = q.value.toLowerCase();
      let list = rows.filter((r) => (!fst.value || r.status === fst.value) && (!s || (r.pangkalan + ' ' + r.judul).toLowerCase().includes(s)));
      list = [...list].sort((a, b) => (sortLike ? (b.likes ?? -1) - (a.likes ?? -1) : a.pangkalan.localeCompare(b.pangkalan)));
      infoEl.textContent = `${list.length} karya · diperbarui ${L.fmtJam(d.now, true)}`;
      fill(tbody, list.map((r) => {
        const pct = m ? Math.min(100, ((r.likes ?? 0) / m) * 100) : null; const ok = m && (r.likes ?? 0) >= m;
        return h('tr',
          h('td', h('b', r.pangkalan), h('br'), h('small.muted', [r.gudep && 'Gudep ' + r.gudep, KAT[r.kategori]].filter(Boolean).join(' · '))),
          h('td.small', r.judul || h('span.muted', 'Belum ada judul')),
          h('td', r.ig ? h('a.btn.btn-sm', { href: r.ig, target: '_blank', rel: 'noopener noreferrer' }, 'Buka ↗') : h('span.muted', '–')),
          h('td.like-cell', h('b.like-n' + (ok ? '.ok' : ''), nf(r.likes), ' ', h('button.pen', { type: 'button', title: 'Isi like manual', 'aria-label': 'Isi like manual', onclick: () => editLike(r) }, '✎')), m ? h('div.mini' + (ok ? '.ok' : ''), h('i', { style: { width: pct + '%' } })) : null,
            m ? h('small', ok ? '✓ memenuhi syarat' : r.likes == null ? 'belum terbaca' : `kurang ${nf(m - r.likes)}`) : null),
          h('td.small', r.likes_at ? [L.relatif(t - r.likes_at) + ' lalu', h('br'), h('span.chip' + (r.likes_sumber === 'manual' ? '.chip-emas' : '.chip-abu'), r.likes_sumber)] : '–', r.likes_galat ? h('div.galat', { title: r.likes_galat }, '⚠ ' + r.likes_galat) : null),
          h('td', stChip(r.status)),
          h('td.act', h('div.act-row', h('button.btn.btn-sm', { onclick: (e) => cekLike(r, e.currentTarget) }, 'Cek like'), h('button.btn.btn-sm.btn-primary', { onclick: () => detail(r) }, 'Periksa'))));
      }));
      fill(belumEl, d.belum.length ? h('section.panel.card-pad', h('h3.h3', `Belum mengumpulkan (${d.belum.length})`), h('ul.belum', d.belum.map((b) => h('li', h('b', b.pangkalan), ' ', h('small.muted', [KAT[b.kategori], b.gudep && 'Gudep ' + b.gudep, b.kontak].filter(Boolean).join(' · ')))))) : null);
    }
    fill(el, A.head(meta.nama, 'Tautan Instagram dikirim pangkalan lewat portal. Like dibaca otomatis (upaya terbaik) dan dapat diisi manual.',
      h('button.btn.btn-sm', { onclick: async () => { try { const r = await api('POST', `/api/panitia/lomba/${slug}/cek-like`, {}); toast(`${r.antrean} postingan diantrikan untuk dicek`, 'ok'); setTimeout(refresh, 4000); } catch (e) { A.err(e); } } }, 'Cek semua like sekarang'),
      h('button.btn.btn-sm', { onclick: () => A.download(`/api/panitia/ekspor/karya-${slug}.csv`) }, 'Ekspor CSV'), h('button.btn.btn-sm', { onclick: cfgDlg }, 'Pengaturan cabang'),
      h('a.btn.btn-sm', { href: '#berkas?lomba=' + slug }, 'Berkas pendaftaran'), h('button.btn.btn-sm', { onclick: () => { location.hash = '#layar'; } }, 'Layar proyektor')),
      h('div.tabs', nonCbt.map((l) => h('a.tab' + (l.slug === slug ? '.on' : ''), { href: '#karya?lomba=' + l.slug }, l.ikon + ' ' + l.singkat))),
      banner, tiles, h('div.toolbar', q, fst, h('button.btn.btn-sm.btn-ghost', { onclick: (e) => { sortLike = !sortLike; e.currentTarget.textContent = sortLike ? 'Urut: like terbanyak' : 'Urut: nama'; draw(); } }, 'Urut: like terbanyak'), infoEl),
      h('div.table-wrap', h('table.tbl.tbl-karya', h('thead', h('tr', h('th', 'Pangkalan'), h('th', 'Judul'), h('th', 'Postingan'), h('th', 'Like'), h('th', 'Diperbarui'), h('th', 'Status'), h('th', ''))), tbody)),
      belumEl);
    [q, fst].forEach((x) => x.addEventListener('input', draw)); draw(); A.every(refresh, 5000);
  };

  // ======== kontrol layar proyektor ========
  V.layar = async (el) => {
    const lb = (await api('GET', '/api/lomba')).lomba.filter((l) => !l.cbt);
    let c = await api('GET', '/api/panitia/layar');
    const body = h('div');
    const set = async (patch) => { try { c = await api('PUT', '/api/panitia/layar', patch); draw(); } catch (e) { A.err(e); } };
    const draw = () => {
      const mc = (v, t, k) => h('button.mode-card' + (c.mode === v ? '.on' : ''), { type: 'button', onclick: () => set({ mode: v }) }, h('span.mc-dot'), h('b', t), h('small', k));
      fill(body,
        h('div.mode-cards.three', mc('peringkat', 'Peringkat langsung (final Lantara)', 'Selama ujian 100 soal di lokasi: sisa waktu, progres, peringkat individu, dan akumulasi Top 8 tiap pangkalan.'), mc('pengumuman', 'Pengumuman hasil (final Lantara)', 'Setelah ujian ditutup: akumulasi pangkalan dibuka satu per satu dari peringkat bawah, lengkap dengan nilai tiap anggota.'), mc('like', 'Papan like', 'Peringkat like tiap karya pada satu cabang, memakai data real-time dari portal.'), mc('penyisihan', 'Penyisihan online (lama)', 'Tampilan tahap penyisihan online. Tidak dipakai lagi untuk final di lokasi.'), mc('final', 'Gelanggang Nalar', 'Papan skor Gelanggang Nalar (dikendalikan dari menu Gelanggang Nalar).')),
        c.mode === 'peringkat' ? h('section.panel.card-pad', h('h2.h2', 'Pengaturan papan peringkat'),
          h('p.small', 'Skor di layar sengaja tidak berubah setiap detik. Kalau skor langsung berubah, peserta bisa mengganti satu jawaban lalu melihat skornya naik atau turun di layar untuk mengetahui jawaban yang benar. Progres soal terjawab tetap tampil langsung.'),
          h('div.row-gap', h('b', 'Skor diperbarui tiap:'), ...[[0, 'Langsung (tidak disarankan)'], [60, '1 menit'], [120, '2 menit'], [180, '3 menit'], [300, '5 menit']].map(([v, t]) => h('button.btn.btn-sm' + (Number(c.jeda) === v ? '.btn-primary' : ''), { onclick: () => set({ jeda: v }) }, t))),
          h('div.row-gap', h('b', 'Bekukan papan di akhir:'), ...[[0, 'Tidak'], [5, '5 menit terakhir'], [10, '10 menit terakhir'], [15, '15 menit terakhir']].map(([v, t]) => h('button.btn.btn-sm' + (Number(c.beku) === v ? '.btn-primary' : ''), { onclick: () => set({ beku: v }) }, t))),
          h('div.row-gap', h('b', 'Jumlah keluar aplikasi per peserta:'), h('button.btn.btn-sm' + (c.tab ? '.btn-primary' : ''), { onclick: () => set({ tab: true }) }, 'Tampilkan (⚠ 2×)'), h('button.btn.btn-sm' + (!c.tab ? '.btn-primary' : ''), { onclick: () => set({ tab: false }) }, 'Sembunyikan')),
          h('p.hint', `Saat papan dibekukan, skor terakhir tetap tampil dan hasil akhir baru dibuka lewat mode Pengumuman hasil.`)) : null,
        c.mode === 'pengumuman' ? (() => {
          const N = c.jumlahPangkalan || 0; const dibuka = c.reveal < 0 ? N : Math.min(N, c.reveal || 0); const next = N - dibuka;
          return h('section.panel.card-pad', h('h2.h2', 'Kendali pengumuman'),
            c.fase !== 'ditutup' ? h('p.alert', 'Ujian belum ditutup. Nilai masih bisa berubah. Tutup ujian dulu di menu Ujian sebelum mengumumkan.') : null,
            h('p.small', `Peringkat dibuka dari bawah. Setiap kali Anda menekan tombol, layar menampilkan nama pangkalan, nilai setiap anggota, lalu jumlah Top 8. Juara 1 dibuka dengan efek khusus, lalu tampil podium juara.`),
            h('div.row-gap',
              h('button.btn.btn-primary.btn-lg', { disabled: next <= 0, onclick: () => set({ reveal: dibuka + 1 }) }, next > 0 ? `Buka peringkat ${next} →` : 'Semua sudah dibuka'),
              h('button.btn', { onclick: async () => { if (await L.confirm('Tutup semua?', 'Layar kembali ke pembuka pengumuman dan semua peringkat tersembunyi lagi.')) set({ reveal: 0 }); } }, 'Ulang dari awal'),
              h('button.btn', { onclick: () => set({ reveal: -1 }) }, 'Buka semua sekaligus')),
            h('p.hint', `${dibuka} dari ${N} pangkalan sudah diumumkan.`),
            h('div.row-gap', h('b', 'Rincian nilai (transparansi):'), h('button.btn.btn-sm' + (c.rincian ? '.btn-primary' : ''), { onclick: () => set({ rincian: !c.rincian }) }, c.rincian ? 'Sedang tampil, ketuk untuk menutup' : 'Tampilkan rincian nilai semua anggota')),
            h('p.hint', 'Rincian menampilkan nilai setiap peserta di pangkalan yang sudah diumumkan, mana yang termasuk 8 nilai tertinggi, dan penjumlahannya.'));
        })() : null,
        c.mode === 'penyisihan' ? h('section.panel.card-pad', h('h2.h2', 'Pengungkapan peringkat'), h('p.small', 'Nilai pangkalan bisa disembunyikan lalu dibuka dari peringkat bawah ke atas agar menegangkan. Progres peserta selalu tampil.'),
          h('div.row-gap', h('button.btn' + (c.reveal === 0 ? '.btn-primary' : ''), { onclick: () => set({ reveal: 0 }) }, 'Sembunyikan nilai'), h('button.btn', { onclick: () => set({ reveal: Math.max(0, c.reveal) + 1 }) }, '+ Buka 1 peringkat'), h('button.btn' + (c.reveal < 0 ? '.btn-primary' : ''), { onclick: () => set({ reveal: -1 }) }, 'Buka semua')),
          h('p.hint', c.reveal < 0 ? 'Semua nilai terbuka.' : c.reveal === 0 ? 'Semua nilai tersembunyi.' : `${c.reveal} peringkat terbawah dalam daftar sudah dibuka.`)) : null,
        c.mode === 'like' ? h('section.panel.card-pad', h('h2.h2', 'Cabang yang ditampilkan'), h('div.chips', lb.map((l) => h('button.btn.btn-sm.btn-chip' + (c.lomba === l.slug ? '.on' : ''), { onclick: () => set({ lomba: l.slug }) }, l.ikon + ' ' + l.singkat)))) : null,
        h('section.panel.card-pad', h('h2.h2', 'Pratinjau'), h('p.small', 'Layar proyektor memakai alamat /layar. Buka di jendela baru, seret ke layar proyektor, lalu tekan F11 untuk layar penuh. Tampilan memperbarui diri otomatis.'),
          h('div.row-gap', h('a.btn.btn-primary', { href: '/layar', target: '_blank', rel: 'noopener' }, 'Buka layar proyektor ↗')),
          h('div.layar-prev', h('iframe', { src: '/layar', title: 'Pratinjau layar', loading: 'lazy' }))));
    };
    fill(el, A.head('Layar proyektor', 'Pilih apa yang tampil di layar besar. Perubahan langsung terlihat di semua layar yang terbuka.'), body); draw();
  };
})();
