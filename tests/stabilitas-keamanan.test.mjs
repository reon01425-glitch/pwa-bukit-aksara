import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { TinyDB } from '../js/tinydb.js';
import { CloudDB, CloudOfflineError } from '../js/clouddb.js';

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

function buatCloudDenganFetch(fetchImpl, opts = {}) {
  const storage = createMockStorage();
  const localDb = new TinyDB('CekGiziDB', storage);
  const metaDb = new TinyDB('CekGiziCloud', storage);
  const cloud = new CloudDB({
    config: { url: 'https://contoh.supabase.co', anonKey: 'sb_publishable_abc' },
    localDb,
    metaDb,
    fetchImpl,
    timeoutMs: opts.timeoutMs ?? 50,
    jedaKirimMs: opts.jedaKirimMs ?? 5,
  });
  return { cloud, localDb, metaDb, storage };
}

describe('Stabilitas & Keamanan CloudDB', () => {
  test('body jawaban yang macet (res.json menggantung) tetap dibatalkan oleh timeout', async () => {
    const fetchImpl = async () => ({
      ok: true,
      status: 200,
      json: () => new Promise(() => {}), // tidak pernah selesai
    });
    const { cloud } = buatCloudDenganFetch(fetchImpl, { timeoutMs: 30 });
    await assert.rejects(cloud.rpc('nc_masuk', { p_nama: 'budi', p_pin: '0123' }), CloudOfflineError);
    const res = await cloud.masuk('budi', '0123');
    assert.deepEqual(res, { ok: false, kode: 'OFFLINE', offline: true });
    assert.equal(cloud.lastOfflineReason, 'TIMEOUT');
  });

  test('masuk() meneruskan sisaDetik saat server mengembalikan TERKUNCI', async () => {
    const fetchImpl = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: false, kode: 'TERKUNCI', sisa_detik: 135 }),
    });
    const { cloud } = buatCloudDenganFetch(fetchImpl);
    const res = await cloud.masuk('budi', '0123');
    assert.deepEqual(res, { ok: false, kode: 'TERKUNCI', sisaDetik: 135 });
  });

  test('panggilan kirimAntrean() bersamaan digabung (tidak mengirim RPC ganda)', async () => {
    let jumlahPanggil = 0;
    const fetchImpl = async () => {
      jumlahPanggil += 1;
      await new Promise((r) => setTimeout(r, 25));
      return { ok: true, status: 200, json: async () => ({ ok: true, tersimpan: 1 }) };
    };
    const { cloud, metaDb } = buatCloudDenganFetch(fetchImpl, { timeoutMs: 200 });
    metaDb.storeValue('token_budi', 'tok-1');
    metaDb.storeValue('antrean_budi', { usia: 11 });

    const [a, b, c] = await Promise.all([
      cloud.kirimAntrean('budi'),
      cloud.kirimAntrean('budi'),
      cloud.kirimAntrean('budi'),
    ]);

    assert.equal(jumlahPanggil, 1);
    assert.deepEqual(a, { ok: true, terkirim: 1 });
    assert.deepEqual(b, { ok: true, terkirim: 1 });
    assert.deepEqual(c, { ok: true, terkirim: 1 });
    assert.deepEqual(cloud.antrean('budi'), {});
  });

  test('panggilan sinkronMasuk() bersamaan untuk akun yang sama tidak tumpang tindih', async () => {
    let jumlahAmbil = 0;
    const fetchImpl = async (url) => {
      if (url.endsWith('/nc_ambil')) {
        jumlahAmbil += 1;
        await new Promise((r) => setTimeout(r, 25));
        return { ok: true, status: 200, json: async () => ({ ok: true, data: { usia: 11 } }) };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    };
    const { cloud, metaDb } = buatCloudDenganFetch(fetchImpl, { timeoutMs: 200 });
    metaDb.storeValue('token_budi', 'tok-1');

    await Promise.all([cloud.sinkronMasuk('budi'), cloud.sinkronMasuk('budi')]);
    assert.equal(jumlahAmbil, 1);
  });

  test('keluar saat sinkronMasuk berjalan membatalkan penulisan data usang ke HP', async () => {
    let selesaikanAmbil;
    const fetchImpl = async (url) => {
      if (url.endsWith('/nc_ambil')) {
        return {
          ok: true,
          status: 200,
          json: () =>
            new Promise((resolve) => {
              selesaikanAmbil = () => resolve({ ok: true, data: { nama: 'Budi Lama' } });
            }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true, keluar: true }) };
    };
    const { cloud, localDb, metaDb } = buatCloudDenganFetch(fetchImpl, { timeoutMs: 500 });
    metaDb.storeValue('token_budi', 'tok-1');

    const janjiSinkron = cloud.sinkronMasuk('budi');
    await new Promise((r) => setTimeout(r, 10));
    await cloud.keluar('budi');
    selesaikanAmbil();
    const hasil = await janjiSinkron;

    assert.equal(hasil.ok, false);
    assert.equal(hasil.kode, 'DIBATALKAN');
    assert.equal(localDb.getValue('budi_nama', ''), '');
    assert.equal(cloud.token('budi'), '');
  });

  test('antrean lokal terbaru tidak ditimpa oleh jawaban nc_ambil yang lebih lama', async () => {
    let selesaikanAmbil;
    const fetchImpl = async (url) => {
      if (url.endsWith('/nc_ambil')) {
        return {
          ok: true,
          status: 200,
          json: () =>
            new Promise((resolve) => {
              selesaikanAmbil = () => resolve({ ok: true, data: { usia: 10, nama: 'Budi' } });
            }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ ok: true, tersimpan: 1 }) };
    };
    const { cloud, localDb, metaDb } = buatCloudDenganFetch(fetchImpl, { timeoutMs: 500 });
    metaDb.storeValue('token_budi', 'tok-1');

    const janjiSinkron = cloud.sinkronMasuk('budi');
    await new Promise((r) => setTimeout(r, 10));
    // Murid mengubah usia saat nc_ambil masih berjalan
    localDb.storeValue('budi_usia', 12);
    cloud.simpan('budi', 'usia', 12);
    cloud.batalkanJadwal('budi');

    selesaikanAmbil();
    await janjiSinkron;

    assert.equal(localDb.getValue('budi_usia', ''), 12);
    assert.equal(localDb.getValue('budi_nama', ''), 'Budi');
    assert.equal(cloud.antrean('budi').usia, 12);
  });
});

describe('Isolasi cache Service Worker & kontrol Lupa PIN', () => {
  test('sw.js memisahkan cache navigasi guru.html dan index.html', () => {
    const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
    assert.ok(sw.includes("cekgizi-pwa-v10"));
    assert.ok(sw.includes("k.startsWith('cekgizi-pwa-')"));
    assert.ok(sw.includes('guru.html'));
    assert.ok(sw.includes("isGuruPage ? './guru.html' : './index.html'"));
  });

  test('index.html & guru.html memiliki elemen Lupa PIN dan Reset PIN Guru', () => {
    const indexHtml = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const guruHtml = fs.readFileSync(new URL('../guru.html', import.meta.url), 'utf8');
    assert.ok(indexHtml.includes('id="btnLupaPin"'));
    assert.ok(indexHtml.includes('id="dlg-lupa-pin"'));
    assert.ok(guruHtml.includes('id="dlg-reset-pin"'));
    assert.ok(guruHtml.includes('id="txtPinBaru"'));
    assert.ok(guruHtml.includes('id="txtPinKonfirmasi"'));
  });
});
