/* =========================================================================
   LMS V6.1 — AUTENTIKASI, SESI, SIDEBAR COLLAPSIBLE & NAVIGASI UTAMA
   ========================================================================= */

(function () {
  'use strict';

  const VIEW_META = {
    dashboard: {
      title: 'Dasbor Utama',
      subtitle: 'Ringkasan kurikulum, katalog LKPD/Sumatif, dan monitoring penilaian'
    },
    subject: {
      title: 'Ruang Mata Pelajaran',
      subtitle: 'Modul ajar, topik, aktivitas belajar, remedial, dan refleksi'
    },
    analytics: {
      title: 'Analitik Sumatif & TP',
      subtitle: 'Ketuntasan KKTP, penguasaan Tujuan Pembelajaran, dan analisis butir soal'
    },
    leger: {
      title: 'Leger Nilai Sumatif',
      subtitle: 'Rekapitulasi nilai lintas mata pelajaran siap ekspor & cetak'
    },
    rapor: {
      title: 'Rapor & Progres Siswa',
      subtitle: 'Laporan capaian belajar terpadu siap cetak A4'
    },
    admin: {
      title: 'Kelola Mata Pelajaran',
      subtitle: 'Pengaturan daftar mapel, kelas aktif, dan penugasan guru'
    }
  };

  /* ---------------- PENYIMPANAN SESI (KOMPATIBEL LKPD V4.2) ---------------- */
  function saveSession(token, user) {
    const cleanUser = {
      role: user.role || user.r || 'Siswa',
      username: user.username || user.u || '',
      nama: user.nama || user.name || user.n || user.username || user.u || '',
      kelas: window.normalizeKelas(user.kelas || user.k || ''),
      rombel: user.rombel || user.rm || '',
      mapel: user.mapel || user.m || [],
      allowedClasses: user.allowedClasses || user.ac || []
    };
    const payload = { token: token || '', user: cleanUser, savedAt: Date.now() };
    localStorage.setItem(window.LMS_CONFIG.SESSION_KEY, JSON.stringify(payload));
    if (cleanUser.username) localStorage.setItem('sdn1_sso_user', cleanUser.username);
    window.AppState.session = payload;
    window.AppState.token = payload.token;
    window.AppState.user = cleanUser;
  }

  function loadStoredSession() {
    const parsed = window.parseJsonSafe(localStorage.getItem(window.LMS_CONFIG.SESSION_KEY), null);
    if (!parsed || !parsed.token || !parsed.user) return null;
    return parsed;
  }

  function clearSession() {
    localStorage.removeItem(window.LMS_CONFIG.SESSION_KEY);
    localStorage.removeItem('sdn1_sso_user');
    localStorage.removeItem('sdn1_sso_token');
    localStorage.removeItem('userSession');
    window.AppState.session = null;
    window.AppState.token = '';
    window.AppState.user = null;
    window.AppState.portalData = null;
    window.AppState.subjects = [];
    window.AppState.lkpdCatalog = [];
    window.AppState.sumatifCatalog = [];
    window.AppState.lkpdSubmissions = [];
    window.AppState.sumatifSubmissions = [];
    window.AppState.workspace = null;
  }

  /* ---------------- TAMPILAN LOGIN VS APLIKASI ---------------- */
  function showLoginScreen(errorMsg = '') {
    const login = document.getElementById('login-screen');
    const shell = document.getElementById('app-shell');
    const errEl = document.getElementById('login-error');
    if (shell) shell.classList.add('hidden');
    if (login) login.classList.remove('hidden');
    if (errEl) {
      errEl.textContent = errorMsg;
      errEl.classList.toggle('hidden', !errorMsg);
    }
  }

  function showAppShell() {
    const login = document.getElementById('login-screen');
    const shell = document.getElementById('app-shell');
    if (login) login.classList.add('hidden');
    if (shell) shell.classList.remove('hidden');

    const role = window.getUserRole();
    const nama = window.getUserName();
    const kls  = window.getUserKelas();

    const avEl = document.getElementById('sidebar-user-avatar');
    const nmEl = document.getElementById('sidebar-user-name');
    const rlEl = document.getElementById('sidebar-user-role');
    if (avEl) avEl.textContent = (nama.charAt(0) || 'U').toUpperCase();
    if (nmEl) nmEl.textContent = nama;
    if (rlEl) rlEl.textContent = role + (kls ? ` • ${kls}` : '');

    // Sembunyikan menu sesuai peran
    document.querySelectorAll('#sidebar-nav .nav-item[data-roles]').forEach(btn => {
      const allowed = String(btn.dataset.roles || '').split(',').map(x => x.trim());
      btn.classList.toggle('hidden', !allowed.includes(role));
    });

    const raporLbl = document.getElementById('nav-rapor-label');
    if (raporLbl) raporLbl.textContent = role === 'Siswa' ? 'Rapor Saya' : 'Rapor & Progres Siswa';
  }

  /* ---------------- SIDEBAR MOBILE & COLLAPSIBLE MAPEL ---------------- */
  function setMobileSidebar(open) {
    const sb = document.getElementById('sidebar');
    const bd = document.getElementById('sidebar-backdrop');
    if (sb) sb.classList.toggle('open', open);
    if (bd) bd.classList.toggle('show', open);
  }

  function applySubjectsCollapse(isOpen) {
    const toggle = document.getElementById('sidebar-subjects-toggle');
    const list   = document.getElementById('sidebar-subjects-list');
    if (toggle) toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    if (list) list.classList.toggle('collapsed', !isOpen);
    localStorage.setItem(window.LMS_CONFIG.SIDEBAR_SUBJ_KEY, isOpen ? '1' : '0');
  }

  window.renderSidebarSubjects = function () {
    const list = document.getElementById('sidebar-subjects-list');
    if (!list) return;
    const subjects = window.AppState.subjects || [];
    const counts   = window.AppState.moduleCounts || {};

    if (!subjects.length) {
      list.innerHTML = `<div class="text-muted" style="padding:8px 12px;font-size:12px;">Belum ada mata pelajaran aktif.</div>`;
      return;
    }

    list.innerHTML = subjects.map((s, idx) => {
      const name  = typeof s === 'string' ? s : String(s.name || s.nama || s.subject || '').trim();
      const color = (s && s.color) || window.getSubjectColor(name, idx);
      const cnt   = counts[name.toLowerCase()] ?? s.moduleCount ?? '';
      const active = window.AppState.currentView === 'subject' && window.AppState.currentSubject.toLowerCase() === name.toLowerCase();
      return `
        <button type="button" class="nav-item ${active ? 'active' : ''}" data-subject-name="${window.esc(name)}">
          <span class="subj-dot" style="background:${window.esc(color)};"></span>
          <span class="nav-text">${window.esc(name)}</span>
          ${cnt !== '' && cnt !== null && cnt !== undefined ? `<span class="nav-pill">${window.esc(cnt)}</span>` : ''}
        </button>`;
    }).join('');

    list.querySelectorAll('[data-subject-name]').forEach(btn => {
      btn.addEventListener('click', () => {
        window.navigateTo('subject', { subject: btn.dataset.subjectName });
      });
    });
  };

  /* ---------------- SINKRONISASI DATA PORTAL ---------------- */
  window.refreshAllPortalData = async function (showToastMsg = false) {
    try {
      const res = await window.apiPost('getPortalData', {}, {
        loadingText: 'Menyinkronkan data portal...'
      });

      window.AppState.portalData = res;
      if (res.permissions) window.AppState.permissions = res.permissions;

      // Normalisasi daftar mata pelajaran dari berbagai kemungkinan bentuk respons
      const rawSubs = res.subjects || (res.data && res.data.subjects) || [];
      window.AppState.subjects = Array.isArray(rawSubs) ? rawSubs : [];
      window.AppState.moduleCounts = res.moduleCounts || (res.data && res.data.moduleCounts) || {};

      // Katalog LKPD & Sumatif (dukung variasi nama properti dari berbagai versi GAS)
      window.AppState.lkpdCatalog    = res.lkpdCatalog || res.katalogLKPD || res.katalogLkpd || res.katalog || res.lkpdList || [];
      window.AppState.sumatifCatalog = res.sumatifCatalog || res.katalogSumatif || res.sumatifList || [];

      // Transaksi/Submission (ambil juga fallback endpoint khusus agar kompatibel penuh)
      window.AppState.lkpdSubmissions    = res.lkpdSubmissions || res.lkpdData || [];
      window.AppState.sumatifSubmissions = res.sumatifSubmissions || res.sumatifData || [];

      if (!window.AppState.lkpdSubmissions.length && window.getUserRole() !== 'Siswa') {
        try {
          const lRes = await window.apiPost('getDashboardData', {}, { silent: true });
          window.AppState.lkpdSubmissions = lRes.data || [];
        } catch { /* biarkan kosong jika tidak diizinkan */ }
      }
      if (!window.AppState.sumatifSubmissions.length && window.getUserRole() !== 'Siswa') {
        try {
          const sRes = await window.apiPost('getSumatifDashboardData', {}, { silent: true });
          window.AppState.sumatifSubmissions = sRes.data || [];
        } catch { /* biarkan kosong jika tidak diizinkan */ }
      }

      window.renderSidebarSubjects();
      if (showToastMsg) window.toast('Data portal berhasil disinkronkan.', 'success');
    } catch (err) {
      console.error('refreshAllPortalData error:', err);
    }
  };

  /* ---------------- NAVIGASI ANTAR HALAMAN ---------------- */
  window.navigateTo = async function (view, opts = {}) {
    const role = window.getUserRole();
    if (view === 'admin' && role !== 'Admin') view = 'dashboard';
    if ((view === 'analytics' || view === 'leger') && role === 'Siswa') view = 'dashboard';

    window.AppState.currentView = view;
    if (view === 'subject' && opts.subject) {
      window.AppState.currentSubject = opts.subject;
    }

    // Aktifkan section
    document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
    const targetSec = document.getElementById(`view-${view}`);
    if (targetSec) targetSec.classList.add('active');

    // Aktifkan highlight sidebar
    document.querySelectorAll('#sidebar-nav .nav-item[data-view]').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.view === view);
    });
    window.renderSidebarSubjects();

    // Perbarui Topbar
    const meta = VIEW_META[view] || VIEW_META.dashboard;
    const tEl  = document.getElementById('page-title');
    const sEl  = document.getElementById('page-subtitle');
    if (tEl) tEl.textContent = (view === 'subject' && window.AppState.currentSubject)
      ? window.AppState.currentSubject
      : meta.title;
    if (sEl) sEl.textContent = (view === 'subject' && window.AppState.currentSubject)
      ? `Ruang belajar terstruktur • ${meta.subtitle}`
      : meta.subtitle;

    setMobileSidebar(false);

    // Panggil renderer modul
    if (view === 'dashboard' && typeof window.renderDashboardView === 'function') {
      await window.renderDashboardView();
    } else if (view === 'subject' && typeof window.renderSubjectView === 'function') {
      await window.renderSubjectView(window.AppState.currentSubject, opts.tab);
    } else if (view === 'analytics' && typeof window.renderAnalyticsView === 'function') {
      await window.renderAnalyticsView();
    } else if (view === 'leger' && typeof window.renderLegerView === 'function') {
      await window.renderLegerView();
    } else if (view === 'rapor' && typeof window.renderRaporView === 'function') {
      await window.renderRaporView(opts.nisn);
    } else if (view === 'admin' && typeof window.renderAdminSubjectsView === 'function') {
      await window.renderAdminSubjectsView();
    } else if (targetSec && !targetSec.innerHTML.trim()) {
      targetSec.innerHTML = `<div class="empty-state"><div class="empty-icon">${window.icon('compass', 26)}</div><h4>Modul sedang dimuat</h4><p>Pastikan seluruh file JavaScript pada folder <code>js/</code> sudah terpasang lengkap.</p></div>`;
    }
  };

  /* ---------------- LOGOUT (100% BEBAS MACET) ---------------- */
  window.forceLogout = function (message = '') {
    clearSession();
    showLoginScreen(message);
    if (message) window.toast(message, 'warning');
  };

  async function handleLogoutClick() {
    const ok = await window.confirmDialog({
      title: 'Keluar dari Portal LMS',
      message: 'Apakah Anda yakin ingin keluar dari akun ini?',
      okText: 'Ya, Keluar',
      okClass: 'btn-danger'
    });
    if (!ok) return;
    clearSession();
    showLoginScreen('');
    window.toast('Anda telah keluar dari portal.', 'info');
  }

  /* ---------------- LOGIN SUBMIT ---------------- */
  async function handleLoginSubmit(e) {
    e.preventDefault();
    const userIn = document.getElementById('login-username');
    const passIn = document.getElementById('login-password');
    const errEl  = document.getElementById('login-error');
    const btn    = document.getElementById('login-btn');

    const username = (userIn && userIn.value || '').trim();
    const password = (passIn && passIn.value || '').trim();

    if (!username || !password) {
      if (errEl) {
        errEl.textContent = 'Username / NISN dan Kata Sandi wajib diisi.';
        errEl.classList.remove('hidden');
      }
      return;
    }

    if (errEl) errEl.classList.add('hidden');
    if (btn) btn.disabled = true;

    try {
      const res = await window.apiPost('login', { username, password }, {
        loadingText: 'Memverifikasi akun...',
        silent: true
      });
      if (!res || res.status !== 'success') {
        throw new Error((res && res.message) || 'Username atau kata sandi salah.');
      }
      saveSession(res.token || '', res.user || {});
      showAppShell();
      await window.refreshAllPortalData(false);
      await window.navigateTo('dashboard');
      window.toast(`Selamat datang, ${window.getUserName()}!`, 'success');
      if (passIn) passIn.value = '';
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || 'Gagal masuk ke server.';
        errEl.classList.remove('hidden');
      }
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  /* ---------------- INISIALISASI SAAT HALAMAN DIBUKA ---------------- */
  async function bootstrap() {
    // Tema tersimpan
    window.applyTheme(localStorage.getItem(window.LMS_CONFIG.THEME_KEY) || 'light');

    // Status lipat Ruang Mapel
    const subjOpen = localStorage.getItem(window.LMS_CONFIG.SIDEBAR_SUBJ_KEY);
    applySubjectsCollapse(subjOpen !== '0');

    // Binding event UI global
    const loginForm = document.getElementById('login-form');
    if (loginForm) loginForm.addEventListener('submit', handleLoginSubmit);

    const togglePw = document.getElementById('login-toggle-pw');
    if (togglePw) {
      togglePw.addEventListener('click', () => {
        const pw = document.getElementById('login-password');
        if (pw) pw.type = pw.type === 'password' ? 'text' : 'password';
      });
    }

    const btnLogout = document.getElementById('btn-logout');
    if (btnLogout) btnLogout.addEventListener('click', handleLogoutClick);

    const btnOpen = document.getElementById('btn-open-sidebar');
    if (btnOpen) btnOpen.addEventListener('click', () => setMobileSidebar(true));

    const btnClose = document.getElementById('btn-close-sidebar');
    if (btnClose) btnClose.addEventListener('click', () => setMobileSidebar(false));

    const bd = document.getElementById('sidebar-backdrop');
    if (bd) bd.addEventListener('click', () => setMobileSidebar(false));

    const subjToggle = document.getElementById('sidebar-subjects-toggle');
    if (subjToggle) {
      subjToggle.addEventListener('click', () => {
        const cur = subjToggle.getAttribute('aria-expanded') === 'true';
        applySubjectsCollapse(!cur);
      });
    }

    document.querySelectorAll('#sidebar-nav .nav-item[data-view]').forEach(btn => {
      btn.addEventListener('click', () => window.navigateTo(btn.dataset.view));
    });

    const btnRefresh = document.getElementById('btn-refresh-data');
    if (btnRefresh) {
      btnRefresh.addEventListener('click', async () => {
        await window.refreshAllPortalData(true);
        await window.navigateTo(window.AppState.currentView, { subject: window.AppState.currentSubject });
      });
    }

    const btnTheme = document.getElementById('btn-toggle-theme');
    if (btnTheme) btnTheme.addEventListener('click', window.toggleTheme);

    const modalClose = document.getElementById('modal-generic-close');
    if (modalClose) modalClose.addEventListener('click', window.closeModal);

    const modalOverlay = document.getElementById('modal-generic');
    if (modalOverlay) {
      modalOverlay.addEventListener('click', (e) => {
        if (e.target === modalOverlay) window.closeModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        window.closeModal();
        setMobileSidebar(false);
      }
    });

    // Cek SSO URL (?sso_user=...&sso_token=... atau ?sso=...) & localStorage dari Portal SIMS
    const urlParams = new URLSearchParams(window.location.search);
    const ssoUserParam  = urlParams.get('sso_user') || urlParams.get('ssoUsername') || '';
    const ssoTokenParam = urlParams.get('sso_token') || urlParams.get('ssoToken') || urlParams.get('sso') || '';
    const ssoUsername   = ssoUserParam || localStorage.getItem('sdn1_sso_user') || '';
    const ssoToken      = ssoTokenParam || localStorage.getItem('sdn1_sso_token') || '';
    const hasExplicitSsoQuery = Boolean(ssoUserParam || ssoTokenParam);

    const stored = loadStoredSession();
    if (!hasExplicitSsoQuery && stored) {
      window.AppState.session = stored;
      window.AppState.token = stored.token;
      window.AppState.user = stored.user;

      try {
        const vRes = await window.apiPost('validateSession', { token: stored.token }, {
          loadingText: 'Memulihkan sesi...',
          silent: true
        });
        if (vRes && vRes.status === 'success') {
          if (vRes.user) saveSession(vRes.token || stored.token, vRes.user);
          showAppShell();
          await window.refreshAllPortalData(false);
          await window.navigateTo('dashboard');
          return;
        }
      } catch {
        // Jika validasi token gagal, lanjut cek SSO dari SIMS sebelum menampilkan login
      }
    }

    if (ssoUsername && ssoToken) {
      try {
        const verifyPayload = ssoToken.includes('.')
          ? { token: ssoToken, ssoUsername, ssoToken }
          : { ssoUsername, ssoToken };
        const res = await window.apiPost('verifySSO', verifyPayload, {
          loadingText: 'Memverifikasi akses SSO...',
          silent: true
        });
        if (res && res.status === 'success' && res.user) {
          saveSession(res.token || ssoToken, res.user);
          if (ssoToken && !ssoToken.includes('.')) localStorage.setItem('sdn1_sso_token', ssoToken);
          urlParams.delete('sso');
          urlParams.delete('ssoToken');
          urlParams.delete('sso_user');
          urlParams.delete('ssoUsername');
          urlParams.delete('sso_token');
          const cleanUrl = window.location.pathname + (urlParams.toString() ? '?' + urlParams.toString() : '');
          window.history.replaceState({}, '', cleanUrl);
          showAppShell();
          await window.refreshAllPortalData(false);
          await window.navigateTo('dashboard');
          return;
        }
      } catch (err) {
        console.warn('SSO verify failed:', err);
      }
    }

    clearSession();
    showLoginScreen(stored ? 'Sesi Anda sudah berakhir. Silakan masuk kembali.' : '');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})();
