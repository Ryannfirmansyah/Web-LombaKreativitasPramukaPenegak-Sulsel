// Konsol operator Gelanggang Nalar (babak final offline)
(function () {
  'use strict';
  const { h, $, api, toast, modal, fill, now } = L;
  const A = window.ADM;

  A.views.final = async (el) => {
    let D = await api('GET', '/api/panitia/final');
    let tab = sessionStorage.getItem('lnl:ftab') || 'konsol';
    let babak = sessionStorage.getItem('lnl:fbabak') || '1';
    const body = h('div');
    const send = async (a) => { try { D = await api('POST', '/api/panitia/final/aksi', a); draw(); } catch (e) { A.err(e); } };
    const tim = () => D.state.tim;
    const nama = (id) => tim().find((t) => t.id === id)?.nama || '—';
    const tot = (id) => D.totals[id]?.total ?? 0;

    function draw() {
      fill(body, tab === 'konsol' ? konsol() : tab === 'tim' ? timView() : kontenView());
      el.querySelectorAll('.ftab').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    }

    // ---------- KONSOL ----------
    let timerEl = null;
    function konsol() {
      if (!tim().length) return h('div.empty', h('p', 'Belum ada tim final.'), h('button.btn.btn-primary', { onclick: () => { tab = 'tim'; draw(); } }, 'Atur tim'));
      const st = D.state;
      const score = h('div.fscore', tim().map((t) => h('div.fteam', h('b.fteam-n', t.nama), h('span.fteam-t.num', tot(t.id)),
        h('small.num', `B1 ${D.totals[t.id].b1} · B2 ${D.totals[t.id].b2} · B3 ${D.totals[t.id].b3}`),
        h('button.btn.btn-sm.btn-ghost', { onclick: () => manual(t) }, 'Koreksi'))));
      const views = [['skor', 'Papan skor'], ['estafet', 'Babak 1'], ['pandora', 'Babak 2'], ['lelang', 'Babak 3']];
      const layar = h('div.seg', h('span.small.muted', 'Layar menampilkan:'), views.map(([v, l]) => h('button' + (st.tampil === v ? '.on' : ''), { type: 'button', onclick: () => send({ type: 'tampil', v }) }, l)));
      const tabs = h('div.tabs', [['1', 'Babak 1 · Estafet'], ['2', 'Babak 2 · Kotak Pandora'], ['3', 'Babak 3 · Lelang Poin']].map(([b, l]) => h('button.tab' + (babak === b ? '.on' : ''), { type: 'button', onclick: () => { babak = b; sessionStorage.setItem('lnl:fbabak', b); send({ type: 'tampil', v: ['estafet', 'pandora', 'lelang'][b - 1] }); } }, l)));
      const riw = h('div.riwayat', h('div.riw-head', h('p.label', 'Riwayat poin'), h('button.btn.btn-sm', { onclick: async () => { const r = st.riwayat[st.riwayat.length - 1]; if (!r) return; if (await L.confirm('Batalkan poin terakhir?', `${nama(r.tim)} ${r.d > 0 ? '+' : ''}${r.d} — ${r.ket}`)) send({ type: 'undo' }); } }, 'Batalkan terakhir')),
        h('ol', [...st.riwayat].reverse().slice(0, 14).map((r) => h('li', h('b.num' + (r.d < 0 ? '.neg' : ''), (r.d > 0 ? '+' : '') + r.d), ' ', h('span', nama(r.tim)), h('small.muted', ' · ' + r.ket)))));
      return h('div.fkonsol', h('div.fk-top', score, layar), tabs, h('div.fk-grid', h('div.fk-main', babak === '1' ? b1() : babak === '2' ? b2() : b3()), riw));
    }

    function manual(t) {
      const d = h('input.input', { type: 'number', value: 10 }); const b = h('select.select', [0, 1, 2, 3].map((x) => h('option', { value: x }, x ? 'Babak ' + x : 'Lainnya'))); const k = h('input.input', { value: 'Koreksi juri' });
      modal({ title: `Koreksi poin · ${t.nama}`, body: h('div', h('div.row2', A.fld('Poin (+/−)', d), A.fld('Babak', b)), A.fld('Keterangan', k)), actions: [{ label: 'Batal', cls: 'btn-ghost' }, { label: 'Terapkan', cls: 'btn-primary', onClick: () => send({ type: 'skor:manual', tim: t.id, d: Number(d.value), b: Number(b.value), ket: k.value }) }] });
    }

    const timBtns = (cur, type, exclude = []) => h('div.timbtns', tim().map((t) => h('button.btn.btn-sm' + (cur === t.id ? '.btn-dark' : ''), { type: 'button', disabled: exclude.includes(t.id), onclick: () => send({ type, tim: t.id }) }, t.nama)));

    // Babak 1
    function b1() {
      const e = D.state.estafet; const k = D.konten.estafet; const q = k[e.idx] || {};
      timerEl = h('div.ftimer.mono');
      const dur = h('input.input', { type: 'number', value: e.durasi, min: 10, max: 600, style: { width: '90px' }, onchange: () => send({ type: 'e:durasi', v: Number(dur.value) }) });
      const benar = e.jawab.filter((x) => x.ok).length, pass = e.jawab.length - benar;
      return h('section.panel.card-pad.fb',
        h('p.label', 'Tim yang bermain'), timBtns(e.tim, 'e:tim'),
        h('div.fb-row', timerEl,
          h('div.fb-ctl', h('label.small', 'Durasi (detik) ', dur),
            h('div.row-gap', e.berjalan ? h('button.btn.btn-gold', { onclick: () => send({ type: 'e:jeda' }) }, 'Jeda', h('span.kbd', 'Spasi')) : h('button.btn.btn-primary', { disabled: !e.tim, onclick: () => send({ type: 'e:mulai' }) }, 'Mulai', h('span.kbd', 'Spasi')),
              h('button.btn', { onclick: () => send({ type: 'e:ulang' }) }, 'Ulang')))),
        h('div.hostcard', h('div.hc-meta', h('span.chip.chip-nila', `Soal ${e.idx + 1} / ${k.length}`), h('span.small.muted', 'Dibacakan host — tidak tampil di layar'),
          h('span.hc-nav', h('button.btn.btn-sm.btn-ghost', { onclick: () => send({ type: 'e:soal', v: e.idx - 1 }) }, '←'), h('button.btn.btn-sm.btn-ghost', { onclick: () => send({ type: 'e:soal', v: e.idx + 1 }) }, '→'))),
          h('p.hc-q', q.q || 'Isi daftar soal estafet di tab Konten.'), h('p.hc-a', 'Jawaban: ', h('b', q.a || '—'))),
        h('div.bigbtns', h('button.btn.btn-ok.btn-lg', { disabled: !e.tim, onclick: () => send({ type: 'e:benar' }) }, 'BENAR +10', h('span.kbd', 'B')), h('button.btn.btn-lg', { disabled: !e.tim, onclick: () => send({ type: 'e:pass' }) }, 'PASS / LEWAT', h('span.kbd', 'P'))),
        h('p.small.muted', `Tim ini: ${benar} benar · ${pass} pass. Poin hanya dihitung saat waktu berjalan; ketika waktu habis tombol tidak menambah poin.`));
    }

    // Babak 2
    function b2() {
      const p = D.state.pandora; const k = D.konten.pandora; const a = p.aktif; const POIN = [100, 75, 50, 25];
      const grid = h('div.kotak-grid', k.map((x, i) => {
        const s = p.kotak[i] || {};
        return h('button.kotak' + (s.selesai ? '.done' : s.buka ? '.open' : ''), { type: 'button', disabled: !!a || s.selesai, onclick: () => send({ type: 'p:pilih', i }) },
          h('b', i + 1), h('small', s.buka ? x.topik : 'tertutup'), s.selesai ? h('small', s.oleh ? `${nama(s.oleh)} +${s.poin}` : 'tanpa pemenang') : null);
      }));
      const out = [h('p.label', 'Giliran memilih kotak'), timBtns(p.giliran, 'p:giliran'), h('p.label', 'Kotak rahasia'), grid];
      if (a) {
        const box = k[a.i];
        out.push(h('div.hostcard.pandora-act',
          h('div.hc-meta', h('span.chip.chip-jingga', `Kotak ${a.i + 1} · ${box.topik}`), h('span.small', `Poin saat ini: `, h('b', a.tuntas ? '—' : POIN[a.clue - 1]))),
          h('ol.clues', box.clues.map((c, i) => h('li' + (i < a.clue ? '.on' : ''), c || h('i.muted', '(kosong)')))),
          h('p.hc-a', 'Jawaban: ', h('b', box.a)),
          a.tuntas ? null : h('div.row-gap', h('button.btn', { disabled: a.clue >= 4, onclick: () => send({ type: 'p:clue' }) }, `Buka clue ${Math.min(4, a.clue + 1)}`)),
          a.tuntas ? null : h('p.label', 'Tim yang menjawab'), a.tuntas ? null : timBtns(a.tim, 'p:penjawab', a.gugur),
          a.gugur.length ? h('p.small.muted', 'Gugur di soal ini: ' + a.gugur.map(nama).join(', ')) : null,
          a.tuntas ? null : h('div.bigbtns', h('button.btn.btn-ok.btn-lg', { disabled: !a.tim, onclick: () => send({ type: 'p:benar' }) }, `BENAR +${POIN[a.clue - 1]}`), h('button.btn.btn-danger.btn-lg', { disabled: !a.tim, onclick: () => send({ type: 'p:salah' }) }, 'SALAH −50')),
          h('div.row-gap', a.tuntas ? null : h('button.btn.btn-sm', { onclick: () => send({ type: 'p:ungkap' }) }, 'Ungkap jawaban (tanpa pemenang)'), h('button.btn.btn-sm.btn-dark', { onclick: () => send({ type: 'p:tutup' }) }, 'Tutup kotak & kembali ke papan'))));
      }
      return h('section.panel.card-pad.fb', out);
    }

    // Babak 3
    function b3() {
      const l = D.state.lelang; const k = D.konten.lelang;
      const cats = h('div.kat-list', k.map((x, i) => h('button.btn.btn-sm' + (l.idx === i ? '.btn-dark' : ''), { type: 'button', onclick: async () => { if (l.tahap === 'jawab' && !(await L.confirm('Pindah kategori?', 'Lelang yang sedang berjalan belum selesai.'))) return; send({ type: 'l:kategori', i }); } }, (l.selesai.includes(i) ? '✓ ' : '') + x.kategori)));
      const out = [h('p.label', 'Kategori lelang'), cats];
      if (l.idx !== null && k[l.idx]) {
        const c = k[l.idx];
        if (l.tahap === 'tawar') {
          out.push(h('div.hostcard', h('div.hc-meta', h('span.chip.chip-jingga', c.kategori), h('span.small.muted', 'Tim menulis taruhan di papan kecil lalu diangkat serentak. Masukkan angkanya di sini.')),
            h('div.bids', tim().map((t) => { const i = h('input.input', { type: 'number', min: 0, max: Math.max(0, tot(t.id)), value: l.tawar[t.id] ?? '', placeholder: '0', onchange: () => send({ type: 'l:tawar', tim: t.id, v: Number(i.value) }) }); return h('label.bid', h('b', t.nama), h('small', `poin: ${tot(t.id)} (maks all-in ${Math.max(0, tot(t.id))})`), i); })),
            h('button.btn.btn-primary', { onclick: () => send({ type: 'l:ungkap' }) }, 'Ungkap tawaran di layar')));
        } else {
          const cur = l.urutan[l.penjawab];
          out.push(h('div.hostcard', h('div.hc-meta', h('span.chip.chip-jingga', c.kategori), l.tahap === 'selesai' ? h('span.chip.chip-hijau', 'Selesai') : null),
            h('ol.bidorder', l.urutan.map((id, i) => h('li' + (id === cur && l.tahap === 'jawab' ? '.cur' : i < l.penjawab ? '.out' : ''), h('b', nama(id)), h('span.num', l.tawar[id])))),
            h('p.hc-q', c.q), h('p.hc-a', 'Jawaban: ', h('b', c.a)),
            l.tahap === 'jawab' ? h('div.row-gap', h('button.btn.btn-sm', { disabled: l.soalTampil, onclick: () => send({ type: 'l:soal' }) }, l.soalTampil ? 'Soal tampil di layar' : 'Tampilkan soal di layar')) : null,
            l.tahap === 'jawab' && cur ? h('div.bigbtns', h('button.btn.btn-ok.btn-lg', { onclick: () => send({ type: 'l:benar' }) }, `BENAR +${l.tawar[cur]}`), h('button.btn.btn-danger.btn-lg', { onclick: () => send({ type: 'l:salah' }) }, `SALAH −${l.tawar[cur]}`)) : null,
            l.tahap === 'jawab' ? h('button.btn.btn-sm.btn-ghost', { onclick: () => send({ type: 'l:ungkapJawaban' }) }, 'Akhiri & ungkap jawaban') : null));
        }
      }
      out.push(h('p.small.muted', 'Taruhan maksimal = total poin tim saat itu (all-in). Tawaran sama: tim dengan poin lebih kecil menjawab lebih dulu. Jawaban salah mengurangi poin sebesar taruhan dan soal dilempar ke penawar berikutnya.'));
      return h('section.panel.card-pad.fb', out);
    }

    // ---------- TIM ----------
    function timView() {
      const rows = [...tim()];
      while (rows.length < 5) rows.push({ id: '', nama: '', anggota: ['', '', ''] });
      const inputs = rows.map((t) => ({ id: t.id, nama: h('input.input', { value: t.nama, placeholder: 'Nama pangkalan' }), ang: [0, 1, 2].map((i) => h('input.input', { value: t.anggota?.[i] || '', placeholder: `Anggota ${i + 1}` })) }));
      return h('section.panel.card-pad',
        h('div.row-gap', h('button.btn.btn-sm', { onclick: async () => { try { D = await api('POST', '/api/panitia/final/tim-dari-rekap', {}); toast('Tim diambil dari rekap penyisihan', 'ok'); draw(); } catch (e) { A.err(e); } } }, 'Ambil finalis dari rekap')),
        h('div.timtable', inputs.map((x, i) => h('div.timrow', h('span.timno', i + 1), x.nama, ...x.ang))),
        h('div.row-gap', h('button.btn.btn-primary', { onclick: () => send({ type: 'tim:set', tim: inputs.filter((x) => x.nama.value.trim()).map((x) => ({ id: x.id || undefined, nama: x.nama.value.trim(), anggota: x.ang.map((a) => a.value.trim()) })) }).then(() => toast('Tim tersimpan', 'ok')) }, 'Simpan tim'),
          h('button.btn.btn-ghost.danger-text', { onclick: async () => { if (await L.confirm('Reset seluruh skor final?', 'Riwayat poin, status kotak, dan lelang dikosongkan. Daftar tim tetap.', { cls: 'btn-danger', ok: 'Reset' })) send({ type: 'reset' }); } }, 'Reset skor final')),
        h('p.hint', 'Nilai online hangus di final (Zero-Based Scoring) — semua tim mulai dari 0.'));
    }

    // ---------- KONTEN ----------
    function kontenView() {
      const K = structuredClone(D.konten);
      const est = h('textarea.textarea', { rows: 10 }, K.estafet.map((x) => `${x.q} | ${x.a}`).join('\n'));
      const pbox = h('div.pbox-list');
      const drawP = () => fill(pbox, K.pandora.map((x, i) => h('div.pbox', h('div.pbox-h', h('b', `Kotak ${i + 1}`), h('button.btn.btn-sm.btn-ghost', { onclick: () => { K.pandora.splice(i, 1); drawP(); } }, 'Hapus')),
        h('div.row2', A.fld('Topik (tampil saat kotak dibuka)', h('input.input', { value: x.topik, oninput: (e) => (x.topik = e.target.value) })), A.fld('Jawaban', h('input.input', { value: x.a, oninput: (e) => (x.a = e.target.value) }))),
        h('div.row2', [0, 1, 2, 3].map((j) => A.fld(`Clue ${j + 1} (${[100, 75, 50, 25][j]} poin)`, h('input.input', { value: x.clues[j] || '', oninput: (e) => (x.clues[j] = e.target.value) }))))))
        .concat(h('button.btn.btn-sm', { onclick: () => { K.pandora.push({ topik: '', clues: ['', '', '', ''], a: '' }); drawP(); } }, '+ Kotak')));
      const lbox = h('div.pbox-list');
      const drawL = () => fill(lbox, K.lelang.map((x, i) => h('div.pbox', h('div.pbox-h', h('b', `Kategori ${i + 1}`), h('button.btn.btn-sm.btn-ghost', { onclick: () => { K.lelang.splice(i, 1); drawL(); } }, 'Hapus')),
        A.fld('Nama kategori (dibacakan host)', h('input.input', { value: x.kategori, oninput: (e) => (x.kategori = e.target.value) })),
        A.fld('Soal', h('textarea.textarea', { rows: 2, oninput: (e) => (x.q = e.target.value) }, x.q)), A.fld('Jawaban', h('input.input', { value: x.a, oninput: (e) => (x.a = e.target.value) }))))
        .concat(h('button.btn.btn-sm', { onclick: () => { K.lelang.push({ kategori: '', q: '', a: '' }); drawL(); } }, '+ Kategori')));
      drawP(); drawL();
      const save = async () => {
        K.estafet = est.value.split(/\r?\n/).map((l) => l.split('|')).filter((p) => p[0].trim()).map((p) => ({ q: p[0].trim(), a: (p.slice(1).join('|') || '').trim() }));
        try { D = await api('PUT', '/api/panitia/final/konten', K); toast('Konten final tersimpan', 'ok'); } catch (e) { A.err(e); }
      };
      return h('div.konten',
        h('p.alert.info', 'Konten bawaan hanya contoh. Ganti dengan soal final dari PJ lomba. Kunci jawaban tidak pernah dikirim ke layar proyektor sebelum diungkap.'),
        h('section.panel.card-pad', h('h2.h2', 'Babak 1 · Estafet Pengetahuan'), A.fld('Soal isian singkat — satu per baris: soal | jawaban', est, `${K.estafet.length} soal. Siapkan cukup banyak (±25 per tim) karena soal yang di-pass tidak diulang.`)),
        h('section.panel.card-pad', h('h2.h2', 'Babak 2 · Kotak Pandora Literasi'), pbox),
        h('section.panel.card-pad', h('h2.h2', 'Babak 3 · Lelang Poin'), lbox),
        h('div.sticky-save', h('button.btn.btn-primary', { onclick: save }, 'Simpan konten final')));
    }

    fill(el,
      A.head('Gelanggang Nalar', 'Konsol operator babak final. Layar proyektor (/layar) mengikuti secara langsung.', h('a.btn.btn-sm.btn-gold', { href: '/layar', target: '_blank' }, 'Buka layar proyektor ↗')),
      h('div.tabs.ftabs', [['konsol', 'Konsol'], ['tim', 'Tim finalis'], ['konten', 'Konten soal final']].map(([t, l]) => h('button.tab.ftab', { type: 'button', 'data-t': t, onclick: () => { tab = t; sessionStorage.setItem('lnl:ftab', t); draw(); } }, l))),
      body);
    draw();

    // jam estafet + sinkronisasi antar-perangkat operator
    A.every(() => {
      if (!timerEl || !document.body.contains(timerEl)) return;
      const e = D.state.estafet; const rem = e.berjalan ? Math.max(0, e.sisa - (now() - e.mulaiAt)) : e.sisa;
      timerEl.textContent = (rem / 1000).toFixed(1); timerEl.classList.toggle('low', rem < 15000); timerEl.classList.toggle('run', e.berjalan);
    }, 100);
    A.every(async () => { if (tab !== 'konsol' || $('.modal-wrap') || document.activeElement?.tagName === 'INPUT') return; try { const nd = await api('GET', '/api/panitia/final'); if (JSON.stringify(nd.state) !== JSON.stringify(D.state)) { D = nd; draw(); } } catch {} }, 2500);
    const onKey = (ev) => {
      if (location.hash !== '#final' || tab !== 'konsol' || babak !== '1' || $('.modal-wrap') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
      const e = D.state.estafet;
      if (ev.key === ' ') { ev.preventDefault(); send({ type: e.berjalan ? 'e:jeda' : 'e:mulai' }); }
      else if (ev.key.toLowerCase() === 'b') send({ type: 'e:benar' });
      else if (ev.key.toLowerCase() === 'p') send({ type: 'e:pass' });
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', () => document.removeEventListener('keydown', onKey), { once: true });
  };
})();
