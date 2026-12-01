# NutriCheck PWA (Acuan Pembelajaran SD Bukit Aksara Semarang)

Aplikasi **Progressive Web App (PWA)** ini adalah hasil konversi 1:1 dari proyek MIT App Inventor 2 **`NutriCheck_Acuan9`** (`NutriCheck_Acuan9.aia` / `NutriCheck_Acuan7.apk`) agar dapat dijalankan langsung di peramban laptop/Chromebook laboratorium sekolah maupun dipasang (*Install App*) di ponsel Android/iOS tanpa perlu menginstal file `.apk`.

---

## Fitur & Kesesuaian dengan MIT App Inventor (`NutriCheck_Acuan9`)

| Layar MIT App Inventor | Judul ActionBar | Implementasi PWA |
| :--- | :--- | :--- |
| `Screen1` | `Masuk` | Login/Daftar otomatis berbasis `TinyDB` (`akun_<nama>`, `sesiAktif`), validasi 4 digit PIN angka (termasuk PIN berawalan `0`), tombol tampilkan PIN. |
| `ScreenBeranda` | `NutriCheck` | Kartu sambutan personal (`Halo, <nama>! 👋`), poster edukasi `IMG_0837.jpeg`, pintasan ke Grafik Riwayat Gizi, dan tombol Keluar. |
| `Screen2` | `Data Murid` | Formulir biodata lengkap (`Nama`, `Usia 4–12 tahun`, dialog pemilih `Jenis kelamin`, `Tinggi badan`, `Berat badan`) dengan 12 cabang validasi identik. |
| `Screen3` | `Menu Sarapan` | Pilihan 5 menu TKPI Kemenkes 2020 & porsi Permenkes RI No. 41/2014 (`Nasi`, `Sayur Sop`, `Susu`, `Ayam Goreng`, `Buah Pisang Ambon`). |
| `Screen4` | `Hasil Gizi` | Ringkasan biodata murid dan akumulasi zat gizi (`Kalori`, `Protein`, `Karbohidrat`, `Lemak`). |
| `ScreenStatusGizi` | `Status Gizi` | Kalkulasi IMT (`< 18.5`, `< 25`, `< 30`, `>= 30`) dan evaluasi kecukupan energi sarapan 25% AKG Permenkes RI No. 28/2019 (`< 70%`, `70–100%`, `> 100%`). |
| `Screen5` | `Grafik Riwayat Gizi` | Grafik garis 2D (`chartKalori` / `dataKalori` SVG), input hari & kalori, reset riwayat dengan konfirmasi, serta retensi permanen di `TinyDB`. |

Tambahan ramah pengajaran:
- **Inspeksi TinyDB (`NutriCheckDB`)** di menu `⋮` ActionBar agar guru dan siswa dapat melihat langsung pasangan **Tag &rarr; Value** yang tersimpan di perangkat (PIN tetap disamarkan demi privasi siswa).
- **Dukungan Offline Penuh** melalui Service Worker (`sw.js`) sehingga setelah dibuka sekali, aplikasi tetap berjalan di kelas meskipun Wi-Fi sekolah terputus.

---

## Cara Menjalankan Secara Lokal

1. Masuk ke folder `nutricheck-pwa`:
   ```bash
   cd nutricheck-pwa
   npm start
   ```
   Atau langsung dengan Python:
   ```bash
   python3 -m http.server 4173
   ```
2. Buka peramban (Chrome/Edge/Safari) dan kunjungi: `http://localhost:4173/`.
3. Untuk menguji logika perhitungan dan integritas PWA:
   ```bash
   npm test
   ```

---

## Cara Deploy (Hosting Gratis untuk Sekolah)

Karena seluruh aplikasi berupa berkas statis HTML/CSS/JS tanpa proses *build*, folder `nutricheck-pwa/` dapat langsung diunggah ke:
- **GitHub Pages** (aktifkan Pages pada folder/branch yang berisi `nutricheck-pwa`)
- **Netlify / Cloudflare Pages / Vercel** (unggah langsung folder `nutricheck-pwa`)
- **Firebase Hosting** (`public: "."` di dalam `nutricheck-pwa`)

Semua jalur aset dan Service Worker memakai path relatif (`./`), sehingga tetap berfungsi baik di domain utama (`https://contoh.web.app/`) maupun di subfolder (`https://username.github.io/nutricheck-pwa/`).

---

## Cara Memasang sebagai Aplikasi (Install PWA)

- **Android (Chrome/Edge):** Buka tautan web NutriCheck, lalu tekan tombol **Pasang** di ActionBar atau menu browser **⋮ &rarr; Tambahkan ke layar utama / Install app**.
- **iOS / iPadOS (Safari):** Buka tautan di Safari, tekan ikon **Bagikan (Share)** lalu pilih **Add to Home Screen (Tambah ke Layar Utama)**.
- **Desktop / Chromebook (Chrome/Edge):** Klik tombol **Pasang** di ActionBar atau ikon instalasi pada bilah alamat browser.
