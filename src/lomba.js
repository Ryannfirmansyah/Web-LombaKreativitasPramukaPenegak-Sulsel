// Definisi 6 cabang lomba LKPT 2026 — disusun dari Petunjuk Teknis (juknis) dan Petunjuk Pelaksanaan (juklak).
// Semua isian pengumpulan, tagar, syarat, dan daftar verifikasi diambil dari sini sehingga mudah disesuaikan.

const KOLAB = ['@pramuka_unhas', '@lkpt.unhas26'];
const TAGAR_UMUM = ['#PramukaBerbudaya', '#PeloporBudayaMuda', '#pramukaindonesia', '#kemenkebud', '#unhas'];

// jenis isian: teks | url | area | anggota | kata (area dengan batas jumlah kata)
export const LOMBA = [
  {
    slug: 'lantara', nama: 'Laga Nalar Lantara', singkat: 'Lantara', ikon: 'ᨒ', cbt: true, kategori: ['tim'],
    ringkas: 'Cerdas cermat intelektual Penegak. Langsung babak final: ujian CBT 100 soal, dikerjakan serentak di lokasi lomba.',
    peserta: '8–12 orang Penegak per pangkalan (individu)',
    tahap_online: 'Tidak ada babak penyisihan online. Pangkalan cukup mendaftarkan pesertanya di portal.',
    tahap_final: 'Ujian CBT 100 soal di lokasi lomba, dikerjakan individu dan serentak. Peringkat tampil langsung di layar. Skor pangkalan = jumlah 8 nilai tertinggi anggotanya (Top 8 Accumulation), diumumkan terbuka di layar.',
    ketentuan: [
      'Setiap pangkalan mengirim 8 hingga 12 anggota Penegak.',
      'Seluruh peserta mengerjakan soal secara individu pada waktu yang sama; akun dibuka dan ditutup otomatis pada detik yang sama.',
      'Waktu 60 menit untuk 100 soal. Saat waktu habis, sistem menutup sesi dan jawaban langsung tersimpan.',
      'Ujian dikerjakan di lokasi lomba dengan pengawasan panitia. Peserta bekerja mandiri tanpa buku, mesin pencari, atau bantuan pihak lain (Dasa Darma Pramuka: “Dapat dipercaya”).',
      'Panitia hanya mengambil 8 nilai tertinggi dari tiap pangkalan untuk Skor Total Pangkalan.',
    ],
    kriteria: ['Skor CBT individu', 'Top 8 Accumulation per pangkalan'],
    engagement: false,
  },
  {
    slug: 'semaphore', nama: 'Parade Dance Semaphore', singkat: 'Semaphore', ikon: '⚑', kategori: ['tim'],
    ringkas: 'Perpaduan gerakan sandi Semaphore dengan koreografi modern atau tradisional yang memuat unsur budaya Sulawesi Selatan.',
    peserta: '1 tim per pangkalan, 5–6 orang (putra, putri, atau campuran)',
    tahap_online: 'Video Reels vertikal 9:16 berdurasi 5–7 menit, tidak diedit, diunggah di Instagram pangkalan dengan kolaborator. Wajib menyisipkan pesan sandi minimal 3 kata yang terbaca juri.',
    tahap_final: '5 regu dengan nilai kumulatif tertinggi tampil live 5–7 menit. Zero-Based Scoring. Juri dapat meminta pengejaan satu kata sandi secara spontan.',
    durasi: '5–7 menit', rasio: '9:16 (vertikal)',
    ketentuan: [
      'Tim terdiri dari 5–6 orang perwakilan pangkalan.',
      'Durasi penampilan 5 hingga 7 menit, berlaku untuk tahap online maupun offline.',
      'Penampilan wajib mengandung unsur pelestarian budaya Sulawesi Selatan (musik pengiring, kostum, atau formasi).',
      'Pesan/kalimat rahasia minimal 3 kata dengan kaidah Semaphore yang benar dan dapat dibaca juri.',
      'Video rasio 9:16. Kamera boleh bergerak, tetapi seluruh anggota dan bendera harus terlihat jelas (tidak terpotong), terutama saat mengeja sandi. Video tidak boleh diedit.',
      'Dilarang menuliskan bocoran kalimat sandi di caption.',
      'Video wajib mencapai minimal 300 like pada batas waktu panitia sebagai syarat lolos seleksi administrasi.',
    ],
    kriteria: ['Keterlibatan Publik (Engagement)', 'Ketepatan & Kejelasan Semaphore', 'Koreografi & Wirama (Tari)', 'Kekompakan & Formasi (Bloking)', 'Kostum, Properti & Nuansa Budaya'],
    kolaborator: KOLAB, tagar: ['#DanceSemaphorePenegak', '#PeloporBudayaMuda', '#pramukaindonesia', '#kemenkebud', '#unhas'],
    captionWajib: ['nama pangkalan', 'judul/tema tarian'],
    captionLarang: 'Dilarang menuliskan bocoran kalimat sandi Semaphore di caption.',
    min_like: null, engagement: true,
    anggota: { min: 5, maks: 6, label: 'Anggota regu (5–6 orang)' },
    isian: [
      { k: 'judul', label: 'Judul / tema tarian', jenis: 'teks', wajib: true, maks: 120 },
      { k: 'ig', label: 'Link Instagram Reels', jenis: 'url', wajib: true, ig: true, hint: 'Salin tautan dari tombol Bagikan → Salin tautan. Akun harus publik dan @pramuka_unhas serta @lkpt.unhas26 sudah menjadi kolaborator.' },
      { k: 'anggota', label: 'Nama anggota regu', jenis: 'anggota', wajib: true },
      { k: 'catatan', label: 'Catatan untuk panitia (opsional)', jenis: 'area', maks: 500 },
    ],
    verifikasi: ['Durasi video 5–7 menit', 'Rasio 9:16 dan seluruh anggota (5–6 orang) serta bendera terlihat jelas', 'Video tidak diedit/dipotong', 'Pesan sandi minimal 3 kata terbaca', 'Kolaborator @pramuka_unhas dan @lkpt.unhas26', 'Caption memuat nama pangkalan, judul, tagar resmi, dan tanpa bocoran sandi', 'Mencapai minimal 300 like pada batas waktu'],
  },
  {
    slug: 'tari', nama: 'Tari Kreasi “Pramuka Berbudaya”', singkat: 'Tari Kreasi', ikon: '❖', kategori: ['tim'],
    ringkas: 'Tari kreasi baru berpijak pada ragam gerak tradisi Sulawesi Selatan (Bugis, Makassar, Toraja, Mandar) dengan sentuhan modern. Tema: Pemertahanan Budaya Lokal Sulawesi Selatan.',
    peserta: '1 tim per pangkalan, 3–5 penari (putra, putri, atau campuran)',
    tahap_online: 'Video one-take (kamera statis dari depan), 5–7 menit termasuk opening, closing, dan video Behind The Scenes (maks. 1 menit). Diunggah ke Instagram Reels dengan kolaborator.',
    tahap_final: '5 tim tampil live di Panggung Utama 5–7 menit, lalu 3 menit tanya jawab filosofi gerak. Zero-Based Scoring.',
    durasi: '5–7 menit (termasuk BTS)', rasio: '16:9 (lanskap)',
    ketentuan: [
      'Tim terdiri dari 3–5 penari yang terdaftar sebagai peserta dan diutus gudep.',
      'Musik pengiring berupa rekaman (MP3/WAV); alat musik live tidak diperkenankan. Jika memakai karya pihak lain, cantumkan kredit/sumber di deskripsi video.',
      'Video one-take dari depan dengan kamera statis, dilarang cut atau editing pada adegan menari. Editing hanya untuk judul di awal dan kredit di akhir.',
      'Format lanskap 16:9, diunggah ke Instagram Reels dengan kolaborator.',
      'Wajib melampirkan Surat Pernyataan Orisinalitas bermeterai yang ditandatangani Pembina Gugus Depan.',
      'Sisipkan video Behind The Scenes (maks. 1 menit) di akhir video; durasinya sudah termasuk batas 5–7 menit.',
      'Likes minimal 300 pada batas waktu panitia. Jika kurang dari 300, karya otomatis gugur dan tidak dinilai juri.',
    ],
    kriteria: ['Keterlibatan Publik (jumlah like, diisi panitia)', 'Koreografi & Eksplorasi Budaya', 'Wiraga & Wirama', 'Wirasa & Penjiwaan', 'Tata Busana, Rias & Properti'],
    kolaborator: KOLAB, tagar: TAGAR_UMUM,
    captionWajib: ['judul tarian', 'sinopsis/makna tarian (maks. 150 kata)', 'kredit musik bila memakai karya pihak lain'],
    min_like: null, engagement: true,
    anggota: { min: 3, maks: 5, label: 'Nama penari (3–5 orang)' },
    isian: [
      { k: 'judul', label: 'Judul tarian', jenis: 'teks', wajib: true, maks: 120 },
      { k: 'ig', label: 'Link Instagram Reels', jenis: 'url', wajib: true, ig: true, hint: 'Akun harus publik dan @pramuka_unhas serta @lkpt.unhas26 sudah menjadi kolaborator.' },
      { k: 'sinopsis', label: 'Sinopsis / makna tarian', jenis: 'kata', wajib: true, maksKata: 150, hint: 'Maksimal 150 kata. Sama dengan yang ditulis di caption.' },
      { k: 'kredit_musik', label: 'Kredit musik', jenis: 'area', maks: 400, hint: 'Isi “Karya sendiri” bila aransemen buatan sendiri.' },
      { k: 'foto', label: 'Link Drive: foto posisi awal & akhir video, serta slide foto diri penari berkostum', jenis: 'url', wajib: true, hint: 'Pastikan akses “Siapa saja yang memiliki link” (Viewer).' },
      { k: 'anggota', label: 'Nama penari', jenis: 'anggota', wajib: true },
    ],
    verifikasi: ['Semua penari adalah peserta resmi', 'Video 5–7 menit (termasuk BTS)', 'Surat Pernyataan Orisinalitas bermeterai ada', 'Video Behind The Scenes (maks. 1 menit) ada', 'One-take, tanpa cut pada adegan menari', 'Kolaborator @pramuka_unhas dan @lkpt.unhas26', 'Minimal 300 like pada batas waktu'],
  },
  {
    slug: 'scoutpreneur', nama: 'Scoutpreneur', singkat: 'Scoutpreneur', ikon: '◈', kategori: ['tim'],
    ringkas: 'Kompetisi rencana bisnis dan inovasi ambalan berunsur kearifan lokal atau pemertahanan budaya Sulawesi Selatan.',
    peserta: '1 tim per pangkalan, 3 orang (putra, putri, atau campuran)',
    tahap_online: 'Pitch Deck PDF maksimal 10 slide dan video iklan/promo 1–2 menit (Reels 9:16) dengan kolaborator. Panitia memvalidasi jumlah engagement sebagai bagian penilaian kampanye digital.',
    tahap_final: '5 pangkalan teratas: Bazaar & Expo (stan + prototipe), Live Pitching maks. 5 menit, tanya jawab 5 menit.',
    durasi: '1–2 menit', rasio: '9:16 (vertikal)',
    ketentuan: [
      'Tim terdiri dari 3 orang.',
      'Tema produk bebas (Kriya, Kuliner, Jasa, Teknologi Tepat Guna, atau Fashion) tetapi wajib berunsur kearifan lokal atau pemertahanan budaya Sulawesi Selatan.',
      'Pitch Deck maksimal 10 slide (PDF) memuat: Latar Belakang Masalah, Solusi/Inovasi Produk, Target Pasar, Analisis Kompetitor (Keunggulan), Rencana Pemasaran, dan Proyeksi Keuangan Sederhana.',
      'Video iklan komersial 1–2 menit, Reels 9:16, diunggah di akun pangkalan dengan kolaborator.',
      'Caption memuat judul dan sinopsis maksimal 150 kata beserta tagar resmi.',
      'Tautan video, file PDF, dan foto diri tiap peserta dikirim sebelum batas waktu.',
    ],
    kriteria: ['Keterlibatan Publik / Kampanye (Engagement)', 'Inovasi & Orisinalitas Ide', 'Kelayakan Finansial & Bisnis', 'Kualitas Pitch Deck (Proposal)', 'Dampak Sosial/Lingkungan'],
    kolaborator: KOLAB, tagar: ['#ScoutpreneurSulsel', '#PramukaBerbudaya', '#PeloporBudayaMuda', '#pramukaindonesia', '#kemenkebud', '#unhas'],
    captionWajib: ['judul', 'sinopsis (maks. 150 kata)'],
    min_like: null, engagement: true,
    anggota: { min: 3, maks: 3, label: 'Nama anggota tim (3 orang)' },
    isian: [
      { k: 'judul', label: 'Nama usaha / produk', jenis: 'teks', wajib: true, maks: 120 },
      { k: 'ig', label: 'Link Instagram Reels (video iklan)', jenis: 'url', wajib: true, ig: true },
      { k: 'sinopsis', label: 'Sinopsis produk', jenis: 'kata', wajib: true, maksKata: 150, hint: 'Maksimal 150 kata. Sama dengan yang ditulis di caption.' },
      { k: 'pitchdeck', label: 'Link Drive: Pitch Deck (PDF, maks. 10 slide)', jenis: 'url', wajib: true },
      { k: 'foto', label: 'Link Drive: foto diri masing-masing peserta', jenis: 'url', wajib: true },
      { k: 'anggota', label: 'Nama anggota tim', jenis: 'anggota', wajib: true },
    ],
    verifikasi: ['Pitch Deck PDF maksimal 10 slide dan memuat 6 bagian wajib', 'Video iklan 1–2 menit, rasio 9:16', 'Kolaborator @pramuka_unhas dan @lkpt.unhas26', 'Caption memuat judul, sinopsis ≤150 kata, tagar resmi', 'Foto diri 3 peserta lengkap', 'Unsur kearifan lokal / pemertahanan budaya Sulsel jelas'],
  },
  {
    slug: 'presentasi', nama: 'Presentasi Budaya Sulawesi Selatan', singkat: 'Presentasi', ikon: '▤', kategori: ['putra', 'putri'],
    ringkas: 'Presentasi budaya Sulawesi Selatan bertema “Pramuka Berbudaya: Merawat Identitas, Menggerakkan Literasi Bangsa”.',
    peserta: '2 orang Putra dan/atau 2 orang Putri per pangkalan',
    tahap_online: 'Video presentasi 5–7 menit di Instagram pangkalan (kolaborator), disertai link Drive PDF slide (maks. 15 slide) dan ringkasan materi 300–500 kata.',
    tahap_final: '5 pangkalan Putra dan 5 pangkalan Putri: presentasi 10 menit, tanya jawab 7 menit, penalti 2 poin per 30 detik kelebihan waktu. Presenter sama dengan presenter online, berseragam Pramuka lengkap.',
    durasi: '5–7 menit',
    ketentuan: [
      'Tiap pangkalan diwakili 2 orang Putra dan/atau 2 orang Putri yang terdaftar sebagai peserta.',
      'Video presentasi 5–7 menit, wajah dan ekspresi presenter terlihat jelas, kedua anggota berbicara.',
      'Video harus original dan tidak boleh terpotong atau diedit.',
      'Sertakan link Drive PDF slide presentasi (maksimal 15 slide) dan ringkasan materi 300–500 kata.',
      'Seluruh berkas (video, slide, ringkasan) dinilai utuh sebagai satu kesatuan untuk menentukan level presentasi (Sangat Baik/Baik/Cukup/Kurang).',
      'Keputusan dewan juri bersifat mutlak dan tidak dapat diganggu gugat.',
    ],
    kriteria: ['Isi dan Ketepatan Materi', 'Sistematika dan Desain Slide', 'Penyampaian dalam Video', 'Kreativitas dan Relevansi', 'Keterlibatan Publik (Engagement, diisi panitia)'],
    kolaborator: KOLAB, tagar: TAGAR_UMUM,
    captionWajib: ['nama pangkalan', 'judul presentasi'],
    min_like: null, engagement: true,
    anggota: { min: 2, maks: 2, label: 'Nama presenter (2 orang)' },
    isian: [
      { k: 'judul', label: 'Judul / subtema presentasi', jenis: 'teks', wajib: true, maks: 160 },
      { k: 'ig', label: 'Link Instagram (video presentasi)', jenis: 'url', wajib: true, ig: true },
      { k: 'slide', label: 'Link Drive: PDF slide presentasi (maks. 15 slide)', jenis: 'url', wajib: true },
      { k: 'ringkasan', label: 'Ringkasan materi', jenis: 'kata', wajib: true, minKata: 300, maksKata: 500, hint: '300–500 kata.' },
      { k: 'anggota', label: 'Nama presenter', jenis: 'anggota', wajib: true },
    ],
    verifikasi: ['Video 5–7 menit, wajah & ekspresi jelas', 'Kedua anggota berbicara', 'Video original, tidak dipotong/diedit', 'PDF slide maksimal 15 slide dan dapat dibuka', 'Ringkasan materi 300–500 kata', 'Kolaborator @pramuka_unhas dan @lkpt.unhas26 serta tagar resmi'],
  },
  {
    slug: 'poster', nama: 'Poster Digital Budaya Sulawesi Selatan', singkat: 'Poster', ikon: '▦', kategori: ['putra', 'putri'],
    ringkas: 'Poster digital orisinal di Canva (rasio 4:5, 6 slide) beserta 1 slide banner cetak 60 × 160 cm. Tema: “Bakti Pramuka untuk Nusantara: Penjaga Warisan, Pelopor Literasi Budaya Generasi Muda”.',
    peserta: '2 orang Putra dan/atau 2 orang Putri per pangkalan',
    tahap_online: 'Poster diposting di Instagram pangkalan (kolaborator) dan link file kerja Canva dikirim ke Reka Kerja untuk pengecekan orisinalitas.',
    tahap_final: '5 peserta Putra dan 5 peserta Putri: poster dicetak sebagai banner, presentasi 7 menit, tanya jawab. Presenter adalah pembuat karya.',
    durasi: '—', rasio: '4:5 (6 slide) + banner 60 × 160 cm',
    ketentuan: [
      'Tiap pangkalan diwakili 2 orang Putra dan/atau 2 orang Putri dengan pembagian tugas yang jelas.',
      'Poster karya orisinil dikerjakan di Canva, rasio 4:5, terdiri dari 6 slide ditambah 1 slide banner/versi cetak 60 cm × 160 cm (materi banner merupakan keseluruhan 6 slide, tanpa tambahan materi).',
      'Wajib mengirim link file kerja Canva untuk pengecekan orisinalitas. Karya yang tidak lolos verifikasi file kerja tidak dinilai atau dinilai setelah klarifikasi.',
      'Poster diposting di Instagram pangkalan dengan kolaborator dan tagar resmi.',
      'Semua karya menjadi hak milik Reka Kerja dengan tetap mencantumkan nama pembuat.',
    ],
    kriteria: ['Kesesuaian Tema', 'Orisinalitas & Kreativitas', 'Estetika & Komposisi Visual', 'Pesan & Narasi', 'Keterlibatan Publik (Engagement, diisi panitia)'],
    kolaborator: KOLAB, tagar: TAGAR_UMUM,
    captionWajib: ['nama pangkalan', 'judul poster'],
    min_like: null, engagement: true,
    anggota: { min: 2, maks: 2, label: 'Nama pembuat (2 orang)' },
    isian: [
      { k: 'judul', label: 'Judul poster', jenis: 'teks', wajib: true, maks: 160 },
      { k: 'ig', label: 'Link Instagram (postingan poster)', jenis: 'url', wajib: true, ig: true },
      { k: 'canva', label: 'Link file kerja Canva', jenis: 'url', wajib: true, hint: 'Bagikan dengan akses “Siapa saja dengan link dapat melihat” agar panitia dapat memeriksa riwayat pengerjaan.' },
      { k: 'anggota', label: 'Nama pembuat', jenis: 'anggota', wajib: true },
    ],
    verifikasi: ['File kerja Canva dapat dibuka dan orisinal', 'Rasio 4:5, 6 slide + 1 slide banner 60 × 160 cm', 'Materi banner = keseluruhan 6 slide', 'Kolaborator @pramuka_unhas dan @lkpt.unhas26 serta tagar resmi', 'Tema dan subtema sesuai'],
  },
];


// ---------- Berkas pendaftaran (diunggah SEKALI per pangkalan, berlaku untuk semua cabang) ----------
// Alur: GForm penjaringan -> grup WA calon peserta -> juklak/juknis dibagikan -> unduh kelengkapan berkas
// -> bayar -> bukti bayar ke narahubung -> kode akses -> login web -> unggah berkas -> terdaftar sebagai peserta.
export const BERKAS_UMUM = '_umum'; // nilai kolom `lomba` pada tabel berkas (satu set per pangkalan)
export const BERKAS_JENIS = {
  surat_mandat: { nama: 'Surat Mandat / Utusan Resmi', petunjuk: 'Surat mandat dari Majelis Pembimbing Gugus Depan (Mabigus) yang menyatakan pangkalan mengutus peserta (semua cabang dalam satu surat).' },
  formulir: { nama: 'Bukti Formulir Pendaftaran', petunjuk: 'Tangkapan layar / bukti kirim Google Form penjaringan awal dari tautan resmi panitia.' },
  pakta: { nama: 'Pakta Integritas', petunjuk: 'Pakta Integritas Kejujuran & Orisinalitas Karya, bermeterai, ditandatangani Pembina Gugus Depan (templat ada di juklak).' },
  biodata: { nama: 'Biodata Peserta', petunjuk: 'Biodata seluruh peserta yang diutus untuk semua cabang (satu berkas gabungan).' },
  izin_ortu: { nama: 'Surat Izin Orang Tua/Wali', petunjuk: 'Surat izin orang tua/wali seluruh peserta (satu berkas gabungan).' },
  kta: { nama: 'Scan KTA / Surat Keterangan Sekolah', petunjuk: 'KTA Penegak seluruh peserta, atau Surat Keterangan Sekolah (satu berkas gabungan).' },
  orisinalitas: { nama: 'Surat Pernyataan Orisinalitas Karya', petunjuk: 'Surat pernyataan bermeterai, ditandatangani Pembina Gugus Depan, bahwa karya yang dilombakan orisinal. Wajib bila mengikuti Tari Kreasi.' },
  bukti_bayar: { nama: 'Bukti Pembayaran Pendaftaran', petunjuk: 'Arsip bukti transfer (sudah dikirim ke narahubung untuk mendapatkan kode akses). Rp175.000 per orang; 5 pendaftar tercepat Rp150.000 per orang.' },
};
export const BERKAS_FORMAT = 'PDF, JPG, PNG, atau WebP · maks. 5 MB';
export const BERKAS_MAKS = 5 * 1024 * 1024;
// Daftar berkas untuk satu pangkalan, berdasarkan cabang yang diikuti.
export function berkasUntuk(ikut) {
  const set = new Set(ikut || []);
  const adaKarya = LOMBA.some((l) => !l.cbt && set.has(l.slug));
  const daftar = ['surat_mandat', 'formulir', 'pakta', 'biodata', 'izin_ortu', 'kta', ...(adaKarya ? ['orisinalitas'] : []), 'bukti_bayar'];
  return daftar.map((k) => ({ k, ...BERKAS_JENIS[k], wajib: k === 'orisinalitas' ? set.has('tari') : k !== 'bukti_bayar' }));
}
// ---------- Berkas babak final (diunggah per cabang yang diikuti, terpisah dari berkas pendaftaran) ----------
export const BERKAS_FINAL = {
  final_proposal: { nama: 'Proposal Scoutpreneur', lomba: 'scoutpreneur', tipe: 'pdf', maks: 20 * 1048576, format: 'PDF · maks. 20 MB', petunjuk: 'Proposal/pitch deck Scoutpreneur yang akan dipresentasikan saat Live Pitching di babak final (PDF).' },
  final_audio_tari: { nama: 'Audio Tari Kreasi', lomba: 'tari', tipe: 'audio', maks: 80 * 1048576, format: 'MP3 atau WAV · maks. 80 MB', petunjuk: 'Musik pengiring Tari Kreasi untuk diputar operator di panggung. Pastikan versi final, durasi sesuai, tanpa jeda kosong di awal.' },
  final_sinopsis_tari: { nama: 'Sinopsis Tari Kreasi', lomba: 'tari', tipe: 'pdf', maks: 5 * 1048576, format: 'PDF · maks. 5 MB', petunjuk: 'Sinopsis/makna Tari Kreasi untuk dibaca juri (penilaian Literasi Budaya: relevansi sinopsis dengan pertunjukan). Maksimal 150 kata, satu halaman PDF, memuat judul tarian dan nama pangkalan.' },
  final_audio_semaphore: { nama: 'Audio Parade Dance Semaphore', lomba: 'semaphore', tipe: 'mp3', maks: 30 * 1048576, format: 'MP3 · maks. 30 MB', petunjuk: 'Musik pengiring Parade Dance Semaphore untuk diputar operator di panggung (MP3).' },
  final_canva_poster: { nama: 'Link Canva Poster Digital Budaya', lomba: 'poster', tipe: 'link', format: 'Tautan Canva', petunjuk: 'Tautan file kerja Canva poster final (akses "Siapa saja yang memiliki link dapat melihat"). Satu tautan per pangkalan; tulis Putra/Putri di catatan bila berbeda.' },
  final_ppt_presentasi_putra: { nama: 'PowerPoint Presentasi Budaya PUTRA (PDF)', lomba: 'presentasi', tipe: 'pdf', maks: 30 * 1048576, format: 'PDF · maks. 30 MB', petunjuk: 'Slide presentasi babak final kategori PUTRA yang sudah diekspor ke PDF. Kosongkan bila pangkalan tidak mengirim presentasi Putra.', opsional: true, grup: 'ppt_presentasi' },
  final_ppt_presentasi_putri: { nama: 'PowerPoint Presentasi Budaya PUTRI (PDF)', lomba: 'presentasi', tipe: 'pdf', maks: 30 * 1048576, format: 'PDF · maks. 30 MB', petunjuk: 'Slide presentasi babak final kategori PUTRI yang sudah diekspor ke PDF. Kosongkan bila pangkalan tidak mengirim presentasi Putri.', opsional: true, grup: 'ppt_presentasi' },
};
export const BERKAS_FINAL_MAKS = 80 * 1048576;
export function berkasFinalUntuk(ikut, punya) {
  const set = new Set(ikut || []); const ada = new Set(punya || []);
  // slot "lama" hanya tampil bila pangkalan sudah pernah mengunggahnya (agar berkas lama tetap terlihat/dapat dihapus)
  return Object.entries(BERKAS_FINAL).filter(([k, v]) => set.has(v.lomba) && (!v.lama || ada.has(k))).map(([k, v]) => ({ k, ...v, final: true, wajib: !v.opsional && !v.lama }));
}
export const BERKAS_SEMUA = [...Object.entries(BERKAS_JENIS).map(([k, v]) => ({ k, ...v })), ...Object.entries(BERKAS_FINAL).map(([k, v]) => ({ k, ...v, final: true }))];

export const LOMBA_MAP = new Map(LOMBA.map((l) => [l.slug, l]));
export const KATEGORI_LABEL = { tim: 'Tim', putra: 'Putra', putri: 'Putri' };

// Konfigurasi bawaan per cabang (dapat diubah panitia): jendela pengumpulan & cek like otomatis.
export function defaultCfg() {
  const o = {};
  for (const l of LOMBA) {
    if (l.cbt) continue;
    o[l.slug] = { buka: null, tutup: null, min_like: l.min_like ?? null, auto_cek: true, kunci: false };
  }
  return o;
}

// Ambil pola kode pendek (shortcode) dari tautan Instagram.
export function parseIg(url) {
  try {
    const u = new URL(String(url).trim());
    if (!/(^|\.)instagram\.com$/i.test(u.hostname)) return null;
    const m = u.pathname.match(/\/(p|reel|reels|tv)\/([A-Za-z0-9_-]{5,})/i);
    if (!m) return null;
    return { tipe: m[1].toLowerCase() === 'p' ? 'p' : 'reel', kode: m[2], url: `https://www.instagram.com/${m[1].toLowerCase() === 'p' ? 'p' : 'reel'}/${m[2]}/` };
  } catch { return null; }
}

export const hitungKata = (s) => (String(s || '').trim().match(/\S+/g) || []).length;

export function captionSiap(l, pangkalan, judul) {
  const bagian = [];
  bagian.push(judul || '[Judul karya]');
  bagian.push(`Pangkalan: ${pangkalan || '[Nama pangkalan]'}`);
  if (l.captionWajib?.some((x) => /sinopsis/.test(x))) bagian.push('Sinopsis: [tulis sinopsis maksimal 150 kata]');
  if (l.captionWajib?.some((x) => /kredit/.test(x))) bagian.push('Kredit musik: [isi sumber musik atau “karya sendiri”]');
  bagian.push((l.tagar || []).join(' '));
  return bagian.join('\n\n');
}

// Validasi isian karya → { data, galat[] }
export function validasiKarya(l, masuk, { final = false } = {}) {
  const data = {}; const galat = [];
  for (const f of l.isian || []) {
    let v = masuk?.[f.k];
    if (f.jenis === 'anggota') {
      const arr = (Array.isArray(v) ? v : String(v || '').split(/\r?\n/)).map((x) => String(x).trim().slice(0, 100)).filter(Boolean).slice(0, 12);
      data[f.k] = arr;
      if (final && (arr.length < l.anggota.min || arr.length > l.anggota.maks)) galat.push(`${f.label}: isi ${l.anggota.min === l.anggota.maks ? l.anggota.min : `${l.anggota.min}–${l.anggota.maks}`} nama (sekarang ${arr.length}).`);
      continue;
    }
    v = String(v ?? '').trim();
    if (f.jenis === 'url') {
      if (v && !/^https?:\/\//i.test(v)) v = 'https://' + v;
      v = v.slice(0, 500);
      if (v) {
        if (f.ig) { const p = parseIg(v); if (!p) galat.push(`${f.label}: tautan harus berupa alamat postingan/reel Instagram (instagram.com/reel/… atau /p/…).`); else v = p.url; }
        else { try { new URL(v); } catch { galat.push(`${f.label}: tautan tidak valid.`); } }
      }
    } else if (f.jenis === 'kata') {
      v = v.slice(0, 8000); const n = hitungKata(v);
      if (v && f.maksKata && n > f.maksKata) galat.push(`${f.label}: ${n} kata, maksimal ${f.maksKata}.`);
      if (final && v && f.minKata && n < f.minKata) galat.push(`${f.label}: ${n} kata, minimal ${f.minKata}.`);
    } else v = v.slice(0, f.maks || 300);
    data[f.k] = v;
    if (final && f.wajib && !v) galat.push(`${f.label} wajib diisi.`);
  }
  return { data, galat };
}
