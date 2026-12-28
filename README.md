# Portal Lomba LKPT 2026

Platform web **LKPT 2026 (Lomba Kreativitas Pramuka Penegak)**, dibuat untuk Racana Putra Putri Hasanuddin, Universitas Hasanuddin. Satu web untuk enam cabang lomba: pendaftaran pangkalan, pengumpulan karya, ujian berbasis komputer Laga Nalar, dan layar proyektor saat final.

Dipakai di [lkptunhas.com](https://lkptunhas.com) selama LKPT 2026.

![Halaman masuk](docs/gambar/beranda.jpg)

> Repositori ini hanya berisi kode. Data peserta, nilai, berkas unggahan, kata sandi, dan bank soal resmi **tidak disertakan**. Semua nama pada gambar di bawah adalah data fiktif.

## Fitur

### Ujian Laga Nalar

<img src="docs/gambar/ujian.jpg" alt="Ruang ujian di HP" width="260" align="right">

- Akun per peserta (kode + PIN). Ujian dibuka dan ditutup serentak, dan jam peserta mengikuti jam server.
- Jawaban tersimpan setiap kali memilih, tetap aman saat koneksi terputus, dan terkirim otomatis ketika waktu habis.
- Paket soal diunduh lebih dulu di ruang tunggu dalam keadaan terenkripsi. Kunci jawaban tidak pernah dikirim ke perangkat peserta.
- Urutan soal dan pilihan jawaban diacak. Perpindahan tab atau aplikasi dicatat tanpa memblokir peserta.
- Rekap otomatis: 8 nilai tertinggi tiap pangkalan dijumlahkan, lengkap dengan lembar rekap siap cetak.

<br clear="right">

### Portal pangkalan

- Pembina masuk dengan akun pangkalan, mengunggah berkas pendaftaran satu kali untuk semua cabang, lalu mengumpulkan karya.
- Tipe dan isi berkas diperiksa di server. Panitia menandai sesuai atau perlu revisi, dan catatannya langsung tampil di portal.
- Berkas babak final diunggah per cabang. Presentasi Budaya punya slot terpisah untuk putra dan putri.
- Like Instagram karya dibaca berkala dari halaman publik. Hasilnya tidak selalu berhasil, jadi angka juga bisa diisi manual.

![Portal pangkalan](docs/gambar/portal.jpg)

### Panel panitia

- Status tiap peserta terlihat langsung, dengan tindakan per peserta: PIN baru, tambah waktu, paksa selesai, atau buka kembali sesi.
- Impor CSV, ekspor CSV dan ZIP, kartu akun siap cetak, dan cadangan database otomatis.
- Percobaan masuk yang gagal tercatat di log, sehingga panitia bisa membantu pembina yang salah kode atau PIN.

![Pantau langsung](docs/gambar/panel-pantau.jpg)

### Layar proyektor

- **Peringkat langsung** selama ujian. Skor diperbarui berkala dan dibekukan menjelang akhir, supaya peserta tidak bisa menguji jawaban dengan melihat skor.
- **Pengumuman hasil** membuka pangkalan satu per satu dari peringkat bawah, lalu menampilkan podium dan rincian nilai.
- **Gelanggang Nalar**, konsol final tiga babak (Estafet, Kotak Pandora, Lelang Poin) dengan timer dan bel.

| Peringkat langsung | Pengumuman hasil |
|---|---|
| ![Peringkat langsung](docs/gambar/peringkat-langsung.jpg) | ![Pengumuman hasil](docs/gambar/pengumuman-hasil.jpg) |

## Menjalankan

Butuh **Node.js 22.13 atau lebih baru**. Tidak perlu `npm install`, karena tidak ada paket tambahan.

```bash
npm start
```

| Alamat | Isi |
|---|---|
| `http://localhost:3000` | Halaman masuk peserta dan pembina |
| `http://localhost:3000/panitia` | Panel panitia |
| `http://localhost:3000/layar` | Layar proyektor |

Kata sandi panitia pertama dibuat otomatis di `data/KATA-SANDI-PANITIA.txt`. Di Windows, cukup klik dua kali `Jalankan Server.bat`.

`data/soal-awal.json` hanya berisi 12 soal contoh. Ganti dengan soal sendiri sebelum dipakai lomba. Panduan lengkap untuk panitia ada di [PANDUAN.md](PANDUAN.md).

### Pengaturan lewat variabel lingkungan

| Variabel | Bawaan | Fungsi |
|---|---|---|
| `PORT` | `3000` | Port server |
| `HOST` | `0.0.0.0` | Alamat yang didengarkan (pakai `127.0.0.1` di belakang Caddy) |
| `DATA_DIR` | `data/` | Folder database, berkas, dan cadangan |
| `ADMIN_PASSWORD` | dibuat acak | Kata sandi panitia saat database pertama kali dibuat |

### Memasang di server

`deploy/` berisi contoh systemd dan Caddy (HTTPS otomatis). `deploy/vps/pasang.sh` memasang semuanya di Ubuntu 22.04 atau 24.04 dan aman dijalankan ulang untuk memperbarui kode. Tersedia juga `Dockerfile`.

## Pengujian

```bash
npm test                  # alur ujian, berkas, reset, dan operasi acak
npm test -- --peramban    # ditambah uji tampilan (butuh Playwright)
npm run uji-beban -- --peserta 1000   # simulasi beban
```

Setiap uji memakai server dan data sementara, jadi data asli tidak tersentuh. Hasil terakhir, 29 Desember 2026:

| Uji | Hasil |
|---|---|
| Alur ujian dan pengumpulan karya | 49 pemeriksaan lulus |
| Pendaftaran, berkas, dan reset | 1.106 pemeriksaan lulus |
| 2.000 operasi acak (fuzz) | 3.064 pemeriksaan lulus |
| Tampilan di HP dan laptop | 77 pemeriksaan lulus |
| Skenario ujian 40 peserta, termasuk koneksi terputus | 31 pemeriksaan lulus |
| Beban 1.000 peserta serentak | 18.166 permintaan, 0 galat, latensi p95 2,7 ms |

## Teknologi

Node.js dengan modul bawaan saja (`node:http`, `node:sqlite`), Server-Sent Events untuk pembaruan langsung, serta HTML, CSS, dan JavaScript murni di sisi peramban.

```
server.js     server HTTP dan API
src/          database, ujian, final, definisi lomba, berkas, pembaca like
public/       halaman peserta, portal, panel panitia, layar, cetak
scripts/      pengujian dan utilitas
deploy/       systemd, Caddy, dan pemasang VPS
data/         soal contoh dan soal latihan
docs/         gambar untuk README
```

## Catatan nama

Nama resmi cabang ini adalah **Laga Nalar Lontara**. Kode dan tampilan web memakai ejaan "Lantara".

## Pembuat

Ryan Firmansyah, Racana Putra Putri Hasanuddin (Gudep 11.075-11.076).
