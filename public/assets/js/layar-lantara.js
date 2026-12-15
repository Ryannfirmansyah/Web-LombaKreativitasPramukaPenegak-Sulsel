// Layar Lantara di lokasi: (1) peringkat langsung selama ujian, (2) pengumuman akumulasi pangkalan.
// DOM dipertahankan antar-pembaruan sehingga perpindahan peringkat bisa dianimasikan (bukan digambar ulang).
(function () {
  'use strict';
  const LN = (window.LN = {});
  const nf = (n) => (n == null ? '–' : Number(n).toLocaleString('id-ID'));
  function el(tag, cls, ...kids) {
    const e = document.createElement(tag); if (cls) e.className = cls;
    for (const k of kids) if (k != null) e.append(k instanceof Node ? k : String(k));
    return e;
  }
  const pad = (n) => String(n).padStart(2, '0');
  function dur(ms) { const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s % 60); }
  const jam = (t) => { const d = new Date(t); return pad(d.getHours()) + '.' + pad(d.getMinutes()); };
  let off = 0; const tnow = () => Date.now() + off;

  // ---- suara (memakai AudioContext dari layar.js bila sudah diaktifkan) ----
  function tone(f, d, type = 'sine', v = 0.2, w = 0) {
    const a = window.LY_AUDIO; if (!a) return;
    const t = a.currentTime + w; const o = a.createOscillator(); const g = a.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.02);
  }
  const sfx = {
    update: () => { tone(660, 0.12, 'triangle', 0.15); tone(990, 0.22, 'triangle', 0.15, 0.1); },
    drum: (n, gap) => { for (let i = 0; i < n; i++) tone(90 + (i % 2) * 20, 0.09, 'square', 0.08 + (i / n) * 0.12, i * gap); },
    chip: (i) => tone(520 + i * 60, 0.08, 'sine', 0.1),
    reveal: () => { tone(523, 0.18, 'triangle', 0.2); tone(784, 0.3, 'triangle', 0.2, 0.12); tone(1046, 0.5, 'triangle', 0.2, 0.26); },
    juara: () => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.6, 'triangle', 0.18, i * 0.11)); tone(1568, 1.2, 'sine', 0.18, 0.6); },
  };

  // ---- angka berjalan ----
  function countTo(e, to, ms = 900) {
    const from = Number(e.dataset.v || 0); e.dataset.v = to; if (e._raf) cancelAnimationFrame(e._raf);
    if (from === to || ms <= 0) { e.textContent = nf(to); return; }
    const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / ms); const v = from + (to - from) * (1 - Math.pow(1 - k, 3)); e.textContent = nf(Number.isInteger(to) ? Math.round(v) : Math.round(v * 100) / 100); if (k < 1) e._raf = requestAnimationFrame(step); };
    e._raf = requestAnimationFrame(step);
  }

  // ---- daftar berkunci dengan animasi posisi ----
  function syncList(box, items, key, make, upd, rowH) {
    const cur = box._rows || (box._rows = new Map()); const seen = new Set();
    items.forEach((it, i) => {
      const k = key(it); seen.add(k); let r = cur.get(k);
      if (!r) { r = make(it); r.style.transform = `translateY(calc(${i} * ${rowH} + 1.2vw))`; r.style.opacity = '0'; box.append(r); cur.set(k, r); void r.offsetWidth; }
      upd(r, it, i); r.style.opacity = '1'; r.style.transform = `translateY(calc(${i} * ${rowH}))`; r.style.zIndex = String(200 - i);
    });
    for (const [k, r] of cur) if (!seen.has(k)) { cur.delete(k); r.style.opacity = '0'; setTimeout(() => r.remove(), 600); }
  }

  // =====================================================================
  // 1. PERINGKAT LANGSUNG
  // =====================================================================
  let PR = null; // elemen tetap
  let P = null; let lastPotret = null; let prevRank = new Map(); let moves = new Map(); let prevTotal = new Map();
  const IND_ROWS = 10;
  function buildPeringkat(stage) {
    const ring = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ring.setAttribute('viewBox', '0 0 100 100'); ring.classList.add('lnp-ring');
    ring.innerHTML = '<circle cx="50" cy="50" r="44" class="bg"/><circle cx="50" cy="50" r="44" class="fg" pathLength="100"/>';
    PR = {
      clockL: el('p', 'lnp-k'), clockN: el('div', 'lnp-clock'), clockS: el('p', 'lnp-s'),
      progN: el('b', 'lnp-pct'), progBar: el('i'), progS: el('p', 'lnp-s'),
      ring, updN: el('b', 'lnp-updn'), updL: el('p', 'lnp-k'), updS: el('p', 'lnp-s'), upd: null,
      ind: el('div', 'lnp-list'), indHead: el('p', 'lnp-note'), pk: el('div', 'lnp-list pk'), pkHead: el('p', 'lnp-note'), flash: el('div', 'lnp-flash', el('span', '', 'Skor diperbarui')),
    };
    PR.upd = el('div', 'lnp-upd', el('div', 'lnp-ringwrap', PR.ring, PR.updN), el('div', '', PR.updL, PR.updS));
    const hero = el('div', 'lnp-hero',
      el('div', 'lnp-box', PR.clockL, PR.clockN, PR.clockS),
      el('div', 'lnp-box prog', el('p', 'lnp-k', 'Soal terjawab seluruh peserta'), PR.progN, el('div', 'lnp-bar', PR.progBar), PR.progS),
      el('div', 'lnp-box', PR.upd));
    const cols = el('div', 'lnp-cols',
      el('div', 'lnp-col', el('div', 'lnp-head', el('h2', '', 'Peringkat individu'), PR.indHead), PR.ind),
      el('div', 'lnp-col', el('div', 'lnp-head', el('h2', '', 'Akumulasi pangkalan'), PR.pkHead), PR.pk));
    PR.root = el('section', 'lnp', hero, cols, PR.flash);
    stage.replaceChildren(PR.root);
  }
  function indRow() {
    const r = el('div', 'lnp-row');
    r._no = el('span', 'lnp-no'); r._n = el('b', 'lnp-n'); r._pk = el('small', 'lnp-pkn'); r._bar = el('i'); r._dj = el('small', 'lnp-dj');
    r._mv = el('span', 'lnp-mv'); r._s = el('b', 'lnp-sc'); r._tag = el('span', 'lnp-tags');
    r.append(r._no, el('div', 'lnp-main', el('div', 'lnp-line', r._n, r._pk), el('div', 'lnp-pb', el('div', 'lnp-mini', r._bar), r._dj)), r._mv, r._s, r._tag);
    return r;
  }
  function pkRow() {
    const r = el('div', 'lnp-row pk');
    r._no = el('span', 'lnp-no'); r._n = el('b', 'lnp-n'); r._info = el('small', 'lnp-pkn'); r._bar = el('i'); r._mv = el('span', 'lnp-mv'); r._s = el('b', 'lnp-sc');
    r.append(r._no, el('div', 'lnp-main', el('div', 'lnp-line', r._n), el('div', 'lnp-pb', el('div', 'lnp-mini big', r._bar), r._info)), r._mv, r._s);
    return r;
  }
  function mv(e, d) { e.className = 'lnp-mv' + (d > 0 ? ' up' : d < 0 ? ' down' : ''); e.textContent = d > 0 ? '▲' + d : d < 0 ? '▼' + -d : ''; }

  function renderPeringkat(stage, p) {
    if (!PR || !stage.contains(PR.root)) { buildPeringkat(stage); lastPotret = null; prevRank = new Map(); moves = new Map(); }
    P = p; off = p.now - Date.now();
    const n = p.jumlahSoal || 100;
    const baru = !!p.potretT && p.potretT !== lastPotret; const anim = baru && lastPotret !== null;
    if (baru) {
      moves = new Map();
      for (const x of p.individu) { const pr = prevRank.get('i' + x.id); if (pr && anim) moves.set('i' + x.id, pr - x.peringkat); }
      for (const k of p.pangkalan) { const pr = prevRank.get('p' + k.id); if (pr && anim) moves.set('p' + k.id, pr - k.peringkat); }
      prevRank = new Map([...p.individu.map((x) => ['i' + x.id, x.peringkat]), ...p.pangkalan.map((k) => ['p' + k.id, k.peringkat])]);
      if (anim) { PR.flash.classList.remove('go'); void PR.flash.offsetWidth; PR.flash.classList.add('go'); sfx.update(); }
      lastPotret = p.potretT;
    }
    // individu
    const rowH = `(var(--lnp-h) / ${IND_ROWS})`;
    PR.ind.style.setProperty('--rows', IND_ROWS);
    PR.indHead.textContent = p.jumlahIndividu ? `${p.jumlahIndividu} peserta · ★ = masuk Top ${p.topN} pangkalannya` : '';
    syncList(PR.ind, p.individu.slice(0, IND_ROWS), (x) => 'i' + x.id, indRow, (r, x) => {
      r.classList.toggle('g1', x.peringkat === 1 && x.skor > 0); r.classList.toggle('g2', x.peringkat === 2); r.classList.toggle('g3', x.peringkat === 3);
      r._no.textContent = x.peringkat; r._n.textContent = x.nama; r._pk.textContent = x.pangkalan;
      r._bar.style.width = Math.min(100, (x.dijawab / n) * 100) + '%'; r._dj.textContent = x.selesai ? 'selesai ✓' : `${x.dijawab}/${n}`;
      r.classList.toggle('done', !!x.selesai);
      if (baru) { mv(r._mv, moves.get('i' + x.id) || 0); const ch = anim && r._s.dataset.v !== undefined && Number(r._s.dataset.v) !== x.skor; countTo(r._s, x.skor, anim ? 1100 : 0); if (ch) { r.classList.remove('hit'); void r.offsetWidth; r.classList.add('hit'); } }
      else if (r._s.dataset.v === undefined) countTo(r._s, x.skor, 0);
      r._tag.replaceChildren(...[x.top ? el('i', 'star', '★') : null, x.tab ? el('i', 'tab', '⚠ ' + x.tab + '×') : null].filter(Boolean));
      r._tag.title = x.tab ? 'Keluar aplikasi/tab tercatat sistem' : '';
    }, rowH);
    if (!p.individu.length && !PR.ind.querySelector('.lnp-empty')) PR.ind.append(el('p', 'lnp-empty', 'Menunggu peserta mulai mengerjakan…'));
    if (p.individu.length) PR.ind.querySelector('.lnp-empty')?.remove();
    // pangkalan
    const N = Math.max(1, p.pangkalan.length); const vis = Math.min(N, 12);
    PR.pk.style.setProperty('--rows', vis);
    const maxT = Math.max(1, ...p.pangkalan.map((k) => k.total || 0));
    PR.pkHead.textContent = `Jumlah ${p.topN} nilai tertinggi tiap pangkalan`;
    syncList(PR.pk, p.pangkalan.slice(0, vis), (k) => 'p' + k.id, pkRow, (r, k) => {
      r.classList.toggle('g1', k.peringkat === 1 && k.total > 0);
      r._no.textContent = k.peringkat; r._n.textContent = k.nama;
      r._info.textContent = `${k.dihitung}/${p.topN} nilai · ${k.selesai}/${k.terdaftar} selesai`;
      r._bar.style.width = ((k.total || 0) / maxT) * 100 + '%';
      if (baru) { mv(r._mv, moves.get('p' + k.id) || 0); countTo(r._s, k.total, anim ? 1100 : 0); } else if (r._s.dataset.v === undefined) countTo(r._s, k.total, 0);
    }, `(var(--lnp-h) / ${vis})`);
    // progres total
    const pr = p.progres || { peserta: 0, dijawab: 0, selesai: 0 }; const pct = pr.peserta ? (pr.dijawab / (pr.peserta * n)) * 100 : 0;
    PR.progN.textContent = pct.toFixed(pct < 10 ? 1 : 0) + '%'; PR.progBar.style.width = pct + '%';
    PR.progS.textContent = `${pr.peserta} peserta mengerjakan · ${pr.selesai} sudah mengirim`;
    tickPeringkat();
  }
  function tickPeringkat() {
    if (!PR || !P || !document.body.contains(PR.root)) return;
    const t = tnow(); const p = P;
    let l = '', num = '—', s = '';
    if (!p.mulai) l = 'Jadwal belum ditetapkan';
    else if (t < p.mulai) { l = 'Ujian dimulai dalam'; num = dur(p.mulai - t); s = `${p.jumlahSoal} soal · ${Math.round(p.durasi)} menit · mulai ${jam(p.mulai)} WITA`; }
    else if (t < p.berakhir) { l = 'Sisa waktu'; num = dur(p.berakhir - t); s = `ditutup serentak ${jam(p.berakhir)} WITA`; }
    else { l = 'Ujian ditutup'; num = '00:00'; s = 'Menunggu pengumuman hasil'; }
    PR.clockL.textContent = l; PR.clockN.textContent = num; PR.clockS.textContent = s;
    PR.clockN.classList.toggle('warn', p.mulai && t < p.berakhir && t > p.berakhir - 5 * 60000);
    const fg = PR.ring.querySelector('.fg');
    if (p.beku) {
      PR.upd.classList.add('beku'); PR.updN.textContent = '❄'; PR.updL.textContent = 'Papan skor dibekukan';
      PR.updS.textContent = p.mulai && t < p.berakhir ? `${p.bekuMenit} menit terakhir · hasil akhir dibuka saat pengumuman` : 'Hasil akhir dibuka saat pengumuman'; fg.style.strokeDashoffset = 0;
    } else if (p.berikut && p.jeda) {
      PR.upd.classList.remove('beku'); const sisa = Math.max(0, p.berikut - t);
      PR.updN.textContent = dur(sisa); PR.updL.textContent = 'Skor diperbarui dalam'; PR.updS.textContent = `Skor diperbarui tiap ${p.jeda >= 60 ? Math.round(p.jeda / 60) + ' menit' : p.jeda + ' detik'}`;
      fg.style.strokeDashoffset = String(100 - (sisa / (p.jeda * 1000)) * 100);
    } else {
      PR.upd.classList.remove('beku'); PR.updN.textContent = 'LIVE'; PR.updL.textContent = 'Skor langsung'; PR.updS.textContent = p.mulai && t < p.mulai ? 'Skor tampil setelah ujian dimulai' : 'Diperbarui otomatis'; fg.style.strokeDashoffset = 0;
    }
  }
  setInterval(tickPeringkat, 250);

  // =====================================================================
  // 2. PENGUMUMAN AKUMULASI PANGKALAN
  // =====================================================================
  let AN = null; let prevDibuka = null; let busy = null;
  function buildPengumuman(stage) {
    AN = { spot: el('div', 'lna-spot'), lad: el('div', 'lna-list'), ladHead: el('p', 'lnp-note'), rinc: el('div', 'lna-rinc'), conf: el('canvas', 'lna-conf') };
    AN.root = el('section', 'lna', AN.spot, el('div', 'lna-ladder', el('div', 'lnp-head', el('h2', '', 'Peringkat pangkalan'), AN.ladHead), AN.lad), AN.rinc, AN.conf);
    stage.replaceChildren(AN.root); prevDibuka = null;
  }
  function ladRow() {
    const r = el('div', 'lna-row');
    r._no = el('span', 'lnp-no'); r._n = el('b', 'lnp-n'); r._g = el('small', 'lnp-pkn'); r._s = el('b', 'lnp-sc'); r._bar = el('i');
    r._face = el('div', 'lna-face', r._no, el('div', 'lnp-main', el('div', 'lnp-line', r._n, r._g), el('div', 'lnp-mini big', r._bar)), r._s);
    r._back = el('div', 'lna-back', el('span', 'lnp-no'), el('div', 'lna-q', el('i'), el('i'), el('i')), el('b', 'lnp-sc', '?'));
    r.append(el('div', 'lna-flip', r._back, r._face));
    return r;
  }
  function fillLad(r, x, maxT) {
    r._no.textContent = x.peringkat; r._back.firstChild.textContent = x.peringkat;
    if (!x.tertutup) { r._n.textContent = x.nama; r._g.textContent = x.gudep ? 'Gudep ' + x.gudep : ''; r._s.textContent = nf(x.total); r._bar.style.width = (x.total / maxT) * 100 + '%'; }
    r.classList.toggle('g1', x.peringkat === 1); r.classList.toggle('g2', x.peringkat === 2); r.classList.toggle('g3', x.peringkat === 3);
  }
  function spotIntro(p) {
    AN.spot.className = 'lna-spot intro';
    AN.spot.replaceChildren(el('p', 'lna-k', 'Laga Nalar Lantara · Babak Final'), el('h2', 'lna-title', 'Akumulasi', el('br'), el('span', '', 'Pangkalan')),
      el('p', 'lna-lead', `Skor pangkalan adalah jumlah ${p.topN} nilai tertinggi anggotanya (Top ${p.topN} Accumulation). Peringkat dibuka satu per satu dari bawah, lengkap dengan nilai setiap anggota.`),
      el('div', 'lna-stat', el('div', '', el('b', '', p.jumlah), el('span', '', 'pangkalan')), el('div', '', el('b', '', p.jumlahSoal), el('span', '', 'soal')), el('div', '', el('b', '', 'Top ' + p.topN), el('span', '', 'dijumlahkan'))));
  }
  function spotCard(x, p, animate) {
    const top = x.anggota.filter((a) => a.top); const lain = x.anggota.filter((a) => !a.top);
    const total = el('b', 'lna-total'); total.dataset.v = 0; total.textContent = animate ? '0' : nf(x.total);
    const chips = el('div', 'lna-chips');
    const mk = (a, i, on) => { const c = el('div', 'lna-chip' + (on ? '' : ' off'), el('b', '', nf(a.skor)), el('span', '', a.nama)); if (animate) c.style.animationDelay = (on ? 1.9 + i * 0.16 : 1.9 + top.length * 0.16 + 0.2 + i * 0.05) + 's'; else c.style.animation = 'none'; return c; };
    top.forEach((a, i) => chips.append(mk(a, i, true))); lain.forEach((a, i) => chips.append(mk(a, i, false)));
    AN.spot.className = 'lna-spot card' + (x.peringkat <= 3 ? ' p' + x.peringkat : '') + (animate ? ' anim' : '');
    AN.spot.replaceChildren(
      el('p', 'lna-rank', el('span', '', 'Peringkat'), el('b', '', x.peringkat)),
      el('h2', 'lna-name', x.nama), el('p', 'lna-gudep', [x.gudep ? 'Gudep ' + x.gudep : '', `${x.anggota.length} peserta mengerjakan`].filter(Boolean).join(' · ')),
      chips,
      el('div', 'lna-sum', el('span', '', `Jumlah ${top.length} nilai tertinggi`), total));
    if (animate) {
      let acc = 0;
      top.forEach((a, i) => setTimeout(() => { acc += a.skor; countTo(total, Math.round(acc * 100) / 100, 140); sfx.chip(i); }, 1900 + i * 160 + 100));
      setTimeout(() => { countTo(total, x.total, 300); total.classList.add('glow'); }, 1900 + top.length * 160 + 500);
    }
  }
  function spotPodium(p) {
    const d = p.daftar.filter((x) => !x.tertutup); const by = (r) => d.find((x) => x.peringkat === r);
    AN.spot.className = 'lna-spot podium';
    const pod = (r) => { const x = by(r); if (!x) return el('div', 'lna-pod empty'); return el('div', 'lna-pod p' + r, el('p', 'lna-pn', x.nama), el('b', 'lna-ps', nf(x.total)), el('div', 'lna-pbar', el('span', '', r))); };
    AN.spot.replaceChildren(el('p', 'lna-k', `Juara akumulasi pangkalan · Top ${p.topN}`), el('div', 'lna-pods', pod(2), pod(1), pod(3)));
  }
  function confetti(ms = 5200) {
    const c = AN.conf; const w = (c.width = innerWidth); const hgt = (c.height = innerHeight); const g = c.getContext('2d');
    const col = ['#fba51a', '#f2761c', '#ffffff', '#ffe2a8', '#5ce69a', '#7fd6ff'];
    const ps = Array.from({ length: 260 }, () => ({ x: w / 2 + (Math.random() - 0.5) * w * 0.3, y: hgt * 0.45, vx: (Math.random() - 0.5) * 22, vy: -Math.random() * 22 - 6, r: 4 + Math.random() * 7, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3, c: col[(Math.random() * col.length) | 0] }));
    const t0 = performance.now();
    const fr = (t) => { const k = (t - t0) / ms; g.clearRect(0, 0, w, hgt); if (k >= 1) return; g.globalAlpha = Math.min(1, (1 - k) * 2.5);
      for (const p of ps) { p.vy += 0.45; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); g.restore(); }
      requestAnimationFrame(fr); };
    requestAnimationFrame(fr);
  }
  function renderRincian(p) {
    const d = p.daftar.filter((x) => !x.tertutup);
    AN.rinc.hidden = !p.rincian; AN.root.classList.toggle('rinc-on', !!p.rincian);
    if (!p.rincian) { AN.rincSig = null; return; }
    const sig = JSON.stringify(d.map((x) => [x.peringkat, x.total, x.anggota.length])); if (sig === AN.rincSig) return; AN.rincSig = sig;
    AN.rinc.replaceChildren(el('div', 'lnp-head', el('h2', '', 'Rincian nilai setiap pangkalan'), el('p', 'lnp-note', `Nilai bertanda tebal = ${p.topN} nilai tertinggi yang dijumlahkan. Nilai lain tidak dihitung.`)),
      el('div', 'lna-grid', ...d.sort((a, b) => a.peringkat - b.peringkat).map((x) => el('div', 'lna-gc' + (x.peringkat <= 3 ? ' p' + x.peringkat : ''),
        el('div', 'lna-gh', el('span', 'lnp-no', x.peringkat), el('b', '', x.nama), el('b', 'lnp-sc', nf(x.total))),
        el('ol', 'lna-gl', ...x.anggota.map((a) => el('li', a.top ? 'on' : '', el('span', '', a.nama), el('b', '', nf(a.skor))))),
        el('p', 'lna-gf', x.anggota.filter((a) => a.top).map((a) => nf(a.skor)).join(' + ') + ' = ' + nf(x.total))))));
  }
  function renderPengumuman(stage, p) {
    if (!AN || !stage.contains(AN.root)) buildPengumuman(stage);
    const N = p.jumlah; const maxT = Math.max(1, ...p.daftar.filter((x) => !x.tertutup).map((x) => x.total));
    AN.ladHead.textContent = N ? `${p.dibuka} dari ${N} pangkalan diumumkan` : 'Belum ada nilai';
    AN.lad.style.setProperty('--rows', Math.max(N, 1));
    const rowH = `(var(--lna-h) / ${Math.max(N, 1)})`;
    // baris: kunci = peringkat agar baris tetap di tempat lalu "dibalik" saat dibuka
    const rows = AN.lad._rows || (AN.lad._rows = new Map());
    const newly = prevDibuka !== null && p.dibuka === prevDibuka + 1 ? p.daftar.find((x) => x.peringkat === N - p.dibuka + 1) : null;
    if (newly) AN.holdR = newly.peringkat; else if (prevDibuka !== null && p.dibuka !== prevDibuka) AN.holdR = null;
    syncList(AN.lad, p.daftar, (x) => 'r' + x.peringkat, ladRow, (r, x) => {
      fillLad(r, x, maxT);
      const hold = AN.holdR === x.peringkat;
      if (!x.tertutup && !hold) r.classList.add('open'); if (x.tertutup) r.classList.remove('open');
    }, rowH);
    const ganti = prevDibuka === null || p.dibuka !== prevDibuka;
    if (ganti && busy) { clearTimeout(busy); busy = null; }
    if (newly && !newly.tertutup) {
      const top3 = newly.peringkat <= 3; const lama = top3 ? 2.6 : 1.4;
      AN.spot.className = 'lna-spot drum' + (top3 ? ' p' + newly.peringkat : ''); AN.spot.replaceChildren(el('p', 'lna-k', newly.peringkat === 1 ? 'Dan juara pertama adalah…' : 'Peringkat'), el('b', 'lna-big', newly.peringkat));
      sfx.drum(top3 ? 28 : 14, 0.09);
      busy = setTimeout(() => {
        spotCard(newly, p, true); sfx.reveal();
        busy = setTimeout(() => {
          AN.holdR = null; rows.get('r' + newly.peringkat)?.classList.add('open'); sfx.update();
          if (newly.peringkat === 1) { confetti(); sfx.juara(); busy = setTimeout(() => { spotPodium(p); confetti(4000); }, 7000); }
        }, 1900 + newly.anggota.filter((a) => a.top).length * 160 + 900);
      }, lama * 1000);
    } else if (ganti) {
      if (p.dibuka === 0) spotIntro(p);
      else if (p.dibuka >= N) { spotPodium(p); if (prevDibuka !== null && prevDibuka < N) { confetti(); sfx.juara(); } }
      else spotCard(p.daftar.find((x) => x.peringkat === N - p.dibuka + 1), p, false);
    }
    prevDibuka = p.dibuka;
    renderRincian(p);
  }

  LN.render = function (mode, stage, p) {
    off = p.now - Date.now();
    if (mode === 'peringkat') { AN = null; renderPeringkat(stage, p); } else { PR = null; renderPengumuman(stage, p); }
  };
  LN.reset = () => { PR = null; AN = null; prevDibuka = null; };
})();
