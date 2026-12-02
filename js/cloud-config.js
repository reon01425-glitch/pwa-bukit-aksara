/**
 * Pengaturan database online (Supabase). Lihat README bagian "Database Online (Supabase)".
 *
 * - Biarkan kosong  -> aplikasi berjalan seperti semula: data hanya di HP (TinyDB/localStorage).
 * - Diisi           -> login & data murid ikut tersimpan di Supabase (CloudDB).
 *
 * url      : Supabase Dashboard -> Project Settings -> Data API -> Project URL
 * anonKey  : Supabase Dashboard -> Project Settings -> API Keys -> "publishable" key (atau "anon" key lama).
 *            Kunci ini memang publik (boleh ada di kode), karena semua tabel dikunci dan hanya bisa
 *            diakses lewat fungsi nc_* di supabase/schema.sql. JANGAN pernah memasukkan "secret"/"service_role" key.
 */
export const CLOUD_CONFIG = Object.freeze({
  url: 'https://zgffjezhhhephytfrlgf.supabase.co',
  anonKey: 'sb_publishable_56iVFcOku-9bwubtmwx-YA_AC34yWam',
});
