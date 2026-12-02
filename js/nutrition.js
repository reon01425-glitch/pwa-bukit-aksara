/**
 * Pure domain logic for NutriCheck (`NutriCheck_Acuan9` parity).
 * Covers Screen1 login/PIN validation, Screen2 biodata validation,
 * Screen3 TKPI Kemenkes 2020 breakfast menu calculations,
 * ScreenStatusGizi IMT menurut umur (Permenkes RI No. 2/2020) & AKG Permenkes RI No. 28/2019 + No. 41/2014,
 * and Screen5 chart point validation.
 */

import { LMS_BULAN_AKHIR, LMS_BULAN_AWAL, LMS_IMT_LAKI, LMS_IMT_PEREMPUAN } from './imt-anak-lms.js';

/**
 * Kategori menu bekal sesuai daftar yang disepakati murid SD Bukit Aksara.
 */
export const MENU_CATEGORIES = Object.freeze([
  Object.freeze({ id: 'karbohidrat', title: 'Makanan Pokok (Karbohidrat)' }),
  Object.freeze({ id: 'lauk', title: 'Lauk Pauk' }),
  Object.freeze({ id: 'sayur', title: 'Sayur' }),
  Object.freeze({ id: 'buah', title: 'Buah' }),
  Object.freeze({ id: 'minuman', title: 'Minuman' }),
  Object.freeze({ id: 'snack', title: 'Snack / Jajanan' }),
]);

/**
 * Daftar menu bekal (1 porsi).
 *
 * Cara menghitung: nilai gizi per 100 g dari TKPI Kemenkes 2020 × (berat porsi / 100).
 * Berat porsi dari tabel penukar Permenkes RI No. 41/2014; yang tidak ada di tabel diberi `porsiEstimasi: true`.
 *
 * `sumber` = bahan TKPI yang dipakai sebagai PERWAKILAN. Nama yang tampil di layar (`shortName`)
 * tetap memakai nama yang disepakati murid, mis. "Makanan kemasan" dihitung dengan data biskuit.
 */
function menu(item) {
  return Object.freeze(item);
}

export const MENU_ITEMS = Object.freeze([
  // ---------- KARBOHIDRAT (1 porsi = penukar nasi, Permenkes 41/2014) ----------
  menu({
    id: 'cbNasi', kategori: 'karbohidrat', shortName: 'Nasi putih', porsi: '¾ gelas', gram: 100,
    kalori: 180, protein: 3.0, karbohidrat: 39.8, lemak: 0.3,
    sumber: 'TKPI AP001 Nasi',
  }),
  menu({
    id: 'cbNasiMerah', kategori: 'karbohidrat', shortName: 'Nasi merah', porsi: '¾ gelas', gram: 100,
    kalori: 149, protein: 2.8, karbohidrat: 32.5, lemak: 0.4,
    sumber: 'TKPI AP005 Nasi beras merah',
  }),
  menu({
    id: 'cbNasiGoreng', kategori: 'karbohidrat', shortName: 'Nasi goreng', porsi: '¾ gelas', gram: 100,
    kalori: 207, protein: 3.5, karbohidrat: 37.1, lemak: 5.0,
    sumber: 'TKPI AP091 Nasi minyak (perwakilan; nasi goreng tidak ada di TKPI)',
  }),
  menu({
    id: 'cbRoti', kategori: 'karbohidrat', shortName: 'Roti', porsi: '3 iris', gram: 70,
    kalori: 173.6, protein: 5.6, karbohidrat: 35.0, lemak: 0.8,
    sumber: 'TKPI AP024 Roti putih',
  }),
  menu({
    id: 'cbMie', kategori: 'karbohidrat', shortName: 'Mie', porsi: '2 gelas', gram: 200,
    kalori: 172, protein: 1.2, karbohidrat: 28.0, lemak: 6.6,
    sumber: 'TKPI AP021 Mi basah',
  }),

  // ---------- LAUK (porsi: penukar lauk hewani, Permenkes 41/2014) ----------
  menu({
    id: 'cbTelur', kategori: 'lauk', shortName: 'Telur', porsi: '1 butir', gram: 55,
    kalori: 138.1, protein: 9.0, karbohidrat: 0.8, lemak: 10.7,
    sumber: 'TKPI HP001 Telur ayam dadar, masakan',
  }),
  menu({
    id: 'cbAyamGoreng', kategori: 'lauk', shortName: 'Ayam', porsi: '1 potong sedang', gram: 40,
    kalori: 98.4, protein: 15.2, karbohidrat: 0.3, lemak: 3.6,
    sumber: 'TKPI FP029 Ayam goreng pasundan, dada',
  }),
  menu({
    id: 'cbIkan', kategori: 'lauk', shortName: 'Ikan', porsi: '1 potong sedang', gram: 40,
    kalori: 57.6, protein: 7.0, karbohidrat: 1.7, lemak: 2.5,
    sumber: 'TKPI GP024 Ikan patin, bakar',
  }),
  menu({
    id: 'cbNugget', kategori: 'lauk', shortName: 'Nugget', porsi: '3 potong', gram: 50, porsiEstimasi: true,
    kalori: 135, protein: 6.2, karbohidrat: 9.7, lemak: 8.0,
    sumber: 'TKPI GP061 Fillet o-fish (perwakilan olahan berlapis tepung; nugget tidak ada di TKPI)',
  }),
  menu({
    id: 'cbSosis', kategori: 'lauk', shortName: 'Sosis', porsi: '½ potong', gram: 50,
    kalori: 224, protein: 7.3, karbohidrat: 1.1, lemak: 21.2,
    sumber: 'TKPI FP016 Sapi, daging, sosis (Worst)',
  }),
  menu({
    id: 'cbDaging', kategori: 'lauk', shortName: 'Daging', porsi: '1 potong sedang', gram: 35,
    kalori: 67.6, protein: 7.9, karbohidrat: 2.7, lemak: 2.8,
    sumber: 'TKPI FP062 Rendang sapi, masakan',
  }),

  // ---------- SAYUR (1 porsi = 1 gelas = 100 g, Permenkes 41/2014) ----------
  menu({
    id: 'cbSayurBening', kategori: 'sayur', shortName: 'Sayur bening', porsi: '1 gelas', gram: 100,
    kalori: 23, protein: 1.2, karbohidrat: 3.7, lemak: 0.6,
    sumber: 'TKPI DP002 Bayam, rebus',
  }),
  menu({
    id: 'cbTumisSayur', kategori: 'sayur', shortName: 'Tumis sayur', porsi: '1 gelas', gram: 100,
    kalori: 48, protein: 1.4, karbohidrat: 2.6, lemak: 4.2,
    sumber: 'TKPI DP059 Tumis bayam bersantan',
  }),
  menu({
    id: 'cbLalapan', kategori: 'sayur', shortName: 'Lalapan', porsi: '1 gelas', gram: 100,
    kalori: 8, protein: 0.2, karbohidrat: 1.4, lemak: 0.2,
    sumber: 'TKPI DR109 Ketimun, segar',
  }),

  // ---------- BUAH (porsi: penukar buah, Permenkes 41/2014) ----------
  menu({
    id: 'cbBuah', kategori: 'buah', shortName: 'Pisang', porsi: '1 buah sedang', gram: 50,
    kalori: 54, protein: 0.5, karbohidrat: 12.2, lemak: 0.4,
    sumber: 'TKPI ER074 Pisang ambon, segar',
  }),
  menu({
    id: 'cbJeruk', kategori: 'buah', shortName: 'Jeruk', porsi: '2 buah sedang', gram: 100,
    kalori: 45, protein: 0.9, karbohidrat: 11.2, lemak: 0.2,
    sumber: 'TKPI ER039 Jeruk manis, segar',
  }),
  menu({
    id: 'cbApel', kategori: 'buah', shortName: 'Apel', porsi: '1 buah kecil', gram: 85,
    kalori: 49.3, protein: 0.3, karbohidrat: 12.7, lemak: 0.3,
    sumber: 'TKPI ER004 Apel, segar',
  }),
  menu({
    id: 'cbSemangka', kategori: 'buah', shortName: 'Semangka', porsi: '2 potong sedang', gram: 180,
    kalori: 50.4, protein: 0.9, karbohidrat: 12.4, lemak: 0.4,
    sumber: 'TKPI ER105 Semangka, segar',
  }),
  menu({
    id: 'cbPear', kategori: 'buah', shortName: 'Pear', porsi: '½ buah sedang', gram: 85,
    kalori: 49.3, protein: 0.3, karbohidrat: 12.7, lemak: 0.3,
    sumber: 'TKPI ER004 Apel, segar (perwakilan; pir tidak ada di TKPI)',
  }),
  menu({
    id: 'cbMangga', kategori: 'buah', shortName: 'Mangga', porsi: '¾ buah besar', gram: 90,
    kalori: 41.4, protein: 0.4, karbohidrat: 10.7, lemak: 0.2,
    sumber: 'TKPI ER058 Mangga harumanis, segar',
  }),
  menu({
    id: 'cbMelon', kategori: 'buah', shortName: 'Melon', porsi: '1 potong', gram: 90,
    kalori: 33.3, protein: 0.5, karbohidrat: 7.0, lemak: 0.4,
    sumber: 'TKPI ER067 Melon, segar',
  }),
  menu({
    id: 'cbAnggur', kategori: 'buah', shortName: 'Anggur', porsi: '20 buah sedang', gram: 165,
    kalori: 49.5, protein: 0.8, karbohidrat: 11.2, lemak: 0.3,
    sumber: 'TKPI ER002 Anggur hutan, segar (satu-satunya anggur di TKPI)',
  }),
  menu({
    id: 'cbPepaya', kategori: 'buah', shortName: 'Pepaya', porsi: '1 potong besar', gram: 100,
    kalori: 46, protein: 0.5, karbohidrat: 12.2, lemak: 0.1,
    sumber: 'TKPI ER073 Pepaya, segar',
  }),
  menu({
    id: 'cbKelengkeng', kategori: 'buah', shortName: 'Kelengkeng', porsi: '10 buah', gram: 75, porsiEstimasi: true,
    kalori: 51.8, protein: 0.7, karbohidrat: 13.6, lemak: 0.1,
    sumber: 'TKPI ER097 Rambutan, segar (perwakilan; kelengkeng tidak ada di TKPI); porsi disamakan dengan leci',
  }),
  menu({
    id: 'cbStrawberry', kategori: 'buah', shortName: 'Strawberry', porsi: '4 buah besar', gram: 215,
    kalori: 79.6, protein: 1.7, karbohidrat: 17.8, lemak: 1.1,
    sumber: 'TKPI ER005 Arbai (stroberi), segar',
  }),

  // ---------- MINUMAN ----------
  menu({
    id: 'cbAirPutih', kategori: 'minuman', shortName: 'Air putih', porsi: '1 gelas', gram: 200,
    kalori: 0, protein: 0, karbohidrat: 0, lemak: 0,
    sumber: 'Air tidak mengandung energi',
  }),
  menu({
    id: 'cbSusu', kategori: 'minuman', shortName: 'Susu', porsi: '1 gelas', gram: 200,
    kalori: 122, protein: 6.4, karbohidrat: 8.6, lemak: 7.0,
    sumber: 'TKPI JR006 Susu sapi, segar',
  }),
  menu({
    id: 'cbJus', kategori: 'minuman', shortName: 'Jus', porsi: '1 gelas', gram: 200, porsiEstimasi: true,
    kalori: 90, protein: 1.8, karbohidrat: 22.4, lemak: 0.4,
    sumber: 'TKPI ER039 Jeruk manis, segar (perwakilan jus buah tanpa gula tambahan)',
  }),
  menu({
    id: 'cbMinumanKemasan', kategori: 'minuman', shortName: 'Minuman kemasan', porsi: '1 kemasan', gram: 20, porsiEstimasi: true,
    kalori: 78.8, protein: 0, karbohidrat: 18.8, lemak: 0,
    sumber: 'TKPI MP007 Gula putih, 1 sdm = 20 g (perwakilan gula dalam minuman manis kemasan)',
  }),

  // ---------- SNACK ----------
  menu({
    id: 'cbPuding', kategori: 'snack', shortName: 'Puding', porsi: '1 cup', gram: 100, porsiEstimasi: true,
    kalori: 111, protein: 2.7, karbohidrat: 17.8, lemak: 3.0,
    sumber: 'Resep perwakilan: TKPI JR006 Susu sapi 85 g + MP007 Gula putih 15 g',
  }),
  menu({
    id: 'cbMakananKemasan', kategori: 'snack', shortName: 'Makanan kemasan', porsi: '1 bungkus kecil', gram: 40,
    kalori: 183.2, protein: 2.8, karbohidrat: 30.0, lemak: 5.8,
    sumber: 'TKPI AP029 Biskuit (perwakilan); porsi penukar biskuit 4 buah besar = 40 g',
  }),
  menu({
    id: 'cbMakananBasah', kategori: 'snack', shortName: 'Makanan basah', porsi: '5 buah', gram: 50, porsiEstimasi: true,
    kalori: 107.5, protein: 1.9, karbohidrat: 20.9, lemak: 1.9,
    sumber: 'TKPI AP058 Kelepon, kue (perwakilan kue basah)',
  }),
  menu({
    id: 'cbPermen', kategori: 'snack', shortName: 'Permen', porsi: '3 butir', gram: 10, porsiEstimasi: true,
    kalori: 39.4, protein: 0, karbohidrat: 9.4, lemak: 0,
    sumber: 'TKPI MP007 Gula putih (perwakilan; permen hampir seluruhnya gula)',
  }),
]);

/**
 * Teks label checkbox, mis. "Nasi putih (¾ gelas = 100 g)".
 * @param {{ shortName: string, porsi: string, gram: number, porsiEstimasi?: boolean, kategori: string }} item
 */
export function menuLabel(item) {
  const satuan = item.kategori === 'minuman' && item.id !== 'cbMinumanKemasan' ? 'ml' : 'g';
  if (item.id === 'cbMinumanKemasan') return `${item.shortName} (${item.porsi} ± 200 ml)`;
  const kira = item.porsiEstimasi ? '± ' : '';
  return `${item.shortName} (${item.porsi} = ${kira}${item.gram} ${satuan})`;
}

/**
 * Round to at most 2 decimals to prevent IEEE-754 floating-point drift (e.g. 0.3 + 2.0 + 0.4).
 * @param {number} value
 * @returns {number}
 */
export function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Format decimal numbers matching MIT App Inventor `format as decimal (num, places)`.
 * @param {number} num
 * @param {number} places
 * @returns {string}
 */
export function formatDecimal(num, places = 1) {
  const n = Number(num);
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  }).format(n);
}

/**
 * Format angka gaya Indonesia tanpa memaksa jumlah desimal (395.1 -> "395,1", 2000 -> "2.000").
 */
export function formatAngka(num, maxPlaces = 2) {
  const n = Number(num);
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: maxPlaces }).format(n);
}

/**
 * Parse a numeric input string, allowing a single comma decimal separator (`38,5` -> `38.5`).
 * Rejects empty strings, whitespace-only, or malformed text.
 * @param {string | number | null | undefined} raw
 * @returns {number}
 */
export function parseNumericInput(raw) {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : Number.NaN;
  }
  const str = String(raw ?? '').trim();
  if (str === '') return Number.NaN;
  // Normalize single comma decimal separator if no dot is present
  const normalized = str.includes(',') && !str.includes('.') ? str.replace(',', '.') : str;
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(normalized)) {
    return Number.NaN;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

/**
 * Validate Screen1 login/auto-register inputs.
 * Exact parity with `Screen1.bky` `btnMasuk.Click`.
 * @param {string} rawNama
 * @param {string} rawPin
 * @returns {{ ok: true, namaBersih: string, pin: string } | { ok: false, field: 'nama' | 'pin', message: string }}
 */
export function validateLogin(rawNama, rawPin) {
  const namaBersih = String(rawNama ?? '').trim().toLowerCase();
  const pin = String(rawPin ?? '').trim();

  if (namaBersih === '') {
    return { ok: false, field: 'nama', message: 'Nama belum diisi!' };
  }
  // Data disimpan dengan label `akun_<nama>` (PIN) dan `<nama>_<isian>` (biodata).
  // Nama "akun" atau nama ber-"_" bisa menimpa PIN murid lain, mis. murid "akun"
  // menyimpan nama lengkapnya di `akun_nama` = label PIN milik murid "nama".
  if (namaBersih.includes('_')) {
    return { ok: false, field: 'nama', message: 'Nama tidak boleh memakai garis bawah ( _ ).' };
  }
  if (namaBersih === 'akun') {
    return { ok: false, field: 'nama', message: 'Nama "akun" tidak bisa dipakai. Coba nama lain.' };
  }
  if (pin === '') {
    return { ok: false, field: 'pin', message: 'PIN belum diisi!' };
  }
  if (!/^\d+$/.test(pin)) {
    return { ok: false, field: 'pin', message: 'PIN harus berupa angka!' };
  }
  if (pin.length !== 4) {
    return { ok: false, field: 'pin', message: 'PIN harus 4 angka!' };
  }

  return { ok: true, namaBersih, pin };
}

/**
 * Rentang tinggi & berat yang masih masuk akal untuk anak 4–12 tahun
 * (kira-kira −5 SD umur 4 th s.d. jauh di atas +5 SD umur 12 th, standar WHO).
 * Di luar rentang ini hampir pasti salah ketik, mis. 1 cm atau 900 kg.
 */
export const BATAS_TINGGI_CM = Object.freeze({ min: 80, max: 200 });
export const BATAS_BERAT_KG = Object.freeze({ min: 8, max: 150 });

/**
 * Validate Screen2 student biodata form.
 * Exact parity with all 12 branches in `Screen2.bky` `btnLanjut.Click`.
 * @param {{ nama: string, usia: string | number, tinggi: string | number, berat: string | number, jenisKelamin: string }} input
 */
export function validateBiodata({ nama, usia, tinggi, berat, jenisKelamin }) {
  const cleanNama = String(nama ?? '').trim();
  const rawUsia = String(usia ?? '').trim();
  const rawTinggi = String(tinggi ?? '').trim();
  const rawBerat = String(berat ?? '').trim();
  const cleanJK = String(jenisKelamin ?? '').trim();

  if (cleanNama === '') {
    return { ok: false, field: 'nama', message: 'Nama belum diisi!' };
  }
  if (rawUsia === '') {
    return { ok: false, field: 'usia', message: 'Usia belum diisi!' };
  }
  if (rawTinggi === '') {
    return { ok: false, field: 'tinggi', message: 'Tinggi badan belum diisi!' };
  }
  if (rawBerat === '') {
    return { ok: false, field: 'berat', message: 'Berat badan belum diisi!' };
  }
  if (cleanJK === '') {
    return { ok: false, field: 'jenisKelamin', message: 'Jenis kelamin belum dipilih!' };
  }

  const numUsia = parseNumericInput(rawUsia);
  if (Number.isNaN(numUsia)) {
    return { ok: false, field: 'usia', message: 'Usia harus berupa angka!' };
  }
  const numTinggi = parseNumericInput(rawTinggi);
  if (Number.isNaN(numTinggi)) {
    return { ok: false, field: 'tinggi', message: 'Tinggi badan harus berupa angka!' };
  }
  const numBerat = parseNumericInput(rawBerat);
  if (Number.isNaN(numBerat)) {
    return { ok: false, field: 'berat', message: 'Berat badan harus berupa angka!' };
  }

  if (numUsia <= 0) {
    return { ok: false, field: 'usia', message: 'Usia harus lebih dari 0!' };
  }
  if (numTinggi <= 0) {
    return { ok: false, field: 'tinggi', message: 'Tinggi badan harus lebih dari 0!' };
  }
  if (numBerat <= 0) {
    return { ok: false, field: 'berat', message: 'Berat badan harus lebih dari 0!' };
  }

  if (numUsia < 4 || numUsia > 12) {
    return {
      ok: false,
      field: 'usia',
      message: 'Aplikasi ini untuk anak usia 4–12 tahun (rentang AKG anak, Permenkes 28/2019).',
    };
  }
  if (numTinggi < BATAS_TINGGI_CM.min || numTinggi > BATAS_TINGGI_CM.max) {
    return {
      ok: false,
      field: 'tinggi',
      message: `Tinggi badan harus antara ${BATAS_TINGGI_CM.min}–${BATAS_TINGGI_CM.max} cm. Cek lagi, mungkin salah ketik?`,
    };
  }
  if (numBerat < BATAS_BERAT_KG.min || numBerat > BATAS_BERAT_KG.max) {
    return {
      ok: false,
      field: 'berat',
      message: `Berat badan harus antara ${BATAS_BERAT_KG.min}–${BATAS_BERAT_KG.max} kg. Cek lagi, mungkin salah ketik?`,
    };
  }

  return {
    ok: true,
    data: {
      nama: cleanNama,
      usia: numUsia,
      tinggi: numTinggi,
      berat: numBerat,
      jenisKelamin: cleanJK,
    },
  };
}

/**
 * Sum nutritional values of selected breakfast menu items (Screen3).
 * @param {string[] | Set<string>} selectedIds
 */
export function calculateMenuTotals(selectedIds) {
  const selectedSet = selectedIds instanceof Set ? selectedIds : new Set(selectedIds ?? []);
  let jumlahDipilih = 0;
  let totalKalori = 0;
  let totalProtein = 0;
  let totalKarbohidrat = 0;
  let totalLemak = 0;
  const dipilihNames = [];

  for (const item of MENU_ITEMS) {
    if (selectedSet.has(item.id)) {
      jumlahDipilih += 1;
      totalKalori += item.kalori;
      totalProtein += item.protein;
      totalKarbohidrat += item.karbohidrat;
      totalLemak += item.lemak;
      dipilihNames.push(item.shortName);
    }
  }

  if (jumlahDipilih === 0) {
    return {
      ok: false,
      message: 'Pilih minimal satu menu sarapan!',
      jumlahDipilih: 0,
      totalKalori: 0,
      totalProtein: 0,
      totalKarbohidrat: 0,
      totalLemak: 0,
      dipilihNames: [],
    };
  }

  return {
    ok: true,
    jumlahDipilih,
    totalKalori: round2(totalKalori),
    totalProtein: round2(totalProtein),
    totalKarbohidrat: round2(totalKarbohidrat),
    totalLemak: round2(totalLemak),
    dipilihNames,
  };
}

/**
 * Umur dalam bulan penuh dari usia (tahun) yang diisi murid. Usia "11" dibaca 132 bulan.
 */
export function usiaKeBulan(usiaTahun) {
  return Math.round((Number(usiaTahun) || 0) * 12);
}

/**
 * Z-skor IMT menurut Umur (IMT/U) metode LMS WHO, seperti di Permenkes RI No. 2/2020.
 * z = ((IMT/M)^L − 1) / (L × S); untuk |z| > 3 dipakai rumus koreksi WHO (restricted application).
 * Hasil dibulatkan 2 desimal. NaN bila IMT, umur (4–12 th), atau jenis kelamin tidak valid.
 */
export function zScoreImtUmur(imt, usiaTahun, jenisKelamin) {
  const bulan = usiaKeBulan(usiaTahun);
  const tabel =
    jenisKelamin === 'Laki-laki' ? LMS_IMT_LAKI : jenisKelamin === 'Perempuan' ? LMS_IMT_PEREMPUAN : null;
  if (!tabel || !(imt > 0) || !Number.isFinite(imt) || bulan < LMS_BULAN_AWAL || bulan > LMS_BULAN_AKHIR) {
    return Number.NaN;
  }
  const [L, M, S] = tabel[bulan - LMS_BULAN_AWAL];
  const nilaiPadaSd = (sd) => M * (1 + L * S * sd) ** (1 / L);

  let z = ((imt / M) ** L - 1) / (L * S);
  if (z > 3) {
    const sd3 = nilaiPadaSd(3);
    z = 3 + (imt - sd3) / (sd3 - nilaiPadaSd(2));
  } else if (z < -3) {
    const sd3neg = nilaiPadaSd(-3);
    z = -3 + (imt - sd3neg) / (nilaiPadaSd(-2) - sd3neg);
  }
  return Math.round(z * 100) / 100 || 0; // hindari -0
}

/**
 * Kategori status gizi IMT/U, Permenkes RI No. 2/2020:
 *  - 0–60 bulan : <−3 gizi buruk; −3 s.d. <−2 gizi kurang; −2 s.d. +1 gizi baik;
 *                 >+1 s.d. +2 berisiko gizi lebih; >+2 s.d. +3 gizi lebih; >+3 obesitas.
 *  - 5–18 tahun : <−3 gizi buruk; −3 s.d. <−2 gizi kurang; −2 s.d. +1 gizi baik;
 *                 >+1 s.d. +2 gizi lebih; >+2 obesitas.
 * |z| > 5 menurut WHO hampir pasti salah ukur/salah ketik.
 */
export function kategoriImtUmur(z, usiaTahun) {
  if (!Number.isFinite(z)) return null;
  if (z < -5 || z > 5) return 'Data tidak wajar, cek lagi tinggi & berat badan';
  if (z < -3) return 'Gizi buruk';
  if (z < -2) return 'Gizi kurang';
  if (z <= 1) return 'Gizi baik (normal)';
  if (usiaKeBulan(usiaTahun) <= 60) {
    if (z <= 2) return 'Berisiko gizi lebih';
    if (z <= 3) return 'Gizi lebih';
    return 'Obesitas';
  }
  if (z <= 2) return 'Gizi lebih';
  return 'Obesitas';
}

/**
 * Compute daily & breakfast AKG targets (Permenkes RI No. 28/2019 & No. 41/2014),
 * BMI (IMT), and AKG fulfillment status (ScreenStatusGizi).
 * @param {{ usia: number | string, jenisKelamin: string, tinggiBadan: number | string, beratBadan: number | string, asupanKalori: number | string }} params
 */
export function evaluateStatusGizi({ usia, jenisKelamin, tinggiBadan, beratBadan, asupanKalori }) {
  const numUsia = Number(usia) || 0;
  const numTinggi = Number(tinggiBadan) || 0;
  const numBerat = Number(beratBadan) || 0;
  const numAsupan = Number(asupanKalori) || 0;

  let targetAkgHarian;
  if (numUsia < 7) {
    targetAkgHarian = 1400;
  } else if (numUsia < 10) {
    targetAkgHarian = 1650;
  } else if (jenisKelamin === 'Laki-laki') {
    targetAkgHarian = 2000;
  } else {
    targetAkgHarian = 1900;
  }

  const targetAkgSarapan = targetAkgHarian * 0.25;
  const tinggiMeter = numTinggi / 100;

  let imt = 0;
  let nilaiImtText = '-';
  let kategoriImt = 'Data tinggi badan belum ada';

  let zScoreImt = Number.NaN;

  if (tinggiMeter > 0 && numBerat > 0) {
    imt = numBerat / (tinggiMeter * tinggiMeter);
    nilaiImtText = `${formatDecimal(imt, 1)} kg/m²`;
    zScoreImt = zScoreImtUmur(imt, numUsia, jenisKelamin);
    kategoriImt = kategoriImtUmur(zScoreImt, numUsia) ?? 'Data usia/jenis kelamin belum lengkap';
  } else if (tinggiMeter > 0) {
    kategoriImt = 'Data berat badan belum ada';
  }

  const persenAkg = targetAkgSarapan > 0 ? (numAsupan / targetAkgSarapan) * 100 : 0;

  let statusAkg;
  let saranAkg;
  let statusTone;

  if (persenAkg < 70) {
    statusAkg = 'KURANG (Defisit Energi)';
    saranAkg =
      'Sarapanmu belum mencukupi kebutuhan energi pagi ini. Tambahkan sumber karbohidrat dan lauk berprotein seperti nasi atau ayam goreng.';
    statusTone = 'warning';
  } else if (persenAkg <= 100) {
    statusAkg = 'CUKUP (Seimbang)';
    saranAkg = 'Hebat! Sarapanmu seimbang dan tepat untuk energi belajarmu.';
    statusTone = 'success';
  } else {
    statusAkg = 'BERLEBIH (Surplus Energi)';
    saranAkg =
      'Hati-hati! Kalori sarapanmu melebihi anjuran. Kurangi gorengan, camilan berlemak, atau minuman berpemanis.';
    statusTone = 'danger';
  }

  return {
    targetAkgHarian,
    targetAkgSarapan,
    tinggiMeter,
    imt,
    nilaiImtText,
    zScoreImt,
    kategoriImt,
    asupanKalori: numAsupan,
    persenAkg,
    statusAkg,
    saranAkg,
    statusTone,
  };
}

const LAYAR_BUTUH_BIODATA = new Set(['Screen3', 'Screen4', 'ScreenStatusGizi']);
const LAYAR_BUTUH_MENU = new Set(['Screen4', 'ScreenStatusGizi']);

/**
 * Cek apakah sebuah layar boleh dibuka, mis. lewat bookmark, alamat `#ScreenStatusGizi`, atau tombol back.
 * - Menu, Hasil, dan Status butuh biodata yang lengkap & valid (diuji ulang dengan validateBiodata,
 *   jadi data lama yang salah ketik juga diarahkan untuk diperbaiki).
 * - Hasil dan Status juga butuh menu yang sudah dihitung (`totalKalori` tersimpan).
 * @param {string} layar nama layar tujuan
 * @param {{ biodata?: object, totalKalori?: unknown }} data isian tersimpan milik murid yang sedang masuk
 * @returns {{ ok: true } | { ok: false, redirect: string, message: string }}
 */
export function cekPrasyaratLayar(layar, { biodata = {}, totalKalori = '' } = {}) {
  if (LAYAR_BUTUH_BIODATA.has(layar) && !validateBiodata(biodata).ok) {
    return {
      ok: false,
      redirect: 'Screen2',
      message: 'Isi data dirimu dulu ya, supaya IMT dan target AKG bisa dihitung.',
    };
  }
  const sudahHitung = totalKalori !== '' && totalKalori !== null && totalKalori !== undefined;
  if (LAYAR_BUTUH_MENU.has(layar) && (!sudahHitung || !Number.isFinite(Number(totalKalori)))) {
    return {
      ok: false,
      redirect: 'Screen3',
      message: 'Pilih menu sarapanmu dulu, lalu tekan Lanjut.',
    };
  }
  return { ok: true };
}

/**
 * Validate Screen5 chart input entry (`txtHari` & `txtKalori`).
 * @param {string | number} rawHari
 * @param {string | number} rawKalori
 */
export function validateChartPoint(rawHari, rawKalori) {
  const cleanKalori = String(rawKalori ?? '').trim();
  if (cleanKalori === '') {
    return {
      ok: false,
      field: 'kalori',
      message: 'Silakan isi angka kalori terlebih dahulu!',
    };
  }
  const kalori = parseNumericInput(cleanKalori);
  if (Number.isNaN(kalori) || kalori < 0) {
    return {
      ok: false,
      field: 'kalori',
      message: 'Kalori harus berupa angka valid (0 atau lebih)!',
    };
  }

  const cleanHari = String(rawHari ?? '').trim();
  const hari = parseNumericInput(cleanHari);
  if (cleanHari === '' || Number.isNaN(hari) || hari <= 0) {
    return {
      ok: false,
      field: 'hari',
      message: 'Hari ke- harus berupa angka lebih dari 0!',
    };
  }
  // Hari ke- harus bilangan bulat; sebelumnya "0.4" dibulatkan menjadi hari ke-0
  if (!Number.isInteger(hari)) {
    return {
      ok: false,
      field: 'hari',
      message: 'Hari ke- harus bilangan bulat (1, 2, 3, ...)!',
    };
  }

  return {
    ok: true,
    hari,
    kalori: round2(kalori),
  };
}
