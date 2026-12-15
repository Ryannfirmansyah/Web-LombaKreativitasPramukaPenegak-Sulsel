// Layar proyektor Gelanggang Nalar — hanya membaca status publik (tanpa kunci jawaban yang belum diungkap).
(function () {
  'use strict';
  const { h, $, fill } = L;
  let V = null; let off = 0; let prev = null; let audio = null; let MODE = 'final'; let P = null;

  // ---- suara (dibangkitkan, tanpa berkas) ----
  function tone(freq, dur, type = 'sine', vol = 0.25, when = 0) {
    if (!audio) return;
    const t = audio.currentTime + when; const o = audio.createOscillator(); const g = audio.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
  }
  const sfx = {
    benar: () => { tone(880, 0.15, 'triangle'); tone(1318, 0.3, 'triangle', 0.25, 0.12); },
    salah: () => { tone(160, 0.45, 'sawtooth', 0.18); tone(120, 0.5, 'sawtooth', 0.18, 0.05); },
    bel: () => { for (let i = 0; i < 3; i++) { tone(1046, 0.5, 'square', 0.12, i * 0.32); tone(1568, 0.5, 'sine', 0.2, i * 0.32); } },
    buka: () => { tone(523, 0.12, 'sine', 0.2); tone(784, 0.25, 'sine', 0.2, 0.1); },
    tick: () => tone(1200, 0.05, 'square', 0.06),
  };
  $('#sound').addEventListener('click', async () => {
    try { audio = new (window.AudioContext || window.webkitAudioContext)(); await audio.resume(); } catch {}
    try { await document.documentElement.requestFullscreen(); } catch {}
    window.LY_AUDIO = audio; $('#sound').hidden = true; sfx.buka();
  });

  const tnow = () => Date.now() + off;
  const nama = (id) => V.tim.find((t) => t.id === id)?.nama || '—';
  const ranked = () => [...V.tim].sort((a, b) => b.total - a.total);

  function strip() {
    const r = ranked(); const max = Math.max(1, ...V.tim.map((t) => Math.abs(t.total)));
    fill($('#strip'), V.tim.map((t) => h('div.ly-chip' + (r[0] && r[0].id === t.id && t.total > 0 ? '.lead' : ''), { 'data-id': t.id },
      h('span.ly-chip-n', t.nama), h('b.ly-chip-s', t.total), h('i.ly-chip-bar', { style: { width: `${(Math.max(0, t.total) / max) * 100}%` } }))));
  }

  function vSkor() {
    const r = ranked(); const max = Math.max(1, ...V.tim.map((t) => Math.abs(t.total)));
    return h('section.v-skor',
      h('div.podium', r.map((t, i) => h('div.pod', { style: { '--h': `${12 + (Math.max(0, t.total) / max) * 88}%` } },
        h('b.pod-s', t.total), h('div.pod-bar', h('span.pod-rank', i + 1)), h('p.pod-n', t.nama), h('small.pod-a', t.anggota.filter(Boolean).join(' · '))))),
      V.riwayat.length ? h('div.ticker', [...V.riwayat].reverse().slice(0, 3).map((x) => h('span', h('b' + (x.d < 0 ? '.neg' : ''), (x.d > 0 ? '+' : '') + x.d), ' ', nama(x.tim)))) : null);
  }

  let timerEl = null;
  function vEstafet() {
    const e = V.estafet;
    timerEl = h('div.e-timer');
    return h('section.v-est',
      h('p.v-label', 'Babak 1 · Estafet Pengetahuan'),
      h('h2.e-team', e.tim ? nama(e.tim) : 'Menunggu tim…'),
      timerEl,
      h('div.e-stats', h('div', h('b', e.benar), h('span', 'benar')), h('div', h('b', '+' + e.benar * 10), h('span', 'poin babak ini')), h('div', h('b', e.pass), h('span', 'pass'))));
  }

  function vPandora() {
    const p = V.pandora; const a = p.aktif;
    const grid = h('div.p-grid', p.kotak.map((k, i) => h('div.p-box' + (k.selesai ? '.done' : k.buka ? '.open' : ''),
      h('b', i + 1), k.buka ? h('span', k.topik) : h('span.lontara', 'ᨒᨈᨑ'), k.selesai && k.oleh ? h('small', `${nama(k.oleh)} · +${k.poin}`) : k.selesai ? h('small', 'tanpa pemenang') : null)));
    if (!a) return h('section.v-pan', h('p.v-label', 'Babak 2 · Kotak Pandora Literasi'), h('h2.v-sub', p.giliran ? `Giliran ${nama(p.giliran)} memilih kotak` : 'Kotak rahasia'), grid);
    return h('section.v-pan.active',
      h('div.p-card',
        h('div.p-card-h', h('span.p-num', `Kotak ${a.i + 1}`), h('span.p-topik', a.topik)),
        h('ol.p-clues', [0, 1, 2, 3].map((i) => h('li' + (i < a.clues.length ? '.on' : ''), h('span.p-pt', p.poin[i]), h('span.p-ct', i < a.clues.length ? a.clues[i] : 'Clue ' + (i + 1))))),
        a.jawaban ? h('div.p-ans', h('small', 'Jawaban'), h('b', a.jawaban)) : h('div.p-who', a.tim ? ['Menjawab: ', h('b', nama(a.tim))] : 'Siapa berani menjawab?'),
        a.gugur.length ? h('p.p-gugur', 'Gugur: ' + a.gugur.map(nama).join(', ')) : null),
      h('div.p-side', h('p.v-label', 'Babak 2 · Kotak Pandora'), h('div.p-poin', h('small', 'Nilai bila benar sekarang'), h('b', a.jawaban ? '—' : p.poin[a.clues.length - 1])), h('p.small', 'Salah: −50 dan kehilangan hak menjawab soal ini.')));
  }

  function vLelang() {
    const l = V.lelang;
    if (l.idx === null) return h('section.v-lel', h('p.v-label', 'Babak 3 · Lelang Poin'), h('h2.l-kat', 'Bidding War'), h('div.l-daftar', l.daftar.map((d) => h('span' + (d.selesai ? '.done' : ''), d.kategori))));
    const maxBid = Math.max(1, ...Object.values(l.tawar || {}));
    return h('section.v-lel',
      h('p.v-label', 'Babak 3 · Lelang Poin — kategori'),
      h('h2.l-kat', l.kategori),
      l.tahap === 'tawar'
        ? h('div.l-wait', V.tim.map((t) => h('div.l-tw' + (l.sudahTawar.includes(t.id) ? '.ok' : ''), h('b', t.nama), h('small', `poin ${t.total}`), h('span', l.sudahTawar.includes(t.id) ? 'tawaran masuk' : 'menulis taruhan…'))))
        : h('div.l-bids', l.urutan.map((id) => h('div.l-bid' + (id === l.penjawab && l.tahap === 'jawab' ? '.cur' : '') + (id === l.pemenang ? '.win' : ''), h('span.l-bn', nama(id)), h('span.l-bb', h('i', { style: { width: `${(l.tawar[id] / maxBid) * 100}%` } })), h('b.l-bv', l.tawar[id])))),
      l.soal ? h('div.l-q', h('small', 'Soal untuk ' + (l.penjawab ? nama(l.penjawab) : 'penawar tertinggi')), h('p', l.soal)) : null,
      l.jawaban ? h('div.p-ans', h('small', 'Jawaban'), h('b', l.jawaban)) : null);
  }

  function render() {
    if (!V || MODE !== 'final') return;
    $('#judul').textContent = V.judul || 'Gelanggang Nalar';
    $('#babak').textContent = { skor: 'Papan skor', estafet: 'Babak 1', pandora: 'Babak 2', lelang: 'Babak 3' }[V.tampil] || '';
    document.body.dataset.v = V.tampil;
    fill($('#stage'), ({ skor: vSkor, estafet: vEstafet, pandora: vPandora, lelang: vLelang }[V.tampil] || vSkor)());
    strip();
  }

  function onState(nv) {
    off = nv.now - Date.now();
    const old = V; V = nv;
    if (old) {
      // efek suara dari perubahan riwayat
      const lastOld = old.riwayat[old.riwayat.length - 1]?.id; const lastNew = V.riwayat[V.riwayat.length - 1];
      if (lastNew && lastNew.id !== lastOld && !old.riwayat.some((x) => x.id === lastNew.id)) { lastNew.d >= 0 ? sfx.benar() : sfx.salah(); flash(lastNew); }
      if (V.pandora.aktif && (!old.pandora.aktif || old.pandora.aktif.clue !== V.pandora.aktif.clue)) sfx.buka();
      if (!old.estafet.berjalan && V.estafet.berjalan) sfx.buka();
    }
    render();
  }
  function flash(r) {
    const el = h('div.flash' + (r.d < 0 ? '.neg' : ''), h('b', (r.d > 0 ? '+' : '') + r.d), h('span', nama(r.tim)));
    document.body.append(el); setTimeout(() => el.remove(), 1600);
  }

  // timer estafet & bel
  let rung = false; let lastSec = null;
  setInterval(() => {
    if (MODE !== 'final' || !V || V.tampil !== 'estafet' || !timerEl) return;
    const e = V.estafet; const rem = e.berjalan ? Math.max(0, e.sisa - (tnow() - V.now) - 0) : e.sisa;
    const s = rem / 1000;
    timerEl.textContent = `${Math.floor(s / 60)}:${L.pad(Math.floor(s % 60))}.${Math.floor((s * 10) % 10)}`;
    timerEl.dataset.st = rem <= 0 ? 'end' : rem < 15000 ? 'low' : e.berjalan ? 'run' : '';
    const sec = Math.ceil(s);
    if (e.berjalan && rem > 0 && rem < 10500 && sec !== lastSec) { lastSec = sec; sfx.tick(); }
    if (e.berjalan && rem <= 0 && !rung) { rung = true; sfx.bel(); }
    if (rem > 0) rung = false;
  }, 50);

  // ---- mode penyisihan & papan like ----
  const nf = (n) => (n == null ? '–' : Number(n).toLocaleString('id-ID'));
  let cdEl = null;
  function vPenyisihan(p) {
    const c = p.hitung;
    cdEl = { lbl: h('p.ps-lbl'), num: h('div.ps-num'), sub: h('p.ps-sub') };
    const pct = (n) => (c.terdaftar ? (n / c.terdaftar) * 100 : 0);
    const stat = (l, v, cls = '') => h('div.ps-stat' + (cls ? '.' + cls : ''), h('b', v), h('span', l));
    const rank = p.peringkat.length ? h('div.ps-rank', h('p.v-label', `Peringkat sementara · Top ${p.topN} nilai per pangkalan`),
      h('ol', [...p.peringkat].map((r) => h('li' + (r.terbuka ? (r.finalis ? '.fin' : '') : '.hid'), h('span.r-no', r.terbuka ? r.peringkat : '?'), h('span.r-n', r.terbuka ? r.nama : '• • • • • •'), h('b.r-s', r.terbuka ? r.total : '•••'), r.terbuka && r.finalis ? h('span.r-f', 'FINALIS') : null)))) : null;
    return h('section.v-ps',
      h('div.ps-hero', cdEl.lbl, cdEl.num, cdEl.sub),
      h('div.ps-stats', stat('terdaftar', c.terdaftar), stat('sudah masuk', c.masuk), stat('daring', c.daring, 'live'), stat('mengerjakan', c.mengerjakan, 'kerja'), stat('selesai', c.selesai, 'done')),
      h('div.ps-bar', h('i.d', { style: { width: pct(c.selesai) + '%' } }), h('i.k', { style: { width: pct(c.mengerjakan) + '%' } })),
      h('div.ps-cols', h('div.ps-pk', h('p.v-label', 'Progres pangkalan'), h('div.ps-pk-grid', p.pangkalan.slice(0, 24).map((k) => h('div.ps-card' + (k.selesai >= k.terdaftar && k.terdaftar ? '.done' : ''), h('b', k.nama), h('div.mini', h('i.d', { style: { width: (k.terdaftar ? (k.selesai / k.terdaftar) * 100 : 0) + '%' } }), h('i.k', { style: { width: (k.terdaftar ? (k.mengerjakan / k.terdaftar) * 100 : 0) + '%' } })), h('small', `${k.selesai}/${k.terdaftar} selesai`))))), rank));
  }
  function tickPenyisihan() {
    if (MODE !== 'penyisihan' || !P || !cdEl) return;
    const t = tnow();
    let lbl, num = '—', sub = '';
    if (!P.mulai) { lbl = 'Jadwal belum ditetapkan'; }
    else if (t < P.lobi) { lbl = 'Ruang tunggu dibuka dalam'; num = L.durasi(P.lobi - t); sub = `Ujian dimulai ${L.fmtJam(P.mulai)} WITA`; }
    else if (t < P.mulai) { lbl = 'Ujian dimulai dalam'; num = L.durasi(P.mulai - t); sub = `${P.jumlahSoal} soal · ${Math.round(P.durasi)} menit`; }
    else if (t < P.berakhir) { lbl = 'Sisa waktu ujian'; num = L.durasi(P.berakhir - t); sub = `ditutup ${L.fmtJam(P.berakhir)} WITA`; }
    else { lbl = 'Ujian telah ditutup'; num = '00:00'; sub = 'Rekap nilai sedang diproses panitia'; }
    cdEl.lbl.textContent = lbl; cdEl.num.textContent = num; cdEl.sub.textContent = sub;
  }
  setInterval(tickPenyisihan, 250);

  function vLike(p) {
    const l = p.lomba; const max = Math.max(1, l.min_like || 0, ...p.daftar.map((d) => d.likes || 0));
    const KAT = l.kategoriLabel || {};
    const tutup = l.tutup ? h('span.lk-tutup', 'Batas ' + L.fmtLengkap(l.tutup)) : null;
    return h('section.v-lk',
      h('div.lk-head', h('div', h('p.v-label', `${l.ikon} Papan like · ${l.nama}`), h('h2.v-sub', l.min_like ? `Syarat minimal ${nf(l.min_like)} like` : 'Jumlah like postingan')), tutup),
      p.daftar.length ? h('ol.lk-list', p.daftar.slice(0, 12).map((d) => h('li' + (d.lolos ? '.ok' : ''),
        h('span.lk-no', d.no), h('div.lk-main', h('b', d.pangkalan, l.kategori.length > 1 ? h('small', ' · ' + (KAT[d.kategori] || d.kategori)) : null), d.judul ? h('small', d.judul) : null,
          h('div.lk-bar', h('i', { style: { width: ((d.likes || 0) / max) * 100 + '%' } }), l.min_like ? h('em', { style: { left: (l.min_like / max) * 100 + '%' } }) : null)),
        h('b.lk-n', nf(d.likes)), d.lolos ? h('span.lk-ok', '✓') : null))) : h('p.lk-kosong', 'Belum ada karya yang masuk.'));
  }

  function renderOther() {
    document.body.dataset.v = MODE; $('#strip').hidden = true;
    const sim = P.modeUjian === 'simulasi';
    if (MODE === 'peringkat' || MODE === 'pengumuman') {
      $('.ly-eyebrow').textContent = 'Laga Nalar Lantara · LKPT 2026';
      $('#judul').textContent = MODE === 'peringkat' ? 'Peringkat Langsung' : 'Pengumuman Hasil';
      $('#babak').textContent = sim ? 'Simulasi' : 'Babak Final';
      window.LN.render(MODE, $('#stage'), P); return;
    }
    window.LN.reset();
    $('.ly-eyebrow').textContent = MODE === 'like' ? 'LKPT 2026 · Papan Like' : 'Laga Nalar Lantara · LKPT 2026';
    $('#judul').textContent = MODE === 'like' ? 'Jejak Karya Pangkalan' : 'Penyisihan Online';
    $('#babak').textContent = MODE === 'like' ? 'Real-time' : (sim ? 'Simulasi' : 'Penyisihan');
    fill($('#stage'), MODE === 'like' ? vLike(P) : vPenyisihan(P));
    tickPenyisihan();
  }

  function onPayload(p) {
    off = p.now - Date.now();
    if (p.mode === 'final') { window.LN.reset(); const was = MODE; MODE = 'final'; P = null; $('#strip').hidden = false; $('.ly-eyebrow').textContent = 'Final Laga Nalar Lantara · LKPT 2026'; if (was !== 'final') V = null; onState(p.final); return; }
    MODE = p.mode; P = p; renderOther();
  }

  // koneksi SSE dengan cadangan polling
  function connect() {
    const es = new EventSource('/api/layar/stream');
    es.addEventListener('state', (ev) => { $('#conn').hidden = true; onPayload(JSON.parse(ev.data)); });
    es.onerror = () => { $('#conn').hidden = false; };
  }
  L.api('GET', '/api/layar').then(onPayload).catch(() => {});
  connect();
  setInterval(() => { if (!$('#conn').hidden) L.api('GET', '/api/layar').then(onPayload).catch(() => {}); }, 4000);
})();
