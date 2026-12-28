# Panduan Panitia: Portal Lomba LKPT 2026

Platform untuk **seluruh cabang LKPT 2026**: ujian **Laga Nalar Lantara** (CBT dan final Gelanggang Nalar) serta pengumpulan karya dan pemantauan like Instagram untuk Semaphore, Tari Kreasi, Scoutpreneur, Presentasi, dan Poster.

Platform mendukung dua cara pelaksanaan Lantara: **penyisihan online** dari daerah masing-masing, atau **langsung babak final di lokasi**. LKPT 2026 memakai cara kedua (lihat [bagian 8](#8-final-laga-nalar-lantara-di-lokasi)).

Aturan juknis Lantara yang diterapkan:

| Ketentuan juknis | Penerapan di platform |
|---|---|
| 8–12 peserta per pangkalan, mengerjakan individu | Akun per peserta (kode + PIN). Panel memberi peringatan bila utusan < 8 atau > 12. |
| Akun dibuka & ditutup otomatis pada detik yang sama | Satu jadwal serentak. Jam peserta disinkronkan ke jam server, jadi selisih jam HP tidak berpengaruh. Peserta yang terlambat masuk tetap selesai di detik yang sama. |
| Timer, auto-submit, jawaban langsung tersimpan | Jawaban tersimpan di perangkat lalu dikirim ke server setiap kali memilih. Saat waktu habis, perangkat mengirim otomatis; server juga menutup sendiri sesi yang tersisa. |
| Sistem kehormatan, tanpa pengawasan Zoom | Pernyataan kejujuran (Dasa Darma butir 9) wajib dicentang sebelum mulai. Perpindahan tab/aplikasi hanya **dicatat**, tidak memblokir. |
| Pakta Integritas bermeterai dari pembina | Dikelola di luar web (templat DOCX/PDF dikirim terpisah, bisa dirapikan di Canva). Di web, peserta tetap mencentang pernyataan kejujuran sebelum mulai. |
| Top 8 Accumulation | Rekap otomatis: 8 nilai tertinggi tiap pangkalan dijumlahkan. Ada lembar rekapitulasi siap cetak sesuai format juknis. |
| 5 pangkalan teratas ke final | Penanda FINALIS otomatis, lalu dengan satu klik dijadikan tim final. |
| Final: Estafet (2 menit, +10), Kotak Pandora (100/75/50/25, −50), Lelang Poin (maksimal all-in) | Konsol operator dan layar proyektor dengan timer, bel, kotak rahasia, clue bertahap, dan lelang taruhan. Batas all-in divalidasi otomatis. Tersedia juga lembar penilaian juri siap cetak. |

## 1. Menjalankan

**Syarat:** Node.js versi 22.13 atau lebih baru. Tidak perlu `npm install` karena platform tidak memakai paket tambahan.

1. Klik dua kali **`Jalankan Server.bat`**.
2. Buka **http://localhost:3000/panitia**. Kata sandi awal ada di `data/KATA-SANDI-PANITIA.txt`. Segera ganti di menu *Jadwal & pengaturan → Keamanan* (berkasnya terhapus otomatis setelah diganti).
3. Halaman peserta ada di **http://localhost:3000/**, dan layar proyektor final di **http://localhost:3000/layar**.

Data tersimpan di `data/lantara.db`. Selama ujian berlangsung, database dicadangkan otomatis setiap 5 menit ke `data/cadangan/`.

## 2. Agar peserta bisa mengakses dari rumah

Bila peserta mengerjakan dari daerah masing-masing, server harus punya **alamat internet publik dengan HTTPS**. Ada dua pilihan:

**A. VPS (paling aman untuk hari H, disarankan).** Sewa VPS di Indonesia, misalnya Biznet Gio, IDCloudHost, atau Niagahoster (±Rp50–100 ribu per bulan, 1 vCPU / 1 GB sudah cukup).
```bash
# di VPS Ubuntu
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo bash - && sudo apt install -y nodejs caddy
sudo useradd -r -m lantara && sudo mkdir -p /opt/lantara && sudo chown lantara /opt/lantara
# salin isi folder ini ke /opt/lantara (scp / git)
sudo cp deploy/lantara.service /etc/systemd/system/ && sudo systemctl enable --now lantara
sudo cp deploy/Caddyfile /etc/caddy/Caddyfile   # ganti nama domain di dalamnya
sudo systemctl restart caddy
cat /opt/lantara/data/KATA-SANDI-PANITIA.txt
```
Langkah di atas juga bisa dijalankan otomatis: `Pindah ke VPS.bat` dari Windows, atau `sudo bash deploy/vps/pasang.sh <domain>` di VPS. Skrip mencadangkan data lama lebih dulu dan aman diulang untuk memperbarui kode.

**B. Laptop + Cloudflare Tunnel (gratis).** Pakai bila tidak ada VPS. Pasang `cloudflared`, lalu buat *named tunnel* ke `http://localhost:3000` dengan domain sendiri. Quick tunnel (`trycloudflare.com`) hanya cocok untuk uji coba, karena alamatnya berubah setiap kali dijalankan. Syarat laptop: charger tersambung, mode sleep dimatikan, internet stabil, dan upload ≥ 10 Mbps.

Setelah alamat publik tersedia, isi di **Pengaturan → Alamat situs untuk peserta** supaya alamat itu yang tercetak di kartu login.

## 3. Kapasitas (sudah diuji)

`Uji Beban.bat` (atau `npm run uji-beban -- --peserta 1000`) menjalankan server terpisah dengan data sementara, lalu mensimulasikan peserta yang masuk, menunggu, mulai serentak, menjawab, dan mengirim. Data asli tidak tersentuh.

Hasil uji di mesin pengembangan:
- **1000 peserta serentak**: 18.166 permintaan, **0 galat**, latensi p50 0,9 ms, p95 2,7 ms, p99 11,5 ms (29 Des 2026).
- Ke-1.000 peserta masuk soal pada detik yang sama.
- Peserta yang tidak menekan "kirim" ditutup otomatis oleh server.

Mengapa server tidak tumbang saat dipakai bersamaan:
- **Paket soal diunduh lebih dulu di ruang tunggu dalam keadaan terenkripsi** (AES-256-GCM). Pada detik mulai, peserta hanya mengambil kunci yang ukurannya sangat kecil, sehingga tidak ada lonjakan unduhan besar. Kunci jawaban tidak pernah dikirim ke perangkat peserta.
- Permintaan mulai disebar acak 0–0,9 detik, jawaban dikirim dengan *debounce*, dan aset statis dikompresi (brotli/gzip) lalu di-cache di peramban.
- Database memakai SQLite mode WAL. Penulisan jawaban hanya butuh sekitar mikrodetik, dan yang dikirim selalu seluruh jawaban, sehingga aman bila koneksi putus-sambung.

Bottleneck sebenarnya adalah **bandwidth upload server**. Pada pemuatan pertama, setiap peserta mengunduh sekitar 250 KB (sekali saja, saat masuk ruang tunggu).

## 4. Alur kerja panitia

**Persiapan (H-7 s.d. H-1)**
1. *Bank soal*: repositori ini hanya memuat 12 soal contoh. Isi dengan soal lomba lewat impor CSV atau ganti `data/soal-awal.json` sebelum server pertama kali dijalankan, lalu periksa kembali kuncinya.
2. *Pangkalan & akun*: tiap pangkalan punya akun sendiri (kode PKxxx + PIN) dan memilih/ditetapkan cabang yang diikuti. Cabang yang tidak diikuti terkunci di portal pangkalan. Peserta Lantara: impor CSV dari Google Form pendaftaran (kolom `pangkalan, gudep, asal, pembina, nama`) atau tambah manual. Kode dan PIN dibuat otomatis.
3. Cetak **kartu login peserta** (12 kartu per A4) dan **kartu akun pangkalan** (kode PKxxx + PIN 6 digit untuk pembina). Pakta Integritas dikirim dari berkas templat terpisah.
4. **Simulasi** (sangat disarankan, sesuai catatan rapat): ubah mode ke *Simulasi* (10 soal latihan), atur jadwal, lalu minta peserta mencoba. Setelah selesai: *Reset semua sesi*, kemudian kembalikan mode ke *Resmi*.
5. Buka **Jadwal ujian**: pilih mode (Simulasi/Resmi), isi jam mulai (24 jam, WITA) dan durasi. Ada tombol cepat (mis. "Mulai 15 menit lagi") dan garis waktu yang menunjukkan kapan ruang tunggu, ujian, dan penutupan. Mengubah jadwal langsung berlaku di ruang tunggu peserta tanpa perlu muat ulang. Periksa daftar *Kesiapan* di Ringkasan sampai semuanya hijau.

**Hari H**
- Ruang tunggu dibuka 60 menit sebelum mulai (bisa diatur). Peserta mencentang pernyataan kejujuran, dan sistem mengecek koneksi, jam, serta paket soal.
- Buka *Pantau langsung* (segar otomatis tiap 3 detik). Status peserta: Belum masuk → Di ruang masuk → Ruang tunggu → Mengerjakan (n/N terjawab) → Terputus → Selesai/Waktu habis. Status dihitung server, jadi sama di semua halaman.
- Tindakan per peserta (menu ⋯): PIN baru, keluarkan dari perangkat, tambah waktu pribadi (dispensasi gangguan teknis), paksa selesai, buka kembali sesi, atau reset sesi.
- Tindakan untuk semua peserta: +5/+10 menit atau tutup sekarang. Perubahan sampai ke perangkat peserta dalam ±25 detik.

**Setelah ujian**
- *Rekap Top 8*: cetak lembar rekapitulasi dan unduh CSV (rekap, nilai individu, lembar jawaban, log).
- *Analisis soal*: menampilkan tingkat kesukaran dan sebaran jawaban. Bila ada kunci yang salah, perbaiki di Bank soal; semua nilai dihitung ulang otomatis.
- Klik **Jadikan tim final** untuk mengirim 5 finalis ke Gelanggang Nalar.

## 4b. Cabang lain, karya, dan like Instagram

- Pembina masuk di halaman utama memakai kode **PKxxx + PIN** (kode peserta Lantara tetap memakai format lama; satu kotak masuk untuk keduanya). Portal pangkalan menampilkan tab per cabang; cabang yang tidak didaftarkan terkunci.
- Tiap cabang punya isian sesuai juknis (lihat menu *Cabang lomba*): jendela buka/tutup, batas like minimal, kunci pengumpulan. Peserta menempelkan **tautan Instagram** karya; sistem memvalidasi format dan kelengkapan caption.
- **Like Instagram:** tidak ada API resmi real-time tanpa akun Business + Graph API. Platform mencoba membaca jumlah like dari halaman publik secara berkala (±10 menit per karya, dengan jeda dan pemulihan otomatis). Hasilnya **belum tentu selalu berhasil** (Instagram bisa memblokir, menyembunyikan like, atau meminta login). Bila gagal, panitia memasukkan angka manual di menu *Karya & like (IG)*; riwayat like tersimpan. Opsi paling andal: menghubungkan Instagram Graph API akun @lkpt.unhas26 (tahap lanjutan).
- *Layar proyektor* punya mode **Final**, **Penyisihan** (peringkat Top 8 + pengungkapan bertahap dari bawah), dan **Like** (papan peringkat karya per cabang).

## 4c. Alur pendaftaran & berkas pendaftaran (satu kali per pangkalan)

Alur: isi Google Form penjaringan awal → gabung grup WA calon peserta → juklak & juknis dibagikan di grup → unduh kelengkapan berkas dari juklak → bayar → kirim bukti bayar ke narahubung → narahubung memberi **kode akses** (kode PKxxx + PIN) → login di web → **unggah kelengkapan berkas** → **terdaftar sebagai peserta**.

- Berkas diunggah **SATU KALI per pangkalan** dan berlaku untuk semua cabang yang diikuti (tidak lagi per cabang). Di portal ada tab pertama **📁 Pendaftaran** berisi alur dan daftar berkas; tab cabang hanya menampilkan pengingat bila berkas belum lengkap.
- Berkas wajib: Surat Mandat/Utusan Mabigus, Bukti Formulir (GForm penjaringan), Pakta Integritas (bermeterai), Biodata Peserta, Surat Izin Orang Tua/Wali, Scan KTA/Surat Keterangan Sekolah. Surat Pernyataan Orisinalitas muncul bila ikut cabang karya (wajib bila ikut Tari Kreasi). Bukti bayar opsional (arsip), karena sudah diverifikasi narahubung sebelum kode akses diberikan.
- Format PDF/JPG/PNG/WebP, maks. 5 MB per berkas; peserta banyak cukup digabung dalam satu berkas. Isi berkas diperiksa server (bukan sekadar ekstensi).
- Panitia memeriksa di menu **Berkas pendaftaran**: satu tabel semua pangkalan (bisa disaring per cabang), klik tanda status → lihat berkas → *Tandai sesuai* atau *Perlu revisi* (catatan wajib, tampil di portal). Status: Belum unggah → Belum lengkap → Perlu diperiksa → **Terdaftar ✓** (semua berkas wajib sesuai). Status ini juga tampil di daftar *Pangkalan & akun*. ZIP per pangkalan atau semua.
- Data lama (berkas per cabang) dimigrasi otomatis saat server dijalankan: per jenis berkas dipilih yang sudah *sesuai*, lalu yang terbaru; cadangan database dibuat lebih dulu.
- Berkas disimpan di folder `data/berkas/` dengan nama acak, hanya bisa diunduh oleh pemilik dan panitia.

## 4d. Berkas babak final

- Finalis mengunggah berkas babak final di tab **Berkas Final** portal pangkalan. Daftarnya mengikuti cabang yang diikuti.
- **Presentasi Budaya** punya dua slot PowerPoint (PDF): **putra** dan **putri**. Pangkalan yang hanya ikut satu kategori cukup mengisi slot itu; slot lain bertanda "kirim bila ikut" dan tidak dihitung kurang.

## 4e. Log percobaan masuk

- Kode atau PIN yang salah dicatat di log sebagai `masuk-gagal`, dan kode yang terkunci karena terlalu banyak salah sebagai `masuk-terkunci`. Pakai catatan ini untuk membantu pembina yang tidak bisa masuk.
- Setelah 8 kali PIN salah, kode terkunci sementara sekitar 10 menit. Panitia bisa membuatkan PIN baru.

## 4f. Reset

- **Reset semua sesi ujian**: hanya jawaban/status ujian dihapus (akun dan data tetap). Untuk selesai simulasi.
- **RESET TOTAL** (Pengaturan → Zona berbahaya): menghapus semua pangkalan, peserta, jawaban, karya & like, berkas unggahan, log, jadwal, pengumuman, serta status layar/final. Yang tetap: kata sandi panitia, bank soal, aturan lomba. Cadangan otomatis dibuat di `data/cadangan/` sebelum reset (hapus folder itu secara manual bila data lama juga harus hilang).
- Cabang yang diikuti pangkalan selalu dipilih **eksplisit** (centang di data pangkalan). Menambah nama peserta tidak membuka Lantara diam-diam; Lantara tidak bisa dicabut dari pangkalan yang masih punya peserta.

## 5. Gelanggang Nalar (final offline)

- Laptop operator membuka **/panitia#final**. Proyektor membuka **/layar** (klik sekali untuk mengaktifkan suara dan layar penuh). Keduanya cukup berada di jaringan Wi-Fi/LAN yang sama dengan server.
- Isi soal final di tab **Konten soal final**. Konten bawaan hanya contoh. Formatnya: estafet satu soal per baris (`soal | jawaban`), kotak pandora berisi topik + 4 clue + jawaban, dan lelang berisi kategori + soal + jawaban.
- **Babak 1**: pilih tim, Mulai (Spasi), BENAR (B), PASS (P). Bel berbunyi otomatis saat 2 menit habis, dan poin tidak bertambah setelah waktu habis.
- **Babak 2**: pilih tim giliran, lalu klik kotak. Buka clue satu per satu. Jawaban benar memberi 100/75/50/25 poin; jawaban salah −50 dan tim tersebut gugur, lalu soal bisa direbut tim lain.
- **Babak 3**: pilih kategori dan masukkan taruhan tiap tim (otomatis dibatasi maksimal sebesar poin tim). Setelah *Ungkap tawaran*, penawar tertinggi menjawab. Jawaban salah dikurangi sebesar taruhan dan soal dilempar ke penawar berikutnya.
- Kesalahan input bisa diatasi dengan *Koreksi* (poin manual) atau *Batalkan terakhir*.

## 6. Hal yang perlu diputuskan panitia

1. **Juknis tidak konsisten antarversi.** `PETUNJUK TEKNIS … (REVISI).docx` menyebut **5 finalis & Top 8**, sedangkan `… rev.pdf` menyebut **3 finalis** dan tabelnya bertuliskan "Top 10". Platform memakai 5 dan Top 8; keduanya bisa diubah di Pengaturan.
2. **Bobot nilai.** Saat ini setiap soal benar bernilai 1 (skor maksimal 100), sedangkan salah atau kosong bernilai 0. Bobot per tingkat (Mudah/Sedang/Sulit) bisa diubah.
3. **Komposisi soal.** Berkas soal menyebut tingkat *Sedang* untuk semifinal dan *Sulit* untuk final/rebutan, tetapi juknis memakai 100 soal dalam 60 menit. Soal yang tidak dipakai bisa dinonaktifkan di Bank soal.
4. **Kerahasiaan berkas.** `data/soal-awal.json` dan database berisi kunci jawaban. Jangan bagikan folder ini; yang dapat diakses publik hanya folder `public/`.

## 7. Struktur

```
server.js            server HTTP + API (tanpa framework)
src/db.js            skema SQLite, pengaturan, cadangan
src/exam.js          paket soal terenkripsi, pengacakan, penilaian, rekap Top-N, analisis
src/final.js         logika 3 babak Gelanggang Nalar
src/lomba.js         definisi 6 cabang, isian, validasi karya
src/ig.js            pembaca like Instagram (best-effort)
public/              halaman peserta (/), ruang ujian (/ujian), panel (/panitia), layar (/layar), cetak (/cetak)
data/soal-awal.json  12 soal contoh + kunci (diimpor sekali saat database baru dibuat)
data/soal-simulasi.json  10 soal latihan
scripts/uji-semua.js seluruh uji API pada server sementara (npm test)
scripts/uji-beban.js simulasi beban
scripts/uji-*.js     uji satuan; jalankan HANYA pada server uji, bukan server lomba
deploy/              contoh systemd + Caddy (HTTPS)
```

## 8. Final Laga Nalar Lantara di lokasi

Lantara langsung babak final: 100 soal dikerjakan serentak di lokasi. Halaman peserta, juknis cabang, dan lembar rekap sudah memakai istilah final.

**Selama ujian:** di panel buka *Layar proyektor → Peringkat langsung*, lalu buka `/layar` di laptop proyektor (F11). Layar menampilkan sisa waktu, progres soal terjawab, 10 peserta teratas, dan akumulasi Top 8 tiap pangkalan. Perpindahan peringkat dianimasikan.
- Skor di layar diperbarui berkala (bawaan 3 menit), tidak setiap detik. Ini mencegah peserta menguji jawaban dengan melihat skornya naik atau turun.
- Pada menit-menit terakhir (bawaan 10 menit) papan skor dibekukan. Hasil akhir dibuka lewat pengumuman.
- Jumlah keluar aplikasi tiap peserta bisa ditampilkan (⚠ 2×) sebagai pengingat kejujuran.

**Setelah ujian ditutup:** pilih *Pengumuman hasil*. Tekan *Buka peringkat N →* berulang kali: setiap pangkalan dibuka dari peringkat bawah dengan nilai semua anggotanya, lalu jumlah Top 8. Juara 1 dibuka dengan efek khusus, lalu tampil podium. Tombol *Rincian nilai* menampilkan nilai semua anggota tiap pangkalan dan penjumlahannya agar hasil bisa diperiksa bersama.
Klik tombol "aktifkan suara" di layar proyektor sekali agar efek suara berbunyi.
