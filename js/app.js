import { TinyDB, dbNutri } from './tinydb.js';
import { CloudDB } from './clouddb.js';
import { CLOUD_CONFIG } from './cloud-config.js';
import {
  MENU_CATEGORIES,
  MENU_ITEMS,
  menuLabel,
  calculateMenuTotals,
  cekPrasyaratLayar,
  evaluateStatusGizi,
  formatAngka,
  formatDecimal,
  validateBiodata,
  validateChartPoint,
  validateLogin,
} from './nutrition.js';
import { renderKaloriChart } from './chart.js';
import { openModalDialog, showAlert, wireModalDialogs, wirePwaInstall } from './ui.js';

/**
 * Screen configuration matching MIT App Inventor `NutriCheck_Acuan9` Screen titles and back behavior.
 */
const SCREENS = {
  Screen1: { title: 'Masuk', depth: 0, showBack: false },
  ScreenBeranda: { title: 'CekGizi', depth: 1, showBack: false },
  Screen2: { title: 'Data Murid', depth: 2, showBack: true },
  Screen3: { title: 'Menu Sarapan', depth: 3, showBack: true },
  Screen4: { title: 'Hasil Gizi', depth: 4, showBack: true },
  ScreenStatusGizi: { title: 'Status Gizi', depth: 5, showBack: true },
  Screen5: { title: 'Grafik Riwayat Gizi', depth: 6, showBack: true },
};

const appMain = document.getElementById('app-main');
const barTitle = document.getElementById('bar-title');
const barBack = document.getElementById('bar-back');
const barMenuBtn = document.getElementById('bar-menu-btn');
const barMenu = document.getElementById('bar-menu');
const offlineBadge = document.getElementById('offline-badge');

const screenEls = new Map(
  Object.keys(SCREENS).map((name) => [name, document.getElementById(`screen-${name}`)])
);

let currentScreen = 'Screen1';
let selectedJenisKelamin = '';
let screen5StartValue = '';

// ==================== SESSION HELPERS ====================
function getActiveSession() {
  return String(dbNutri.getValue('sesiAktif', '') || '').trim();
}

function userKey(suffix) {
  return `${getActiveSession()}_${suffix}`;
}

// ==================== CLOUDDB (DATABASE ONLINE) ====================
// Aktif hanya bila js/cloud-config.js diisi. Kalau kosong, aplikasi tetap 100% lokal seperti App Inventor TinyDB.
const cloud = new CloudDB({
  config: CLOUD_CONFIG,
  localDb: dbNutri,
  metaDb: new TinyDB('CekGiziCloud'),
});

/** Simpan data milik murid yang sedang masuk: ke HP dulu, lalu (bila aktif) ke database online. */
function simpanData(field, value) {
  dbNutri.storeValue(userKey(field), value);
  cloud.simpan(getActiveSession(), field, value);
  updateCloudStatus();
}

/** Teks kecil di Beranda tentang status penyimpanan online. */
function updateCloudStatus() {
  const el = document.getElementById('lblCloudStatus');
  if (!el) return;
  const sesi = getActiveSession();
  if (!cloud.aktif || !sesi) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  const menunggu = Object.keys(cloud.antrean(sesi)).length > 0;
  if (!cloud.token(sesi)) {
    el.textContent = 'Data tersimpan di HP ini. Masuk lagi saat online supaya ikut tersimpan online.';
  } else if (menunggu || !navigator.onLine) {
    el.textContent = 'Data tersimpan di HP ini dan akan dikirim online saat ada internet.';
  } else {
    el.textContent = 'Data tersimpan online. Bisa dibuka dari HP lain dengan nama & PIN yang sama.';
  }
}

async function kirimAntreanCloud() {
  const sesi = getActiveSession();
  if (!cloud.aktif || !sesi) return;
  await cloud.kirimAntrean(sesi).catch(() => {});
  updateCloudStatus();
}

// ==================== FIELD VALIDATION HELPERS ====================
function setFieldError(inputEl, errorEl, message) {
  if (!inputEl) return;
  if (message) {
    inputEl.setAttribute('aria-invalid', 'true');
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.hidden = false;
    }
  } else {
    inputEl.removeAttribute('aria-invalid');
    if (errorEl) {
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
  }
}

function clearFormErrors(form) {
  if (!form) return;
  for (const el of form.querySelectorAll('[aria-invalid]')) {
    el.removeAttribute('aria-invalid');
  }
  for (const err of form.querySelectorAll('.field-error')) {
    err.textContent = '';
    err.hidden = true;
  }
}

// ==================== SCREEN INITIALIZERS ====================
function initScreen1() {
  const form = document.getElementById('form-login');
  clearFormErrors(form);
  const txtPin = document.getElementById('txtPin');
  if (txtPin) txtPin.value = '';
}

function initScreenBeranda() {
  const sesi = getActiveSession();
  if (!sesi) {
    navigateTo('Screen1', { direction: 'backward', replace: true });
    return;
  }
  const lblSalam = document.getElementById('lblSalam');
  if (lblSalam) {
    lblSalam.textContent = `Halo, ${sesi}! 👋`;
  }
  updateCloudStatus();
}

function initScreen2() {
  const form = document.getElementById('form-biodata');
  clearFormErrors(form);

  const sesi = getActiveSession();
  if (!sesi) {
    navigateTo('Screen1', { direction: 'backward', replace: true });
    return;
  }

  document.getElementById('txtNama').value = String(dbNutri.getValue(userKey('nama'), '') || '');
  document.getElementById('txtUsia').value = String(dbNutri.getValue(userKey('usia'), '') || '');
  document.getElementById('txtTinggi').value = String(dbNutri.getValue(userKey('tinggiBadan'), '') || '');
  document.getElementById('txtBerat').value = String(dbNutri.getValue(userKey('beratBadan'), '') || '');

  const savedJK = String(dbNutri.getValue(userKey('jenisKelamin'), '') || '');
  selectedJenisKelamin = savedJK;
  const lpBtn = document.getElementById('lpJenisKelamin');
  lpBtn.textContent = savedJK || 'Pilih jenis kelamin';
}

function updateMenuPreview() {
  const checked = Array.from(document.querySelectorAll('#menu-list input[type="checkbox"]:checked')).map(
    (cb) => cb.value
  );
  const previewEl = document.getElementById('menu-preview-pill');
  if (!previewEl) return;

  if (checked.length === 0) {
    previewEl.textContent = 'Dipilih: 0 menu • 0 kkal';
    return;
  }
  const totals = calculateMenuTotals(checked);
  previewEl.textContent = `Dipilih: ${totals.jumlahDipilih} menu • ${angkaID.format(totals.totalKalori)} kkal`;
}

const angkaID = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });

/** Angka gaya Indonesia (koma desimal); teks non-angka seperti '-' ditampilkan apa adanya. */
function formatAngkaAtauStrip(value) {
  return value === '' || value === '-' || !Number.isFinite(Number(value)) ? '-' : formatAngka(value);
}

/**
 * Bangun checkbox menu bekal dari MENU_ITEMS, dikelompokkan per kategori.
 * Dipanggil sekali saat aplikasi dimulai.
 */
function renderMenuList() {
  const menuList = document.getElementById('menu-list');
  if (!menuList) return;
  menuList.replaceChildren();

  for (const kategori of MENU_CATEGORIES) {
    const items = MENU_ITEMS.filter((item) => item.kategori === kategori.id);
    if (items.length === 0) continue;

    const group = document.createElement('div');
    group.className = 'menu-group';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-labelledby', `menu-group-${kategori.id}`);

    const heading = document.createElement('h3');
    heading.className = 'menu-group-title';
    heading.id = `menu-group-${kategori.id}`;
    heading.textContent = kategori.title;
    group.appendChild(heading);

    for (const item of items) {
      const label = document.createElement('label');
      label.className = 'menu-check-item';
      label.htmlFor = item.id;

      const input = document.createElement('input');
      input.type = 'checkbox';
      input.id = item.id;
      input.name = 'menu';
      input.value = item.id;
      input.className = 'menu-checkbox';

      const text = document.createElement('span');
      text.className = 'menu-text';
      text.textContent = menuLabel(item);

      const kcal = document.createElement('span');
      kcal.className = 'menu-kcal';
      kcal.textContent = `${angkaID.format(item.kalori)} kkal`;

      label.append(input, text, kcal);
      group.appendChild(label);
    }
    menuList.appendChild(group);
  }
}

/**
 * Arahkan murid ke layar yang harus diisi dulu bila layar ini dibuka sebelum waktunya
 * (bookmark, ketik alamat #ScreenStatusGizi, atau tombol back). Mengembalikan false bila dialihkan.
 */
function pastikanPrasyarat(layar) {
  const cek = cekPrasyaratLayar(layar, {
    biodata: {
      nama: dbNutri.getValue(userKey('nama'), ''),
      usia: dbNutri.getValue(userKey('usia'), ''),
      tinggi: dbNutri.getValue(userKey('tinggiBadan'), ''),
      berat: dbNutri.getValue(userKey('beratBadan'), ''),
      jenisKelamin: dbNutri.getValue(userKey('jenisKelamin'), ''),
    },
    totalKalori: dbNutri.getValue(userKey('totalKalori'), ''),
  });
  if (cek.ok) return true;
  navigateTo(cek.redirect, { direction: 'backward', replace: true });
  showAlert(cek.message, 'info');
  return false;
}

function initScreen3() {
  const sesi = getActiveSession();
  if (!sesi) {
    navigateTo('Screen1', { direction: 'backward', replace: true });
    return;
  }
  if (!pastikanPrasyarat('Screen3')) return;
  updateMenuPreview();
}

/**
 * Bersihkan sisa isian dari pengguna sebelumnya saat sesi berganti (masuk/keluar),
 * supaya centang menu murid A tidak terlihat oleh murid B di perangkat yang sama.
 * (Di App Inventor, setiap layar dibuat ulang sehingga isian otomatis kosong.)
 */
function resetPerUserForms() {
  for (const cb of document.querySelectorAll('#menu-list input[type="checkbox"]')) {
    cb.checked = false;
  }
  updateMenuPreview();
  const statusEl = document.getElementById('chart-inline-status');
  if (statusEl) {
    statusEl.textContent = '';
    statusEl.hidden = true;
  }
}

function initScreen4() {
  const sesi = getActiveSession();
  if (!sesi) {
    navigateTo('Screen1', { direction: 'backward', replace: true });
    return;
  }
  if (!pastikanPrasyarat('Screen4')) return;

  document.getElementById('lblNama').textContent = String(dbNutri.getValue(userKey('nama'), '-') || '-');
  document.getElementById('lblUsia').textContent = `${dbNutri.getValue(userKey('usia'), '-')} tahun`;
  document.getElementById('lblJK').textContent = String(dbNutri.getValue(userKey('jenisKelamin'), '-') || '-');
  document.getElementById('lblTinggi').textContent = `${formatAngkaAtauStrip(dbNutri.getValue(userKey('tinggiBadan'), '-'))} cm`;
  document.getElementById('lblBerat').textContent = `${formatAngkaAtauStrip(dbNutri.getValue(userKey('beratBadan'), '-'))} kg`;

  const kalori = Number(dbNutri.getValue(userKey('totalKalori'), 0)) || 0;
  const protein = Number(dbNutri.getValue(userKey('totalProtein'), 0)) || 0;
  const karbohidrat = Number(dbNutri.getValue(userKey('totalKarbohidrat'), 0)) || 0;
  const lemak = Number(dbNutri.getValue(userKey('totalLemak'), 0)) || 0;

  document.getElementById('lblKalori').textContent = `${formatDecimal(kalori, 0)} kkal`;
  document.getElementById('lblProtein').textContent = `${formatDecimal(protein, 1)} g`;
  document.getElementById('lblKarbohidrat').textContent = `${formatDecimal(karbohidrat, 1)} g`;
  document.getElementById('lblLemak').textContent = `${formatDecimal(lemak, 1)} g`;
}

function initScreenStatusGizi() {
  const sesi = getActiveSession();
  if (!sesi) {
    navigateTo('Screen1', { direction: 'backward', replace: true });
    return;
  }
  if (!pastikanPrasyarat('ScreenStatusGizi')) return;

  const result = evaluateStatusGizi({
    usia: dbNutri.getValue(userKey('usia'), 0),
    jenisKelamin: dbNutri.getValue(userKey('jenisKelamin'), ''),
    tinggiBadan: dbNutri.getValue(userKey('tinggiBadan'), 0),
    beratBadan: dbNutri.getValue(userKey('beratBadan'), 0),
    asupanKalori: dbNutri.getValue(userKey('totalKalori'), 0),
  });

  document.getElementById('lblNilaiIMT').textContent = result.nilaiImtText;
  document.getElementById('lblKategoriIMT').textContent = Number.isFinite(result.zScoreImt)
    ? `Kategori : ${result.kategoriImt} (z-skor IMT/U ${formatDecimal(result.zScoreImt, 2)})`
    : `Kategori : ${result.kategoriImt}`;

  document.getElementById('lblTargetAKG').textContent = `${formatDecimal(result.targetAkgSarapan, 1)} kkal (25% dari ${formatAngka(result.targetAkgHarian)} kkal/hari)`;
  document.getElementById('lblAsupan').textContent = `${formatDecimal(result.asupanKalori, 0)} kkal`;
  document.getElementById('lblPersenAKG').textContent = `${formatDecimal(result.persenAkg, 1)} %`;

  const boxStatus = document.getElementById('boxStatus');
  boxStatus.dataset.tone = result.statusTone;
  document.getElementById('lblStatusAKG').textContent = `Status : ${result.statusAkg}`;
  document.getElementById('lblSaranAKG').textContent = result.saranAkg;

  simpanData('imt', result.imt);
  simpanData('kategoriImt', result.kategoriImt);
  simpanData('persenAkg', result.persenAkg);
  simpanData('statusAkg', result.statusAkg);
}

function initScreen5() {
  const sesi = getActiveSession();
  if (!sesi) {
    navigateTo('Screen1', { direction: 'backward', replace: true });
    return;
  }

  const riwayatRaw = dbNutri.getValue(userKey('riwayatKalori'), []);
  const riwayat = Array.isArray(riwayatRaw) ? riwayatRaw : [];

  renderKaloriChart(
    document.getElementById('chartKalori'),
    document.getElementById('chart-a11y-tbody'),
    riwayat
  );

  document.getElementById('txtHari').value = String(riwayat.length + 1);
  const txtKalori = document.getElementById('txtKalori');
  const statusEl = document.getElementById('chart-inline-status');

  if (screen5StartValue !== '' && screen5StartValue !== null && screen5StartValue !== undefined) {
    txtKalori.value = formatAngka(screen5StartValue);
    const msg = `Kalori bekal (${formatAngka(screen5StartValue)} kkal) siap dicatat ke grafik!`;
    statusEl.textContent = msg;
    statusEl.hidden = false;
    showAlert(msg, 'info');
    screen5StartValue = '';
  } else {
    txtKalori.value = '';
    statusEl.textContent = '';
    statusEl.hidden = true;
  }
}

const SCREEN_INITS = {
  Screen1: initScreen1,
  ScreenBeranda: initScreenBeranda,
  Screen2: initScreen2,
  Screen3: initScreen3,
  Screen4: initScreen4,
  ScreenStatusGizi: initScreenStatusGizi,
  Screen5: initScreen5,
};

// ==================== NAVIGATION & VIEW TRANSITIONS ====================
function applyActiveScreen(screenName) {
  const meta = SCREENS[screenName] || SCREENS.Screen1;
  currentScreen = screenName;

  for (const [name, el] of screenEls.entries()) {
    if (!el) continue;
    const active = name === screenName;
    el.hidden = !active;
    el.toggleAttribute('inert', !active);
  }

  barTitle.textContent = meta.title;
  document.title = meta.title === 'CekGizi' ? 'CekGizi' : `${meta.title} | CekGizi`;
  barBack.hidden = !meta.showBack;

  SCREEN_INITS[screenName]?.();
}

/**
 * Navigate between screens with directional View Transitions & History API sync.
 */
function navigateTo(targetScreen, options = {}) {
  if (!SCREENS[targetScreen]) return;
  closeOverflowMenu();

  const fromDepth = SCREENS[currentScreen]?.depth ?? 0;
  const toDepth = SCREENS[targetScreen].depth;
  const direction = options.direction ?? (toDepth >= fromDepth ? 'forward' : 'backward');
  const skipHistory = Boolean(options.skipHistory);
  const replace = Boolean(options.replace);

  const updateDOM = () => {
    applyActiveScreen(targetScreen);
    window.scrollTo({ top: 0, behavior: 'instant' });
    appMain?.focus({ preventScroll: true });
  };

  if (!skipHistory) {
    const hashUrl = `#${targetScreen}`;
    if (replace) {
      history.replaceState({ screen: targetScreen }, '', hashUrl);
    } else if (location.hash !== hashUrl) {
      history.pushState({ screen: targetScreen }, '', hashUrl);
    }
  }

  if (options.instant || !document.startViewTransition) {
    updateDOM();
    return;
  }

  try {
    document.startViewTransition({
      update: updateDOM,
      types: [direction],
    });
  } catch {
    updateDOM();
  }
}

function goBackOneStep() {
  if (currentScreen === 'Screen2' || currentScreen === 'Screen5') {
    navigateTo('ScreenBeranda', { direction: 'backward' });
  } else if (currentScreen === 'Screen3') {
    navigateTo('Screen2', { direction: 'backward' });
  } else if (currentScreen === 'Screen4') {
    navigateTo('Screen3', { direction: 'backward' });
  } else if (currentScreen === 'ScreenStatusGizi') {
    navigateTo('Screen4', { direction: 'backward' });
  } else if (history.length > 1) {
    history.back();
  }
}

// ==================== OVERFLOW MENU & DIALOGS ====================
function closeOverflowMenu() {
  if (!barMenu || barMenu.hidden) return;
  barMenu.hidden = true;
  barMenuBtn?.setAttribute('aria-expanded', 'false');
}

function populateTinyDbInspector() {
  const container = document.getElementById('tinydb-list');
  if (!container) return;
  container.replaceChildren();
  const entries = dbNutri.getSnapshot();
  if (entries.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'sub-muted text-center';
    empty.textContent = 'TinyDB (CekGiziDB) masih kosong.';
    container.appendChild(empty);
    return;
  }
  for (const { tag, value } of entries) {
    const item = document.createElement('div');
    item.className = 'tinydb-entry';

    const tagEl = document.createElement('div');
    tagEl.className = 'tinydb-tag';
    tagEl.textContent = tag;

    const valEl = document.createElement('div');
    valEl.className = 'tinydb-val';
    // Mask stored PIN values so students don't accidentally expose classmates' PINs on screen
    valEl.textContent = tag.startsWith('akun_') ? '•••• (PIN tersimpan)' : JSON.stringify(value);

    item.append(tagEl, valEl);
    container.appendChild(item);
  }
}

function wireOverflowMenu() {
  barMenuBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const nextOpen = barMenu.hidden;
    barMenu.hidden = !nextOpen;
    barMenuBtn.setAttribute('aria-expanded', String(nextOpen));
  });

  document.addEventListener('click', (e) => {
    if (!barMenu.hidden && !barMenu.contains(e.target) && e.target !== barMenuBtn) {
      closeOverflowMenu();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !barMenu.hidden) {
      closeOverflowMenu();
      barMenuBtn?.focus();
    }
  });

  barMenu?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-menu-action]');
    if (!btn) return;
    closeOverflowMenu();

    const action = btn.dataset.menuAction;
    if (action === 'tinydb') {
      populateTinyDbInspector();
      await openModalDialog(document.getElementById('dlg-tinydb'));
    } else if (action === 'about') {
      updateSwStatusLabel();
      await openModalDialog(document.getElementById('dlg-about'));
    }
  });
}

// ==================== SCREEN EVENT HANDLERS ====================
function wireScreen1Events() {
  const form = document.getElementById('form-login');
  const txtNama = document.getElementById('txtNamaLogin');
  const txtPin = document.getElementById('txtPin');
  const errNama = document.getElementById('err-txtNamaLogin');
  const errPin = document.getElementById('err-txtPin');
  const togglePin = document.getElementById('toggle-pin');

  togglePin?.addEventListener('click', () => {
    const isPassword = txtPin.type === 'password';
    txtPin.type = isPassword ? 'text' : 'password';
    togglePin.setAttribute('aria-pressed', String(isPassword));
    togglePin.setAttribute('aria-label', isPassword ? 'Sembunyikan PIN' : 'Tampilkan PIN');
    togglePin.textContent = isPassword ? 'Tutup' : 'Tampil';
  });

  // Clear errors on input; validate on blur after editing
  txtNama.addEventListener('input', () => setFieldError(txtNama, errNama, ''));
  txtPin.addEventListener('input', () => setFieldError(txtPin, errPin, ''));

  txtNama.addEventListener('blur', () => {
    if (txtNama.value !== '' && txtNama.value.trim() === '') {
      setFieldError(txtNama, errNama, 'Nama belum diisi!');
    }
  });

  txtPin.addEventListener('blur', () => {
    if (txtPin.value === '') return;
    const res = validateLogin(txtNama.value || 'x', txtPin.value);
    if (!res.ok && res.field === 'pin') {
      setFieldError(txtPin, errPin, res.message);
    }
  });

  const btnMasuk = form.querySelector('button[type="submit"]');
  const btnLupaPin = document.getElementById('btnLupaPin');
  const dlgLupaPin = document.getElementById('dlg-lupa-pin');
  const lupaPinNamaInfo = document.getElementById('lupa-pin-nama-info');
  let sedangMasuk = false;
  let timerKunci = null;

  const hentikanHitungMundur = () => {
    if (timerKunci) {
      clearInterval(timerKunci);
      timerKunci = null;
    }
  };

  const formatSisaKunci = (detik) => {
    const d = Math.max(0, Math.ceil(detik));
    const m = String(Math.floor(d / 60)).padStart(2, '0');
    const s = String(d % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const mulaiHitungMundurKunci = (sisaDetik) => {
    hentikanHitungMundur();
    let sisa = Math.max(1, Math.ceil(Number(sisaDetik) || 300));
    const renderPesan = () => {
      const pesan = `Akun dikunci sementara. Coba lagi dalam ${formatSisaKunci(sisa)} atau minta bantuan guru.`;
      setFieldError(txtPin, errPin, pesan);
      return pesan;
    };
    showAlert(renderPesan(), 'error');
    timerKunci = setInterval(() => {
      sisa -= 1;
      if (sisa <= 0) {
        hentikanHitungMundur();
        setFieldError(txtPin, errPin, '');
        return;
      }
      renderPesan();
    }, 1000);
  };

  txtNama.addEventListener('input', hentikanHitungMundur);

  btnLupaPin?.addEventListener('click', async () => {
    if (!dlgLupaPin) return;
    const nama = txtNama.value.trim().toLowerCase();
    if (lupaPinNamaInfo) {
      if (nama) {
        lupaPinNamaInfo.textContent = `Sebutkan nama akun "${nama}" kepada guru saat meminta reset PIN.`;
        lupaPinNamaInfo.hidden = false;
      } else {
        lupaPinNamaInfo.textContent = '';
        lupaPinNamaInfo.hidden = true;
      }
    }
    await openModalDialog(dlgLupaPin);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (sedangMasuk) return;
    hentikanHitungMundur();
    const result = validateLogin(txtNama.value, txtPin.value);
    if (!result.ok) {
      if (result.field === 'nama') {
        setFieldError(txtNama, errNama, result.message);
        txtNama.focus();
      } else {
        setFieldError(txtPin, errPin, result.message);
        txtPin.focus();
      }
      showAlert(result.message, 'error');
      return;
    }

    const { namaBersih, pin } = result;
    const akunTag = `akun_${namaBersih}`;

    if (cloud.aktif) {
      const labelAsli = btnMasuk?.textContent;
      sedangMasuk = true;
      if (btnMasuk) {
        btnMasuk.disabled = true;
        btnMasuk.textContent = 'Memeriksa...';
      }
      try {
        const online = await cloud.masuk(namaBersih, pin);
        if (online.ok) {
          resetPerUserForms();
          dbNutri.storeValue(akunTag, pin); // supaya tetap bisa masuk di HP ini saat offline
          dbNutri.storeValue('sesiAktif', namaBersih);

          const sudahAdaDataLokal = dbNutri.getValue(`${namaBersih}_nama`, '') !== '';
          if (sudahAdaDataLokal) {
            cloud.sinkronMasuk(namaBersih).then(() => {
              if (getActiveSession() === namaBersih) updateCloudStatus();
            }).catch(() => {});
          } else {
            await cloud.sinkronMasuk(namaBersih).catch(() => {});
          }

          showAlert(
            online.baru ? `Akun baru dibuat. Selamat datang, ${namaBersih}!` : `Selamat datang lagi, ${namaBersih}!`,
            'success'
          );
          navigateTo('ScreenBeranda', { direction: 'forward' });
          return;
        }
        if (!online.offline) {
          if (online.kode === 'TERKUNCI') {
            mulaiHitungMundurKunci(online.sisaDetik || 300);
          } else {
            const pesan =
              online.kode === 'PIN_SALAH'
                ? 'PIN kamu belum tepat. Coba periksa lagi, ya.'
                : 'Gagal masuk karena gangguan server. Coba lagi sebentar, ya.';
            setFieldError(txtPin, errPin, pesan);
            showAlert(pesan, 'error');
          }
          txtPin.focus();
          return;
        }
        // Offline / timeout: lanjut ke pemeriksaan lokal di bawah (hanya untuk akun yang pernah masuk di HP ini).
        if (dbNutri.getValue(akunTag, '') === '') {
          const pesan =
            cloud.lastOfflineReason === 'TIMEOUT'
              ? 'Internet sedang lambat. Coba masuk lagi, ya.'
              : 'Tidak ada internet. Akun baru hanya bisa dibuat saat online.';
          showAlert(pesan, 'error');
          return;
        }
      } finally {
        sedangMasuk = false;
        if (btnMasuk) {
          btnMasuk.disabled = false;
          btnMasuk.textContent = labelAsli;
        }
      }
    }

    const storedPin = dbNutri.getValue(akunTag, '');

    if (storedPin === '' || String(storedPin) === pin) {
      resetPerUserForms();
    }

    if (storedPin === '') {
      // Auto-register new account
      dbNutri.storeValue(akunTag, pin);
      dbNutri.storeValue('sesiAktif', namaBersih);
      showAlert(`Akun baru dibuat. Selamat datang, ${namaBersih}!`, 'success');
      navigateTo('ScreenBeranda', { direction: 'forward' });
    } else if (String(storedPin) === pin) {
      dbNutri.storeValue('sesiAktif', namaBersih);
      navigateTo('ScreenBeranda', { direction: 'forward' });
    } else {
      setFieldError(txtPin, errPin, 'PIN kamu belum tepat. Coba periksa lagi, ya.');
      txtPin.focus();
      showAlert('PIN kamu belum tepat. Coba periksa lagi, ya.', 'error');
    }
  });
}

function wireScreenBerandaEvents() {
  document.getElementById('btnMulai')?.addEventListener('click', () => {
    navigateTo('Screen2', { direction: 'forward' });
  });

  document.getElementById('btnGrafik')?.addEventListener('click', () => {
    screen5StartValue = '';
    navigateTo('Screen5', { direction: 'forward' });
  });

  document.getElementById('btnKeluar')?.addEventListener('click', () => {
    const sesiLama = getActiveSession();
    if (cloud.aktif && sesiLama) cloud.keluar(sesiLama).catch(() => {});
    dbNutri.storeValue('sesiAktif', '');
    resetPerUserForms();
    const txtNamaLogin = document.getElementById('txtNamaLogin');
    if (txtNamaLogin) txtNamaLogin.value = '';
    navigateTo('Screen1', { direction: 'backward' });
  });
}

function wireScreen2Events() {
  const form = document.getElementById('form-biodata');
  const txtNama = document.getElementById('txtNama');
  const txtUsia = document.getElementById('txtUsia');
  const txtTinggi = document.getElementById('txtTinggi');
  const txtBerat = document.getElementById('txtBerat');
  const lpBtn = document.getElementById('lpJenisKelamin');

  const fieldMap = {
    nama: [txtNama, document.getElementById('err-txtNama')],
    usia: [txtUsia, document.getElementById('err-txtUsia')],
    tinggi: [txtTinggi, document.getElementById('err-txtTinggi')],
    berat: [txtBerat, document.getElementById('err-txtBerat')],
    jenisKelamin: [lpBtn, document.getElementById('err-lpJenisKelamin')],
  };

  for (const [key, [el, errEl]] of Object.entries(fieldMap)) {
    if (key === 'jenisKelamin') continue;
    el.addEventListener('input', () => setFieldError(el, errEl, ''));
  }

  lpBtn.addEventListener('click', async () => {
    const choice = await openModalDialog(document.getElementById('dlg-jk'));
    if (choice === 'Laki-laki' || choice === 'Perempuan') {
      selectedJenisKelamin = choice;
      lpBtn.textContent = choice;
      setFieldError(lpBtn, fieldMap.jenisKelamin[1], '');
    }
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    for (const [el, errEl] of Object.values(fieldMap)) {
      setFieldError(el, errEl, '');
    }

    const res = validateBiodata({
      nama: txtNama.value,
      usia: txtUsia.value,
      tinggi: txtTinggi.value,
      berat: txtBerat.value,
      jenisKelamin: selectedJenisKelamin,
    });

    if (!res.ok) {
      const [targetEl, errEl] = fieldMap[res.field] || [];
      setFieldError(targetEl, errEl, res.message);
      targetEl?.focus();
      showAlert(res.message, 'error');
      return;
    }

    simpanData('nama', res.data.nama);
    simpanData('usia', res.data.usia);
    simpanData('jenisKelamin', res.data.jenisKelamin);
    simpanData('tinggiBadan', res.data.tinggi);
    simpanData('beratBadan', res.data.berat);

    navigateTo('Screen3', { direction: 'forward' });
  });
}

function wireScreen3Events() {
  const form = document.getElementById('form-menu');
  const menuList = document.getElementById('menu-list');

  menuList?.addEventListener('change', updateMenuPreview);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const selectedIds = Array.from(
      document.querySelectorAll('#menu-list input[type="checkbox"]:checked')
    ).map((cb) => cb.value);

    const totals = calculateMenuTotals(selectedIds);
    if (!totals.ok) {
      showAlert(totals.message, 'error');
      document.getElementById(MENU_ITEMS[0].id)?.focus();
      return;
    }

    simpanData('totalKalori', totals.totalKalori);
    simpanData('totalProtein', totals.totalProtein);
    simpanData('totalKarbohidrat', totals.totalKarbohidrat);
    simpanData('totalLemak', totals.totalLemak);

    navigateTo('Screen4', { direction: 'forward' });
  });
}

function wireScreen4Events() {
  document.getElementById('btnLihatStatus')?.addEventListener('click', () => {
    navigateTo('ScreenStatusGizi', { direction: 'forward' });
  });
}

function wireScreenStatusGiziEvents() {
  document.getElementById('btnSimpanGrafik')?.addEventListener('click', () => {
    screen5StartValue = dbNutri.getValue(userKey('totalKalori'), 0);
    navigateTo('Screen5', { direction: 'forward' });
  });
}

function wireScreen5Events() {
  const form = document.getElementById('form-grafik');
  const txtHari = document.getElementById('txtHari');
  const txtKalori = document.getElementById('txtKalori');
  const btnReset = document.getElementById('btnReset');
  const statusEl = document.getElementById('chart-inline-status');

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const check = validateChartPoint(txtHari.value, txtKalori.value);
    if (!check.ok) {
      showAlert(check.message, 'error');
      (check.field === 'hari' ? txtHari : txtKalori).focus();
      return;
    }

    const existingRaw = dbNutri.getValue(userKey('riwayatKalori'), []);
    const riwayat = Array.isArray(existingRaw) ? existingRaw : [];
    riwayat.push([check.hari, check.kalori]);
    simpanData('riwayatKalori', riwayat);

    renderKaloriChart(
      document.getElementById('chartKalori'),
      document.getElementById('chart-a11y-tbody'),
      riwayat
    );

    const msg = `Data hari ke-${check.hari} berhasil digambar ke grafik!`;
    statusEl.textContent = msg;
    statusEl.hidden = false;
    showAlert(msg, 'success');

    txtHari.value = String(check.hari + 1);
    txtKalori.value = '';
  });

  btnReset?.addEventListener('click', async () => {
    const decision = await openModalDialog(document.getElementById('dlg-reset-confirm'));
    if (decision !== 'confirm') return;

    simpanData('riwayatKalori', []);
    renderKaloriChart(
      document.getElementById('chartKalori'),
      document.getElementById('chart-a11y-tbody'),
      []
    );
    txtHari.value = '1';
    txtKalori.value = '';

    const msg = 'Grafik dan data berhasil direset!';
    statusEl.textContent = msg;
    statusEl.hidden = false;
    showAlert(msg, 'info');
  });
}

// ==================== GLOBAL NAVIGATION & PWA SETUP ====================
function wireGlobalNavigation() {
  barBack?.addEventListener('click', goBackOneStep);

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-nav-back]')) {
      goBackOneStep();
    } else if (e.target.closest('[data-nav-home]')) {
      navigateTo('ScreenBeranda', { direction: 'backward' });
    }
  });

  window.addEventListener('popstate', (event) => {
    const target = event.state?.screen || location.hash.replace('#', '') || 'Screen1';
    const sesi = getActiveSession();

    if (!sesi && target !== 'Screen1') {
      navigateTo('Screen1', { direction: 'backward', skipHistory: true });
      return;
    }
    if (sesi && target === 'Screen1') {
      navigateTo('ScreenBeranda', { direction: 'forward', skipHistory: true });
      return;
    }

    if (SCREENS[target]) {
      navigateTo(target, { skipHistory: true });
    }
  });
}

function updateOnlineIndicator() {
  if (!offlineBadge) return;
  offlineBadge.hidden = navigator.onLine;
}

function updateSwStatusLabel() {
  const el = document.getElementById('pwa-sw-status');
  if (!el) return;
  if (!('serviceWorker' in navigator)) {
    el.textContent = 'Tidak didukung browser ini';
    return;
  }
  el.textContent = navigator.serviceWorker.controller
    ? 'Aktif (siap digunakan offline)'
    : 'Terdaftar';
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  // Saat versi baru aplikasi terpasang (CACHE_VERSION di sw.js naik), muat ulang sekali
  // supaya tampilan tidak tercampur antara file lama dari cache dan file baru.
  const sudahDikendalikan = Boolean(navigator.serviceWorker.controller);
  let sudahMuatUlang = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!sudahDikendalikan || sudahMuatUlang) return;
    // Hindari memuat ulang saat murid sedang mengisi data agar isian tidak hilang.
    if (currentScreen !== 'Screen1') return;
    sudahMuatUlang = true;
    location.reload();
  });

  window.addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register('./sw.js', { scope: './' });
      updateSwStatusLabel();
    } catch {
      // Service Worker unavailable (e.g. non-secure non-localhost origin)
    }
  });
}

// ==================== BOOTSTRAP ====================
function bootstrap() {
  wireModalDialogs();
  renderMenuList();
  wirePwaInstall(document.getElementById('install-app'));
  wireOverflowMenu();
  wireGlobalNavigation();

  wireScreen1Events();
  wireScreenBerandaEvents();
  wireScreen2Events();
  wireScreen3Events();
  wireScreen4Events();
  wireScreenStatusGiziEvents();
  wireScreen5Events();

  window.addEventListener('online', updateOnlineIndicator);
  window.addEventListener('online', kirimAntreanCloud);
  window.addEventListener('offline', updateCloudStatus);
  window.addEventListener('offline', updateOnlineIndicator);
  updateOnlineIndicator();

  registerServiceWorker();
  kirimAntreanCloud();

  // Screen1.Initialize parity: auto-login to ScreenBeranda if `sesiAktif` is non-empty
  const sesi = getActiveSession();
  const requestedHash = location.hash.replace('#', '');
  let startScreen = sesi ? 'ScreenBeranda' : 'Screen1';
  if (sesi && SCREENS[requestedHash] && requestedHash !== 'Screen1') {
    startScreen = requestedHash;
  }

  navigateTo(startScreen, { instant: true, replace: true });
}

bootstrap();
