/**
 * Pure domain logic for NutriCheck (`NutriCheck_Acuan9` parity).
 * Covers Screen1 login/PIN validation, Screen2 biodata validation,
 * Screen3 TKPI Kemenkes 2020 breakfast menu calculations,
 * ScreenStatusGizi BMI (IMT) & Permenkes RI No. 28/2019 + No. 41/2014 AKG evaluation,
 * and Screen5 chart point validation.
 */

export const MENU_ITEMS = Object.freeze([
  Object.freeze({
    id: 'cbNasi',
    shortName: 'Nasi',
    label: 'Nasi (¾ gelas = 100 g)',
    kalori: 180,
    protein: 3.0,
    karbohidrat: 39.8,
    lemak: 0.3,
  }),
  Object.freeze({
    id: 'cbSayurSop',
    shortName: 'Sayur Sop',
    label: 'Sayur Sop (1 gelas = 100 g)',
    kalori: 27,
    protein: 1.3,
    karbohidrat: 1.0,
    lemak: 2.0,
  }),
  Object.freeze({
    id: 'cbSusu',
    shortName: 'Susu',
    label: 'Susu (1 gelas = 200 g)',
    kalori: 122,
    protein: 6.4,
    karbohidrat: 8.6,
    lemak: 7.0,
  }),
  Object.freeze({
    id: 'cbAyamGoreng',
    shortName: 'Ayam Goreng',
    label: 'Ayam Goreng (1 potong sedang = 40 g)',
    kalori: 98.4,
    protein: 15.2,
    karbohidrat: 0.3,
    lemak: 3.6,
  }),
  Object.freeze({
    id: 'cbBuah',
    shortName: 'Buah Pisang',
    label: 'Buah Pisang Ambon (1 buah sedang = 50 g)',
    kalori: 54,
    protein: 0.5,
    karbohidrat: 12.2,
    lemak: 0.4,
  }),
]);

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
  return n.toFixed(places);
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

  if (tinggiMeter > 0) {
    imt = numBerat / (tinggiMeter * tinggiMeter);
    nilaiImtText = `${formatDecimal(imt, 1)} kg/m²`;
    if (imt < 18.5) {
      kategoriImt = 'Kurus';
    } else if (imt < 25) {
      kategoriImt = 'Normal';
    } else if (imt < 30) {
      kategoriImt = 'Kelebihan berat badan';
    } else {
      kategoriImt = 'Obesitas';
    }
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
    kategoriImt,
    asupanKalori: numAsupan,
    persenAkg,
    statusAkg,
    saranAkg,
    statusTone,
  };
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

  return {
    ok: true,
    hari: Math.round(hari),
    kalori: round2(kalori),
  };
}
