/**
 * CloudDB: penghubung NutriCheck ke database online Supabase.
 * Setara komponen CloudDB di MIT App Inventor: data tetap disimpan per "tag", hanya saja tempatnya di internet.
 *
 * Cara kerja
 *  - Data SELALU disimpan dulu di HP (TinyDB / localStorage), lalu dikirim ke Supabase.
 *    Kalau sedang offline, data menunggu di antrean dan dikirim otomatis saat online lagi.
 *  - Saat login, data di Supabase disalin ke HP. Jadi murid bisa pindah perangkat tanpa kehilangan data.
 *  - Semua panggilan memakai fungsi nc_* (lihat supabase/schema.sql) lewat REST API Supabase,
 *    tanpa library tambahan.
 */

/** Tag yang ikut disimpan online (harus sama dengan daftar di supabase/schema.sql). */
export const TAG_CLOUD = Object.freeze([
  'nama',
  'usia',
  'jenisKelamin',
  'tinggiBadan',
  'beratBadan',
  'totalKalori',
  'totalProtein',
  'totalKarbohidrat',
  'totalLemak',
  'imt',
  'kategoriImt',
  'persenAkg',
  'statusAkg',
  'riwayatKalori',
]);

const TAG_CLOUD_SET = new Set(TAG_CLOUD);

/** Dilempar saat server tidak bisa dihubungi (tidak ada internet, timeout, atau server error). */
export class CloudOfflineError extends Error {
  constructor(message = 'Tidak bisa terhubung ke database online.') {
    super(message);
    this.name = 'CloudOfflineError';
  }
}

export class CloudDB {
  /**
   * @param {object} opts
   * @param {{url: string, anonKey: string}} opts.config
   * @param {import('./tinydb.js').TinyDB} opts.localDb   TinyDB data murid (`<nama>_<tag>`)
   * @param {import('./tinydb.js').TinyDB} opts.metaDb    TinyDB terpisah untuk token & antrean
   * @param {typeof fetch} [opts.fetchImpl]
   * @param {number} [opts.timeoutMs]
   * @param {number} [opts.jedaKirimMs]  jeda sebelum antrean dikirim, supaya beberapa simpan digabung
   */
  constructor({ config, localDb, metaDb, fetchImpl, timeoutMs = 10000, jedaKirimMs = 400 }) {
    this.url = String(config?.url || '').trim().replace(/\/+$/, '');
    this.anonKey = String(config?.anonKey || '').trim();
    this.localDb = localDb;
    this.metaDb = metaDb;
    this.fetchImpl = fetchImpl ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    this.timeoutMs = timeoutMs;
    this.jedaKirimMs = jedaKirimMs;
    this.timerKirim = new Map();
  }

  /** true bila url & key Supabase sudah diisi di js/cloud-config.js */
  get aktif() {
    return Boolean(this.url && this.anonKey && this.fetchImpl);
  }

  // ------------------------------------------------------------------ token & antrean
  token(nama) {
    return String(this.metaDb.getValue(`token_${nama}`, '') || '');
  }

  antrean(nama) {
    const isi = this.metaDb.getValue(`antrean_${nama}`, {});
    return isi && typeof isi === 'object' && !Array.isArray(isi) ? isi : {};
  }

  // ------------------------------------------------------------------ REST
  async rpc(fungsi, body) {
    if (!this.aktif) throw new CloudOfflineError('Database online belum diatur.');

    const headers = { apikey: this.anonKey, 'Content-Type': 'application/json' };
    // Kunci "anon" lama berbentuk JWT dan perlu header Authorization; kunci "publishable" baru tidak.
    if (this.anonKey.startsWith('eyJ')) headers.Authorization = `Bearer ${this.anonKey}`;

    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), this.timeoutMs) : null;
    let res;
    try {
      res = await this.fetchImpl(`${this.url}/rest/v1/rpc/${fungsi}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        signal: controller?.signal,
      });
    } catch {
      throw new CloudOfflineError();
    } finally {
      if (timer) clearTimeout(timer);
    }

    if (!res.ok) {
      if (res.status >= 500 || res.status === 429) throw new CloudOfflineError(`Server sibuk (${res.status}).`);
      return { ok: false, kode: 'PERMINTAAN_DITOLAK', status: res.status };
    }
    try {
      return await res.json();
    } catch {
      throw new CloudOfflineError('Jawaban server tidak bisa dibaca.');
    }
  }

  // ------------------------------------------------------------------ login / logout
  /**
   * Daftar otomatis atau masuk.
   * @returns {Promise<{ok: true, baru: boolean} | {ok: false, kode: string, offline?: boolean}>}
   */
  async masuk(nama, pin) {
    try {
      const hasil = await this.rpc('nc_masuk', { p_nama: nama, p_pin: pin });
      if (hasil?.ok && hasil.token) {
        this.metaDb.storeValue(`token_${nama}`, String(hasil.token));
        return { ok: true, baru: Boolean(hasil.baru) };
      }
      return { ok: false, kode: String(hasil?.kode || 'GAGAL') };
    } catch (err) {
      if (err instanceof CloudOfflineError) return { ok: false, kode: 'OFFLINE', offline: true };
      throw err;
    }
  }

  /**
   * Dipanggil setelah masuk online berhasil:
   *  1. kirim antrean yang belum terkirim,
   *  2. salin data online ke HP (data online menang),
   *  3. tag yang hanya ada di HP (mis. data lama sebelum ada database online) dikirim ke online.
   */
  async sinkronMasuk(nama) {
    await this.kirimAntrean(nama);
    let hasil;
    try {
      hasil = await this.rpc('nc_ambil', { p_token: this.token(nama) });
    } catch (err) {
      if (err instanceof CloudOfflineError) return { ok: false, offline: true };
      throw err;
    }
    if (!hasil?.ok) {
      if (hasil?.kode === 'SESI_TIDAK_VALID') this.metaDb.clearTag(`token_${nama}`);
      return { ok: false, kode: hasil?.kode };
    }

    const online = hasil.data && typeof hasil.data === 'object' ? hasil.data : {};
    const hanyaLokal = {};
    for (const tag of TAG_CLOUD) {
      if (Object.prototype.hasOwnProperty.call(online, tag)) {
        this.localDb.storeValue(`${nama}_${tag}`, online[tag]);
      } else {
        const nilaiLokal = this.localDb.getValue(`${nama}_${tag}`, undefined);
        if (nilaiLokal !== undefined && nilaiLokal !== '') hanyaLokal[tag] = nilaiLokal;
      }
    }

    if (Object.keys(hanyaLokal).length > 0) {
      this.metaDb.storeValue(`antrean_${nama}`, { ...hanyaLokal, ...this.antrean(nama) });
      await this.kirimAntrean(nama);
    }
    return { ok: true, diambil: Object.keys(online).length, dikirim: Object.keys(hanyaLokal).length };
  }

  /** Tombol Keluar: kirim sisa antrean (bila bisa), hapus sesi di server & token di HP. */
  async keluar(nama) {
    this.batalkanJadwal(nama);
    const token = this.token(nama);
    if (!token) return { ok: true };
    try {
      await this.kirimAntrean(nama);
      await this.rpc('nc_keluar', { p_token: token });
    } catch (err) {
      if (!(err instanceof CloudOfflineError)) throw err;
    } finally {
      this.metaDb.clearTag(`token_${nama}`);
    }
    return { ok: true };
  }

  // ------------------------------------------------------------------ simpan
  /**
   * Catat perubahan satu tag ke antrean lalu kirim sebentar lagi (beberapa simpan digabung jadi satu kiriman).
   * Tag di luar TAG_CLOUD (mis. akun_*, sesiAktif) tidak pernah dikirim.
   */
  simpan(nama, tag, nilai) {
    if (!this.aktif || !nama || !TAG_CLOUD_SET.has(tag)) return false;
    this.metaDb.storeValue(`antrean_${nama}`, { ...this.antrean(nama), [tag]: nilai });
    this.jadwalkanKirim(nama);
    return true;
  }

  jadwalkanKirim(nama) {
    this.batalkanJadwal(nama);
    const timer = setTimeout(() => {
      this.timerKirim.delete(nama);
      this.kirimAntrean(nama).catch(() => {});
    }, this.jedaKirimMs);
    this.timerKirim.set(nama, timer);
  }

  batalkanJadwal(nama) {
    const timer = this.timerKirim.get(nama);
    if (timer) clearTimeout(timer);
    this.timerKirim.delete(nama);
  }

  /**
   * Kirim antrean ke Supabase. Tag yang berhasil terkirim dihapus dari antrean,
   * kecuali nilainya berubah lagi selama pengiriman.
   * @returns {Promise<{ok: boolean, terkirim: number, offline?: boolean, kode?: string}>}
   */
  async kirimAntrean(nama) {
    const isi = this.antrean(nama);
    const token = this.token(nama);
    if (!this.aktif || !token || Object.keys(isi).length === 0) return { ok: true, terkirim: 0 };

    let hasil;
    try {
      hasil = await this.rpc('nc_simpan', { p_token: token, p_data: isi });
    } catch (err) {
      if (err instanceof CloudOfflineError) return { ok: false, terkirim: 0, offline: true };
      throw err;
    }
    if (!hasil?.ok) {
      if (hasil?.kode === 'SESI_TIDAK_VALID') this.metaDb.clearTag(`token_${nama}`);
      return { ok: false, terkirim: 0, kode: hasil?.kode };
    }

    const sisa = this.antrean(nama);
    for (const [tag, nilai] of Object.entries(isi)) {
      if (JSON.stringify(sisa[tag]) === JSON.stringify(nilai)) delete sisa[tag];
    }
    if (Object.keys(sisa).length === 0) this.metaDb.clearTag(`antrean_${nama}`);
    else this.metaDb.storeValue(`antrean_${nama}`, sisa);
    return { ok: true, terkirim: Object.keys(isi).length };
  }
}
