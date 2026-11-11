// Ruang ujian peserta: ruang tunggu → ujian → selesai.
// Prinsip: jawaban selalu disimpan lokal dulu, lalu disinkronkan ke server; waktu mengikuti jam server.
(function () {
  'use strict';
  const { $, $$, h, api, now, toast, modal, fill } = L;
  const app = $('#app');
  const LETTER = 'ABCDEF';

  const S = {
    me: null, paket: null, soal: null, order: [], perm: {}, j: {}, r: new Set(), idx: 0, seq: 0,
    berakhir: 0, mulai: 0, blur: 0, saving: false, pending: false, dirty: false, lastSaved: 0, online: true, retry: 0,
    view: null, warned: {}, finishing: false, filter: 'semua', fs: Number(localStorage.getItem('lnl:fs') || 0),
  };

  // ---------------- util ----------------
  const key = () => `lnl:${S.me.peserta.id}:${S.mulai}`;
  const saveLocal = () => { try { localStorage.setItem(key(), JSON.stringify({ j: S.j, r: [...S.r], seq: S.seq, idx: S.idx })); } catch {} };
  const loadLocal = () => { try { return JSON.parse(localStorage.getItem(key()) || 'null'); } catch { return null; } };
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const initials = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase();

  function fail(title, msg, actions) {
    S.view = 'error'; $('#timer').hidden = true;
    fill(app, h('section.center-card', h('div.card.card-pad.notice',
      h('p.eyebrow', 'Pemberitahuan'), h('h2.display', title), h('p', msg),
      h('div.row-gap', actions || [h('a.btn.btn-primary', { href: '/' }, 'Kembali ke beranda')]))));
  }

  function handleAuth(e) {
    if (e.status === 401) { location.href = '/'; return true; }
    if (e.status === 409 && /perangkat lain/.test(e.message)) {
      fail('Akun aktif di perangkat lain', e.message + ' Jawaban Anda yang sudah tersimpan tetap aman.', [h('a.btn.btn-primary', { href: '/' }, 'Masuk kembali di perangkat ini')]);
      return true;
    }
    return false;
  }

  function setSave(state, text) {
    const el = $('#xsave'); el.hidden = false; el.dataset.state = state; $('#xsaveText').textContent = text;
  }
  function setOnline(v) {
    if (S.online === v) return; S.online = v; $('#offline').hidden = v;
    if (v) toast('Tersambung kembali. Jawaban disinkronkan.', 'ok');
  }

  // ---------------- boot ----------------
  async function boot() {
    try { S.me = await api('GET', '/api/saya'); }
    catch (e) { if (!handleAuth(e)) fail('Server tidak dapat dihubungi', 'Periksa koneksi internet Anda lalu muat ulang halaman.', [h('button.btn.btn-primary', { onclick: () => location.reload() }, 'Muat ulang')]); return; }
    const me = S.me;
    $('#xuser').hidden = false; $('#xuserInit').textContent = initials(me.peserta.nama);
    $('#xMode').textContent = me.mode === 'simulasi' ? 'Mode simulasi' : 'Penyisihan Online';
    if (me.mode === 'simulasi') document.body.classList.add('is-simulasi');
    showAnnouncement(me.pengumuman);
    S.mulai = me.mulai; S.berakhir = me.berakhir;
    if (me.status === 'selesai') return renderDone(me.hasil);
    if (me.status === 'mengerjakan' && me.fase !== 'ditutup') return enterExam();
    if (me.fase === 'ditutup' && me.status === 'mengerjakan') return finish(true);
    renderLobby(); // bila sudah ditutup, ruang tunggu menampilkan keterangan dan tetap memantau jadwal baru dari panitia
  }

  function showAnnouncement(t) { const a = $('#announce'); a.hidden = !t; a.textContent = t || ''; }

  $('#xuser').addEventListener('click', () => {
    const me = S.me.peserta;
    modal({ title: 'Akun peserta', body: h('div.akun',
      h('p', h('b', me.nama)), h('p.muted', `${me.kode} · ${me.pangkalan}${me.gudep ? ' · Gudep ' + me.gudep : ''}`),
      h('p.small.muted', `Selisih jam perangkat dengan server: ${(L.offset() / 1000).toFixed(1)} detik (sudah dikoreksi otomatis).`),
      S.me.kontak ? h('p.small', 'Bantuan: ', S.me.kontak) : null),
    actions: [
      { label: 'Tutup', cls: 'btn-ghost' },
      { label: 'Keluar akun', cls: 'btn-dark', onClick: async () => {
        if (S.view === 'exam' && !(await L.confirm('Keluar akun?', 'Ujian tetap berjalan dan waktu terus berkurang. Jawaban yang tersimpan aman, dan Anda bisa masuk lagi dengan kode & PIN yang sama.', { ok: 'Keluar', cls: 'btn-danger' }))) return false;
        await flush(); await api('POST', '/api/keluar', {}).catch(() => {}); location.href = '/';
      } },
    ] });
  });

  // ---------------- ruang tunggu ----------------
  let lobbyTimer = null; let paketPromise = null;
  function fetchPaket() {
    if (S.paket) return Promise.resolve(S.paket);
    if (!paketPromise) paketPromise = api('GET', '/api/paket', undefined, { timeout: 30000 }).then((p) => (S.paket = p)).catch((e) => { paketPromise = null; throw e; });
    return paketPromise;
  }

  function renderLobby() {
    S.view = 'lobby';
    const me = S.me; const p = me.peserta;
    const checks = {
      server: h('li.ck', h('span.ck-ic'), h('span', 'Terhubung ke server'), h('small.ck-v')),
      jam: h('li.ck', h('span.ck-ic'), h('span', 'Jam perangkat disinkronkan'), h('small.ck-v')),
      paket: h('li.ck', h('span.ck-ic'), h('span', 'Paket soal terunduh & terkunci'), h('small.ck-v', 'menunggu jadwal')),
      pakta: h('li.ck', h('span.ck-ic'), h('span', 'Pernyataan kejujuran'), h('small.ck-v')),
    };
    const agree = h('input', { type: 'checkbox', checked: me.setuju, disabled: me.setuju });
    const startBtn = h('button.btn.btn-primary.btn-lg.btn-block.o4', { type: 'button', disabled: true, onclick: () => tryStart(true) }, 'Mulai mengerjakan');
    const cd = h('div.lobby-cd.o3', h('p.lobby-cd-label', 'Memuat…'), h('p.lobby-cd-num.mono', '--:--:--'), h('p.lobby-cd-sub.small'));

    fill(app, h('section.lobby',
      h('div.lobby-main',
        h('p.eyebrow', 'Ruang tunggu'),
        h('h1.display.lobby-hi', 'Selamat datang,', h('br'), h('span', p.nama)),
        h('div.idcard.o1',
          h('div', h('small', 'Kode peserta'), h('b.mono', p.kode)),
          h('div', h('small', 'Pangkalan'), h('b', p.pangkalan)),
          p.gudep ? h('div', h('small', 'Gudep'), h('b', p.gudep)) : null,
          h('div', h('small', 'Soal · Waktu'), h('b#infoSoal', `${me.jumlahSoal} soal · ${Math.round(me.durasi)} menit`))),
        cd,
        startBtn,
        h('p.hint.center.o5', 'Halaman ini akan masuk ke soal secara otomatis tepat saat ujian dibuka, selama pernyataan kejujuran sudah dicentang.')),
      h('aside.lobby-side',
        h('div.card.card-pad.pakta.o2',
          h('p.eyebrow', 'Pernyataan kejujuran'),
          h('p.pakta-q', '“Bertanggung jawab dan dapat dipercaya.”'),
          h('p.small.muted', 'Tahap ini memakai sistem kehormatan. Dengan mencentang, Anda berjanji mengerjakan sendiri tanpa buku, mesin pencari, maupun bantuan orang lain.'),
          h('label.check', agree, h('span', 'Saya mengerjakan dengan jujur, sesuai Dasa Darma Pramuka.'))),
        h('div.panel.card-pad.o6',
          h('p.label', 'Kesiapan perangkat'),
          h('ul.cklist', Object.values(checks))),
        h('div.panel.card-pad.tips.o7',
          h('p.label', 'Selama mengerjakan'),
          h('ul', h('li', 'Jawaban tersimpan otomatis setiap kali Anda memilih.'), h('li', 'Tandai ', h('b', 'Ragu'), ' untuk soal yang ingin dicek lagi.'), h('li', 'Di komputer: tombol A–D memilih jawaban, ← → berpindah soal.'), h('li', 'Jangan berpindah aplikasi; perpindahan tercatat.'))))));

    agree.addEventListener('change', async () => {
      if (!agree.checked) return;
      agree.disabled = true;
      try { S.me = await api('POST', '/api/setuju', {}); mark(checks.pakta, 'ok', 'disetujui'); update(); }
      catch (e) { agree.checked = false; agree.disabled = false; if (!handleAuth(e)) toast(e.message, 'err'); }
    });
    if (me.setuju) mark(checks.pakta, 'ok', 'disetujui');

    function mark(el, st, v) { el.dataset.st = st; if (v !== undefined) el.querySelector('.ck-v').textContent = v; }

    // uji koneksi & jam
    const t0 = performance.now();
    api('GET', '/api/info').then(() => {
      mark(checks.server, 'ok', `${Math.round(performance.now() - t0)} ms`);
      const off = L.offset() / 1000; mark(checks.jam, Math.abs(off) > 60 ? 'warn' : 'ok', Math.abs(off) < 1 ? 'tepat' : `selisih ${off.toFixed(1)} dtk, dikoreksi`);
    }).catch(() => mark(checks.server, 'err', 'gagal'));

    // ---- sinkron jadwal dengan server: satu sumber kebenaran, selalu dipakai ulang
    let lastPoll = 0; let polling = false;
    function terapkan(d) {
      const m = S.me;
      const lama = m.mulai;
      Object.assign(m, { mulai: d.mulai, berakhir: d.berakhir, lobi: d.lobi, fase: d.fase });
      if (d.durasi != null) m.durasi = d.durasi;
      if (d.jumlahSoal != null) m.jumlahSoal = d.jumlahSoal;
      if (d.mode && d.mode !== m.mode) { m.mode = d.mode; $('#xMode').textContent = d.mode === 'simulasi' ? 'Mode simulasi' : 'Penyisihan Online'; document.body.classList.toggle('is-simulasi', d.mode === 'simulasi'); }
      S.mulai = d.mulai; S.berakhir = d.berakhir;
      const info = $('#infoSoal'); if (info) info.textContent = `${m.jumlahSoal} soal · ${Math.round(m.durasi)} menit`;
      showAnnouncement(d.pengumuman);
      // paket soal berganti (mis. mode simulasi ⇄ resmi): buang yang lama dan unduh ulang
      if (d.pv && S.paket && S.paket.v !== d.pv) { S.paket = null; paketPromise = null; mark(checks.paket, '', 'diperbarui, mengunduh ulang…'); }
      if (lama !== d.mulai) lastPoll = 0;
    }
    async function refresh() {
      if (polling) return; polling = true; lastPoll = Date.now();
      try {
        const d = await api('POST', '/api/denyut', { blur: S.blur });
        if (d.status === 'selesai' || d.status === 'mengerjakan') { location.reload(); return; }
        if (S.me.setuju !== d.setuju && d.setuju) { S.me.setuju = true; agree.checked = true; agree.disabled = true; mark(checks.pakta, 'ok', 'disetujui'); }
        terapkan(d); mark(checks.server, 'ok', 'tersambung');
      } catch (e) { if (!handleAuth(e)) mark(checks.server, 'warn', 'menyambung ulang…'); }
      finally { polling = false; }
    }

    function update() {
      const t = now(); const m = S.me;
      const lbl = cd.querySelector('.lobby-cd-label'), num = cd.querySelector('.lobby-cd-num'), sub = cd.querySelector('.lobby-cd-sub');
      cd.dataset.st = '';
      const tutup = m.mulai && t >= m.berakhir;
      if (!m.mulai) { lbl.textContent = 'Jadwal belum ditetapkan panitia'; num.textContent = '--:--:--'; sub.textContent = 'Halaman ini akan diperbarui otomatis. Tidak perlu dimuat ulang.'; }
      else if (t < m.lobi) { lbl.textContent = 'Ruang tunggu dibuka dalam'; num.textContent = L.durasi(m.lobi - t); sub.textContent = `Ujian: ${L.fmtLengkap(m.mulai)}`; }
      else if (t < m.mulai) { lbl.textContent = 'Ujian dimulai dalam'; num.textContent = L.durasi(m.mulai - t); sub.textContent = `${L.fmtLengkap(m.mulai)} · ditutup ${L.fmtJam(m.berakhir)} WITA`; cd.dataset.st = m.mulai - t < 60000 ? 'soon' : ''; }
      else if (t < m.berakhir) { lbl.textContent = 'Ujian sedang berlangsung'; num.textContent = 'MULAI'; sub.textContent = `Sisa waktu ${L.durasi(m.berakhir - t)} · ditutup ${L.fmtJam(m.berakhir)} WITA`; cd.dataset.st = 'live'; }
      else { lbl.textContent = 'Jadwal ujian ini sudah lewat'; num.textContent = '--:--:--'; sub.textContent = 'Jika panitia menetapkan jadwal baru, halaman ini langsung menyesuaikan dan Anda tidak perlu masuk ulang.'; }

      const open = !!m.mulai && t >= m.mulai && t < m.berakhir;
      startBtn.disabled = !(open && m.setuju);
      startBtn.textContent = open ? (m.setuju ? 'Mulai mengerjakan' : 'Centang pernyataan kejujuran dulu') : (tutup ? 'Jadwal sudah lewat' : 'Menunggu waktu mulai');

      // unduh paket terenkripsi begitu ruang tunggu buka
      if (m.mulai && t >= m.lobi && !tutup && !S.paket && !paketPromise) {
        mark(checks.paket, 'run', 'mengunduh…');
        fetchPaket().then((p) => mark(checks.paket, 'ok', `${p.n} soal · ${Math.round(p.data.length * 0.75 / 1024)} KB`)).catch(() => mark(checks.paket, 'warn', 'dicoba lagi saat mulai'));
      } else if (S.paket && checks.paket.dataset.st !== 'ok') mark(checks.paket, 'ok', `${S.paket.n} soal`);
      if (open && m.setuju && !S.starting) tryStart(false);
      // sinkron jadwal: tiap 4 dtk (10 dtk bila jauh dari waktu mulai); lebih rapat menjelang dan saat mulai
      const dekat = m.mulai && Math.abs(m.mulai - t) < 180000;
      if (Date.now() - lastPoll > (dekat || !m.mulai || tutup ? 4000 : 10000)) refresh();
    }
    clearInterval(lobbyTimer); lobbyTimer = setInterval(update, 250); refresh(); update();
  }

  async function tryStart(manual) {
    if (S.starting) return; S.starting = true;
    // sebar sedikit permintaan agar tidak semua peserta menembak server di milidetik yang sama
    if (!manual) await new Promise((r) => setTimeout(r, Math.random() * 900));
    try { clearInterval(lobbyTimer); await enterExam(); }
    catch (e) { S.starting = false; if (!handleAuth(e)) { toast(e.message, 'err'); renderLobby(); } }
  }

  // ---------------- ujian ----------------
  async function decrypt(paket, kunci) {
    const key = await crypto.subtle.importKey('raw', b64(kunci), 'AES-GCM', false, ['decrypt']);
    const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(paket.iv) }, key, b64(paket.data));
    return JSON.parse(new TextDecoder().decode(buf));
  }

  async function enterExam() {
    fill(app, h('div.loading', h('span.spin'), ' Membuka soal…'));
    const st = await api('POST', '/api/mulai', {});
    if (S.paket && st.pv && S.paket.v !== st.pv) { S.paket = null; paketPromise = null; }
    let list;
    const canCrypto = !!(window.crypto && crypto.subtle);
    if (canCrypto) { try { await fetchPaket(); list = await decrypt(S.paket, st.kunci); } catch { list = null; } }
    if (!list) list = (await api('GET', '/api/soal', undefined, { timeout: 30000 })).soal;
    S.soal = new Map(list.map((q) => [q.id, q]));
    S.order = st.urutan.order.filter((id) => S.soal.has(id));
    for (const q of list) if (!S.order.includes(q.id)) S.order.push(q.id);
    S.perm = st.urutan.perm || {};
    S.berakhir = st.berakhir; S.mulai = S.me.mulai;
    S.j = st.jawaban || {}; S.r = new Set(st.ragu || []); S.seq = st.seq || 0;
    const local = loadLocal();
    if (local && local.seq > S.seq) { S.j = local.j || {}; S.r = new Set(local.r || []); S.seq = local.seq; S.dirty = true; }
    S.idx = Math.min(Math.max(0, local?.idx || 0), S.order.length - 1);
    renderExam();
    if (S.dirty) scheduleSave(50);
  }

  let els = {};
  function renderExam() {
    S.view = 'exam'; document.body.classList.add('in-exam'); $('#timer').hidden = false;
    els = {};
    els.qwrap = h('article.q', { 'aria-live': 'polite' });
    els.prev = h('button.btn.navbtn', { type: 'button', onclick: () => go(S.idx - 1), 'aria-label': 'Soal sebelumnya' }, '←', h('span.hide-sm', ' Sebelumnya'));
    els.next = h('button.btn.btn-dark.navbtn', { type: 'button', onclick: () => go(S.idx + 1), 'aria-label': 'Soal berikutnya' }, h('span.hide-sm', 'Berikutnya '), '→');
    els.ragu = h('button.btn.ragu-btn', { type: 'button', onclick: toggleRagu }, h('span.ragu-ic'), 'Ragu');
    els.gridBtn = h('button.btn.grid-btn.show-sm', { type: 'button', onclick: () => document.body.classList.toggle('nav-open') }, h('span.grid-ic'), h('span.grid-count'));
    els.grid = h('div.grid');
    els.stats = h('div.navstats');
    const filters = h('div.filters', ['semua', 'belum', 'ragu'].map((f) => h('button.flt', { type: 'button', 'data-f': f, onclick: () => { S.filter = f; renderGrid(); } }, f[0].toUpperCase() + f.slice(1))));
    const fsCtl = h('div.fsctl', h('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: () => setFs(-1), 'aria-label': 'Perkecil huruf' }, 'A−'), h('button.btn.btn-sm.btn-ghost', { type: 'button', onclick: () => setFs(1), 'aria-label': 'Perbesar huruf' }, 'A+'));
    const nav = h('aside.navpanel', { 'aria-label': 'Navigasi soal' },
      h('div.navhead', h('p.label', 'Nomor soal'), h('button.btn.btn-sm.btn-ghost.show-sm', { type: 'button', onclick: () => document.body.classList.remove('nav-open') }, 'Tutup')),
      els.stats, filters, els.grid,
      h('div.legend', h('span', h('i.lg-a'), 'Dijawab'), h('span', h('i.lg-r'), 'Ragu'), h('span', h('i.lg-k'), 'Belum')),
      h('button.btn.btn-primary.btn-block.finish-btn', { type: 'button', onclick: () => confirmFinish() }, 'Selesai & kirim'));
    fill(app, h('section.exam-grid',
      h('div.exam-main', h('div.qtop', h('div.progress', h('div.progress-bar')), fsCtl), els.qwrap,
        h('div.qnav', els.prev, els.ragu, els.gridBtn, els.next)),
      nav, h('div.nav-scrim.show-sm', { onclick: () => document.body.classList.remove('nav-open') })));
    applyFs(); renderQ(); renderGrid(); startClock(); startHeartbeat();
  }

  function setFs(d) { S.fs = Math.max(-1, Math.min(3, S.fs + d)); localStorage.setItem('lnl:fs', S.fs); applyFs(); }
  function applyFs() { document.documentElement.style.setProperty('--qfs', `${17 + S.fs * 2}px`); }

  function renderQ() {
    const id = S.order[S.idx]; const q = S.soal.get(id); if (!q) return;
    const perm = S.perm[id] || q.o.map((_, i) => i);
    const chosen = S.j[id];
    const opts = perm.map((orig, d) => h('button.opt' + (chosen === orig ? '.on' : ''), { type: 'button', role: 'radio', 'aria-checked': String(chosen === orig), onclick: () => choose(id, orig) },
      h('span.opt-l', LETTER[d]), h('span.opt-t', q.o[orig])));
    fill(els.qwrap, 
      h('header.qhead', h('span.qno', h('small', 'Soal'), h('b.mono', String(S.idx + 1)), h('small', `/ ${S.order.length}`)),
        h('span.qmeta', h('span.chip.chip-nila', q.k), S.r.has(id) ? h('span.chip.chip-emas', 'Ragu') : null)),
      q.b ? h('div.bacaan', h('p.label', 'Bacaan'), h('p', q.b)) : null,
      h('p.qtext', q.q),
      h('div.opts', { role: 'radiogroup', 'aria-label': 'Pilihan jawaban' }, opts),
      chosen !== undefined ? h('button.clear', { type: 'button', onclick: () => choose(id, null) }, 'Kosongkan jawaban') : null);
    els.prev.disabled = S.idx === 0;
    els.next.disabled = S.idx === S.order.length - 1;
    els.ragu.classList.toggle('on', S.r.has(id));
    const done = Object.keys(S.j).length;
    $('.progress-bar').style.width = `${(done / S.order.length) * 100}%`;
    els.gridBtn.querySelector('.grid-count').textContent = `${done}/${S.order.length}`;
  }

  function renderGrid() {
    const groups = [];
    S.order.forEach((id, i) => { const k = S.soal.get(id).k; if (!groups.length || groups[groups.length - 1].k !== k) groups.push({ k, items: [] }); groups[groups.length - 1].items.push([id, i]); });
    const f = S.filter;
    fill(els.grid, ...groups.map((g) => {
      const items = g.items.filter(([id]) => f === 'semua' || (f === 'belum' && S.j[id] === undefined) || (f === 'ragu' && S.r.has(id)));
      if (!items.length) return '';
      return h('div.ggroup', h('p.gtitle', g.k), h('div.gcells', items.map(([id, i]) => h('button.cell' + (S.j[id] !== undefined ? '.a' : '') + (S.r.has(id) ? '.r' : '') + (i === S.idx ? '.cur' : ''), { type: 'button', onclick: () => { go(i); document.body.classList.remove('nav-open'); }, 'aria-label': `Soal ${i + 1}` }, i + 1))));
    }));
    const cur = els.grid.querySelector('.cell.cur');
    if (cur) { const g = els.grid; const top = cur.offsetTop - g.offsetTop; if (top < g.scrollTop || top + cur.offsetHeight > g.scrollTop + g.clientHeight) g.scrollTop = top - g.clientHeight / 2; }
    $$('.flt').forEach((b) => b.classList.toggle('on', b.dataset.f === f));
    const done = Object.keys(S.j).length;
    els.stats.replaceChildren(h('span', h('b', done), ' dijawab'), h('span', h('b', S.r.size), ' ragu'), h('span', h('b', S.order.length - done), ' kosong'));
  }

  function go(i) {
    if (i < 0 || i >= S.order.length) return;
    S.idx = i; saveLocal(); renderQ(); renderGrid();
    const m = $('.exam-main'); if (m && m.getBoundingClientRect().top < 0) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function choose(id, orig) {
    if (S.finishing) return;
    if (orig === null) delete S.j[id]; else S.j[id] = orig;
    S.seq++; S.dirty = true; saveLocal(); renderQ(); renderGrid(); scheduleSave();
    if (navigator.vibrate && orig !== null) navigator.vibrate(8);
  }
  function toggleRagu() {
    const id = S.order[S.idx]; S.r.has(id) ? S.r.delete(id) : S.r.add(id);
    S.seq++; S.dirty = true; saveLocal(); renderQ(); renderGrid(); scheduleSave();
  }

  // ---------------- sinkronisasi jawaban ----------------
  let saveT = null;
  function scheduleSave(ms = 600) { clearTimeout(saveT); saveT = setTimeout(save, ms); setSave('dirty', 'Menyimpan…'); }
  async function save() {
    if (!S.dirty) return;
    if (S.saving) { S.pending = true; return; }
    S.saving = true; S.dirty = false; const seq = S.seq;
    setSave('busy', 'Menyimpan…');
    try {
      const r = await api('POST', '/api/jawab', { j: S.j, r: [...S.r], seq, blur: S.blur }, { timeout: 12000 });
      setOnline(true); S.retry = 0;
      if (r.ok === false && r.status === 'selesai') { return afterServerClosed(); }
      if (r.berakhir && r.berakhir !== S.berakhir) { if (r.berakhir > S.berakhir) toast('Panitia memperpanjang waktu ujian.', 'ok'); S.berakhir = r.berakhir; }
      showAnnouncement(r.pengumuman);
      S.lastSaved = Date.now(); setSave('ok', `Tersimpan ${L.fmtJam(now(), true)}`);
    } catch (e) {
      S.dirty = true;
      if (handleAuth(e)) return;
      if (e.status === 0) setOnline(false);
      setSave('err', 'Gagal kirim, mencoba lagi…');
      S.retry = Math.min(S.retry + 1, 5);
      clearTimeout(saveT); saveT = setTimeout(save, 1500 * 2 ** (S.retry - 1));
    } finally {
      S.saving = false;
      if (S.pending) { S.pending = false; if (S.dirty) scheduleSave(200); }
    }
  }
  async function flush() { if (S.view !== 'exam' || !S.dirty) return; clearTimeout(saveT); await save(); }

  // ---------------- jam & denyut ----------------
  let clockT = null; let hbT = null;
  function startClock() {
    clearInterval(clockT);
    const arc = $('#timerArc'); const C = 2 * Math.PI * 15.5; arc.style.strokeDasharray = C;
    const total = Math.max(1, S.berakhir - S.mulai);
    const tickClock = () => {
      const rem = S.berakhir - now();
      $('#timerTxt').textContent = L.durasi(rem);
      arc.style.strokeDashoffset = C * (1 - Math.max(0, Math.min(1, rem / total)));
      const tm = $('#timer'); tm.dataset.st = rem <= 60000 ? 'crit' : rem <= 300000 ? 'warn' : rem <= 600000 ? 'soon' : '';
      for (const [m, msg] of [[10, '10 menit lagi. Cek kembali soal yang masih kosong.'], [5, '5 menit lagi.'], [1, '1 menit lagi! Jawaban akan terkirim otomatis.']]) {
        if (rem <= m * 60000 && rem > (m * 60000 - 5000) && !S.warned[m]) { S.warned[m] = true; toast(msg, m <= 1 ? 'err' : 'warn', 6000); }
      }
      if (rem <= 0 && !S.finishing) finish(true);
    };
    tickClock(); clockT = setInterval(tickClock, 250);
  }
  function startHeartbeat() {
    clearInterval(hbT);
    hbT = setInterval(async () => {
      if (S.view !== 'exam') return;
      try {
        const d = await api('POST', '/api/denyut', { blur: S.blur });
        setOnline(true);
        if (d.status === 'selesai') return afterServerClosed();
        if (d.berakhir && d.berakhir !== S.berakhir) { if (d.berakhir > S.berakhir) toast('Panitia memperpanjang waktu ujian.', 'ok'); S.berakhir = d.berakhir; }
        showAnnouncement(d.pengumuman);
        if (S.dirty) scheduleSave(100);
      } catch (e) { if (!handleAuth(e) && e.status === 0) setOnline(false); }
    }, 25000);
  }

  // pencatatan pindah tab/aplikasi (sistem kehormatan — hanya dicatat)
  let blurAt = 0;
  function onLeave(kind) {
    if (S.view !== 'exam' || Date.now() - blurAt < 1500) return;
    blurAt = Date.now(); S.blur++;
    api('POST', '/api/denyut', { blur: S.blur, blurEvent: kind }, { keepalive: true }).catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { onLeave('tab-tersembunyi'); flush(); } });
  window.addEventListener('blur', () => setTimeout(() => { if (!document.hasFocus() && !document.hidden) onLeave('jendela-lain'); }, 400));
  window.addEventListener('online', () => { if (S.dirty) scheduleSave(100); });
  window.addEventListener('offline', () => setOnline(false));
  window.addEventListener('beforeunload', (e) => {
    if (S.view === 'exam' && S.dirty) {
      try { fetch('/api/jawab', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ j: S.j, r: [...S.r], seq: S.seq, blur: S.blur }) }); } catch {}
      e.preventDefault(); e.returnValue = '';
    }
  });

  document.addEventListener('keydown', (e) => {
    if (S.view !== 'exam' || $('.modal-wrap') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/input|textarea/i.test(document.activeElement?.tagName)) return;
    const k = e.key.toUpperCase();
    const id = S.order[S.idx]; const q = S.soal.get(id); const perm = S.perm[id] || q.o.map((_, i) => i);
    let d = LETTER.indexOf(k); if (d < 0 && /^[1-6]$/.test(k)) d = Number(k) - 1;
    if (d >= 0 && d < perm.length) { e.preventDefault(); choose(id, perm[d]); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(S.idx + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(S.idx - 1); }
    else if (k === 'R') { e.preventDefault(); toggleRagu(); }
  });
  document.addEventListener('contextmenu', (e) => { if (S.view === 'exam') e.preventDefault(); });
  document.addEventListener('copy', (e) => { if (S.view === 'exam') { e.preventDefault(); toast('Menyalin teks soal tidak diizinkan.', 'warn'); } });

  // ---------------- selesai ----------------
  function confirmFinish() {
    const kosong = S.order.map((id, i) => [id, i]).filter(([id]) => S.j[id] === undefined);
    const ragu = S.order.map((id, i) => [id, i]).filter(([id]) => S.r.has(id));
    const rem = S.berakhir - now();
    const chk = h('input', { type: 'checkbox' });
    const jump = (i) => h('button.chipbtn', { type: 'button', onclick: () => { m.close(); go(i); } }, i + 1);
    const okBtnCls = 'btn-primary';
    const m = modal({
      title: 'Kirim jawaban?',
      body: h('div.finish',
        h('div.fstats', h('div', h('b', Object.keys(S.j).length), h('span', 'dijawab')), h('div', h('b', ragu.length), h('span', 'ragu')), h('div', h('b', kosong.length), h('span', 'kosong')), h('div', h('b.mono', L.durasi(rem)), h('span', 'sisa waktu'))),
        kosong.length ? h('div.fl', h('p.label', 'Belum dijawab'), h('div.chiprow', kosong.slice(0, 60).map(([, i]) => jump(i)), kosong.length > 60 ? h('span.small.muted', ` +${kosong.length - 60} lagi`) : null)) : null,
        ragu.length ? h('div.fl', h('p.label', 'Ditandai ragu'), h('div.chiprow', ragu.slice(0, 60).map(([, i]) => jump(i)))) : null,
        h('p.small.muted', 'Setelah dikirim, jawaban tidak dapat diubah lagi.'),
        h('label.check', chk, h('span', 'Saya yakin dan ingin mengakhiri ujian sekarang.'))),
      actions: [
        { label: 'Kembali mengerjakan', cls: 'btn-ghost' },
        { label: 'Kirim jawaban', cls: okBtnCls, onClick: () => { if (!chk.checked) { toast('Centang konfirmasi terlebih dahulu.', 'warn'); return false; } finish(false); } },
      ],
    });
  }

  async function finish(auto) {
    if (S.finishing) return; S.finishing = true;
    clearTimeout(saveT);
    $$('.modal-wrap').forEach((x) => x.remove());
    fill(app, h('div.loading', h('span.spin'), auto ? ' Waktu habis — mengirim jawaban…' : ' Mengirim jawaban…'));
    for (let i = 0; i < 8; i++) {
      try {
        const me = await api('POST', '/api/selesai', S.soal ? { j: S.j, r: [...S.r], seq: S.seq, otomatis: auto } : { otomatis: auto }, { timeout: 15000 });
        S.me = me; try { localStorage.removeItem(key()); } catch {}
        return renderDone(me.hasil, auto);
      } catch (e) {
        if (handleAuth(e)) return;
        await new Promise((r) => setTimeout(r, 1500 * (i + 1)));
      }
    }
    fail('Jawaban belum terkonfirmasi', 'Server belum menerima konfirmasi karena koneksi. Jawaban terakhir yang tersimpan di server tetap dinilai. Muat ulang halaman saat koneksi pulih untuk memastikan.', [h('button.btn.btn-primary', { onclick: () => location.reload() }, 'Coba lagi')]);
  }

  async function afterServerClosed() {
    if (S.finishing) return; S.finishing = true;
    try { S.me = await api('GET', '/api/saya'); } catch {}
    renderDone(S.me.hasil, true);
  }

  function renderDone(hasil, auto) {
    S.view = 'done'; clearInterval(clockT); clearInterval(hbT); clearInterval(lobbyTimer);
    document.body.classList.remove('in-exam', 'nav-open'); $('#timer').hidden = true; $('#xsave').hidden = true;
    const p = S.me.peserta; hasil = hasil || {};
    const lead = { otomatis: 'Waktu habis. Jawaban Anda terkirim otomatis dan tersimpan di database panitia.', panitia: 'Ujian Anda ditutup oleh panitia. Jawaban yang sudah tersimpan tetap dinilai.' }[hasil.cara] || 'Jawaban Anda telah dikirim dan tersimpan di database panitia.';
    fill(app, h('section.done',
      h('div.stamp', { 'aria-hidden': 'true' }, h('span', 'Terkirim'), h('small', L.fmtJam(hasil.selesai || now()) + ' WITA')),
      h('p.eyebrow', 'Ujian selesai'),
      h('h1.display.done-title', 'Terima kasih,', h('br'), h('span', p.nama.split(' ')[0]), '!'),
      h('p.done-lead', lead),
      h('div.done-grid',
        h('div', h('small', 'Pangkalan'), h('b', p.pangkalan)),
        h('div', h('small', 'Soal dijawab'), h('b', `${hasil.dijawab ?? '-'} / ${S.me.jumlahSoal}`)),
        hasil.skor !== undefined ? h('div', h('small', 'Skor'), h('b', hasil.skor)) : null,
        hasil.skor !== undefined ? h('div', h('small', 'Benar · Salah · Kosong'), h('b', `${hasil.benar} · ${hasil.salah} · ${hasil.kosong}`)) : null),
      h('p.muted', S.me.mode === 'simulasi' ? 'Ini sesi simulasi untuk mencoba platform; nilainya tidak dihitung.' : `Skor pangkalan = jumlah ${S.me.topN} nilai tertinggi anggotanya. Hasil diumumkan resmi oleh panitia, dan ${S.me.finalis} pangkalan teratas maju ke Gelanggang Nalar.`),
      h('div.row-gap', h('button.btn', { type: 'button', onclick: async () => { await api('POST', '/api/keluar', {}).catch(() => {}); location.href = '/'; } }, 'Keluar'))));
    if (auto) toast('Waktu habis. Jawaban terkirim otomatis.', 'ok', 5000);
  }

  boot();
})();
