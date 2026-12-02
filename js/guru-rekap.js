/**
 * Logika murni halaman Rekap Guru (tanpa DOM): menyusun baris rekap & file CSV.
 */
import { evaluateStatusGizi, formatAngka, formatDecimal } from './nutrition.js';

/**
 * Ubah satu baris hasil nc_rekap_guru() jadi data siap tampil.
 * Status gizi dihitung ulang dari biodata terbaru, jadi tidak bergantung pada hasil lama yang tersimpan.
 * @param {{nama_login: string, dibuat?: string, diubah?: string|null, data?: object}} baris
 */
export function susunBarisRekap(baris) {
  const d = baris?.data && typeof baris.data === 'object' ? baris.data : {};
  const punyaBiodata = d.usia !== undefined && d.tinggiBadan !== undefined && d.beratBadan !== undefined;
  const punyaMenu = d.totalKalori !== undefined && d.totalKalori !== null && d.totalKalori !== '';
  const hasil = punyaBiodata
    ? evaluateStatusGizi({
        usia: d.usia,
        jenisKelamin: d.jenisKelamin,
        tinggiBadan: d.tinggiBadan,
        beratBadan: d.beratBadan,
        asupanKalori: d.totalKalori,
      })
    : null;
  const riwayat = Array.isArray(d.riwayatKalori) ? d.riwayatKalori : [];

  return {
    namaLogin: String(baris?.nama_login ?? ''),
    nama: d.nama ? String(d.nama) : '-',
    usia: d.usia !== undefined ? formatAngka(d.usia) : '-',
    jenisKelamin: d.jenisKelamin === 'Laki-laki' ? 'L' : d.jenisKelamin === 'Perempuan' ? 'P' : '-',
    tinggi: d.tinggiBadan !== undefined ? formatAngka(d.tinggiBadan) : '-',
    berat: d.beratBadan !== undefined ? formatAngka(d.beratBadan) : '-',
    imt: hasil && hasil.imt > 0 ? formatDecimal(hasil.imt, 1) : '-',
    zScore: hasil && Number.isFinite(hasil.zScoreImt) ? formatDecimal(hasil.zScoreImt, 2) : '-',
    statusGizi: hasil ? hasil.kategoriImt : 'Belum isi biodata',
    kalori: punyaMenu ? formatAngka(d.totalKalori, 1) : '-',
    persenAkg: hasil && punyaMenu ? formatDecimal(hasil.persenAkg, 1) : '-',
    statusEnergi: hasil && punyaMenu ? hasil.statusAkg : punyaMenu ? '-' : 'Belum pilih menu',
    jumlahCatatan: String(riwayat.length),
    diubah: formatTanggal(baris?.diubah ?? baris?.dibuat),
    perluPerhatian: Boolean(
      hasil && /buruk|kurang|lebih|Obesitas|tidak wajar/i.test(hasil.kategoriImt) && !/^Gizi baik/.test(hasil.kategoriImt)
    ),
  };
}

export function formatTanggal(nilai) {
  if (!nilai) return '-';
  const t = new Date(nilai);
  if (Number.isNaN(t.getTime())) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta',
  }).format(t);
}

export const KOLOM_CSV = Object.freeze([
  ['namaLogin', 'Nama login'],
  ['nama', 'Nama lengkap'],
  ['usia', 'Usia'],
  ['jenisKelamin', 'JK'],
  ['tinggi', 'Tinggi (cm)'],
  ['berat', 'Berat (kg)'],
  ['imt', 'IMT'],
  ['zScore', 'z-skor IMT/U'],
  ['statusGizi', 'Status gizi (IMT/U)'],
  ['kalori', 'Kalori sarapan (kkal)'],
  ['persenAkg', '% AKG sarapan'],
  ['statusEnergi', 'Status energi'],
  ['jumlahCatatan', 'Catatan grafik'],
  ['diubah', 'Terakhir diubah'],
]);

/** Satu sel CSV: diberi tanda kutip & dicegah dibaca sebagai rumus Excel (CSV injection). */
export function selCsv(nilai) {
  let teks = String(nilai ?? '');
  if (/^[=+\-@\t\r]/.test(teks) && !/^-?\d+([.,]\d+)?$/.test(teks)) teks = `'${teks}`;
  return `"${teks.replace(/"/g, '""')}"`;
}

/**
 * CSV untuk Excel berbahasa Indonesia: pemisah titik koma, angka koma desimal, BOM UTF-8.
 * @param {ReturnType<typeof susunBarisRekap>[]} barisRekap
 */
export function buatCsv(barisRekap) {
  const baris = [KOLOM_CSV.map(([, judul]) => selCsv(judul)).join(';')];
  for (const r of barisRekap) {
    baris.push(KOLOM_CSV.map(([kunci]) => selCsv(r[kunci])).join(';'));
  }
  return `﻿${baris.join('\r\n')}\r\n`;
}
