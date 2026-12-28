// Portal pangkalan: kumpul karya tiap cabang, kelola peserta Lantara, pantau like.
(function () {
  'use strict';
  const { h, $, api, fill, toast, modal, now } = L;
  const app = $('#app');
  const KAT = { tim: 'Tim', putra: 'Putra', putri: 'Putri' };
  const ST = { draf: ['Draf, belum dikirim', 'abu'], terkirim: ['Terkirim', 'nila'], 'perlu-revisi': ['Perlu revisi', 'emas'], lolos: ['Lolos administrasi', 'hijau'], gugur: ['Tidak lolos', 'merah'] };
  const nf = (n) => (n == null ? '–' : Number(n).toLocaleString('id-ID'));
  const kata = (s) => (String(s || '').trim().match(/\S+/g) || []).length;
  const salin = async (t) => { try { await navigator.clipboard.writeText(t); toast('Disalin', 'ok'); } catch { modal({ title: 'Salin manual', body: h('textarea.textarea', { rows: 6, readOnly: true }, t), actions: [{ label: 'Tutup', cls: 'btn-primary' }] }); } };
  let S = null; const forms = new Map(); let tabEls = {}; let panes = {}; let cur = null; const live = [];

  const jendela = (l) => {
    if (l.cbt) return { s: 'cbt' }; const c = l.cfg || {}; const t = now();
    if (l.jendela?.s === 'dikunci') return { s: 'dikunci' };
    if (c.buka && t < c.buka) return { s: 'belum', buka: c.buka, tutup: c.tutup };
    if (c.tutup && t > c.tutup) return { s: 'tutup', buka: c.buka, tutup: c.tutup };
    return { s: 'buka', buka: c.buka, tutup: c.tutup };
  };
  const bannerJ = (l) => {
    const j = jendela(l);
    if (j.s === 'dikunci') return h('p.pt-banner.bad', 'Pengumpulan dikunci sementara oleh panitia.');
    if (j.s === 'belum') return h('p.pt-banner.soon', `Pengumpulan belum dibuka. Dibuka ${L.fmtLengkap(j.buka)}.`);
    if (j.s === 'tutup') return h('p.pt-banner.bad', `Pengumpulan sudah ditutup sejak ${L.fmtLengkap(j.tutup)}.`);
    return h('p.pt-banner.ok', j.tutup ? `Pengumpulan dibuka. Batas akhir ${L.fmtLengkap(j.tutup)} (sisa ${L.relatif(j.tutup - now())}).` : 'Pengumpulan dibuka.');
  };

  // ---------- form karya per (cabang, kategori) ----------
  function karyaForm(l, kat) {
    const key = l.slug + ':' + kat; const inputs = {};
    const lc = () => S.lomba.find((x) => x.slug === l.slug) || l;
    let k = S.karya.find((x) => x.lomba === l.slug && x.kategori === kat) || null;
    const statusEl = h('div.kf-status'); const likeEl = h('div.kf-like'); const noteEl = h('div'); const msg = h('p.form-err', { hidden: true });
    const locked = () => { const j = jendela(lc()); return j.s !== 'buka' || (k && ['lolos', 'gugur'].includes(k.status)); };
    const capEl = h('pre.caption');
    const judul = () => (inputs.judul ? inputs.judul.value.trim() : '');
    const makeCaption = () => {
      const parts = [judul() || '[Judul karya]', `Pangkalan: ${S.pangkalan.nama}`];
      if (l.captionWajib?.some((x) => /sinopsis/.test(x))) parts.push('Sinopsis: ' + ((inputs.sinopsis?.value || '').trim() || '[tulis sinopsis maksimal 150 kata]'));
      if (l.captionWajib?.some((x) => /kredit/.test(x))) parts.push('Kredit musik: ' + ((inputs.kredit_musik?.value || '').trim() || '[sumber musik / karya sendiri]'));
      parts.push((l.tagar || []).join(' ')); return parts.join('\n\n');
    };
    const fields = l.isian.map((f) => {
      let el, extra = null;
      const val = k?.data?.[f.k];
      if (f.jenis === 'anggota') {
        el = h('textarea.textarea', { rows: Math.max(3, l.anggota.maks), placeholder: 'Satu nama per baris' }, (val || []).join('\n'));
        const c = h('small.counter'); const upd = () => { const n = el.value.split(/\r?\n/).filter((x) => x.trim()).length; const ok = n >= l.anggota.min && n <= l.anggota.maks; c.textContent = `${n} nama · perlu ${l.anggota.min === l.anggota.maks ? l.anggota.min : l.anggota.min + '–' + l.anggota.maks}`; c.className = 'counter ' + (ok ? 'ok' : ''); };
        el.addEventListener('input', upd); upd(); extra = c;
      } else if (f.jenis === 'kata' || f.jenis === 'area') {
        el = h('textarea.textarea', { rows: f.jenis === 'kata' ? 6 : 3, maxLength: f.jenis === 'area' ? f.maks || 500 : 8000 }, val || '');
        if (f.jenis === 'kata') { const c = h('small.counter'); const upd = () => { const n = kata(el.value); const lim = f.maksKata; const bad = (lim && n > lim) || (f.minKata && n < f.minKata && n > 0); c.textContent = `${n} kata` + (f.minKata ? ` · perlu ${f.minKata}–${lim}` : lim ? ` · maks. ${lim}` : ''); c.className = 'counter ' + (bad ? 'bad' : n ? 'ok' : ''); }; el.addEventListener('input', upd); upd(); extra = c; }
      } else el = h('input.input', { type: f.jenis === 'url' ? 'url' : 'text', inputMode: f.jenis === 'url' ? 'url' : undefined, maxLength: f.maks || 500, value: val || '', placeholder: f.ig ? 'https://www.instagram.com/reel/…' : f.jenis === 'url' ? 'https://…' : '', autocomplete: 'off', spellcheck: 'false' }, null);
      if (f.jenis === 'teks' || f.jenis === 'url') el.value = val || '';
      inputs[f.k] = el;
      if (f.k === 'judul' || f.k === 'sinopsis' || f.k === 'kredit_musik') el.addEventListener('input', () => { capEl.textContent = makeCaption(); });
      return h('label.field', h('span', f.label, f.wajib ? h('i.req', ' *') : null), el, extra, f.hint ? h('small.hint', f.hint) : null);
    });
    const collect = () => Object.fromEntries(l.isian.map((f) => [f.k, f.jenis === 'anggota' ? inputs[f.k].value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean) : inputs[f.k].value]));
    const send = async (kirim) => {
      msg.hidden = true;
      if (kirim && !(await L.confirm('Kirim karya?', 'Pastikan postingan Instagram sudah publik dan kolaboratornya sudah ditambahkan. Setelah dikirim Anda masih bisa memperbaiki selama pengumpulan dibuka dan panitia belum memutuskan.', { ok: 'Kirim karya' }))) return;
      try {
        const r = await api('POST', '/api/pk/karya', { lomba: l.slug, kategori: kat, data: collect(), kirim });
        k = r.karya; const i = S.karya.findIndex((x) => x.id === k.id); if (i >= 0) S.karya[i] = k; else S.karya.push(k);
        toast(kirim ? 'Karya terkirim. Panitia sudah bisa melihat dan memantau like-nya.' : 'Draf tersimpan', 'ok', 5000); paint();
      } catch (e) { if (e.status === 401) location.href = '/'; msg.textContent = e.message; msg.hidden = false; msg.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
    };
    const btns = h('div.kf-btns', h('button.btn', { type: 'button', onclick: () => send(false) }, 'Simpan draf'), h('button.btn.btn-primary', { type: 'button', onclick: () => send(true) }, k && k.status !== 'draf' ? 'Kirim ulang perubahan' : 'Kirim karya'));
    const paint = () => {
      const st = k?.status || null; const lk = locked();
      fill(statusEl, st ? h('span.chip.chip-' + ST[st][1], ST[st][0]) : h('span.chip.chip-abu', 'Belum diisi'), k?.dikirim ? h('small.muted', ` dikirim ${L.fmtJam(k.dikirim)} WITA`) : null);
      fill(noteEl, k?.catatan ? h('div.pt-note', h('b', 'Catatan panitia'), h('p', k.catatan)) : null);
      const m = lc().cfg?.min_like;
      if (l.engagement && k?.ig && k.status !== 'draf') {
        const ok = m && (k.likes ?? 0) >= m;
        fill(likeEl, h('div.like-big', h('b' + (ok ? '.ok' : ''), nf(k.likes)), h('span', 'like')),
          h('div', m ? h('div.mini' + (ok ? '.ok' : ''), h('i', { style: { width: Math.min(100, ((k.likes ?? 0) / m) * 100) + '%' } })) : null,
            h('small', k.likes == null ? 'Panitia sedang membaca jumlah like. Ini diperbarui otomatis.' : (m ? (ok ? `✓ Sudah memenuhi syarat ${nf(m)} like. ` : `Kurang ${nf(m - k.likes)} like dari syarat ${nf(m)}. `) : '') + `Diperbarui ${L.relatif(now() - (k.likes_at || now()))} lalu.`)));
      } else fill(likeEl, l.engagement && m ? h('p.small.muted', `Syarat minimal ${nf(m)} like. Jumlah like akan tampil di sini setelah karya dikirim.`) : null);
      Object.values(inputs).forEach((el) => { el.disabled = lk; }); btns.hidden = lk;
    };
    const el = h('section.pt-card.kf',
      h('div.kf-head', h('h3', l.kategori.length > 1 ? `Kategori ${KAT[kat]}` : 'Karya pangkalan'), statusEl), noteEl, likeEl,
      h('form', { onsubmit: (e) => e.preventDefault(), autocomplete: 'off' }, fields, msg, btns),
      l.kolaborator ? h('details.kf-help', h('summary', 'Bantuan unggah Instagram: kolaborator, tagar & caption'),
        h('p.small', 'Tambahkan sebagai kolaborator: ', l.kolaborator.map((x) => h('button.chip.chip-nila.chip-btn', { type: 'button', onclick: () => salin(x) }, x + ' ⧉'))),
        h('p.small', 'Contoh caption (sesuaikan lalu salin):'), capEl, h('button.btn.btn-sm', { type: 'button', onclick: () => salin(makeCaption()) }, 'Salin caption'),
        l.captionLarang ? h('p.alert.small', l.captionLarang) : null) : null);
    capEl.textContent = makeCaption();
    forms.set(key, { el, paint, refresh: (nk) => { k = nk; paint(); } }); paint();
    return el;
  }


  // ---------- Berkas pendaftaran (satu set per pangkalan, berlaku untuk semua cabang) ----------
  const BST = { menunggu: ['Menunggu diperiksa', 'nila'], sesuai: ['Sesuai ✓', 'hijau'], revisi: ['Perlu diperbaiki', 'emas'] };
  const ukuran = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  const ADM_ST = {
    lengkap: ['Anda sudah TERDAFTAR sebagai peserta LKPT 2026. Semua berkas wajib dinyatakan sesuai oleh panitia.', 'ok'],
    diperiksa: ['Semua berkas wajib sudah diunggah dan sedang diperiksa panitia. Status terdaftar keluar setelah semuanya dinyatakan sesuai.', 'soon'],
    revisi: ['Ada berkas yang perlu diperbaiki. Baca catatan panitia, lalu unggah ulang berkas tersebut.', 'bad'],
    sebagian: ['Berkas pendaftaran belum lengkap. Lengkapi semua berkas wajib agar terdaftar sebagai peserta.', 'soon'],
    kosong: ['Belum ada berkas yang diunggah. Unggah kelengkapan berkas dari juklak agar terdaftar sebagai peserta.', 'soon'] };
  const ADM_CHIP = { lengkap: ['Terdaftar ✓', 'hijau'], diperiksa: ['Menunggu verifikasi', 'nila'], revisi: ['Perlu perbaikan', 'merah'], sebagian: ['Berkas belum lengkap', 'emas'], kosong: ['Belum unggah berkas', 'emas'] };
  const admChip = () => { const c = ADM_CHIP[S.adm.status]; return h('span.chip.chip-' + c[1], c[0]); };
  function alurPane() {
    const box = h('section.pt-card.daftar-alur');
    const draw = () => {
      const r = S.adm; const st = r.status;
      const step = (ok, judul, ket) => h('li.dalur-step' + (ok === true ? '.ok' : ok === 'now' ? '.now' : ok === 'bad' ? '.bad' : ''), h('span.dalur-dot', ok === true ? '✓' : ok === 'bad' ? '!' : ''), h('div', h('b', judul), ket ? h('small', ket) : null));
      fill(box, h('div.kf-head', h('h3', 'Alur pendaftaran'), admChip()),
        h('ol.dalur',
          step(true, 'Isi Google Form penjaringan awal'),
          step(true, 'Bergabung di grup WhatsApp calon peserta', 'Juklak & juknis dibagikan di grup; unduh kelengkapan berkas dari juklak.'),
          step(true, 'Pembayaran & kirim bukti ke narahubung', 'Narahubung memberikan kode akses.'),
          step(true, 'Masuk ke web dengan kode akses', `${S.pangkalan.kode} · ${S.pangkalan.nama}`),
          step(r.ada === r.wajib ? true : 'now', 'Unggah kelengkapan berkas (satu kali untuk semua cabang)', `${r.ada}/${r.wajib} berkas wajib sudah diunggah`),
          step(st === 'lengkap' ? true : st === 'revisi' ? 'bad' : st === 'diperiksa' ? 'now' : false, 'Pemeriksaan berkas oleh panitia', st === 'revisi' ? 'Ada berkas yang dikembalikan untuk diperbaiki.' : `${r.sesuai}/${r.wajib} berkas wajib dinyatakan sesuai`),
          step(st === 'lengkap' ? true : false, 'Terdaftar sebagai peserta', st === 'lengkap' ? 'Selamat! Pangkalan Anda resmi terdaftar.' : null)));
    };
    live.push(draw); draw();
    return box;
  }
  function admPane() {
    const box = h('section.pt-card.adm'); let busy = false;
    const segarkan = (j) => { S.berkas = j.berkas; if (j.adm) S.adm = j.adm; live.forEach((fn) => fn()); };
    const unggah = async (b, file, tombol) => {
      if (!file) return;
      if (file.size > S.berkasInfo.maks) return toast(`Ukuran berkas ${ukuran(file.size)} melebihi batas ${ukuran(S.berkasInfo.maks)}.`, 'err', 6000);
      busy = true; tombol.disabled = true; const lama = tombol.textContent; tombol.textContent = 'Mengunggah…';
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 120000);
      try {
        const res = await fetch(`/api/pk/berkas?jenis=${encodeURIComponent(b.k)}&nama=${encodeURIComponent(file.name)}`, { method: 'POST', credentials: 'same-origin', signal: ctl.signal, headers: { 'Content-Type': 'application/octet-stream' }, body: file });
        const j = await res.json().catch(() => ({}));
        if (res.status === 401) { location.href = '/'; return; }
        if (!res.ok) throw new Error(j.error || `Galat ${res.status}`);
        busy = false; segarkan(j); toast(`${b.nama} terunggah`, 'ok');
      } catch (e) { toast(e.name === 'AbortError' ? 'Unggahan terlalu lama, periksa koneksi lalu coba lagi.' : e.message, 'err', 7000); }
      finally { clearTimeout(timer); busy = false; tombol.disabled = false; tombol.textContent = lama; draw(); }
    };
    const hapus = async (b, f) => {
      if (!(await L.confirm('Hapus berkas?', `${b.nama}: ${f.nama_asli} akan dihapus.`, { cls: 'btn-danger', ok: 'Hapus' }))) return;
      try { segarkan(await api('DELETE', '/api/pk/berkas/' + f.id)); } catch (e) { toast(e.message, 'err'); }
    };
    function draw() {
      const mine = new Map(S.berkas.map((x) => [x.jenis, x])); const r = S.adm;
      const items = S.berkasJenis.map((b) => {
        const f = mine.get(b.k); const inp = h('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/*', hidden: true });
        const pilih = h('button.btn.btn-sm' + (f ? '' : '.btn-primary'), { type: 'button', disabled: f?.status === 'sesuai', onclick: () => inp.click() }, f ? 'Ganti berkas' : 'Pilih berkas');
        inp.addEventListener('change', () => { const x = inp.files[0]; inp.value = ''; unggah(b, x, pilih); });
        return h('div.adm-item' + (f ? '.ada' : '') + (f?.status === 'revisi' ? '.revisi' : ''), { 'data-jenis': b.k },
          h('div.adm-main', h('div.adm-title', h('b', b.nama), b.wajib ? h('span.chip.chip-merah', 'Wajib') : h('span.chip.chip-abu', 'Opsional'), f ? h('span.chip.chip-' + BST[f.status][1], BST[f.status][0]) : h('span.chip.chip-abu', 'Belum diunggah')),
            h('small.hint', b.petunjuk),
            f ? h('small.adm-file', h('a', { href: `/api/pk/berkas/${f.id}/unduh`, target: '_blank', rel: 'noopener' }, f.nama_asli), ` · ${ukuran(f.ukuran)} · diunggah ${L.fmtJam(f.diunggah)} WITA`) : null,
            f?.status === 'revisi' && f.catatan ? h('div.pt-note', h('b', 'Catatan panitia'), h('p', f.catatan)) : null),
          h('div.adm-act', pilih, inp, f && f.status !== 'sesuai' ? h('button.btn.btn-sm.btn-ghost.danger-text', { type: 'button', onclick: () => hapus(b, f) }, 'Hapus') : null));
      });
      fill(box, h('div.kf-head', h('h3', 'Kelengkapan berkas pendaftaran'), h('span.chip.chip-' + (r.status === 'lengkap' ? 'hijau' : r.status === 'revisi' ? 'merah' : 'nila'), `${r.sesuai}/${r.wajib} wajib sesuai`)),
        h('p.pt-banner.' + ADM_ST[r.status][1], ADM_ST[r.status][0]),
        h('p.small', `Cukup diunggah SATU KALI untuk pangkalan Anda dan berlaku untuk semua cabang yang diikuti (${S.ikut.map((x) => S.lomba.find((l) => l.slug === x)?.singkat || x).join(', ') || '–'}). Format ${S.berkasInfo.format}. Peserta lebih dari satu cukup digabung dalam satu berkas (PDF atau foto).`), items);
    }
    live.push(() => { if (!busy && !$('.modal-wrap')) draw(); });
    draw();
    return box;
  }
  // ---- Berkas babak final (per cabang yang diikuti) ----
  function finalPane() {
    const box = h('section.pt-card.adm'); let busy = false;
    const segarkan = (j) => { S.berkas = j.berkas; if (j.adm) S.adm = j.adm; live.forEach((fn) => fn()); };
    const lewat = () => S.finalTutup && now() > S.finalTutup;
    const unggah = async (b, file, tombol) => {
      if (!file) return;
      if (file.size > b.maks) return toast(`Ukuran berkas ${ukuran(file.size)} melebihi batas ${b.format}.`, 'err', 6000);
      busy = true; tombol.disabled = true; const lama = tombol.textContent; tombol.textContent = 'Mengunggah… 0%';
      try {
        const j = await new Promise((ok, no) => {
          const x = new XMLHttpRequest(); x.open('POST', `/api/pk/berkas?jenis=${encodeURIComponent(b.k)}&nama=${encodeURIComponent(file.name)}`); x.withCredentials = true; x.timeout = 15 * 60000;
          x.setRequestHeader('Content-Type', 'application/octet-stream');
          x.upload.onprogress = (e) => { if (e.lengthComputable) tombol.textContent = `Mengunggah… ${Math.round((e.loaded / e.total) * 100)}%`; };
          x.onload = () => { let r = {}; try { r = JSON.parse(x.responseText); } catch {} if (x.status === 401) { location.href = '/'; return; } x.status < 300 ? ok(r) : no(new Error(r.error || `Galat ${x.status}`)); };
          x.onerror = () => no(new Error('Koneksi terputus. Coba lagi.')); x.ontimeout = () => no(new Error('Unggahan terlalu lama, periksa koneksi lalu coba lagi.'));
          x.send(file);
        });
        busy = false; segarkan(j); toast(`${b.nama} terunggah`, 'ok');
      } catch (e) { toast(e.message, 'err', 7000); }
      finally { busy = false; tombol.disabled = false; tombol.textContent = lama; draw(); }
    };
    const simpanLink = async (b, inp, tombol) => {
      const url = inp.value.trim(); if (!url) return toast('Tempel tautannya dulu.', 'err');
      tombol.disabled = true;
      try { segarkan(await api('POST', '/api/pk/berkas-link?jenis=' + encodeURIComponent(b.k), { url })); toast('Tautan tersimpan', 'ok'); } catch (e) { toast(e.message, 'err', 7000); }
      finally { tombol.disabled = false; draw(); }
    };
    const hapus = async (b, f) => {
      if (!(await L.confirm('Hapus berkas?', `${b.nama} akan dihapus.`, { cls: 'btn-danger', ok: 'Hapus' }))) return;
      try { segarkan(await api('DELETE', '/api/pk/berkas/' + f.id)); } catch (e) { toast(e.message, 'err'); }
    };
    function draw() {
      const mine = new Map(S.berkas.map((x) => [x.jenis, x])); const list = S.berkasFinal || [];
      const unit = new Map(); for (const b of list) { if (b.lama) continue; const g = b.grup || b.k; unit.set(g, (unit.get(g) || false) || mine.has(b.k)); }
      const ada = [...unit.values()].filter(Boolean).length; const total = unit.size; const tutup = lewat();
      const items = list.map((b) => {
        const f = mine.get(b.k); const kunci = f?.status === 'sesuai' || tutup; let act;
        if (b.tipe === 'link') {
          const inp = h('input.input', { type: 'url', inputMode: 'url', placeholder: 'https://www.canva.com/design/…', value: f ? f.nama_asli : '', disabled: kunci, autocomplete: 'off', spellcheck: 'false' });
          const t = h('button.btn.btn-sm' + (f ? '' : '.btn-primary'), { type: 'button', disabled: kunci, onclick: () => simpanLink(b, inp, t) }, f ? 'Perbarui tautan' : 'Simpan tautan');
          act = h('div.adm-act', inp, t);
        } else {
          const inp = h('input', { type: 'file', accept: b.tipe === 'pdf' ? '.pdf,application/pdf' : b.tipe === 'mp3' ? '.mp3,audio/mpeg' : '.mp3,.wav,audio/mpeg,audio/wav,audio/x-wav', hidden: true });
          const pilih = h('button.btn.btn-sm' + (f ? '' : '.btn-primary'), { type: 'button', disabled: kunci, onclick: () => inp.click() }, f ? 'Ganti berkas' : 'Pilih berkas');
          inp.addEventListener('change', () => { const x = inp.files[0]; inp.value = ''; unggah(b, x, pilih); });
          act = h('div.adm-act', pilih, inp, f && !kunci ? h('button.btn.btn-sm.btn-ghost.danger-text', { type: 'button', onclick: () => hapus(b, f) }, 'Hapus') : null);
        }
        const l = S.lomba.find((x) => x.slug === b.lomba);
        return h('div.adm-item' + (f ? '.ada' : '') + (f?.status === 'revisi' ? '.revisi' : ''), { 'data-jenis': b.k },
          h('div.adm-main', h('div.adm-title', h('b', b.nama), h('span.chip.chip-abu', (l?.ikon || '') + ' ' + (l?.singkat || b.lomba)), f ? h('span.chip.chip-' + BST[f.status][1], BST[f.status][0]) : b.lama ? null : b.opsional ? h('span.chip.chip-abu', 'Kirim bila ikut') : h('span.chip.chip-merah', 'Belum dikirim'), b.lama ? h('span.chip.chip-abu', 'Versi lama') : null),
            h('small.hint', b.petunjuk + ' Format: ' + b.format + '.'),
            f ? h('small.adm-file', h('a', { href: b.tipe === 'link' ? f.nama_asli : `/api/pk/berkas/${f.id}/unduh`, target: '_blank', rel: 'noopener' }, b.tipe === 'link' ? 'Buka tautan' : f.nama_asli), b.tipe === 'link' ? '' : ` · ${ukuran(f.ukuran)}`, ` · dikirim ${L.fmtJam(f.diunggah)} WITA`) : null,
            f?.status === 'revisi' && f.catatan ? h('div.pt-note', h('b', 'Catatan panitia'), h('p', f.catatan)) : null),
          act);
      });
      fill(box, h('div.kf-head', h('h3', 'Berkas babak final'), h('span.chip.chip-' + (ada === total ? 'hijau' : 'nila'), `${ada}/${total} terkirim`)),
        h('p.pt-banner.' + (tutup ? 'bad' : 'soon'), tutup ? 'Batas pengiriman berkas babak final sudah lewat. Hubungi panitia bila ada kendala.' : `Kirim berkas di bawah paling lambat ${S.finalTutup ? L.fmtLengkap(S.finalTutup) : 'sebelum babak final'}. Berkas dipakai operator dan dewan juri saat babak final 18–20 Desember 2026 di Benteng Somba Opu.`),
        list.length ? items : h('p.small', 'Pangkalan Anda tidak mengikuti cabang yang memerlukan berkas babak final.'));
    }
    live.push(() => { if (!busy && !$('.modal-wrap')) draw(); });
    draw();
    return box;
  }
  function daftarPane() {
    return h('div', h('div.pt-hero.small', h('span.pt-ic', '📁'), h('div', h('h2.display', 'Pendaftaran'), h('p.muted', 'Unggah kelengkapan berkas dari juklak satu kali. Setelah semua berkas wajib dinyatakan sesuai oleh panitia, pangkalan Anda terdaftar sebagai peserta.'))),
      alurPane(), admPane());
  }
  // pengingat singkat di tiap cabang (berkas tidak lagi diunggah per cabang)
  function admBanner() {
    const el = h('div');
    const draw = () => fill(el, S.adm.status === 'lengkap' ? null : h('p.pt-banner.' + (S.adm.status === 'revisi' ? 'bad' : 'soon'), ADM_CHIP[S.adm.status][0] + '. Berkas pendaftaran diunggah satu kali di tab ', h('a', { href: '#c=daftar', onclick: (e) => { e.preventDefault(); show('daftar'); } }, 'Pendaftaran'), ` (${S.adm.ada}/${S.adm.wajib} berkas wajib).`));
    live.push(draw); draw(); return el;
  }

  // ---------- Lantara (CBT) ----------
  function lantaraPane(l) {
    const box = h('div'); let info = S.lantara;
    const draw = () => {
      info = S.lantara; const m = info; const t = now();
      const FZ = { 'belum-dijadwalkan': 'Jadwal belum ditetapkan panitia', 'belum-buka': 'Menunggu ruang tunggu dibuka', lobi: 'Ruang tunggu sudah dibuka', berlangsung: 'Ujian sedang berlangsung', ditutup: 'Ujian sudah ditutup' };
      const rows = m.peserta; const salahJml = rows.length < m.min || rows.length > m.maks;
      const tbody = h('tbody', rows.map((r, i) => h('tr', h('td', i + 1), h('td', h('b', r.nama)), h('td.mono', r.kode), h('td.mono', r.pin),
        h('td', h('span.chip.chip-' + ({ selesai: 'hijau', mengerjakan: 'jingga', terjawab: 'emas', terputus: 'emas', ruang: 'nila', tidak: 'merah' }[r.st.k] || 'abu'), { title: r.st.d }, r.st.l)),
        h('td.act', m.bolehTambah ? h('button.btn.btn-sm.btn-ghost', { onclick: () => ubah(r) }, 'Ubah') : null, m.bolehTambah && r.st.k === 'belum' ? h('button.btn.btn-sm.btn-ghost.danger-text', { onclick: () => hapus(r) }, 'Hapus') : null))));
      const names = h('textarea.textarea', { rows: 3, placeholder: 'Satu nama per baris' });
      const teksKartu = rows.map((r) => `${r.nama}\nKode: ${r.kode}  PIN: ${r.pin}`).join('\n\n');
      fill(box,
        h('p.pt-banner.' + (m.fase === 'berlangsung' ? 'ok' : m.fase === 'ditutup' ? 'bad' : 'soon'), FZ[m.fase] + (m.mulai ? ` · ${L.fmtLengkap(m.mulai)} · ${Math.round(m.durasi)} menit · ${m.jumlahSoal} soal` : '') + (m.mode === 'simulasi' ? ' · MODE SIMULASI' : '')),
        h('p.small', 'Bagikan kode & PIN kepada masing-masing peserta (juga tercetak di kartu dari panitia). Peserta masuk lewat halaman utama portal ini. Status di bawah diperbarui otomatis.'),
        salahJml ? h('p.alert', `Jumlah utusan ${rows.length} orang. Juknis meminta ${m.min}–${m.maks} orang Penegak.`) : h('p.pt-banner.ok', `Jumlah utusan ${rows.length} orang. Sudah sesuai ketentuan (${m.min}–${m.maks}).`),
        h('div.table-wrap', h('table.tbl', h('thead', h('tr', h('th', '#'), h('th', 'Nama peserta'), h('th', 'Kode'), h('th', 'PIN'), h('th', 'Status'), h('th', ''))), tbody)),
        rows.length ? h('div.row-gap', h('button.btn.btn-sm', { onclick: () => salin(`Akun Laga Nalar Lantara — ${S.pangkalan.nama}\nMasuk di ${location.origin}\n\n${teksKartu}`) }, 'Salin semua kode & PIN')) : null,
        m.bolehTambah ? h('div.add-ps', names, h('button.btn.btn-sm.btn-primary', { onclick: async () => { try { S = await api('POST', '/api/pk/peserta', { nama: names.value }); names.value = ''; toast('Peserta ditambahkan', 'ok'); draw(); } catch (e) { toast(e.message, 'err'); } } }, 'Tambah peserta')) : h('p.hint', 'Penambahan atau penghapusan peserta dikunci setelah ruang tunggu dibuka. Hubungi panitia bila perlu perubahan.'));
    };
    const ubah = (r) => { const n = h('input.input', { value: r.nama }); modal({ title: 'Ubah nama peserta', body: n, actions: [{ label: 'Batal', cls: 'btn-ghost' }, { label: 'Simpan', cls: 'btn-primary', onClick: async () => { try { S = await api('PUT', '/api/pk/peserta/' + r.id, { nama: n.value }); draw(); } catch (e) { toast(e.message, 'err'); return false; } } }] }); };
    const hapus = async (r) => { if (!(await L.confirm('Hapus peserta?', `${r.nama} (${r.kode}) dihapus dari daftar.`, { cls: 'btn-danger', ok: 'Hapus' }))) return; try { S = await api('DELETE', '/api/pk/peserta/' + r.id); draw(); } catch (e) { toast(e.message, 'err'); } };
    live.push(() => { if (!$('.modal-wrap') && !document.activeElement?.matches?.('textarea,input')) draw(); });
    draw();
    return h('div', h('div.pt-hero.small', h('span.pt-ic', l.ikon), h('div', h('h2.display', l.nama), h('p.muted', l.ringkas), h('a.small', { href: '/lomba?c=lantara' }, 'Baca ketentuan lengkap'))), admBanner(), box);
  }

  function lockedPane(l) {
    return h('div.pt-lock', h('span.pt-lock-ic', '🔒'), h('h2.display', `${l.nama} terkunci`), h('p', 'Pangkalan Anda tidak terdaftar pada cabang ini, jadi formulirnya tidak dibuka. Jika seharusnya ikut, hubungi panitia agar cabang ini diaktifkan.'),
      S.kontakPanitia ? h('p.small', 'Kontak: ', S.kontakPanitia) : null, h('a.btn', { href: '/lomba?c=' + l.slug }, 'Baca ketentuan cabang ini'));
  }
  function karyaPane(l) {
    return h('div', h('div.pt-hero.small', h('span.pt-ic', l.ikon), h('div', h('h2.display', l.nama), h('p.muted', l.ringkas), h('div.chips', h('span.chip.chip-nila', l.peserta), l.cfg?.min_like ? h('span.chip.chip-emas', `minimal ${l.cfg.min_like} like`) : null), h('a.small', { href: '/lomba?c=' + l.slug }, 'Baca ketentuan lengkap'))),
      admBanner(), bannerJ(l), l.kategori.map((kat) => karyaForm(l, kat)));
  }

  function render() {
    const ikut = new Set(S.ikut); $('#who').hidden = false; $('#whoName').textContent = S.pangkalan.nama + ' · ' + S.pangkalan.kode;
    const a = $('#announce'); a.hidden = !S.pengumuman; a.textContent = S.pengumuman || '';
    const first = S.adm.status === 'lengkap' ? (S.lomba.find((l) => ikut.has(l.slug))?.slug || 'daftar') : 'daftar';
    const want = new URLSearchParams(location.hash.slice(1)).get('c'); const firstF = (S.berkasFinal || []).length && S.finalTutup && now() < S.finalTutup ? 'final' : first; cur = want === 'daftar' || (want === 'final' && (S.berkasFinal || []).length) || S.lomba.some((l) => l.slug === want) ? want : firstF;
    forms.clear(); live.length = 0; tabEls = {}; panes = {};
    const chipEl = h('span'); live.push(() => fill(chipEl, admChip()));
    tabEls.daftar = h('button.pt-tab.pt-tab-daftar', { type: 'button', role: 'tab', onclick: () => show('daftar') }, h('span', '📁'), ' Pendaftaran');
    const adaFinal = (S.berkasFinal || []).length > 0;
    if (adaFinal) { tabEls.final = h('button.pt-tab.pt-tab-daftar', { type: 'button', role: 'tab', onclick: () => show('final') }, h('span', '🏁'), ' Berkas Final'); panes.final = h('div.pt-pane', { role: 'tabpanel' }, h('div.pt-hero.small', h('span.pt-ic', '🏁'), h('div', h('h2.display', 'Babak Final'), h('p.muted', 'Kirim proposal, audio, slide, dan tautan yang diminta Reka Kerja untuk babak final. Panitia memeriksa setiap berkas; status tampil di sini.'))), finalPane()); }
    const tabs = h('nav.pt-tabs', { role: 'tablist' }, adaFinal ? tabEls.final : null, tabEls.daftar, S.lomba.map((l) => (tabEls[l.slug] = h('button.pt-tab' + (ikut.has(l.slug) ? '' : '.locked'), { type: 'button', role: 'tab', onclick: () => show(l.slug) }, h('span', l.ikon), ' ' + l.singkat, ikut.has(l.slug) ? null : h('small', ' 🔒')))));
    panes.daftar = h('div.pt-pane', { role: 'tabpanel' }, daftarPane());
    const panesEl = h('div', panes.final || null, panes.daftar, S.lomba.map((l) => (panes[l.slug] = h('div.pt-pane', { role: 'tabpanel' }, !ikut.has(l.slug) ? lockedPane(l) : l.cbt ? lantaraPane(l) : karyaPane(l)))));
    fill(app, h('div.pt-welcome', h('p.eyebrow', 'Selamat datang, Pembina'), h('h1.display', S.pangkalan.nama), h('p.muted', `Mengikuti ${S.ikut.length} dari ${S.lomba.length} cabang lomba. Status pendaftaran: `, chipEl)), tabs, panesEl);
    fill(chipEl, admChip());
    show(cur);
  }
  function show(slug) { cur = slug; history.replaceState(null, '', '#c=' + slug); for (const key of Object.keys(panes)) { panes[key].hidden = key !== slug; tabEls[key].classList.toggle('on', key === slug); tabEls[key].setAttribute('aria-selected', String(key === slug)); } window.scrollTo({ top: 0 }); }

  // pembaruan berkala (like, status, catatan panitia, jadwal) tanpa menimpa ketikan
  async function poll() {
    if (document.hidden || !S) return;
    try {
      const n = await api('GET', '/api/pk/saya'); S.karya = n.karya; S.lantara = n.lantara; S.lomba = n.lomba; S.berkas = n.berkas; S.berkasJenis = n.berkasJenis; S.berkasFinal = n.berkasFinal; S.finalTutup = n.finalTutup; S.adm = n.adm; S.ikut = n.ikut; S.pengumuman = n.pengumuman;
      for (const [key, f] of forms) { const [slug, kat] = key.split(':'); const l = S.lomba.find((x) => x.slug === slug); f.refresh(S.karya.find((x) => x.lomba === slug && x.kategori === kat) || null); void l; }
      live.forEach((fn) => fn());
    } catch (e) { if (e.status === 401) location.href = '/'; }
  }

  $('#out').addEventListener('click', async () => { await api('POST', '/api/keluar', {}).catch(() => {}); location.href = '/'; });
  (async function boot() {
    try { S = await api('GET', '/api/pk/saya'); }
    catch (e) { if (e.status === 401) { location.href = '/'; return; } fill(app, h('div.empty', h('p', 'Gagal memuat: ' + e.message), h('button.btn', { onclick: () => location.reload() }, 'Coba lagi'))); return; }
    render(); setInterval(poll, 12000); document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });
  })();
})();
