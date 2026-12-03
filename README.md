# CekGizi PWA (Acuan Pembelajaran SD Bukit Aksara Semarang)

Aplikasi **Progressive Web App (PWA)** ini adalah hasil konversi 1:1 dari proyek MIT App Inventor 2 **`NutriCheck_Acuan9`** (`NutriCheck_Acuan9.aia` / `NutriCheck_Acuan7.apk`) agar dapat dijalankan langsung di peramban laptop/Chromebook laboratorium sekolah maupun dipasang (*Install App*) di ponsel Android/iOS tanpa perlu menginstal file `.apk`.

---

## Fitur & Kesesuaian dengan MIT App Inventor (`NutriCheck_Acuan9`)

| Layar MIT App Inventor | Judul ActionBar | Implementasi PWA |
| :--- | :--- | :--- |
| `Screen1` | `Masuk` | Login/Daftar otomatis berbasis `TinyDB` (`akun_<nama>`, `sesiAktif`), validasi 4 digit PIN angka (termasuk PIN berawalan `0`), tombol tampilkan PIN. |
| `ScreenBeranda` | `CekGizi` | Kartu sambutan personal (`Halo, <nama>! 👋`), poster edukasi `IMG_0837.png`, pintasan ke Grafik Riwayat Gizi, dan tombol Keluar. |
| `Screen2` | `Data Murid` | Formulir biodata lengkap (`Nama`, `Usia 4–12 tahun`, dialog pemilih `Jenis kelamin`, `Tinggi badan`, `Berat badan`) dengan 12 cabang validasi identik, ditambah batas wajar tinggi 80–200 cm dan berat 8–150 kg untuk menolak salah ketik. |
| `Screen3` | `Menu Sarapan` | 33 menu bekal yang disepakati murid, dikelompokkan per kategori (lihat tabel di bawah), plus kartu info bahwa aplikasi tidak bisa mendeteksi makanan basi. |
| `Screen4` | `Hasil Gizi` | Ringkasan biodata murid dan akumulasi zat gizi (`Kalori`, `Protein`, `Karbohidrat`, `Lemak`). |
| `ScreenStatusGizi` | `Status Gizi` | Kalkulasi IMT menurut Umur (IMT/U, z-skor WHO) sesuai Permenkes RI No. 2/2020 dan evaluasi kecukupan energi sarapan 25% AKG Permenkes RI No. 28/2019 (`< 70%`, `70–100%`, `> 100%`). |
| `Screen5` | `Grafik Riwayat Gizi` | Grafik garis 2D (`chartKalori` / `dataKalori` SVG), input hari & kalori, reset riwayat dengan konfirmasi, serta retensi permanen di `TinyDB`. |

## Daftar Menu Bekal & Sumber Nilai Gizi

Daftar menu adalah hasil kesepakatan murid. Datanya ada di `MENU_ITEMS` dalam [`js/nutrition.js`](js/nutrition.js), dan checkbox di layar dibuat otomatis dari data itu.

- **Cara menghitung:** nilai gizi per 100 g dari TKPI Kemenkes 2020 × (berat porsi ÷ 100).
- **Berat porsi:** dari tabel penukar Permenkes RI No. 41/2014. Porsi bertanda **±** tidak ada di tabel itu, jadi beratnya perkiraan.
- **Perwakilan:** kalau sebuah menu tidak ada di TKPI, nilainya diambil dari makanan yang paling mirip. Nama di layar tetap nama yang disepakati murid.

| Kategori | Menu (tampil di layar) | Porsi | Kkal | Data TKPI yang dipakai |
| :--- | :--- | :--- | ---: | :--- |
| Karbohidrat | Nasi putih | ¾ gelas = 100 g | 180 | AP001 Nasi |
| | Nasi merah | ¾ gelas = 100 g | 149 | AP005 Nasi beras merah |
| | Nasi goreng | ¾ gelas = 100 g | 207 | AP091 Nasi minyak *(perwakilan)* |
| | Roti | 3 iris = 70 g | 173,6 | AP024 Roti putih |
| | Mie | 2 gelas = 200 g | 172 | AP021 Mi basah |
| Lauk | Telur | 1 butir = 55 g | 138,1 | HP001 Telur ayam dadar |
| | Ayam | 1 potong sedang = 40 g | 98,4 | FP029 Ayam goreng pasundan, dada |
| | Ikan | 1 potong sedang = 40 g | 57,6 | GP024 Ikan patin, bakar |
| | Nugget | 3 potong = ± 50 g | 135 | GP061 Fillet o-fish *(perwakilan)* |
| | Sosis | ½ potong = 50 g | 224 | FP016 Sapi, daging, sosis |
| | Daging | 1 potong sedang = 35 g | 67,6 | FP062 Rendang sapi |
| Sayur | Sayur bening | 1 gelas = 100 g | 23 | DP002 Bayam, rebus |
| | Tumis sayur | 1 gelas = 100 g | 48 | DP059 Tumis bayam bersantan |
| | Lalapan | 1 gelas = 100 g | 8 | DR109 Ketimun, segar |
| Buah | Pisang | 1 buah sedang = 50 g | 54 | ER074 Pisang ambon |
| | Jeruk | 2 buah sedang = 100 g | 45 | ER039 Jeruk manis |
| | Apel | 1 buah kecil = 85 g | 49,3 | ER004 Apel |
| | Semangka | 2 potong sedang = 180 g | 50,4 | ER105 Semangka |
| | Pear | ½ buah sedang = 85 g | 49,3 | ER004 Apel *(perwakilan, pir tidak ada di TKPI)* |
| | Mangga | ¾ buah besar = 90 g | 41,4 | ER058 Mangga harumanis |
| | Melon | 1 potong = 90 g | 33,3 | ER067 Melon |
| | Anggur | 20 buah sedang = 165 g | 49,5 | ER002 Anggur hutan *(satu-satunya anggur di TKPI)* |
| | Pepaya | 1 potong besar = 100 g | 46 | ER073 Pepaya |
| | Kelengkeng | 10 buah = ± 75 g | 51,8 | ER097 Rambutan *(perwakilan; porsi disamakan dengan leci)* |
| | Strawberry | 4 buah besar = 215 g | 79,6 | ER005 Arbai (stroberi) |
| Minuman | Air putih | 1 gelas = 200 ml | 0 | – |
| | Susu | 1 gelas = 200 ml | 122 | JR006 Susu sapi, segar |
| | Jus | 1 gelas = ± 200 ml | 90 | ER039 Jeruk manis *(perwakilan jus tanpa gula tambahan)* |
| | Minuman kemasan | 1 kemasan ± 200 ml | 78,8 | MP007 Gula putih 20 g *(perwakilan gula dalam minuman manis)* |
| Snack | Puding | 1 cup = ± 100 g | 111 | Resep perwakilan: JR006 Susu 85 g + MP007 Gula 15 g |
| | Makanan kemasan | 1 bungkus kecil = 40 g | 183,2 | AP029 Biskuit *(perwakilan)* |
| | Makanan basah | 5 buah = ± 50 g | 107,5 | AP058 Kelepon *(perwakilan kue basah)* |
| | Permen | 3 butir = ± 10 g | 39,4 | MP007 Gula putih *(perwakilan)* |

> **Catatan makanan basi:** aplikasi hanya menghitung gizi dari menu yang dipilih dan **tidak bisa mendeteksi makanan basi** (tidak ada kamera/sensor bau). Karena itu layar Menu Sarapan menampilkan kartu berisi tanda-tanda bekal basi dan cara menyimpan bekal.

Tambahan ramah pengajaran:
- **Inspeksi TinyDB (`CekGiziDB`)** di menu `⋮` ActionBar agar guru dan siswa dapat melihat langsung pasangan **Tag &rarr; Value** yang tersimpan di perangkat (PIN tetap disamarkan demi privasi siswa).
- **Dukungan Offline Penuh** melalui Service Worker (`sw.js`) sehingga setelah dibuka sekali, aplikasi tetap berjalan di kelas meskipun Wi-Fi sekolah terputus.

---

## Status Gizi Anak: IMT menurut Umur (IMT/U)

Batas IMT orang dewasa (18,5 / 25 / 30) tidak berlaku untuk anak, karena IMT normal anak berubah seiring umur. Aplikasi memakai **z-skor IMT/U** sesuai **Permenkes RI No. 2/2020 tentang Standar Antropometri Anak**:

- Tabel LMS ada di `js/imt-anak-lms.js` (48–144 bulan). Sumbernya WHO Child Growth Standards 2006 untuk ≤ 60 bulan dan WHO Growth Reference 2007 untuk 61 bulan ke atas, diambil dari repositori resmi WHO `anthro` / `anthroplus`.
- Rumus: `z = ((IMT/M)^L − 1) / (L × S)`. Kalau |z| > 3, dipakai koreksi WHO. Kalau |z| > 5, data dianggap salah ketik.
- Usia dibaca dari tahun yang diisi murid (11 tahun = 132 bulan), jadi hasilnya perkiraan.

| z-skor | 5–12 tahun | ≤ 5 tahun (≤ 60 bulan) |
|---|---|---|
| < −3 | Gizi buruk | Gizi buruk |
| −3 s.d. < −2 | Gizi kurang | Gizi kurang |
| −2 s.d. +1 | Gizi baik (normal) | Gizi baik (normal) |
| > +1 s.d. +2 | Gizi lebih | Berisiko gizi lebih |
| > +2 s.d. +3 | Obesitas | Gizi lebih |
| > +3 | Obesitas | Obesitas |

**Sumber:**

1. Peraturan Menteri Kesehatan RI No. 2 Tahun 2020 tentang Standar Antropometri Anak.
2. WHO Multicentre Growth Reference Study Group. *WHO Child Growth Standards: Length/height-for-age, weight-for-age, weight-for-length, weight-for-height and body mass index-for-age.* Geneva: WHO; 2006. Dipakai untuk usia ≤ 60 bulan.
3. de Onis M, dkk. Development of a WHO growth reference for school-aged children and adolescents. *Bull World Health Organ.* 2007;85(9):660–667. Dipakai untuk usia 61 bulan ke atas.
4. Data tabel LMS: repositori resmi WHO [anthro](https://github.com/WorldHealthOrganization/anthro) (`bmianthro.txt`) dan [anthroplus](https://github.com/WorldHealthOrganization/anthroplus) (`bfawho2007.txt`).

Semua angka di layar memakai format Indonesia (koma desimal, mis. `13,7 g`).

## Cara Menjalankan Secara Lokal

1. Masuk ke folder `pwa-bukit-aksara`:
   ```bash
   cd pwa-bukit-aksara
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
4. Untuk menguji skema database online di PostgreSQL sungguhan (PGlite, tanpa akun Supabase):
   ```bash
   npm install
   npm run test:sql
   ```

---

## Database Online (Supabase)

Secara bawaan data murid hanya tersimpan di HP (TinyDB / `localStorage`). Kalau database online diaktifkan, data murid ikut tersimpan di Supabase, mirip komponen **CloudDB** di App Inventor. Murid bisa ganti HP tanpa kehilangan data, dan guru bisa melihat rekap seluruh kelas.

**Cara kerja**
- Login murid tetap **nama + PIN 4 angka**. Nama baru otomatis dibuat akunnya.
- PIN disimpan sebagai hash bcrypt, bukan teks asli. Setelah **5x salah PIN**, akun dikunci **5 menit**.
- Data selalu disimpan di HP dulu, lalu dikirim ke Supabase. Kalau offline, data menunggu di antrean dan dikirim otomatis saat online lagi.
- Saat login, data online disalin ke HP. Data lama yang hanya ada di HP ikut dikirim ke online.
- Murid hanya bisa membaca dan mengubah datanya sendiri. Semua tabel dikunci, dan aplikasi hanya bisa lewat fungsi `nc_*` di [`supabase/schema.sql`](supabase/schema.sql).
- Akun **baru** hanya bisa dibuat saat online. Murid yang pernah login di HP itu tetap bisa masuk saat offline.

**Langkah memasang (sekali saja)**
1. Buat project gratis di [supabase.com](https://supabase.com). Pilih region **Southeast Asia (Singapore)**.
2. Buka **SQL Editor**, tempel seluruh isi `supabase/schema.sql`, lalu klik **Run**.
3. Buka **Project Settings → API Keys**, salin **Project URL** dan **publishable key** (atau *anon key*). Isi keduanya ke `js/cloud-config.js`:
   ```js
   export const CLOUD_CONFIG = Object.freeze({
     url: 'https://xxxxxxxx.supabase.co',
     anonKey: 'sb_publishable_xxxxxxxx',
   });
   ```
   Kunci ini memang publik dan aman ada di kode. **Jangan** pernah memasukkan *secret key* / *service_role key*.
4. Buat akun guru:
   - **Authentication → Users → Add user**: isi email & password guru, centang *Auto Confirm User*.
   - Di **SQL Editor** jalankan (ganti nama & email):
     ```sql
     insert into public.guru (user_id, nama)
     select id, 'Nama Guru' from auth.users where email = 'guru@sekolah.sch.id'
     on conflict (user_id) do update set nama = excluded.nama;
     ```
5. Supaya murid tidak bisa mendaftar akun email sendiri lewat Supabase Auth, matikan **Authentication → Sign In / Providers → Allow new users to sign up**. Login murid tidak memakai fitur ini, jadi tetap jalan.
6. Commit & push. Setelah ter-deploy, guru membuka **`/guru.html`** (mis. `https://pwa-bukit-aksara.vercel.app/guru.html`) untuk melihat rekap dan mengunduh CSV untuk Excel.

**Hal yang perlu diingat**
- Data berisi tinggi, berat, dan status gizi anak, termasuk data pribadi anak (UU No. 27/2022 tentang Pelindungan Data Pribadi). Pakai nama panggilan, minta izin sekolah atau orang tua, dan batasi siapa saja yang jadi guru di tabel `guru`.
- Menghapus data murid: **Table Editor → murid** lalu hapus barisnya. Data, sesi, dan riwayatnya ikut terhapus.
- Murid lupa PIN: hapus baris murid itu lalu daftar ulang. Atau ganti PIN-nya lewat SQL Editor:
  ```sql
  update public.murid set pin_hash = extensions.crypt('1234', extensions.gen_salt('bf', 8)), gagal_masuk = 0, kunci_sampai = null
  where nama_login = 'budi';
  ```
- Project Supabase gratis akan dijeda kalau tidak dipakai 7 hari. Buka dashboard untuk mengaktifkannya lagi.

---

## Cara Deploy (Hosting Gratis untuk Sekolah)

Karena seluruh aplikasi berupa berkas statis HTML/CSS/JS tanpa proses *build*, folder `pwa-bukit-aksara/` dapat langsung diunggah ke:
- **GitHub Pages** (aktifkan Pages pada folder/branch yang berisi `pwa-bukit-aksara`)
- **Netlify / Cloudflare Pages / Vercel** (unggah langsung folder `pwa-bukit-aksara`)
- **Firebase Hosting** (`public: "."` di dalam `pwa-bukit-aksara`)

Semua jalur aset dan Service Worker memakai path relatif (`./`), sehingga tetap berfungsi baik di domain utama (`https://contoh.web.app/`) maupun di subfolder (`https://username.github.io/pwa-bukit-aksara/`).

---

## Cara Memasang sebagai Aplikasi (Install PWA)

- **Android (Chrome/Edge):** Buka tautan web CekGizi, lalu tekan tombol **Pasang** di ActionBar atau menu browser **⋮ &rarr; Tambahkan ke layar utama / Install app**.
- **iOS / iPadOS (Safari):** Buka tautan di Safari, tekan ikon **Bagikan (Share)** lalu pilih **Add to Home Screen (Tambah ke Layar Utama)**.
- **Desktop / Chromebook (Chrome/Edge):** Klik tombol **Pasang** di ActionBar atau ikon instalasi pada bilah alamat browser.
