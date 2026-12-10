// Uji supabase/schema.sql di PostgreSQL sungguhan (PGlite) dengan tiruan skema auth & role Supabase.
// Jalankan: npm install (sekali) lalu npm run test:sql
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const schemaPath = new URL('../../supabase/schema.sql', import.meta.url);
const db = new PGlite({ extensions: { pgcrypto } });

await db.exec(`
  create schema if not exists extensions;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role anon nologin;
  create role authenticated nologin;
  grant usage on schema public, auth, extensions to anon, authenticated;
`);

const sql = fs.readFileSync(schemaPath, 'utf8');
await db.exec(sql);
await db.exec(sql); // idempotent
console.log('schema OK (2x)');

const one = async (q, params = [], role = 'anon', sub = '') => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${sub}', false); set role ${role};`);
  try {
    const r = await db.query(q, params);
    return r.rows[0] ? Object.values(r.rows[0])[0] : undefined;
  } finally {
    await db.exec('reset role;');
  }
};
const masuk = (n, p) => one('select public.nc_masuk($1, $2)', [n, p]);

// --- daftar & masuk
let r = await masuk('  Budi ', '0123');
assert.equal(r.ok, true); assert.equal(r.baru, true);
const tokenBudi = r.token;
r = await masuk('budi', '0123');
assert.equal(r.ok, true); assert.equal(r.baru, false);
assert.notEqual(r.token, tokenBudi);

// --- validasi
for (const [n, p, kode] of [['', '1234', 'NAMA_TIDAK_VALID'], ['akun', '1234', 'NAMA_TIDAK_VALID'], ['a_b', '1234', 'NAMA_TIDAK_VALID'],
  ['x'.repeat(41), '1234', 'NAMA_TIDAK_VALID'], ['siti', '123', 'PIN_TIDAK_VALID'], ['siti', '12345', 'PIN_TIDAK_VALID'],
  ['siti', 'abcd', 'PIN_TIDAK_VALID'], ['siti', null, 'PIN_TIDAK_VALID'], [null, '1234', 'NAMA_TIDAK_VALID']]) {
  assert.deepEqual(await masuk(n, p), { ok: false, kode }, `${n}/${p}`);
}

// --- PIN salah & kunci setelah 5x
for (let i = 1; i <= 4; i++) assert.deepEqual(await masuk('budi', '9999'), { ok: false, kode: 'PIN_SALAH' });
assert.deepEqual(await masuk('budi', '9999'), { ok: false, kode: 'PIN_SALAH' }); // ke-5 -> kunci
r = await masuk('budi', '0123'); // PIN benar pun ditolak
assert.equal(r.ok, false);
assert.equal(r.kode, 'TERKUNCI');
assert.ok(r.sisa_detik > 0 && r.sisa_detik <= 300);
await db.exec(`update public.murid set kunci_sampai = now() - interval '1 second' where nama_login = 'budi'`);
// Setelah kunci habis, 1x salah PIN tidak boleh langsung mengunci lagi (gagal_masuk direset ke 1)
assert.deepEqual(await masuk('budi', '8888'), { ok: false, kode: 'PIN_SALAH' });
assert.equal((await db.query(`select gagal_masuk from public.murid where nama_login='budi'`)).rows[0].gagal_masuk, 1);
r = await masuk('budi', '0123');
assert.equal(r.ok, true, 'boleh masuk lagi setelah kunci habis');
const gagal = (await db.query(`select gagal_masuk from public.murid where nama_login='budi'`)).rows[0].gagal_masuk;
assert.equal(gagal, 0);
const token = r.token;

// --- PIN tersimpan sebagai hash
const hash = (await db.query(`select pin_hash from public.murid where nama_login='budi'`)).rows[0].pin_hash;
assert.ok(hash.startsWith('$2a$') && !hash.includes('0123'));

// --- simpan & ambil
r = await one('select public.nc_simpan($1, $2)', [token, { usia: 11, tinggiBadan: 145.5, nama: 'Budi S', riwayatKalori: [[1, 395.1]], akun_siti: '0000', hack: 1 }]);
assert.deepEqual(r, { ok: true, tersimpan: 4 });
r = await one('select public.nc_simpan($1, $2)', [token, { usia: 12 }]);
assert.deepEqual(r, { ok: true, tersimpan: 1 });
r = await one('select public.nc_ambil($1)', [token]);
assert.deepEqual(r, { ok: true, data: { usia: 12, tinggiBadan: 145.5, nama: 'Budi S', riwayatKalori: [[1, 395.1]] } });

// --- data tidak valid / sesi salah
assert.deepEqual(await one('select public.nc_simpan($1, $2)', [token, [1, 2]]), { ok: false, kode: 'DATA_TIDAK_VALID' });
assert.deepEqual(await one('select public.nc_simpan($1, $2)', [token, null]), { ok: false, kode: 'DATA_TIDAK_VALID' });
const palsu = '00000000-0000-0000-0000-000000000000';
assert.deepEqual(await one('select public.nc_simpan($1, $2)', [palsu, { usia: 1 }]), { ok: false, kode: 'SESI_TIDAK_VALID' });
assert.deepEqual(await one('select public.nc_ambil($1)', [palsu]), { ok: false, kode: 'SESI_TIDAK_VALID' });

// --- terlalu besar
await assert.rejects(one('select public.nc_simpan($1, $2)', [token, { riwayatKalori: Array.from({ length: 3000 }, (_, i) => [i, 1234.56 + i]) }]));

// --- murid lain tidak bisa baca data budi
const siti = await masuk('siti', '1111');
r = await one('select public.nc_ambil($1)', [siti.token]);
assert.deepEqual(r, { ok: true, data: {} });

// --- token kedaluwarsa
await db.exec(`update public.sesi_murid set kedaluwarsa = now() - interval '1 second' where token = '${siti.token}'`);
assert.deepEqual(await one('select public.nc_ambil($1)', [siti.token]), { ok: false, kode: 'SESI_TIDAK_VALID' });

// --- keluar
assert.deepEqual(await one('select public.nc_keluar($1)', [token]), { ok: true, keluar: true });
assert.deepEqual(await one('select public.nc_keluar($1)', [token]), { ok: true, keluar: false });
assert.deepEqual(await one('select public.nc_ambil($1)', [token]), { ok: false, kode: 'SESI_TIDAK_VALID' });

// --- tabel terkunci untuk anon & authenticated
for (const role of ['anon', 'authenticated']) {
  for (const t of ['murid', 'sesi_murid', 'data_murid', 'guru', 'audit_reset_pin']) {
    await assert.rejects(one(`select * from public.${t}`, [], role), /permission denied/, `${role} ${t}`);
  }
  await assert.rejects(one(`select public.nc_murid_dari_token('${palsu}')`, [], role), /permission denied/);
}

// --- rekap guru
await assert.rejects(one('select count(*) from public.nc_rekap_guru()', [], 'anon'), /permission denied/);
const guruId = (await db.query(`insert into auth.users (email) values ('guru@sekolah.sch.id') returning id`)).rows[0].id;
const bukanGuruId = (await db.query(`insert into auth.users (email) values ('orang@lain.id') returning id`)).rows[0].id;
await assert.rejects(one('select count(*) from public.nc_rekap_guru()', [], 'authenticated', bukanGuruId), /BUKAN_GURU/);
await db.exec(`insert into public.guru (user_id, nama) values ('${guruId}', 'Bu Guru')`);
await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${guruId}', false); set role authenticated;`);
const rekap = (await db.query('select * from public.nc_rekap_guru()')).rows;
await db.exec('reset role;');
assert.deepEqual(rekap.map((x) => x.nama_login), ['budi', 'siti']);
assert.deepEqual(rekap[0].data, { usia: 12, tinggiBadan: 145.5, nama: 'Budi S', riwayatKalori: [[1, 395.1]] });
assert.deepEqual(rekap[1].data, {});
assert.ok(!('pin_hash' in rekap[0]));

// --- reset PIN murid oleh guru
await assert.rejects(one(`select public.nc_reset_pin_murid('budi', '0456')`, [], 'anon'), /permission denied/);
await assert.rejects(one(`select public.nc_reset_pin_murid('budi', '0456')`, [], 'authenticated', bukanGuruId), /BUKAN_GURU/);

// kunci akun budi terlebih dahulu & buat sesi aktif
const budiSebelum = await masuk('budi', '0123');
assert.equal(budiSebelum.ok, true);
for (let i = 1; i <= 5; i++) await masuk('budi', '9999');
assert.equal((await masuk('budi', '0123')).kode, 'TERKUNCI');

const idBudiSebelum = (await db.query(`select id from public.murid where nama_login='budi'`)).rows[0].id;
assert.deepEqual(await one(`select public.nc_reset_pin_murid('budi', '12')`, [], 'authenticated', guruId), { ok: false, kode: 'PIN_TIDAK_VALID' });
assert.deepEqual(await one(`select public.nc_reset_pin_murid('tidakada', '0456')`, [], 'authenticated', guruId), { ok: false, kode: 'MURID_TIDAK_DITEMUKAN' });

const resetOk = await one(`select public.nc_reset_pin_murid(' Budi ', '0456')`, [], 'authenticated', guruId);
assert.deepEqual(resetOk, { ok: true, nama_login: 'budi' });

// sesi lama dicabut, kunci & gagal_masuk direset, ID & data murid tetap utuh
assert.deepEqual(await one('select public.nc_ambil($1)', [budiSebelum.token]), { ok: false, kode: 'SESI_TIDAK_VALID' });
assert.deepEqual(await masuk('budi', '0123'), { ok: false, kode: 'PIN_SALAH' });
const budiSesudah = await masuk('budi', '0456');
assert.equal(budiSesudah.ok, true);
assert.equal((await db.query(`select id from public.murid where nama_login='budi'`)).rows[0].id, idBudiSebelum);
assert.deepEqual(await one('select public.nc_ambil($1)', [budiSesudah.token]), {
  ok: true,
  data: { usia: 12, tinggiBadan: 145.5, nama: 'Budi S', riwayatKalori: [[1, 395.1]] },
});
const auditRows = (await db.query(`select murid_id, guru_user_id from public.audit_reset_pin`)).rows;
assert.equal(auditRows.length, 1);
assert.equal(auditRows[0].murid_id, idBudiSebelum);
assert.equal(auditRows[0].guru_user_id, guruId);

// --- constraint langsung di tabel (lapis kedua)
await assert.rejects(db.query(`insert into public.murid (nama_login, pin_hash) values ('Akun', 'x')`));
await assert.rejects(db.query(`insert into public.murid (nama_login, pin_hash) values ('a_b', 'x')`));
await assert.rejects(db.query(`insert into public.data_murid (murid_id, tag, nilai) select id, 'hack', '1' from public.murid limit 1`));

console.log('SEMUA UJI SQL LULUS');
