/* =========================================================================
   LMS V6.1 — KONFIGURASI, UTILITAS, ICON SVG, API CLIENT & MODAL ENGINE
   SD NEGERI 1 SUKAHAJI (NPSN: 20212211)
   ========================================================================= */

window.LMS_CONFIG = {
  // Tempelkan URL Web App GAS lengkap Anda di sini (sama dengan yang dipakai LKPD/Sumatif)
  GAS_URL: 'https://script.google.com/macros/s/AKfycby5rj16xD-15Q1s0UxtK-h8AZEwbvAt5bsdGtsBuhkP-urB5SJzKlk8usPaNkdwcoqS/exec',

  // WAJIB sama persis agar auto-fill NISN di LKPD V4.2 tetap berjalan
  SESSION_KEY: 'sdn1_sukahaji_lms_session',
  THEME_KEY: 'sdn1_lms_theme',
  SIDEBAR_SUBJ_KEY: 'sdn1_lms_subjects_open',

  SCHOOL_NAME: 'SD Negeri 1 Sukahaji',
  SCHOOL_SUB: 'NPSN 20212211 • Cihaurbeuti, Ciamis',
  DEFAULT_KKTP: 75,
  DEFAULT_TA: '2026/2027',
  CLASSES: ['Kelas 1', 'Kelas 2', 'Kelas 3', 'Kelas 4', 'Kelas 5', 'Kelas 6'],
  SEMESTERS: ['Ganjil', 'Genap'],
  SUBJECT_COLORS: ['#4f46e5', '#0d9488', '#2563eb', '#7c3aed', '#d97706', '#dc2626', '#059669', '#db2777']
};

window.AppState = {
  session: null,
  token: '',
  user: null,
  permissions: { allowedClasses: [], allowedSubjects: [] },
  subjects: [],
  moduleCounts: {},
  lkpdCatalog: [],
  sumatifCatalog: [],
  lkpdSubmissions: [],
  sumatifSubmissions: [],
  portalData: null,

  currentView: 'dashboard',
  currentSubject: '',
  currentSubjectTab: 'alur',
  workspace: null,
  subjectFilter: { kelas: '', semester: 'ALL', tahunAjaran: 'ALL' },

  charts: {},
  analyticsCache: null,
  legerCache: null
};

/* ================= IKON SVG MODERN (GAYA LUCIDE) ================= */
window.LMS_ICONS = {
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>',
  clipboard: '<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  unlock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  edit: '<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>',
  trash: '<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  award: '<circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/>',
  refresh: '<polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',
  chart: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>',
  users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
  spark: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  printer: '<polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>'
};

window.icon = function (name, size = 16, extraClass = '') {
  const path = window.LMS_ICONS[name] || window.LMS_ICONS.file;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="${extraClass}" aria-hidden="true">${path}</svg>`;
};

/* ================= UTILITAS TEKS, TANGGAL & NILAI ================= */
window.esc = function (val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

window.parseJsonSafe = function (val, fallback) {
  if (val === null || val === undefined || val === '') return fallback;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(String(val));
  } catch {
    return fallback;
  }
};

window.normalizeKelas = function (k) {
  const s = String(k || '').trim();
  if (!s) return '';
  if (/^kelas\s+[1-6]$/i.test(s)) return 'Kelas ' + s.replace(/\D/g, '');
  const m = s.match(/([1-6])/);
  return m ? 'Kelas ' + m[1] : s;
};

window.getSubjectColor = function (subjectName, idx) {
  const palette = window.LMS_CONFIG.SUBJECT_COLORS;
  if (typeof idx === 'number') return palette[idx % palette.length];
  const s = String(subjectName || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return palette[h % palette.length];
};

window.formatDateWib = function (raw) {
  if (!raw) return '-';
  const d = raw instanceof Date ? raw : new Date(raw);
  if (isNaN(d.getTime())) return String(raw);
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta'
    }).format(d) + ' WIB';
  } catch {
    return d.toLocaleString('id-ID');
  }
};

// Mendukung nilai angka Sumatif (0-100) maupun predikat huruf LKPD V4.2 (A/B/C/D)
window.LETTER_TO_NUM = { A: 92, B: 82, C: 72, D: 60 };

window.getScoreMeta = function (raw, kktp = 75) {
  const s = String(raw ?? '').trim();
  if (!s || s === '-') {
    return { kind: 'empty', display: '-', num: null, letter: '', badgeClass: 'badge-neutral', passed: null };
  }
  const upper = s.toUpperCase();
  if (['A', 'B', 'C', 'D'].includes(upper)) {
    const cls = upper === 'A' ? 'badge-success'
      : upper === 'B' ? 'badge-info'
      : upper === 'C' ? 'badge-warning'
      : 'badge-danger';
    return {
      kind: 'letter',
      display: upper,
      num: window.LETTER_TO_NUM[upper],
      letter: upper,
      badgeClass: cls,
      passed: upper === 'A' || upper === 'B'
    };
  }
  const num = Number(s.replace(',', '.'));
  if (!Number.isNaN(num) && Number.isFinite(num)) {
    const passed = num >= Number(kktp || 75);
    return {
      kind: 'number',
      display: Number.isInteger(num) ? String(num) : num.toFixed(1),
      num,
      letter: '',
      badgeClass: passed ? 'badge-success' : 'badge-danger',
      passed
    };
  }
  return { kind: 'text', display: s, num: null, letter: '', badgeClass: 'badge-neutral', passed: null };
};

window.buildSubmissionLink = function (baseUrl, submissionId, viewRole = 'guru') {
  const url = String(baseUrl || '').trim();
  if (!url) return '';
  if (!submissionId) return url;
  try {
    const u = new URL(url, window.location.href);
    u.searchParams.set('submissionId', submissionId);
    u.searchParams.set('view', viewRole);
    return u.toString();
  } catch {
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}submissionId=${encodeURIComponent(submissionId)}&view=${encodeURIComponent(viewRole)}`;
  }
};

window.getUserRole = function () {
  const u = window.AppState.user;
  return String((u && (u.role || u.r)) || '').trim();
};

window.getUserName = function () {
  const u = window.AppState.user;
  return String((u && (u.nama || u.name || u.n || u.username || u.u)) || 'Pengguna').trim();
};

window.getUserId = function () {
  const u = window.AppState.user;
  return String((u && (u.username || u.nisn || u.u || u.id)) || '').trim();
};

window.getUserKelas = function () {
  const u = window.AppState.user;
  return window.normalizeKelas((u && (u.kelas || u.k)) || '');
};

window.isTeacherOrAdmin = function () {
  const r = window.getUserRole();
  return r === 'Guru' || r === 'Admin';
};

window.isStaff = function () {
  const r = window.getUserRole();
  return r === 'Guru' || r === 'Admin' || r === 'Kepala Sekolah';
};

/* ================= API CLIENT (APPS SCRIPT) ================= */
window.apiPost = async function (action, payload = {}, opts = {}) {
  const url = window.LMS_CONFIG.GAS_URL;
  if (!url || url.includes('GANTI_DENGAN')) {
    const err = new Error('URL Backend GAS belum diisi di file js/config.js.');
    if (!opts.silent) window.toast(err.message, 'error');
    throw err;
  }

  const body = Object.assign({}, payload, {
    action,
    token: payload.token || window.AppState.token || ''
  });

  if (opts.loadingText) window.showLoader(opts.loadingText);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow'
    });
    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error('Respons server bukan JSON valid.');
    }

    if (json && json.status === 'error') {
      const msg = String(json.message || 'Permintaan ditolak server.');
      // Deteksi token kedaluwarsa secara halus
      if (/sesi|token|login ulang|expired|unauthorized/i.test(msg) && action !== 'login' && action !== 'verifySSO') {
        if (typeof window.forceLogout === 'function') {
          window.forceLogout('Sesi Anda telah berakhir. Silakan masuk kembali.');
        }
      }
      if (!opts.silent) window.toast(msg, 'error');
      throw new Error(msg);
    }
    return json;
  } finally {
    if (opts.loadingText) window.hideLoader();
  }
};

window.apiGet = async function (action, params = {}) {
  const url = window.LMS_CONFIG.GAS_URL;
  if (!url || url.includes('GANTI_DENGAN')) {
    throw new Error('URL Backend GAS belum diisi di file js/config.js.');
  }
  const u = new URL(url);
  u.searchParams.set('action', action);
  Object.keys(params || {}).forEach(k => {
    if (params[k] !== undefined && params[k] !== null) u.searchParams.set(k, params[k]);
  });
  const res = await fetch(u.toString(), { redirect: 'follow' });
  const json = await res.json();
  if (json && json.status === 'error') throw new Error(json.message || 'Gagal membaca data.');
  return json;
};

/* ================= LOADER, TOAST, MODAL & CONFIRM ================= */
let _loaderCount = 0;

window.showLoader = function (text = 'Memuat data...') {
  _loaderCount++;
  const el = document.getElementById('global-loader');
  const txt = document.getElementById('loader-text');
  if (txt) txt.textContent = text;
  if (el) el.classList.remove('hidden');
};

window.hideLoader = function () {
  _loaderCount = Math.max(0, _loaderCount - 1);
  if (_loaderCount === 0) {
    const el = document.getElementById('global-loader');
    if (el) el.classList.add('hidden');
  }
};

window.toast = function (message, type = 'info', duration = 3800) {
  const box = document.getElementById('toast-container');
  if (!box) return;
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.textContent = String(message || '');
  box.appendChild(t);
  setTimeout(() => {
    t.style.opacity = '0';
    t.style.transform = 'translateY(-6px)';
    t.style.transition = 'all 0.2s ease';
    setTimeout(() => t.remove(), 220);
  }, duration);
};

window.openModal = function ({ title = 'Dialog', bodyHtml = '', footerHtml = '', size = '', onOpen = null }) {
  const overlay = document.getElementById('modal-generic');
  const dialog  = document.getElementById('modal-generic-dialog');
  const titleEl = document.getElementById('modal-generic-title');
  const bodyEl  = document.getElementById('modal-generic-body');
  const footEl  = document.getElementById('modal-generic-footer');
  if (!overlay || !dialog || !titleEl || !bodyEl || !footEl) return;

  dialog.className = 'modal-dialog' + (size ? ` modal-${size}` : '');
  titleEl.textContent = title;
  bodyEl.innerHTML = bodyHtml;
  footEl.innerHTML = footerHtml || '';
  footEl.classList.toggle('hidden', !footerHtml);
  overlay.classList.remove('hidden');

  if (typeof onOpen === 'function') onOpen(bodyEl, footEl);
};

window.closeModal = function () {
  const overlay = document.getElementById('modal-generic');
  if (overlay) overlay.classList.add('hidden');
};

window.confirmDialog = function ({
  title = 'Konfirmasi',
  message = 'Apakah Anda yakin ingin melanjutkan?',
  okText = 'Ya, Lanjutkan',
  cancelText = 'Batal',
  okClass = 'btn-primary',
  showInput = false,
  inputLabel = 'Catatan / Alasan',
  inputPlaceholder = 'Tuliskan catatan...',
  inputValue = ''
} = {}) {
  return new Promise(resolve => {
    const overlay  = document.getElementById('modal-confirm');
    const titleEl  = document.getElementById('confirm-title');
    const msgEl    = document.getElementById('confirm-message');
    const inpWrap  = document.getElementById('confirm-input-wrap');
    const inpLbl   = document.getElementById('confirm-input-label');
    const inpEl    = document.getElementById('confirm-input');
    const btnOk    = document.getElementById('confirm-btn-ok');
    const btnCan   = document.getElementById('confirm-btn-cancel');
    const btnClose = document.getElementById('confirm-btn-close');

    // Fallback aman jika elemen modal belum ada
    if (!overlay || !btnOk || !btnCan) {
      const ok = window.confirm(message);
      if (showInput) {
        if (!ok) return resolve({ ok: false, value: '' });
        const v = window.prompt(inputLabel, inputValue);
        return resolve(v === null ? { ok: false, value: '' } : { ok: true, value: v });
      }
      return resolve(ok);
    }

    if (titleEl) titleEl.textContent = title;
    if (msgEl) msgEl.textContent = message;
    btnOk.textContent = okText;
    btnOk.className = `btn ${okClass}`;
    btnCan.textContent = cancelText;

    if (inpWrap && inpEl) {
      inpWrap.classList.toggle('hidden', !showInput);
      if (inpLbl) inpLbl.textContent = inputLabel;
      inpEl.placeholder = inputPlaceholder;
      inpEl.value = inputValue;
    }

    overlay.classList.remove('hidden');

    const cleanup = (result) => {
      overlay.classList.add('hidden');
      btnOk.onclick = null;
      btnCan.onclick = null;
      if (btnClose) btnClose.onclick = null;
      overlay.onclick = null;
      resolve(result);
    };

    btnOk.onclick = () => {
      if (showInput) cleanup({ ok: true, value: inpEl ? inpEl.value.trim() : '' });
      else cleanup(true);
    };
    btnCan.onclick = () => cleanup(showInput ? { ok: false, value: '' } : false);
    if (btnClose) btnClose.onclick = () => cleanup(showInput ? { ok: false, value: '' } : false);
    overlay.onclick = (e) => {
      if (e.target === overlay) cleanup(showInput ? { ok: false, value: '' } : false);
    };
  });
};

/* ================= TEMA & GRAFIK & CSV ================= */
window.applyTheme = function (theme) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  localStorage.setItem(window.LMS_CONFIG.THEME_KEY, t);
  const sun = document.getElementById('theme-icon-sun');
  const moon = document.getElementById('theme-icon-moon');
  if (sun) sun.classList.toggle('hidden', t === 'dark');
  if (moon) moon.classList.toggle('hidden', t !== 'dark');
};

window.toggleTheme = function () {
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  window.applyTheme(cur === 'dark' ? 'light' : 'dark');
};

window.destroyChart = function (key) {
  const c = window.AppState.charts[key];
  if (c && typeof c.destroy === 'function') {
    c.destroy();
    delete window.AppState.charts[key];
  }
};

window.registerChart = function (key, instance) {
  window.destroyChart(key);
  window.AppState.charts[key] = instance;
  return instance;
};

window.exportCsv = function (filename, headers, rows) {
  const cell = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.map(cell).join(',')];
  (rows || []).forEach(r => lines.push(r.map(cell).join(',')));
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 300);
};
