// Panel panitia LKPT 2026 (umum + cabang Laga Nalar Lantara)
(function () {
  'use strict';
  const { h, $, $$, api, toast, modal, fill, now } = L;
  const A = (window.ADM = { views: {} });
  const main = $('#main');
  let timers = [];
  A.every = (fn, ms) => { timers.push(setInterval(fn, ms)); };
  const KAT = ['Kepramukaan', 'Budaya & Sejarah Sulsel', 'Literasi & Wawasan Kebangsaan', 'Penalaran Logika & Umum'];
  const TINGKAT = ['Mudah', 'Sedang', 'Sulit'];
  const LET = 'ABCDEF';

  // ---------- kerangka ----------
  A.head = (title, sub, ...actions) => h('header.phead', h('div', h('h1.display', title), sub ? h('p.muted', sub) : null), actions.length ? h('div.phead-act', actions) : null);
  A.stat = (label, value, tone = '', note = '') => h('div.stat' + (tone ? '.' + tone : ''), h('span.stat-l', label), h('b.stat-v', value), note ? h('small', note) : null);
  A.fld = (label, input, hint) => h('label.field', h('span', label), input, hint ? h('small.hint', hint) : null);
  A.input = (attrs) => h('input.input', attrs);
  A.err = (e) => { if (e.status === 401) return showLogin(); toast(e.message, 'err'); };
  const TONE = { selesai: 'hijau', mengerjakan: 'jingga', terjawab: 'emas', terputus: 'emas', ruang: 'nila', masuk: 'abu', belum: 'abu', tidak: 'merah' };
  // st = objek status dari server ({k,l,d}); selalu dihitung server dari data terbaru
  A.statusChip = (st) => { st = st && st.k ? st : { k: 'belum', l: 'Belum masuk' }; return h('span.chip.chip-' + (TONE[st.k] || 'abu'), { title: st.d || '' }, st.l); };
  A.download = (url) => { const a = h('a', { href: url, download: '' }); document.body.append(a); a.click(); a.remove(); };
  A.csv = (rows, name) => {
    const esc = (v) => { const s = v == null ? '' : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const blob = new Blob(['﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob); const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  const FASE = { 'belum-dijadwalkan': ['Belum dijadwalkan', 'abu'], 'belum-buka': ['Menunggu ruang tunggu dibuka', 'nila'], lobi: ['Ruang tunggu dibuka', 'emas'], berlangsung: ['Ujian berlangsung', 'jingga'], ditutup: ['Ujian ditutup', 'hijau'] };

  // ---------- login ----------
  function showLogin() {
    timers.forEach(clearInterval); timers = [];
    $('#side').hidden = true; $('#menuBtn').hidden = true; document.body.classList.add('is-login');
    const pw = h('input.input', { type: 'password', autocomplete: 'current-password', placeholder: 'Kata sandi panitia', required: true });
    const msg = h('p.form-err', { hidden: true });
    fill(main, h('section.login-adm', h('form.card.card-pad', {
      onsubmit: async (e) => {
        e.preventDefault(); msg.hidden = true;
        try { await api('POST', '/api/panitia/masuk', { sandi: pw.value }); document.body.classList.remove('is-login'); route(); }
        catch (er) { msg.textContent = er.message; msg.hidden = false; }
      } },
      h('img', { src: '/assets/img/logo-192.png', width: 84, height: 84, alt: '' }),
      h('p.eyebrow', 'LKPT 2026'), h('h1.display', 'Panel panitia'),
      A.fld('Kata sandi', pw), msg, h('button.btn.btn-primary.btn-block', { type: 'submit' }, 'Masuk'),
      h('p.hint', 'Kata sandi awal tertulis di berkas data/KATA-SANDI-PANITIA.txt pada komputer server.'))));
    pw.focus();
  }

  // ---------- navigasi: menu umum, atau menu khusus Laga Nalar Lantara ----------
  const LANTARA_V = ['lantara', 'jadwal', 'pantau', 'soal', 'rekap', 'analisis', 'final', 'lantara-aturan'];
  const FALLBACK_CABANG = [['lantara', '✦', 'Lantara'], ['semaphore', '⚑', 'Semaphore'], ['tari', '♪', 'Tari Kreasi'], ['scoutpreneur', '◈', 'Scoutpreneur'], ['presentasi', '▤', 'Presentasi'], ['poster', '▧', 'Poster']];
  function buildNav(v) {
    const nav = $('#sideNav'); const slug = new URLSearchParams(location.hash.split('?')[1] || '').get('lomba');
    const inL = LANTARA_V.includes(v) || (v === 'berkas' && slug === 'lantara');
    const link = (href, key, ic, label, on) => h('a' + (on ? '.on' : ''), { href: '#' + href, 'data-v': key }, h('i', ic), label);
    const sec = (t) => h('p.side-sec', t);
    $('.side-brand b').textContent = 'LKPT 2026';
    $('.side-brand small').textContent = inL ? 'Laga Nalar Lantara' : 'Panel Panitia';
    if (inL) {
      fill(nav,
        h('a.side-back', { href: '#ringkasan' }, '← Semua lomba'),
        sec('Laga Nalar Lantara · online'),
        ...[['lantara', '◆', 'Ringkasan Lantara'], ['jadwal', '◷', 'Jadwal ujian'], ['pantau', '◉', 'Pantau langsung'], ['soal', '☰', 'Bank soal'], ['rekap', '▲', 'Rekap Top 8'], ['analisis', '≡', 'Analisis soal'], ['berkas?lomba=lantara', '▤', 'Berkas pendaftaran']].map(([k, i, l]) => link(k, k.split('?')[0], i, l, v === k.split('?')[0])),
        sec('Babak final'), link('final', 'final', '★', 'Gelanggang Nalar', v === 'final'),
        sec('Pengaturan'), link('lantara-aturan', 'lantara-aturan', '⚙', 'Aturan & pengaturan', v === 'lantara-aturan'));
    } else {
      const cab = (A.cabang && A.cabang.length ? A.cabang : FALLBACK_CABANG);
      fill(nav,
        sec('Umum'),
        ...[['ringkasan', '◆', 'Ringkasan'], ['pangkalan', '⚑', 'Pangkalan & akun'], ['berkas', '▤', 'Berkas pendaftaran'], ['lomba', '✦', 'Semua cabang'], ['layar', '▣', 'Layar proyektor']].map(([k, i, l]) => link(k, k.split('?')[0], i, l, v === k.split('?')[0])),
        sec('Cabang lomba'),
        ...cab.map(([sl, ic, nm]) => (sl === 'lantara' ? link('lantara', 'lantara', ic, nm, false) : link('karya?lomba=' + sl, 'karya', ic, nm, v === 'karya' && (slug === sl || (!slug && sl === cab.find((c) => c[0] !== 'lantara')?.[0]))))),
        sec('Sistem'),
        ...[['pengaturan', '⚙', 'Pengaturan'], ['log', '⋯', 'Log aktivitas']].map(([k, i, l]) => link(k, k, i, l, v === k)));
    }
  }

  // ---------- router ----------
  async function route() {
    timers.forEach(clearInterval); timers = [];
    const v = (location.hash.slice(1) || 'ringkasan').split('?')[0];
    document.body.classList.remove('side-open');
    try {
      await api('GET', '/api/panitia/pengaturan').then((s) => (A.settings = s));
      if (!A.cabang) { try { A.cabang = (await api('GET', '/api/lomba')).lomba.map((l) => [l.slug, l.ikon || '✦', l.singkat || l.nama]); } catch { A.cabang = null; } }
      buildNav(v);
      $('#side').hidden = false; $('#menuBtn').hidden = false;
      fill(main, h('div.loading', h('span.spin'), ' Memuat…'));
      const view = A.views[v] || A.views.ringkasan; // dicari setelah semua skrip dimuat
      await view(main);
      main.focus?.();
    } catch (e) { if (e.status === 401) showLogin(); else fill(main, h('div.empty', h('p', 'Gagal memuat: ' + e.message), h('button.btn', { onclick: route }, 'Coba lagi'))); }
  }
  A.route = route;
  window.addEventListener('hashchange', route);
  $('#logout').addEventListener('click', async () => { await api('POST', '/api/panitia/keluar', {}); showLogin(); });
  $('#menuBtn').addEventListener('click', () => document.body.classList.toggle('side-open'));
  setInterval(() => { $('#clock').textContent = L.fmtJam(now(), true) + ' WITA'; }, 500);

  // ================= RINGKASAN =================
  A.views.lantara = async (el) => {
    const [d, pk] = await Promise.all([api('GET', '/api/panitia/ringkasan'), api('GET', '/api/panitia/pangkalan')]);
    const st = d.pengaturan; const w = d.window;
    const cdNum = h('b.mono.cd-num'); const cdLbl = h('span.cd-lbl');
    const tick = () => {
      const t = now(); let lbl = '', ms = null;
      if (!w.mulai) lbl = 'Jadwal belum diatur';
      else if (t < w.lobi) { lbl = 'Ruang tunggu dibuka dalam'; ms = w.lobi - t; }
      else if (t < w.mulai) { lbl = 'Ujian dimulai dalam'; ms = w.mulai - t; }
      else if (t < w.berakhir) { lbl = 'Sisa waktu ujian'; ms = w.berakhir - t; }
      else lbl = 'Ujian telah ditutup';
      cdLbl.textContent = lbl; cdNum.textContent = ms === null ? '—' : L.durasi(ms);
    };
    tick(); A.every(tick, 250);
    const [faseTxt, faseTone] = FASE[d.fase] || [d.fase, 'abu'];
    const kontrol = async (aksi, extra = {}) => {
      const msgs = { 'buka-sekarang': ['Buka ujian sekarang?', 'Jadwal mulai diubah ke detik ini. Semua peserta di ruang tunggu langsung masuk ke soal, dan waktu selesai bergeser mengikuti durasi.'], 'tutup-sekarang': ['Tutup ujian sekarang?', 'Seluruh sesi yang masih berjalan akan dikirim otomatis dengan jawaban terakhir yang tersimpan.'], perpanjang: [`Perpanjang ${extra.menit} menit?`, 'Berlaku untuk semua peserta. Timer di perangkat peserta menyesuaikan dalam ±25 detik.'] };
      if (msgs[aksi] && !(await L.confirm(msgs[aksi][0], msgs[aksi][1], { cls: aksi === 'tutup-sekarang' ? 'btn-danger' : 'btn-primary' }))) return;
      try { const r = await api('POST', '/api/panitia/kontrol', { aksi, ...extra }); toast(r.file ? `Cadangan dibuat: ${r.file}` : 'Berhasil diperbarui', 'ok'); if (!r.file) route(); } catch (e) { A.err(e); }
    };
    const kurang = pk.filter((p) => p.jumlah < st.min_peserta); const lebih = pk.filter((p) => p.jumlah > st.maks_peserta);
    const soalResmi = d.soal.find((s) => s.paket === 'resmi'); const soalSim = d.soal.find((s) => s.paket === 'simulasi');
    const cek = (ok, title, note, link) => h('li.cek' + (ok === true ? '.ok' : ok === 'warn' ? '.warn' : '.bad'), h('span.cek-ic'), h('div', h('b', title), note ? h('small', note) : null), link ? h('a.btn.btn-sm', { href: link }, 'Atur') : null);
    const tiles = h('div.stats');
    const fillTiles = (c) => fill(tiles,
      A.stat('Pangkalan', c.pangkalan ?? d.pangkalan), A.stat('Peserta terdaftar', c.peserta ?? 0),
      A.stat('Pernah masuk', c.pernah_masuk ?? 0, '', c.peserta ? `${Math.round(((c.pernah_masuk || 0) / c.peserta) * 100)}%` : ''),
      A.stat('Daring sekarang', c.daring ?? 0, 'live'), A.stat('Mengerjakan', c.mengerjakan ?? 0, 'jingga'), A.stat('Selesai', c.selesai ?? 0, 'hijau'),
      c.rinci && c.rinci.terputus ? A.stat('Terputus', c.rinci.terputus, 'merah', 'sedang mengerjakan, sinyal hilang') : null,
      c.rinci && c.rinci.terjawab ? A.stat('Semua terjawab', c.rinci.terjawab, '', 'belum menekan Kirim') : null,
      c.rinci && c.rinci.tidak ? A.stat('Tidak mengerjakan', c.rinci.tidak, 'merah') : null);
    fillTiles(d);
    A.every(async () => { try { fillTiles(await api('GET', '/api/panitia/ringkasan')); } catch {} }, 5000);

    fill(el,
      A.head('Laga Nalar Lantara', `Babak final CBT di lokasi · mode ${st.mode === 'simulasi' ? 'SIMULASI' : 'resmi'}`, h('a.btn.btn-sm', { href: '/', target: '_blank' }, 'Lihat halaman peserta ↗')),
      h('section.hero-adm' + (st.mode === 'simulasi' ? '.sim' : ''),
        h('div', h('span.chip.chip-' + faseTone, faseTxt), h('p.cd', cdLbl, cdNum),
          w.mulai ? h('p.small', `Mulai ${L.fmtLengkap(w.mulai)} · ditutup ${L.fmtJam(w.berakhir)} WITA · ruang tunggu dibuka ${L.fmtJam(w.lobi)} WITA`) : h('p.small', 'Atur jadwal di menu Jadwal ujian.')),
        h('div.hero-act',
          d.fase === 'berlangsung' ? null : h('button.btn.btn-gold', { onclick: () => kontrol('buka-sekarang') }, d.fase === 'ditutup' ? 'Buka ulang sekarang (susulan)' : 'Buka sekarang'),
          d.fase === 'berlangsung' ? h('button.btn', { onclick: () => kontrol('perpanjang', { menit: 5 }) }, '+5 menit') : null,
          d.fase === 'berlangsung' ? h('button.btn', { onclick: () => kontrol('perpanjang', { menit: 10 }) }, '+10 menit') : null,
          d.fase === 'berlangsung' ? h('button.btn.btn-danger', { onclick: () => kontrol('tutup-sekarang') }, 'Tutup sekarang') : null,
          h('button.btn.btn-ghost.on-dark', { onclick: () => kontrol('cadangkan') }, 'Cadangkan database'))),
      tiles,
      h('section.two',
        h('div.panel.card-pad',
          h('h2.h2', 'Kesiapan ujian final'),
          h('ul.ceks',
            cek(!!w.mulai, 'Jadwal serentak', w.mulai ? L.fmtLengkap(w.mulai) + ` · ${st.durasi} menit` : 'Belum ditetapkan', '#jadwal'),
            cek(st.mode === 'resmi' ? true : 'warn', `Mode ${st.mode === 'resmi' ? 'resmi' : 'simulasi'}`, st.mode === 'simulasi' ? `Peserta mengerjakan ${soalSim?.aktif || 0} soal latihan. Ubah ke resmi sebelum hari H, lalu reset sesi.` : `Bank soal resmi: ${soalResmi?.aktif || 0} soal aktif`, '#jadwal'),
            cek((soalResmi?.aktif || 0) > 0, 'Bank soal resmi', `${soalResmi?.aktif || 0} aktif dari ${soalResmi?.n || 0} soal`, '#soal'),
            cek(pk.length > 0, 'Pangkalan terdaftar', `${pk.length} pangkalan, ${d.peserta} peserta`, '#pangkalan'),
            cek(!kurang.length && !lebih.length ? true : 'warn', `Jumlah utusan ${st.min_peserta}–${st.maks_peserta} orang`, kurang.length || lebih.length ? [...kurang.map((p) => `${p.nama} (${p.jumlah})`), ...lebih.map((p) => `${p.nama} (${p.jumlah})`)].join(', ') : 'Semua pangkalan sesuai ketentuan', '#pangkalan'),
            cek(st.alamat_publik ? true : 'warn', 'Alamat situs di kartu login', st.alamat_publik || `Belum diisi — kartu akan memakai ${location.origin}`, '#pengaturan'),
            cek(st.acak_soal && st.acak_opsi ? true : 'warn', 'Pengacakan soal & opsi', st.acak_soal && st.acak_opsi ? 'Aktif — urutan berbeda tiap peserta' : 'Sebagian nonaktif', '#lantara-aturan'))),
        h('div.panel.card-pad',
          h('h2.h2', 'Cetak & unduh'),
          h('div.linklist',
            h('a.btn.btn-block', { href: '/cetak?jenis=kartu', target: '_blank' }, 'Kartu login semua peserta'),
            h('a.btn.btn-block', { href: '/cetak?jenis=rekap', target: '_blank' }, 'Lembar rekapitulasi Top 8'),
            h('a.btn.btn-block', { href: '/cetak?jenis=final', target: '_blank' }, 'Lembar penilaian juri (final)'),
            h('button.btn.btn-block', { onclick: () => A.download('/api/panitia/ekspor/akun.csv') }, 'Ekspor akun peserta (CSV)')),
          h('p.hint', `Versi aset ${d.build} · ${d.sse} layar terhubung`))));
  };

  // ================= JADWAL (bahasa sederhana, jam 24 jam) =================
  A.views.jadwal = async (el) => {
    const [s, d] = await Promise.all([api('GET', '/api/panitia/pengaturan'), api('GET', '/api/panitia/ringkasan')]);
    const S = { mode: s.mode, mulai: s.mulai || null, durasi: s.durasi || 60, lobi: s.lobi_menit ?? 15, pengumuman: s.pengumuman || '' };
    const pad = L.pad;
    const tgl = h('input.input', { type: 'date' });
    const jam = h('select.select', Array.from({ length: 24 }, (_, i) => h('option', { value: i }, pad(i))));
    const mnt = h('select.select', Array.from({ length: 60 }, (_, i) => h('option', { value: i }, pad(i))));
    const dur = h('input.input', { type: 'number', min: 1, max: 600 });
    const lob = h('input.input', { type: 'number', min: 0, max: 240 });
    const ann = h('textarea.textarea', { rows: 2, placeholder: 'Contoh: Ujian dimulai tepat 19.30 WITA. Siapkan kuota & baterai.' }, S.pengumuman);
    const modeCards = h('div.mode-cards');
    const ringkas = h('div.jd-sum'); const status = h('div.jd-now');
    const lokal = (t) => L.toLocalInput(t); // 'YYYY-MM-DDTHH:MM' (WITA)
    const syncInputs = () => {
      if (!S.mulai) { tgl.value = ''; return; }
      const [dd, tt] = lokal(S.mulai).split('T'); tgl.value = dd; jam.value = String(Number(tt.slice(0, 2))); mnt.value = String(Number(tt.slice(3, 5)));
    };
    const fromInputs = () => { if (!tgl.value) return null; return L.fromLocalInput(`${tgl.value}T${pad(jam.value)}:${pad(mnt.value)}`); };
    const setMulai = (t) => { S.mulai = t; syncInputs(); draw(); };
    const bulat = (t) => Math.ceil(t / 60000) * 60000;
    const besok = (hh, mm) => { const t = now() + 8 * 3600000; const dt = new Date(t); const base = Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate() + 1, hh, mm) - 8 * 3600000; return base; };
    const malam = (hh, mm) => { const dt = new Date(now() + 8 * 3600000); return Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate(), hh, mm) - 8 * 3600000; };
    const preset = (label, fn) => h('button.btn.btn-sm.btn-chip', { type: 'button', onclick: () => setMulai(fn()) }, label);
    const chips = (vals, get, set, suf) => h('div.chips', vals.map((v) => h('button.btn.btn-sm.btn-chip' + (get() === v ? '.on' : ''), { type: 'button', onclick: () => { set(v); draw(); } }, `${v} ${suf}`)));
    const durChips = h('div'); const lobChips = h('div');

    const draw = () => {
      // kartu mode
      const mk = (val, judul, ket) => h('button.mode-card' + (S.mode === val ? '.on' : ''), { type: 'button', onclick: () => { S.mode = val; draw(); } },
        h('span.mc-dot'), h('b', judul), h('small', ket));
      fill(modeCards,
        mk('simulasi', 'Simulasi (latihan)', 'Peserta mengerjakan soal latihan untuk uji coba. Hasilnya nanti bisa dihapus lewat Reset.'),
        mk('resmi', 'Resmi (ujian final sebenarnya)', 'Peserta mengerjakan bank soal resmi. Nilai masuk rekap Top 8.'));
      fill(durChips, chips([15, 30, 45, 60, 90, 120], () => S.durasi, (v) => { S.durasi = v; dur.value = v; }, 'menit'));
      fill(lobChips, chips([5, 10, 15, 30], () => S.lobi, (v) => { S.lobi = v; lob.value = v; }, 'menit'));
      if (document.activeElement !== dur) dur.value = S.durasi; if (document.activeElement !== lob) lob.value = S.lobi;
      // ringkasan linimasa
      const t = now();
      if (!S.mulai) fill(ringkas, h('p.jd-warn', 'Pilih tanggal dan jam mulai di atas.'));
      else {
        const lobi = S.mulai - S.lobi * 60000, akhir = S.mulai + S.durasi * 60000; const lewat = akhir <= t;
        fill(ringkas,
          h('ol.jd-line',
            h('li', h('span.jd-t', L.fmtJam(lobi)), h('div', h('b', 'Ruang tunggu dibuka'), h('small', `Peserta bisa masuk & mengunduh soal (terkunci) ${S.lobi} menit sebelum mulai`))),
            h('li.mid', h('span.jd-t', L.fmtJam(S.mulai)), h('div', h('b', 'Ujian dimulai'), h('small', L.fmtTanggal(S.mulai)))),
            h('li', h('span.jd-t', L.fmtJam(akhir)), h('div', h('b', 'Ujian ditutup'), h('small', `Durasi ${S.durasi} menit. Jawaban terkirim otomatis.`)))),
          lewat ? h('p.jd-warn', 'Waktu ini sudah lewat. Peserta akan melihat “jadwal sudah lewat”. Pilih waktu di masa depan atau tekan “Sekarang”.')
            : S.mulai < t ? h('p.jd-warn.soft', 'Waktu mulai sudah lewat tetapi ujian belum ditutup, jadi peserta langsung bisa mengerjakan.') : h('p.jd-ok', `Dimulai ${L.relatif(S.mulai - t)} lagi.`));
      }
    };
    const tickStatus = async () => {
      try {
        const r = await api('GET', '/api/panitia/ringkasan'); const w = r.window; const rin = r.rinci || {};
        const FZ = { 'belum-dijadwalkan': 'Belum dijadwalkan', 'belum-buka': 'Menunggu ruang tunggu dibuka', lobi: 'Ruang tunggu sudah dibuka', berlangsung: 'Ujian sedang berlangsung', ditutup: 'Ujian sudah ditutup' };
        fill(status, h('b', 'Saat ini: ' + (FZ[r.fase] || r.fase)), h('span', w.mulai ? ` · jadwal tersimpan ${L.fmtLengkap(w.mulai)}, ${r.pengaturan.durasi} menit` : ''),
          h('small', `${rin.ruang || 0} di ruang tunggu · ${(rin.mengerjakan || 0) + (rin.terjawab || 0) + (rin.terputus || 0)} mengerjakan · ${rin.selesai || 0} selesai · ${rin.belum || 0} belum masuk`));
      } catch {}
    };
    const terapkan = async () => {
      S.pengumuman = ann.value;
      if (!S.mulai) return toast('Pilih tanggal dan jam mulai dulu.', 'warn');
      if (S.mode !== s.mode && !(await L.confirm('Ganti jenis ujian?', S.mode === 'simulasi' ? 'Peserta akan mengerjakan soal latihan. Setelah simulasi, gunakan Reset sesi agar peserta bisa mengikuti ujian resmi.' : 'Peserta akan mengerjakan bank soal resmi. Pastikan sesi simulasi sudah di-reset.'))) return;
      try { await api('PUT', '/api/panitia/pengaturan', { mode: S.mode, mulai: S.mulai, durasi: S.durasi, lobi_menit: S.lobi, pengumuman: S.pengumuman }); toast('Jadwal diterapkan. Peserta yang sedang menunggu langsung memakai jadwal baru.', 'ok'); s.mode = S.mode; tickStatus(); } catch (e) { A.err(e); }
    };
    [tgl, jam, mnt].forEach((x) => x.addEventListener('input', () => { S.mulai = fromInputs(); draw(); }));
    dur.addEventListener('input', () => { S.durasi = Math.max(1, Number(dur.value) || 1); draw(); });
    lob.addEventListener('input', () => { S.lobi = Math.max(0, Number(lob.value) || 0); draw(); });
    syncInputs(); draw(); tickStatus(); A.every(tickStatus, 4000);

    fill(el,
      A.head('Jadwal ujian', 'Atur kapan peserta bisa mengerjakan. Semua jam memakai WITA dan format 24 jam (19.30 = setengah delapan malam).', h('button.btn.btn-primary', { onclick: terapkan }, 'Terapkan jadwal')),
      status,
      h('div.jd-grid',
        h('section.panel.card-pad', h('h2.h2', h('span.jd-n', '1'), 'Jenis ujian'), modeCards),
        h('section.panel.card-pad', h('h2.h2', h('span.jd-n', '2'), 'Kapan dimulai?'),
          h('div.chips', preset('Sekarang', () => now()), preset('5 menit lagi', () => bulat(now() + 5 * 60000)), preset('15 menit lagi', () => bulat(now() + 15 * 60000)), preset('30 menit lagi', () => bulat(now() + 30 * 60000)), preset('Malam ini 19.30', () => malam(19, 30)), preset('Besok 08.00', () => besok(8, 0)), preset('Besok 19.30', () => besok(19, 30))),
          h('div.jd-when', A.fld('Tanggal', tgl), A.fld('Jam (00–23)', jam), A.fld('Menit', mnt))),
        h('section.panel.card-pad', h('h2.h2', h('span.jd-n', '3'), 'Berapa lama?'), durChips, A.fld('atau ketik sendiri (menit)', dur),
          h('p.label.mt', 'Ruang tunggu dibuka berapa menit sebelum mulai?'), lobChips, A.fld('atau ketik sendiri (menit)', lob)),
        h('section.panel.card-pad', h('h2.h2', h('span.jd-n', '4'), 'Pengumuman (opsional)'), ann, h('p.hint', 'Tampil sebagai pita kuning di ruang tunggu dan ruang ujian. Kosongkan untuk menyembunyikan.')),
        h('section.panel.card-pad.jd-span', h('h2.h2', 'Hasil jadwal'), ringkas,
          h('p.hint', 'Salah memasukkan waktu? Cukup ubah di sini lalu “Terapkan jadwal”. Peserta yang sedang di ruang tunggu otomatis mengikuti jadwal baru dalam beberapa detik, tanpa perlu keluar dan masuk lagi.'))));
  };

  // ================= PENGATURAN (umum) & ATURAN LANTARA =================
  function formKit(s) {
    const f = {};
    const inp = (k, attrs = {}) => (f[k] = h('input.input', { value: s[k] ?? '', ...attrs }));
    const tog = (k, label, hint) => h('label.check.tog', (f[k] = h('input', { type: 'checkbox', checked: !!s[k] })), h('span', h('b', label), hint ? h('small.hint', h('br'), hint) : null));
    return { f, inp, tog };
  }
  A.views.pengaturan = async (el) => {
    const s = await api('GET', '/api/panitia/pengaturan'); const { f, inp } = formKit(s);
    const save = async () => {
      const body = {}; for (const k of ['penyelenggara', 'kontak', 'alamat_publik']) body[k] = f[k].value.trim();
      try { await api('PUT', '/api/panitia/pengaturan', body); toast('Pengaturan tersimpan', 'ok'); route(); } catch (e) { A.err(e); }
    };
    const pw1 = h('input.input', { type: 'password', autocomplete: 'new-password', placeholder: 'Minimal 8 karakter' });
    const pw2 = h('input.input', { type: 'password', autocomplete: 'new-password' });
    fill(el,
      A.head('Pengaturan', 'Pengaturan umum LKPT 2026. Aturan khusus Laga Nalar Lantara ada di menu Lantara → Aturan & pengaturan.', h('button.btn.btn-primary', { onclick: save }, 'Simpan perubahan')),
      h('div.form-grid',
        h('section.panel.card-pad',
          h('h2.h2', 'Identitas & kontak'),
          A.fld('Penyelenggara', inp('penyelenggara')), A.fld('Kontak bantuan untuk peserta', inp('kontak'), 'Contoh: WA Sekretariat 08xx-xxxx-xxxx'),
          A.fld('Alamat situs untuk peserta', inp('alamat_publik', { placeholder: 'https://…' }), 'Dicetak di kartu login. Kosongkan untuk memakai alamat yang sedang dibuka.')),
        h('section.panel.card-pad',
          h('h2.h2', 'Keamanan'),
          A.fld('Kata sandi baru panitia', pw1), A.fld('Ulangi kata sandi', pw2),
          h('button.btn', { onclick: async () => {
            if (pw1.value.length < 8) return toast('Minimal 8 karakter', 'warn'); if (pw1.value !== pw2.value) return toast('Kata sandi tidak sama', 'warn');
            try { await api('PUT', '/api/panitia/pengaturan', { sandi_baru: pw1.value }); toast('Kata sandi diganti. Sesi panitia lain otomatis keluar.', 'ok'); pw1.value = pw2.value = ''; } catch (e) { A.err(e); }
          } }, 'Ganti kata sandi')),
        h('section.panel.card-pad.danger',
          h('h2.h2', 'Zona berbahaya'),
          h('p.small', 'Database otomatis dicadangkan sebelum reset (folder data/cadangan).'),
          h('button.btn.btn-ghost', { style: { whiteSpace: 'normal' }, onclick: () => resetDlg(true) }, 'RESET TOTAL (hapus semua data kegiatan)'))));
  };
  A.views['lantara-aturan'] = async (el) => {
    const s = await api('GET', '/api/panitia/pengaturan'); const { f, inp, tog } = formKit(s);
    const bobot = TINGKAT.map((t) => h('input.input', { type: 'number', step: '0.5', min: 0, value: s.bobot?.[t] ?? 1, 'data-t': t }));
    const save = async () => {
      const body = { bobot: Object.fromEntries(bobot.map((b) => [b.dataset.t, Number(b.value)])) };
      for (const k of ['top_n', 'jumlah_finalis', 'min_peserta', 'maks_peserta']) body[k] = Number(f[k].value);
      for (const k of ['judul', 'subjudul']) body[k] = f[k].value.trim();
      for (const k of ['acak_soal', 'acak_opsi', 'tampilkan_nilai']) body[k] = f[k].checked;
      try { await api('PUT', '/api/panitia/pengaturan', body); toast('Pengaturan Lantara tersimpan', 'ok'); route(); } catch (e) { A.err(e); }
    };
    fill(el,
      A.head('Aturan & pengaturan Lantara', 'Aturan penilaian dan tampilan khusus Laga Nalar Lantara. Untuk waktu ujian, buka menu Jadwal ujian.', h('button.btn.btn-primary', { onclick: save }, 'Simpan perubahan')),
      h('div.form-grid',
        h('section.panel.card-pad',
          h('h2.h2', 'Aturan penilaian'),
          h('div.row2', A.fld('Top N per pangkalan', inp('top_n', { type: 'number', min: 1 }), 'Juknis: 8 nilai tertinggi'), A.fld('Jumlah pangkalan finalis', inp('jumlah_finalis', { type: 'number', min: 1 }))),
          h('div.row2', A.fld('Utusan minimal', inp('min_peserta', { type: 'number', min: 1 })), A.fld('Utusan maksimal', inp('maks_peserta', { type: 'number', min: 1 }))),
          h('p.label', 'Bobot jawaban benar per tingkat'),
          h('div.row3', bobot.map((b, i) => A.fld(TINGKAT[i], b))),
          h('p.hint', 'Salah dan kosong bernilai 0 (tanpa pengurangan). Perubahan bobot/kunci langsung menghitung ulang rekap.'),
          tog('acak_soal', 'Acak urutan soal', 'Diacak di dalam tiap kategori; berbeda untuk tiap peserta.'),
          tog('acak_opsi', 'Acak urutan pilihan jawaban'),
          tog('tampilkan_nilai', 'Tampilkan nilai ke peserta setelah selesai', 'Disarankan nonaktif sampai pengumuman resmi.')),
        h('section.panel.card-pad',
          h('h2.h2', 'Tampilan halaman peserta Lantara'),
          A.fld('Judul', inp('judul')), A.fld('Subjudul', inp('subjudul'))),
        h('section.panel.card-pad.danger',
          h('h2.h2', 'Reset ujian'),
          h('p.small', 'Menghapus semua jawaban dan status ujian peserta (akun tetap). Biasanya dipakai setelah simulasi. Database dicadangkan dulu.'),
          h('button.btn.btn-danger', { onclick: () => resetDlg(false) }, 'Reset semua sesi ujian'))));
  };
  function resetDlg(all) {
    const inp = h('input.input', { placeholder: 'Ketik RESET' });
    modal({ title: all ? 'RESET TOTAL — hapus semua data kegiatan?' : 'Reset semua sesi?',
      body: h('div', all
        ? h('div', h('p', h('b', 'Yang dihapus permanen: '), 'semua pangkalan & akunnya, peserta, jawaban ujian, karya & like, berkas administrasi yang diunggah, log aktivitas, jadwal ujian, pengumuman, dan status layar/final.'),
          h('p', h('b', 'Yang tetap: '), 'kata sandi panitia, bank soal, dan aturan lomba. Sebuah cadangan otomatis dibuat sebelum reset.'))
        : h('p', 'Semua jawaban dan status ujian peserta dihapus (akun tetap). Biasanya dipakai setelah simulasi.'), inp),
      actions: [{ label: 'Batal', cls: 'btn-ghost' }, { label: all ? 'Reset total' : 'Reset', cls: 'btn-danger', onClick: async () => { try { await api('POST', '/api/panitia/reset', { konfirmasi: inp.value.trim(), mode: all ? 'total' : 'sesi' }); toast('Reset selesai', 'ok'); A.cabang = null; location.hash = '#ringkasan'; route(); } catch (e) { A.err(e); return false; } } }] });
  }

  // ================= BANK SOAL =================
  A.views.soal = async (el) => {
    const paket = new URLSearchParams(location.hash.split('?')[1] || '').get('paket') === 'simulasi' ? 'simulasi' : 'resmi';
    let list = await api('GET', '/api/panitia/soal?paket=' + paket);
    const q = h('input.input', { type: 'search', placeholder: 'Cari teks soal…' });
    const fk = h('select.select', h('option', { value: '' }, 'Semua kategori'), [...new Set([...KAT, ...list.map((x) => x.kategori)])].map((k) => h('option', { value: k }, k)));
    const ft = h('select.select', h('option', { value: '' }, 'Semua tingkat'), TINGKAT.map((k) => h('option', { value: k }, k)));
    const body = h('div.soal-list'); const count = h('span.muted.small');
    const render = () => {
      const s = q.value.toLowerCase();
      const rows = list.filter((x) => (!fk.value || x.kategori === fk.value) && (!ft.value || x.tingkat === ft.value) && (!s || (x.teks + ' ' + x.opsi.join(' ')).toLowerCase().includes(s)));
      count.textContent = `${rows.length} dari ${list.length} soal · ${list.filter((x) => x.aktif).length} aktif`;
      fill(body, rows.map((x) => h('article.soal-item' + (x.aktif ? '' : '.off'),
        h('div.si-no', x.no ?? '–'),
        h('div.si-main',
          h('div.si-meta', h('span.chip.chip-nila', x.kategori), h('span.chip.chip-abu', x.tingkat), x.bacaan ? h('span.chip.chip-emas', 'Ada bacaan') : null, x.aktif ? null : h('span.chip.chip-merah', 'Nonaktif')),
          h('p.si-q', x.teks),
          h('ol.si-opts', x.opsi.map((o, i) => h('li' + (i === x.kunci ? '.key' : ''), h('b', LET[i]), o)))),
        h('div.si-act', h('button.btn.btn-sm', { onclick: () => edit(x) }, 'Ubah'), h('button.btn.btn-sm.btn-ghost', { onclick: async () => { try { const r = await api('PUT', '/api/panitia/soal/' + x.id, { aktif: !x.aktif }); Object.assign(x, r); render(); } catch (e) { A.err(e); } } }, x.aktif ? 'Nonaktifkan' : 'Aktifkan')))));
    };
    const edit = (x) => {
      const isNew = !x; x = x || { paket, no: '', kategori: KAT[0], tingkat: 'Mudah', teks: '', bacaan: '', opsi: ['', '', '', ''], kunci: 0, aktif: true };
      const teks = h('textarea.textarea', { rows: 3 }, x.teks); const bac = h('textarea.textarea', { rows: 2, placeholder: 'Opsional — teks bacaan yang ditampilkan di atas soal' }, x.bacaan || '');
      const no = h('input.input', { type: 'number', value: x.no ?? '' });
      const kat = h('input.input', { value: x.kategori, list: 'katlist' });
      const tk = h('select.select', TINGKAT.map((t) => h('option', { value: t, selected: t === x.tingkat }, t)));
      const opts = [0, 1, 2, 3, 4].map((i) => h('div.opt-ed', h('label.radio', h('input', { type: 'radio', name: 'kunci', value: i, checked: x.kunci === i }), h('b', LET[i])), h('input.input', { value: x.opsi[i] || '', placeholder: i < 4 ? `Pilihan ${LET[i]}` : 'Pilihan E (opsional)' })));
      const akt = h('input', { type: 'checkbox', checked: x.aktif });
      modal({ title: isNew ? 'Tambah soal' : `Ubah soal ${x.no ?? ''}`, wide: true,
        body: h('div', h('datalist#katlist', KAT.map((k) => h('option', { value: k }))),
          h('div.row3', A.fld('Nomor', no), A.fld('Kategori', kat), A.fld('Tingkat', tk)),
          A.fld('Teks soal', teks), A.fld('Bacaan', bac),
          h('p.label', 'Pilihan jawaban — pilih bulatan untuk kunci'), h('div.opt-eds', opts),
          h('label.check', akt, h('span', 'Soal aktif (ikut diujikan)')),
          isNew ? null : h('p.hint', 'Mengubah kunci jawaban setelah ujian akan langsung menghitung ulang semua nilai.')),
        actions: [
          isNew ? null : { label: 'Hapus', cls: 'btn-ghost danger-text', onClick: async () => { if (!(await L.confirm('Hapus soal ini?', 'Jawaban peserta untuk soal ini tidak lagi dihitung.', { cls: 'btn-danger', ok: 'Hapus' }))) return false; await api('DELETE', '/api/panitia/soal/' + x.id); list = list.filter((y) => y.id !== x.id); render(); } },
          { label: 'Batal', cls: 'btn-ghost' },
          { label: 'Simpan', cls: 'btn-primary', onClick: async () => {
            const opsi = opts.map((o) => o.querySelector('.input').value.trim());
            while (opsi.length && !opsi[opsi.length - 1]) opsi.pop();
            const kunci = Number((opts.find((o) => o.querySelector('input[type=radio]').checked) || opts[0]).querySelector('input[type=radio]').value);
            const data = { paket, no: no.value, kategori: kat.value, tingkat: tk.value, teks: teks.value, bacaan: bac.value, opsi, kunci, aktif: akt.checked };
            try { const r = isNew ? await api('POST', '/api/panitia/soal', data) : await api('PUT', '/api/panitia/soal/' + x.id, data); if (isNew) list.push(r); else Object.assign(x, r); list.sort((a, b) => (a.no ?? 0) - (b.no ?? 0)); render(); toast('Soal tersimpan', 'ok'); }
            catch (e) { A.err(e); return false; }
          } },
        ].filter(Boolean) });
    };
    const impor = () => {
      const ta = h('textarea.textarea', { rows: 8, placeholder: 'no,kategori,tingkat,teks,a,b,c,d,kunci,bacaan\n1,Kepramukaan,Mudah,"Hari Pramuka diperingati setiap tanggal …",17 Agustus,14 Agustus,28 Oktober,10 November,B,' });
      const file = h('input', { type: 'file', accept: '.csv,.txt,.json', onchange: async () => { ta.value = await file.files[0].text(); } });
      const ganti = h('input', { type: 'checkbox' });
      modal({ title: 'Impor soal', wide: true, body: h('div',
        h('p.small', 'Tempel CSV dari Excel/Google Sheets (kolom: no, kategori, tingkat, teks, a, b, c, d, kunci, bacaan) atau unggah berkas. Kunci berupa huruf A–E.'),
        h('p', file), ta, h('label.check', ganti, h('span', `Ganti seluruh soal paket ${paket} (hapus yang lama)`))),
      actions: [{ label: 'Batal', cls: 'btn-ghost' }, { label: 'Impor', cls: 'btn-primary', onClick: async () => {
        let payload = { paket, ganti: ganti.checked };
        const v = ta.value.trim(); if (!v) return false;
        if (v.startsWith('[')) { try { payload.data = JSON.parse(v); } catch { toast('JSON tidak valid', 'err'); return false; } } else payload.csv = v;
        try { const r = await api('POST', '/api/panitia/soal/impor', payload); toast(`${r.jumlah} soal diimpor`, 'ok'); route(); } catch (e) { A.err(e); return false; }
      } }] });
    };
    const ekspor = () => A.csv([['no', 'kategori', 'tingkat', 'teks', 'a', 'b', 'c', 'd', 'e', 'kunci', 'bacaan', 'aktif'], ...list.map((x) => [x.no, x.kategori, x.tingkat, x.teks, ...[0, 1, 2, 3, 4].map((i) => x.opsi[i] || ''), LET[x.kunci], x.bacaan, x.aktif ? 1 : 0])], `bank-soal-${paket}.csv`);
    fill(el,
      A.head('Bank soal', 'Kunci jawaban tidak pernah dikirim ke perangkat peserta. Paket soal dienkripsi sampai detik ujian dibuka.',
        h('button.btn.btn-sm', { onclick: impor }, 'Impor CSV'), h('button.btn.btn-sm', { onclick: ekspor }, 'Ekspor CSV'), h('button.btn.btn-primary.btn-sm', { onclick: () => edit(null) }, '+ Tambah soal')),
      h('div.tabs', h('a.tab' + (paket === 'resmi' ? '.on' : ''), { href: '#soal' }, 'Paket resmi'), h('a.tab' + (paket === 'simulasi' ? '.on' : ''), { href: '#soal?paket=simulasi' }, 'Paket simulasi')),
      h('div.toolbar', q, fk, ft, count), body);
    [q, fk, ft].forEach((x) => x.addEventListener('input', render)); render();
  };

  // ================= PANGKALAN & PESERTA =================
  A.views.pangkalan = async (el) => {
    const st = A.settings;
    const info = await api('GET', '/api/lomba'); const LB = info.lomba;
    let pks = await api('GET', '/api/panitia/pangkalan');
    let sel = Number(new URLSearchParams(location.hash.split('?')[1] || '').get('id')) || pks[0]?.id || null;
    const listEl = h('div.pk-list'); const detail = h('div.pk-detail'); const q = h('input.input', { type: 'search', placeholder: 'Cari pangkalan…' });
    const ikut = (p) => String(p.lomba || '').split(',').filter(Boolean);
    const renderList = () => {
      const s = q.value.toLowerCase();
      fill(listEl, pks.filter((p) => !s || (p.nama + p.asal + p.gudep + p.kode).toLowerCase().includes(s)).map((p) => {
        const warn = ikut(p).includes('lantara') && (p.jumlah < st.min_peserta || p.jumlah > st.maks_peserta);
        return h('button.pk-item' + (p.id === sel ? '.on' : ''), { type: 'button', onclick: () => { sel = p.id; renderList(); renderDetail(); } },
          h('b', p.nama), h('small', [p.kode, p.gudep && 'Gudep ' + p.gudep, p.asal].filter(Boolean).join(' · ') || '—'),
          h('span.pk-badges', ikut(p).length ? ikut(p).map((x) => h('span.chip.chip-nila', { title: LB.find((l) => l.slug === x)?.nama }, LB.find((l) => l.slug === x)?.singkat || x)) : h('span.chip.chip-abu', 'belum pilih cabang'),
            ikut(p).includes('lantara') ? h('span.chip' + (warn ? '.chip-merah' : '.chip-abu'), `${p.jumlah} org`) : null,
            p.adm ? h('span.chip.chip-' + ({ lengkap: 'hijau', diperiksa: 'nila', revisi: 'emas', sebagian: 'abu', kosong: 'abu' }[p.adm.status]), { title: `Berkas pendaftaran ${p.adm.ada}/${p.adm.wajib} wajib diunggah, ${p.adm.sesuai} sesuai` }, { lengkap: 'Terdaftar ✓', diperiksa: 'Berkas diperiksa', revisi: 'Berkas revisi', sebagian: `Berkas ${p.adm.ada}/${p.adm.wajib}`, kosong: 'Belum unggah berkas' }[p.adm.status]) : null));
      }));
      if (!pks.length) fill(listEl, h('p.empty.small', 'Belum ada pangkalan. Tambahkan manual atau impor CSV.'));
    };
    const lombaBoxes = (cur) => { const boxes = LB.map((l) => ({ l, cb: h('input', { type: 'checkbox', checked: cur.includes(l.slug) }) })); return { boxes, el: h('div.lb-boxes', boxes.map(({ l, cb }) => h('label.check.lb-box', cb, h('span', h('b', `${l.ikon} ${l.nama}`))))), val: () => boxes.filter((b) => b.cb.checked).map((b) => b.l.slug) }; };
    const pkForm = (p) => {
      const f = { nama: h('input.input', { value: p?.nama || '' }), gudep: h('input.input', { value: p?.gudep || '' }), asal: h('input.input', { value: p?.asal || '', placeholder: 'Kab./Kota' }), pembina: h('input.input', { value: p?.pembina || '' }), kontak: h('input.input', { value: p?.kontak || '' }), catatan: h('input.input', { value: p?.catatan || '' }) };
      const lb = lombaBoxes(p ? ikut(p) : []);
      return { f, lb, el: h('div', h('div.row2', A.fld('Nama pangkalan / sekolah', f.nama), A.fld('Nomor gudep', f.gudep)), h('div.row2', A.fld('Asal (Kab./Kota)', f.asal), A.fld('Pembina pendamping', f.pembina)), h('div.row2', A.fld('Kontak pembina', f.kontak), A.fld('Catatan', f.catatan)), h('p.label', 'Cabang lomba yang diikuti'), lb.el, h('p.hint', 'Cabang yang tidak dicentang akan terkunci di portal pangkalan. Lantara baru terbuka bila dicentang di sini.')), val: () => ({ ...Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.value])), lomba: lb.val() }) };
    };
    const addPk = () => {
      const fm = pkForm(null); const names = h('textarea.textarea', { rows: 6, placeholder: 'Satu nama per baris (8–12 orang).' });
      const namesFld = A.fld('Peserta Laga Nalar Lantara (opsional)', names, 'Kode peserta & PIN dibuat otomatis. Hanya muncul bila cabang Lantara dicentang.');
      const sync = () => { const on = fm.lb.val().includes('lantara'); namesFld.hidden = !on; if (!on) names.value = ''; };
      fm.lb.boxes.forEach(({ cb }) => cb.addEventListener('change', sync)); sync();
      modal({ title: 'Tambah pangkalan', wide: true, body: h('div', fm.el, namesFld),
        actions: [{ label: 'Batal', cls: 'btn-ghost' }, { label: 'Simpan', cls: 'btn-primary', onClick: async () => { try { const r = await api('POST', '/api/panitia/pangkalan', { ...fm.val(), peserta: names.value.split(/\r?\n/) }); sel = r.id; pks = await api('GET', '/api/panitia/pangkalan'); renderList(); renderDetail(); toast('Pangkalan ditambahkan', 'ok'); } catch (e) { A.err(e); return false; } } }] });
    };
    const imporPk = () => {
      const ta = h('textarea.textarea', { rows: 9, placeholder: 'pangkalan,gudep,asal,pembina,lomba,nama\nSMAN 5 Makassar,11.051,Kota Makassar,Kak Andi,"lantara,poster",Nurul Azizah\nSMAN 5 Makassar,11.051,Kota Makassar,Kak Andi,"lantara,poster",Muh. Rizky' });
      const file = h('input', { type: 'file', accept: '.csv,.txt', onchange: async () => { ta.value = await file.files[0].text(); } });
      modal({ title: 'Impor pangkalan & peserta dari CSV', wide: true, body: h('div', h('p.small', 'Satu baris per peserta Lantara. Kolom wajib: pangkalan, nama. Opsional: gudep, asal, pembina, lomba (isi: lantara, semaphore, tari, scoutpreneur, presentasi, poster dipisah koma). Pangkalan yang tidak ikut Lantara cukup didaftarkan lewat tombol “+ Pangkalan”.'), h('p', file), ta),
        actions: [{ label: 'Batal', cls: 'btn-ghost' }, { label: 'Impor', cls: 'btn-primary', onClick: async () => { try { const r = await api('POST', '/api/panitia/pangkalan/impor', { csv: ta.value }); toast(`${r.pangkalan} pangkalan baru, ${r.peserta} peserta ditambahkan`, 'ok'); route(); } catch (e) { A.err(e); return false; } } }] });
    };
    const salin = async (t) => { try { await navigator.clipboard.writeText(t); toast('Disalin', 'ok'); } catch { modal({ title: 'Salin manual', body: h('textarea.textarea', { rows: 6, readOnly: true }, t), actions: [{ label: 'Tutup', cls: 'btn-primary' }] }); } };
    const renderDetail = async () => {
      const p = pks.find((x) => x.id === sel);
      if (!p) return fill(detail, h('div.empty', h('p', 'Pilih pangkalan di sebelah kiri.')));
      let { rows } = await api('GET', '/api/panitia/peserta?pangkalan=' + p.id);
      const fm = pkForm(p); const showPin = { v: false }; const showPkPin = { v: false };
      const tbody = h('tbody'); const alertEl = h('div'); const pinEl = h('b.mono');
      const drawRows = () => {
        fill(tbody, rows.map((r, i) => h('tr',
          h('td.num', i + 1), h('td', h('b', r.nama)), h('td.mono', r.kode), h('td.mono', showPin.v ? r.pin : '••••••'),
          h('td', A.statusChip(r.st)), h('td.small', r.st?.d || ''), h('td.num', r.status === 'selesai' && r.skor != null ? r.skor : '–'),
          h('td.act', A.pesertaMenu(r, () => refreshRows())))));
        fill(alertEl, ikut(p).includes('lantara') && (rows.length < st.min_peserta || rows.length > st.maks_peserta) ? h('p.alert', `Jumlah utusan ${rows.length} orang — juknis meminta ${st.min_peserta}–${st.maks_peserta} orang.`) : null);
      };
      const drawPin = () => { pinEl.textContent = showPkPin.v ? p.pin : '••••••'; };
      const refreshRows = async () => {
        if ($('.menu:not([hidden])') || $('.modal-wrap')) return;
        try {
          const [r, np] = await Promise.all([api('GET', '/api/panitia/peserta?pangkalan=' + p.id), api('GET', '/api/panitia/pangkalan')]);
          if (sel !== p.id) return; rows = r.rows; pks = np; Object.assign(p, pks.find((x) => x.id === p.id) || {}); drawRows(); renderList();
        } catch (e) { if (e.status === 401) showLogin(); }
      };
      drawRows(); drawPin();
      const names = h('textarea.textarea', { rows: 3, placeholder: 'Tambah peserta: satu nama per baris' });
      const portalUrl = (st.alamat_publik || location.origin).replace(/\/$/, '');
      const akunTeks = `Akun portal ${p.nama}\nAlamat: ${portalUrl}\nKode: ${p.kode}\nPIN: ${p.pin}\n\nMasuk dengan kode & PIN di atas, lalu unggah kelengkapan berkas pendaftaran (satu kali untuk semua cabang). Setelah berkas dinyatakan sesuai, pangkalan terdaftar sebagai peserta.`;
      fill(detail,
        h('div.pk-head', h('div', h('h2.display', p.nama), h('p.muted', [p.gudep && 'Gudep ' + p.gudep, p.asal, p.pembina && 'Pembina: ' + p.pembina].filter(Boolean).join(' · '))),
          h('div.row-gap', ikut(p).includes('lantara') ? h('a.btn.btn-sm', { href: `/cetak?jenis=kartu&pangkalan=${p.id}`, target: '_blank' }, 'Cetak kartu peserta') : null, h('a.btn.btn-sm', { href: `/cetak?jenis=kartu-pangkalan&pangkalan=${p.id}`, target: '_blank' }, 'Cetak kartu akun pangkalan'))),
        h('section.panel.card-pad.pk-acc', h('div', h('p.label', 'Akun portal pangkalan'), h('p', 'Kode ', h('b.mono', p.kode), ' · PIN ', pinEl, ' ', h('button.linkbtn', { onclick: () => { showPkPin.v = !showPkPin.v; drawPin(); } }, '(lihat/sembunyikan)')),
          h('p.hint', 'Pembina masuk di halaman utama memakai kode & PIN ini untuk mengumpulkan karya dan mengelola peserta.')),
          h('div.row-gap', h('button.btn.btn-sm', { onclick: () => salin(akunTeks) }, 'Salin info akun'),
            h('button.btn.btn-sm.btn-ghost', { onclick: async () => { if (!(await L.confirm('Buat PIN baru?', 'PIN lama tidak berlaku dan pembina perlu masuk lagi.'))) return; try { const r = await api('POST', `/api/panitia/pangkalan/${p.id}/aksi`, { aksi: 'pin-baru' }); p.pin = r.pin; drawPin(); toast('PIN diganti', 'ok'); } catch (e) { A.err(e); } } }, 'PIN baru'))),
        ikut(p).includes('lantara') ? h('div', alertEl,
          h('h3.h3', 'Peserta Laga Nalar Lantara', h('small.muted', ' · status diperbarui otomatis')),
          h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '#'), h('th', 'Nama'), h('th', 'Kode'), h('th', h('button.linkbtn', { onclick: () => { showPin.v = !showPin.v; drawRows(); } }, 'PIN ', '(lihat)')), h('th', 'Status'), h('th', 'Keterangan'), h('th', 'Nilai'), h('th', ''))), tbody)),
          h('div.add-ps', names, h('button.btn.btn-sm', { onclick: async () => { try { await api('POST', '/api/panitia/peserta', { pangkalan_id: p.id, nama: names.value }); pks = await api('GET', '/api/panitia/pangkalan'); renderList(); renderDetail(); toast('Peserta ditambahkan', 'ok'); } catch (e) { A.err(e); } } }, 'Tambah peserta')))
          : h('p.empty.small', 'Pangkalan ini tidak mengikuti Laga Nalar Lantara. Centang cabang Lantara di bawah bila perlu.'),
        h('details.pk-edit', { open: !ikut(p).length }, h('summary', 'Data pangkalan & cabang yang diikuti'), fm.el,
          h('div.row-gap',
            h('button.btn.btn-primary.btn-sm', { onclick: async () => { try { await api('PUT', '/api/panitia/pangkalan/' + p.id, fm.val()); pks = await api('GET', '/api/panitia/pangkalan'); renderList(); renderDetail(); toast('Tersimpan', 'ok'); } catch (e) { A.err(e); } } }, 'Simpan'),
            h('button.btn.btn-sm.btn-ghost.danger-text', { onclick: async () => { if (!(await L.confirm('Hapus pangkalan?', `${p.nama} beserta ${rows.length} akun peserta dan karyanya akan dihapus.`, { cls: 'btn-danger', ok: 'Hapus' }))) return; try { await api('DELETE', '/api/panitia/pangkalan/' + p.id); pks = pks.filter((x) => x.id !== p.id); sel = pks[0]?.id; renderList(); renderDetail(); } catch (e) { A.err(e); } } }, 'Hapus pangkalan'))));
      A.every(refreshRows, 4000);
    };
    fill(el,
      A.head('Pangkalan & peserta', 'Tiap pangkalan punya akun portal (kode PK…) untuk mengumpulkan karya. Peserta Lantara punya kode & PIN sendiri.',
        h('button.btn.btn-sm', { onclick: imporPk }, 'Impor CSV'), h('button.btn.btn-sm', { onclick: () => A.download('/api/panitia/ekspor/akun.csv') }, 'Ekspor akun peserta'), h('a.btn.btn-sm', { href: '/cetak?jenis=kartu', target: '_blank' }, 'Cetak semua kartu'), h('button.btn.btn-primary.btn-sm', { onclick: addPk }, '+ Pangkalan')),
      h('section.pk-grid', h('div.pk-side', q, listEl), detail));
    q.addEventListener('input', renderList); renderList(); renderDetail();
  };

  // menu aksi per peserta (dipakai di pangkalan & pantau)
  A.pesertaMenu = (r, done) => {
    const act = async (aksi, title, msg, extra = {}, cls = 'btn-primary') => {
      if (title && !(await L.confirm(title, msg, { cls }))) return;
      try { await api('POST', `/api/panitia/peserta/${r.id}/aksi`, { aksi, ...extra }); toast('Berhasil', 'ok'); done && done(); } catch (e) { A.err(e); }
    };
    const items = [
      ['PIN baru', () => act('pin-baru', 'Buat PIN baru?', `PIN lama ${r.nama} tidak berlaku dan perangkat yang sedang masuk akan keluar.`)],
      ['Keluarkan dari perangkat', () => act('keluarkan', 'Keluarkan sesi login?', 'Peserta perlu masuk lagi dengan kode & PIN. Jawaban tetap aman.')],
      ['Tambah waktu pribadi…', () => {
        const m = h('input.input', { type: 'number', value: 5, min: -60, max: 120 });
        modal({ title: 'Tambah waktu', body: h('div', h('p.small', `Dispensasi khusus untuk ${r.nama} (mis. kendala teknis). Saat ini +${r.tambahan || 0} menit.`), A.fld('Menit (boleh negatif untuk mengoreksi)', m)), actions: [{ label: 'Batal', cls: 'btn-ghost' }, { label: 'Terapkan', cls: 'btn-primary', onClick: () => act('tambah-waktu', null, null, { menit: Number(m.value) }) }] });
      }],
      r.status === 'mengerjakan' ? ['Paksa selesai', () => act('paksa-selesai', 'Paksa selesai?', 'Jawaban terakhir yang tersimpan langsung dinilai.', {}, 'btn-danger')] : null,
      r.status === 'selesai' ? ['Buka kembali sesi', () => act('buka-kembali', 'Buka kembali?', 'Peserta dapat melanjutkan selama waktu ujian (plus tambahan pribadi) masih ada.')] : null,
      ['Reset sesi peserta', () => act('reset-sesi', 'Reset sesi?', 'Semua jawaban peserta ini dihapus dan ia dapat mengulang dari awal.', {}, 'btn-danger')],
      ['Ubah nama…', () => {
        const n = h('input.input', { value: r.nama });
        modal({ title: 'Ubah nama peserta', body: A.fld('Nama', n), actions: [{ label: 'Batal', cls: 'btn-ghost' }, { label: 'Simpan', cls: 'btn-primary', onClick: async () => { try { await api('PUT', '/api/panitia/peserta/' + r.id, { nama: n.value }); done && done(); } catch (e) { A.err(e); return false; } } }] });
      }],
      ['Hapus peserta', () => act('__hapus', 'Hapus peserta?', `${r.nama} (${r.kode}) beserta jawabannya dihapus permanen.`, {}, 'btn-danger')],
    ].filter(Boolean);
    const menu = h('div.menu', { hidden: true }, items.map(([label, fn]) => h('button', { type: 'button', onclick: async (e) => { e.stopPropagation(); menu.hidden = true; if (label === 'Hapus peserta') { if (!(await L.confirm('Hapus peserta?', `${r.nama} (${r.kode}) beserta jawabannya dihapus permanen.`, { cls: 'btn-danger', ok: 'Hapus' }))) return; try { await api('DELETE', '/api/panitia/peserta/' + r.id); done && done(); } catch (er) { A.err(er); } return; } fn(); } }, label)));
    const btn = h('button.btn.btn-sm.btn-ghost.dots', { type: 'button', 'aria-label': 'Aksi', onclick: (e) => { e.stopPropagation(); $$('.menu').forEach((m) => m !== menu && (m.hidden = true)); menu.hidden = !menu.hidden; } }, '⋯');
    return h('div.menu-wrap', btn, menu);
  };
  document.addEventListener('click', () => $$('.menu').forEach((m) => (m.hidden = true)));

  // ================= PANTAU =================
  A.views.pantau = async (el) => {
    const fpk = h('select.select', h('option', { value: '' }, 'Semua pangkalan'));
    const STF = { '': 'Semua status', belum: 'Belum masuk', masuk: 'Sudah masuk (tidak aktif)', ruang: 'Di ruang tunggu', mengerjakan: 'Mengerjakan', terjawab: 'Semua terjawab, belum kirim', terputus: 'Terputus (sinyal hilang)', selesai: 'Selesai', tidak: 'Tidak mengerjakan', daring: 'Daring (≤45 dtk)' };
    const fst = h('select.select', Object.entries(STF).map(([v, l]) => h('option', { value: v }, l)));
    const q = h('input.input', { type: 'search', placeholder: 'Cari nama/kode…' });
    const tiles = h('div.stats'); const tbody = h('tbody'); const info = h('span.muted.small'); const bar = h('div.livebar');
    let data = null; let pkLoaded = false;
    const draw = () => {
      if (!data) return;
      const t = data.now; const N = data.jumlahSoal || 1;
      const isOn = (r) => r.terakhir && t - r.terakhir < 45000;
      const c = { total: data.rows.length, masuk: 0, daring: 0, kerja: 0, selesai: 0, terputus: 0, terjawab: 0, ruang: 0 };
      for (const r of data.rows) { if (r.masuk) c.masuk++; if (isOn(r)) c.daring++; const k = r.st.k; if (k === 'mengerjakan' || k === 'terjawab' || k === 'terputus') c.kerja++; if (k === 'selesai') c.selesai++; if (k === 'terputus') c.terputus++; if (k === 'terjawab') c.terjawab++; if (k === 'ruang') c.ruang++; }
      fill(tiles, A.stat('Terdaftar', c.total), A.stat('Pernah masuk', c.masuk), A.stat('Di ruang tunggu', c.ruang, ''), A.stat('Daring', c.daring, 'live'), A.stat('Mengerjakan', c.kerja, 'jingga'), A.stat('Selesai', c.selesai, 'hijau'),
        c.terputus ? A.stat('Terputus', c.terputus, 'merah') : null, c.terjawab ? A.stat('Belum kirim', c.terjawab, '', 'semua terjawab') : null, A.stat('Belum masuk', c.total - c.masuk, c.total - c.masuk ? 'merah' : ''));
      const pctDone = c.total ? (c.selesai / c.total) * 100 : 0, pctKerja = c.total ? (c.kerja / c.total) * 100 : 0;
      fill(bar, h('i.lb-s', { style: { width: pctDone + '%' } }), h('i.lb-k', { style: { width: pctKerja + '%' } }));
      if (!pkLoaded) { pkLoaded = true; const seen = new Map(); data.rows.forEach((r) => seen.set(r.pk, r.pangkalan)); [...seen].forEach(([id, n]) => fpk.append(h('option', { value: id }, n))); }
      const s = q.value.toLowerCase();
      const rows = data.rows.filter((r) => (!fpk.value || String(r.pk) === fpk.value) && (!s || (r.nama + r.kode).toLowerCase().includes(s)) && (!fst.value || (fst.value === 'daring' ? isOn(r) : r.st.k === fst.value)));
      info.textContent = `${rows.length} peserta · diperbarui ${L.fmtJam(t, true)}`;
      fill(tbody, rows.map((r) => h('tr' + (['terputus', 'terjawab'].includes(r.st.k) ? '.row-warn' : ''),
        h('td', h('span.dot' + (isOn(r) ? '.on' : ''), { title: isOn(r) ? 'Daring' : 'Luring' })),
        h('td', h('b', r.nama), h('br'), h('small.muted.mono', r.kode)), h('td.small', r.pangkalan),
        h('td', A.statusChip(r.st), r.st.d ? h('br') : null, r.st.d ? h('small.muted', r.st.d) : null),
        h('td', h('div.mini', h('i', { style: { width: `${((r.dijawab || 0) / N) * 100}%` } })), h('small.num', `${r.dijawab || 0}/${N}`)),
        h('td.num', r.keluar_tab ? h('span.chip.chip-emas', r.keluar_tab + '×') : '0'),
        h('td.small', r.terakhir ? L.relatif(t - r.terakhir) + ' lalu' : '–', r.tambahan ? h('small.chip.chip-hijau', ` +${r.tambahan} mnt`) : null),
        h('td.small', r.selesai ? L.fmtJam(r.selesai, true) : r.mulai ? 'mulai ' + L.fmtJam(r.mulai) : ''),
        h('td.act', A.pesertaMenu({ ...r }, load)))));
    };
    const load = async () => { if ($('.menu:not([hidden])') || $('.modal-wrap')) return; try { data = await api('GET', '/api/panitia/pantau'); draw(); } catch (e) { if (e.status === 401) showLogin(); } };
    fill(el,
      A.head('Pantau langsung', 'Diperbarui otomatis tiap 3 detik. Titik hijau = perangkat peserta terhubung dalam 45 detik terakhir.', h('button.btn.btn-sm', { onclick: () => A.download('/api/panitia/ekspor/log.csv') }, 'Ekspor log')),
      tiles, bar, h('div.toolbar', q, fpk, fst, info),
      h('div.table-wrap', h('table.tbl.tbl-live', h('thead', h('tr', h('th', ''), h('th', 'Peserta'), h('th', 'Pangkalan'), h('th', 'Status'), h('th', 'Progres'), h('th', 'Pindah tab'), h('th', 'Terakhir aktif'), h('th', 'Selesai/mulai'), h('th', ''))), tbody)));
    [q, fpk, fst].forEach((x) => x.addEventListener('input', draw));
    await load(); A.every(load, 3000);
  };

  // ================= REKAP =================
  A.views.rekap = async (el) => {
    const d = await api('GET', '/api/panitia/rekap');
    const open = new Set();
    const tbody = h('tbody');
    const draw = () => fill(tbody, d.pangkalan.flatMap((p) => {
      const row = h('tr.rk' + (p.finalis ? '.fin' : ''), { onclick: () => { open.has(p.id) ? open.delete(p.id) : open.add(p.id); draw(); } },
        h('td.rk-no', h('b', p.peringkat)), h('td', h('b', p.nama), h('br'), h('small.muted', [p.gudep && 'Gudep ' + p.gudep, p.asal].filter(Boolean).join(' · '))),
        h('td.num', `${p.mengerjakan}/${p.terdaftar}`), h('td.num', p.tertinggi), h('td.num', p.rata_top),
        h('td.num.rk-total', p.total), h('td', p.finalis ? h('span.chip.chip-jingga', 'FINALIS') : null), h('td', open.has(p.id) ? '▴' : '▾'));
      if (!open.has(p.id)) return [row];
      return [row, h('tr.rk-detail', h('td', { colspan: 8 }, h('table.tbl.tbl-in', h('thead', h('tr', h('th', 'No'), h('th', 'Nama'), h('th', 'Skor'), h('th', 'B/S/K'), h('th', 'Durasi'), h('th', 'Pindah tab'), h('th', 'Keterangan'))),
        h('tbody', p.peserta.map((s, i) => h('tr' + (s.top ? '.top' : ''), h('td', i + 1), h('td', s.nama, h('small.muted.mono', ' ' + s.kode)), h('td.num', s.skor ?? '–'), h('td.num', s.skor === null ? '–' : `${s.benar}/${s.salah}/${s.kosong}`), h('td.num', s.durasi ? L.durasi(s.durasi) : '–'), h('td.num', s.keluar_tab || 0), h('td', s.skor === null ? h('span.chip.chip-abu', 'Tidak mengerjakan') : s.top ? h('span.chip.chip-hijau', `Masuk Top ${d.topN}`) : h('span.chip.chip-abu', 'Tidak dihitung'))))))))];
    }));
    draw();
    fill(el,
      A.head(`Rekap Top ${d.topN} Accumulation`, `Skor maksimal per peserta ${d.maks}. Urutan: total Top ${d.topN} → skor individu tertinggi → total waktu Top ${d.topN} lebih cepat. ${d.finalis} teratas menjadi finalis.`,
        h('a.btn.btn-sm', { href: '/cetak?jenis=rekap', target: '_blank' }, 'Cetak lembar rekap'),
        h('button.btn.btn-sm', { onclick: () => A.download('/api/panitia/ekspor/rekap.csv') }, 'Rekap CSV'),
        h('button.btn.btn-sm', { onclick: () => A.download('/api/panitia/ekspor/hasil.csv') }, 'Nilai individu CSV'),
        h('button.btn.btn-sm', { onclick: () => A.download('/api/panitia/ekspor/jawaban.csv') }, 'Lembar jawaban CSV'),
        h('button.btn.btn-primary.btn-sm', { onclick: async () => { if (!(await L.confirm('Kirim finalis ke Gelanggang Nalar?', `Tim pada papan skor final diganti dengan ${d.finalis} pangkalan teratas.`))) return; try { await api('POST', '/api/panitia/final/tim-dari-rekap', {}); toast('Tim final diperbarui', 'ok'); location.hash = '#final'; } catch (e) { A.err(e); } } }, 'Jadikan tim final')),
      d.pangkalan.length ? h('div.table-wrap', h('table.tbl.tbl-rekap', h('thead', h('tr', h('th', 'Rank'), h('th', 'Pangkalan'), h('th', 'Mengerjakan'), h('th', 'Tertinggi'), h('th', `Rata Top ${d.topN}`), h('th', `Total Top ${d.topN}`), h('th', ''), h('th', ''))), tbody)) : h('div.empty', 'Belum ada pangkalan.'));
  };

  // ================= ANALISIS =================
  A.views.analisis = async (el) => {
    const d = await api('GET', '/api/panitia/analisis');
    let sort = 'no';
    const tbody = h('tbody');
    const byKat = {}; d.items.forEach((x) => { if (x.p === null) return; (byKat[x.kategori] ||= []).push(x.p); });
    const draw = () => {
      const items = [...d.items].sort((a, b) => sort === 'p' ? (a.p ?? 2) - (b.p ?? 2) : (a.no ?? 0) - (b.no ?? 0));
      fill(tbody, items.map((x) => {
        const n = d.n || 1;
        const lvl = x.p === null ? '' : x.p < 0.3 ? 'sukar' : x.p > 0.8 ? 'mudah' : 'sedang';
        return h('tr', h('td.num', x.no ?? '–'), h('td', h('p.an-q', x.teks), h('small.muted', `${x.kategori} · ${x.tingkat}`)),
          h('td', h('div.dist', x.opsi.map((o, i) => h('div.dist-r' + (i === x.kunci ? '.key' : ''), { title: o }, h('b', LET[i]), h('span.dist-b', h('i', { style: { width: `${(x.dist[i] / n) * 100}%` } })), h('small.num', x.dist[i]))), h('div.dist-r', h('b', '–'), h('span.dist-b', h('i.k', { style: { width: `${(x.kosong / n) * 100}%` } })), h('small.num', x.kosong)))),
          h('td.num', x.p === null ? '–' : h('b', Math.round(x.p * 100) + '%'), lvl ? h('br') : null, lvl ? h('span.chip' + (lvl === 'sukar' ? '.chip-merah' : lvl === 'mudah' ? '.chip-hijau' : '.chip-abu'), lvl) : null));
      }));
    };
    draw();
    fill(el,
      A.head('Analisis butir soal', `${d.n} lembar jawaban. Persentase = proporsi peserta menjawab benar. Opsi pengecoh yang dipilih lebih banyak dari kunci patut dicek ulang kuncinya.`,
        h('button.btn.btn-sm', { onclick: () => { sort = sort === 'no' ? 'p' : 'no'; draw(); } }, 'Urutkan: nomor / tersulit')),
      h('div.stats', Object.entries(byKat).map(([k, arr]) => A.stat(k, Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 100) + '%', '', 'rata-rata benar'))),
      h('div.table-wrap', h('table.tbl.tbl-an', h('thead', h('tr', h('th', 'No'), h('th', 'Soal'), h('th', 'Sebaran jawaban (hijau = kunci)'), h('th', 'Benar'))), tbody)));
  };

  // ================= LOG =================
  A.views.log = async (el) => {
    const rows = await api('GET', '/api/panitia/log?n=500');
    fill(el, A.head('Log aktivitas', '500 kejadian terakhir: masuk, mulai, selesai, pindah tab, dan tindakan panitia.', h('button.btn.btn-sm', { onclick: () => A.download('/api/panitia/ekspor/log.csv') }, 'Ekspor semua (CSV)')),
      h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', 'Waktu'), h('th', 'Peserta'), h('th', 'Kejadian'), h('th', 'Detail'))),
        h('tbody', rows.map((r) => h('tr', h('td.small.mono', new Date(r.t).toLocaleString('id-ID', { timeZone: 'Asia/Makassar' })), h('td', r.nama ? [h('b', r.nama), ' ', h('small.mono.muted', r.kode)] : h('span.muted', 'panitia/sistem')), h('td', h('span.chip.chip-nila', r.jenis)), h('td.small', r.detail)))))));
  };

  route();
})();
