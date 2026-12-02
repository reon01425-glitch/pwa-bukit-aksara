/**
 * Positive & negative testing CloudDB (database online) dengan server Supabase tiruan.
 * Server tiruan meniru perilaku fungsi nc_* di supabase/schema.sql
 * (perilaku SQL aslinya diuji terpisah: npm run test:sql).
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { TinyDB } from '../js/tinydb.js';
import { CloudDB, CloudOfflineError, TAG_CLOUD } from '../js/clouddb.js';
import { buatCsv, selCsv, susunBarisRekap } from '../js/guru-rekap.js';

function createMockStorage() {
  const map = new Map();
  return {
    get length() {
      return map.size;
    },
    key: (i) => Array.from(map.keys())[i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

/** Server Supabase tiruan: murid, sesi, data per tag. */
function buatServer() {
  const murid = new Map(); // nama -> { pin, data: {} }
  const sesi = new Map(); // token -> nama
  const panggilan = [];
  let offline = false;
  let statusPaksa = 0;
  let n = 0;

  const fungsi = {
    nc_masuk({ p_nama, p_pin }) {
      const nama = String(p_nama ?? '').trim().toLowerCase();
      if (!nama || nama.includes('_') || nama === 'akun') return { ok: false, kode: 'NAMA_TIDAK_VALID' };
      if (!/^\d{4}$/.test(String(p_pin ?? ''))) return { ok: false, kode: 'PIN_TIDAK_VALID' };
      let baru = false;
      if (!murid.has(nama)) {
        murid.set(nama, { pin: p_pin, data: {} });
        baru = true;
      } else if (murid.get(nama).pin !== p_pin) {
        return { ok: false, kode: 'PIN_SALAH' };
      }
      const token = `token-${++n}`;
      sesi.set(token, nama);
      return { ok: true, token, baru };
    },
    nc_simpan({ p_token, p_data }) {
      const nama = sesi.get(p_token);
      if (!nama) return { ok: false, kode: 'SESI_TIDAK_VALID' };
      let tersimpan = 0;
      for (const [tag, nilai] of Object.entries(p_data)) {
        if (TAG_CLOUD.includes(tag)) {
          murid.get(nama).data[tag] = JSON.parse(JSON.stringify(nilai));
          tersimpan++;
        }
      }
      return { ok: true, tersimpan };
    },
    nc_ambil({ p_token }) {
      const nama = sesi.get(p_token);
      if (!nama) return { ok: false, kode: 'SESI_TIDAK_VALID' };
      return { ok: true, data: JSON.parse(JSON.stringify(murid.get(nama).data)) };
    },
    nc_keluar({ p_token }) {
      return { ok: true, keluar: sesi.delete(p_token) };
    },
  };

  async function fetchImpl(url, init) {
    const nama = url.split('/rpc/')[1];
    const body = JSON.parse(init.body);
    panggilan.push({ url, nama, body, headers: init.headers });
    if (offline) throw new TypeError('Failed to fetch');
    if (statusPaksa) {
      return { ok: false, status: statusPaksa, json: async () => ({}) };
    }
    const hasil = fungsi[nama](body);
    return { ok: true, status: 200, json: async () => hasil };
  }

  return {
    murid,
    sesi,
    panggilan,
    fetchImpl,
    set offline(v) {
      offline = v;
    },
    set statusPaksa(v) {
      statusPaksa = v;
    },
  };
}

function buatCloud(server, config = { url: 'https://contoh.supabase.co/', anonKey: 'sb_publishable_abc' }) {
  const storage = createMockStorage();
  const localDb = new TinyDB('NutriCheckDB', storage);
  const metaDb = new TinyDB('NutriCheckCloud', storage);
  const cloud = new CloudDB({ config, localDb, metaDb, fetchImpl: server?.fetchImpl, jedaKirimMs: 5 });
  return { cloud, localDb, metaDb, storage };
}

const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

// =====================================================================
describe('CloudDB: pengaturan', () => {
  test('tidak aktif bila url/key kosong -> aplikasi tetap lokal', async () => {
    for (const config of [{ url: '', anonKey: '' }, { url: 'https://x.supabase.co', anonKey: '' }, { url: '', anonKey: 'k' }, null]) {
      const { cloud } = buatCloud(buatServer(), config);
      assert.equal(cloud.aktif, false);
      assert.equal(cloud.simpan('budi', 'usia', 11), false);
      assert.deepEqual(await cloud.kirimAntrean('budi'), { ok: true, terkirim: 0 });
      assert.deepEqual(await cloud.masuk('budi', '1234'), { ok: false, kode: 'OFFLINE', offline: true });
    }
  });

  test('alamat & header: garis miring akhir dibuang, kunci publishable tanpa Authorization', async () => {
    const server = buatServer();
    const { cloud } = buatCloud(server);
    await cloud.masuk('budi', '1234');
    assert.equal(server.panggilan[0].url, 'https://contoh.supabase.co/rest/v1/rpc/nc_masuk');
    assert.equal(server.panggilan[0].headers.apikey, 'sb_publishable_abc');
    assert.equal(server.panggilan[0].headers.Authorization, undefined);
  });

  test('kunci anon lama (JWT) dikirim juga sebagai Authorization Bearer', async () => {
    const server = buatServer();
    const { cloud } = buatCloud(server, { url: 'https://contoh.supabase.co', anonKey: 'eyJhbGciOi.xx.yy' });
    await cloud.masuk('budi', '1234');
    assert.equal(server.panggilan[0].headers.Authorization, 'Bearer eyJhbGciOi.xx.yy');
  });
});

// =====================================================================
describe('CloudDB: masuk', () => {
  test('positif: akun baru lalu masuk lagi, token tersimpan per nama', async () => {
    const server = buatServer();
    const { cloud } = buatCloud(server);
    assert.deepEqual(await cloud.masuk('budi', '0123'), { ok: true, baru: true });
    const t1 = cloud.token('budi');
    assert.ok(t1);
    assert.deepEqual(await cloud.masuk('budi', '0123'), { ok: true, baru: false });
    assert.notEqual(cloud.token('budi'), t1);
    assert.equal(cloud.token('siti'), '');
  });

  test('negatif: PIN salah / nama tidak valid tidak menyimpan token', async () => {
    const server = buatServer();
    const { cloud } = buatCloud(server);
    await cloud.masuk('budi', '0123');
    const tokenLama = cloud.token('budi');
    assert.deepEqual(await cloud.masuk('budi', '9999'), { ok: false, kode: 'PIN_SALAH' });
    assert.equal(cloud.token('budi'), tokenLama);
    assert.deepEqual(await cloud.masuk('akun', '1234'), { ok: false, kode: 'NAMA_TIDAK_VALID' });
    assert.equal(cloud.token('akun'), '');
  });

  test('negatif: tanpa internet / server error 5xx / 429 -> offline', async () => {
    const server = buatServer();
    const { cloud } = buatCloud(server);
    server.offline = true;
    assert.deepEqual(await cloud.masuk('budi', '0123'), { ok: false, kode: 'OFFLINE', offline: true });
    server.offline = false;
    for (const status of [500, 503, 429]) {
      server.statusPaksa = status;
      assert.deepEqual(await cloud.masuk('budi', '0123'), { ok: false, kode: 'OFFLINE', offline: true }, String(status));
    }
  });

  test('negatif: 4xx (mis. fungsi belum dibuat di Supabase) -> ditolak, bukan offline', async () => {
    const server = buatServer();
    const { cloud } = buatCloud(server);
    server.statusPaksa = 404;
    assert.deepEqual(await cloud.masuk('budi', '0123'), { ok: false, kode: 'PERMINTAAN_DITOLAK' });
  });

  test('negatif: jawaban server bukan JSON -> offline', async () => {
    const { cloud } = buatCloud({
      fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('x'); } }),
    });
    assert.deepEqual(await cloud.masuk('budi', '0123'), { ok: false, kode: 'OFFLINE', offline: true });
  });

  test('timeout: permintaan yang menggantung dibatalkan', async () => {
    const fetchImpl = (url, init) =>
      new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))));
    const storage = createMockStorage();
    const cloud = new CloudDB({
      config: { url: 'https://x.supabase.co', anonKey: 'k' },
      localDb: new TinyDB('A', storage),
      metaDb: new TinyDB('B', storage),
      fetchImpl,
      timeoutMs: 20,
    });
    await assert.rejects(cloud.rpc('nc_masuk', {}), CloudOfflineError);
  });
});

// =====================================================================
describe('CloudDB: simpan & antrean', () => {
  test('positif: beberapa simpan digabung jadi satu kiriman, antrean kosong setelah terkirim', async () => {
    const server = buatServer();
    const { cloud } = buatCloud(server);
    await cloud.masuk('budi', '0123');
    cloud.simpan('budi', 'usia', 11);
    cloud.simpan('budi', 'tinggiBadan', 145);
    cloud.simpan('budi', 'usia', 12);
    assert.deepEqual(cloud.antrean('budi'), { usia: 12, tinggiBadan: 145 });
    await tunggu(30);
    const kiriman = server.panggilan.filter((p) => p.nama === 'nc_simpan');
    assert.equal(kiriman.length, 1);
    assert.deepEqual(kiriman[0].body.p_data, { usia: 12, tinggiBadan: 145 });
    assert.deepEqual(cloud.antrean('budi'), {});
    assert.deepEqual(server.murid.get('budi').data, { usia: 12, tinggiBadan: 145 });
  });

  test('negatif: tag rahasia/lokal (akun_, sesiAktif, tag asing) tidak pernah dikirim', () => {
    const { cloud } = buatCloud(buatServer());
    for (const tag of ['akun_budi', 'sesiAktif', 'pin', 'hack', '']) {
      assert.equal(cloud.simpan('budi', tag, 'x'), false, tag);
    }
    assert.equal(cloud.simpan('', 'usia', 11), false);
    assert.deepEqual(cloud.antrean('budi'), {});
  });

  test('offline: antrean disimpan, terkirim saat online lagi', async () => {
    const server = buatServer();
    const { cloud } = buatCloud(server);
    await cloud.masuk('budi', '0123');
    server.offline = true;
    cloud.simpan('budi', 'riwayatKalori', [[1, 395.1]]);
    await tunggu(30);
    assert.deepEqual(cloud.antrean('budi'), { riwayatKalori: [[1, 395.1]] });
    assert.deepEqual(await cloud.kirimAntrean('budi'), { ok: false, terkirim: 0, offline: true });
    server.offline = false;
    assert.deepEqual(await cloud.kirimAntrean('budi'), { ok: true, terkirim: 1 });
    assert.deepEqual(cloud.antrean('budi'), {});
    assert.deepEqual(server.murid.get('budi').data.riwayatKalori, [[1, 395.1]]);
  });

  test('antrean bertahan walau aplikasi ditutup (instance baru membaca antrean yang sama)', async () => {
    const server = buatServer();
    const { cloud, storage } = buatCloud(server);
    await cloud.masuk('budi', '0123');
    server.offline = true;
    cloud.simpan('budi', 'usia', 11);
    cloud.batalkanJadwal('budi');
    const cloud2 = new CloudDB({
      config: { url: 'https://contoh.supabase.co', anonKey: 'k' },
      localDb: new TinyDB('NutriCheckDB', storage),
      metaDb: new TinyDB('NutriCheckCloud', storage),
      fetchImpl: server.fetchImpl,
    });
    server.offline = false;
    assert.deepEqual(await cloud2.kirimAntrean('budi'), { ok: true, terkirim: 1 });
  });

  test('nilai yang berubah lagi selama pengiriman tetap menunggu di antrean', async () => {
    const server = buatServer();
    const { cloud } = buatCloud(server);
    await cloud.masuk('budi', '0123');
    cloud.simpan('budi', 'usia', 11);
    cloud.batalkanJadwal('budi');
    const kirim = cloud.kirimAntrean('budi');
    cloud.simpan('budi', 'usia', 12); // berubah sebelum jawaban server datang
    cloud.batalkanJadwal('budi');
    await kirim;
    assert.deepEqual(cloud.antrean('budi'), { usia: 12 });
  });

  test('negatif: belum punya token -> antrean menunggu (tidak dikirim)', async () => {
    const server = buatServer();
    const { cloud } = buatCloud(server);
    cloud.simpan('budi', 'usia', 11);
    cloud.batalkanJadwal('budi');
    assert.deepEqual(await cloud.kirimAntrean('budi'), { ok: true, terkirim: 0 });
    assert.deepEqual(cloud.antrean('budi'), { usia: 11 });
    assert.equal(server.panggilan.length, 0);
  });

  test('negatif: sesi kedaluwarsa di server -> token dihapus, antrean tetap aman', async () => {
    const server = buatServer();
    const { cloud } = buatCloud(server);
    await cloud.masuk('budi', '0123');
    server.sesi.clear();
    cloud.simpan('budi', 'usia', 11);
    cloud.batalkanJadwal('budi');
    assert.deepEqual(await cloud.kirimAntrean('budi'), { ok: false, terkirim: 0, kode: 'SESI_TIDAK_VALID' });
    assert.equal(cloud.token('budi'), '');
    assert.deepEqual(cloud.antrean('budi'), { usia: 11 });
  });
});

// =====================================================================
describe('CloudDB: sinkron saat masuk', () => {
  test('positif: data online disalin ke HP (pindah perangkat)', async () => {
    const server = buatServer();
    const hp1 = buatCloud(server);
    await hp1.cloud.masuk('budi', '0123');
    hp1.cloud.simpan('budi', 'usia', 11);
    hp1.cloud.simpan('budi', 'riwayatKalori', [[1, 395.1], [2, 420]]);
    await hp1.cloud.kirimAntrean('budi');

    const hp2 = buatCloud(server);
    await hp2.cloud.masuk('budi', '0123');
    assert.deepEqual(await hp2.cloud.sinkronMasuk('budi'), { ok: true, diambil: 2, dikirim: 0 });
    assert.equal(hp2.localDb.getValue('budi_usia'), 11);
    assert.deepEqual(hp2.localDb.getValue('budi_riwayatKalori'), [[1, 395.1], [2, 420]]);
  });

  test('migrasi: data lama yang hanya ada di HP dikirim ke online', async () => {
    const server = buatServer();
    const { cloud, localDb } = buatCloud(server);
    localDb.storeValue('budi_usia', 10);
    localDb.storeValue('budi_beratBadan', 35);
    localDb.storeValue('akun_budi', '0123');
    await cloud.masuk('budi', '0123');
    assert.deepEqual(await cloud.sinkronMasuk('budi'), { ok: true, diambil: 0, dikirim: 2 });
    assert.deepEqual(server.murid.get('budi').data, { usia: 10, beratBadan: 35 });
    assert.ok(!('akun_budi' in server.murid.get('budi').data));
  });

  test('data online menang atas data HP untuk tag yang sama', async () => {
    const server = buatServer();
    const { cloud, localDb } = buatCloud(server);
    await cloud.masuk('budi', '0123');
    server.murid.get('budi').data.usia = 12;
    localDb.storeValue('budi_usia', 9);
    await cloud.sinkronMasuk('budi');
    assert.equal(localDb.getValue('budi_usia'), 12);
  });

  test('antrean offline dikirim dulu sebelum mengambil data (perubahan terbaru tidak hilang)', async () => {
    const server = buatServer();
    const { cloud, localDb } = buatCloud(server);
    await cloud.masuk('budi', '0123');
    server.murid.get('budi').data.usia = 10;
    localDb.storeValue('budi_usia', 11);
    cloud.simpan('budi', 'usia', 11);
    cloud.batalkanJadwal('budi');
    await cloud.sinkronMasuk('budi');
    assert.equal(server.murid.get('budi').data.usia, 11);
    assert.equal(localDb.getValue('budi_usia'), 11);
  });

  test('negatif: offline saat sinkron -> data HP tidak diubah', async () => {
    const server = buatServer();
    const { cloud, localDb } = buatCloud(server);
    await cloud.masuk('budi', '0123');
    localDb.storeValue('budi_usia', 11);
    server.offline = true;
    assert.deepEqual(await cloud.sinkronMasuk('budi'), { ok: false, offline: true });
    assert.equal(localDb.getValue('budi_usia'), 11);
  });

  test('data murid lain di HP yang sama tidak tersentuh', async () => {
    const server = buatServer();
    const { cloud, localDb } = buatCloud(server);
    localDb.storeValue('siti_usia', 9);
    await cloud.masuk('budi', '0123');
    await cloud.sinkronMasuk('budi');
    assert.equal(localDb.getValue('siti_usia'), 9);
    assert.ok(!server.murid.get('budi').data.usia);
  });
});

// =====================================================================
describe('CloudDB: keluar', () => {
  test('positif: sisa antrean dikirim, sesi server & token HP dihapus', async () => {
    const server = buatServer();
    const { cloud } = buatCloud(server);
    await cloud.masuk('budi', '0123');
    cloud.simpan('budi', 'usia', 11);
    assert.deepEqual(await cloud.keluar('budi'), { ok: true });
    assert.equal(server.murid.get('budi').data.usia, 11);
    assert.equal(server.sesi.size, 0);
    assert.equal(cloud.token('budi'), '');
  });

  test('offline saat keluar: token tetap dihapus dari HP', async () => {
    const server = buatServer();
    const { cloud } = buatCloud(server);
    await cloud.masuk('budi', '0123');
    server.offline = true;
    assert.deepEqual(await cloud.keluar('budi'), { ok: true });
    assert.equal(cloud.token('budi'), '');
  });

  test('belum pernah masuk online: keluar tidak memanggil server', async () => {
    const server = buatServer();
    const { cloud } = buatCloud(server);
    assert.deepEqual(await cloud.keluar('budi'), { ok: true });
    assert.equal(server.panggilan.length, 0);
  });
});

// =====================================================================
describe('Rekap guru', () => {
  const lengkap = {
    nama_login: 'budi',
    dibuat: '2026-12-01T01:00:00Z',
    diubah: '2026-12-02T03:30:00Z',
    data: {
      nama: 'Budi Santoso',
      usia: 8,
      jenisKelamin: 'Laki-laki',
      tinggiBadan: 130,
      beratBadan: 30,
      totalKalori: 395.1,
      riwayatKalori: [[1, 395.1], [2, 420]],
      kategoriImt: 'Kurus', // nilai lama tersimpan: diabaikan, dihitung ulang
    },
  };

  test('positif: status gizi dihitung ulang dari biodata terbaru', () => {
    const r = susunBarisRekap(lengkap);
    assert.deepEqual(r, {
      namaLogin: 'budi',
      nama: 'Budi Santoso',
      usia: '8',
      jenisKelamin: 'L',
      tinggi: '130',
      berat: '30',
      imt: '17,8',
      zScore: '1,16',
      statusGizi: 'Gizi lebih',
      kalori: '395,1',
      persenAkg: '95,8',
      statusEnergi: 'CUKUP (Seimbang)',
      jumlahCatatan: '2',
      diubah: r.diubah,
      perluPerhatian: true,
    });
    assert.match(r.diubah, /2 Des 2026/);
  });

  test('murid baru daftar (belum ada data) dan sudah biodata tapi belum menu', () => {
    const kosong = susunBarisRekap({ nama_login: 'siti', dibuat: '2026-12-01T01:00:00Z', diubah: null, data: {} });
    assert.equal(kosong.statusGizi, 'Belum isi biodata');
    assert.equal(kosong.statusEnergi, 'Belum pilih menu');
    assert.equal(kosong.imt, '-');
    assert.equal(kosong.jumlahCatatan, '0');
    assert.equal(kosong.perluPerhatian, false);
    assert.match(kosong.diubah, /1 Des 2026/);

    const tanpaMenu = susunBarisRekap({ nama_login: 'ani', data: { usia: 11, jenisKelamin: 'Perempuan', tinggiBadan: 145, beratBadan: 38 } });
    assert.equal(tanpaMenu.statusGizi, 'Gizi baik (normal)');
    assert.equal(tanpaMenu.statusEnergi, 'Belum pilih menu');
    assert.equal(tanpaMenu.persenAkg, '-');
    assert.equal(tanpaMenu.perluPerhatian, false);
    assert.equal(tanpaMenu.diubah, '-');
  });

  test('negatif: baris rusak / null tidak membuat halaman error', () => {
    for (const rusak of [null, undefined, {}, { data: null }, { data: 'x' }, { nama_login: 'x', data: { riwayatKalori: 'bukan list' }, diubah: 'bukan tanggal' }]) {
      const r = susunBarisRekap(rusak);
      assert.equal(typeof r.namaLogin, 'string');
      assert.equal(r.jumlahCatatan, '0');
    }
  });

  test('CSV: titik koma, BOM, kutip di-escape, cegah rumus Excel', () => {
    const csv = buatCsv([susunBarisRekap(lengkap), susunBarisRekap({ nama_login: 'x', data: { nama: '=HYPERLINK("http://jahat")' } })]);
    assert.ok(csv.startsWith('﻿"Nama login";"Nama lengkap";'));
    assert.match(csv, /"budi";"Budi Santoso";"8";"L";"130";"30";"17,8";"1,16";"Gizi lebih";"395,1";"95,8"/);
    assert.match(csv, /"'=HYPERLINK\(""http:\/\/jahat""\)"/);
    assert.equal(csv.trimEnd().split('\r\n').length, 3);
    assert.equal(selCsv('-0,55'), '"-0,55"');
    assert.equal(selCsv('+62 812'), '"\'+62 812"');
    assert.equal(selCsv('@a'), '"\'@a"');
    assert.equal(selCsv(null), '""');
  });
});
