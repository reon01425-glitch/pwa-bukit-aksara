-- =====================================================================
-- CekGizi: database online (Supabase / PostgreSQL)
--
-- Cara pakai: buka Supabase Dashboard -> SQL Editor -> tempel seluruh file ini -> Run.
-- Aman dijalankan ulang (idempotent): tabel tidak dihapus, fungsi diganti versi terbaru.
--
-- Rancangan keamanan
--  * Semua tabel dikunci (RLS aktif tanpa policy, hak akses tabel dicabut dari anon/authenticated).
--    Aplikasi HANYA bisa mengakses data lewat fungsi nc_* di bawah ini.
--  * Murid login dengan nama + PIN 4 angka (sama seperti versi App Inventor). PIN disimpan sebagai
--    hash bcrypt, bukan teks asli. 5x salah PIN -> akun dikunci 5 menit.
--  * Setelah login murid mendapat token sesi (berlaku 60 hari). Setiap simpan/ambil data wajib
--    membawa token itu, jadi murid hanya bisa membaca & mengubah datanya sendiri.
--  * Guru login memakai akun Supabase Auth (email asli) yang didaftarkan di tabel public.guru.
--    Hanya guru yang bisa memanggil nc_rekap_guru().
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Tabel
-- ---------------------------------------------------------------------
create table if not exists public.murid (
  id uuid primary key default gen_random_uuid(),
  nama_login text not null unique
    check (
      nama_login = lower(btrim(nama_login))
      and length(nama_login) between 1 and 40
      and position('_' in nama_login) = 0
      and nama_login <> 'akun'
    ),
  pin_hash text not null,
  gagal_masuk integer not null default 0,
  kunci_sampai timestamptz,
  dibuat timestamptz not null default now()
);

create table if not exists public.sesi_murid (
  token uuid primary key default gen_random_uuid(),
  murid_id uuid not null references public.murid (id) on delete cascade,
  kedaluwarsa timestamptz not null default now() + interval '60 days'
);
create index if not exists sesi_murid_murid_id_idx on public.sesi_murid (murid_id);

create table if not exists public.data_murid (
  murid_id uuid not null references public.murid (id) on delete cascade,
  tag text not null
    check (tag in (
      'nama', 'usia', 'jenisKelamin', 'tinggiBadan', 'beratBadan',
      'totalKalori', 'totalProtein', 'totalKarbohidrat', 'totalLemak',
      'imt', 'kategoriImt', 'persenAkg', 'statusAkg', 'riwayatKalori'
    )),
  nilai jsonb,
  diubah timestamptz not null default now(),
  primary key (murid_id, tag),
  check (pg_column_size(nilai) <= 20000)
);

create table if not exists public.guru (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nama text not null
);

create table if not exists public.audit_reset_pin (
  id uuid primary key default gen_random_uuid(),
  murid_id uuid not null references public.murid (id) on delete cascade,
  guru_user_id uuid not null references public.guru (user_id) on delete cascade,
  dibuat timestamptz not null default now()
);

alter table public.murid enable row level security;
alter table public.sesi_murid enable row level security;
alter table public.data_murid enable row level security;
alter table public.guru enable row level security;
alter table public.audit_reset_pin enable row level security;

revoke all on public.murid, public.sesi_murid, public.data_murid, public.guru, public.audit_reset_pin from anon, authenticated;

-- ---------------------------------------------------------------------
-- Fungsi bantu (internal, tidak bisa dipanggil dari aplikasi)
-- ---------------------------------------------------------------------
create or replace function public.nc_murid_dari_token(p_token uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.murid_id
  from public.sesi_murid s
  where s.token = p_token and s.kedaluwarsa > now()
$$;

-- ---------------------------------------------------------------------
-- nc_masuk: daftar otomatis (nama baru) atau masuk (nama lama + PIN benar)
-- Hasil: {"ok":true,"token":"...","baru":true|false}
--        {"ok":false,"kode":"NAMA_TIDAK_VALID"|"PIN_TIDAK_VALID"|"PIN_SALAH"|"TERKUNCI","sisa_detik"?:number}
-- ---------------------------------------------------------------------
create or replace function public.nc_masuk(p_nama text, p_pin text)
returns json
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_nama text := lower(btrim(coalesce(p_nama, '')));
  v_id uuid;
  v_hash text;
  v_gagal integer;
  v_kunci timestamptz;
  v_sisa integer;
  v_baru boolean := false;
  v_token uuid;
begin
  if v_nama = '' or length(v_nama) > 40 or position('_' in v_nama) > 0 or v_nama = 'akun' then
    return json_build_object('ok', false, 'kode', 'NAMA_TIDAK_VALID');
  end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then
    return json_build_object('ok', false, 'kode', 'PIN_TIDAK_VALID');
  end if;

  select m.id, m.pin_hash, m.gagal_masuk, m.kunci_sampai
    into v_id, v_hash, v_gagal, v_kunci
  from public.murid m
  where m.nama_login = v_nama
  for update;

  if not found then
    insert into public.murid (nama_login, pin_hash)
    values (v_nama, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)))
    on conflict (nama_login) do nothing
    returning id into v_id;

    if v_id is null then
      -- Nama yang sama baru saja didaftarkan dari perangkat lain: perlakukan sebagai login biasa.
      return public.nc_masuk(p_nama, p_pin);
    end if;
    v_baru := true;
  else
    if v_kunci is not null and v_kunci > now() then
      v_sisa := greatest(1, ceil(extract(epoch from (v_kunci - now())))::integer);
      return json_build_object('ok', false, 'kode', 'TERKUNCI', 'sisa_detik', v_sisa);
    end if;

    -- Kunci yang sudah kedaluwarsa harus mereset penghitung gagal agar 1x salah ketik tidak langsung mengunci lagi.
    if v_kunci is not null and v_kunci <= now() then
      v_gagal := 0;
      v_kunci := null;
    end if;

    if v_hash <> extensions.crypt(p_pin, v_hash) then
      v_gagal := coalesce(v_gagal, 0) + 1;
      update public.murid
      set gagal_masuk = v_gagal,
          kunci_sampai = case when v_gagal >= 5 then now() + interval '5 minutes' else null end
      where id = v_id;
      return json_build_object('ok', false, 'kode', 'PIN_SALAH');
    end if;

    update public.murid set gagal_masuk = 0, kunci_sampai = null where id = v_id;
  end if;

  delete from public.sesi_murid where murid_id = v_id and kedaluwarsa <= now();
  insert into public.sesi_murid (murid_id) values (v_id) returning token into v_token;

  return json_build_object('ok', true, 'token', v_token, 'baru', v_baru);
end;
$$;

-- ---------------------------------------------------------------------
-- nc_simpan: simpan beberapa tag sekaligus, mis. {"usia":11,"tinggiBadan":145}
-- Tag yang tidak dikenal diabaikan. Hasil: {"ok":true,"tersimpan":2} / {"ok":false,"kode":"SESI_TIDAK_VALID"}
-- ---------------------------------------------------------------------
create or replace function public.nc_simpan(p_token uuid, p_data jsonb)
returns json
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid := public.nc_murid_dari_token(p_token);
  v_jumlah integer := 0;
begin
  if v_id is null then
    return json_build_object('ok', false, 'kode', 'SESI_TIDAK_VALID');
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    return json_build_object('ok', false, 'kode', 'DATA_TIDAK_VALID');
  end if;

  insert into public.data_murid (murid_id, tag, nilai, diubah)
  select v_id, d.key, d.value, now()
  from jsonb_each(p_data) as d
  where d.key in (
    'nama', 'usia', 'jenisKelamin', 'tinggiBadan', 'beratBadan',
    'totalKalori', 'totalProtein', 'totalKarbohidrat', 'totalLemak',
    'imt', 'kategoriImt', 'persenAkg', 'statusAkg', 'riwayatKalori'
  )
  on conflict (murid_id, tag) do update
    set nilai = excluded.nilai, diubah = excluded.diubah;

  get diagnostics v_jumlah = row_count;
  return json_build_object('ok', true, 'tersimpan', v_jumlah);
end;
$$;

-- ---------------------------------------------------------------------
-- nc_ambil: semua data milik murid pemilik token. Hasil: {"ok":true,"data":{"usia":11,...}}
-- ---------------------------------------------------------------------
create or replace function public.nc_ambil(p_token uuid)
returns json
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid := public.nc_murid_dari_token(p_token);
begin
  if v_id is null then
    return json_build_object('ok', false, 'kode', 'SESI_TIDAK_VALID');
  end if;
  return json_build_object(
    'ok', true,
    'data', coalesce((select jsonb_object_agg(d.tag, d.nilai) from public.data_murid d where d.murid_id = v_id), '{}'::jsonb)
  );
end;
$$;

-- ---------------------------------------------------------------------
-- nc_keluar: hapus token sesi (tombol Keluar)
-- ---------------------------------------------------------------------
create or replace function public.nc_keluar(p_token uuid)
returns json
language sql
volatile
security definer
set search_path = ''
as $$
  with dihapus as (delete from public.sesi_murid where token = p_token returning 1)
  select json_build_object('ok', true, 'keluar', (select count(*) from dihapus) > 0)
$$;

-- ---------------------------------------------------------------------
-- nc_rekap_guru: rekap seluruh murid, hanya untuk akun yang terdaftar di public.guru
-- ---------------------------------------------------------------------
create or replace function public.nc_rekap_guru()
returns table (nama_login text, dibuat timestamptz, diubah timestamptz, data jsonb)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.guru g where g.user_id = auth.uid()) then
    raise exception 'BUKAN_GURU' using errcode = '42501';
  end if;

  return query
  select m.nama_login,
         m.dibuat,
         max(d.diubah) as diubah,
         coalesce(jsonb_object_agg(d.tag, d.nilai) filter (where d.tag is not null), '{}'::jsonb) as data
  from public.murid m
  left join public.data_murid d on d.murid_id = m.id
  group by m.id, m.nama_login, m.dibuat
  order by m.nama_login;
end;
$$;

-- ---------------------------------------------------------------------
-- nc_reset_pin_murid: reset PIN murid oleh guru yang terautentikasi
-- Hasil: {"ok":true,"nama_login":"..."}
--        {"ok":false,"kode":"NAMA_TIDAK_VALID"|"PIN_TIDAK_VALID"|"MURID_TIDAK_DITEMUKAN"}
-- ---------------------------------------------------------------------
create or replace function public.nc_reset_pin_murid(p_nama text, p_pin_baru text)
returns json
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_guru_id uuid := auth.uid();
  v_nama text := lower(btrim(coalesce(p_nama, '')));
  v_id uuid;
begin
  if v_guru_id is null or not exists (select 1 from public.guru g where g.user_id = v_guru_id) then
    raise exception 'BUKAN_GURU' using errcode = '42501';
  end if;

  if v_nama = '' or length(v_nama) > 40 or position('_' in v_nama) > 0 or v_nama = 'akun' then
    return json_build_object('ok', false, 'kode', 'NAMA_TIDAK_VALID');
  end if;
  if coalesce(p_pin_baru, '') !~ '^[0-9]{4}$' then
    return json_build_object('ok', false, 'kode', 'PIN_TIDAK_VALID');
  end if;

  select m.id into v_id
  from public.murid m
  where m.nama_login = v_nama
  for update;

  if not found then
    return json_build_object('ok', false, 'kode', 'MURID_TIDAK_DITEMUKAN');
  end if;

  update public.murid
  set pin_hash = extensions.crypt(p_pin_baru, extensions.gen_salt('bf', 8)),
      gagal_masuk = 0,
      kunci_sampai = null
  where id = v_id;

  delete from public.sesi_murid where murid_id = v_id;

  insert into public.audit_reset_pin (murid_id, guru_user_id)
  values (v_id, v_guru_id);

  return json_build_object('ok', true, 'nama_login', v_nama);
end;
$$;

-- ---------------------------------------------------------------------
-- Hak panggil fungsi
-- ---------------------------------------------------------------------
revoke all on function public.nc_murid_dari_token(uuid) from public, anon, authenticated;
revoke all on function public.nc_masuk(text, text) from public;
revoke all on function public.nc_simpan(uuid, jsonb) from public;
revoke all on function public.nc_ambil(uuid) from public;
revoke all on function public.nc_keluar(uuid) from public;
revoke all on function public.nc_rekap_guru() from public, anon;
revoke all on function public.nc_reset_pin_murid(text, text) from public, anon;

grant execute on function public.nc_masuk(text, text) to anon, authenticated;
grant execute on function public.nc_simpan(uuid, jsonb) to anon, authenticated;
grant execute on function public.nc_ambil(uuid) to anon, authenticated;
grant execute on function public.nc_keluar(uuid) to anon, authenticated;
grant execute on function public.nc_rekap_guru() to authenticated;
grant execute on function public.nc_reset_pin_murid(text, text) to authenticated;

-- ---------------------------------------------------------------------
-- Menambah akun guru (jalankan terpisah, ganti emailnya):
--   1. Dashboard -> Authentication -> Users -> Add user -> isi email & password, centang Auto Confirm.
--   2. Jalankan:
--      insert into public.guru (user_id, nama)
--      select id, 'Nama Guru' from auth.users where email = 'guru@sekolah.sch.id'
--      on conflict (user_id) do update set nama = excluded.nama;
-- ---------------------------------------------------------------------
