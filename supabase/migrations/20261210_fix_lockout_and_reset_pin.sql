-- =====================================================================
-- CekGizi: Migrasi aditif & idempoten untuk:
--   1. Perbaikan nc_masuk() agar reset gagal_masuk setelah kunci kedaluwarsa
--      dan mengembalikan sisa_detik saat TERKUNCI.
--   2. Tabel audit_reset_pin (tanpa PIN teks asli / hash).
--   3. RPC nc_reset_pin_murid(p_nama, p_pin_baru) khusus guru terdaftar.
--
-- Aman dijalankan di database produksi yang sudah berisi data murid:
--   - Tidak ada DROP TABLE / TRUNCATE.
--   - ID murid, hash PIN lama, riwayat nutrisi, dan sesi valid tetap utuh.
-- =====================================================================

create table if not exists public.audit_reset_pin (
  id uuid primary key default gen_random_uuid(),
  murid_id uuid not null references public.murid (id) on delete cascade,
  guru_user_id uuid not null references public.guru (user_id) on delete cascade,
  dibuat timestamptz not null default now()
);

alter table public.audit_reset_pin enable row level security;
revoke all on public.audit_reset_pin from anon, authenticated;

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
      return public.nc_masuk(p_nama, p_pin);
    end if;
    v_baru := true;
  else
    if v_kunci is not null and v_kunci > now() then
      v_sisa := greatest(1, ceil(extract(epoch from (v_kunci - now())))::integer);
      return json_build_object('ok', false, 'kode', 'TERKUNCI', 'sisa_detik', v_sisa);
    end if;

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

revoke all on function public.nc_masuk(text, text) from public;
grant execute on function public.nc_masuk(text, text) to anon, authenticated;

revoke all on function public.nc_reset_pin_murid(text, text) from public, anon;
grant execute on function public.nc_reset_pin_murid(text, text) to authenticated;
