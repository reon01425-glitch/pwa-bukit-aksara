/**
 * Positive & negative testing lengkap untuk semua cabang logika murni CekGizi
 * (js/nutrition.js dan js/tinydb.js). Alur layar (app.js) diuji E2E di browser.
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { TinyDB } from '../js/tinydb.js';
import { LMS_BULAN_AWAL, LMS_IMT_LAKI, LMS_IMT_PEREMPUAN } from '../js/imt-anak-lms.js';
import {
  MENU_ITEMS,
  BATAS_BERAT_KG,
  BATAS_TINGGI_CM,
  calculateMenuTotals,
  cekPrasyaratLayar,
  evaluateStatusGizi,
  formatAngka,
  formatDecimal,
  kategoriImtUmur,
  menuLabel,
  parseNumericInput,
  round2,
  validateBiodata,
  validateChartPoint,
  usiaKeBulan,
  validateLogin,
  zScoreImtUmur,
} from '../js/nutrition.js';

function createMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key: (i) => Array.from(map.keys())[i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    _map: map,
  };
}

// =====================================================================
describe('parseNumericInput', () => {
  test('positif: bilangan bulat, desimal titik/koma, tanda +, spasi di tepi', () => {
    assert.equal(parseNumericInput('11'), 11);
    assert.equal(parseNumericInput('38.5'), 38.5);
    assert.equal(parseNumericInput('38,5'), 38.5);
    assert.equal(parseNumericInput('12.'), 12);
    assert.equal(parseNumericInput('.5'), 0.5);
    assert.equal(parseNumericInput('+5'), 5);
    assert.equal(parseNumericInput('-5'), -5);
    assert.equal(parseNumericInput('  7  '), 7);
    assert.equal(parseNumericInput(42), 42);
  });

  test('negatif: kosong, huruf, format ganda, notasi ilmiah, hex, Infinity, angka non-ASCII', () => {
    for (const bad of ['', '   ', null, undefined, 'abc', '38kg', '1,4,5', '1.000,5', '1 2', '1e3', '0x10', 'Infinity', '١٢', '１２', '--1']) {
      assert.ok(Number.isNaN(parseNumericInput(bad)), `seharusnya NaN: ${JSON.stringify(bad)}`);
    }
    assert.ok(Number.isNaN(parseNumericInput(Number.NaN)));
    assert.ok(Number.isNaN(parseNumericInput(Infinity)));
  });
});

// =====================================================================
describe('validateLogin (Screen1)', () => {
  test('positif: nama dibersihkan (trim + huruf kecil), PIN berawalan 0 tetap teks', () => {
    assert.deepEqual(validateLogin('  BuDi  ', '0123'), { ok: true, namaBersih: 'budi', pin: '0123' });
    assert.deepEqual(validateLogin('budi', ' 0000 '), { ok: true, namaBersih: 'budi', pin: '0000' });
    assert.equal(validateLogin('Siti Aisyah', '9999').namaBersih, 'siti aisyah');
  });

  test('negatif: urutan pengecekan nama -> PIN kosong -> bukan angka -> panjang', () => {
    const cases = [
      [['', '1234'], 'nama', 'Nama belum diisi!'],
      [['   ', '1234'], 'nama', 'Nama belum diisi!'],
      [[null, null], 'nama', 'Nama belum diisi!'],
      [['', ''], 'nama', 'Nama belum diisi!'],
      [['budi', ''], 'pin', 'PIN belum diisi!'],
      [['budi', '   '], 'pin', 'PIN belum diisi!'],
      [['budi', '12a4'], 'pin', 'PIN harus berupa angka!'],
      [['budi', '12.4'], 'pin', 'PIN harus berupa angka!'],
      [['budi', '-123'], 'pin', 'PIN harus berupa angka!'],
      [['budi', '12 34'], 'pin', 'PIN harus berupa angka!'],
      [['budi', '１２３４'], 'pin', 'PIN harus berupa angka!'],
      [['budi', 'abc'], 'pin', 'PIN harus berupa angka!'],
      [['budi', '123'], 'pin', 'PIN harus 4 angka!'],
      [['budi', '12345'], 'pin', 'PIN harus 4 angka!'],
      [['budi', '1'], 'pin', 'PIN harus 4 angka!'],
      [['akun', '1234'], 'nama', 'Nama "akun" tidak bisa dipakai. Coba nama lain.'],
      [['  AKUN ', '1234'], 'nama', 'Nama "akun" tidak bisa dipakai. Coba nama lain.'],
      [['budi_s', '1234'], 'nama', 'Nama tidak boleh memakai garis bawah ( _ ).'],
      [['_', '1234'], 'nama', 'Nama tidak boleh memakai garis bawah ( _ ).'],
      [['akun_nama', ''], 'nama', 'Nama tidak boleh memakai garis bawah ( _ ).'],
    ];
    for (const [[nama, pin], field, message] of cases) {
      assert.deepEqual(validateLogin(nama, pin), { ok: false, field, message }, `nama=${nama} pin=${pin}`);
    }
  });
});

// =====================================================================
describe('validateBiodata (Screen2)', () => {
  const base = { nama: 'Budi Santoso', usia: '11', tinggi: '145', berat: '38', jenisKelamin: 'Laki-laki' };
  const usiaMsg = 'Aplikasi ini untuk anak usia 4–12 tahun (rentang AKG anak, Permenkes 28/2019).';

  test('positif: data valid diubah ke angka dan dibersihkan', () => {
    assert.deepEqual(validateBiodata({ ...base, nama: '  Budi  ' }), {
      ok: true,
      data: { nama: 'Budi', usia: 11, tinggi: 145, berat: 38, jenisKelamin: 'Laki-laki' },
    });
    assert.equal(validateBiodata({ ...base, jenisKelamin: 'Perempuan' }).data.jenisKelamin, 'Perempuan');
    assert.equal(validateBiodata({ ...base, tinggi: '145,5', berat: '38.25' }).data.tinggi, 145.5);
    assert.equal(validateBiodata({ ...base, berat: '38.25' }).data.berat, 38.25);
  });

  test('positif: batas usia 4 dan 12 (termasuk desimal di dalam rentang)', () => {
    for (const usia of ['4', '12', '4.0', '6.5', '12,0']) {
      assert.equal(validateBiodata({ ...base, usia }).ok, true, usia);
    }
  });

  test('negatif: 12 cabang validasi + rentang usia, urutan sesuai Screen2.bky', () => {
    const cases = [
      [{ nama: '' }, 'nama', 'Nama belum diisi!'],
      [{ nama: '   ' }, 'nama', 'Nama belum diisi!'],
      [{ usia: '' }, 'usia', 'Usia belum diisi!'],
      [{ tinggi: '' }, 'tinggi', 'Tinggi badan belum diisi!'],
      [{ berat: '' }, 'berat', 'Berat badan belum diisi!'],
      [{ jenisKelamin: '' }, 'jenisKelamin', 'Jenis kelamin belum dipilih!'],
      [{ usia: 'sebelas' }, 'usia', 'Usia harus berupa angka!'],
      [{ tinggi: '1,4,5' }, 'tinggi', 'Tinggi badan harus berupa angka!'],
      [{ berat: '38kg' }, 'berat', 'Berat badan harus berupa angka!'],
      [{ usia: '0' }, 'usia', 'Usia harus lebih dari 0!'],
      [{ usia: '-5' }, 'usia', 'Usia harus lebih dari 0!'],
      [{ tinggi: '0' }, 'tinggi', 'Tinggi badan harus lebih dari 0!'],
      [{ tinggi: '-145' }, 'tinggi', 'Tinggi badan harus lebih dari 0!'],
      [{ berat: '0' }, 'berat', 'Berat badan harus lebih dari 0!'],
      [{ berat: '-1' }, 'berat', 'Berat badan harus lebih dari 0!'],
      [{ usia: '3' }, 'usia', usiaMsg],
      [{ usia: '3.9' }, 'usia', usiaMsg],
      [{ usia: '12.5' }, 'usia', usiaMsg],
      [{ usia: '13' }, 'usia', usiaMsg],
    ];
    for (const [over, field, message] of cases) {
      assert.deepEqual(validateBiodata({ ...base, ...over }), { ok: false, field, message }, JSON.stringify(over));
    }
  });

  test('negatif & batas: tinggi 80–200 cm, berat 8–150 kg (tolak salah ketik 1 cm / 900 kg)', () => {
    const tMsg = 'Tinggi badan harus antara 80–200 cm. Cek lagi, mungkin salah ketik?';
    const bMsg = 'Berat badan harus antara 8–150 kg. Cek lagi, mungkin salah ketik?';
    assert.deepEqual([BATAS_TINGGI_CM.min, BATAS_TINGGI_CM.max, BATAS_BERAT_KG.min, BATAS_BERAT_KG.max], [80, 200, 8, 150]);
    for (const tinggi of ['1', '79.9', '200.1', '1450']) {
      assert.deepEqual(validateBiodata({ ...base, tinggi }), { ok: false, field: 'tinggi', message: tMsg }, tinggi);
    }
    for (const berat of ['0.5', '7.9', '150.1', '900']) {
      assert.deepEqual(validateBiodata({ ...base, berat }), { ok: false, field: 'berat', message: bMsg }, berat);
    }
    for (const [tinggi, berat] of [['80', '8'], ['200', '150'], ['80,0', '150,0']]) {
      assert.equal(validateBiodata({ ...base, tinggi, berat }).ok, true, `${tinggi}/${berat}`);
    }
    // usia di luar rentang dicek lebih dulu daripada tinggi/berat
    assert.equal(validateBiodata({ ...base, usia: '13', tinggi: '1' }).field, 'usia');
    assert.equal(validateBiodata({ ...base, tinggi: '1', berat: '900' }).field, 'tinggi');
  });

  test('negatif: isian kosong dicek sebelum format angka (semua kosong -> nama dulu)', () => {
    assert.equal(validateBiodata({}).field, 'nama');
    assert.equal(validateBiodata({ ...base, usia: 'abc', jenisKelamin: '' }).field, 'jenisKelamin');
    assert.equal(validateBiodata({ ...base, usia: '0', tinggi: 'abc' }).field, 'tinggi');
  });
});

// =====================================================================
describe('calculateMenuTotals (Screen3)', () => {
  test('positif: satu menu, beberapa menu, semua menu', () => {
    const susu = calculateMenuTotals(['cbSusu']);
    assert.deepEqual(
      [susu.ok, susu.jumlahDipilih, susu.totalKalori, susu.totalProtein, susu.totalKarbohidrat, susu.totalLemak],
      [true, 1, 122, 6.4, 8.6, 7]
    );
    const semua = calculateMenuTotals(MENU_ITEMS.map((i) => i.id));
    assert.equal(semua.jumlahDipilih, 33);
    assert.equal(semua.totalKalori, 2962.8);
    assert.equal(semua.dipilihNames.length, 33);
  });

  test('positif: menerima Set, urutan nama mengikuti daftar menu (bukan urutan klik)', () => {
    const r = calculateMenuTotals(new Set(['cbBuah', 'cbNasi']));
    assert.deepEqual(r.dipilihNames, ['Nasi putih', 'Pisang']);
  });

  test('positif: air putih saja tetap sah (0 kkal)', () => {
    const r = calculateMenuTotals(['cbAirPutih']);
    assert.equal(r.ok, true);
    assert.equal(r.totalKalori, 0);
  });

  test('negatif: kosong / null / id tidak dikenal ditolak', () => {
    for (const input of [[], null, undefined, ['cbTidakAda'], new Set()]) {
      const r = calculateMenuTotals(input);
      assert.equal(r.ok, false);
      assert.equal(r.message, 'Pilih minimal satu menu sarapan!');
      assert.equal(r.totalKalori, 0);
    }
  });

  test('negatif: id ganda tidak dihitung dua kali, id asing diabaikan', () => {
    const r = calculateMenuTotals(['cbNasi', 'cbNasi', 'cbTidakAda']);
    assert.equal(r.jumlahDipilih, 1);
    assert.equal(r.totalKalori, 180);
  });

  test('pembulatan: tidak ada sisa floating point (0.3 + 2.0 + 0.4)', () => {
    const r = calculateMenuTotals(['cbNasi', 'cbBuah', 'cbApel', 'cbPear', 'cbMelon']);
    assert.equal(r.totalLemak, 1.7);
    assert.equal(String(r.totalKalori).length <= 6, true);
  });

  test('label menu: nama sesuai kesepakatan, porsi perkiraan diberi ±, minuman pakai ml', () => {
    const byId = Object.fromEntries(MENU_ITEMS.map((i) => [i.id, i]));
    assert.equal(menuLabel(byId.cbSusu), 'Susu (1 gelas = 200 ml)');
    assert.equal(menuLabel(byId.cbJus), 'Jus (1 gelas = ± 200 ml)');
    assert.equal(menuLabel(byId.cbMinumanKemasan), 'Minuman kemasan (1 kemasan ± 200 ml)');
    assert.equal(menuLabel(byId.cbMakananBasah), 'Makanan basah (5 buah = ± 50 g)');
    for (const item of MENU_ITEMS) {
      assert.ok(!/biskuit|kelepon|rambutan|fillet|ketimun|bayam|patin|rendang|gula/i.test(menuLabel(item)), item.id);
    }
  });
});

// =====================================================================
describe('evaluateStatusGizi (ScreenStatusGizi)', () => {
  const st = (o) =>
    evaluateStatusGizi({ usia: 11, jenisKelamin: 'Laki-laki', tinggiBadan: 145, beratBadan: 38, asupanKalori: 400, ...o });

  test('target AKG per kelompok umur & jenis kelamin (Permenkes 28/2019)', () => {
    const cases = [
      [4, 'Laki-laki', 1400], [6, 'Perempuan', 1400], [6.9, 'Laki-laki', 1400],
      [7, 'Laki-laki', 1650], [9, 'Perempuan', 1650], [9.99, 'Laki-laki', 1650],
      [10, 'Laki-laki', 2000], [12, 'Laki-laki', 2000],
      [10, 'Perempuan', 1900], [12, 'Perempuan', 1900],
    ];
    for (const [usia, jenisKelamin, target] of cases) {
      const r = st({ usia, jenisKelamin });
      assert.equal(r.targetAkgHarian, target, `${usia} ${jenisKelamin}`);
      assert.equal(r.targetAkgSarapan, target * 0.25);
    }
  });

  test('negatif: jenis kelamin tidak dikenal / huruf kecil di usia 10+ dianggap Perempuan', () => {
    assert.equal(st({ usia: 10, jenisKelamin: 'laki-laki' }).targetAkgHarian, 1900);
    assert.equal(st({ usia: 10, jenisKelamin: '' }).targetAkgHarian, 1900);
  });

  test('IMT/U anak (Permenkes 2/2020): z-skor & batas kategori 5–12 tahun', () => {
    // laki-laki 11 th = 132 bulan; tinggi 100 cm -> IMT = berat
    const [L, M, S] = LMS_IMT_LAKI[132 - LMS_BULAN_AWAL];
    const imtPadaZ = (z) => M * (1 + L * S * z) ** (1 / L);
    const r = (z) => st({ tinggiBadan: 100, beratBadan: imtPadaZ(z) });
    assert.equal(r(0).zScoreImt, 0);
    assert.equal(r(1).zScoreImt, 1);
    assert.equal(r(-2).kategoriImt, 'Gizi baik (normal)');
    assert.equal(r(-2.01).kategoriImt, 'Gizi kurang');
    assert.equal(r(-3).kategoriImt, 'Gizi kurang');
    assert.equal(r(-3.01).kategoriImt, 'Gizi buruk');
    assert.equal(r(1).kategoriImt, 'Gizi baik (normal)');
    assert.equal(r(1.01).kategoriImt, 'Gizi lebih');
    assert.equal(r(2).kategoriImt, 'Gizi lebih');
    assert.equal(r(2.01).kategoriImt, 'Obesitas');
    assert.equal(r(2.9).kategoriImt, 'Obesitas');
    assert.equal(st({ tinggiBadan: 145, beratBadan: 38 }).nilaiImtText, '18,1 kg/m²');
  });

  test('IMT/U balita 4–5 tahun (≤ 60 bulan) punya kategori "berisiko gizi lebih"', () => {
    const kat = (usia, z) => kategoriImtUmur(z, usia);
    assert.equal(kat(5, 1.5), 'Berisiko gizi lebih'); // 60 bulan
    assert.equal(kat(5, 2.5), 'Gizi lebih');
    assert.equal(kat(5, 3.01), 'Obesitas');
    assert.equal(kat(5.1, 1.5), 'Gizi lebih'); // 61 bulan -> tabel 5–19 th
    assert.equal(kat(4, -2.5), 'Gizi kurang');
  });

  test('IMT/U: z-skor ekstrem pakai koreksi WHO, |z| > 5 dianggap salah ketik', () => {
    const [L, M, S] = LMS_IMT_LAKI[132 - LMS_BULAN_AWAL];
    const sd = (z) => M * (1 + L * S * z) ** (1 / L);
    // di atas +3 SD: z = 3 + (IMT − SD3) / (SD3 − SD2)
    assert.equal(zScoreImtUmur(sd(3) + 0.5 * (sd(3) - sd(2)), 11, 'Laki-laki'), 3.5);
    // di bawah −3 SD: z = −3 + (IMT − SD−3) / (SD−2 − SD−3)
    assert.equal(zScoreImtUmur(sd(-3) - 0.5 * (sd(-2) - sd(-3)), 11, 'Laki-laki'), -3.5);
    assert.equal(kategoriImtUmur(5.01, 11), 'Data tidak wajar, cek lagi tinggi & berat badan');
    assert.equal(kategoriImtUmur(-5.01, 11), 'Data tidak wajar, cek lagi tinggi & berat badan');
    assert.equal(kategoriImtUmur(5, 11), 'Obesitas');
    assert.equal(kategoriImtUmur(-5, 11), 'Gizi buruk');
  });

  test('IMT/U: laki-laki & perempuan memakai tabel berbeda; contoh nyata', () => {
    const laki = st({ usia: 8, jenisKelamin: 'Laki-laki', tinggiBadan: 130, beratBadan: 30 });
    assert.equal(laki.zScoreImt, 1.16);
    assert.equal(laki.kategoriImt, 'Gizi lebih');
    const pr = st({ usia: 8, jenisKelamin: 'Perempuan', tinggiBadan: 130, beratBadan: 30 });
    assert.notEqual(pr.zScoreImt, laki.zScoreImt);
    assert.equal(st({ usia: 12, tinggiBadan: 150, beratBadan: 30 }).kategoriImt, 'Gizi buruk');
  });

  test('negatif IMT/U: jenis kelamin kosong / umur di luar 4–12 / berat kosong', () => {
    assert.equal(st({ jenisKelamin: '' }).kategoriImt, 'Data usia/jenis kelamin belum lengkap');
    assert.ok(Number.isNaN(st({ jenisKelamin: '' }).zScoreImt));
    assert.equal(st({ usia: 3 }).kategoriImt, 'Data usia/jenis kelamin belum lengkap');
    assert.equal(st({ usia: 13 }).kategoriImt, 'Data usia/jenis kelamin belum lengkap');
    assert.equal(st({ beratBadan: 0 }).kategoriImt, 'Data berat badan belum ada');
    assert.ok(Number.isNaN(zScoreImtUmur(0, 11, 'Laki-laki')));
    assert.ok(Number.isNaN(zScoreImtUmur(Infinity, 11, 'Laki-laki')));
    assert.equal(kategoriImtUmur(Number.NaN, 11), null);
    assert.equal(usiaKeBulan('11'), 132);
    assert.equal(usiaKeBulan('abc'), 0);
  });

  test('tabel LMS WHO lengkap 48–144 bulan untuk kedua jenis kelamin', () => {
    for (const tabel of [LMS_IMT_LAKI, LMS_IMT_PEREMPUAN]) {
      assert.equal(tabel.length, 144 - 48 + 1);
      for (const [L, M, S] of tabel) {
        assert.ok(Number.isFinite(L) && M > 12 && M < 20 && S > 0.07 && S < 0.15);
      }
    }
    assert.deepEqual(LMS_IMT_LAKI[0], [-0.3622, 15.3326, 0.08238]); // WHO 2006, 1461 hari
    assert.deepEqual(LMS_IMT_LAKI[13], [-0.7387, 15.2641, 0.0839]); // WHO 2007, 61 bulan
    assert.deepEqual(LMS_IMT_PEREMPUAN[96], [-1.4006, 17.9966, 0.13129]); // WHO 2007, 144 bulan
  });

  test('status kecukupan tepat di batas 70% dan 100% (+ nada warna)', () => {
    // laki-laki 11 thn: target sarapan 500 kkal
    const s = (asupan) => {
      const r = st({ asupanKalori: asupan });
      return [r.statusAkg, r.statusTone];
    };
    assert.deepEqual(s(0), ['KURANG (Defisit Energi)', 'warning']);
    assert.deepEqual(s(349.99), ['KURANG (Defisit Energi)', 'warning']);
    assert.deepEqual(s(350), ['CUKUP (Seimbang)', 'success']);
    assert.deepEqual(s(500), ['CUKUP (Seimbang)', 'success']);
    assert.deepEqual(s(500.01), ['BERLEBIH (Surplus Energi)', 'danger']);
    assert.deepEqual(s(2962.8), ['BERLEBIH (Surplus Energi)', 'danger']);
  });

  test('negatif: data kosong/tidak valid tidak membuat aplikasi error', () => {
    const r = evaluateStatusGizi({});
    assert.equal(r.targetAkgHarian, 1400);
    assert.equal(r.nilaiImtText, '-');
    assert.equal(r.kategoriImt, 'Data tinggi badan belum ada');
    assert.equal(r.persenAkg, 0);
    assert.equal(r.statusAkg, 'KURANG (Defisit Energi)');

    const teks = evaluateStatusGizi({ usia: 'abc', tinggiBadan: '-', beratBadan: null, asupanKalori: 'x' });
    assert.equal(teks.imt, 0);
    assert.ok(Number.isFinite(teks.persenAkg));

    // tinggi negatif tidak menghasilkan IMT
    assert.equal(st({ tinggiBadan: -100 }).kategoriImt, 'Data tinggi badan belum ada');
  });

  test('menerima angka dalam bentuk teks (data lama dari TinyDB App Inventor)', () => {
    const r = evaluateStatusGizi({ usia: '11', jenisKelamin: 'Laki-laki', tinggiBadan: '145', beratBadan: '38', asupanKalori: '395.1' });
    assert.equal(r.targetAkgHarian, 2000);
    assert.equal(formatDecimal(r.persenAkg, 1), '79,0');
  });
});

// =====================================================================
describe('Bentrok label penyimpanan (akun_<nama> vs <nama>_<isian>)', () => {
  test('positif: nama yang mirip tapi aman tetap boleh', () => {
    for (const nama of ['akuna', 'akun2', 'si akun', 'nama', 'budi-santoso', 'siti.a']) {
      assert.equal(validateLogin(nama, '1234').ok, true, nama);
    }
  });

  test('skenario bug lama: murid "akun" tidak bisa lagi menimpa PIN murid "nama"', () => {
    const db = new TinyDB('CekGiziDB', createMockStorage());
    db.storeValue('akun_nama', '1111'); // PIN murid "nama"
    const login = validateLogin('akun', '2222');
    assert.equal(login.ok, false);
    // tanpa sesi, biodata tidak pernah disimpan ke `akun_nama`
    assert.equal(db.getValue('akun_nama'), '1111');
  });
});

describe('cekPrasyaratLayar (buka layar lewat bookmark/alamat/back)', () => {
  const biodata = { nama: 'Budi', usia: 11, tinggi: 145, berat: 38, jenisKelamin: 'Laki-laki' };
  const keBiodata = {
    ok: false,
    redirect: 'Screen2',
    message: 'Isi data dirimu dulu ya, supaya IMT dan target AKG bisa dihitung.',
  };
  const keMenu = { ok: false, redirect: 'Screen3', message: 'Pilih menu sarapanmu dulu, lalu tekan Lanjut.' };

  test('positif: data lengkap -> semua layar boleh dibuka', () => {
    for (const layar of ['Screen3', 'Screen4', 'ScreenStatusGizi']) {
      assert.deepEqual(cekPrasyaratLayar(layar, { biodata, totalKalori: 395.1 }), { ok: true }, layar);
    }
    assert.deepEqual(cekPrasyaratLayar('Screen4', { biodata, totalKalori: 0 }), { ok: true }); // air putih saja
    assert.deepEqual(cekPrasyaratLayar('Screen3', { biodata }), { ok: true }); // menu belum perlu
  });

  test('positif: layar lain tidak punya prasyarat', () => {
    for (const layar of ['Screen1', 'ScreenBeranda', 'Screen2', 'Screen5']) {
      assert.deepEqual(cekPrasyaratLayar(layar, {}), { ok: true }, layar);
    }
    assert.deepEqual(cekPrasyaratLayar('Screen5'), { ok: true });
  });

  test('negatif: belum isi biodata -> diarahkan ke Data Murid (didahulukan dari menu)', () => {
    for (const layar of ['Screen3', 'Screen4', 'ScreenStatusGizi']) {
      assert.deepEqual(cekPrasyaratLayar(layar, {}), keBiodata, layar);
      assert.deepEqual(cekPrasyaratLayar(layar, { biodata: {}, totalKalori: 395.1 }), keBiodata, layar);
    }
  });

  test('negatif: biodata setengah / data lama tidak wajar -> diarahkan ke Data Murid', () => {
    assert.deepEqual(cekPrasyaratLayar('ScreenStatusGizi', { biodata: { ...biodata, jenisKelamin: '' }, totalKalori: 1 }), keBiodata);
    assert.deepEqual(cekPrasyaratLayar('ScreenStatusGizi', { biodata: { ...biodata, tinggi: 1 }, totalKalori: 1 }), keBiodata);
    assert.deepEqual(cekPrasyaratLayar('Screen4', { biodata: { ...biodata, usia: 13 }, totalKalori: 1 }), keBiodata);
  });

  test('negatif: biodata ada tapi menu belum dihitung -> diarahkan ke Menu', () => {
    for (const layar of ['Screen4', 'ScreenStatusGizi']) {
      for (const totalKalori of ['', null, undefined, 'abc']) {
        assert.deepEqual(cekPrasyaratLayar(layar, { biodata, totalKalori }), keMenu, `${layar} ${totalKalori}`);
      }
    }
  });
});

// =====================================================================
describe('validateChartPoint (Screen5)', () => {
  test('positif: hari bulat, kalori bulat/desimal/koma/nol', () => {
    assert.deepEqual(validateChartPoint('1', '395.1'), { ok: true, hari: 1, kalori: 395.1 });
    assert.deepEqual(validateChartPoint(' 2 ', '420,5'), { ok: true, hari: 2, kalori: 420.5 });
    assert.deepEqual(validateChartPoint('3', '0'), { ok: true, hari: 3, kalori: 0 });
    assert.deepEqual(validateChartPoint('10', '481.456'), { ok: true, hari: 10, kalori: 481.46 });
    assert.deepEqual(validateChartPoint(4, 300), { ok: true, hari: 4, kalori: 300 });
  });

  test('negatif: kalori kosong / bukan angka / negatif (dicek sebelum hari)', () => {
    const kosong = 'Silakan isi angka kalori terlebih dahulu!';
    const invalid = 'Kalori harus berupa angka valid (0 atau lebih)!';
    assert.deepEqual(validateChartPoint('1', ''), { ok: false, field: 'kalori', message: kosong });
    assert.deepEqual(validateChartPoint('1', '   '), { ok: false, field: 'kalori', message: kosong });
    assert.deepEqual(validateChartPoint('0', ''), { ok: false, field: 'kalori', message: kosong });
    for (const k of ['abc', '-5', '1e3', '12kkal']) {
      assert.deepEqual(validateChartPoint('1', k), { ok: false, field: 'kalori', message: invalid }, k);
    }
  });

  test('negatif: hari kosong / nol / negatif / huruf', () => {
    const msg = 'Hari ke- harus berupa angka lebih dari 0!';
    for (const h of ['', '0', '-1', 'x', '   ']) {
      assert.deepEqual(validateChartPoint(h, '300'), { ok: false, field: 'hari', message: msg }, h);
    }
  });

  test('negatif: hari desimal ditolak (dulu "0.4" tersimpan sebagai hari ke-0)', () => {
    const msg = 'Hari ke- harus bilangan bulat (1, 2, 3, ...)!';
    for (const h of ['0.4', '1.5', '2,5']) {
      assert.deepEqual(validateChartPoint(h, '300'), { ok: false, field: 'hari', message: msg }, h);
    }
    assert.equal(validateChartPoint('2.0', '300').hari, 2);
  });
});

// =====================================================================
describe('round2 & formatDecimal', () => {
  test('round2 menghapus sisa floating point', () => {
    assert.equal(round2(0.1 + 0.2), 0.3);
    assert.equal(round2(0.3 + 2.0 + 0.4), 2.7);
    assert.equal(round2(1.005), 1.01);
    assert.equal(round2(481.456), 481.46);
  });

  test('formatDecimal: desimal tetap, koma Indonesia (seragam dengan daftar menu)', () => {
    assert.equal(formatDecimal(395.1, 0), '395');
    assert.equal(formatDecimal(12, 1), '12,0');
    assert.equal(formatDecimal(79.02, 1), '79,0');
    assert.equal(formatDecimal('13.7', 1), '13,7');
    assert.equal(formatDecimal(5), '5,0');
    assert.equal(formatDecimal(2962.84, 1), '2.962,8');
    assert.equal(formatDecimal(-0.55, 2), '-0,55');
  });

  test('formatAngka: tanpa nol berlebih, koma Indonesia', () => {
    assert.equal(formatAngka(395.1), '395,1');
    assert.equal(formatAngka(2000), '2.000');
    assert.equal(formatAngka('145.5'), '145,5');
    assert.equal(formatAngka(481.456), '481,46');
    assert.equal(formatAngka('abc'), '0');
  });

  test('negatif: nilai tidak valid jadi "0"', () => {
    assert.equal(formatDecimal('abc', 1), '0');
    assert.equal(formatDecimal(undefined, 1), '0');
    assert.equal(formatDecimal(Infinity, 1), '0');
  });

  test('hasil formatAngka bisa diketik balik (prefill grafik "395,1" tetap valid)', () => {
    assert.equal(parseNumericInput(formatAngka(395.1)), 395.1);
    assert.deepEqual(validateChartPoint('1', formatAngka(481.46)), { ok: true, hari: 1, kalori: 481.46 });
  });
});

// =====================================================================
describe('TinyDB', () => {
  test('positif: simpan & baca teks, angka, list; data bertahan di instance baru', () => {
    const storage = createMockStorage();
    const db = new TinyDB('CekGiziDB', storage);
    db.storeValue('akun_budi', '0123');
    db.storeValue('budi_usia', 11);
    db.storeValue('budi_riwayatKalori', [[1, 395.1]]);
    const db2 = new TinyDB('CekGiziDB', storage);
    assert.equal(db2.getValue('akun_budi'), '0123');
    assert.equal(db2.getValue('budi_usia'), 11);
    assert.deepEqual(db2.getValue('budi_riwayatKalori'), [[1, 395.1]]);
    assert.equal(storage.getItem('CekGiziDB:akun_budi'), '"0123"');
  });

  test('positif: nilai default bila tag tidak ada (default bawaan teks kosong)', () => {
    const db = new TinyDB('CekGiziDB', createMockStorage());
    assert.equal(db.getValue('tidakAda'), '');
    assert.equal(db.getValue('tidakAda', 0), 0);
    assert.deepEqual(db.getValue('tidakAda', []), []);
  });

  test('isolasi: list yang dibaca/disimpan tidak bisa mengubah isi database lewat referensi', () => {
    const db = new TinyDB('CekGiziDB', createMockStorage());
    const asli = [[1, 100]];
    db.storeValue('riwayat', asli);
    asli.push([2, 200]);
    const baca = db.getValue('riwayat', []);
    baca.push([3, 300]);
    assert.deepEqual(db.getValue('riwayat', []), [[1, 100]]);
  });

  test('namespace terpisah tidak saling melihat data', () => {
    const storage = createMockStorage();
    new TinyDB('CekGiziDB', storage).storeValue('x', 1);
    const lain = new TinyDB('DBLain', storage);
    assert.equal(lain.getValue('x', 'kosong'), 'kosong');
    assert.deepEqual(lain.getTags(), []);
  });

  test('getTags terurut, getSnapshot, clearTag, clearAll hanya namespace sendiri', () => {
    const storage = createMockStorage({ 'Lain:keep': '"ya"' });
    const db = new TinyDB('CekGiziDB', storage);
    db.storeValue('b', 2);
    db.storeValue('a', 1);
    assert.deepEqual(db.getTags(), ['a', 'b']);
    assert.deepEqual(db.getSnapshot(), [{ tag: 'a', value: 1 }, { tag: 'b', value: 2 }]);
    db.clearTag('a');
    assert.equal(db.getValue('a', 'hilang'), 'hilang');
    assert.equal(storage.getItem('CekGiziDB:a'), null);
    db.clearAll();
    assert.deepEqual(db.getTags(), []);
    assert.equal(storage.getItem('CekGiziDB:b'), null);
    assert.equal(storage.getItem('Lain:keep'), '"ya"');
  });

  test('negatif: data rusak (bukan JSON) di storage tetap terbaca sebagai teks', () => {
    const db = new TinyDB('CekGiziDB', createMockStorage({ 'CekGiziDB:rusak': 'bukan json{' }));
    assert.equal(db.getValue('rusak'), 'bukan json{');
  });

  test('negatif: tanpa storage / storage error -> tetap jalan di memori', () => {
    const tanpa = new TinyDB('CekGiziDB', null);
    tanpa.storeValue('a', 1);
    assert.equal(tanpa.getValue('a'), 1);

    const error = {
      get length() {
        throw new Error('blocked');
      },
      key() { throw new Error('blocked'); },
      getItem() { throw new Error('blocked'); },
      setItem() { throw new Error('QuotaExceeded'); },
      removeItem() { throw new Error('blocked'); },
    };
    const db = new TinyDB('CekGiziDB', error);
    assert.doesNotThrow(() => db.storeValue('a', 1));
    assert.equal(db.getValue('a'), 1);
    assert.equal(db.getValue('b', 'def'), 'def');
    assert.doesNotThrow(() => db.clearTag('a'));
    assert.doesNotThrow(() => db.clearAll());
  });
});

// =====================================================================
describe('Ganti nama NutriCheck -> CekGizi: data lama di HP ikut pindah', async () => {
  const { pindahkanNamespace } = await import('../js/tinydb.js');

  test('positif: semua data NutriCheckDB pindah ke CekGiziDB dan terbaca TinyDB baru', () => {
    const storage = createMockStorage({
      'NutriCheckDB:akun_budi': '"0123"',
      'NutriCheckDB:budi_usia': '11',
      'NutriCheckDB:sesiAktif': '"budi"',
      'AplikasiLain:x': '1',
    });
    assert.equal(pindahkanNamespace('NutriCheckDB', 'CekGiziDB', storage), 3);
    const db = new TinyDB('CekGiziDB', storage);
    assert.equal(db.getValue('akun_budi'), '0123');
    assert.equal(db.getValue('budi_usia'), 11);
    assert.equal(storage.getItem('NutriCheckDB:budi_usia'), null);
    assert.equal(storage.getItem('AplikasiLain:x'), '1');
    assert.equal(pindahkanNamespace('NutriCheckDB', 'CekGiziDB', storage), 0); // kedua kali: tidak ada lagi
  });

  test('data yang sudah ada di namespace baru tidak ditimpa data lama', () => {
    const storage = createMockStorage({ 'NutriCheckDB:budi_usia': '10', 'CekGiziDB:budi_usia': '12' });
    pindahkanNamespace('NutriCheckDB', 'CekGiziDB', storage);
    assert.equal(storage.getItem('CekGiziDB:budi_usia'), '12');
  });

  test('negatif: storage kosong/diblokir/nama sama tidak membuat error', () => {
    assert.equal(pindahkanNamespace('NutriCheckDB', 'CekGiziDB', null), 0);
    assert.equal(pindahkanNamespace('A', 'A', createMockStorage({ 'A:x': '1' })), 0);
    const rusak = { get length() { throw new Error('blocked'); } };
    assert.equal(pindahkanNamespace('NutriCheckDB', 'CekGiziDB', rusak), 0);
  });
});
