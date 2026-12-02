/**
 * Halaman Rekap Guru (guru.html): login guru lewat Supabase Auth, lalu tampilkan rekap seluruh murid
 * dari fungsi nc_rekap_guru() (hanya bisa dipanggil akun yang terdaftar di tabel public.guru).
 */
import { CLOUD_CONFIG } from './cloud-config.js';
import { buatCsv, susunBarisRekap } from './guru-rekap.js';

const url = String(CLOUD_CONFIG.url || '').trim().replace(/\/+$/, '');
const anonKey = String(CLOUD_CONFIG.anonKey || '').trim();
const KUNCI_SESI = 'NutriCheckGuru:token';

const $ = (id) => document.getElementById(id);
let barisTerakhir = [];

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
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) {
    throw new Error(res.status === 400 ? 'Email atau password salah.' : 'Gagal masuk. Periksa koneksi internet.');
  }
  sessionStorage.setItem(
    KUNCI_SESI,
    JSON.stringify({ token: body.access_token, kedaluwarsa: Date.now() + (Number(body.expires_in) || 3600) * 1000 - 60000 })
  );
}

async function ambilRekap() {
  const res = await fetch(`${url}/rest/v1/rpc/nc_rekap_guru`, {
    method: 'POST',
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${tokenGuru()}`,
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  if (res.status === 401 || res.status === 403) {
    const body = await res.json().catch(() => ({}));
    const err = new Error(
      String(body?.message || '').includes('BUKAN_GURU')
        ? 'Akun ini belum terdaftar sebagai guru. Minta admin menambahkannya ke tabel guru.'
        : 'Sesi guru habis. Silakan masuk lagi.'
    );
    err.keluar = true;
    throw err;
  }
  if (!res.ok) throw new Error('Gagal memuat rekap. Coba muat ulang.');
  return res.json();
}

function sel(teks, kelas) {
  const td = document.createElement('td');
  td.textContent = teks;
  if (kelas) td.className = kelas;
  return td;
}

function render(baris) {
  const tbody = $('rekap-body');
  tbody.replaceChildren();
  for (const r of baris) {
    const tr = document.createElement('tr');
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
      sel(r.diubah)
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
  a.download = `rekap-nutricheck-${tanggal}.csv`;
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

  if (tokenGuru()) muat();
  else tampilkan('kartu-login');
}

mulai();
