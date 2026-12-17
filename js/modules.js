// =========================================================================
// FILE 11/12 : js/modules.js
// RUANG MAPEL, MODUL, TOPIK, AKTIVITAS, SAS, REMEDIAL, REFLEKSI & REKAP
// LMS V6.0 — SD NEGERI 1 SUKAHAJI
// =========================================================================

const ModulesState = {
  expandedModules: {},   // { [moduleId]: true/false }
  subjectKey: '',        // cache key "mapel||kelas"
  modules: [],
  topics: [],
  items: [],
  sasItems: [],
  progressMap: {},       // { [itemId]: { completed, durationSec, completedAt } }
  reflections: [],       // refleksi siswa (milik sendiri atau daftar modul)
  rekapSearch: '',
  rekapRows: []
};

// =========================================================================
// 1. HELPER NORMALISASI DATA & TANGGAL
// =========================================================================
function getModuleId(m) {
  return String((m && (m.moduleId || m.id || m.kode)) || '').trim();
}

function getTopicId(t) {
  return String((t && (t.topicId || t.id || t.kode)) || '').trim();
}

function getItemId(it) {
  return String((it && (it.itemId || it.id || it.kode)) || '').trim();
}

function toDatetimeLocalValue(raw) {
  if (!raw) return '';
  const d = new Date(raw);
  if (isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
    + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

function getRemedialPolicyLabel(policy) {
  const found = REMEDIAL_POLICIES.find(p => p.value === policy);
  if (found) return found.label.split(' (')[0];
  return 'Maksimal KKTP';
}

function computeRemedialFinalScore(initialScore, remedialScore, kktp, policy) {
  const init = parseScoreNum(initialScore);
  const rem  = parseScoreNum(remedialScore);
  const kk   = Number(kktp) || 75;
  if (init === null && rem === null) return null;
  if (rem === null) return init;
  if (init === null) return policy === 'MAX_KKTP' ? Math.min(kk, rem) : rem;

  if (policy === 'LATEST') return rem;
  if (policy === 'BEST') return Math.max(init, rem);
  // Bawaan MAX_KKTP: remedial menaikkan nilai paling tinggi sebesar KKTP
  return Math.max(init, Math.min(kk, rem));
}

function getSubjectKelasChoices() {
  if (isStudentRole()) return [AppState.user.kelas || 'Kelas 4'];
  const allowed = (AppState.permissions.allowedClasses && AppState.permissions.allowedClasses.length)
    ? AppState.permissions.allowedClasses
    : ALL_CLASSES;
  const meta = getSubjectMeta(AppState.activeSubject);
  if (meta && Array.isArray(meta.kelasList) && meta.kelasList.length) {
    const inter = allowed.filter(k => meta.kelasList.includes(k));
    if (inter.length) return inter;
  }
  return allowed;
}

function getEffectiveKelasForSubject() {
  if (isStudentRole()) return AppState.user.kelas || 'Kelas 4';
  const choices = getSubjectKelasChoices();
  if (AppState.activeKelasFilter && choices.includes(AppState.activeKelasFilter)) {
    return AppState.activeKelasFilter;
  }
  AppState.activeKelasFilter = choices[0] || 'Kelas 4';
  return AppState.activeKelasFilter;
}

function getAcademicYearOptions() {
  const set = {};
  if (AppState.defaultAcademicYear) set[AppState.defaultAcademicYear] = true;
  (ModulesState.modules || []).forEach(m => {
    if (m.academicYear) set[String(m.academicYear).trim()] = true;
  });
  return Object.keys(set).sort().reverse();
}

function filterModulesByPeriod(list) {
  return (list || []).filter(m => {
    if (AppState.activeSemesterFilter && AppState.activeSemesterFilter !== 'ALL') {
      if (m.semester && String(m.semester).toLowerCase() !== AppState.activeSemesterFilter.toLowerCase()) {
        return false;
      }
    }
    if (AppState.activeTaFilter && AppState.activeTaFilter !== 'ALL') {
      if (m.academicYear && String(m.academicYear).trim() !== String(AppState.activeTaFilter).trim()) {
        return false;
      }
    }
    return true;
  });
}

// =========================================================================
// 2. RESOLUSI STATUS PENGERJAAN, NILAI & ATURAN KUNCI AKTIVITAS
// =========================================================================
function getStudentLkpdBest(refId, nisn) {
  if (!refId) return null;
  const targetRef  = String(refId).trim().toLowerCase();
  const targetNisn = String(nisn || (AppState.user && AppState.user.username) || '').trim();
  const matches = (AppState.lkpdSubmissions || []).filter(s => {
    if (String(s.lkpdId || '').trim().toLowerCase() !== targetRef) return false;
    if (isStudentRole()) return true;
    return targetNisn ? String(s.nisn || '').trim() === targetNisn : true;
  });
  if (!matches.length) return null;
  matches.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  const graded = matches.find(m => String(m.status || '').trim() === 'Sudah Dinilai');
  return graded || matches[0];
}

function getStudentSumatifBest(refId, nisn) {
  if (!refId) return null;
  const targetRef  = String(refId).trim().toLowerCase();
  const targetNisn = String(nisn || (AppState.user && AppState.user.username) || '').trim();
  const matches = (AppState.sumatifSubmissions || []).filter(s => {
    if (String(s.sumatifId || '').trim().toLowerCase() !== targetRef) return false;
    if (isStudentRole()) return true;
    return targetNisn ? String(s.nisn || '').trim() === targetNisn : true;
  });
  if (!matches.length) return null;
  matches.sort((a, b) => {
    const sa = parseScoreNum(a.finalScore);
    const sb = parseScoreNum(b.finalScore);
    if (sa !== null && sb !== null && sb !== sa) return sb - sa;
    return new Date(b.timestamp) - new Date(a.timestamp);
  });
  const graded = matches.find(m => String(m.status || '').trim() === 'Sudah Dinilai');
  return graded || matches[0];
}

function getStudentReflectionForItem(itemId) {
  const id = String(itemId || '').trim();
  const me = String((AppState.user && AppState.user.username) || '').trim();
  return (ModulesState.reflections || []).find(r => {
    const matchItem = String(r.itemId || '').trim() === id;
    if (!matchItem) return false;
    if (isStudentRole() && r.nisn) return String(r.nisn).trim() === me;
    return true;
  }) || null;
}

function resolveItemUrl(item) {
  const direct = String((item && (item.url || item.link)) || '').trim();
  if (direct) return direct;
  const ref = String((item && (item.refId || item.kodePaket)) || '').trim().toLowerCase();
  if (!ref) return '';
  if (item.itemType === 'LKPD') {
    return (AppState.lkpdUrlMap && AppState.lkpdUrlMap[ref]) || '';
  }
  if (['SUMATIF_MODUL', 'REMEDIAL_MODUL', 'SAS', 'REMEDIAL_SAS'].includes(item.itemType)) {
    return (AppState.sumatifUrlMap && AppState.sumatifUrlMap[ref]) || '';
  }
  return '';
}

function resolveItemKktp(item, moduleObj) {
  const direct = Number(item && item.kktp);
  if (!isNaN(direct) && direct > 0 && direct <= 100) return direct;
  const ref = String((item && (item.refId || item.kodePaket)) || '').trim().toLowerCase();
  if (ref && AppState.sumatifKktpMap && AppState.sumatifKktpMap[ref]) {
    const mapped = Number(AppState.sumatifKktpMap[ref]);
    if (!isNaN(mapped) && mapped > 0) return mapped;
  }
  const modKktp = Number(moduleObj && moduleObj.kktp);
  if (!isNaN(modKktp) && modKktp > 0) return modKktp;
  return 75;
}

function getItemCompletionState(item, moduleObj) {
  const id   = getItemId(item);
  const type = item.itemType || 'MATERI';
  const kktp = resolveItemKktp(item, moduleObj);
  const prog = ModulesState.progressMap[id] || null;

  if (!isStudentRole()) {
    return { done: false, passed: false, score: null, statusLabel: '', kktp: kktp, submission: null };
  }

  if (type === 'LKPD') {
    const sub = getStudentLkpdBest(item.refId);
    if (sub) {
      const graded = String(sub.status || '').trim() === 'Sudah Dinilai';
      const sc     = parseScoreNum(sub.grade);
      return {
        done: true,
        passed: graded ? (sc !== null ? sc >= kktp : true) : true,
        score: graded ? sc : null,
        statusLabel: graded ? ('Nilai ' + (sc !== null ? sc : sub.grade)) : 'Terkirim (Menunggu Nilai)',
        kktp: kktp,
        submission: sub
      };
    }
    return { done: Boolean(prog && prog.completed), passed: Boolean(prog && prog.completed), score: null, statusLabel: prog && prog.completed ? 'Selesai' : 'Belum Dikerjakan', kktp: kktp, submission: null };
  }

  if (['SUMATIF_MODUL', 'REMEDIAL_MODUL', 'SAS', 'REMEDIAL_SAS'].includes(type)) {
    const sub = getStudentSumatifBest(item.refId);
    if (sub) {
      const graded = String(sub.status || '').trim() === 'Sudah Dinilai';
      const sc     = parseScoreNum(sub.finalScore);
      const tuntas = graded && (String(sub.statusKktp || '').trim() === 'Tuntas' || (sc !== null && sc >= kktp));
      return {
        done: true,
        passed: tuntas,
        score: graded ? sc : null,
        statusLabel: graded ? ('Skor ' + (sc !== null ? sc : sub.finalScore) + ' • ' + (tuntas ? 'Tuntas' : 'Belum Tuntas')) : 'Menunggu Validasi',
        kktp: kktp,
        submission: sub
      };
    }
    return { done: false, passed: false, score: null, statusLabel: 'Belum Ujian', kktp: kktp, submission: null };
  }

  if (type === 'REFLEKSI_SISWA') {
    const ref = getStudentReflectionForItem(id);
    if (ref) {
      return {
        done: true,
        passed: true,
        score: Number(ref.rating || 0) || null,
        statusLabel: 'Sudah Refleksi',
        kktp: kktp,
        reflection: ref
      };
    }
    return { done: Boolean(prog && prog.completed), passed: Boolean(prog && prog.completed), score: null, statusLabel: 'Belum Refleksi', kktp: kktp, reflection: null };
  }

  // ASESMEN_AWAL & MATERI
  const isDone = Boolean(prog && prog.completed);
  return {
    done: isDone,
    passed: isDone,
    score: null,
    statusLabel: isDone ? 'Sudah Dipelajari' : 'Belum Dipelajari',
    kktp: kktp
  };
}

function evaluateItemAccess(item, moduleObj, prevState) {
  const manualLocked = Boolean(item.isLocked) || String(item.status || '') === 'Terkunci';
  const modLocked    = Boolean(moduleObj && (moduleObj.isLocked || String(moduleObj.status || '') === 'Terkunci'));
  const now          = Date.now();
  const openAtTs     = item.openAt ? new Date(item.openAt).getTime() : null;
  const closeAtTs    = item.closeAt ? new Date(item.closeAt).getTime() : null;
  const notOpenYet   = openAtTs && !isNaN(openAtTs) && now < openAtTs;
  const alreadyClosed = closeAtTs && !isNaN(closeAtTs) && now > closeAtTs;

  if (!isStudentRole()) {
    let staffBadge = '';
    if (manualLocked || modLocked) staffBadge = 'Terkunci bagi Siswa';
    else if (notOpenYet) staffBadge = 'Terjadwal ' + formatDateShort(item.openAt);
    else if (alreadyClosed) staffBadge = 'Jadwal Berakhir';
    return { blocked: false, reason: '', staffBadge: staffBadge, isClosed: Boolean(alreadyClosed) };
  }

  if (modLocked) return { blocked: true, reason: 'Modul sedang dikunci oleh guru.' };
  if (manualLocked) return { blocked: true, reason: 'Aktivitas sedang dikunci oleh guru.' };
  if (notOpenYet) return { blocked: true, reason: 'Dibuka pada ' + formatDateIndo(item.openAt) + '.' };
  if (alreadyClosed) return { blocked: true, reason: 'Batas waktu berakhir pada ' + formatDateIndo(item.closeAt) + '.', isClosed: true };

  const rule = String(item.lockRule || 'BEBAS').toUpperCase();
  if (prevState && rule === 'SELESAI_SEBELUMNYA' && !prevState.done) {
    return { blocked: true, reason: 'Selesaikan aktivitas sebelumnya terlebih dahulu.' };
  }
  if (prevState && rule === 'TUNTAS_KKTP' && !prevState.passed) {
    return { blocked: true, reason: 'Wajib tuntas KKTP (' + prevState.kktp + ') pada aktivitas sebelumnya.' };
  }

  return { blocked: false, reason: '' };
}

function getOrderedItemsForModule(modId) {
  const targetMod = String(modId || '').trim();
  const all = (ModulesState.items || []).filter(it => String(it.moduleId || '').trim() === targetMod);
  const byOrder = (a, b) => Number(a.order || a.urutan || 0) - Number(b.order || b.urutan || 0);

  const asesmenAwal = all.filter(it => it.itemType === 'ASESMEN_AWAL').sort(byOrder);
  const topics = (ModulesState.topics || [])
    .filter(t => String(t.moduleId || '').trim() === targetMod)
    .sort(byOrder);

  const topicItems = [];
  topics.forEach(t => {
    const tId = getTopicId(t);
    const inside = all
      .filter(it => String(it.topicId || '').trim() === tId && !['ASESMEN_AWAL', 'SUMATIF_MODUL', 'REMEDIAL_MODUL', 'REFLEKSI_SISWA', 'SAS', 'REMEDIAL_SAS'].includes(it.itemType))
      .sort(byOrder);
    topicItems.push({ topic: t, items: inside });
  });

  // Item Materi/LKPD yang tidak terikat ke topicId tertentu tetap ditampilkan
  const validTopicIds = {};
  topics.forEach(t => { validTopicIds[getTopicId(t)] = true; });
  const ungroupedTopicItems = all
    .filter(it => !['ASESMEN_AWAL', 'SUMATIF_MODUL', 'REMEDIAL_MODUL', 'REFLEKSI_SISWA', 'SAS', 'REMEDIAL_SAS'].includes(it.itemType)
      && (!it.topicId || !validTopicIds[String(it.topicId).trim()]))
    .sort(byOrder);

  const sumatifModul  = all.filter(it => it.itemType === 'SUMATIF_MODUL').sort(byOrder);
  const remedialModul = all.filter(it => it.itemType === 'REMEDIAL_MODUL').sort(byOrder);
  const refleksi      = all.filter(it => it.itemType === 'REFLEKSI_SISWA').sort(byOrder);

  // Urutan linear untuk evaluasi prasyarat berurutan
  const linear = [].concat(
    asesmenAwal,
    topicItems.reduce((acc, grp) => acc.concat(grp.items), []),
    ungroupedTopicItems,
    sumatifModul,
    remedialModul,
    refleksi
  );

  return {
    asesmenAwal,
    topicItems,
    ungroupedTopicItems,
    sumatifModul,
    remedialModul,
    refleksi,
    linear
  };
}

// =========================================================================
// 3. PEMUATAN WORKSPACE MATA PELAJARAN DARI BACKEND
// =========================================================================
async function loadCourseWorkspaceData(subjectName, kelas, forceReload = false) {
  const key = subjectName.toLowerCase() + '||' + kelas;
  if (!forceReload && ModulesState.subjectKey === key && AppState.workspaceCache) {
    return true;
  }

  const res = await apiPost('getCourseWorkspace', {
    subject: subjectName,
    kelas: kelas
  }, { loaderText: 'Memuat ruang modul ' + subjectName + '...' });

  if (!res || res.status !== 'success') {
    showToast((res && res.message) || 'Gagal memuat modul mata pelajaran.', 'error');
    return false;
  }

  const payload = res.data || res;
  ModulesState.subjectKey = key;
  ModulesState.modules    = Array.isArray(payload.modules) ? payload.modules : [];
  ModulesState.topics     = Array.isArray(payload.topics) ? payload.topics : [];

  const allItems = Array.isArray(payload.items) ? payload.items : [];
  ModulesState.items = allItems.filter(it => !['SAS', 'REMEDIAL_SAS'].includes(it.itemType));
  ModulesState.sasItems = Array.isArray(payload.sasItems) && payload.sasItems.length
    ? payload.sasItems
    : allItems.filter(it => ['SAS', 'REMEDIAL_SAS'].includes(it.itemType));

  // Normalisasi progressMap (bisa berbentuk object map atau array)
  const rawProg = payload.progress || payload.progressMap || {};
  const pMap = {};
  if (Array.isArray(rawProg)) {
    rawProg.forEach(p => {
      if (p && p.itemId) {
        pMap[String(p.itemId).trim()] = {
          completed: p.completed !== false && String(p.status || 'Selesai') !== 'Belum',
          durationSec: Number(p.durationSec || 0),
          completedAt: p.completedAt || p.timestamp || ''
        };
      }
    });
  } else if (rawProg && typeof rawProg === 'object') {
    Object.keys(rawProg).forEach(k => {
      const val = rawProg[k];
      pMap[k] = typeof val === 'object' ? val : { completed: Boolean(val) };
    });
  }
  ModulesState.progressMap = pMap;
  ModulesState.reflections = Array.isArray(payload.reflections) ? payload.reflections : [];

  // Default buka modul pertama agar halaman terasa hidup
  if (ModulesState.modules.length && Object.keys(ModulesState.expandedModules).length === 0) {
    ModulesState.expandedModules[getModuleId(ModulesState.modules[0])] = true;
  }

  AppState.workspaceCache = payload;
  AppState.masteryReportCache = null;
  return true;
}

// =========================================================================
// 4. VIEW UTAMA: RUANG MATA PELAJARAN (view-subject-detail)
// =========================================================================
async function renderSubjectDetailView(forceReload = false) {
  const container = document.getElementById('view-subject-detail');
  if (!container || !AppState.user) return;

  if (!AppState.activeSubject) {
    if (AppState.subjects && AppState.subjects.length) {
      AppState.activeSubject = AppState.subjects[0].name;
    } else {
      navigateTo('subjects');
      return;
    }
  }

  const subjectName  = AppState.activeSubject;
  const meta         = getSubjectMeta(subjectName);
  const kelasChoices = getSubjectKelasChoices();
  const kelasActive  = getEffectiveKelasForSubject();
  const isSiswa      = isStudentRole();
  const activeTab    = AppState.activeSubjectTab || 'modul';

  const topTitle = document.getElementById('topbar-title');
  const topSub   = document.getElementById('topbar-subtitle');
  if (topTitle) topTitle.textContent = (meta.icon || '📘') + ' ' + meta.name;
  if (topSub)   topSub.textContent   = 'Ruang Belajar • ' + kelasActive + ' • ' + (meta.pengampuType || 'Guru Kelas');

  // Render kerangka header & tab segera
  container.innerHTML =
    '<div class="card">' +
      '<div class="section-bar">' +
        '<div style="display:flex;align-items:center;gap:12px;">' +
          '<div class="subject-icon-box" style="background:' + escapeAttr(meta.bg || '#dbeafe') + ';color:' + escapeAttr(meta.color || '#2563eb') + ';">' +
            escapeHtml(meta.icon || '📘') +
          '</div>' +
          '<div>' +
            '<h3 style="font-size:18px;font-weight:800;">' + escapeHtml(meta.name) + '</h3>' +
            '<p class="text-muted" style="font-size:12.5px;">' + escapeHtml(kelasActive) + ' &bull; ' + escapeHtml(meta.pengampuType || 'Guru Kelas') + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="btn-group">' +
          '<button type="button" class="btn btn-ghost btn-sm" id="subj-back-list">← Semua Mapel</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="subj-reload-ws">🔄 Segarkan</button>' +
        '</div>' +
      '</div>' +

      '<div class="filter-bar mt-2" style="padding:10px 12px;background:var(--surface-2);">' +
        '<div class="filter-item">' +
          '<label for="ws-filter-kelas">Jenjang Kelas</label>' +
          '<select id="ws-filter-kelas"' + (isSiswa ? ' disabled' : '') + '>' +
            kelasChoices.map(k => '<option value="' + escapeAttr(k) + '"' + (k === kelasActive ? ' selected' : '') + '>' + escapeHtml(k) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="filter-item">' +
          '<label for="ws-filter-semester">Semester</label>' +
          '<select id="ws-filter-semester">' +
            '<option value="ALL"' + (AppState.activeSemesterFilter === 'ALL' ? ' selected' : '') + '>Semua Semester</option>' +
            '<option value="Ganjil"' + (AppState.activeSemesterFilter === 'Ganjil' ? ' selected' : '') + '>Ganjil</option>' +
            '<option value="Genap"' + (AppState.activeSemesterFilter === 'Genap' ? ' selected' : '') + '>Genap</option>' +
          '</select>' +
        '</div>' +
        '<div class="filter-item">' +
          '<label for="ws-filter-ta">Tahun Ajaran</label>' +
          '<select id="ws-filter-ta">' +
            '<option value="ALL">Semua TA</option>' +
          '</select>' +
        '</div>' +
      '</div>' +
    '</div>' +

    '<div class="tabs-bar">' +
      '<button type="button" class="tab-btn' + (activeTab === 'modul' ? ' active' : '') + '" data-subj-tab="modul">📦 Modul & Topik</button>' +
      '<button type="button" class="tab-btn' + (activeTab === 'sas' ? ' active' : '') + '" data-subj-tab="sas">🏆 SAS & Remedial</button>' +
      '<button type="button" class="tab-btn' + (activeTab === 'rekap' ? ' active' : '') + '" data-subj-tab="rekap">' + (isSiswa ? '📊 Progres Saya' : '📊 Rekap Nilai & Ketuntasan') + '</button>' +
      '<button type="button" class="tab-btn' + (activeTab === 'katalog' ? ' active' : '') + '" data-subj-tab="katalog">🗂️ Katalog LKPD & Sumatif</button>' +
    '</div>' +

    '<div id="subject-tab-content"></div>';

  // Bind navigasi & filter
  document.getElementById('subj-back-list').addEventListener('click', () => navigateTo('subjects'));
  document.getElementById('subj-reload-ws').addEventListener('click', () => renderSubjectDetailView(true));

  container.querySelectorAll('[data-subj-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      AppState.activeSubjectTab = btn.getAttribute('data-subj-tab');
      renderSubjectDetailView(false);
    });
  });

  document.getElementById('ws-filter-kelas').addEventListener('change', (e) => {
    AppState.activeKelasFilter = e.target.value;
    AppState.workspaceCache = null;
    AppState.masteryReportCache = null;
    ModulesState.expandedModules = {};
    renderSubjectDetailView(true);
  });

  document.getElementById('ws-filter-semester').addEventListener('change', (e) => {
    AppState.activeSemesterFilter = e.target.value;
    drawActiveSubjectTab(subjectName, kelasActive);
  });

  document.getElementById('ws-filter-ta').addEventListener('change', (e) => {
    AppState.activeTaFilter = e.target.value;
    drawActiveSubjectTab(subjectName, kelasActive);
  });

  // Muat data workspace (kecuali jika hanya membuka katalog, tetap muat agar filter TA & badge lengkap)
  const ok = await loadCourseWorkspaceData(subjectName, kelasActive, forceReload);

  // Isi opsi TA dari modul yang ditemukan
  const taSelect = document.getElementById('ws-filter-ta');
  if (taSelect) {
    const taOpts = getAcademicYearOptions();
    taSelect.innerHTML =
      '<option value="ALL"' + (AppState.activeTaFilter === 'ALL' ? ' selected' : '') + '>Semua TA</option>' +
      taOpts.map(ta => '<option value="' + escapeAttr(ta) + '"' + (AppState.activeTaFilter === ta ? ' selected' : '') + '>' + escapeHtml(ta) + '</option>').join('');
  }

  if (!ok && activeTab !== 'katalog') {
    const host = document.getElementById('subject-tab-content');
    if (host) {
      host.innerHTML = '<div class="alert-warning">Tidak dapat memuat struktur modul dari server. Anda tetap dapat mengakses tab <strong>Katalog LKPD & Sumatif</strong>.</div>';
    }
    return;
  }

  drawActiveSubjectTab(subjectName, kelasActive);
}

function drawActiveSubjectTab(subjectName, kelasActive) {
  const host = document.getElementById('subject-tab-content');
  if (!host) return;
  const tab = AppState.activeSubjectTab || 'modul';

  if (tab === 'modul') {
    renderModulesTab(host, subjectName, kelasActive);
  } else if (tab === 'sas') {
    renderSasTab(host, subjectName, kelasActive);
  } else if (tab === 'rekap') {
    renderSubjectRekapTab(host, subjectName, kelasActive);
  } else if (tab === 'katalog' && typeof renderSubjectCatalogTab === 'function') {
    renderSubjectCatalogTab(host, subjectName, kelasActive);
  }
}

// =========================================================================
// 5. TAB MODUL & TOPIK (COURSE ENGINE V6.0)
// =========================================================================
function renderModulesTab(host, subjectName, kelasActive) {
  const canWrite = isStaffWriter();
  const isSiswa  = isStudentRole();
  const filteredModules = filterModulesByPeriod(ModulesState.modules)
    .slice()
    .sort((a, b) => Number(a.order || a.urutan || 0) - Number(b.order || b.urutan || 0));

  // Hitung progres keseluruhan mata pelajaran (untuk Siswa)
  let totalItemsAll = 0;
  let doneItemsAll  = 0;
  filteredModules.forEach(m => {
    const ord = getOrderedItemsForModule(getModuleId(m));
    ord.linear.forEach(it => {
      if (it.itemType === 'REMEDIAL_MODUL') return; // remedial bersifat kondisional
      totalItemsAll++;
      if (getItemCompletionState(it, m).done) doneItemsAll++;
    });
  });
  const overallPct = totalItemsAll ? Math.round((doneItemsAll / totalItemsAll) * 100) : 0;

  const headerBar =
    '<div class="card">' +
      '<div class="section-bar">' +
        (isSiswa
          ? '<div style="flex:1;min-width:220px;">' +
              '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
                '<strong style="font-size:13.5px;">Progres Belajar ' + escapeHtml(subjectName) + '</strong>' +
                '<span class="badge badge-primary">' + doneItemsAll + ' / ' + totalItemsAll + ' selesai (' + overallPct + '%)</span>' +
              '</div>' +
              '<div class="progress-bar-wrap"><div class="progress-bar-fill" style="width:' + overallPct + '%;"></div></div>' +
            '</div>'
          : '<div>' +
              '<div class="fw-700" style="font-size:14.5px;">Struktur Modul Pembelajaran (' + filteredModules.length + ' Modul)</div>' +
              '<div class="text-muted" style="font-size:12px;">Susun alur: Asesmen Awal → Topik (Materi & LKPD) → Sumatif Modul & Remedial → Refleksi Siswa</div>' +
            '</div>') +
        '<div class="btn-group">' +
          (filteredModules.length
            ? '<button type="button" class="btn btn-ghost btn-sm" id="mod-btn-expand-all">↕ Buka/Tutup Semua</button>'
            : '') +
          (canWrite
            ? '<button type="button" class="btn btn-primary btn-sm" id="mod-btn-add-module">+ Buat Modul Baru</button>'
            : '') +
        '</div>' +
      '</div>' +
    '</div>';

  if (!filteredModules.length) {
    host.innerHTML = headerBar +
      '<div class="empty-state">' +
        '<div class="empty-icon">📦</div>' +
        '<h4>Belum Ada Modul Pembelajaran</h4>' +
        '<p>' + (canWrite ? 'Klik tombol "+ Buat Modul Baru" untuk menyusun Bab / Modul Kurikulum Merdeka pertama Anda.' : 'Guru belum memublikasikan modul untuk filter periode ini.') + '</p>' +
      '</div>';
    const addBtn = document.getElementById('mod-btn-add-module');
    if (addBtn) addBtn.addEventListener('click', () => openModuleFormModal(null, subjectName, kelasActive));
    return;
  }

  const modulesHtml = filteredModules.map((m, idx) => buildModuleCardHtml(m, idx, canWrite, isSiswa)).join('');
  host.innerHTML = headerBar + '<div class="module-list">' + modulesHtml + '</div>';

  // Bind tombol global modul
  const addModBtn = document.getElementById('mod-btn-add-module');
  if (addModBtn) addModBtn.addEventListener('click', () => openModuleFormModal(null, subjectName, kelasActive));

  const expBtn = document.getElementById('mod-btn-expand-all');
  if (expBtn) {
    expBtn.addEventListener('click', () => {
      const anyClosed = filteredModules.some(m => !ModulesState.expandedModules[getModuleId(m)]);
      filteredModules.forEach(m => { ModulesState.expandedModules[getModuleId(m)] = anyClosed; });
      renderModulesTab(host, subjectName, kelasActive);
    });
  }

  bindModuleInteractionEvents(host, subjectName, kelasActive);
}

function buildModuleCardHtml(m, idx, canWrite, isSiswa) {
  const modId     = getModuleId(m);
  const isOpen    = Boolean(ModulesState.expandedModules[modId]);
  const isLocked  = Boolean(m.isLocked) || String(m.status || '') === 'Terkunci';
  const kktp      = Number(m.kktp) || 75;
  const ord       = getOrderedItemsForModule(modId);

  // Hitung progres modul untuk siswa & siapkan map state prasyarat
  const stateByItemId = {};
  let reqTotal = 0;
  let reqDone  = 0;
  let sumatifFailed = false;
  let sumatifPassed = false;

  ord.linear.forEach(it => {
    const st = getItemCompletionState(it, m);
    stateByItemId[getItemId(it)] = st;
    if (it.itemType !== 'REMEDIAL_MODUL') {
      reqTotal++;
      if (st.done) reqDone++;
    }
    if (it.itemType === 'SUMATIF_MODUL' && st.done && st.score !== null) {
      if (st.passed) sumatifPassed = true;
      else sumatifFailed = true;
    }
  });
  const modPct = reqTotal ? Math.round((reqDone / reqTotal) * 100) : 0;

  // Hitung akses tiap item secara berurutan
  const accessByItemId = {};
  let prevState = null;
  ord.linear.forEach(it => {
    const id = getItemId(it);
    accessByItemId[id] = evaluateItemAccess(it, m, prevState);
    if (it.itemType !== 'REMEDIAL_MODUL') {
      prevState = stateByItemId[id];
    }
  });

  // Panduan Modul (tampil bila ada salah satu field diisi)
  const hasGuide = Boolean(m.tpSummary || m.tp || m.pemantik || m.prerequisites || m.guide || m.panduan || m.description);
  const guideHtml = hasGuide
    ? '<div class="module-guide-grid">' +
        (m.tpSummary || m.tp ? '<div class="guide-box"><h5>🎯 Tujuan Pembelajaran (TP)</h5><p>' + escapeHtml(m.tpSummary || m.tp) + '</p></div>' : '') +
        (m.pemantik || m.prerequisites ? '<div class="guide-box"><h5>💡 Pemantik / Prasyarat</h5><p>' + escapeHtml(m.pemantik || m.prerequisites) + '</p></div>' : '') +
        (m.guide || m.panduan || m.description ? '<div class="guide-box"><h5>🧭 Panduan Belajar</h5><p>' + escapeHtml(m.guide || m.panduan || m.description) + '</p></div>' : '') +
      '</div>'
    : '';

  const renderRows = (list, extraOpts = {}) => list.map(it => {
    const id = getItemId(it);
    return buildActivityRowHtml(it, m, stateByItemId[id], accessByItemId[id], canWrite, isSiswa, extraOpts);
  }).join('');

  // Tahap 1: Asesmen Awal
  const stageAwal = (ord.asesmenAwal.length || canWrite)
    ? '<div class="stage-block">' +
        '<div class="stage-title-row">' +
          '<span class="stage-title">🧭 1. Asesmen Awal / Diagnostik</span>' +
          (canWrite ? '<button type="button" class="btn btn-outline btn-xs" data-add-item="' + escapeAttr(modId) + '" data-item-type="ASESMEN_AWAL">+ Tambah Asesmen Awal</button>' : '') +
        '</div>' +
        (ord.asesmenAwal.length
          ? '<div class="activity-list">' + renderRows(ord.asesmenAwal) + '</div>'
          : '<div class="text-soft" style="font-size:12.5px;">Belum ada asesmen awal.</div>') +
      '</div>'
    : '';

  // Tahap 2: Topik (Materi & LKPD)
  const topicsHtml = ord.topicItems.map(grp => {
    const t   = grp.topic;
    const tId = getTopicId(t);
    return (
      '<div class="topic-card">' +
        '<div class="topic-header">' +
          '<div>' +
            '<strong style="font-size:14px;">📂 ' + escapeHtml(t.title || t.judul || 'Topik') + '</strong>' +
            (t.description || t.deskripsi ? '<div class="text-muted" style="font-size:12px;">' + escapeHtml(t.description || t.deskripsi) + '</div>' : '') +
          '</div>' +
          (canWrite
            ? '<div class="btn-group">' +
                '<button type="button" class="btn btn-success btn-xs" data-add-item="' + escapeAttr(modId) + '" data-topic-id="' + escapeAttr(tId) + '" data-item-type="MATERI">+ Materi</button>' +
                '<button type="button" class="btn btn-outline btn-xs" data-add-item="' + escapeAttr(modId) + '" data-topic-id="' + escapeAttr(tId) + '" data-item-type="LKPD">+ LKPD</button>' +
                '<button type="button" class="btn btn-ghost btn-xs" data-edit-topic="' + escapeAttr(tId) + '">✏️</button>' +
                '<button type="button" class="btn btn-danger-outline btn-xs" data-del-topic="' + escapeAttr(tId) + '" data-del-title="' + escapeAttr(t.title || 'Topik') + '">🗑️</button>' +
              '</div>'
            : '') +
        '</div>' +
        (grp.items.length
          ? '<div class="activity-list">' + renderRows(grp.items) + '</div>'
          : '<div class="text-soft" style="font-size:12px;">Belum ada materi atau LKPD pada topik ini.</div>') +
      '</div>'
    );
  }).join('');

  const ungroupedHtml = ord.ungroupedTopicItems.length
    ? '<div class="activity-list">' + renderRows(ord.ungroupedTopicItems) + '</div>'
    : '';

  const stageTopik =
    '<div class="stage-block">' +
      '<div class="stage-title-row">' +
        '<span class="stage-title">📘 2. Topik, Materi Belajar & LKPD</span>' +
        (canWrite
          ? '<div class="btn-group">' +
              '<button type="button" class="btn btn-primary btn-xs" data-add-topic="' + escapeAttr(modId) + '">+ Tambah Topik</button>' +
              '<button type="button" class="btn btn-outline btn-xs" data-add-item="' + escapeAttr(modId) + '" data-item-type="MATERI">+ Materi Langsung</button>' +
            '</div>'
          : '') +
      '</div>' +
      (topicsHtml || ungroupedHtml
        ? topicsHtml + ungroupedHtml
        : '<div class="text-soft" style="font-size:12.5px;">Belum ada topik pembelajaran. Tambahkan topik untuk mengelompokkan materi dan LKPD.</div>') +
    '</div>';

  // Tahap 3: Sumatif Modul & Remedial
  const stageSumatif = (ord.sumatifModul.length || ord.remedialModul.length || canWrite)
    ? '<div class="stage-block">' +
        '<div class="stage-title-row">' +
          '<span class="stage-title">🎯 3. Sumatif Modul & Remedial (KKTP ' + kktp + ')</span>' +
          (canWrite
            ? '<div class="btn-group">' +
                '<button type="button" class="btn btn-outline btn-xs" data-add-item="' + escapeAttr(modId) + '" data-item-type="SUMATIF_MODUL">+ Sumatif Modul</button>' +
                '<button type="button" class="btn btn-outline btn-xs" data-add-item="' + escapeAttr(modId) + '" data-item-type="REMEDIAL_MODUL">+ Remedial</button>' +
              '</div>'
            : '') +
        '</div>' +
        (isSiswa && sumatifFailed && ord.remedialModul.length
          ? '<div class="alert-warning">Nilai Sumatif Modul Anda belum mencapai KKTP (' + kktp + '). Silakan kerjakan <strong>Remedial Modul</strong> di bawah ini (Kebijakan: ' + escapeHtml(getRemedialPolicyLabel(m.remedialPolicy)) + ').</div>'
          : '') +
        (ord.sumatifModul.length || ord.remedialModul.length
          ? '<div class="activity-list">' +
              renderRows(ord.sumatifModul) +
              renderRows(ord.remedialModul, { highlightRemedial: isSiswa && sumatifFailed, remedialNotNeeded: isSiswa && sumatifPassed && !sumatifFailed }) +
            '</div>'
          : '<div class="text-soft" style="font-size:12.5px;">Belum ada asesmen sumatif modul.</div>') +
      '</div>'
    : '';

  // Tahap 4: Refleksi Siswa
  const stageRefleksi = (ord.refleksi.length || canWrite)
    ? '<div class="stage-block">' +
        '<div class="stage-title-row">' +
          '<span class="stage-title">💭 4. Refleksi Belajar Siswa</span>' +
          (canWrite ? '<button type="button" class="btn btn-outline btn-xs" data-add-item="' + escapeAttr(modId) + '" data-item-type="REFLEKSI_SISWA">+ Tambah Refleksi</button>' : '') +
        '</div>' +
        (ord.refleksi.length
          ? '<div class="activity-list">' + renderRows(ord.refleksi) + '</div>'
          : '<div class="text-soft" style="font-size:12.5px;">Belum ada aktivitas refleksi.</div>') +
      '</div>'
    : '';

  return (
    '<article class="module-card' + (isLocked ? ' module-locked' : '') + '">' +
      '<div class="module-header" data-toggle-module="' + escapeAttr(modId) + '">' +
        '<div class="module-header-left">' +
          '<div class="module-num-badge">' + escapeHtml(String(m.order || m.urutan || (idx + 1))) + '</div>' +
          '<div style="min-width:0;flex:1;">' +
            '<div class="fw-700" style="font-size:15.5px;">' + escapeHtml(m.title || m.judul || 'Modul ' + (idx + 1)) + '</div>' +
            '<div class="module-header-meta">' +
              '<span class="badge badge-primary">' + escapeHtml((m.semester || 'Ganjil') + ' • ' + (m.academicYear || AppState.defaultAcademicYear)) + '</span>' +
              '<span class="badge badge-warning">KKTP ' + kktp + '</span>' +
              '<span class="badge badge-neutral">' + ord.linear.length + ' Aktivitas</span>' +
              (isLocked ? '<span class="badge badge-danger">🔒 Terkunci</span>' : '<span class="badge badge-success">Aktif</span>') +
              (isSiswa ? '<span class="badge badge-purple">' + reqDone + '/' + reqTotal + ' selesai (' + modPct + '%)</span>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="btn-group" style="flex-shrink:0;">' +
          (canWrite
            ? '<button type="button" class="btn btn-outline btn-xs" data-toggle-mod-lock="' + escapeAttr(modId) + '" title="' + (isLocked ? 'Buka Kunci Modul' : 'Kunci Modul') + '">' + (isLocked ? '🔓 Buka' : '🔒 Kunci') + '</button>' +
              '<button type="button" class="btn btn-outline btn-xs" data-edit-module="' + escapeAttr(modId) + '">✏️ Edit</button>' +
              '<button type="button" class="btn btn-danger-outline btn-xs" data-del-module="' + escapeAttr(modId) + '" data-del-title="' + escapeAttr(m.title || 'Modul') + '">🗑️</button>'
            : '') +
          '<span class="badge badge-neutral">' + (isOpen ? '▲ Tutup' : '▼ Buka') + '</span>' +
        '</div>' +
      '</div>' +
      (isOpen
        ? '<div class="module-body">' +
            (isSiswa ? '<div class="progress-bar-wrap"><div class="progress-bar-fill" style="width:' + modPct + '%;"></div></div>' : '') +
            guideHtml +
            stageAwal +
            stageTopik +
            stageSumatif +
            stageRefleksi +
          '</div>'
        : '') +
    '</article>'
  );
}

function buildActivityRowHtml(item, moduleObj, st, access, canWrite, isSiswa, extraOpts = {}) {
  const id   = getItemId(item);
  const type = item.itemType || 'MATERI';
  const meta = ITEM_TYPES[type] || { label: type, icon: '📄', badge: 'badge-neutral' };
  const url  = resolveItemUrl(item);

  const rowClasses = ['activity-row'];
  if (st.done && !extraOpts.highlightRemedial) rowClasses.push('completed');
  if (access.blocked) rowClasses.push('locked');
  if (extraOpts.highlightRemedial && !st.done) rowClasses.push('remedial-alert');

  const metaBadges = [];
  metaBadges.push('<span class="badge ' + meta.badge + '">' + escapeHtml(meta.label) + '</span>');
  if (item.refId) metaBadges.push('<span class="badge badge-neutral">ID: ' + escapeHtml(item.refId) + '</span>');
  if (['SUMATIF_MODUL', 'REMEDIAL_MODUL', 'SAS', 'REMEDIAL_SAS'].includes(type)) {
    metaBadges.push('<span class="badge badge-warning">KKTP ' + st.kktp + '</span>');
  }
  if (item.lockRule && item.lockRule !== 'BEBAS') {
    metaBadges.push('<span class="badge badge-neutral">' + (item.lockRule === 'TUNTAS_KKTP' ? '🔒 Wajib Tuntas Sebelumnya' : '🔒 Berurutan') + '</span>');
  }
  if (access.staffBadge) {
    metaBadges.push('<span class="badge badge-danger">' + escapeHtml(access.staffBadge) + '</span>');
  }
  if (isSiswa && st.statusLabel) {
    const scCls = st.done ? (st.passed ? 'badge-success' : 'badge-danger') : 'badge-neutral';
    metaBadges.push('<span class="badge ' + scCls + '">' + escapeHtml(st.statusLabel) + '</span>');
  }
  if (extraOpts.remedialNotNeeded && !st.done) {
    metaBadges.push('<span class="badge badge-success">Opsional (Sudah Tuntas)</span>');
  }

  // Tombol aksi utama aktivitas
  const actionBtns = [];
  if (type === 'REFLEKSI_SISWA') {
    if (isSiswa) {
      actionBtns.push(
        '<button type="button" class="btn ' + (st.done ? 'btn-outline' : 'btn-primary') + ' btn-xs" data-open-reflect="' + escapeAttr(id) + '"' + (access.blocked ? ' disabled' : '') + '>' +
          (st.done ? '✏️ Ubah Refleksi' : '💭 Isi Refleksi') +
        '</button>'
      );
    } else {
      actionBtns.push(
        '<button type="button" class="btn btn-primary btn-xs" data-view-reflects="' + escapeAttr(id) + '">👀 Lihat Refleksi Siswa</button>'
      );
    }
  } else if (access.blocked) {
    actionBtns.push('<span class="badge badge-neutral">🔒 Terkunci</span>');
  } else {
    const isQuizOrLkpd = ['LKPD', 'SUMATIF_MODUL', 'REMEDIAL_MODUL', 'SAS', 'REMEDIAL_SAS'].includes(type);
    const openLabel = isSiswa
      ? (isQuizOrLkpd ? (st.done ? '↗️ Lihat / Ulangi' : '▶ Kerjakan') : (st.done ? '📖 Baca Ulang' : '▶ Buka Materi'))
      : '👁️ Pratinjau';
    actionBtns.push(
      '<button type="button" class="btn ' + (st.done ? 'btn-outline' : 'btn-primary') + ' btn-xs" data-launch-item="' + escapeAttr(id) + '">' +
        openLabel +
      '</button>'
    );
    if (url) {
      const launchUrl = isSiswa ? buildActivityStudentUrl(item, moduleObj, url) : url;
      actionBtns.push('<a href="' + escapeAttr(launchUrl) + '" target="_blank" rel="noopener noreferrer" class="btn btn-ghost btn-xs">↗️ Tab Baru</a>');
    }
    if (!isSiswa && ['SUMATIF_MODUL', 'REMEDIAL_MODUL', 'SAS', 'REMEDIAL_SAS'].includes(type) && item.refId) {
      actionBtns.push('<button type="button" class="btn btn-outline btn-xs" data-goto-item-analytics="' + escapeAttr(item.refId) + '">📊 Analitik</button>');
    }
  }

  if (canWrite) {
    actionBtns.push('<button type="button" class="btn btn-ghost btn-xs" data-edit-item="' + escapeAttr(id) + '" title="Edit Aktivitas">✏️</button>');
    actionBtns.push('<button type="button" class="btn btn-danger-outline btn-xs" data-del-item="' + escapeAttr(id) + '" data-del-title="' + escapeAttr(item.title || 'Aktivitas') + '" title="Arsipkan">🗑️</button>');
  }

  return (
    '<div class="' + rowClasses.join(' ') + '">' +
      '<div class="activity-left">' +
        '<div class="activity-icon">' + (access.blocked ? '🔒' : meta.icon) + '</div>' +
        '<div class="activity-info">' +
          '<div class="activity-title">' + escapeHtml(item.title || item.judul || meta.label) + '</div>' +
          (item.description ? '<div class="text-muted" style="font-size:12px;">' + escapeHtml(item.description) + '</div>' : '') +
          '<div class="activity-meta mt-1">' + metaBadges.join('') + '</div>' +
          (access.blocked && access.reason ? '<div class="text-muted" style="font-size:11.5px;color:var(--danger-text);">' + escapeHtml(access.reason) + '</div>' : '') +
        '</div>' +
      '</div>' +
      '<div class="activity-actions">' + actionBtns.join('') + '</div>' +
    '</div>'
  );
}

function buildActivityStudentUrl(item, moduleObj, baseUrl) {
  const params = {
    nisn: AppState.user.username,
    nama: AppState.user.nama,
    kelas: AppState.user.kelas,
    rombel: AppState.user.rombel || AppState.user.kelas,
    subject: AppState.activeSubject,
    moduleId: moduleObj ? getModuleId(moduleObj) : (item.moduleId || ''),
    itemId: getItemId(item),
    source: 'lms_v6'
  };
  if (item.itemType === 'LKPD' && item.refId) {
    params.lkpdId = item.refId;
  } else if (['SUMATIF_MODUL', 'REMEDIAL_MODUL', 'SAS', 'REMEDIAL_SAS'].includes(item.itemType) && item.refId) {
    params.sumatifId = item.refId;
    params.kktp = resolveItemKktp(item, moduleObj);
    if (item.itemType === 'REMEDIAL_MODUL' || item.itemType === 'REMEDIAL_SAS') {
      params.remedial = '1';
      params.policy = (moduleObj && moduleObj.remedialPolicy) || item.remedialPolicy || 'MAX_KKTP';
    }
  }
  return buildExternalUrl(baseUrl, params);
}

// =========================================================================
// 6. EVENT DELEGATION UNTUK MODUL, TOPIK & AKTIVITAS
// =========================================================================
function findModuleById(modId) {
  return (ModulesState.modules || []).find(m => getModuleId(m) === String(modId || '').trim()) || null;
}

function findTopicById(topicId) {
  return (ModulesState.topics || []).find(t => getTopicId(t) === String(topicId || '').trim()) || null;
}

function findAnyItemById(itemId) {
  const id = String(itemId || '').trim();
  return (ModulesState.items || []).find(it => getItemId(it) === id)
    || (ModulesState.sasItems || []).find(it => getItemId(it) === id)
    || null;
}

function bindModuleInteractionEvents(host, subjectName, kelasActive) {
  // Toggle accordion modul (abaikan klik tombol di dalam header)
  host.querySelectorAll('[data-toggle-module]').forEach(hdr => {
    hdr.addEventListener('click', (e) => {
      if (e.target.closest('button') || e.target.closest('a')) return;
      const id = hdr.getAttribute('data-toggle-module');
      ModulesState.expandedModules[id] = !ModulesState.expandedModules[id];
      drawActiveSubjectTab(subjectName, kelasActive);
    });
  });

  // Kunci / Buka kunci modul
  host.querySelectorAll('[data-toggle-mod-lock]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const m = findModuleById(btn.getAttribute('data-toggle-mod-lock'));
      if (!m) return;
      const nextLock = !(Boolean(m.isLocked) || String(m.status || '') === 'Terkunci');
      const res = await apiPost('saveCourseModule', Object.assign({}, m, {
        moduleId: getModuleId(m),
        subject: subjectName,
        kelas: kelasActive,
        isLocked: nextLock,
        status: nextLock ? 'Terkunci' : 'Aktif'
      }), { loaderText: nextLock ? 'Mengunci modul...' : 'Membuka kunci modul...' });

      if (res && res.status === 'success') {
        showToast(nextLock ? 'Modul dikunci dari akses siswa.' : 'Modul berhasil dibuka kembali.', 'success');
        await renderSubjectDetailView(true);
      } else {
        showToast((res && res.message) || 'Gagal memperbarui status modul.', 'error');
      }
    });
  });

  // Edit / Hapus Modul
  host.querySelectorAll('[data-edit-module]').forEach(btn => {
    btn.addEventListener('click', () => {
      const m = findModuleById(btn.getAttribute('data-edit-module'));
      if (m) openModuleFormModal(m, subjectName, kelasActive);
    });
  });
  host.querySelectorAll('[data-del-module]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id    = btn.getAttribute('data-del-module');
      const title = btn.getAttribute('data-del-title');
      const conf  = await openConfirmModal({
        title: 'Arsipkan Modul',
        message: 'Nonaktifkan modul "' + title + '" beserta tampilannya? Nilai siswa tetap tersimpan aman.',
        okText: 'Ya, Arsipkan',
        okClass: 'btn-danger'
      });
      if (!conf.confirmed) return;
      const res = await apiPost('deleteCourseModule', { moduleId: id, subject: subjectName, kelas: kelasActive }, { loaderText: 'Mengarsipkan modul...' });
      if (res && res.status === 'success') {
        showToast(res.message || 'Modul diarsipkan.', 'success');
        await loadPortalData({ clearViewCaches: false, silent: true });
        await renderSubjectDetailView(true);
      } else {
        showToast((res && res.message) || 'Gagal mengarsipkan modul.', 'error');
      }
    });
  });

  // Tambah / Edit / Hapus Topik
  host.querySelectorAll('[data-add-topic]').forEach(btn => {
    btn.addEventListener('click', () => {
      const m = findModuleById(btn.getAttribute('data-add-topic'));
      if (m) openTopicFormModal(null, m, subjectName, kelasActive);
    });
  });
  host.querySelectorAll('[data-edit-topic]').forEach(btn => {
    btn.addEventListener('click', () => {
      const t = findTopicById(btn.getAttribute('data-edit-topic'));
      const m = t ? findModuleById(t.moduleId) : null;
      if (t) openTopicFormModal(t, m, subjectName, kelasActive);
    });
  });
  host.querySelectorAll('[data-del-topic]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id    = btn.getAttribute('data-del-topic');
      const title = btn.getAttribute('data-del-title');
      const conf  = await openConfirmModal({
        title: 'Hapus Topik',
        message: 'Hapus topik "' + title + '" dari modul ini?',
        okText: 'Ya, Hapus',
        okClass: 'btn-danger'
      });
      if (!conf.confirmed) return;
      const res = await apiPost('deleteCourseTopic', { topicId: id, subject: subjectName, kelas: kelasActive }, { loaderText: 'Menghapus topik...' });
      if (res && res.status === 'success') {
        showToast(res.message || 'Topik berhasil dihapus.', 'success');
        await renderSubjectDetailView(true);
      } else {
        showToast((res && res.message) || 'Gagal menghapus topik.', 'error');
      }
    });
  });

  // Tambah / Edit / Hapus Aktivitas
  host.querySelectorAll('[data-add-item]').forEach(btn => {
    btn.addEventListener('click', () => {
      openActivityFormModal(null, {
        subject: subjectName,
        kelas: kelasActive,
        moduleId: btn.getAttribute('data-add-item') || '',
        topicId: btn.getAttribute('data-topic-id') || '',
        itemType: btn.getAttribute('data-item-type') || 'MATERI'
      });
    });
  });
  host.querySelectorAll('[data-edit-item]').forEach(btn => {
    btn.addEventListener('click', () => {
      const it = findAnyItemById(btn.getAttribute('data-edit-item'));
      if (it) {
        openActivityFormModal(it, {
          subject: subjectName,
          kelas: kelasActive,
          moduleId: it.moduleId || '',
          topicId: it.topicId || '',
          itemType: it.itemType || 'MATERI'
        });
      }
    });
  });
  host.querySelectorAll('[data-del-item]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id    = btn.getAttribute('data-del-item');
      const title = btn.getAttribute('data-del-title');
      const conf  = await openConfirmModal({
        title: 'Arsipkan Aktivitas',
        message: 'Hapus aktivitas "' + title + '" dari daftar? Riwayat nilai lama tidak akan hilang.',
        okText: 'Ya, Hapus',
        okClass: 'btn-danger'
      });
      if (!conf.confirmed) return;
      const res = await apiPost('deleteCourseItem', { itemId: id, subject: subjectName, kelas: kelasActive }, { loaderText: 'Menghapus aktivitas...' });
      if (res && res.status === 'success') {
        showToast(res.message || 'Aktivitas berhasil dihapus.', 'success');
        await renderSubjectDetailView(true);
      } else {
        showToast((res && res.message) || 'Gagal menghapus aktivitas.', 'error');
      }
    });
  });

  // Luncurkan Smart Embed Viewer / Tandai Selesai
  host.querySelectorAll('[data-launch-item]').forEach(btn => {
    btn.addEventListener('click', () => {
      const it = findAnyItemById(btn.getAttribute('data-launch-item'));
      if (!it) return;
      const mod = findModuleById(it.moduleId);
      handleLaunchActivity(it, mod, subjectName, kelasActive);
    });
  });

  // Refleksi Siswa & Pantau Refleksi Guru
  host.querySelectorAll('[data-open-reflect]').forEach(btn => {
    btn.addEventListener('click', () => {
      const it = findAnyItemById(btn.getAttribute('data-open-reflect'));
      if (!it) return;
      openReflectionModal(it, findModuleById(it.moduleId), subjectName, kelasActive);
    });
  });
  host.querySelectorAll('[data-view-reflects]').forEach(btn => {
    btn.addEventListener('click', () => {
      const it = findAnyItemById(btn.getAttribute('data-view-reflects'));
      if (!it) return;
      openViewReflectionsModal(it, findModuleById(it.moduleId), subjectName, kelasActive);
    });
  });

  // Pintasan Analitik Sumatif
  host.querySelectorAll('[data-goto-item-analytics]').forEach(btn => {
    btn.addEventListener('click', () => {
      navigateTo('analytics', {
        subject: subjectName,
        kelas: kelasActive,
        sumatifId: btn.getAttribute('data-goto-item-analytics')
      });
    });
  });
}

function handleLaunchActivity(item, moduleObj, subjectName, kelasActive) {
  const id      = getItemId(item);
  const type    = item.itemType || 'MATERI';
  const rawUrl  = resolveItemUrl(item);
  const isSiswa = isStudentRole();
  const st      = getItemCompletionState(item, moduleObj);

  const canMark = isSiswa && ['MATERI', 'ASESMEN_AWAL'].includes(type);
  const minRead = Number(item.minReadSec !== undefined ? item.minReadSec : 10);

  const onMarkDone = async (durSec) => {
    const res = await apiPost('markModuleItemComplete', {
      itemId: id,
      moduleId: moduleObj ? getModuleId(moduleObj) : (item.moduleId || ''),
      subject: subjectName,
      kelas: kelasActive,
      durationSec: durSec
    }, { loaderText: 'Mencatat progres belajar...' });
    if (res && res.status === 'success') {
      ModulesState.progressMap[id] = { completed: true, durationSec: durSec, completedAt: new Date().toISOString() };
      showToast('Aktivitas berhasil ditandai selesai!', 'success');
      drawActiveSubjectTab(subjectName, kelasActive);
    } else {
      showToast((res && res.message) || 'Gagal menyimpan progres belajar.', 'error');
    }
  };

  if (!rawUrl) {
    // Konten teks tanpa tautan eksternal
    const bodyHtml =
      '<div style="white-space:pre-line;line-height:1.7;">' +
        escapeHtml(item.content || item.description || 'Belum ada tautan atau teks materi pada aktivitas ini.') +
      '</div>';
    const footerHtml =
      '<button type="button" class="btn btn-ghost" data-close-modal="modal-generic">Tutup</button>' +
      (canMark && !st.done ? '<button type="button" class="btn btn-success" id="btn-text-mark-done">✓ Tandai Sudah Dipelajari</button>' : '');
    openModal(item.title || 'Materi Belajar', bodyHtml, {
      size: 'modal-md',
      subtitle: (ITEM_TYPES[type] ? ITEM_TYPES[type].label : type) + ' • ' + subjectName,
      footerHtml: footerHtml,
      onOpen: () => {
        const b = document.getElementById('btn-text-mark-done');
        if (b) {
          b.addEventListener('click', async () => {
            await onMarkDone(5);
            closeModal('modal-generic');
          });
        }
      }
    });
    return;
  }

  const finalUrl = isSiswa ? buildActivityStudentUrl(item, moduleObj, rawUrl) : rawUrl;
  const infoText = (item.refId ? ('ID Paket: ' + item.refId + ' • ') : '')
    + subjectName + ' (' + kelasActive + ')'
    + (['SUMATIF_MODUL', 'REMEDIAL_MODUL', 'SAS', 'REMEDIAL_SAS'].includes(type) ? (' • KKTP ' + st.kktp) : '');

  openSmartViewer({
    itemType: type,
    title: item.title || 'Pratinjau Aktivitas',
    url: finalUrl,
    infoText: infoText,
    canMarkDone: canMark,
    alreadyCompleted: st.done,
    minReadSec: minRead,
    onMarkDone: onMarkDone
  });
}

// =========================================================================
// 7. TAB SUMATIF AKHIR SEMESTER (SAS) & REMEDIAL SAS
// =========================================================================
function renderSasTab(host, subjectName, kelasActive) {
  const canWrite = isStaffWriter();
  const isSiswa  = isStudentRole();

  const sasAll = (ModulesState.sasItems || []).filter(it => {
    if (AppState.activeSemesterFilter !== 'ALL' && it.semester && String(it.semester).toLowerCase() !== AppState.activeSemesterFilter.toLowerCase()) {
      return false;
    }
    if (AppState.activeTaFilter !== 'ALL' && it.academicYear && String(it.academicYear) !== AppState.activeTaFilter) {
      return false;
    }
    return true;
  }).sort((a, b) => Number(a.order || a.urutan || 0) - Number(b.order || b.urutan || 0));

  const mainSas     = sasAll.filter(it => it.itemType === 'SAS');
  const remedialSas = sasAll.filter(it => it.itemType === 'REMEDIAL_SAS');

  // Ringkasan nilai akhir SAS bagi siswa
  let summaryHtml = '';
  if (isSiswa && mainSas.length) {
    const firstMain   = mainSas[0];
    const mainSt      = getItemCompletionState(firstMain, null);
    const firstRem    = remedialSas[0] || null;
    const remSt       = firstRem ? getItemCompletionState(firstRem, null) : null;
    const policy      = firstMain.remedialPolicy || 'MAX_KKTP';
    const finalScore  = computeRemedialFinalScore(
      mainSt.score,
      remSt ? remSt.score : null,
      mainSt.kktp,
      policy
    );
    const isTuntas = finalScore !== null && finalScore >= mainSt.kktp;

    summaryHtml =
      '<div class="kpi-grid mb-2">' +
        '<div class="kpi-card"><div class="kpi-icon" style="background:var(--warning-soft);color:var(--warning-text);">🏆</div><div><div class="kpi-label">Nilai SAS Utama</div><div class="kpi-value">' + (mainSt.score !== null ? mainSt.score : '-') + '</div><div class="kpi-note">KKTP ' + mainSt.kktp + '</div></div></div>' +
        '<div class="kpi-card"><div class="kpi-icon" style="background:var(--danger-soft);color:var(--danger-text);">🩺</div><div><div class="kpi-label">Nilai Remedial SAS</div><div class="kpi-value">' + (remSt && remSt.score !== null ? remSt.score : '-') + '</div><div class="kpi-note">Kebijakan: ' + escapeHtml(getRemedialPolicyLabel(policy)) + '</div></div></div>' +
        '<div class="kpi-card"><div class="kpi-icon" style="background:' + (isTuntas ? 'var(--success-soft)' : 'var(--primary-soft)') + ';color:' + (isTuntas ? 'var(--success-text)' : 'var(--primary-text)') + ';">⭐</div><div><div class="kpi-label">Nilai Akhir SAS</div><div class="kpi-value">' + (finalScore !== null ? finalScore : '-') + '</div><div class="kpi-note">' + (finalScore === null ? 'Belum tersedia' : (isTuntas ? 'Tuntas KKTP' : 'Perlu Remedial')) + '</div></div></div>' +
      '</div>';
  }

  const sasFailed = isSiswa && mainSas.some(it => {
    const st = getItemCompletionState(it, null);
    return st.done && st.score !== null && !st.passed;
  });

  const renderList = (list, extra = {}) => list.map(it => {
    const st = getItemCompletionState(it, null);
    const acc = evaluateItemAccess(it, null, null);
    return buildActivityRowHtml(it, null, st, acc, canWrite, isSiswa, extra);
  }).join('');

  host.innerHTML =
    summaryHtml +
    '<div class="card">' +
      '<div class="card-header">' +
        '<div>' +
          '<div class="card-title">🏆 Sumatif Akhir Semester (SAS) — ' + escapeHtml(subjectName) + '</div>' +
          '<div class="card-sub">Kelola paket ujian SAS utama serta paket Remedial SAS untuk jenjang ' + escapeHtml(kelasActive) + '</div>' +
        '</div>' +
        (canWrite
          ? '<div class="btn-group">' +
              '<button type="button" class="btn btn-primary btn-sm" data-add-item="" data-item-type="SAS">+ Tambah Ujian SAS</button>' +
              '<button type="button" class="btn btn-outline btn-sm" data-add-item="" data-item-type="REMEDIAL_SAS">+ Tambah Remedial SAS</button>' +
            '</div>'
          : '') +
      '</div>' +
      (sasFailed && remedialSas.length
        ? '<div class="alert-warning mb-2">Nilai SAS Anda belum mencapai KKTP. Silakan ikuti ujian <strong>Remedial SAS</strong> di bawah ini sesuai jadwal guru.</div>'
        : '') +
      (mainSas.length || remedialSas.length
        ? '<div class="stage-block">' +
            '<div class="stage-title-row"><span class="stage-title">Ujian SAS Utama (' + mainSas.length + ')</span></div>' +
            (mainSas.length ? '<div class="activity-list">' + renderList(mainSas) + '</div>' : '<div class="text-soft" style="font-size:12.5px;">Belum ada ujian SAS utama.</div>') +
          '</div>' +
          '<div class="stage-block mt-3">' +
            '<div class="stage-title-row"><span class="stage-title">Remedial SAS (' + remedialSas.length + ')</span></div>' +
            (remedialSas.length ? '<div class="activity-list">' + renderList(remedialSas, { highlightRemedial: sasFailed }) + '</div>' : '<div class="text-soft" style="font-size:12.5px;">Belum ada paket Remedial SAS.</div>') +
          '</div>'
        : '<div class="empty-state"><div class="empty-icon">🏆</div><h4>Belum Ada Ujian SAS</h4><p>' + (canWrite ? 'Klik "+ Tambah Ujian SAS" dan pilih paket dari Katalog Sumatif V4.3.' : 'Guru belum memublikasikan jadwal ujian SAS untuk semester ini.') + '</div>') +
    '</div>';

  bindModuleInteractionEvents(host, subjectName, kelasActive);
}

// =========================================================================
// 8. TAB REKAP NILAI & PROGRES UTUH MATA PELAJARAN
// =========================================================================
async function renderSubjectRekapTab(host, subjectName, kelasActive) {
  if (isStudentRole()) {
    renderStudentSubjectPersonalRekap(host, subjectName, kelasActive);
    return;
  }

  host.innerHTML = '<div class="card text-center text-muted" style="padding:36px;">Menghitung rekap nilai & progres siswa...</div>';

  const res = await apiPost('getSubjectMasteryReport', {
    subject: subjectName,
    kelas: kelasActive,
    semester: AppState.activeSemesterFilter === 'ALL' ? '' : AppState.activeSemesterFilter,
    academicYear: AppState.activeTaFilter === 'ALL' ? '' : AppState.activeTaFilter
  }, { loaderText: 'Memuat rekap ketuntasan mapel...' });

  let rows = [];
  if (res && res.status === 'success') {
    const payload = res.data || res;
    rows = Array.isArray(payload.rows) ? payload.rows : (Array.isArray(payload.students) ? payload.students : []);
  }

  // Fallback otomatis dari data kiriman portal apabila laporan server belum terisi
  if (!rows.length) {
    rows = buildFallbackSubjectRekapRows(subjectName, kelasActive);
  }
  ModulesState.rekapRows = rows;

  const avgScores = rows.map(r => parseScoreNum(r.finalScore !== undefined ? r.finalScore : r.avgSumatif)).filter(v => v !== null);
  const avgKelas  = avgScores.length ? Math.round(avgScores.reduce((a, b) => a + b, 0) / avgScores.length) : null;
  const tuntasCnt = rows.filter(r => String(r.statusKktp || '').trim() === 'Tuntas').length;
  const tuntasPct = rows.length && avgScores.length ? Math.round((tuntasCnt / rows.length) * 100) : 0;

  host.innerHTML =
    '<div class="kpi-grid">' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary-text);">👥</div><div><div class="kpi-label">Siswa Tercatat</div><div class="kpi-value">' + rows.length + '</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--warning-soft);color:var(--warning-text);">⭐</div><div><div class="kpi-label">Rata-rata Mapel</div><div class="kpi-value">' + (avgKelas !== null ? avgKelas : '-') + '</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--success-soft);color:var(--success-text);">🏆</div><div><div class="kpi-label">Ketuntasan KKTP</div><div class="kpi-value">' + (avgScores.length ? (tuntasPct + '%') : '-') + '</div><div class="kpi-note">' + tuntasCnt + ' siswa tuntas</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--purple-soft);color:var(--purple-text);">📦</div><div><div class="kpi-label">Modul Aktif</div><div class="kpi-value">' + filterModulesByPeriod(ModulesState.modules).length + '</div></div></div>' +
    '</div>' +

    '<div class="card">' +
      '<div class="card-header">' +
        '<div>' +
          '<div class="card-title">Rekap Nilai & Progres Utuh — ' + escapeHtml(subjectName) + ' (' + escapeHtml(kelasActive) + ')</div>' +
          '<div class="card-sub">Gabungan progres belajar modul, LKPD, Sumatif Modul, Remedial, dan SAS</div>' +
        '</div>' +
        '<div class="btn-group">' +
          '<input id="rekap-search" type="text" placeholder="Cari nama / NISN..." style="width:190px;padding:6px 10px;" value="' + escapeAttr(ModulesState.rekapSearch) + '" />' +
          '<button type="button" class="btn btn-outline btn-sm" id="rekap-btn-csv">⬇️ CSV</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="rekap-btn-print">🖨️ Cetak</button>' +
        '</div>' +
      '</div>' +
      '<div id="rekap-table-host"></div>' +
    '</div>';

  const drawTable = () => {
    const tHost = document.getElementById('rekap-table-host');
    const q = (ModulesState.rekapSearch || '').toLowerCase();
    const filtered = rows.filter(r => {
      if (!q) return true;
      return [r.nama, r.nisn, r.rombel].join(' ').toLowerCase().indexOf(q) !== -1;
    });

    if (!filtered.length) {
      tHost.innerHTML = '<div class="empty-state"><div class="empty-icon">📋</div><h4>Belum Ada Rekap Nilai</h4><p>Belum ada kiriman siswa atau data rombel untuk mata pelajaran dan kelas ini.</p></div>';
      return;
    }

    const trs = filtered.map((r, i) => {
      const progVal = r.progressPct !== undefined ? Number(r.progressPct) : null;
      const lkpdVal = r.avgLkpd !== undefined && r.avgLkpd !== '' && r.avgLkpd !== null ? r.avgLkpd : '-';
      const sumVal  = r.avgSumatif !== undefined && r.avgSumatif !== '' && r.avgSumatif !== null ? r.avgSumatif : '-';
      const sasVal  = r.sasScore !== undefined && r.sasScore !== '' && r.sasScore !== null ? r.sasScore : '-';
      const finVal  = r.finalScore !== undefined && r.finalScore !== '' && r.finalScore !== null ? r.finalScore : sumVal;
      const stLabel = r.statusKktp || (parseScoreNum(finVal) !== null ? (parseScoreNum(finVal) >= 75 ? 'Tuntas' : 'Belum Tuntas') : 'Proses');
      const stCls   = stLabel === 'Tuntas' ? 'badge-success' : (stLabel === 'Belum Tuntas' ? 'badge-danger' : 'badge-neutral');

      return (
        '<tr>' +
          '<td>' + (i + 1) + '</td>' +
          '<td class="sticky-col"><strong>' + escapeHtml(r.nama || '-') + '</strong><div class="text-muted" style="font-size:11.5px;">NISN ' + escapeHtml(r.nisn || '-') + (r.rombel ? ' • ' + escapeHtml(r.rombel) : '') + '</div></td>' +
          '<td>' + (progVal !== null ? (progVal + '%') : '-') + '</td>' +
          '<td>' + escapeHtml(String(lkpdVal)) + '</td>' +
          '<td>' + escapeHtml(String(sumVal)) + (r.remedialUsed ? '<span class="score-rem-tag">REM</span>' : '') + '</td>' +
          '<td>' + escapeHtml(String(sasVal)) + '</td>' +
          '<td class="fw-700 ' + (stLabel === 'Tuntas' ? 'score-pass' : (stLabel === 'Belum Tuntas' ? 'score-fail' : '')) + '">' + escapeHtml(String(finVal)) + '</td>' +
          '<td><span class="badge ' + stCls + '">' + escapeHtml(stLabel) + '</span></td>' +
          '<td class="text-right no-print"><button type="button" class="btn btn-outline btn-xs" data-open-student-rapor="' + escapeAttr(r.nisn || '') + '" data-rapor-nama="' + escapeAttr(r.nama || '') + '">🎓 Rapor</button></td>' +
        '</tr>'
      );
    }).join('');

    tHost.innerHTML =
      '<div class="table-wrap"><table class="data-table leger-table">' +
        '<thead><tr><th>#</th><th class="sticky-col">Siswa</th><th>Progres</th><th>Rata LKPD</th><th>Sumatif Modul</th><th>SAS</th><th>Nilai Akhir</th><th>Status KKTP</th><th class="text-right no-print">Aksi</th></tr></thead>' +
        '<tbody>' + trs + '</tbody>' +
      '</table></div>';

    tHost.querySelectorAll('[data-open-student-rapor]').forEach(btn => {
      btn.addEventListener('click', () => {
        navigateTo('rapor', {
          nisn: btn.getAttribute('data-open-student-rapor'),
          nama: btn.getAttribute('data-rapor-nama'),
          kelas: kelasActive
        });
      });
    });
  };

  document.getElementById('rekap-search').addEventListener('input', (e) => {
    ModulesState.rekapSearch = e.target.value.trim();
    drawTable();
  });
  document.getElementById('rekap-btn-print').addEventListener('click', () => window.print());
  document.getElementById('rekap-btn-csv').addEventListener('click', () => {
    if (!rows.length) return showToast('Tidak ada data untuk diekspor.', 'warning');
    downloadCSV(
      'Rekap_' + subjectName.replace(/\s+/g, '_') + '_' + kelasActive.replace(/\s+/g, '_'),
      ['No', 'NISN', 'Nama Siswa', 'Rombel', 'Progres (%)', 'Rata LKPD', 'Sumatif Modul', 'SAS', 'Nilai Akhir', 'Status KKTP'],
      rows.map((r, i) => [
        i + 1, r.nisn, r.nama, r.rombel || kelasActive,
        r.progressPct !== undefined ? r.progressPct : '-',
        r.avgLkpd !== undefined ? r.avgLkpd : '-',
        r.avgSumatif !== undefined ? r.avgSumatif : '-',
        r.sasScore !== undefined ? r.sasScore : '-',
        r.finalScore !== undefined ? r.finalScore : '-',
        r.statusKktp || '-'
      ])
    );
    showToast('Rekap CSV berhasil diunduh!', 'success');
  });

  drawTable();
}

function buildFallbackSubjectRekapRows(subjectName, kelasActive) {
  const subjLow = String(subjectName || '').toLowerCase();
  const byNisn  = {};
  const ensure  = (nisn, nama, rombel) => {
    const k = String(nisn || '').trim();
    if (!k) return null;
    if (!byNisn[k]) byNisn[k] = { nisn: k, nama: nama || k, rombel: rombel || kelasActive, lkpd: [], sum: [] };
    return byNisn[k];
  };

  (AppState.lkpdSubmissions || []).forEach(s => {
    if (String(s.subject || '').toLowerCase() !== subjLow) return;
    if (kelasActive && s.kelas && String(s.kelas) !== kelasActive) return;
    const obj = ensure(s.nisn, s.nama, s.rombel);
    const sc  = parseScoreNum(s.grade);
    if (obj && String(s.status || '').trim() === 'Sudah Dinilai' && sc !== null) obj.lkpd.push(sc);
  });
  (AppState.sumatifSubmissions || []).forEach(s => {
    if (String(s.subject || '').toLowerCase() !== subjLow) return;
    if (kelasActive && s.kelas && String(s.kelas) !== kelasActive) return;
    const obj = ensure(s.nisn, s.nama, s.rombel);
    const sc  = parseScoreNum(s.finalScore);
    if (obj && String(s.status || '').trim() === 'Sudah Dinilai' && sc !== null) obj.sum.push(sc);
  });

  return Object.values(byNisn).map(st => {
    const avgL = st.lkpd.length ? Math.round(st.lkpd.reduce((a, b) => a + b, 0) / st.lkpd.length) : '';
    const avgS = st.sum.length ? Math.round(st.sum.reduce((a, b) => a + b, 0) / st.sum.length) : '';
    const fin  = avgS !== '' ? avgS : (avgL !== '' ? avgL : '');
    return {
      nisn: st.nisn,
      nama: st.nama,
      rombel: st.rombel,
      avgLkpd: avgL,
      avgSumatif: avgS,
      finalScore: fin,
      statusKktp: fin !== '' ? (Number(fin) >= 75 ? 'Tuntas' : 'Belum Tuntas') : 'Proses'
    };
  }).sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
}

function renderStudentSubjectPersonalRekap(host, subjectName) {
  const subjLow = String(subjectName || '').toLowerCase();
  const myLkpd  = (AppState.lkpdSubmissions || []).filter(s => String(s.subject || '').toLowerCase() === subjLow);
  const mySum   = (AppState.sumatifSubmissions || []).filter(s => String(s.subject || '').toLowerCase() === subjLow);

  const lRows = myLkpd.map((s, i) => (
    '<tr><td>' + (i + 1) + '</td><td>' + escapeHtml(s.lkpdTitle || s.lkpdId) + '</td><td class="fw-700">' + escapeHtml(s.grade !== undefined && s.grade !== '' ? String(s.grade) : '-') + '</td><td><span class="badge ' + (s.status === 'Sudah Dinilai' ? 'badge-success' : 'badge-warning') + '">' + escapeHtml(s.status || 'Menunggu') + '</span></td><td class="text-muted">' + escapeHtml(formatDateIndo(s.timestamp)) + '</td></tr>'
  )).join('');

  const sRows = mySum.map((s, i) => (
    '<tr><td>' + (i + 1) + '</td><td>' + escapeHtml(s.examTitle || s.sumatifId) + '</td><td class="fw-700">' + escapeHtml(s.status === 'Sudah Dinilai' ? String(s.finalScore) : '-') + '</td><td><span class="badge ' + (s.status !== 'Sudah Dinilai' ? 'badge-warning' : (s.statusKktp === 'Tuntas' ? 'badge-success' : 'badge-danger')) + '">' + escapeHtml(s.status !== 'Sudah Dinilai' ? 'Menunggu Validasi' : (s.statusKktp || 'Dinilai')) + '</span></td><td class="text-muted">' + escapeHtml(formatDateIndo(s.timestamp)) + '</td></tr>'
  )).join('');

  host.innerHTML =
    '<div class="card">' +
      '<div class="card-header"><div class="card-title">📝 Riwayat LKPD — ' + escapeHtml(subjectName) + '</div></div>' +
      (myLkpd.length
        ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Paket LKPD</th><th>Nilai</th><th>Status</th><th>Waktu</th></tr></thead><tbody>' + lRows + '</tbody></table></div>'
        : '<div class="text-muted">Belum ada kiriman LKPD pada mata pelajaran ini.</div>') +
    '</div>' +
    '<div class="card mt-2">' +
      '<div class="card-header"><div class="card-title">🎯 Riwayat Sumatif & SAS — ' + escapeHtml(subjectName) + '</div></div>' +
      (mySum.length
        ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Paket Sumatif</th><th>Skor</th><th>Status KKTP</th><th>Waktu</th></tr></thead><tbody>' + sRows + '</tbody></table></div>'
        : '<div class="text-muted">Belum ada hasil penilaian sumatif pada mata pelajaran ini.</div>') +
    '</div>';
}

// =========================================================================
// 9. MODAL REFLEKSI SISWA (SKALA EMOJI 1–5) & REKAP REFLEKSI GURU
// =========================================================================
const REFLECTION_EMOJIS = [
  { val: 1, emoji: '😞', label: 'Sangat Sulit' },
  { val: 2, emoji: '😕', label: 'Agak Sulit' },
  { val: 3, emoji: '😐', label: 'Cukup Paham' },
  { val: 4, emoji: '🙂', label: 'Paham' },
  { val: 5, emoji: '🤩', label: 'Sangat Paham' }
];

function openReflectionModal(item, moduleObj, subjectName, kelasActive) {
  const existing = getStudentReflectionForItem(getItemId(item));
  let selectedRating = existing ? Number(existing.rating || 4) : 4;

  const emojiButtons = REFLECTION_EMOJIS.map(em => (
    '<button type="button" class="emoji-btn' + (selectedRating === em.val ? ' selected' : '') + '" data-ref-rating="' + em.val + '">' +
      '<span class="emoji">' + em.emoji + '</span>' +
      '<span>' + escapeHtml(em.label) + '</span>' +
    '</button>'
  )).join('');

  const bodyHtml =
    '<form class="form-stack">' +
      '<div class="form-group">' +
        '<label>Seberapa paham kamu dengan materi pada modul ini? *</label>' +
        '<div class="emoji-scale" id="ref-emoji-scale">' + emojiButtons + '</div>' +
      '</div>' +
      '<div class="form-group">' +
        '<label for="ref-note">Hal apa yang paling kamu sukai atau masih terasa sulit? *</label>' +
        '<textarea id="ref-note" placeholder="Ceritakan pengalaman belajarmu dengan singkat...">' + escapeHtml(existing ? (existing.note || existing.catatan || '') : '') + '</textarea>' +
      '</div>' +
    '</form>';

  const footerHtml =
    '<button type="button" class="btn btn-ghost" data-close-modal="modal-generic">Batal</button>' +
    '<button type="button" class="btn btn-success" id="btn-submit-reflection">💌 Kirim Refleksi</button>';

  openModal(item.title || 'Refleksi Belajar', bodyHtml, {
    size: 'modal-md',
    subtitle: (moduleObj ? (moduleObj.title || '') + ' • ' : '') + subjectName,
    footerHtml: footerHtml,
    onOpen: () => {
      document.querySelectorAll('[data-ref-rating]').forEach(btn => {
        btn.addEventListener('click', () => {
          selectedRating = Number(btn.getAttribute('data-ref-rating'));
          document.querySelectorAll('[data-ref-rating]').forEach(b => b.classList.remove('selected'));
          btn.classList.add('selected');
        });
      });

      document.getElementById('btn-submit-reflection').addEventListener('click', async () => {
        const note = document.getElementById('ref-note').value.trim();
        if (!note) {
          showToast('Tuliskan sedikit cerita pengalaman belajarmu terlebih dahulu.', 'warning');
          return;
        }
        const res = await apiPost('submitStudentReflection', {
          itemId: getItemId(item),
          moduleId: moduleObj ? getModuleId(moduleObj) : (item.moduleId || ''),
          subject: subjectName,
          kelas: kelasActive,
          rating: selectedRating,
          note: note
        }, { loaderText: 'Mengirim refleksi belajar...' });

        if (res && res.status === 'success') {
          closeModal('modal-generic');
          showToast('Terima kasih! Refleksimu sudah tersimpan.', 'success');
          await renderSubjectDetailView(true);
        } else {
          showToast((res && res.message) || 'Gagal menyimpan refleksi.', 'error');
        }
      });
    }
  });
}

async function openViewReflectionsModal(item, moduleObj, subjectName, kelasActive) {
  const res = await apiPost('getModuleReflections', {
    itemId: getItemId(item),
    moduleId: moduleObj ? getModuleId(moduleObj) : (item.moduleId || ''),
    subject: subjectName,
    kelas: kelasActive
  }, { loaderText: 'Memuat refleksi siswa...' });

  const list = (res && res.status === 'success' && Array.isArray(res.data))
    ? res.data
    : ModulesState.reflections.filter(r => String(r.itemId || '') === getItemId(item));

  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  list.forEach(r => {
    const rt = Number(r.rating || 0);
    if (counts[rt] !== undefined) counts[rt]++;
  });

  const stripHtml =
    '<div class="revise-summary-strip">' +
      REFLECTION_EMOJIS.map(em => (
        '<div class="revise-stat" style="min-width:85px;align-items:center;">' +
          '<span style="font-size:22px;">' + em.emoji + '</span>' +
          '<small>' + escapeHtml(em.label) + '</small>' +
          '<strong>' + counts[em.val] + '</strong>' +
        '</div>'
      )).join('') +
    '</div>';

  const rowsHtml = list.map((r, i) => {
    const em = REFLECTION_EMOJIS.find(x => x.val === Number(r.rating)) || { emoji: '😐', label: '-' };
    return (
      '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td><strong>' + escapeHtml(r.nama || r.studentName || '-') + '</strong><div class="text-muted" style="font-size:11.5px;">' + escapeHtml(r.nisn || '-') + '</div></td>' +
        '<td>' + em.emoji + ' ' + escapeHtml(em.label) + '</td>' +
        '<td style="white-space:pre-line;">' + escapeHtml(r.note || r.catatan || '-') + '</td>' +
        '<td class="text-muted">' + escapeHtml(formatDateIndo(r.timestamp)) + '</td>' +
      '</tr>'
    );
  }).join('');

  const bodyHtml = stripHtml + (
    list.length
      ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Siswa</th><th>Pemahaman</th><th>Catatan Refleksi</th><th>Waktu</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>'
      : '<div class="empty-state"><div class="empty-icon">💭</div><h4>Belum Ada Refleksi Siswa</h4><p>Siswa belum mengirimkan refleksi untuk aktivitas ini.</p></div>'
  );

  openModal('Rekap Refleksi — ' + (item.title || ''), bodyHtml, {
    size: 'modal-lg',
    subtitle: list.length + ' tanggapan siswa • ' + subjectName + ' (' + kelasActive + ')'
  });
}

// =========================================================================
// 10. MODAL CRUD: MODUL, TOPIK & AKTIVITAS (GURU / ADMIN)
// =========================================================================
function openModuleFormModal(existing, subjectName, kelasActive) {
  const isEdit = Boolean(existing);
  const nextOrder = isEdit ? Number(existing.order || existing.urutan || 1) : (ModulesState.modules.length + 1);
  const selPolicy = (existing && existing.remedialPolicy) || 'MAX_KKTP';

  const bodyHtml =
    '<form class="form-stack">' +
      '<div class="form-grid">' +
        '<div class="form-group full">' +
          '<label for="mod-title">Judul Modul / Bab *</label>' +
          '<input id="mod-title" type="text" required value="' + escapeAttr(existing ? (existing.title || existing.judul || '') : '') + '" placeholder="Contoh: Bab 1 — Pecahan & Desimal" />' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="mod-order">Urutan Modul</label>' +
          '<input id="mod-order" type="number" min="1" value="' + escapeAttr(nextOrder) + '" />' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="mod-kktp">KKTP Modul (0–100)</label>' +
          '<input id="mod-kktp" type="number" min="0" max="100" value="' + escapeAttr(existing && existing.kktp ? existing.kktp : 75) + '" />' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="mod-semester">Semester</label>' +
          '<select id="mod-semester">' +
            '<option value="Ganjil"' + (!existing || existing.semester !== 'Genap' ? ' selected' : '') + '>Ganjil</option>' +
            '<option value="Genap"' + (existing && existing.semester === 'Genap' ? ' selected' : '') + '>Genap</option>' +
          '</select>' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="mod-ta">Tahun Ajaran</label>' +
          '<input id="mod-ta" type="text" value="' + escapeAttr((existing && existing.academicYear) || AppState.defaultAcademicYear || '2026/2027') + '" placeholder="2026/2027" />' +
        '</div>' +
        '<div class="form-group full">' +
          '<label for="mod-policy">Kebijakan Nilai Remedial</label>' +
          '<select id="mod-policy">' +
            REMEDIAL_POLICIES.map(p => '<option value="' + escapeAttr(p.value) + '"' + (p.value === selPolicy ? ' selected' : '') + '>' + escapeHtml(p.label) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="form-group full">' +
          '<label for="mod-tp">Tujuan Pembelajaran (TP)</label>' +
          '<textarea id="mod-tp" placeholder="Tuliskan TP utama yang akan dicapai pada modul ini...">' + escapeHtml(existing ? (existing.tpSummary || existing.tp || '') : '') + '</textarea>' +
        '</div>' +
        '<div class="form-group full">' +
          '<label for="mod-pemantik">Pertanyaan Pemantik / Kompetensi Awal</label>' +
          '<textarea id="mod-pemantik" placeholder="Pertanyaan pemantik atau pengetahuan prasyarat siswa...">' + escapeHtml(existing ? (existing.pemantik || existing.prerequisites || '') : '') + '</textarea>' +
        '</div>' +
        '<div class="form-group full">' +
          '<label for="mod-guide">Panduan / Alur Belajar Siswa</label>' +
          '<textarea id="mod-guide" placeholder="Petunjuk ringkas urutan belajar modul ini...">' + escapeHtml(existing ? (existing.guide || existing.panduan || existing.description || '') : '') + '</textarea>' +
        '</div>' +
      '</div>' +
    '</form>';

  const footerHtml =
    '<button type="button" class="btn btn-ghost" data-close-modal="modal-generic">Batal</button>' +
    '<button type="button" class="btn btn-primary" id="btn-save-module-submit">💾 Simpan Modul</button>';

  openModal(isEdit ? 'Edit Modul Pembelajaran' : 'Buat Modul Pembelajaran Baru', bodyHtml, {
    size: 'modal-lg',
    subtitle: subjectName + ' • ' + kelasActive,
    footerHtml: footerHtml,
    onOpen: () => {
      document.getElementById('btn-save-module-submit').addEventListener('click', async () => {
        const title = document.getElementById('mod-title').value.trim();
        if (!title) {
          showToast('Judul modul wajib diisi.', 'warning');
          return;
        }
        const res = await apiPost('saveCourseModule', {
          moduleId: existing ? getModuleId(existing) : '',
          subject: subjectName,
          kelas: kelasActive,
          title: title,
          order: Number(document.getElementById('mod-order').value || 1),
          kktp: Number(document.getElementById('mod-kktp').value || 75),
          semester: document.getElementById('mod-semester').value,
          academicYear: document.getElementById('mod-ta').value.trim() || AppState.defaultAcademicYear,
          remedialPolicy: document.getElementById('mod-policy').value,
          tpSummary: document.getElementById('mod-tp').value.trim(),
          pemantik: document.getElementById('mod-pemantik').value.trim(),
          guide: document.getElementById('mod-guide').value.trim(),
          isLocked: existing ? Boolean(existing.isLocked) : false,
          status: existing ? (existing.status || 'Aktif') : 'Aktif'
        }, { loaderText: 'Menyimpan modul...' });

        if (res && res.status === 'success') {
          const savedId = (res.data && getModuleId(res.data)) || (existing && getModuleId(existing)) || '';
          if (savedId) ModulesState.expandedModules[savedId] = true;
          closeModal('modal-generic');
          showToast(res.message || 'Modul berhasil disimpan!', 'success');
          await loadPortalData({ clearViewCaches: false, silent: true });
          await renderSubjectDetailView(true);
        } else {
          showToast((res && res.message) || 'Gagal menyimpan modul.', 'error');
        }
      });
    }
  });
}

function openTopicFormModal(existing, moduleObj, subjectName, kelasActive) {
  const isEdit = Boolean(existing);
  const modId  = existing ? existing.moduleId : (moduleObj ? getModuleId(moduleObj) : '');
  const siblings = (ModulesState.topics || []).filter(t => String(t.moduleId) === String(modId));
  const nextOrd = isEdit ? Number(existing.order || existing.urutan || 1) : (siblings.length + 1);

  const bodyHtml =
    '<form class="form-stack">' +
      '<div class="form-grid">' +
        '<div class="form-group full">' +
          '<label for="top-title">Judul Topik / Sub-bab *</label>' +
          '<input id="top-title" type="text" required value="' + escapeAttr(existing ? (existing.title || existing.judul || '') : '') + '" placeholder="Contoh: Topik 1 — Mengenal Pecahan Senilai" />' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="top-order">Urutan Topik</label>' +
          '<input id="top-order" type="number" min="1" value="' + escapeAttr(nextOrd) + '" />' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="top-desc">Deskripsi Singkat</label>' +
          '<input id="top-desc" type="text" value="' + escapeAttr(existing ? (existing.description || existing.deskripsi || '') : '') + '" placeholder="Ringkasan fokus belajar topik..." />' +
        '</div>' +
      '</div>' +
    '</form>';

  const footerHtml =
    '<button type="button" class="btn btn-ghost" data-close-modal="modal-generic">Batal</button>' +
    '<button type="button" class="btn btn-primary" id="btn-save-topic-submit">💾 Simpan Topik</button>';

  openModal(isEdit ? 'Edit Topik' : 'Tambah Topik Baru', bodyHtml, {
    size: 'modal-md',
    subtitle: moduleObj ? (moduleObj.title || '') : subjectName,
    footerHtml: footerHtml,
    onOpen: () => {
      document.getElementById('btn-save-topic-submit').addEventListener('click', async () => {
        const title = document.getElementById('top-title').value.trim();
        if (!title) {
          showToast('Judul topik wajib diisi.', 'warning');
          return;
        }
        const res = await apiPost('saveCourseTopic', {
          topicId: existing ? getTopicId(existing) : '',
          moduleId: modId,
          subject: subjectName,
          kelas: kelasActive,
          title: title,
          order: Number(document.getElementById('top-order').value || 1),
          description: document.getElementById('top-desc').value.trim()
        }, { loaderText: 'Menyimpan topik...' });

        if (res && res.status === 'success') {
          if (modId) ModulesState.expandedModules[modId] = true;
          closeModal('modal-generic');
          showToast(res.message || 'Topik berhasil disimpan!', 'success');
          await renderSubjectDetailView(true);
        } else {
          showToast((res && res.message) || 'Gagal menyimpan topik.', 'error');
        }
      });
    }
  });
}

function openActivityFormModal(existing, opts = {}) {
  const isEdit      = Boolean(existing);
  const subjectName = opts.subject || AppState.activeSubject;
  const kelasActive = opts.kelas || AppState.activeKelasFilter;
  const moduleId    = existing ? (existing.moduleId || '') : (opts.moduleId || '');
  const topicId     = existing ? (existing.topicId || '') : (opts.topicId || '');
  const initType    = existing ? (existing.itemType || 'MATERI') : (opts.itemType || 'MATERI');
  const isSasTab    = ['SAS', 'REMEDIAL_SAS'].includes(initType);
  const modObj      = findModuleById(moduleId);

  const typeEntries = isSasTab
    ? [['SAS', ITEM_TYPES.SAS], ['REMEDIAL_SAS', ITEM_TYPES.REMEDIAL_SAS]]
    : Object.keys(ITEM_TYPES).filter(k => !['SAS', 'REMEDIAL_SAS'].includes(k)).map(k => [k, ITEM_TYPES[k]]);

  const subjLow  = String(subjectName || '').toLowerCase();
  const lkpdOpts = (AppState.katalogLKPD || []).filter(k =>
    String(k.subject || '').toLowerCase() === subjLow && (!k.kelas || String(k.kelas) === kelasActive)
  );
  const sumOpts  = (AppState.katalogSumatif || []).filter(k =>
    String(k.subject || '').toLowerCase() === subjLow && (!k.kelas || String(k.kelas) === kelasActive)
  );

  const bodyHtml =
    '<form class="form-stack">' +
      '<div class="form-grid">' +
        '<div class="form-group">' +
          '<label for="act-type">Jenis Aktivitas *</label>' +
          '<select id="act-type">' +
            typeEntries.map(([k, v]) => '<option value="' + escapeAttr(k) + '"' + (k === initType ? ' selected' : '') + '>' + escapeHtml(v.icon + ' ' + v.label) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="act-order">Urutan</label>' +
          '<input id="act-order" type="number" min="1" value="' + escapeAttr(existing ? Number(existing.order || existing.urutan || 1) : 1) + '" />' +
        '</div>' +

        // Picker Katalog Dinamis (LKPD / Sumatif)
        '<div class="form-group full hidden" id="act-catalog-wrap">' +
          '<label for="act-catalog-select">Pilih Paket dari Katalog Terhubung</label>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            '<select id="act-catalog-select" style="flex:1;min-width:220px;"></select>' +
            '<button type="button" class="btn btn-outline btn-sm" id="act-btn-new-pkg">+ Daftarkan Baru</button>' +
          '</div>' +
          '<span class="form-hint">Memilih paket otomatis mengisi ID, Judul, Tautan URL, dan KKTP.</span>' +
        '</div>' +

        '<div class="form-group full">' +
          '<label for="act-title">Judul Aktivitas *</label>' +
          '<input id="act-title" type="text" required value="' + escapeAttr(existing ? (existing.title || existing.judul || '') : '') + '" placeholder="Contoh: Video Pecahan Senilai / LKPD 1" />' +
        '</div>' +
        '<div class="form-group" id="act-refid-wrap">' +
          '<label for="act-refid">ID Paket (LKPD / Sumatif)</label>' +
          '<input id="act-refid" type="text" value="' + escapeAttr(existing ? (existing.refId || '') : '') + '" placeholder="Opsional untuk Materi" />' +
        '</div>' +
        '<div class="form-group" id="act-kktp-wrap">' +
          '<label for="act-kktp">KKTP (0–100)</label>' +
          '<input id="act-kktp" type="number" min="0" max="100" value="' + escapeAttr(existing && existing.kktp ? existing.kktp : (modObj && modObj.kktp ? modObj.kktp : 75)) + '" />' +
        '</div>' +
        '<div class="form-group full" id="act-url-wrap">' +
          '<label for="act-url">Tautan URL (YouTube, Google Drive/Slides, Canva, LKPD/Sumatif)</label>' +
          '<input id="act-url" type="url" value="' + escapeAttr(existing ? (existing.url || '') : '') + '" placeholder="https://..." />' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="act-lock-rule">Aturan Prasyarat</label>' +
          '<select id="act-lock-rule">' +
            LOCK_RULES.map(r => '<option value="' + escapeAttr(r.value) + '"' + (existing && existing.lockRule === r.value ? ' selected' : '') + '>' + escapeHtml(r.label) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="form-group" id="act-minread-wrap">' +
          '<label for="act-minread">Durasi Baca Minimal (Detik)</label>' +
          '<input id="act-minread" type="number" min="0" max="600" value="' + escapeAttr(existing && existing.minReadSec !== undefined ? existing.minReadSec : 10) + '" />' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="act-openat">Jadwal Buka (Opsional)</label>' +
          '<input id="act-openat" type="datetime-local" value="' + escapeAttr(existing ? toDatetimeLocalValue(existing.openAt) : '') + '" />' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="act-closeat">Jadwal Tutup (Opsional)</label>' +
          '<input id="act-closeat" type="datetime-local" value="' + escapeAttr(existing ? toDatetimeLocalValue(existing.closeAt) : '') + '" />' +
        '</div>' +
        '<div class="form-group hidden" id="act-policy-wrap">' +
          '<label for="act-policy">Kebijakan Remedial SAS</label>' +
          '<select id="act-policy">' +
            REMEDIAL_POLICIES.map(p => '<option value="' + escapeAttr(p.value) + '"' + (existing && existing.remedialPolicy === p.value ? ' selected' : '') + '>' + escapeHtml(p.label) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="form-group full">' +
          '<label for="act-desc">Petunjuk / Deskripsi Singkat</label>' +
          '<textarea id="act-desc" placeholder="Instruksi untuk siswa sebelum membuka aktivitas...">' + escapeHtml(existing ? (existing.description || '') : '') + '</textarea>' +
        '</div>' +
        '<div class="form-group full">' +
          '<label class="checkbox-pill" style="width:fit-content;">' +
            '<input id="act-locked" type="checkbox"' + (existing && (existing.isLocked || existing.status === 'Terkunci') ? ' checked' : '') + ' />' +
            '<span>🔒 Kunci aktivitas ini sementara dari akses siswa</span>' +
          '</label>' +
        '</div>' +
      '</div>' +
    '</form>';

  const footerHtml =
    '<button type="button" class="btn btn-ghost" data-close-modal="modal-generic">Batal</button>' +
    '<button type="button" class="btn btn-primary" id="btn-save-act-submit">💾 Simpan Aktivitas</button>';

  openModal(isEdit ? 'Edit Aktivitas' : 'Tambah Aktivitas Baru', bodyHtml, {
    size: 'modal-lg',
    subtitle: (modObj ? (modObj.title || '') + ' • ' : '') + subjectName + ' (' + kelasActive + ')',
    footerHtml: footerHtml,
    onOpen: () => {
      const typeSel     = document.getElementById('act-type');
      const catWrap     = document.getElementById('act-catalog-wrap');
      const catSel      = document.getElementById('act-catalog-select');
      const urlWrap     = document.getElementById('act-url-wrap');
      const refWrap     = document.getElementById('act-refid-wrap');
      const kktpWrap    = document.getElementById('act-kktp-wrap');
      const minReadWrap = document.getElementById('act-minread-wrap');
      const policyWrap  = document.getElementById('act-policy-wrap');
      const btnNewPkg   = document.getElementById('act-btn-new-pkg');

      const syncTypeUI = () => {
        const t = typeSel.value;
        const isLkpd = t === 'LKPD';
        const isSum  = ['SUMATIF_MODUL', 'REMEDIAL_MODUL', 'SAS', 'REMEDIAL_SAS'].includes(t);
        const isRef  = t === 'REFLEKSI_SISWA';

        catWrap.classList.toggle('hidden', !(isLkpd || isSum));
        urlWrap.classList.toggle('hidden', isRef);
        refWrap.classList.toggle('hidden', !(isLkpd || isSum));
        kktpWrap.classList.toggle('hidden', !isSum);
        minReadWrap.classList.toggle('hidden', !(t === 'MATERI' || t === 'ASESMEN_AWAL'));
        policyWrap.classList.toggle('hidden', !(t === 'SAS' || t === 'REMEDIAL_SAS'));

        if (isLkpd) {
          const curRef = document.getElementById('act-refid').value.trim().toLowerCase();
          catSel.innerHTML = '<option value="">— Pilih Paket LKPD V4.2 —</option>' +
            lkpdOpts.map(it => {
              const id = typeof getLkpdCatalogId === 'function' ? getLkpdCatalogId(it) : (it.lkpdId || '');
              const tt = typeof getLkpdCatalogTitle === 'function' ? getLkpdCatalogTitle(it) : (it.title || id);
              return '<option value="' + escapeAttr(id) + '"' + (id.toLowerCase() === curRef ? ' selected' : '') + '>' + escapeHtml(tt + ' (' + id + ')') + '</option>';
            }).join('');
        } else if (isSum) {
          const curRef = document.getElementById('act-refid').value.trim().toLowerCase();
          catSel.innerHTML = '<option value="">— Pilih Paket Sumatif V4.3 —</option>' +
            sumOpts.map(it => {
              const id = typeof getSumatifCatalogId === 'function' ? getSumatifCatalogId(it) : (it.sumatifId || '');
              const tt = typeof getSumatifCatalogTitle === 'function' ? getSumatifCatalogTitle(it) : (it.title || id);
              return '<option value="' + escapeAttr(id) + '"' + (id.toLowerCase() === curRef ? ' selected' : '') + '>' + escapeHtml(tt + ' (' + id + ')') + '</option>';
            }).join('');
        }
      };

      catSel.addEventListener('change', () => {
        const picked = catSel.value;
        if (!picked) return;
        const t = typeSel.value;
        if (t === 'LKPD') {
          const it = lkpdOpts.find(x => (typeof getLkpdCatalogId === 'function' ? getLkpdCatalogId(x) : x.lkpdId) === picked);
          if (it) {
            document.getElementById('act-refid').value = picked;
            if (!document.getElementById('act-title').value.trim()) {
              document.getElementById('act-title').value = typeof getLkpdCatalogTitle === 'function' ? getLkpdCatalogTitle(it) : (it.title || picked);
            }
            document.getElementById('act-url').value = typeof getLkpdCatalogUrl === 'function' ? getLkpdCatalogUrl(it) : (it.url || '');
          }
        } else {
          const it = sumOpts.find(x => (typeof getSumatifCatalogId === 'function' ? getSumatifCatalogId(x) : x.sumatifId) === picked);
          if (it) {
            document.getElementById('act-refid').value = picked;
            if (!document.getElementById('act-title').value.trim()) {
              document.getElementById('act-title').value = typeof getSumatifCatalogTitle === 'function' ? getSumatifCatalogTitle(it) : (it.title || picked);
            }
            document.getElementById('act-url').value  = typeof getSumatifCatalogUrl === 'function' ? getSumatifCatalogUrl(it) : (it.url || '');
            document.getElementById('act-kktp').value = typeof getSumatifCatalogKktp === 'function' ? getSumatifCatalogKktp(it) : (it.kktp || 75);
          }
        }
      });

      btnNewPkg.addEventListener('click', () => {
        const t = typeSel.value;
        if (t === 'LKPD' && typeof openKatalogLkpdModal === 'function') {
          openKatalogLkpdModal(null, subjectName, kelasActive, () => openActivityFormModal(existing, opts));
        } else if (typeof openKatalogSumatifModal === 'function') {
          openKatalogSumatifModal(null, subjectName, kelasActive, () => openActivityFormModal(existing, opts));
        }
      });

      typeSel.addEventListener('change', syncTypeUI);
      syncTypeUI();

      document.getElementById('btn-save-act-submit').addEventListener('click', async () => {
        const title = document.getElementById('act-title').value.trim();
        if (!title) {
          showToast('Judul aktivitas wajib diisi.', 'warning');
          return;
        }
        const tVal   = typeSel.value;
        const locked = document.getElementById('act-locked').checked;
        const openAt = document.getElementById('act-openat').value;
        const closeAt = document.getElementById('act-closeat').value;

        const res = await apiPost('saveCourseItem', {
          itemId: existing ? getItemId(existing) : '',
          moduleId: moduleId,
          topicId: topicId,
          subject: subjectName,
          kelas: kelasActive,
          semester: (modObj && modObj.semester) || AppState.defaultSemester,
          academicYear: (modObj && modObj.academicYear) || AppState.defaultAcademicYear,
          itemType: tVal,
          title: title,
          order: Number(document.getElementById('act-order').value || 1),
          refId: document.getElementById('act-refid').value.trim(),
          url: document.getElementById('act-url').value.trim(),
          kktp: Number(document.getElementById('act-kktp').value || 75),
          lockRule: document.getElementById('act-lock-rule').value,
          minReadSec: Number(document.getElementById('act-minread').value || 10),
          remedialPolicy: document.getElementById('act-policy').value,
          openAt: openAt ? new Date(openAt).toISOString() : '',
          closeAt: closeAt ? new Date(closeAt).toISOString() : '',
          description: document.getElementById('act-desc').value.trim(),
          isLocked: locked,
          status: locked ? 'Terkunci' : 'Aktif'
        }, { loaderText: 'Menyimpan aktivitas...' });

        if (res && res.status === 'success') {
          if (moduleId) ModulesState.expandedModules[moduleId] = true;
          closeModal('modal-generic');
          showToast(res.message || 'Aktivitas berhasil disimpan!', 'success');
          await renderSubjectDetailView(true);
        } else {
          showToast((res && res.message) || 'Gagal menyimpan aktivitas.', 'error');
        }
      });
    }
  });
}
