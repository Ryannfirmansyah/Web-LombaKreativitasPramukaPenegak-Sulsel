# Laga Nalar Lantara — Platform Lomba LKPT 2026

Platform web untuk menyelenggarakan **LKPT 2026 (Lomba Kreativitas Pramuka Penegak)**: ujian berbasis komputer (CBT) **Laga Nalar Lantara**, portal pengumpulan karya per pangkalan, pemantauan like Instagram, dan konsol final yang tampil di layar proyektor. Dibuat untuk Racana Putra Putri Hasanuddin, Universitas Hasanuddin.

> Repositori ini hanya berisi kode. Data peserta, nilai, berkas unggahan, dan bank soal resmi **tidak disertakan**. Folder `data/` hanya berisi 12 soal contoh dan 10 soal latihan.

## Fitur

**CBT Laga Nalar Lantara**
- Akun per peserta (kode + PIN), jadwal buka-tutup serentak, jam peserta disinkronkan ke jam server.
- Timer, simpan jawaban otomatis setiap memilih, kirim otomatis saat waktu habis, dan server menutup sesi yang tersisa.
- Soal diacak, dengan 4 komponen materi dan 3 tingkat kesulitan.
- Perpindahan tab/aplikasi dicatat (tidak memblokir), pemulihan saat koneksi terputus.
- Rekap otomatis skema *Top-N Accumulation* per pangkalan, penanda finalis, dan lembar rekap siap cetak.

**Portal pangkalan**
- Akun pangkalan (PKxxx + PIN), pemilihan cabang yang diikuti, dan unggah berkas administrasi dengan validasi tipe file di sisi server.
- Pengumpulan karya untuk 5 cabang kreatif, pemantauan like Instagram secara berkala (*best-effort*, tanpa API resmi), dan ekspor semua berkas ke ZIP.

**Panel panitia & layar proyektor**
- Status peserta langsung (menunggu, mengerjakan, selesai), tindakan per peserta (PIN baru, tambah waktu, paksa selesai, buka kembali sesi).
- Impor CSV, cadangan database otomatis, dan reset total dengan cadangan sebelumnya.
- Layar proyektor `/layar` untuk papan skor dan konsol final tiga babak (Estafet, Kotak Pandora, Lelang Poin) dengan timer dan bel.
- Kartu login peserta dan kartu akun pangkalan siap cetak.
- Layar **Peringkat Langsung** babak final: animasi perpindahan peringkat, skor diperbarui berkala dan dibekukan menjelang akhir, serta penanda peserta yang keluar dari aplikasi.
- Mode **Pengumuman Hasil**: membuka pangkalan satu per satu dari peringkat bawah, menampilkan nilai tiap anggota, Top 8, podium juara, dan rincian nilai untuk transparansi.

## Teknologi

- **Node.js ≥ 22.13** tanpa dependensi npm. HTTP server dan API memakai modul bawaan, dan database memakai `node:sqlite`.
- Frontend: HTML, CSS, dan JavaScript murni.
- Deploy: `systemd` + Caddy (HTTPS otomatis) di VPS, atau Docker, atau Cloudflare Tunnel dari laptop.

## Menjalankan

```bash
node --disable-warning=ExperimentalWarning server.js
# atau: npm start
```

Buka `http://localhost:3000`. Panel panitia ada di `/panitia`, dan kata sandi awal dibuat otomatis di `data/KATA-SANDI-PANITIA.txt` saat pertama kali dijalankan. Di Windows bisa klik dua kali `Jalankan Server.bat`.

Panduan lengkap penggunaan ada di [PANDUAN.md](PANDUAN.md).

## Pengujian

Skrip uji ada di `scripts/`. Jalankan **hanya pada server uji**, bukan server lomba.

| Skrip | Fungsi |
|---|---|
| `uji-beban.js` | Simulasi ratusan peserta masuk dan mengerjakan serentak |
| `uji-e2e.js`, `uji-simulasi.js` | Uji alur ujian, berkas, dan reset |
| `uji-acak.js` | Fuzz pada operasi pangkalan, peserta, dan berkas |
| `uji-halaman.js`, `uji-skenario.js` | Uji antarmuka dengan Playwright |

## Struktur

```
server.js        server HTTP + API
src/             db, ujian, final, definisi lomba, berkas, pembaca like Instagram
public/          halaman peserta, ruang ujian, panel panitia, layar, cetak
scripts/         pengujian dan utilitas
deploy/          contoh systemd dan Caddy
data/            soal contoh (data asli tidak disertakan)
```

## Catatan

- `tools/cloudflared.exe` (untuk `Link Online (Simulasi).bat`) tidak disertakan. Unduh dari situs resmi Cloudflare bila diperlukan.
- Bank soal asli sengaja tidak dipublikasikan. Ganti `data/soal-awal.json` dengan soal sendiri sebelum dipakai.
