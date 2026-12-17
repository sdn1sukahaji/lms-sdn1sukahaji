// =========================================================================
// FILE 7/12 : js/config.js
// KONFIGURASI API, STATE GLOBAL, UTILITAS AMAN, MODAL, SMART EMBED & CSV
// LMS V6.0 — SD NEGERI 1 SUKAHAJI
// =========================================================================

// >>> GANTI DENGAN URL WEB APP (/exec) APPS SCRIPT LMS ANDA <<<
const API_URL = 'https://script.google.com/macros/s/AKfycby5rj16xD-15Q1s0UxtK-h8AZEwbvAt5bsdGtsBuhkP-urB5SJzKlk8usPaNkdwcoqS/exec';

const ALL_CLASSES = ['Kelas 1', 'Kelas 2', 'Kelas 3', 'Kelas 4', 'Kelas 5', 'Kelas 6'];

const STORAGE_KEYS = {
  USER: 'lms_v6_user',
  TOKEN: 'lms_v6_token',
  THEME: 'lms_v6_theme'
};

const ITEM_TYPES = {
  ASESMEN_AWAL:   { label: 'Asesmen Awal',    icon: '🧭', badge: 'badge-purple'  },
  MATERI:         { label: 'Materi Belajar',  icon: '📘', badge: 'badge-primary' },
  LKPD:           { label: 'LKPD Aktivitas',  icon: '📝', badge: 'badge-success' },
  SUMATIF_MODUL:  { label: 'Sumatif Modul',   icon: '🎯', badge: 'badge-warning' },
  REMEDIAL_MODUL: { label: 'Remedial Modul',  icon: '🩹', badge: 'badge-danger'  },
  REFLEKSI_SISWA: { label: 'Refleksi Siswa',  icon: '💭', badge: 'badge-purple'  },
  SAS:            { label: 'Sumatif Akhir Semester (SAS)', icon: '🏆', badge: 'badge-warning' },
  REMEDIAL_SAS:   { label: 'Remedial SAS',    icon: '🩺', badge: 'badge-danger'  }
};

const REMEDIAL_POLICIES = [
  { value: 'MAX_KKTP', label: 'Maksimal KKTP (Bawaan — Nilai remedial dibatasi maks. sebesar KKTP)' },
  { value: 'BEST',     label: 'Nilai Terbaik (Ambil nilai tertinggi antara ujian awal & remedial)' },
  { value: 'LATEST',   label: 'Nilai Terakhir (Gunakan nilai hasil remedial apa adanya)' }
];

const LOCK_RULES = [
  { value: 'BEBAS',              label: 'Bebas — Dapat dibuka kapan saja sesuai jadwal' },
  { value: 'SELESAI_SEBELUMNYA', label: 'Berurutan — Wajib menyelesaikan aktivitas sebelumnya' },
  { value: 'TUNTAS_KKTP',        label: 'Tuntas KKTP — Wajib tuntas KKTP pada aktivitas sebelumnya' }
];

// =========================================================================
// GLOBAL APPLICATION STATE
// =========================================================================
const AppState = {
  user: null,
  token: null,
  permissions: {
    allowedClasses: [],
    allowedSubjects: [],
    isMapelTeacher: false,
    canManageCurriculum: false
  },
  subjects: [],
  allSubjects: [],
  moduleCounts: {},
  katalogLKPD: [],
  katalogSumatif: [],
  lkpdUrlMap: {},
  sumatifUrlMap: {},
  sumatifKktpMap: {},
  lkpdSubmissions: [],
  sumatifSubmissions: [],
  defaultAcademicYear: '2026/2027',
  defaultSemester: 'Ganjil',

  // Navigasi & Filter Aktif
  currentView: 'dashboard',
  activeSubject: null,
  activeSubjectTab: 'modul',
  activeKelasFilter: '',
  activeSemesterFilter: 'ALL',
  activeTaFilter: 'ALL',

  // Cache data tampilan aktif
  workspaceCache: null,
  masteryReportCache: null,
  legerCache: null,

  // Registry Chart.js agar tidak bocor memori
  charts: {},

  // Timer baca pada Smart Embed Viewer
  viewerTimerId: null
};

// =========================================================================
// KOMUNIKASI API BACKEND (APPS SCRIPT SAFE CORS)
// =========================================================================
let _loaderCount = 0;

function showLoader(text) {
  _loaderCount++;
  const el = document.getElementById('global-loader');
  const tx = document.getElementById('loader-text');
  if (tx && text) tx.textContent = text;
  if (el) el.classList.remove('hidden');
}

function hideLoader() {
  _loaderCount = Math.max(0, _loaderCount - 1);
  if (_loaderCount === 0) {
    const el = document.getElementById('global-loader');
    if (el) el.classList.add('hidden');
  }
}

async function apiPost(action, payload = {}, options = {}) {
  if (!API_URL || API_URL.indexOf('PASTE_URL') !== -1) {
    showToast('URL API Apps Script belum diisi pada file js/config.js!', 'error', 6000);
    return { status: 'error', message: 'API_URL belum dikonfigurasi di js/config.js' };
  }

  const silent = Boolean(options.silent);
  if (!silent) showLoader(options.loaderText || 'Menghubungkan ke server LMS...');

  try {
    const bodyObj = Object.assign({}, payload, { action: action });
    if (!bodyObj.token && AppState.token) bodyObj.token = AppState.token;

    const resp = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(bodyObj)
    });

    const text = await resp.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (parseErr) {
      throw new Error('Respons server tidak valid. Pastikan deployment Apps Script berizin "Siapa saja".');
    }

    if (json && json.code === 'UNAUTHORIZED') {
      if (typeof handleSessionExpired === 'function') {
        handleSessionExpired(json.message);
      }
      return json;
    }

    return json;
  } catch (err) {
    console.error('[LMS API Error]', action, err);
    if (!silent) showToast(err.message || 'Gagal menghubungi server LMS.', 'error');
    return { status: 'error', message: err.message || 'Gagal terhubung ke server.' };
  } finally {
    if (!silent) hideLoader();
  }
}

// =========================================================================
// UTILITAS KEAMANAN, FORMAT TANGGAL, ANGKA & CHART REGISTRY
// =========================================================================
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/`/g, '&#96;');
}

function parseJsonSafe(raw, fallback) {
  try {
    if (raw === undefined || raw === null || raw === '') return fallback;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch (e) {
    return fallback;
  }
}

function parseScoreNum(val) {
  if (typeof val === 'number' && !isNaN(val)) return val;
  const m = String(val || '').match(/\d+(?:\.\d+)?/);
  return m ? Number(m[0]) : null;
}

function formatDateIndo(raw) {
  if (!raw) return '-';
  const d = new Date(raw);
  if (isNaN(d.getTime())) return String(raw);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatDateShort(raw) {
  if (!raw) return '-';
  const d = new Date(raw);
  if (isNaN(d.getTime())) return String(raw);
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function buildExternalUrl(baseUrl, params = {}) {
  const cleanBase = String(baseUrl || '').trim();
  if (!cleanBase) return '';
  try {
    const u = new URL(cleanBase);
    Object.keys(params).forEach(k => {
      if (params[k] !== undefined && params[k] !== null && params[k] !== '') {
        u.searchParams.set(k, String(params[k]));
      }
    });
    return u.toString();
  } catch (e) {
    const qs = Object.keys(params)
      .filter(k => params[k] !== undefined && params[k] !== null && params[k] !== '')
      .map(k => encodeURIComponent(k) + '=' + encodeURIComponent(String(params[k])))
      .join('&');
    if (!qs) return cleanBase;
    return cleanBase + (cleanBase.indexOf('?') === -1 ? '?' : '&') + qs;
  }
}

function getSubjectMeta(subjectName) {
  const lower = String(subjectName || '').trim().toLowerCase();
  const found = (AppState.allSubjects || []).find(s => s.name.toLowerCase() === lower)
    || (AppState.subjects || []).find(s => s.name.toLowerCase() === lower);
  return found || {
    mapelId: 'MAPEL_CUSTOM',
    name: subjectName || 'Umum',
    icon: '📘',
    color: '#2563eb',
    bg: '#dbeafe',
    pengampuType: 'Guru Kelas',
    kelasList: ALL_CLASSES
  };
}

function isStaffWriter() {
  return AppState.user && (AppState.user.role === 'Guru' || AppState.user.role === 'Admin');
}

function isStudentRole() {
  return AppState.user && AppState.user.role === 'Siswa';
}

function destroyChart(key) {
  if (AppState.charts[key]) {
    try { AppState.charts[key].destroy(); } catch (e) {}
    delete AppState.charts[key];
  }
}

function registerChart(key, instance) {
  destroyChart(key);
  AppState.charts[key] = instance;
  return instance;
}

// =========================================================================
// TOAST NOTIFICATION
// =========================================================================
function showToast(message, type = 'info', duration = 3800) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
  const toast = document.createElement('div');
  toast.className = 'toast toast-' + type;
  toast.innerHTML = '<span>' + (icons[type] || 'ℹ️') + '</span><div>' + escapeHtml(message) + '</div>';
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-6px)';
    toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    setTimeout(() => toast.remove(), 220);
  }, duration);
}

// =========================================================================
// MODAL UNIVERSAL & MODAL KONFIRMASI AMAN
// =========================================================================
function openModal(title, bodyHtml, options = {}) {
  const overlay  = document.getElementById('modal-generic');
  const dialog   = document.getElementById('modal-generic-dialog');
  const titleEl  = document.getElementById('modal-generic-title');
  const subEl    = document.getElementById('modal-generic-subtitle');
  const bodyEl   = document.getElementById('modal-generic-body');
  const footerEl = document.getElementById('modal-generic-footer');

  if (!overlay) return;

  dialog.className = 'modal-dialog ' + (options.size || 'modal-lg');
  titleEl.textContent = title || '';

  if (options.subtitle) {
    subEl.textContent = options.subtitle;
    subEl.classList.remove('hidden');
  } else {
    subEl.textContent = '';
    subEl.classList.add('hidden');
  }

  bodyEl.innerHTML = bodyHtml || '';

  if (options.footerHtml) {
    footerEl.innerHTML = options.footerHtml;
    footerEl.classList.remove('hidden');
  } else {
    footerEl.innerHTML = '';
    footerEl.classList.add('hidden');
  }

  overlay.classList.remove('hidden');
  if (typeof options.onOpen === 'function') options.onOpen(bodyEl, footerEl);
}

function closeModal(modalId = 'modal-generic') {
  const el = document.getElementById(modalId);
  if (el) el.classList.add('hidden');

  if (modalId === 'modal-smart-viewer') {
    const iframe = document.getElementById('viewer-iframe');
    if (iframe) iframe.src = 'about:blank';
    if (AppState.viewerTimerId) {
      clearInterval(AppState.viewerTimerId);
      AppState.viewerTimerId = null;
    }
  }
}

function openConfirmModal(opts = {}) {
  return new Promise(resolve => {
    const overlay   = document.getElementById('modal-confirm');
    const titleEl   = document.getElementById('confirm-title');
    const msgEl     = document.getElementById('confirm-message');
    const inpWrap   = document.getElementById('confirm-input-wrap');
    const inpLabel  = document.getElementById('confirm-input-label');
    const inpEl     = document.getElementById('confirm-input');
    const okBtn     = document.getElementById('confirm-btn-ok');

    titleEl.textContent = opts.title || 'Konfirmasi Tindakan';
    msgEl.textContent   = opts.message || 'Apakah Anda yakin ingin melanjutkan?';
    okBtn.textContent   = opts.okText || 'Ya, Lanjutkan';
    okBtn.className     = 'btn ' + (opts.okClass || 'btn-primary');

    if (opts.requireInput) {
      inpWrap.classList.remove('hidden');
      inpLabel.textContent = opts.inputLabel || 'Alasan (Wajib diisi)';
      inpEl.placeholder    = opts.inputPlaceholder || 'Tuliskan alasan singkat...';
      inpEl.value          = opts.defaultValue || '';
    } else {
      inpWrap.classList.add('hidden');
      inpEl.value = '';
    }

    const cleanup = (result) => {
      overlay.classList.add('hidden');
      okBtn.onclick = null;
      overlay.querySelectorAll('[data-close-modal="modal-confirm"]').forEach(b => { b.onclick = null; });
      resolve(result);
    };

    okBtn.onclick = () => {
      const val = inpEl.value.trim();
      if (opts.requireInput && !val) {
        showToast('Mohon isi alasan terlebih dahulu.', 'warning');
        inpEl.focus();
        return;
      }
      cleanup({ confirmed: true, value: val });
    };

    overlay.querySelectorAll('[data-close-modal="modal-confirm"]').forEach(b => {
      b.onclick = () => cleanup({ confirmed: false, value: '' });
    });

    overlay.classList.remove('hidden');
    if (opts.requireInput) setTimeout(() => inpEl.focus(), 60);
  });
}

// =========================================================================
// SMART EMBED CONVERTER & VIEWER (YOUTUBE, DRIVE, DOCS/SLIDES, CANVA, DLL)
// =========================================================================
function convertToSmartEmbed(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return { embedUrl: '', originalUrl: '', canEmbed: false, provider: 'Kosong' };

  // 1. YouTube (watch, youtu.be, shorts, embed)
  const ytMatch = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (ytMatch) {
    return {
      embedUrl: 'https://www.youtube.com/embed/' + ytMatch[1] + '?rel=0',
      originalUrl: url,
      canEmbed: true,
      provider: 'YouTube'
    };
  }

  // 2. Google Drive File (/file/d/ID/ atau ?id=ID)
  const driveFile = url.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/)
    || url.match(/drive\.google\.com\/open\?id=([A-Za-z0-9_-]+)/);
  if (driveFile) {
    return {
      embedUrl: 'https://drive.google.com/file/d/' + driveFile[1] + '/preview',
      originalUrl: url,
      canEmbed: true,
      provider: 'Google Drive'
    };
  }

  // 3. Google Slides / Docs / Sheets
  const gSlides = url.match(/docs\.google\.com\/presentation\/d\/([A-Za-z0-9_-]+)/);
  if (gSlides) {
    return {
      embedUrl: 'https://docs.google.com/presentation/d/' + gSlides[1] + '/embed?start=false&loop=false',
      originalUrl: url,
      canEmbed: true,
      provider: 'Google Slides'
    };
  }
  const gDocs = url.match(/docs\.google\.com\/document\/d\/([A-Za-z0-9_-]+)/);
  if (gDocs) {
    return {
      embedUrl: 'https://docs.google.com/document/d/' + gDocs[1] + '/preview',
      originalUrl: url,
      canEmbed: true,
      provider: 'Google Docs'
    };
  }
  const gSheets = url.match(/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]+)/);
  if (gSheets) {
    return {
      embedUrl: 'https://docs.google.com/spreadsheets/d/' + gSheets[1] + '/preview',
      originalUrl: url,
      canEmbed: true,
      provider: 'Google Sheets'
    };
  }

  // 4. Google Forms
  if (/docs\.google\.com\/forms\/d\//.test(url)) {
    const emb = url.indexOf('embedded=true') !== -1
      ? url
      : (url + (url.indexOf('?') === -1 ? '?embedded=true' : '&embedded=true'));
    return { embedUrl: emb, originalUrl: url, canEmbed: true, provider: 'Google Forms' };
  }

  // 5. Canva
  if (/canva\.com\/design\//.test(url)) {
    const base = url.split('?')[0].replace(/\/(edit|view)$/, '/view');
    return { embedUrl: base + '?embed', originalUrl: url, canEmbed: true, provider: 'Canva' };
  }

  // 6. GitHub Pages / PDF / Wordwall / Liveworksheets / Web interaktif
  if (/^https?:\/\//i.test(url)) {
    return { embedUrl: url, originalUrl: url, canEmbed: true, provider: 'Tautan Web' };
  }

  return { embedUrl: '', originalUrl: url, canEmbed: false, provider: 'Tautan Eksternal' };
}

function openSmartViewer(opts = {}) {
  const overlay      = document.getElementById('modal-smart-viewer');
  const badgeEl      = document.getElementById('viewer-type-badge');
  const titleEl      = document.getElementById('viewer-title');
  const origLinkEl   = document.getElementById('viewer-open-original');
  const markBtn      = document.getElementById('viewer-mark-done');
  const infoBar      = document.getElementById('viewer-info-bar');
  const iframeWrap   = document.getElementById('viewer-iframe-wrap');
  const iframe       = document.getElementById('viewer-iframe');
  const fallbackBox  = document.getElementById('viewer-fallback-box');
  const fallbackMsg  = document.getElementById('viewer-fallback-msg');
  const fallbackLink = document.getElementById('viewer-fallback-link');

  if (!overlay) return;

  if (AppState.viewerTimerId) {
    clearInterval(AppState.viewerTimerId);
    AppState.viewerTimerId = null;
  }

  const meta = ITEM_TYPES[opts.itemType] || { label: opts.typeLabel || 'MATERI', badge: 'badge-primary' };
  badgeEl.className   = 'badge ' + meta.badge;
  badgeEl.textContent = meta.label;
  titleEl.textContent = opts.title || 'Pratinjau Konten';

  const parsed = convertToSmartEmbed(opts.url);
  origLinkEl.href = parsed.originalUrl || '#';
  fallbackLink.href = parsed.originalUrl || '#';

  if (opts.infoText) {
    infoBar.textContent = opts.infoText;
    infoBar.classList.remove('hidden');
  } else {
    infoBar.classList.add('hidden');
  }

  if (parsed.canEmbed && parsed.embedUrl) {
    iframeWrap.classList.remove('hidden');
    fallbackBox.classList.add('hidden');
    iframe.src = parsed.embedUrl;
  } else {
    iframeWrap.classList.add('hidden');
    fallbackBox.classList.remove('hidden');
    fallbackMsg.textContent = 'Tautan tidak dapat ditampilkan di dalam bingkai LMS. Klik tombol di bawah untuk membuka langsung.';
  }

  // Tombol Tandai Selesai + Minimum Waktu Baca untuk Siswa
  if (opts.canMarkDone && typeof opts.onMarkDone === 'function') {
    markBtn.classList.remove('hidden');
    if (opts.alreadyCompleted) {
      markBtn.disabled = false;
      markBtn.textContent = '✓ Sudah Ditandai Selesai';
      markBtn.onclick = () => {
        showToast('Aktivitas ini sudah tercatat selesai.', 'info');
      };
    } else {
      let remain = Math.max(0, Number(opts.minReadSec || 0));
      const startTs = Date.now();

      const updateBtn = () => {
        if (remain > 0) {
          markBtn.disabled = true;
          markBtn.textContent = '⏳ Pelajari (' + remain + ' dtk)';
        } else {
          markBtn.disabled = false;
          markBtn.textContent = '✓ Tandai Sudah Dipelajari';
        }
      };
      updateBtn();

      if (remain > 0) {
        AppState.viewerTimerId = setInterval(() => {
          remain--;
          updateBtn();
          if (remain <= 0) {
            clearInterval(AppState.viewerTimerId);
            AppState.viewerTimerId = null;
          }
        }, 1000);
      }

      markBtn.onclick = async () => {
        const durSec = Math.max(1, Math.round((Date.now() - startTs) / 1000));
        markBtn.disabled = true;
        markBtn.textContent = 'Menyimpan...';
        await opts.onMarkDone(durSec);
        closeModal('modal-smart-viewer');
      };
    }
  } else {
    markBtn.classList.add('hidden');
    markBtn.onclick = null;
  }

  overlay.classList.remove('hidden');
}

// =========================================================================
// EKSPOR CSV (UTF-8 BOM — AMAN UNTUK EXCEL INDONESIA)
// =========================================================================
function downloadCSV(filename, headers, rows) {
  const esc = (v) => {
    const s = (v === null || v === undefined) ? '' : String(v);
    if (s.indexOf(',') !== -1 || s.indexOf('"') !== -1 || s.indexOf('\n') !== -1) {
      return '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  };
  const lines = [headers.map(esc).join(',')];
  rows.forEach(r => lines.push(r.map(esc).join(',')));

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename.endsWith('.csv') ? filename : (filename + '.csv');
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(link.href);
    link.remove();
  }, 150);
}

// =========================================================================
// GLOBAL MODAL CLOSE HANDLERS (KLIK TOMBOL X / ESCAPE)
// =========================================================================
document.addEventListener('click', (e) => {
  const closeBtn = e.target.closest('[data-close-modal]');
  if (closeBtn) {
    const targetId = closeBtn.getAttribute('data-close-modal');
    if (targetId && targetId !== 'modal-confirm') closeModal(targetId);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    ['modal-smart-viewer', 'modal-generic'].forEach(id => {
      const el = document.getElementById(id);
      if (el && !el.classList.contains('hidden')) closeModal(id);
    });
  }
});
