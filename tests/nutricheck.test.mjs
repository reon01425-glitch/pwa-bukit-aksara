import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { TinyDB } from '../js/tinydb.js';
import {
  MENU_ITEMS,
  calculateMenuTotals,
  evaluateStatusGizi,
  formatDecimal,
  validateBiodata,
  validateChartPoint,
  validateLogin,
} from '../js/nutrition.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function createMockStorage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key(index) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

test('TinyDB: storeValue, getValue, default fallback, leading-zero PIN, tag isolation, snapshot', () => {
  const storage = createMockStorage();
  const db = new TinyDB('NutriCheckDB', storage);

  assert.equal(db.getValue('sesiAktif', ''), '');
  db.storeValue('akun_budi', '0123');
  db.storeValue('sesiAktif', 'budi');
  db.storeValue('budi_riwayatKalori', [
    [1, 302],
    [2, 481.4],
  ]);

  // Re-hydrate a second TinyDB instance from same storage to verify persistence
  const db2 = new TinyDB('NutriCheckDB', storage);
  assert.equal(db2.getValue('akun_budi', ''), '0123');
  assert.equal(db2.getValue('sesiAktif', ''), 'budi');
  assert.deepEqual(db2.getValue('budi_riwayatKalori', []), [
    [1, 302],
    [2, 481.4],
  ]);
  assert.equal(db2.getValue('missing_tag', 'fallback'), 'fallback');

  const snapshot = db2.getSnapshot();
  assert.deepEqual(
    snapshot.map((e) => e.tag),
    ['akun_budi', 'budi_riwayatKalori', 'sesiAktif']
  );

  db2.clearTag('sesiAktif');
  assert.equal(db2.getValue('sesiAktif', ''), '');
});

test('Screen1: validateLogin checks empty, digits-only, 4-char length, lowercase trim, leading zero', () => {
  assert.deepEqual(validateLogin('   ', '1234'), {
    ok: false,
    field: 'nama',
    message: 'Nama belum diisi!',
  });
  assert.deepEqual(validateLogin('Budi', ''), {
    ok: false,
    field: 'pin',
    message: 'PIN belum diisi!',
  });
  assert.deepEqual(validateLogin('Budi', '12ab'), {
    ok: false,
    field: 'pin',
    message: 'PIN harus berupa angka!',
  });
  assert.deepEqual(validateLogin('Budi', '123'), {
    ok: false,
    field: 'pin',
    message: 'PIN harus 4 angka!',
  });
  assert.deepEqual(validateLogin('  BuDi  ', '0123'), {
    ok: true,
    namaBersih: 'budi',
    pin: '0123',
  });
});

test('Screen2: validateBiodata checks all 12 branches & age 4..12 boundaries', () => {
  const base = {
    nama: 'Budi Santoso',
    usia: '11',
    tinggi: '145',
    berat: '38',
    jenisKelamin: 'Laki-laki',
  };

  assert.equal(validateBiodata({ ...base, nama: '' }).message, 'Nama belum diisi!');
  assert.equal(validateBiodata({ ...base, usia: '' }).message, 'Usia belum diisi!');
  assert.equal(validateBiodata({ ...base, tinggi: '' }).message, 'Tinggi badan belum diisi!');
  assert.equal(validateBiodata({ ...base, berat: '' }).message, 'Berat badan belum diisi!');
  assert.equal(validateBiodata({ ...base, jenisKelamin: '' }).message, 'Jenis kelamin belum dipilih!');
  assert.equal(validateBiodata({ ...base, usia: 'abc' }).message, 'Usia harus berupa angka!');
  assert.equal(validateBiodata({ ...base, tinggi: 'abc' }).message, 'Tinggi badan harus berupa angka!');
  assert.equal(validateBiodata({ ...base, berat: 'abc' }).message, 'Berat badan harus berupa angka!');
  assert.equal(validateBiodata({ ...base, usia: '0' }).message, 'Usia harus lebih dari 0!');
  assert.equal(validateBiodata({ ...base, tinggi: '-10' }).message, 'Tinggi badan harus lebih dari 0!');
  assert.equal(validateBiodata({ ...base, berat: '0' }).message, 'Berat badan harus lebih dari 0!');
  assert.match(validateBiodata({ ...base, usia: '3' }).message, /4–12 tahun/);
  assert.match(validateBiodata({ ...base, usia: '13' }).message, /4–12 tahun/);

  assert.equal(validateBiodata({ ...base, usia: '4' }).ok, true);
  assert.equal(validateBiodata({ ...base, usia: '12', berat: '38,5' }).data.berat, 38.5);
});

test('Screen3: TKPI menu totals and empty selection guard', () => {
  assert.equal(MENU_ITEMS.length, 5);
  assert.deepEqual(calculateMenuTotals([]), {
    ok: false,
    message: 'Pilih minimal satu menu sarapan!',
    jumlahDipilih: 0,
    totalKalori: 0,
    totalProtein: 0,
    totalKarbohidrat: 0,
    totalLemak: 0,
    dipilihNames: [],
  });

  // All 5 items checked
  const all = calculateMenuTotals(MENU_ITEMS.map((i) => i.id));
  assert.equal(all.ok, true);
  assert.equal(all.jumlahDipilih, 5);
  assert.equal(all.totalKalori, 481.4);
  assert.equal(all.totalProtein, 26.4);
  assert.equal(all.totalKarbohidrat, 61.9);
  assert.equal(all.totalLemak, 13.3);
  assert.equal(formatDecimal(all.totalKalori, 0), '481');
});

test('ScreenStatusGizi: AKG targets by age/gender, IMT categories, and AKG thresholds', () => {
  // Age < 7 -> 1400 * 0.25 = 350
  const age6 = evaluateStatusGizi({
    usia: 6,
    jenisKelamin: 'Perempuan',
    tinggiBadan: 115,
    beratBadan: 20,
    asupanKalori: 245, // exactly 70.0% of 350
  });
  assert.equal(age6.targetAkgHarian, 1400);
  assert.equal(age6.targetAkgSarapan, 350);
  assert.equal(age6.persenAkg, 70);
  assert.equal(age6.statusAkg, 'CUKUP (Seimbang)');
  assert.equal(age6.kategoriImt, 'Kurus');

  // Age 7..9 -> 1650 * 0.25 = 412.5
  const age8 = evaluateStatusGizi({
    usia: 8,
    jenisKelamin: 'Laki-laki',
    tinggiBadan: 130,
    beratBadan: 30,
    asupanKalori: 200, // < 70%
  });
  assert.equal(age8.targetAkgHarian, 1650);
  assert.equal(age8.targetAkgSarapan, 412.5);
  assert.equal(age8.statusAkg, 'KURANG (Defisit Energi)');
  assert.equal(age8.kategoriImt, 'Kurus');

  // Age 11 Male -> 2000 * 0.25 = 500; 100% boundary = 500 -> CUKUP
  const boy11Exact100 = evaluateStatusGizi({
    usia: 11,
    jenisKelamin: 'Laki-laki',
    tinggiBadan: 145,
    beratBadan: 42,
    asupanKalori: 500,
  });
  assert.equal(boy11Exact100.targetAkgHarian, 2000);
  assert.equal(boy11Exact100.targetAkgSarapan, 500);
  assert.equal(boy11Exact100.persenAkg, 100);
  assert.equal(boy11Exact100.statusAkg, 'CUKUP (Seimbang)');
  assert.equal(boy11Exact100.kategoriImt, 'Normal');

  // Age 11 Female -> 1900 * 0.25 = 475; 481.4 / 475 = 101.3% -> BERLEBIH
  const girl11Surplus = evaluateStatusGizi({
    usia: 11,
    jenisKelamin: 'Perempuan',
    tinggiBadan: 140,
    beratBadan: 60, // IMT = 30.6 -> Obesitas
    asupanKalori: 481.4,
  });
  assert.equal(girl11Surplus.targetAkgHarian, 1900);
  assert.equal(girl11Surplus.targetAkgSarapan, 475);
  assert.equal(girl11Surplus.statusAkg, 'BERLEBIH (Surplus Energi)');
  assert.equal(girl11Surplus.kategoriImt, 'Obesitas');
});

test('Screen5: validateChartPoint supports decimals and rejects empty/invalid inputs', () => {
  assert.equal(validateChartPoint('1', '').message, 'Silakan isi angka kalori terlebih dahulu!');
  assert.equal(validateChartPoint('0', '300').ok, false);
  assert.deepEqual(validateChartPoint('1', '481.4'), {
    ok: true,
    hari: 1,
    kalori: 481.4,
  });
});

test('PWA Manifest & Service Worker precache files all exist on disk and are valid', () => {
  const manifestPath = path.join(ROOT_DIR, 'manifest.webmanifest');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.id, './');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

  for (const icon of manifest.icons) {
    const iconFile = path.resolve(ROOT_DIR, icon.src);
    assert.ok(fs.existsSync(iconFile), `Missing manifest icon: ${icon.src}`);
    assert.ok(fs.statSync(iconFile).size > 0, `Empty manifest icon: ${icon.src}`);
  }

  const swSource = fs.readFileSync(path.join(ROOT_DIR, 'sw.js'), 'utf8');
  const arrayMatch = swSource.match(/PRECACHE_ASSETS\s*=\s*\[([\s\S]*?)\]/);
  assert.ok(arrayMatch, 'PRECACHE_ASSETS array missing in sw.js');
  const entries = Array.from(arrayMatch[1].matchAll(/'([^']+)'/g)).map((m) => m[1]);
  assert.ok(entries.length >= 15);

  for (const rel of entries) {
    const target = rel === './' ? path.join(ROOT_DIR, 'index.html') : path.resolve(ROOT_DIR, rel);
    assert.ok(fs.existsSync(target), `Missing precache asset: ${rel}`);
    assert.ok(fs.statSync(target).size > 0, `Empty precache asset: ${rel}`);
  }
});
