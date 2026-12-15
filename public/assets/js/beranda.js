(function () {
  'use strict';
  const { $, api, now, pad } = L;
  let info = null;

  async function loadInfo() {
    try { info = await api('GET', '/api/info'); } catch (e) { $('#jadwalLabel').textContent = 'Server tidak dapat dihubungi. Muat ulang halaman.'; return; }
    $('#fSoal').textContent = info.jumlahSoal; $('#fDurasi').textContent = Math.round(info.durasi);
    $('#fTop').textContent = info.topN;
    if (info.kontak) $('#kontak').textContent = info.kontak;
    if (info.mode === 'simulasi') document.body.classList.add('is-simulasi');
    tick();
  }

  function tick() {
    if (!info) return;
    const t = now(); const lab = $('#jadwalLabel'), sub = $('#jadwalSub'), box = $('#hitung');
    const set = (ms) => {
      const s = Math.max(0, Math.floor(ms / 1000));
      $('#hH').textContent = pad(Math.floor(s / 86400)); $('#hJ').textContent = pad(Math.floor((s % 86400) / 3600));
      $('#hM').textContent = pad(Math.floor((s % 3600) / 60)); $('#hD').textContent = pad(s % 60);
    };
    const mode = 'Final Lantara' + (info.mode === 'simulasi' ? ' · simulasi' : '');
    if (!info.mulai) { lab.textContent = 'Jadwal final Lantara akan diumumkan panitia'; box.hidden = true; sub.textContent = 'Pantau informasi resmi dari panitia LKPT 2026.'; }
    else if (t < info.mulai) {
      lab.textContent = `${mode} dimulai dalam`; box.hidden = false; set(info.mulai - t);
      sub.textContent = `${L.fmtLengkap(info.mulai)} · ruang tunggu dibuka ${L.fmtJam(info.lobi)} WITA`;
    } else if (t < info.berakhir) {
      lab.textContent = `${mode} sedang berlangsung — sisa waktu`; box.hidden = false; set(info.berakhir - t);
      sub.textContent = `Ditutup serentak pukul ${L.fmtJam(info.berakhir, true)} WITA`;
      document.body.classList.add('is-live');
    } else { lab.textContent = `${mode} telah ditutup`; box.hidden = true; sub.textContent = 'Terima kasih atas partisipasinya. Hasil diumumkan panitia di layar lokasi lomba.'; document.body.classList.remove('is-live'); }
  }

  async function checkSession() {
    try {
      let me = null, pk = null;
      try { me = await api('GET', '/api/saya'); } catch { pk = await api('GET', '/api/pk/saya'); }
      const f = $('#login');
      const resume = L.h('div.resume',
        L.h('p.small.muted', 'Anda sudah masuk sebagai'),
        L.h('p.resume-name', me ? me.peserta.nama : pk.pangkalan.nama), L.h('p.small', me ? `${me.peserta.kode} · ${me.peserta.pangkalan}` : `Pangkalan · ${pk.pangkalan.kode}`),
        L.h('a.btn.btn-dark.btn-block', { href: me ? '/ujian' : '/portal' }, me ? 'Lanjutkan ke ruang ujian' : 'Buka portal pangkalan'),
        L.h('button.btn.btn-ghost.btn-sm', { type: 'button', onclick: async () => { await api('POST', '/api/keluar', {}); location.reload(); } }, 'Bukan saya, keluar'));
      f.insertBefore(resume, f.querySelector('.field'));
    } catch { /* belum masuk */ }
  }

  $('#kode').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  $('#pin').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); });
  $('#pinEye').addEventListener('click', () => { const p = $('#pin'); const show = p.type === 'password'; p.type = show ? 'text' : 'password'; $('#pinEye').textContent = show ? 'tutup' : 'lihat'; });

  $('#login').addEventListener('submit', async (e) => {
    e.preventDefault();
    const kode = $('#kode').value.trim(), pin = $('#pin').value.trim(), errEl = $('#loginErr'), btn = $('#loginBtn');
    errEl.hidden = true;
    if (!kode || pin.length !== 6) { errEl.textContent = 'Isi kode dan 6 angka PIN.'; errEl.hidden = false; return; }
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Memeriksa…';
    try { const r = await api('POST', '/api/masuk', { kode, pin }); location.href = r.tipe === 'pangkalan' ? '/portal' : '/ujian'; }
    catch (err) { errEl.textContent = err.message; errEl.hidden = false; btn.disabled = false; btn.textContent = 'Masuk'; $('#login').classList.remove('shake'); void $('#login').offsetWidth; $('#login').classList.add('shake'); }
  });

  async function loadCabang() {
    try {
      const d = await api('GET', '/api/lomba'); const { h } = L;
      const kat = { tim: 'Tim', putra: 'Putra', putri: 'Putri' };
      L.fill($('#cabangGrid'), d.lomba.map((l) => {
        const j = l.jendela; const st = l.cbt ? 'CBT online' : { buka: 'Pengumpulan dibuka', belum: l.cfg?.buka ? 'Dibuka ' + new Date(l.cfg.buka + 8 * 3600000).toLocaleDateString('id-ID', { timeZone: 'UTC', day: 'numeric', month: 'long' }) : 'Segera dibuka', tutup: 'Ditutup', dikunci: 'Dikunci' }[j.s];
        return h('a.cabang-card', { href: '/lomba?c=' + l.slug }, h('span.cc-ic', { 'aria-hidden': 'true' }, l.ikon), h('h3', l.nama), h('p', l.ringkas),
          h('div.cc-meta', h('span.chip.chip-nila', l.kategori.map((k) => kat[k]).join(' / ')), l.min_like ? h('span.chip.chip-emas', `min. ${l.min_like} like`) : null, h('span.chip.chip-abu', st)), h('span.cc-go', 'Ketentuan lengkap →'));
      }));
    } catch { $('#cabangGrid').textContent = 'Gagal memuat daftar lomba.'; }
  }
  loadInfo(); checkSession(); loadCabang();
  setInterval(tick, 250);
  setInterval(loadInfo, 60000);
})();
