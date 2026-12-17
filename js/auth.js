// =========================================================================
// FILE 8/12 : js/auth.js
// LOGIN, SSO SIMS, VALIDASI SESI, SIDEBAR DINAMIS, ROUTER & TEMA
// LMS V6.0 — SD NEGERI 1 SUKAHAJI
// =========================================================================

// =========================================================================
// 1. MANAJEMEN TEMA TERANG / GELAP
// =========================================================================
function applyTheme(theme) {
  const safeTheme = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', safeTheme);
  try { localStorage.setItem(STORAGE_KEYS.THEME, safeTheme); } catch (e) {}

  const label = safeTheme === 'dark' ? '☀️' : '🌓';
  const btnTop = document.getElementById('btn-theme-toggle');
  const btnLog = document.getElementById('btn-theme-login');
  if (btnTop) btnTop.textContent = label;
  if (btnLog) btnLog.textContent = (safeTheme === 'dark' ? '☀️ Mode Terang' : '🌓 Mode Gelap');
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

// =========================================================================
// 2. KONTROL SIDEBAR MOBILE
// =========================================================================
function openSidebar() {
  const sb = document.getElementById('app-sidebar');
  const bd = document.getElementById('sidebar-backdrop');
  if (sb) sb.classList.add('open');
  if (bd) bd.classList.remove('hidden');
}

function closeSidebar() {
  const sb = document.getElementById('app-sidebar');
  const bd = document.getElementById('sidebar-backdrop');
  if (sb) sb.classList.remove('open');
  if (bd) bd.classList.add('hidden');
}

// =========================================================================
// 3. PENYIMPANAN & PEMBERSIHAN SESI
// =========================================================================
function saveSession(user, token) {
  AppState.user  = user;
  AppState.token = token;
  try {
    localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
    localStorage.setItem(STORAGE_KEYS.TOKEN, token);
  } catch (e) {}
}

function clearSession() {
  AppState.user = null;
  AppState.token = null;
  AppState.permissions = {
    allowedClasses: [],
    allowedSubjects: [],
    isMapelTeacher: false,
    canManageCurriculum: false
  };
  AppState.subjects = [];
  AppState.allSubjects = [];
  AppState.moduleCounts = {};
  AppState.katalogLKPD = [];
  AppState.katalogSumatif = [];
  AppState.lkpdUrlMap = {};
  AppState.sumatifUrlMap = {};
  AppState.sumatifKktpMap = {};
  AppState.lkpdSubmissions = [];
  AppState.sumatifSubmissions = [];
  AppState.activeSubject = null;
  AppState.workspaceCache = null;
  AppState.masteryReportCache = null;
  AppState.legerCache = null;

  Object.keys(AppState.charts || {}).forEach(k => destroyChart(k));

  try {
    localStorage.removeItem(STORAGE_KEYS.USER);
    localStorage.removeItem(STORAGE_KEYS.TOKEN);
  } catch (e) {}
}

function showLoginScreen(errorMsg) {
  const loginScreen = document.getElementById('login-screen');
  const appShell    = document.getElementById('app-shell');
  const errBox      = document.getElementById('login-error');
  const ssoBox      = document.getElementById('sso-status-box');

  if (appShell) appShell.classList.add('hidden');
  if (loginScreen) loginScreen.classList.remove('hidden');
  if (ssoBox) ssoBox.classList.add('hidden');

  if (errBox) {
    if (errorMsg) {
      errBox.textContent = errorMsg;
      errBox.classList.remove('hidden');
    } else {
      errBox.textContent = '';
      errBox.classList.add('hidden');
    }
  }
}

function showAppShell() {
  const loginScreen = document.getElementById('login-screen');
  const appShell    = document.getElementById('app-shell');
  if (loginScreen) loginScreen.classList.add('hidden');
  if (appShell) appShell.classList.remove('hidden');
}

function handleSessionExpired(message) {
  clearSession();
  showLoginScreen(message || 'Sesi Anda telah berakhir. Silakan login kembali.');
  showToast('Sesi berakhir, silakan masuk kembali.', 'warning');
}

// =========================================================================
// 4. MUAT DATA PORTAL & PROFIL PENGGUNA
// =========================================================================
function getPendingGradingCount() {
  const pendingLkpdIds = {};
  (AppState.lkpdSubmissions || []).forEach(s => {
    if (String(s.status || '').trim() !== 'Sudah Dinilai') {
      const key = s.submissionId || (s.lkpdId + '_' + s.nisn);
      pendingLkpdIds[key] = true;
    }
  });
  const pendingSum = (AppState.sumatifSubmissions || []).filter(
    s => String(s.status || '').trim() !== 'Sudah Dinilai'
  ).length;

  return {
    lkpd: Object.keys(pendingLkpdIds).length,
    sumatif: pendingSum,
    total: Object.keys(pendingLkpdIds).length + pendingSum
  };
}

function updateUserProfileUI() {
  const u = AppState.user;
  if (!u) return;

  const avatarEl = document.getElementById('sidebar-avatar');
  const nameEl   = document.getElementById('sidebar-user-name');
  const roleEl   = document.getElementById('sidebar-user-role');
  const scopeEl  = document.getElementById('sidebar-user-scope');
  const semPill  = document.getElementById('topbar-semester-pill');

  const initial = (u.nama || u.username || 'U').trim().charAt(0).toUpperCase();
  if (avatarEl) avatarEl.textContent = initial;
  if (nameEl)   nameEl.textContent = u.nama || u.username;

  if (roleEl) {
    roleEl.textContent = u.role || '-';
    const roleClasses = {
      'Admin': 'badge-danger',
      'Kepala Sekolah': 'badge-purple',
      'Guru': 'badge-primary',
      'Siswa': 'badge-success'
    };
    roleEl.className = 'badge ' + (roleClasses[u.role] || 'badge-primary');
  }

  if (scopeEl) {
    if (u.role === 'Siswa') {
      scopeEl.textContent = (u.rombel || u.kelas || 'Siswa') + ' • NISN ' + (u.username || '-');
    } else if (u.role === 'Guru') {
      scopeEl.textContent = u.penugasan ? ('Pengampu: ' + u.penugasan) : 'Guru';
    } else if (u.role === 'Kepala Sekolah') {
      scopeEl.textContent = 'Supervisi Seluruh Kelas';
    } else {
      scopeEl.textContent = 'Administrator LMS';
    }
  }

  if (semPill) {
    semPill.textContent = 'TA ' + (AppState.defaultAcademicYear || '2026/2027') + ' • ' + (AppState.defaultSemester || 'Ganjil');
  }
}

async function loadPortalData(options = {}) {
  const res = await apiPost('getPortalData', {}, {
    loaderText: options.loaderText || 'Sinkronisasi data portal LMS...',
    silent: Boolean(options.silent)
  });

  if (!res || res.status !== 'success') {
    if (res && res.code !== 'UNAUTHORIZED' && !options.silent) {
      showToast((res && res.message) || 'Gagal memuat data portal.', 'error');
    }
    return false;
  }

  AppState.permissions         = res.permissions || AppState.permissions;
  AppState.subjects            = res.subjects || [];
  AppState.allSubjects         = res.allSubjects || res.subjects || [];
  AppState.moduleCounts        = res.moduleCounts || {};
  AppState.katalogLKPD         = res.katalogLKPD || res.katalog || [];
  AppState.katalogSumatif      = res.katalogSumatif || [];
  AppState.lkpdUrlMap          = res.lkpdUrlMap || {};
  AppState.sumatifUrlMap       = res.sumatifUrlMap || {};
  AppState.sumatifKktpMap      = res.sumatifKktpMap || {};
  AppState.lkpdSubmissions     = res.lkpdSubmissions || res.submissions || [];
  AppState.sumatifSubmissions  = res.sumatifSubmissions || [];
  AppState.defaultAcademicYear = res.defaultAcademicYear || AppState.defaultAcademicYear;
  AppState.defaultSemester     = res.defaultSemester || AppState.defaultSemester;

  if (!AppState.activeKelasFilter) {
    const allowedCls = AppState.permissions.allowedClasses || [];
    AppState.activeKelasFilter = (AppState.user && AppState.user.kelas)
      ? AppState.user.kelas
      : (allowedCls[0] || 'Kelas 4');
  }

  // Bersihkan cache ruang mapel & laporan agar mencerminkan data terbaru
  if (options.clearViewCaches !== false) {
    AppState.workspaceCache     = null;
    AppState.masteryReportCache = null;
    AppState.legerCache         = null;
  }

  updateUserProfileUI();
  renderSidebarNav();
  return true;
}

// =========================================================================
// 5. SIDEBAR NAVIGASI DINAMIS (BERBASIS PERAN & RBAC)
// =========================================================================
function renderSidebarNav() {
  const nav = document.getElementById('sidebar-nav');
  if (!nav || !AppState.user) return;

  const role    = AppState.user.role;
  const pending = getPendingGradingCount();
  const parts   = [];

  // Grup Utama
  parts.push('<div class="nav-section-label">Menu Utama</div>');
  parts.push(buildNavBtn('dashboard', '🏠', role === 'Kepala Sekolah' ? 'Dasbor Eksekutif' : 'Dasbor Utama'));
  parts.push(buildNavBtn('subjects', '📚', 'Mata Pelajaran'));

  if (role !== 'Siswa') {
    parts.push('<div class="nav-section-label">Evaluasi & Pelaporan</div>');
    parts.push(buildNavBtn(
      'monitoring',
      '✅',
      role === 'Kepala Sekolah' ? 'Monitoring & Audit' : 'Monitoring & Koreksi',
      pending.total > 0 && role !== 'Kepala Sekolah' ? pending.total : 0
    ));
    parts.push(buildNavBtn('analytics', '📊', 'Analitik Sumatif & TP'));
    parts.push(buildNavBtn('leger', '📋', 'Leger Nilai Sumatif'));
    parts.push(buildNavBtn('rapor', '🎓', 'Rapor Siswa'));
  } else {
    parts.push('<div class="nav-section-label">Belajar Saya</div>');
    parts.push(buildNavBtn('rapor', '🎓', 'Rapor & Progres Saya'));
  }

  if (role === 'Admin') {
    parts.push('<div class="nav-section-label">Administrasi</div>');
    parts.push(buildNavBtn('curriculum', '⚙️', 'Kurikulum & Mapel'));
  }

  // Pintasan Ruang Mata Pelajaran
  if (AppState.subjects && AppState.subjects.length > 0) {
    parts.push('<div class="nav-section-label">Ruang Mapel</div>');
    AppState.subjects.forEach(s => {
      const isAct = AppState.currentView === 'subject-detail' &&
        AppState.activeSubject &&
        AppState.activeSubject.toLowerCase() === s.name.toLowerCase();
      parts.push(
        '<button type="button" class="nav-item' + (isAct ? ' active' : '') + '" data-nav-subject="' + escapeAttr(s.name) + '">' +
        '<span class="nav-icon">' + escapeHtml(s.icon || '📘') + '</span>' +
        '<span>' + escapeHtml(s.name) + '</span>' +
        '</button>'
      );
    });
  }

  nav.innerHTML = parts.join('');
}

function buildNavBtn(view, icon, label, badgeCount) {
  const isAct = AppState.currentView === view;
  const badgeHtml = badgeCount > 0 ? '<span class="nav-badge">' + badgeCount + '</span>' : '';
  return (
    '<button type="button" class="nav-item' + (isAct ? ' active' : '') + '" data-nav-view="' + escapeAttr(view) + '">' +
    '<span class="nav-icon">' + icon + '</span>' +
    '<span>' + escapeHtml(label) + '</span>' +
    badgeHtml +
    '</button>'
  );
}

// =========================================================================
// 6. ROUTER TAMPILAN & PEMBUKA RUANG MATA PELAJARAN
// =========================================================================
const VIEW_META = {
  'dashboard':      { title: 'Dasbor Utama',               sub: 'Ringkasan aktivitas, progres & pintasan cepat' },
  'subjects':       { title: 'Mata Pelajaran',             sub: 'Pilih mata pelajaran untuk membuka modul & asesmen' },
  'subject-detail': { title: 'Ruang Mata Pelajaran',       sub: 'Modul, topik, LKPD, sumatif, remedial & refleksi' },
  'monitoring':     { title: 'Monitoring & Koreksi',       sub: 'Pantau kiriman siswa, koreksi, revisi nilai & log audit' },
  'analytics':      { title: 'Analitik Sumatif & TP',      sub: 'Analisis ketercapaian TP dan butir soal V4.3' },
  'leger':          { title: 'Leger Nilai Sumatif',        sub: 'Rekap nilai sumatif lintas seluruh mata pelajaran' },
  'rapor':          { title: 'Rapor & Progres Terpadu',    sub: 'Riwayat nilai LKPD, sumatif, TP & refleksi siswa' },
  'curriculum':     { title: 'Kurikulum & Mata Pelajaran', sub: 'Kelola daftar mata pelajaran aktif per jenjang kelas' }
};

function navigateTo(viewName, opts = {}) {
  if (!AppState.user) {
    showLoginScreen();
    return;
  }

  // Guard RBAC ringan di frontend
  const role = AppState.user.role;
  if (role === 'Siswa' && ['monitoring', 'analytics', 'leger', 'curriculum'].includes(viewName)) {
    viewName = 'dashboard';
  }
  if (viewName === 'curriculum' && role !== 'Admin') {
    viewName = 'dashboard';
  }

  AppState.currentView = viewName;

  // Hancurkan chart lama saat meninggalkan tampilan agar memori tetap bersih
  if (viewName !== 'analytics' && viewName !== 'subject-detail' && viewName !== 'dashboard') {
    Object.keys(AppState.charts || {}).forEach(k => destroyChart(k));
  }

  // Tampilkan section aktif
  document.querySelectorAll('.view-section').forEach(sec => sec.classList.add('hidden'));
  const targetSec = document.getElementById('view-' + viewName);
  if (targetSec) targetSec.classList.remove('hidden');

  // Update header & metadata cetak
  const meta     = VIEW_META[viewName] || VIEW_META.dashboard;
  const titleEl  = document.getElementById('topbar-title');
  const subEl    = document.getElementById('topbar-subtitle');
  const printEl  = document.getElementById('print-subtitle-meta');

  const displayTitle = opts.title || (
    viewName === 'subject-detail' && AppState.activeSubject
      ? AppState.activeSubject
      : (viewName === 'dashboard' && role === 'Kepala Sekolah' ? 'Dasbor Eksekutif' : meta.title)
  );
  const displaySub = opts.subtitle || meta.sub;

  if (titleEl) titleEl.textContent = displayTitle;
  if (subEl)   subEl.textContent   = displaySub;
  if (printEl) {
    printEl.textContent = displayTitle + ' • ' + (AppState.activeKelasFilter || 'Semua Kelas')
      + ' • TA ' + AppState.defaultAcademicYear + ' (' + AppState.defaultSemester + ')';
  }

  renderSidebarNav();
  closeSidebar();
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Dispatch render handler
  const renderMap = {
    'dashboard':      () => typeof renderDashboardView === 'function' && renderDashboardView(),
    'subjects':       () => typeof renderSubjectsView === 'function' && renderSubjectsView(),
    'subject-detail': () => typeof renderSubjectDetailView === 'function' && renderSubjectDetailView(),
    'monitoring':     () => typeof renderMonitoringView === 'function' && renderMonitoringView(opts),
    'analytics':      () => typeof renderAnalyticsView === 'function' && renderAnalyticsView(opts),
    'leger':          () => typeof renderLegerView === 'function' && renderLegerView(opts),
    'rapor':          () => typeof renderRaporView === 'function' && renderRaporView(opts),
    'curriculum':     () => typeof renderCurriculumView === 'function' && renderCurriculumView()
  };

  const fn = renderMap[viewName];
  if (fn) {
    fn();
  }
}

function openSubjectWorkspace(subjectName, tab = 'modul') {
  if (!subjectName) return;
  const changedSubject = AppState.activeSubject !== subjectName;
  AppState.activeSubject    = subjectName;
  AppState.activeSubjectTab = tab || 'modul';
  if (changedSubject) {
    AppState.workspaceCache     = null;
    AppState.masteryReportCache = null;
  }
  const meta = getSubjectMeta(subjectName);
  navigateTo('subject-detail', {
    title: meta.icon + ' ' + meta.name,
    subtitle: 'Ruang Belajar • ' + (AppState.activeKelasFilter || 'Kelas Aktif')
  });
}

// =========================================================================
// 7. HANDLER LOGIN MANUAL, SSO SIMS & LOGOUT
// =========================================================================
async function handleManualLogin(e) {
  e.preventDefault();
  const userEl = document.getElementById('login-username');
  const passEl = document.getElementById('login-password');
  const errEl  = document.getElementById('login-error');
  const btn    = document.getElementById('btn-login-submit');

  const username = (userEl && userEl.value.trim()) || '';
  const password = (passEl && passEl.value.trim()) || '';

  if (!username || !password) {
    if (errEl) {
      errEl.textContent = 'Username dan kata sandi wajib diisi.';
      errEl.classList.remove('hidden');
    }
    return;
  }

  if (errEl) errEl.classList.add('hidden');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Memverifikasi...';
  }

  const res = await apiPost('login', { username: username, password: password }, { loaderText: 'Memverifikasi akun...' });

  if (btn) {
    btn.disabled = false;
    btn.textContent = 'Masuk ke Portal LMS';
  }

  if (!res || res.status !== 'success') {
    const msg = (res && res.message) || 'Login gagal. Periksa kembali username dan kata sandi.';
    if (errEl) {
      errEl.textContent = msg;
      errEl.classList.remove('hidden');
    }
    return;
  }

  saveSession(res.user, res.token);
  showAppShell();
  const loaded = await loadPortalData();
  if (loaded) {
    showToast('Selamat datang, ' + (res.user.nama || res.user.username) + '!', 'success');
    navigateTo('dashboard');
  }
}

async function trySSOLogin() {
  const params      = new URLSearchParams(window.location.search);
  const ssoUser     = params.get('sso_user') || params.get('username') || '';
  const ssoToken    = params.get('sso_token') || '';
  const directToken = params.get('lms_token') || params.get('token') || '';

  if (!ssoUser && !directToken) return false;

  // Bersihkan token sensitif dari URL bar agar tidak tersimpan di riwayat browser
  try {
    const cleanUrl = window.location.pathname + window.location.hash;
    window.history.replaceState({}, document.title, cleanUrl);
  } catch (e) {}

  const ssoBox = document.getElementById('sso-status-box');
  if (ssoBox) {
    ssoBox.textContent = 'Memverifikasi sesi SSO SIMS...';
    ssoBox.classList.remove('hidden');
  }

  const payload = directToken && !ssoUser
    ? { token: directToken }
    : { ssoUsername: ssoUser, ssoToken: ssoToken };

  const res = await apiPost('verifySSO', payload, { loaderText: 'Memverifikasi SSO SIMS...' });
  if (ssoBox) ssoBox.classList.add('hidden');

  if (res && res.status === 'success' && res.token) {
    saveSession(res.user, res.token);
    showAppShell();
    const loaded = await loadPortalData();
    if (loaded) {
      showToast('Berhasil masuk melalui SSO SIMS!', 'success');
      navigateTo('dashboard');
      return true;
    }
  }

  showLoginScreen((res && res.message) || 'Sesi SSO tidak valid. Silakan masuk manual.');
  return false;
}

async function restoreStoredSession() {
  let savedToken = null;
  let savedUser  = null;
  try {
    savedToken = localStorage.getItem(STORAGE_KEYS.TOKEN);
    savedUser  = parseJsonSafe(localStorage.getItem(STORAGE_KEYS.USER), null);
  } catch (e) {}

  if (!savedToken) {
    showLoginScreen();
    return false;
  }

  AppState.token = savedToken;
  AppState.user  = savedUser;

  const check = await apiPost('validateSession', { token: savedToken }, { loaderText: 'Memeriksa sesi login...' });
  if (!check || check.status !== 'success') {
    clearSession();
    showLoginScreen();
    return false;
  }

  saveSession(Object.assign({}, savedUser || {}, check.user || {}), savedToken);
  showAppShell();
  const loaded = await loadPortalData();
  if (loaded) {
    navigateTo('dashboard');
    return true;
  }
  return false;
}

async function handleLogout() {
  const conf = await openConfirmModal({
    title: 'Keluar dari LMS',
    message: 'Apakah Anda yakin ingin keluar dari akun Anda?',
    okText: 'Ya, Keluar',
    okClass: 'btn-danger'
  });
  if (!conf.confirmed) return;

  clearSession();
  const passEl = document.getElementById('login-password');
  if (passEl) passEl.value = '';
  showLoginScreen();
  showToast('Anda telah keluar dari Portal LMS.', 'info');
}

async function handleManualRefresh() {
  const btn = document.getElementById('btn-refresh-portal');
  if (btn) btn.disabled = true;

  const ok = await loadPortalData({ loaderText: 'Memperbarui seluruh data LMS...' });
  if (btn) btn.disabled = false;

  if (ok) {
    showToast('Data portal berhasil diperbarui!', 'success');
    navigateTo(AppState.currentView);
  }
}

// =========================================================================
// 8. INISIALISASI SAAT HALAMAN SIAP
// =========================================================================
document.addEventListener('DOMContentLoaded', async () => {
  // Pasang tema tersimpan
  let savedTheme = 'light';
  try { savedTheme = localStorage.getItem(STORAGE_KEYS.THEME) || 'light'; } catch (e) {}
  applyTheme(savedTheme);

  // Tombol tema
  const btnThemeTop = document.getElementById('btn-theme-toggle');
  const btnThemeLog = document.getElementById('btn-theme-login');
  if (btnThemeTop) btnThemeTop.addEventListener('click', toggleTheme);
  if (btnThemeLog) btnThemeLog.addEventListener('click', toggleTheme);

  // Form login & toggle password
  const loginForm = document.getElementById('login-form');
  if (loginForm) loginForm.addEventListener('submit', handleManualLogin);

  const togglePass = document.getElementById('btn-toggle-pass');
  if (togglePass) {
    togglePass.addEventListener('click', () => {
      const inp = document.getElementById('login-password');
      if (!inp) return;
      const isHidden = inp.type === 'password';
      inp.type = isHidden ? 'text' : 'password';
      togglePass.textContent = isHidden ? '🙈' : '👁️';
    });
  }

  // Sidebar mobile
  const btnOpenSb  = document.getElementById('btn-open-sidebar');
  const btnCloseSb = document.getElementById('btn-close-sidebar');
  const backdropSb = document.getElementById('sidebar-backdrop');
  if (btnOpenSb)  btnOpenSb.addEventListener('click', openSidebar);
  if (btnCloseSb) btnCloseSb.addEventListener('click', closeSidebar);
  if (backdropSb) backdropSb.addEventListener('click', closeSidebar);

  // Delegasi klik navigasi sidebar
  const nav = document.getElementById('sidebar-nav');
  if (nav) {
    nav.addEventListener('click', (e) => {
      const viewBtn = e.target.closest('[data-nav-view]');
      if (viewBtn) {
        navigateTo(viewBtn.getAttribute('data-nav-view'));
        return;
      }
      const subBtn = e.target.closest('[data-nav-subject]');
      if (subBtn) {
        openSubjectWorkspace(subBtn.getAttribute('data-nav-subject'), 'modul');
      }
    });
  }

  // Tombol muat ulang & keluar
  const btnRefresh = document.getElementById('btn-refresh-portal');
  const btnLogout  = document.getElementById('btn-logout');
  if (btnRefresh) btnRefresh.addEventListener('click', handleManualRefresh);
  if (btnLogout)  btnLogout.addEventListener('click', handleLogout);

  // Urutan boot: 1) Cek SSO dari SIMS -> 2) Cek sesi tersimpan -> 3) Tampilkan login
  const viaSSO = await trySSOLogin();
  if (!viaSSO) {
    await restoreStoredSession();
  }
});
