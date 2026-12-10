/**
 * Halaman Rekap Guru (guru.html): login guru lewat Supabase Auth, lalu tampilkan rekap seluruh murid
 * dari fungsi nc_rekap_guru() (hanya bisa dipanggil akun yang terdaftar di tabel public.guru).
 */
import { CLOUD_CONFIG } from './cloud-config.js';
import { buatCsv, susunBarisRekap } from './guru-rekap.js';

const url = String(CLOUD_CONFIG.url || '').trim().replace(/\/+$/, '');
const anonKey = String(CLOUD_CONFIG.anonKey || '').trim();
const KUNCI_SESI = 'CekGiziGuru:token';

const $ = (id) => document.getElementById(id);
let barisTerakhir = [];
let targetResetNama = '';

async function fetchDenganBatas(resource, options, timeoutMs = 10000) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  let timedOut = false;
  let rejectTimeout;
  const timeoutPromise = new Promise((_, reject) => {
    rejectTimeout = reject;
  });
  const timer = setTimeout(() => {
    timedOut = true;
    controller?.abort();
    rejectTimeout(new Error('Koneksi lambat (timeout). Coba lagi sebentar, ya.'));
  }, timeoutMs);

  try {
    const res = await Promise.race([
      fetch(resource, { ...options, signal: controller?.signal }),
      timeoutPromise,
    ]);
    const json = await Promise.race([
      res.json().catch(() => ({})),
      timeoutPromise,
    ]);
    return { res, body: json };
  } catch (err) {
    if (timedOut || err?.name === 'AbortError') {
      throw new Error('Koneksi lambat (timeout). Coba lagi sebentar, ya.');
    }
    throw new Error('Gagal terhubung ke server. Periksa koneksi internet.');
  } finally {
    clearTimeout(timer);
  }
}

function tampilkan(kartu) {
  for (const id of ['kartu-belum-diatur', 'kartu-login', 'kartu-rekap']) {
    $(id).hidden = id !== kartu;
  }
}

function tokenGuru() {
  try {
    const simpan = JSON.parse(sessionStorage.getItem(KUNCI_SESI) || 'null');
    if (simpan?.token && simpan.kedaluwarsa > Date.now()) return simpan.token;
  } catch {
    // abaikan
  }
  sessionStorage.removeItem(KUNCI_SESI);
  return '';
}

function tampilkanError(pesan) {
  const el = $('err-guru');
  el.textContent = pesan;
  el.hidden = !pesan;
}

async function masukGuru(email, password) {
  const { res, body } = await fetchDenganBatas(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok || !body.access_token) {
    throw new Error(res.status === 400 ? 'Email atau password salah.' : 'Gagal masuk. Periksa koneksi internet.');
  }
  sessionStorage.setItem(
    KUNCI_SESI,
    JSON.stringify({ token: body.access_token, kedaluwarsa: Date.now() + (Number(body.expires_in) || 3600) * 1000 - 60000 })
  );
}

async function ambilRekap() {
  const { res, body } = await fetchDenganBatas(`${url}/rest/v1/rpc/nc_rekap_guru`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${tokenGuru()}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  if (res.status === 401 || res.status === 403) {
    const err = new Error(
      String(body?.message || '').includes('BUKAN_GURU')
        ? 'Akun ini belum terdaftar sebagai guru. Minta admin menambahkannya ke tabel guru.'
        : 'Sesi guru habis. Silakan masuk lagi.'
    );
    err.keluar = true;
    throw err;
  }
  if (!res.ok) throw new Error('Gagal memuat rekap. Coba muat ulang.');
  return body;
}

async function resetPinMurid(namaLogin, pinBaru) {
  const { res, body } = await fetchDenganBatas(`${url}/rest/v1/rpc/nc_reset_pin_murid`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${tokenGuru()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_nama: namaLogin, p_pin_baru: pinBaru }),
  });
  if (res.status === 401 || res.status === 403) {
    const err = new Error(
      String(body?.message || '').includes('BUKAN_GURU')
        ? 'Akun ini belum terdaftar sebagai guru. Minta admin menambahkannya ke tabel guru.'
        : 'Sesi guru habis. Silakan masuk lagi.'
    );
    err.keluar = true;
    throw err;
  }
  if (!res.ok || !body?.ok) {
    const kode = body?.kode || '';
    if (kode === 'PIN_TIDAK_VALID') throw new Error('PIN baru harus tepat 4 digit angka.');
    if (kode === 'MURID_TIDAK_DITEMUKAN') throw new Error('Akun murid tidak ditemukan.');
    throw new Error('Gagal mereset PIN murid. Coba lagi.');
  }
  return body;
}

function sel(teks, kelas) {
  const td = document.createElement('td');
  td.textContent = teks;
  if (kelas) td.className = kelas;
  return td;
}

function bukaDialogResetPin(namaLogin) {
  targetResetNama = namaLogin;
  $('reset-pin-nama').textContent = namaLogin;
  $('txtPinBaru').value = '';
  $('txtPinKonfirmasi').value = '';
  const errEl = $('err-reset-pin');
  errEl.textContent = '';
  errEl.hidden = true;
  const dlg = $('dlg-reset-pin');
  if (typeof dlg.showModal === 'function') dlg.showModal();
  else dlg.setAttribute('open', '');
  $('txtPinBaru').focus();
}

function tutupDialogResetPin() {
  const dlg = $('dlg-reset-pin');
  if (typeof dlg.close === 'function' && dlg.open) dlg.close();
  else dlg.removeAttribute('open');
  $('txtPinBaru').value = '';
  $('txtPinKonfirmasi').value = '';
}

function render(baris) {
  const tbody = $('rekap-body');
  tbody.replaceChildren();
  for (const r of baris) {
    const tr = document.createElement('tr');
    const tdAksi = document.createElement('td');
    const btnReset = document.createElement('button');
    btnReset.type = 'button';
    btnReset.className = 'btn btn-neutral';
    btnReset.style.padding = '6px 10px';
    btnReset.style.fontSize = '0.8rem';
    btnReset.textContent = 'Reset PIN';
    btnReset.addEventListener('click', () => bukaDialogResetPin(r.namaLogin));
    tdAksi.appendChild(btnReset);

    tr.append(
      sel(r.namaLogin),
      sel(r.nama),
      sel(r.usia, 'angka'),
      sel(r.jenisKelamin),
      sel(r.tinggi, 'angka'),
      sel(r.berat, 'angka'),
      sel(r.imt, 'angka'),
      sel(r.zScore, 'angka'),
      sel(r.statusGizi),
      sel(r.kalori, 'angka'),
      sel(r.persenAkg, 'angka'),
      sel(r.statusEnergi),
      sel(r.jumlahCatatan, 'angka'),
      sel(r.diubah),
      tdAksi
    );
    if (r.perluPerhatian) tr.style.fontWeight = '700';
    tbody.appendChild(tr);
  }
  const perhatian = baris.filter((r) => r.perluPerhatian).length;
  $('rekap-ringkas').textContent =
    `${baris.length} murid terdaftar • ${perhatian} murid perlu perhatian status gizinya (dicetak tebal).`;
}

async function muat() {
  const btn = $('btnMuatUlang');
  btn.disabled = true;
  btn.textContent = 'Memuat...';
  try {
    const data = await ambilRekap();
    barisTerakhir = (Array.isArray(data) ? data : []).map(susunBarisRekap);
    render(barisTerakhir);
    tampilkan('kartu-rekap');
  } catch (err) {
    if (err.keluar) {
      sessionStorage.removeItem(KUNCI_SESI);
      tampilkan('kartu-login');
    }
    tampilkanError(err.message);
    if (!err.keluar) alert(err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Muat ulang';
  }
}

function unduhCsv() {
  const blob = new Blob([buatCsv(barisTerakhir)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  const tanggal = new Date().toISOString().slice(0, 10);
  a.href = URL.createObjectURL(blob);
  a.download = `rekap-cekgizi-${tanggal}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function mulai() {
  if (!url || !anonKey) {
    tampilkan('kartu-belum-diatur');
    return;
  }

  $('form-guru').addEventListener('submit', async (e) => {
    e.preventDefault();
    tampilkanError('');
    const email = $('txtEmail').value.trim();
    const password = $('txtPassword').value;
    if (!email || !password) {
      tampilkanError('Email dan password wajib diisi.');
      return;
    }
    const btn = $('btnMasukGuru');
    btn.disabled = true;
    btn.textContent = 'Memeriksa...';
    try {
      await masukGuru(email, password);
      $('txtPassword').value = '';
      await muat();
    } catch (err) {
      tampilkanError(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Masuk';
    }
  });

  $('btnMuatUlang').addEventListener('click', muat);
  $('btnUnduhCsv').addEventListener('click', unduhCsv);
  $('btnKeluarGuru').addEventListener('click', () => {
    sessionStorage.removeItem(KUNCI_SESI);
    barisTerakhir = [];
    $('rekap-body').replaceChildren();
    tampilkan('kartu-login');
  });

  $('btnTutupResetPin').addEventListener('click', tutupDialogResetPin);
  $('btnBatalResetPin').addEventListener('click', tutupDialogResetPin);
  $('form-reset-pin').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = $('err-reset-pin');
    errEl.textContent = '';
    errEl.hidden = true;

    const pinBaru = $('txtPinBaru').value.trim();
    const pinKonfirmasi = $('txtPinKonfirmasi').value.trim();

    if (!/^\d{4}$/.test(pinBaru)) {
      errEl.textContent = 'PIN baru harus tepat 4 digit angka.';
      errEl.hidden = false;
      $('txtPinBaru').focus();
      return;
    }
    if (pinBaru !== pinKonfirmasi) {
      errEl.textContent = 'Konfirmasi PIN baru tidak cocok.';
      errEl.hidden = false;
      $('txtPinKonfirmasi').focus();
      return;
    }

    const btn = $('btnSimpanResetPin');
    btn.disabled = true;
    btn.textContent = 'Menyimpan...';
    try {
      await resetPinMurid(targetResetNama, pinBaru);
      tutupDialogResetPin();
      const statusEl = $('rekap-status');
      statusEl.textContent = `PIN baru untuk "${targetResetNama}" berhasil disimpan. Sesi lama murid telah dicabut.`;
      statusEl.hidden = false;
    } catch (err) {
      if (err.keluar) {
        tutupDialogResetPin();
        sessionStorage.removeItem(KUNCI_SESI);
        tampilkan('kartu-login');
        tampilkanError(err.message);
        return;
      }
      errEl.textContent = err.message;
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Simpan PIN Baru';
    }
  });

  if (tokenGuru()) muat();
  else tampilkan('kartu-login');
}

mulai();
