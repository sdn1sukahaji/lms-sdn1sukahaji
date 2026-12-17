// =========================================================================
// FILE 12/12 : js/analytics.js
// ANALITIK TP & BUTIR SOAL V4.3, LEGER SUMATIF & RAPOR TERPADU SISWA
// LMS V6.0 — SD NEGERI 1 SUKAHAJI
// =========================================================================

const AnalyticsState = {
  // Analitik Sumatif & TP
  subject: 'ALL',
  kelas: 'ALL',
  sumatifId: '',
  currentAnalytics: null,

  // Leger Nilai Sumatif
  legerKelas: '',
  legerSemester: 'ALL',
  legerTa: 'ALL',
  legerSearch: '',
  currentLeger: null,

  // Rapor & Progres Terpadu Siswa
  raporKelas: '',
  raporNisn: '',
  raporNama: '',
  raporSemester: 'ALL',
  raporTa: 'ALL',
  currentRapor: null
};

// =========================================================================
// HELPER UMUM ANALITIK, LEGER & RAPOR
// =========================================================================
function getReportAcademicYears() {
  const set = {};
  if (AppState.defaultAcademicYear) set[AppState.defaultAcademicYear] = true;
  (AppState.sumatifSubmissions || []).forEach(s => {
    if (s.academicYear) set[String(s.academicYear).trim()] = true;
  });
  (AppState.lkpdSubmissions || []).forEach(s => {
    if (s.academicYear) set[String(s.academicYear).trim()] = true;
  });
  return Object.keys(set).sort().reverse();
}

function getScorePredicate(score, kktp) {
  const s = parseScoreNum(score);
  const k = Number(kktp) || 75;
  if (s === null) return 'Belum Dinilai';
  if (s >= 90) return 'Sangat Baik';
  if (s >= 80) return 'Baik';
  if (s >= k) return 'Cukup (Tuntas)';
  return 'Perlu Bimbingan';
}

function matchesPeriodFilter(record, semester, academicYear) {
  if (semester && semester !== 'ALL' && record && record.semester) {
    if (String(record.semester).trim().toLowerCase() !== String(semester).trim().toLowerCase()) {
      return false;
    }
  }
  if (academicYear && academicYear !== 'ALL' && record && record.academicYear) {
    if (String(record.academicYear).trim() !== String(academicYear).trim()) {
      return false;
    }
  }
  return true;
}

function getAllSumatifPackages(subjectFilter, kelasFilter) {
  const map = {};
  const subjLow = subjectFilter && subjectFilter !== 'ALL' ? subjectFilter.toLowerCase() : '';
  const klsVal  = kelasFilter && kelasFilter !== 'ALL' ? kelasFilter : '';

  const matchMeta = (subj, kls) => {
    if (subjLow && String(subj || '').trim().toLowerCase() !== subjLow) return false;
    if (klsVal && kls && String(kls) !== klsVal) return false;
    return true;
  };

  (AppState.katalogSumatif || []).forEach(it => {
    const id = typeof getSumatifCatalogId === 'function' ? getSumatifCatalogId(it) : String(it.sumatifId || '');
    if (!id || !matchMeta(it.subject, it.kelas)) return;
    map[id.toLowerCase()] = {
      sumatifId: id,
      title: typeof getSumatifCatalogTitle === 'function' ? getSumatifCatalogTitle(it) : (it.title || id),
      subject: it.subject || '',
      kelas: it.kelas || '',
      kktp: typeof getSumatifCatalogKktp === 'function' ? getSumatifCatalogKktp(it) : (Number(it.kktp) || 75)
    };
  });

  // Pastikan paket yang sudah memiliki kiriman tetap muncul walau belum terdaftar di katalog
  (AppState.sumatifSubmissions || []).forEach(s => {
    const id = String(s.sumatifId || '').trim();
    if (!id || !matchMeta(s.subject, s.kelas)) return;
    const key = id.toLowerCase();
    if (!map[key]) {
      map[key] = {
        sumatifId: id,
        title: s.examTitle || id,
        subject: s.subject || '',
        kelas: s.kelas || '',
        kktp: Number(AppState.sumatifKktpMap && AppState.sumatifKktpMap[key]) || 75
      };
    }
  });

  return Object.values(map).sort((a, b) => a.title.localeCompare(b.title));
}

function getKnownStudentsForClass(kelasFilter) {
  const map = {};
  const add = (nisn, nama, kelas, rombel) => {
    const id = String(nisn || '').trim();
    if (!id) return;
    if (kelasFilter && kelasFilter !== 'ALL' && kelas && String(kelas) !== kelasFilter) return;
    if (!map[id]) {
      map[id] = {
        nisn: id,
        nama: String(nama || id).trim(),
        kelas: String(kelas || kelasFilter || '').trim(),
        rombel: String(rombel || kelas || kelasFilter || '').trim()
      };
    }
  };

  (AppState.lkpdSubmissions || []).forEach(s => add(s.nisn, s.nama, s.kelas, s.rombel));
  (AppState.sumatifSubmissions || []).forEach(s => add(s.nisn, s.nama, s.kelas, s.rombel));

  return Object.values(map).sort((a, b) => a.nama.localeCompare(b.nama));
}

// =========================================================================
// 1. VIEW ANALITIK SUMATIF & TP V4.3 (view-analytics)
// =========================================================================
async function renderAnalyticsView(opts = {}) {
  const container = document.getElementById('view-analytics');
  if (!container || !AppState.user) return;

  if (AppState.user.role === 'Siswa') {
    container.innerHTML = '<div class="alert-error">Halaman Analitik Sumatif & TP hanya dapat diakses oleh Guru, Kepala Sekolah, dan Admin.</div>';
    return;
  }

  destroyChart('analyticsPkgCompare');
  destroyChart('analyticsScoreDist');
  destroyChart('analyticsTpChart');

  if (opts.subject !== undefined) AnalyticsState.subject = opts.subject || 'ALL';
  if (opts.kelas !== undefined) AnalyticsState.kelas = opts.kelas || 'ALL';
  if (opts.sumatifId !== undefined) AnalyticsState.sumatifId = opts.sumatifId || '';

  const subjects  = AppState.subjects || AppState.allSubjects || [];
  const kelasOpts = typeof getAllowedKelasOptions === 'function' ? getAllowedKelasOptions() : ALL_CLASSES;
  const pkgs      = getAllSumatifPackages(AnalyticsState.subject, AnalyticsState.kelas);

  if (AnalyticsState.sumatifId && !pkgs.some(p => p.sumatifId.toLowerCase() === AnalyticsState.sumatifId.toLowerCase())) {
    // Jika sumatifId dipilih dari luar filter, coba cek dari seluruh paket
    const allPkgs = getAllSumatifPackages('ALL', 'ALL');
    const found   = allPkgs.find(p => p.sumatifId.toLowerCase() === AnalyticsState.sumatifId.toLowerCase());
    if (found) {
      pkgs.unshift(found);
    }
  }

  container.innerHTML =
    '<div class="filter-bar">' +
      '<div class="filter-item">' +
        '<label for="an-filter-subject">Mata Pelajaran</label>' +
        '<select id="an-filter-subject">' +
          '<option value="ALL"' + (AnalyticsState.subject === 'ALL' ? ' selected' : '') + '>Semua Mapel</option>' +
          subjects.map(s => '<option value="' + escapeAttr(s.name) + '"' + (s.name === AnalyticsState.subject ? ' selected' : '') + '>' + escapeHtml(s.name) + '</option>').join('') +
        '</select>' +
      '</div>' +
      '<div class="filter-item">' +
        '<label for="an-filter-kelas">Jenjang Kelas</label>' +
        '<select id="an-filter-kelas">' +
          '<option value="ALL"' + (AnalyticsState.kelas === 'ALL' ? ' selected' : '') + '>Semua Kelas</option>' +
          kelasOpts.map(k => '<option value="' + escapeAttr(k) + '"' + (k === AnalyticsState.kelas ? ' selected' : '') + '>' + escapeHtml(k) + '</option>').join('') +
        '</select>' +
      '</div>' +
      '<div class="filter-item" style="flex:2;">' +
        '<label for="an-filter-pkg">Paket Sumatif (V4.3)</label>' +
        '<select id="an-filter-pkg">' +
          '<option value="">— Ringkasan Semua Paket —</option>' +
          pkgs.map(p => '<option value="' + escapeAttr(p.sumatifId) + '"' + (p.sumatifId.toLowerCase() === String(AnalyticsState.sumatifId || '').toLowerCase() ? ' selected' : '') + '>' + escapeHtml(p.title + ' (' + p.sumatifId + ')') + '</option>').join('') +
        '</select>' +
      '</div>' +
      '<div class="btn-group">' +
        '<button type="button" class="btn btn-primary btn-sm" id="an-btn-apply">🔄 Muat</button>' +
        '<button type="button" class="btn btn-outline btn-sm" id="an-btn-csv">⬇️ CSV</button>' +
        '<button type="button" class="btn btn-outline btn-sm" id="an-btn-print">🖨️ Cetak</button>' +
      '</div>' +
    '</div>' +
    '<div id="an-content-host"></div>';

  document.getElementById('an-filter-subject').addEventListener('change', (e) => {
    AnalyticsState.subject = e.target.value;
    AnalyticsState.sumatifId = '';
    renderAnalyticsView();
  });
  document.getElementById('an-filter-kelas').addEventListener('change', (e) => {
    AnalyticsState.kelas = e.target.value;
    AnalyticsState.sumatifId = '';
    renderAnalyticsView();
  });
  document.getElementById('an-filter-pkg').addEventListener('change', (e) => {
    AnalyticsState.sumatifId = e.target.value;
    loadAndDrawAnalytics();
  });
  document.getElementById('an-btn-apply').addEventListener('click', loadAndDrawAnalytics);
  document.getElementById('an-btn-print').addEventListener('click', () => window.print());
  document.getElementById('an-btn-csv').addEventListener('click', exportAnalyticsCSV);

  loadAndDrawAnalytics();
}

async function loadAndDrawAnalytics() {
  const host = document.getElementById('an-content-host');
  if (!host) return;

  destroyChart('analyticsPkgCompare');
  destroyChart('analyticsScoreDist');
  destroyChart('analyticsTpChart');

  if (!AnalyticsState.sumatifId) {
    AnalyticsState.currentAnalytics = null;
    drawAnalyticsOverview(host);
    return;
  }

  host.innerHTML = '<div class="card text-center text-muted" style="padding:36px;">Menganalisis ketercapaian TP dan butir soal...</div>';

  const res = await apiPost('getSumatifAnalytics', {
    sumatifId: AnalyticsState.sumatifId,
    subject: AnalyticsState.subject === 'ALL' ? '' : AnalyticsState.subject,
    kelas: AnalyticsState.kelas === 'ALL' ? '' : AnalyticsState.kelas
  }, { loaderText: 'Memuat analitik sumatif & TP...' });

  const localData = buildFallbackSumatifAnalytics(AnalyticsState.sumatifId, AnalyticsState.subject, AnalyticsState.kelas);
  let merged = localData;

  if (res && res.status === 'success') {
    const d = res.data || res;
    merged = {
      sumatifId: d.sumatifId || localData.sumatifId,
      title: d.title || d.examTitle || localData.title,
      subject: d.subject || localData.subject,
      kelas: d.kelas || localData.kelas,
      kktp: Number(d.kktp) || localData.kktp,
      fromServer: true,
      summary: d.summary || localData.summary,
      tpAnalysis: Array.isArray(d.tpAnalysis) ? d.tpAnalysis : (Array.isArray(d.tpSummary) ? d.tpSummary : localData.tpAnalysis),
      itemAnalysis: Array.isArray(d.itemAnalysis) ? d.itemAnalysis : (Array.isArray(d.items) ? d.items : localData.itemAnalysis),
      studentScores: Array.isArray(d.studentScores) && d.studentScores.length ? d.studentScores : (Array.isArray(d.students) && d.students.length ? d.students : localData.studentScores)
    };
  }

  AnalyticsState.currentAnalytics = merged;
  drawAnalyticsDetail(host, merged);
}

function drawAnalyticsOverview(host) {
  const pkgs    = getAllSumatifPackages(AnalyticsState.subject, AnalyticsState.kelas);
  const subsAll = AppState.sumatifSubmissions || [];

  const summaryRows = pkgs.map(p => {
    const key = p.sumatifId.toLowerCase();
    const matched = subsAll.filter(s => {
      if (String(s.sumatifId || '').trim().toLowerCase() !== key) return false;
      if (AnalyticsState.kelas !== 'ALL' && s.kelas && String(s.kelas) !== AnalyticsState.kelas) return false;
      return true;
    });
    const graded = matched.filter(s => String(s.status || '').trim() === 'Sudah Dinilai');
    const scores = graded.map(s => parseScoreNum(s.finalScore)).filter(v => v !== null);
    const avg    = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
    const minVal = scores.length ? Math.min.apply(null, scores) : null;
    const maxVal = scores.length ? Math.max.apply(null, scores) : null;
    const tuntas = graded.filter(s => String(s.statusKktp || '').trim() === 'Tuntas' || (parseScoreNum(s.finalScore) !== null && parseScoreNum(s.finalScore) >= p.kktp)).length;
    const pct    = graded.length ? Math.round((tuntas / graded.length) * 100) : 0;

    return {
      sumatifId: p.sumatifId,
      title: p.title,
      subject: p.subject,
      kelas: p.kelas,
      kktp: p.kktp,
      total: matched.length,
      graded: graded.length,
      avg: avg,
      min: minVal,
      max: maxVal,
      tuntas: tuntas,
      tuntasPct: pct
    };
  });

  if (!summaryRows.length) {
    host.innerHTML =
      '<div class="empty-state">' +
        '<div class="empty-icon">📊</div>' +
        '<h4>Belum Ada Paket Sumatif</h4>' +
        '<p>Daftarkan paket Sumatif V4.3 melalui menu Ruang Mapel → Katalog atau ubah filter Mapel/Kelas.</p>' +
      '</div>';
    return;
  }

  const rowsHtml = summaryRows.map((r, i) => {
    const cls = !r.graded ? 'badge-neutral' : (r.tuntasPct >= 75 ? 'badge-success' : 'badge-warning');
    return (
      '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td><strong>' + escapeHtml(r.title) + '</strong><div class="text-muted" style="font-size:11.5px;">ID: ' + escapeHtml(r.sumatifId) + ' • ' + escapeHtml(r.subject || '-') + (r.kelas ? ' (' + escapeHtml(r.kelas) + ')' : '') + '</div></td>' +
        '<td><span class="badge badge-warning">' + r.kktp + '</span></td>' +
        '<td>' + r.graded + ' / ' + r.total + '</td>' +
        '<td class="fw-700">' + (r.avg !== null ? r.avg : '-') + '</td>' +
        '<td>' + (r.min !== null ? (r.min + ' – ' + r.max) : '-') + '</td>' +
        '<td><span class="badge ' + cls + '">' + (r.graded ? (r.tuntasPct + '% (' + r.tuntas + ' siswa)') : 'Belum Dinilai') + '</span></td>' +
        '<td class="text-right no-print">' +
          '<button type="button" class="btn btn-primary btn-xs" data-pick-pkg="' + escapeAttr(r.sumatifId) + '">📊 Analisis TP & Soal</button>' +
        '</td>' +
      '</tr>'
    );
  }).join('');

  host.innerHTML =
    '<div class="card">' +
      '<div class="card-header">' +
        '<div><div class="card-title">Perbandingan Performa Antar Paket Sumatif</div><div class="card-sub">Rata-rata skor & persentase ketuntasan KKTP berdasarkan nilai tervalidasi</div></div>' +
      '</div>' +
      '<div class="chart-box"><canvas id="chart-an-pkg-compare"></canvas></div>' +
    '</div>' +
    '<div class="card mt-2">' +
      '<div class="card-header">' +
        '<div><div class="card-title">Daftar Paket Sumatif (' + summaryRows.length + ')</div><div class="card-sub">Pilih salah satu paket untuk membuka analisis ketercapaian TP dan butir soal V4.3</div></div>' +
      '</div>' +
      '<div class="table-wrap"><table class="data-table">' +
        '<thead><tr><th>#</th><th>Judul & ID Paket</th><th>KKTP</th><th>Dinilai / Total</th><th>Rata-rata</th><th>Rentang</th><th>Ketuntasan</th><th class="text-right no-print">Aksi</th></tr></thead>' +
        '<tbody>' + rowsHtml + '</tbody>' +
      '</table></div>' +
    '</div>';

  host.querySelectorAll('[data-pick-pkg]').forEach(btn => {
    btn.addEventListener('click', () => {
      AnalyticsState.sumatifId = btn.getAttribute('data-pick-pkg');
      const sel = document.getElementById('an-filter-pkg');
      if (sel) sel.value = AnalyticsState.sumatifId;
      loadAndDrawAnalytics();
    });
  });

  const canvas = document.getElementById('chart-an-pkg-compare');
  if (canvas && typeof Chart !== 'undefined') {
    const txtCol  = typeof getChartTextColor === 'function' ? getChartTextColor() : '#475569';
    const gridCol = typeof getChartGridColor === 'function' ? getChartGridColor() : 'rgba(148,163,184,0.25)';
    const topRows = summaryRows.slice(0, 12);

    registerChart('analyticsPkgCompare', new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: topRows.map(r => r.title.length > 22 ? r.title.slice(0, 22) + '…' : r.title),
        datasets: [
          {
            label: 'Rata-rata Nilai',
            data: topRows.map(r => r.avg || 0),
            backgroundColor: 'rgba(37, 99, 235, 0.8)',
            borderRadius: 6
          },
          {
            label: '% Tuntas KKTP',
            data: topRows.map(r => r.tuntasPct || 0),
            backgroundColor: 'rgba(16, 185, 129, 0.8)',
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: txtCol, font: { weight: '600' } } } },
        scales: {
          x: { ticks: { color: txtCol }, grid: { display: false } },
          y: { beginAtZero: true, max: 100, ticks: { color: txtCol }, grid: { color: gridCol } }
        }
      }
    }));
  }
}

function buildFallbackSumatifAnalytics(sumatifId, subjectFilter, kelasFilter) {
  const idLow   = String(sumatifId || '').trim().toLowerCase();
  const kktpVal = Number(AppState.sumatifKktpMap && AppState.sumatifKktpMap[idLow]) || 75;
  const pkgMeta = getAllSumatifPackages('ALL', 'ALL').find(p => p.sumatifId.toLowerCase() === idLow) || {};

  const matched = (AppState.sumatifSubmissions || []).filter(s => {
    if (String(s.sumatifId || '').trim().toLowerCase() !== idLow) return false;
    if (subjectFilter && subjectFilter !== 'ALL' && s.subject && String(s.subject).toLowerCase() !== subjectFilter.toLowerCase()) return false;
    if (kelasFilter && kelasFilter !== 'ALL' && s.kelas && String(s.kelas) !== kelasFilter) return false;
    return true;
  });

  const graded = matched.filter(s => String(s.status || '').trim() === 'Sudah Dinilai');
  const scores = graded.map(s => parseScoreNum(s.finalScore)).filter(v => v !== null);
  const avg    = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const tuntas = graded.filter(s => String(s.statusKktp || '').trim() === 'Tuntas' || (parseScoreNum(s.finalScore) !== null && parseScoreNum(s.finalScore) >= kktpVal)).length;

  // Ekstraksi TP bila tpSummaryJson sudah terbawa pada indeks portal
  const tpAgg = {};
  graded.forEach(s => {
    const tpObj = parseJsonSafe(s.tpSummaryJson || s.tpSummary, null);
    if (!tpObj || typeof tpObj !== 'object') return;
    Object.keys(tpObj).forEach(k => {
      const t   = tpObj[k];
      const pct = Number(t && t.pct !== undefined ? t.pct : t);
      if (isNaN(pct)) return;
      if (!tpAgg[k]) tpAgg[k] = { code: (t && t.code) || k, label: (t && (t.label || t.description)) || k, sum: 0, count: 0, tuntas: 0 };
      tpAgg[k].sum += pct;
      tpAgg[k].count++;
      if (pct >= kktpVal) tpAgg[k].tuntas++;
    });
  });

  const tpAnalysis = Object.values(tpAgg).map(t => ({
    code: t.code,
    label: t.label,
    avgPct: t.count ? Math.round(t.sum / t.count) : 0,
    tuntasCount: t.tuntas,
    totalStudents: t.count
  }));

  return {
    sumatifId: sumatifId,
    title: pkgMeta.title || (matched[0] && matched[0].examTitle) || sumatifId,
    subject: pkgMeta.subject || (matched[0] && matched[0].subject) || '',
    kelas: pkgMeta.kelas || (kelasFilter !== 'ALL' ? kelasFilter : ''),
    kktp: pkgMeta.kktp || kktpVal,
    fromServer: false,
    summary: {
      totalParticipants: matched.length,
      gradedCount: graded.length,
      avgScore: avg,
      maxScore: scores.length ? Math.max.apply(null, scores) : null,
      minScore: scores.length ? Math.min.apply(null, scores) : null,
      tuntasCount: tuntas,
      tuntasPct: graded.length ? Math.round((tuntas / graded.length) * 100) : 0
    },
    tpAnalysis: tpAnalysis,
    itemAnalysis: [],
    studentScores: matched.slice().sort((a, b) => (parseScoreNum(b.finalScore) || -1) - (parseScoreNum(a.finalScore) || -1))
  };
}

function drawAnalyticsDetail(host, data) {
  const kktp     = Number(data.kktp) || 75;
  const students = Array.isArray(data.studentScores) ? data.studentScores : [];
  const graded   = students.filter(s => String(s.status || 'Sudah Dinilai').trim() === 'Sudah Dinilai' && parseScoreNum(s.finalScore !== undefined ? s.finalScore : s.score) !== null);
  const scores   = graded.map(s => parseScoreNum(s.finalScore !== undefined ? s.finalScore : s.score));

  const sm = Object.assign({
    totalParticipants: students.length,
    gradedCount: graded.length,
    avgScore: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
    maxScore: scores.length ? Math.max.apply(null, scores) : null,
    minScore: scores.length ? Math.min.apply(null, scores) : null,
    tuntasCount: graded.filter(s => (parseScoreNum(s.finalScore !== undefined ? s.finalScore : s.score) || 0) >= kktp).length,
    tuntasPct: 0
  }, data.summary || {});

  if (!sm.tuntasPct && sm.gradedCount > 0) {
    sm.tuntasPct = Math.round((sm.tuntasCount / sm.gradedCount) * 100);
  }

  // Bin distribusi nilai
  const bins = [
    { label: '< 60', count: 0 },
    { label: '60–69', count: 0 },
    { label: '70–79', count: 0 },
    { label: '80–89', count: 0 },
    { label: '90–100', count: 0 }
  ];
  scores.forEach(sc => {
    if (sc < 60) bins[0].count++;
    else if (sc < 70) bins[1].count++;
    else if (sc < 80) bins[2].count++;
    else if (sc < 90) bins[3].count++;
    else bins[4].count++;
  });

  // Tabel Analisis TP
  const tpList = Array.isArray(data.tpAnalysis) ? data.tpAnalysis : [];
  const tpRowsHtml = tpList.map((t, i) => {
    const pct   = Number(t.avgPct !== undefined ? t.avgPct : (t.pct !== undefined ? t.pct : 0));
    const ok    = pct >= kktp;
    const rec   = pct >= 85 ? 'Pengayaan / Pertahankan' : (pct >= kktp ? 'Penguatan Ringan' : 'Remedial Klasikal');
    const badge = ok ? 'badge-success' : 'badge-danger';
    return (
      '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td><span class="badge badge-purple">' + escapeHtml(t.code || t.tpCode || ('TP ' + (i + 1))) + '</span></td>' +
        '<td>' + escapeHtml(t.label || t.description || '-') + '</td>' +
        '<td>' + (t.questionCount || t.soalCount || '-') + '</td>' +
        '<td class="fw-700 ' + (ok ? 'score-pass' : 'score-fail') + '">' + Math.round(pct) + '%</td>' +
        '<td>' + (t.tuntasCount !== undefined && t.totalStudents !== undefined ? (t.tuntasCount + ' / ' + t.totalStudents) : '-') + '</td>' +
        '<td><span class="badge ' + badge + '">' + escapeHtml(rec) + '</span></td>' +
      '</tr>'
    );
  }).join('');

  // Tabel Analisis Butir Soal
  const itemList = Array.isArray(data.itemAnalysis) ? data.itemAnalysis : [];
  const itemRowsHtml = itemList.map((it, i) => {
    const pct   = Number(it.pctCorrect !== undefined ? it.pctCorrect : (it.difficultyPct !== undefined ? it.difficultyPct : (it.persenBenar !== undefined ? it.persenBenar : 0)));
    const cat   = it.category || it.kategori || (pct >= 75 ? 'Mudah' : (pct >= 40 ? 'Sedang' : 'Sukar'));
    const cCls  = cat === 'Mudah' ? 'badge-success' : (cat === 'Sedang' ? 'badge-warning' : 'badge-danger');
    const maxSc = it.maxScore !== undefined ? it.maxScore : (it.bobot !== undefined ? it.bobot : '-');
    const avgSc = it.avgScore !== undefined ? Number(it.avgScore).toFixed(2) : '-';
    return (
      '<tr>' +
        '<td>' + (it.no || (i + 1)) + '</td>' +
        '<td><span class="badge badge-neutral">' + escapeHtml(it.type || it.tipe || '-') + '</span>' + (it.tpCode ? '<div class="mt-1"><span class="badge badge-purple">' + escapeHtml(it.tpCode) + '</span></div>' : '') + '</td>' +
        '<td style="max-width:300px;">' + escapeHtml(it.question || it.soal || '-') + '</td>' +
        '<td class="text-center">' + escapeHtml(String(maxSc)) + '</td>' +
        '<td class="text-center">' + escapeHtml(String(avgSc)) + '</td>' +
        '<td class="fw-700 text-center">' + Math.round(pct) + '%</td>' +
        '<td><span class="badge ' + cCls + '">' + escapeHtml(cat) + '</span></td>' +
      '</tr>'
    );
  }).join('');

  // Tabel Skor & Peringkat Siswa
  const stuRowsHtml = students.map((s, i) => {
    const sc       = parseScoreNum(s.finalScore !== undefined ? s.finalScore : s.score);
    const isGraded = String(s.status || 'Sudah Dinilai').trim() === 'Sudah Dinilai' && sc !== null;
    const tuntas   = isGraded && (String(s.statusKktp || '').trim() === 'Tuntas' || sc >= kktp);
    return (
      '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td><strong>' + escapeHtml(s.nama || '-') + '</strong><div class="text-muted" style="font-size:11.5px;">NISN ' + escapeHtml(s.nisn || '-') + (s.rombel || s.kelas ? ' • ' + escapeHtml(s.rombel || s.kelas) : '') + '</div></td>' +
        '<td class="fw-700 ' + (isGraded ? (tuntas ? 'score-pass' : 'score-fail') : '') + '">' + (isGraded ? sc : '-') + '</td>' +
        '<td><span class="badge ' + (!isGraded ? 'badge-warning' : (tuntas ? 'badge-success' : 'badge-danger')) + '">' + (!isGraded ? 'Menunggu Validasi' : (tuntas ? 'Tuntas' : 'Belum Tuntas')) + '</span></td>' +
        '<td class="text-muted">' + escapeHtml(getScorePredicate(isGraded ? sc : null, kktp)) + '</td>' +
        '<td class="text-right no-print">' +
          '<div class="btn-group" style="justify-content:flex-end;">' +
            '<button type="button" class="btn btn-outline btn-xs" data-an-detail-stu="' + i + '">✏️ Rincian</button>' +
            '<button type="button" class="btn btn-ghost btn-xs" data-an-rapor-stu="' + escapeAttr(s.nisn || '') + '" data-rapor-nama="' + escapeAttr(s.nama || '') + '" data-rapor-kelas="' + escapeAttr(s.kelas || data.kelas || '') + '">🎓 Rapor</button>' +
          '</div>' +
        '</td>' +
      '</tr>'
    );
  }).join('');

  host.innerHTML =
    '<div class="card">' +
      '<div class="section-bar">' +
        '<div>' +
          '<h3 style="font-size:17px;font-weight:800;">' + escapeHtml(data.title || data.sumatifId) + '</h3>' +
          '<p class="text-muted mt-1">ID: ' + escapeHtml(data.sumatifId) + ' &bull; ' + escapeHtml(data.subject || 'Semua Mapel') + (data.kelas ? ' &bull; ' + escapeHtml(data.kelas) : '') + ' &bull; KKTP ' + kktp + '</p>' +
        '</div>' +
        '<button type="button" class="btn btn-ghost btn-sm no-print" id="an-btn-back-overview">← Semua Paket</button>' +
      '</div>' +
    '</div>' +

    '<div class="kpi-grid">' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary-text);">👥</div><div><div class="kpi-label">Peserta Dinilai</div><div class="kpi-value">' + sm.gradedCount + ' <span style="font-size:14px;font-weight:600;color:var(--text-muted);">/ ' + sm.totalParticipants + '</span></div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--warning-soft);color:var(--warning-text);">⭐</div><div><div class="kpi-label">Rata-rata Skor</div><div class="kpi-value">' + (sm.avgScore !== null ? sm.avgScore : '-') + '</div><div class="kpi-note">KKTP: ' + kktp + '</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--purple-soft);color:var(--purple-text);">↕️</div><div><div class="kpi-label">Tertinggi / Terendah</div><div class="kpi-value">' + (sm.maxScore !== null ? (sm.maxScore + ' / ' + sm.minScore) : '-') + '</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:' + (sm.tuntasPct >= 75 ? 'var(--success-soft)' : 'var(--danger-soft)') + ';color:' + (sm.tuntasPct >= 75 ? 'var(--success-text)' : 'var(--danger-text)') + ';">🏆</div><div><div class="kpi-label">Ketuntasan KKTP</div><div class="kpi-value">' + (sm.gradedCount ? (sm.tuntasPct + '%') : '-') + '</div><div class="kpi-note">' + sm.tuntasCount + ' siswa tuntas</div></div></div>' +
    '</div>' +

    '<div class="chart-grid">' +
      '<div class="card">' +
        '<div class="card-header"><div><div class="card-title">Distribusi Rentang Nilai</div><div class="card-sub">Sebaran skor peserta yang telah divalidasi</div></div></div>' +
        '<div class="chart-box"><canvas id="chart-an-score-dist"></canvas></div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-header"><div><div class="card-title">Ketercapaian per Tujuan Pembelajaran (TP)</div><div class="card-sub">Garis warna hijau menandakan capaian &ge; KKTP (' + kktp + '%)</div></div></div>' +
        (tpList.length
          ? '<div class="chart-box"><canvas id="chart-an-tp-chart"></canvas></div>'
          : '<div class="empty-state" style="padding:36px 16px;"><div class="empty-icon">🎯</div><h4>Data Per TP Belum Tersedia</h4><p>Pastikan paket Sumatif V4.3 menyimpan ringkasan TP pada sheet backend.</p></div>') +
      '</div>' +
    '</div>' +

    '<div class="card">' +
      '<div class="card-header"><div><div class="card-title">Tabel Analisis Ketercapaian TP (' + tpList.length + ')</div><div class="card-sub">Rekomendasi tindak lanjut berdasarkan persentase capaian kelas</div></div></div>' +
      (tpList.length
        ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Kode TP</th><th>Deskripsi</th><th>Jml Soal</th><th>Capaian (%)</th><th>Siswa Tuntas</th><th>Rekomendasi</th></tr></thead><tbody>' + tpRowsHtml + '</tbody></table></div>'
        : '<div class="text-muted">Belum ada rincian TP yang dapat ditampilkan untuk paket ini.</div>') +
    '</div>' +

    '<div class="card">' +
      '<div class="card-header"><div><div class="card-title">Analisis Butir Soal (' + itemList.length + ')</div><div class="card-sub">Tingkat kesukaran butir soal berdasarkan rata-rata perolehan skor siswa</div></div></div>' +
      (itemList.length
        ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>No</th><th>Tipe / TP</th><th>Pertanyaan</th><th class="text-center">Maks</th><th class="text-center">Rata-rata</th><th class="text-center">% Benar</th><th>Kategori</th></tr></thead><tbody>' + itemRowsHtml + '</tbody></table></div>'
        : '<div class="text-muted">Rincian analisis butir soal belum tersedia pada server untuk paket ini.</div>') +
    '</div>' +

    '<div class="card">' +
      '<div class="card-header"><div><div class="card-title">Peringkat & Hasil Peserta (' + students.length + ')</div><div class="card-sub">Klik Rincian untuk meninjau jawaban butir soal atau melakukan revisi nilai</div></div></div>' +
      (students.length
        ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Siswa</th><th>Skor</th><th>Status KKTP</th><th>Predikat</th><th class="text-right no-print">Aksi</th></tr></thead><tbody>' + stuRowsHtml + '</tbody></table></div>'
        : '<div class="text-muted">Belum ada peserta yang mengerjakan paket sumatif ini.</div>') +
    '</div>';

  document.getElementById('an-btn-back-overview').addEventListener('click', () => {
    AnalyticsState.sumatifId = '';
    const sel = document.getElementById('an-filter-pkg');
    if (sel) sel.value = '';
    loadAndDrawAnalytics();
  });

  host.querySelectorAll('[data-an-detail-stu]').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = students[Number(btn.getAttribute('data-an-detail-stu'))];
      if (!s) return;
      if (typeof openSumatifDetailModal === 'function') {
        openSumatifDetailModal(Object.assign({
          sumatifId: data.sumatifId,
          subject: data.subject,
          examTitle: data.title,
          kelas: data.kelas
        }, s));
      }
    });
  });

  host.querySelectorAll('[data-an-rapor-stu]').forEach(btn => {
    btn.addEventListener('click', () => {
      navigateTo('rapor', {
        nisn: btn.getAttribute('data-an-rapor-stu'),
        nama: btn.getAttribute('data-rapor-nama'),
        kelas: btn.getAttribute('data-rapor-kelas')
      });
    });
  });

  const txtCol  = typeof getChartTextColor === 'function' ? getChartTextColor() : '#475569';
  const gridCol = typeof getChartGridColor === 'function' ? getChartGridColor() : 'rgba(148,163,184,0.25)';

  // Chart Distribusi Skor
  const distCanvas = document.getElementById('chart-an-score-dist');
  if (distCanvas && typeof Chart !== 'undefined') {
    registerChart('analyticsScoreDist', new Chart(distCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: bins.map(b => b.label),
        datasets: [{
          label: 'Jumlah Siswa',
          data: bins.map(b => b.count),
          backgroundColor: ['#ef4444', '#f59e0b', '#3b82f6', '#10b981', '#7c3aed'],
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: txtCol }, grid: { display: false } },
          y: { beginAtZero: true, ticks: { precision: 0, color: txtCol }, grid: { color: gridCol } }
        }
      }
    }));
  }

  // Chart Ketercapaian TP
  const tpCanvas = document.getElementById('chart-an-tp-chart');
  if (tpCanvas && tpList.length && typeof Chart !== 'undefined') {
    const pcts = tpList.map(t => Math.round(Number(t.avgPct !== undefined ? t.avgPct : (t.pct || 0))));
    registerChart('analyticsTpChart', new Chart(tpCanvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: tpList.map((t, i) => t.code || t.tpCode || ('TP ' + (i + 1))),
        datasets: [{
          label: '% Ketercapaian',
          data: pcts,
          backgroundColor: pcts.map(p => p >= kktp ? 'rgba(16, 185, 129, 0.82)' : 'rgba(239, 68, 68, 0.82)'),
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: txtCol }, grid: { display: false } },
          y: { beginAtZero: true, max: 100, ticks: { color: txtCol }, grid: { color: gridCol } }
        }
      }
    }));
  }
}

function exportAnalyticsCSV() {
  const stamp = new Date().toISOString().slice(0, 10);
  const data  = AnalyticsState.currentAnalytics;
  if (!data) {
    const pkgs = getAllSumatifPackages(AnalyticsState.subject, AnalyticsState.kelas);
    if (!pkgs.length) return showToast('Tidak ada data analitik untuk diekspor.', 'warning');
    downloadCSV(
      'Ringkasan_Paket_Sumatif_' + stamp,
      ['No', 'ID Sumatif', 'Judul Paket', 'Mapel', 'Kelas', 'KKTP'],
      pkgs.map((p, i) => [i + 1, p.sumatifId, p.title, p.subject, p.kelas, p.kktp])
    );
    showToast('Ringkasan paket CSV berhasil diunduh!', 'success');
    return;
  }

  const rows = [];
  if (data.tpAnalysis && data.tpAnalysis.length) {
    data.tpAnalysis.forEach(t => {
      rows.push([
        'TP',
        t.code || t.tpCode || '-',
        t.label || t.description || '-',
        Math.round(Number(t.avgPct !== undefined ? t.avgPct : (t.pct || 0))) + '%',
        t.tuntasCount !== undefined ? t.tuntasCount : '-',
        t.totalStudents !== undefined ? t.totalStudents : '-'
      ]);
    });
  }
  if (data.itemAnalysis && data.itemAnalysis.length) {
    data.itemAnalysis.forEach((it, i) => {
      rows.push([
        'BUTIR ' + (it.no || (i + 1)),
        it.tpCode || '-',
        it.question || it.soal || '-',
        Math.round(Number(it.pctCorrect !== undefined ? it.pctCorrect : (it.persenBenar || 0))) + '%',
        it.avgScore !== undefined ? it.avgScore : '-',
        it.category || it.kategori || '-'
      ]);
    });
  }
  (data.studentScores || []).forEach(s => {
    const sc = parseScoreNum(s.finalScore !== undefined ? s.finalScore : s.score);
    rows.push(['SISWA', s.nisn || '-', s.nama || '-', sc !== null ? sc : '-', s.statusKktp || '-', s.status || '-']);
  });

  if (!rows.length) return showToast('Belum ada baris data pada paket ini.', 'warning');
  downloadCSV(
    'Analitik_' + String(data.sumatifId).replace(/\s+/g, '_') + '_' + stamp,
    ['Bagian', 'Kode/NISN', 'Deskripsi/Nama', 'Skor/Capaian', 'Detail 1', 'Detail 2'],
    rows
  );
  showToast('Analitik Sumatif CSV berhasil diunduh!', 'success');
}

// =========================================================================
// 2. VIEW LEGER NILAI SUMATIF LINTAS MAPEL (view-leger)
// =========================================================================
async function renderLegerView(opts = {}) {
  const container = document.getElementById('view-leger');
  if (!container || !AppState.user) return;

  if (AppState.user.role === 'Siswa') {
    container.innerHTML = '<div class="alert-error">Halaman Leger Nilai hanya dapat diakses oleh Guru, Kepala Sekolah, dan Admin.</div>';
    return;
  }

  destroyChart('legerSubjectAvg');

  const kelasOpts = typeof getAllowedKelasOptions === 'function' ? getAllowedKelasOptions() : ALL_CLASSES;
  if (opts.kelas) AnalyticsState.legerKelas = opts.kelas;
  if (!AnalyticsState.legerKelas || !kelasOpts.includes(AnalyticsState.legerKelas)) {
    AnalyticsState.legerKelas = kelasOpts.includes(AppState.activeKelasFilter)
      ? AppState.activeKelasFilter
      : (kelasOpts[0] || 'Kelas 4');
  }

  const taOpts = getReportAcademicYears();

  container.innerHTML =
    '<div class="filter-bar">' +
      '<div class="filter-item">' +
        '<label for="lg-filter-kelas">Jenjang Kelas</label>' +
        '<select id="lg-filter-kelas">' +
          kelasOpts.map(k => '<option value="' + escapeAttr(k) + '"' + (k === AnalyticsState.legerKelas ? ' selected' : '') + '>' + escapeHtml(k) + '</option>').join('') +
        '</select>' +
      '</div>' +
      '<div class="filter-item">' +
        '<label for="lg-filter-semester">Semester</label>' +
        '<select id="lg-filter-semester">' +
          '<option value="ALL"' + (AnalyticsState.legerSemester === 'ALL' ? ' selected' : '') + '>Semua Semester</option>' +
          '<option value="Ganjil"' + (AnalyticsState.legerSemester === 'Ganjil' ? ' selected' : '') + '>Ganjil</option>' +
          '<option value="Genap"' + (AnalyticsState.legerSemester === 'Genap' ? ' selected' : '') + '>Genap</option>' +
        '</select>' +
      '</div>' +
      '<div class="filter-item">' +
        '<label for="lg-filter-ta">Tahun Ajaran</label>' +
        '<select id="lg-filter-ta">' +
          '<option value="ALL"' + (AnalyticsState.legerTa === 'ALL' ? ' selected' : '') + '>Semua TA</option>' +
          taOpts.map(ta => '<option value="' + escapeAttr(ta) + '"' + (ta === AnalyticsState.legerTa ? ' selected' : '') + '>' + escapeHtml(ta) + '</option>').join('') +
        '</select>' +
      '</div>' +
      '<div class="filter-item" style="flex:1.4;">' +
        '<label for="lg-filter-search">Cari Siswa</label>' +
        '<input id="lg-filter-search" type="text" value="' + escapeAttr(AnalyticsState.legerSearch) + '" placeholder="Nama siswa / NISN..." />' +
      '</div>' +
      '<div class="btn-group">' +
        '<button type="button" class="btn btn-primary btn-sm" id="lg-btn-reload">🔄 Muat</button>' +
        '<button type="button" class="btn btn-outline btn-sm" id="lg-btn-csv">⬇️ CSV</button>' +
        '<button type="button" class="btn btn-outline btn-sm" id="lg-btn-print">🖨️ Cetak A4</button>' +
      '</div>' +
    '</div>' +
    '<div id="lg-content-host"></div>';

  document.getElementById('lg-filter-kelas').addEventListener('change', (e) => {
    AnalyticsState.legerKelas = e.target.value;
    AppState.activeKelasFilter = e.target.value;
    loadAndDrawLeger();
  });
  document.getElementById('lg-filter-semester').addEventListener('change', (e) => {
    AnalyticsState.legerSemester = e.target.value;
    loadAndDrawLeger();
  });
  document.getElementById('lg-filter-ta').addEventListener('change', (e) => {
    AnalyticsState.legerTa = e.target.value;
    loadAndDrawLeger();
  });
  document.getElementById('lg-filter-search').addEventListener('input', (e) => {
    AnalyticsState.legerSearch = e.target.value.trim();
    if (AnalyticsState.currentLeger) drawLegerContent(document.getElementById('lg-content-host'), AnalyticsState.currentLeger);
  });
  document.getElementById('lg-btn-reload').addEventListener('click', loadAndDrawLeger);
  document.getElementById('lg-btn-print').addEventListener('click', () => window.print());
  document.getElementById('lg-btn-csv').addEventListener('click', exportLegerCSV);

  loadAndDrawLeger();
}

async function loadAndDrawLeger() {
  const host = document.getElementById('lg-content-host');
  if (!host) return;

  host.innerHTML = '<div class="card text-center text-muted" style="padding:36px;">Menyusun matriks leger nilai sumatif...</div>';

  const res = await apiPost('getLegerSumatif', {
    kelas: AnalyticsState.legerKelas,
    semester: AnalyticsState.legerSemester === 'ALL' ? '' : AnalyticsState.legerSemester,
    academicYear: AnalyticsState.legerTa === 'ALL' ? '' : AnalyticsState.legerTa
  }, { loaderText: 'Memuat leger sumatif ' + AnalyticsState.legerKelas + '...' });

  let leger = null;
  if (res && res.status === 'success') {
    const d = res.data || res;
    const rawRows = Array.isArray(d.rows) ? d.rows : (Array.isArray(d.students) ? d.students : []);
    if (rawRows.length) {
      leger = normalizeLegerPayload(d, rawRows);
    }
  }

  if (!leger) {
    leger = buildFallbackLeger(AnalyticsState.legerKelas, AnalyticsState.legerSemester, AnalyticsState.legerTa);
  }

  AnalyticsState.currentLeger = leger;
  drawLegerContent(host, leger);
}

function normalizeLegerPayload(d, rawRows) {
  const subjectNames = Array.isArray(d.subjects) && d.subjects.length
    ? d.subjects.map(s => typeof s === 'string' ? s : (s.name || s.subject || '')).filter(Boolean)
    : (AppState.subjects || AppState.allSubjects || [])
        .filter(s => !s.kelasList || !s.kelasList.length || s.kelasList.includes(AnalyticsState.legerKelas))
        .map(s => s.name);

  const rows = rawRows.map(r => {
    const scoresObj = r.scores || r.mapelScores || {};
    const normScores = {};
    let total = 0;
    let cnt   = 0;
    let tuntasCnt = 0;

    subjectNames.forEach(sn => {
      const cell = scoresObj[sn] !== undefined ? scoresObj[sn] : scoresObj[sn.toLowerCase()];
      if (cell === undefined || cell === null || cell === '') {
        normScores[sn] = null;
        return;
      }
      if (typeof cell === 'object') {
        const fin = parseScoreNum(cell.finalScore !== undefined ? cell.finalScore : (cell.score !== undefined ? cell.score : cell.value));
        const kk  = Number(cell.kktp) || 75;
        const ok  = cell.statusKktp ? String(cell.statusKktp).trim() === 'Tuntas' : (fin !== null && fin >= kk);
        normScores[sn] = {
          finalScore: fin,
          remedialUsed: Boolean(cell.remedialUsed || cell.isRemedial),
          kktp: kk,
          tuntas: ok
        };
        if (fin !== null) { total += fin; cnt++; if (ok) tuntasCnt++; }
      } else {
        const fin = parseScoreNum(cell);
        normScores[sn] = fin !== null ? { finalScore: fin, remedialUsed: false, kktp: 75, tuntas: fin >= 75 } : null;
        if (fin !== null) { total += fin; cnt++; if (fin >= 75) tuntasCnt++; }
      }
    });

    const avg = r.average !== undefined && r.average !== '' && r.average !== null
      ? Number(r.average)
      : (cnt ? Math.round((total / cnt) * 10) / 10 : null);

    return {
      nisn: String(r.nisn || ''),
      nama: String(r.nama || r.studentName || '-'),
      rombel: String(r.rombel || r.kelas || AnalyticsState.legerKelas),
      scores: normScores,
      total: cnt ? Math.round(total * 10) / 10 : null,
      average: avg,
      tuntasCount: tuntasCnt,
      gradedSubjects: cnt
    };
  });

  // Hitung peringkat berdasarkan rata-rata
  const ranked = rows.slice().sort((a, b) => (b.average !== null ? b.average : -1) - (a.average !== null ? a.average : -1));
  let lastAvg = null;
  let lastRank = 0;
  ranked.forEach((st, idx) => {
    if (st.average === null) {
      st.rank = null;
    } else if (st.average === lastAvg) {
      st.rank = lastRank;
    } else {
      st.rank = idx + 1;
      lastRank = st.rank;
      lastAvg = st.average;
    }
  });

  return {
    kelas: d.kelas || AnalyticsState.legerKelas,
    subjects: subjectNames,
    rows: ranked
  };
}

function buildFallbackLeger(kelas, semester, academicYear) {
  const subjectNames = (AppState.subjects || AppState.allSubjects || [])
    .filter(s => !s.kelasList || !s.kelasList.length || s.kelasList.includes(kelas))
    .map(s => s.name);

  const byNisn = {};
  (AppState.sumatifSubmissions || []).forEach(s => {
    if (s.kelas && String(s.kelas) !== kelas) return;
    if (!matchesPeriodFilter(s, semester, academicYear)) return;
    if (String(s.status || '').trim() !== 'Sudah Dinilai') return;

    const nisn = String(s.nisn || '').trim();
    if (!nisn) return;
    if (!byNisn[nisn]) {
      byNisn[nisn] = { nisn: nisn, nama: s.nama || nisn, rombel: s.rombel || kelas, scores: {} };
    }
    const subj = String(s.subject || '').trim();
    if (!subjectNames.some(x => x.toLowerCase() === subj.toLowerCase())) return;
    const matchName = subjectNames.find(x => x.toLowerCase() === subj.toLowerCase());
    if (!byNisn[nisn].scores[matchName]) byNisn[nisn].scores[matchName] = [];
    const sc = parseScoreNum(s.finalScore);
    if (sc !== null) byNisn[nisn].scores[matchName].push(sc);
  });

  const rawRows = Object.values(byNisn).map(st => {
    const scoresOut = {};
    Object.keys(st.scores).forEach(sn => {
      const arr = st.scores[sn];
      if (!arr.length) return;
      const avg = Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
      scoresOut[sn] = { finalScore: avg, remedialUsed: false, kktp: 75, tuntas: avg >= 75 };
    });
    return { nisn: st.nisn, nama: st.nama, rombel: st.rombel, scores: scoresOut };
  });

  return normalizeLegerPayload({ kelas: kelas, subjects: subjectNames }, rawRows);
}

function drawLegerContent(host, leger) {
  if (!host) return;
  destroyChart('legerSubjectAvg');

  const q = (AnalyticsState.legerSearch || '').toLowerCase();
  const rows = (leger.rows || []).filter(r => {
    if (!q) return true;
    return [r.nama, r.nisn, r.rombel].join(' ').toLowerCase().indexOf(q) !== -1;
  });
  const subjects = leger.subjects || [];

  // Statistik per mapel (untuk footer & grafik)
  const subjStats = subjects.map(sn => {
    const vals = [];
    let tuntas = 0;
    (leger.rows || []).forEach(r => {
      const cell = r.scores[sn];
      if (cell && cell.finalScore !== null) {
        vals.push(cell.finalScore);
        if (cell.tuntas) tuntas++;
      }
    });
    return {
      name: sn,
      avg: vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null,
      tuntasPct: vals.length ? Math.round((tuntas / vals.length) * 100) : 0,
      count: vals.length
    };
  });

  const validAvgs = (leger.rows || []).map(r => r.average).filter(v => v !== null);
  const classAvg  = validAvgs.length ? Math.round((validAvgs.reduce((a, b) => a + b, 0) / validAvgs.length) * 10) / 10 : null;
  const fullPass  = (leger.rows || []).filter(r => r.gradedSubjects > 0 && r.tuntasCount === r.gradedSubjects).length;

  const headCols = subjects.map(sn => {
    const m = getSubjectMeta(sn);
    return '<th title="' + escapeAttr(sn) + '">' + escapeHtml((m.icon || '📘') + ' ' + (sn.length > 12 ? sn.slice(0, 12) + '…' : sn)) + '</th>';
  }).join('');

  const bodyRows = rows.map((r, i) => {
    const scoreCells = subjects.map(sn => {
      const cell = r.scores[sn];
      if (!cell || cell.finalScore === null) return '<td class="text-soft">-</td>';
      return '<td class="' + (cell.tuntas ? 'score-pass' : 'score-fail') + '">' +
        cell.finalScore +
        (cell.remedialUsed ? '<span class="score-rem-tag" title="Menggunakan nilai remedial">REM</span>' : '') +
      '</td>';
    }).join('');

    return (
      '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td class="sticky-col">' +
          '<button type="button" class="btn-link" style="text-align:left;padding:0;" data-lg-rapor="' + escapeAttr(r.nisn) + '" data-rapor-nama="' + escapeAttr(r.nama) + '">' +
            '<strong>' + escapeHtml(r.nama) + '</strong>' +
          '</button>' +
          '<div class="text-muted" style="font-size:11px;">' + escapeHtml(r.nisn) + ' • ' + escapeHtml(r.rombel) + '</div>' +
        '</td>' +
        scoreCells +
        '<td class="fw-700">' + (r.total !== null ? r.total : '-') + '</td>' +
        '<td class="fw-700" style="color:var(--primary-text);">' + (r.average !== null ? r.average : '-') + '</td>' +
        '<td><span class="badge ' + (r.gradedSubjects && r.tuntasCount === r.gradedSubjects ? 'badge-success' : 'badge-warning') + '">' + r.tuntasCount + '/' + r.gradedSubjects + '</span></td>' +
        '<td class="fw-700">' + (r.rank !== null ? ('#' + r.rank) : '-') + '</td>' +
      '</tr>'
    );
  }).join('');

  const footAvgCells = subjStats.map(st => '<td class="fw-700">' + (st.avg !== null ? st.avg : '-') + '</td>').join('');
  const footTunCells = subjStats.map(st => '<td>' + (st.count ? (st.tuntasPct + '%') : '-') + '</td>').join('');

  host.innerHTML =
    '<div class="kpi-grid">' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary-text);">👥</div><div><div class="kpi-label">Siswa Tercatat</div><div class="kpi-value">' + leger.rows.length + '</div><div class="kpi-note">' + escapeHtml(leger.kelas) + '</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--purple-soft);color:var(--purple-text);">📚</div><div><div class="kpi-label">Mata Pelajaran</div><div class="kpi-value">' + subjects.length + '</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--warning-soft);color:var(--warning-text);">⭐</div><div><div class="kpi-label">Rata-rata Kelas</div><div class="kpi-value">' + (classAvg !== null ? classAvg : '-') + '</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--success-soft);color:var(--success-text);">🏆</div><div><div class="kpi-label">Tuntas Semua Mapel</div><div class="kpi-value">' + fullPass + '</div><div class="kpi-note">Dari ' + validAvgs.length + ' siswa bernilai</div></div></div>' +
    '</div>' +

    '<div class="card">' +
      '<div class="card-header"><div><div class="card-title">Rata-rata & Ketuntasan Leger per Mata Pelajaran</div><div class="card-sub">Perbandingan capaian sumatif kelas ' + escapeHtml(leger.kelas) + '</div></div></div>' +
      '<div class="chart-box"><canvas id="chart-lg-subject-avg"></canvas></div>' +
    '</div>' +

    '<div class="card">' +
      '<div class="card-header">' +
        '<div><div class="card-title">Matriks Leger Nilai Sumatif — ' + escapeHtml(leger.kelas) + '</div><div class="card-sub">Klik nama siswa untuk membuka Rapor & Progres Terpadu. Lencana <strong>REM</strong> menandakan nilai akhir hasil penyesuaian remedial.</div></div>' +
      '</div>' +
      (rows.length
        ? '<div class="table-wrap"><table class="data-table leger-table">' +
            '<thead><tr><th>#</th><th class="sticky-col">Nama Siswa</th>' + headCols + '<th>Jumlah</th><th>Rata-rata</th><th>Tuntas</th><th>Peringkat</th></tr></thead>' +
            '<tbody>' + bodyRows + '</tbody>' +
            '<tfoot>' +
              '<tr style="background:var(--surface-2);"><td></td><td class="sticky-col fw-700" style="background:var(--surface-2);">Rata-rata Kelas</td>' + footAvgCells + '<td colspan="4" class="fw-700">' + (classAvg !== null ? classAvg : '-') + '</td></tr>' +
              '<tr style="background:var(--surface-2);"><td></td><td class="sticky-col text-muted" style="background:var(--surface-2);">% Tuntas KKTP</td>' + footTunCells + '<td colspan="4"></td></tr>' +
            '</tfoot>' +
          '</table></div>'
        : '<div class="empty-state"><div class="empty-icon">📋</div><h4>Data Leger Belum Tersedia</h4><p>Belum ada hasil penilaian sumatif tervalidasi pada filter kelas dan periode ini.</p></div>') +
    '</div>';

  host.querySelectorAll('[data-lg-rapor]').forEach(btn => {
    btn.addEventListener('click', () => {
      navigateTo('rapor', {
        nisn: btn.getAttribute('data-lg-rapor'),
        nama: btn.getAttribute('data-rapor-nama'),
        kelas: leger.kelas
      });
    });
  });

  const canvas = document.getElementById('chart-lg-subject-avg');
  if (canvas && subjStats.length && typeof Chart !== 'undefined') {
    const txtCol  = typeof getChartTextColor === 'function' ? getChartTextColor() : '#475569';
    const gridCol = typeof getChartGridColor === 'function' ? getChartGridColor() : 'rgba(148,163,184,0.25)';

    registerChart('legerSubjectAvg', new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: subjStats.map(s => s.name),
        datasets: [
          {
            label: 'Rata-rata Nilai',
            data: subjStats.map(s => s.avg || 0),
            backgroundColor: 'rgba(37, 99, 235, 0.8)',
            borderRadius: 6
          },
          {
            label: '% Tuntas KKTP',
            data: subjStats.map(s => s.tuntasPct || 0),
            backgroundColor: 'rgba(16, 185, 129, 0.8)',
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: txtCol, font: { weight: '600' } } } },
        scales: {
          x: { ticks: { color: txtCol }, grid: { display: false } },
          y: { beginAtZero: true, max: 100, ticks: { color: txtCol }, grid: { color: gridCol } }
        }
      }
    }));
  }
}

function exportLegerCSV() {
  const leger = AnalyticsState.currentLeger;
  if (!leger || !leger.rows || !leger.rows.length) {
    return showToast('Tidak ada data leger untuk diekspor.', 'warning');
  }
  const headers = ['No', 'NISN', 'Nama Siswa', 'Rombel']
    .concat(leger.subjects)
    .concat(['Jumlah', 'Rata-rata', 'Mapel Tuntas', 'Total Mapel Dinilai', 'Peringkat']);

  const csvRows = leger.rows.map((r, i) => {
    const base = [i + 1, r.nisn, r.nama, r.rombel];
    leger.subjects.forEach(sn => {
      const c = r.scores[sn];
      base.push(c && c.finalScore !== null ? c.finalScore : '-');
    });
    base.push(
      r.total !== null ? r.total : '-',
      r.average !== null ? r.average : '-',
      r.tuntasCount,
      r.gradedSubjects,
      r.rank !== null ? r.rank : '-'
    );
    return base;
  });

  downloadCSV('Leger_Sumatif_' + leger.kelas.replace(/\s+/g, '_') + '_' + new Date().toISOString().slice(0, 10), headers, csvRows);
  showToast('Leger Nilai CSV berhasil diunduh!', 'success');
}

// =========================================================================
// 3. VIEW RAPOR & PROGRES TERPADU SISWA (view-rapor)
// =========================================================================
async function renderRaporView(opts = {}) {
  const container = document.getElementById('view-rapor');
  if (!container || !AppState.user) return;

  destroyChart('raporProfileChart');

  const isSiswa   = isStudentRole();
  const kelasOpts = typeof getAllowedKelasOptions === 'function' ? getAllowedKelasOptions() : ALL_CLASSES;
  const taOpts    = getReportAcademicYears();

  if (isSiswa) {
    AnalyticsState.raporKelas = AppState.user.kelas || 'Kelas 4';
    AnalyticsState.raporNisn  = String(AppState.user.username || '');
    AnalyticsState.raporNama  = String(AppState.user.nama || AppState.user.username || '');
  } else {
    if (opts.kelas) AnalyticsState.raporKelas = opts.kelas;
    if (opts.nisn)  AnalyticsState.raporNisn  = String(opts.nisn);
    if (opts.nama)  AnalyticsState.raporNama  = String(opts.nama);
    if (!AnalyticsState.raporKelas || !kelasOpts.includes(AnalyticsState.raporKelas)) {
      AnalyticsState.raporKelas = kelasOpts.includes(AppState.activeKelasFilter)
        ? AppState.activeKelasFilter
        : (kelasOpts[0] || 'Kelas 4');
    }
  }

  const knownStudents = isSiswa ? [] : getKnownStudentsForClass(AnalyticsState.raporKelas);
  if (!isSiswa && AnalyticsState.raporNisn && !knownStudents.some(s => s.nisn === AnalyticsState.raporNisn)) {
    knownStudents.unshift({
      nisn: AnalyticsState.raporNisn,
      nama: AnalyticsState.raporNama || AnalyticsState.raporNisn,
      kelas: AnalyticsState.raporKelas,
      rombel: AnalyticsState.raporKelas
    });
  }
  if (!isSiswa && !AnalyticsState.raporNisn && knownStudents.length) {
    AnalyticsState.raporNisn = knownStudents[0].nisn;
    AnalyticsState.raporNama = knownStudents[0].nama;
  }

  const filterBarHtml = isSiswa
    ? '<div class="filter-bar no-print">' +
        '<div class="filter-item">' +
          '<label for="rp-filter-semester">Semester</label>' +
          '<select id="rp-filter-semester">' +
            '<option value="ALL"' + (AnalyticsState.raporSemester === 'ALL' ? ' selected' : '') + '>Semua Semester</option>' +
            '<option value="Ganjil"' + (AnalyticsState.raporSemester === 'Ganjil' ? ' selected' : '') + '>Ganjil</option>' +
            '<option value="Genap"' + (AnalyticsState.raporSemester === 'Genap' ? ' selected' : '') + '>Genap</option>' +
          '</select>' +
        '</div>' +
        '<div class="filter-item">' +
          '<label for="rp-filter-ta">Tahun Ajaran</label>' +
          '<select id="rp-filter-ta">' +
            '<option value="ALL"' + (AnalyticsState.raporTa === 'ALL' ? ' selected' : '') + '>Semua TA</option>' +
            taOpts.map(ta => '<option value="' + escapeAttr(ta) + '"' + (ta === AnalyticsState.raporTa ? ' selected' : '') + '>' + escapeHtml(ta) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="btn-group">' +
          '<button type="button" class="btn btn-primary btn-sm" id="rp-btn-reload">🔄 Muat</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="rp-btn-print">🖨️ Cetak Rapor A4</button>' +
        '</div>' +
      '</div>'
    : '<div class="filter-bar no-print">' +
        '<div class="filter-item">' +
          '<label for="rp-filter-kelas">Jenjang Kelas</label>' +
          '<select id="rp-filter-kelas">' +
            kelasOpts.map(k => '<option value="' + escapeAttr(k) + '"' + (k === AnalyticsState.raporKelas ? ' selected' : '') + '>' + escapeHtml(k) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="filter-item" style="flex:2;">' +
          '<label for="rp-filter-student">Pilih Siswa</label>' +
          '<select id="rp-filter-student">' +
            '<option value="">— Pilih Siswa —</option>' +
            knownStudents.map(s => '<option value="' + escapeAttr(s.nisn) + '"' + (s.nisn === AnalyticsState.raporNisn ? ' selected' : '') + '>' + escapeHtml(s.nama + ' (' + s.nisn + ')') + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="filter-item">' +
          '<label for="rp-filter-semester">Semester</label>' +
          '<select id="rp-filter-semester">' +
            '<option value="ALL"' + (AnalyticsState.raporSemester === 'ALL' ? ' selected' : '') + '>Semua Semester</option>' +
            '<option value="Ganjil"' + (AnalyticsState.raporSemester === 'Ganjil' ? ' selected' : '') + '>Ganjil</option>' +
            '<option value="Genap"' + (AnalyticsState.raporSemester === 'Genap' ? ' selected' : '') + '>Genap</option>' +
          '</select>' +
        '</div>' +
        '<div class="filter-item">' +
          '<label for="rp-filter-ta">Tahun Ajaran</label>' +
          '<select id="rp-filter-ta">' +
            '<option value="ALL"' + (AnalyticsState.raporTa === 'ALL' ? ' selected' : '') + '>Semua TA</option>' +
            taOpts.map(ta => '<option value="' + escapeAttr(ta) + '"' + (ta === AnalyticsState.raporTa ? ' selected' : '') + '>' + escapeHtml(ta) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="btn-group">' +
          '<button type="button" class="btn btn-primary btn-sm" id="rp-btn-reload">🔄 Muat</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="rp-btn-csv">⬇️ CSV</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="rp-btn-print">🖨️ Cetak A4</button>' +
        '</div>' +
      '</div>';

  container.innerHTML = filterBarHtml + '<div id="rp-content-host"></div>';

  const klsSel = document.getElementById('rp-filter-kelas');
  const stuSel = document.getElementById('rp-filter-student');
  if (klsSel) {
    klsSel.addEventListener('change', (e) => {
      AnalyticsState.raporKelas = e.target.value;
      AnalyticsState.raporNisn  = '';
      AnalyticsState.raporNama  = '';
      renderRaporView();
    });
  }
  if (stuSel) {
    stuSel.addEventListener('change', (e) => {
      AnalyticsState.raporNisn = e.target.value;
      const found = knownStudents.find(x => x.nisn === e.target.value);
      AnalyticsState.raporNama = found ? found.nama : e.target.value;
      loadAndDrawRapor();
    });
  }
  document.getElementById('rp-filter-semester').addEventListener('change', (e) => {
    AnalyticsState.raporSemester = e.target.value;
    loadAndDrawRapor();
  });
  document.getElementById('rp-filter-ta').addEventListener('change', (e) => {
    AnalyticsState.raporTa = e.target.value;
    loadAndDrawRapor();
  });
  document.getElementById('rp-btn-reload').addEventListener('click', loadAndDrawRapor);
  document.getElementById('rp-btn-print').addEventListener('click', () => window.print());
  const csvBtn = document.getElementById('rp-btn-csv');
  if (csvBtn) csvBtn.addEventListener('click', exportRaporCSV);

  loadAndDrawRapor();
}

async function loadAndDrawRapor() {
  const host = document.getElementById('rp-content-host');
  if (!host) return;
  destroyChart('raporProfileChart');

  if (!AnalyticsState.raporNisn) {
    AnalyticsState.currentRapor = null;
    host.innerHTML =
      '<div class="empty-state">' +
        '<div class="empty-icon">🎓</div>' +
        '<h4>Pilih Siswa Terlebih Dahulu</h4>' +
        '<p>Pilih jenjang kelas dan nama siswa pada filter di atas untuk membuka Rapor & Progres Terpadu.</p>' +
      '</div>';
    return;
  }

  host.innerHTML = '<div class="card text-center text-muted" style="padding:36px;">Menyusun rapor & progres terpadu siswa...</div>';

  const res = await apiPost('getStudentFullReport', {
    nisn: AnalyticsState.raporNisn,
    kelas: AnalyticsState.raporKelas,
    semester: AnalyticsState.raporSemester === 'ALL' ? '' : AnalyticsState.raporSemester,
    academicYear: AnalyticsState.raporTa === 'ALL' ? '' : AnalyticsState.raporTa
  }, { loaderText: 'Memuat rapor terpadu...' });

  const fallback = buildFallbackStudentReport(
    AnalyticsState.raporNisn,
    AnalyticsState.raporNama,
    AnalyticsState.raporKelas,
    AnalyticsState.raporSemester,
    AnalyticsState.raporTa
  );

  let rapor = fallback;
  if (res && res.status === 'success') {
    const d = res.data || res;
    rapor = {
      student: d.student || fallback.student,
      subjects: Array.isArray(d.subjects) && d.subjects.length ? d.subjects : fallback.subjects,
      tpRecords: Array.isArray(d.tpRecords) && d.tpRecords.length ? d.tpRecords : fallback.tpRecords,
      lkpdHistory: Array.isArray(d.lkpdHistory) && d.lkpdHistory.length ? d.lkpdHistory : fallback.lkpdHistory,
      sumatifHistory: Array.isArray(d.sumatifHistory) && d.sumatifHistory.length ? d.sumatifHistory : fallback.sumatifHistory,
      reflections: Array.isArray(d.reflections) ? d.reflections : fallback.reflections,
      overallProgressPct: d.overallProgressPct !== undefined ? d.overallProgressPct : null
    };
  }

  AnalyticsState.currentRapor = rapor;
  drawRaporContent(host, rapor);
}

function buildFallbackStudentReport(nisn, nama, kelas, semester, academicYear) {
  const idTarget = String(nisn || '').trim();
  const isMe     = isStudentRole();

  const lkpdAll = (typeof getUniqueLkpdSubmissions === 'function'
    ? getUniqueLkpdSubmissions(AppState.lkpdSubmissions || [])
    : (AppState.lkpdSubmissions || [])
  ).filter(s => (isMe || String(s.nisn || '').trim() === idTarget) && matchesPeriodFilter(s, semester, academicYear));

  const sumAll = (AppState.sumatifSubmissions || [])
    .filter(s => (isMe || String(s.nisn || '').trim() === idTarget) && matchesPeriodFilter(s, semester, academicYear))
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  const subjectMetaList = (AppState.subjects || AppState.allSubjects || [])
    .filter(s => !kelas || !s.kelasList || !s.kelasList.length || s.kelasList.includes(kelas));

  const tpRecords = [];
  const subjectsOut = subjectMetaList.map(sm => {
    const low   = sm.name.toLowerCase();
    const myL   = lkpdAll.filter(x => String(x.subject || '').toLowerCase() === low && String(x.status || '').trim() === 'Sudah Dinilai');
    const myS   = sumAll.filter(x => String(x.subject || '').toLowerCase() === low && String(x.status || '').trim() === 'Sudah Dinilai');
    const lVals = myL.map(x => parseScoreNum(x.grade)).filter(v => v !== null);
    const sVals = myS.map(x => parseScoreNum(x.finalScore)).filter(v => v !== null);

    // Kumpulkan TP dari tpSummaryJson bila ada
    myS.forEach(sub => {
      const tpObj = parseJsonSafe(sub.tpSummaryJson || sub.tpSummary, null);
      if (tpObj && typeof tpObj === 'object') {
        Object.keys(tpObj).forEach(k => {
          const t   = tpObj[k];
          const pct = Number(t && t.pct !== undefined ? t.pct : t);
          if (isNaN(pct)) return;
          tpRecords.push({
            subject: sm.name,
            code: (t && t.code) || k,
            label: (t && (t.label || t.description)) || k,
            pct: Math.round(pct),
            status: pct >= 75 ? 'Tuntas' : 'Perlu Bimbingan'
          });
        });
      }
    });

    const avgL = lVals.length ? Math.round(lVals.reduce((a, b) => a + b, 0) / lVals.length) : null;
    const avgS = sVals.length ? Math.round(sVals.reduce((a, b) => a + b, 0) / sVals.length) : null;
    const fin  = avgS !== null ? avgS : avgL;

    return {
      subject: sm.name,
      kktp: 75,
      progressPct: null,
      avgLkpd: avgL,
      avgSumatif: avgS,
      sasScore: null,
      remedialUsed: false,
      finalScore: fin,
      statusKktp: fin !== null ? (fin >= 75 ? 'Tuntas' : 'Belum Tuntas') : 'Proses'
    };
  });

  const stuRef = lkpdAll[0] || sumAll[0] || {};
  return {
    student: {
      nisn: idTarget,
      nama: nama || stuRef.nama || idTarget,
      kelas: kelas || stuRef.kelas || '',
      rombel: stuRef.rombel || kelas || ''
    },
    subjects: subjectsOut,
    tpRecords: tpRecords,
    lkpdHistory: lkpdAll,
    sumatifHistory: sumAll,
    reflections: [],
    overallProgressPct: null
  };
}

function drawRaporContent(host, rapor) {
  const st       = rapor.student || {};
  const subjects = rapor.subjects || [];
  const tps      = rapor.tpRecords || [];
  const lkpdHist = rapor.lkpdHistory || [];
  const sumHist  = rapor.sumatifHistory || [];
  const refs     = rapor.reflections || [];
  const canWrite = isStaffWriter();

  const sumScores  = subjects.map(s => parseScoreNum(s.finalScore !== undefined ? s.finalScore : s.avgSumatif)).filter(v => v !== null);
  const lkpdScores = subjects.map(s => parseScoreNum(s.avgLkpd)).filter(v => v !== null);
  const avgSum     = sumScores.length ? Math.round((sumScores.reduce((a, b) => a + b, 0) / sumScores.length) * 10) / 10 : null;
  const avgLkpd    = lkpdScores.length ? Math.round((lkpdScores.reduce((a, b) => a + b, 0) / lkpdScores.length) * 10) / 10 : null;
  const tuntasCnt  = subjects.filter(s => String(s.statusKktp || '').trim() === 'Tuntas').length;
  const assessed   = subjects.filter(s => parseScoreNum(s.finalScore) !== null).length;

  const subjRowsHtml = subjects.map((s, i) => {
    const fin   = parseScoreNum(s.finalScore !== undefined ? s.finalScore : s.avgSumatif);
    const kk    = Number(s.kktp) || 75;
    const label = s.statusKktp || (fin !== null ? (fin >= kk ? 'Tuntas' : 'Belum Tuntas') : 'Proses');
    const cls   = label === 'Tuntas' ? 'badge-success' : (label === 'Belum Tuntas' ? 'badge-danger' : 'badge-neutral');
    const meta  = getSubjectMeta(s.subject);

    return (
      '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td><strong>' + escapeHtml((meta.icon || '📘') + ' ' + s.subject) + '</strong></td>' +
        '<td class="text-center">' + (s.progressPct !== null && s.progressPct !== undefined ? (s.progressPct + '%') : '-') + '</td>' +
        '<td class="text-center">' + (s.avgLkpd !== null && s.avgLkpd !== undefined && s.avgLkpd !== '' ? s.avgLkpd : '-') + '</td>' +
        '<td class="text-center">' + (s.avgSumatif !== null && s.avgSumatif !== undefined && s.avgSumatif !== '' ? s.avgSumatif : '-') + (s.remedialUsed ? '<span class="score-rem-tag">REM</span>' : '') + '</td>' +
        '<td class="text-center">' + (s.sasScore !== null && s.sasScore !== undefined && s.sasScore !== '' ? s.sasScore : '-') + '</td>' +
        '<td class="text-center fw-700 ' + (label === 'Tuntas' ? 'score-pass' : (label === 'Belum Tuntas' ? 'score-fail' : '')) + '">' + (fin !== null ? fin : '-') + '</td>' +
        '<td><span class="badge ' + cls + '">' + escapeHtml(label) + '</span></td>' +
        '<td class="text-muted" style="font-size:12px;">' + escapeHtml(getScorePredicate(fin, kk)) + '</td>' +
      '</tr>'
    );
  }).join('');

  const tpRowsHtml = tps.map((t, i) => {
    const pct = Math.round(Number(t.pct || 0));
    const ok  = t.status === 'Tuntas' || pct >= 75;
    return (
      '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td>' + escapeHtml(t.subject || '-') + '</td>' +
        '<td><span class="badge badge-purple">' + escapeHtml(t.code || '-') + '</span></td>' +
        '<td>' + escapeHtml(t.label || '-') + '</td>' +
        '<td class="fw-700 ' + (ok ? 'score-pass' : 'score-fail') + '">' + pct + '%</td>' +
        '<td><span class="badge ' + (ok ? 'badge-success' : 'badge-danger') + '">' + escapeHtml(ok ? 'Tuntas' : 'Perlu Bimbingan') + '</span></td>' +
      '</tr>'
    );
  }).join('');

  const lkpdRowsHtml = lkpdHist.map((s, i) => {
    const isGraded = String(s.status || '').trim() === 'Sudah Dinilai';
    return (
      '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td>' + escapeHtml(s.subject || '-') + '</td>' +
        '<td>' + escapeHtml(s.lkpdTitle || s.lkpdId || '-') + '</td>' +
        '<td class="fw-700">' + escapeHtml(formatScoreDisplay(s.grade)) + '</td>' +
        '<td><span class="badge ' + (isGraded ? 'badge-success' : 'badge-warning') + '">' + escapeHtml(isGraded ? 'Sudah Dinilai' : 'Menunggu Nilai') + '</span></td>' +
        '<td class="text-muted">' + escapeHtml(formatDateIndo(s.timestamp)) + '</td>' +
        (canWrite ? '<td class="text-right no-print"><button type="button" class="btn btn-outline btn-xs" data-rp-lkpd="' + i + '">Detail</button></td>' : '') +
      '</tr>'
    );
  }).join('');

  const sumRowsHtml = sumHist.map((s, i) => {
    const isGraded = String(s.status || '').trim() === 'Sudah Dinilai';
    const isTuntas = String(s.statusKktp || '').trim() === 'Tuntas';
    return (
      '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td>' + escapeHtml(s.subject || '-') + '</td>' +
        '<td>' + escapeHtml(s.examTitle || s.sumatifId || '-') + '</td>' +
        '<td class="fw-700 ' + (isGraded ? (isTuntas ? 'score-pass' : 'score-fail') : '') + '">' + (isGraded ? escapeHtml(formatScoreDisplay(s.finalScore)) : '-') + '</td>' +
        '<td><span class="badge ' + (!isGraded ? 'badge-warning' : (isTuntas ? 'badge-success' : 'badge-danger')) + '">' + (!isGraded ? 'Menunggu Validasi' : (isTuntas ? 'Tuntas' : 'Belum Tuntas')) + '</span></td>' +
        '<td class="text-muted">' + escapeHtml(formatDateIndo(s.timestamp)) + '</td>' +
        (canWrite ? '<td class="text-right no-print"><button type="button" class="btn btn-outline btn-xs" data-rp-sum="' + i + '">Detail</button></td>' : '') +
      '</tr>'
    );
  }).join('');

  const refRowsHtml = refs.map((r, i) => {
    const emList = (typeof REFLECTION_EMOJIS !== 'undefined' ? REFLECTION_EMOJIS : []);
    const em = emList.find(x => x.val === Number(r.rating)) || { emoji: '😐', label: '-' };
    return (
      '<tr>' +
        '<td>' + (i + 1) + '</td>' +
        '<td>' + escapeHtml(r.subject || '-') + '</td>' +
        '<td>' + em.emoji + ' ' + escapeHtml(em.label) + '</td>' +
        '<td style="white-space:pre-line;">' + escapeHtml(r.note || r.catatan || '-') + '</td>' +
        '<td class="text-muted">' + escapeHtml(formatDateShort(r.timestamp)) + '</td>' +
      '</tr>'
    );
  }).join('');

  const semLabel = AnalyticsState.raporSemester === 'ALL' ? 'Semua Semester' : ('Semester ' + AnalyticsState.raporSemester);
  const taLabel  = AnalyticsState.raporTa === 'ALL' ? ('TA ' + (AppState.defaultAcademicYear || '2026/2027')) : ('TA ' + AnalyticsState.raporTa);

  host.innerHTML =
    '<div class="card" style="background:linear-gradient(135deg, var(--primary-soft), var(--surface));">' +
      '<div class="section-bar">' +
        '<div>' +
          '<h3 style="font-size:19px;font-weight:800;">🎓 ' + escapeHtml(st.nama || AnalyticsState.raporNisn) + '</h3>' +
          '<p class="text-muted mt-1">NISN: <strong>' + escapeHtml(st.nisn || '-') + '</strong> &bull; Kelas: <strong>' + escapeHtml(st.rombel || st.kelas || '-') + '</strong> &bull; ' + escapeHtml(semLabel + ' • ' + taLabel) + '</p>' +
        '</div>' +
        '<div class="text-right text-muted" style="font-size:12px;">' +
          '<strong>SD Negeri 1 Sukahaji</strong><br/>NPSN: 20212211' +
        '</div>' +
      '</div>' +
    '</div>' +

    '<div class="kpi-grid">' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary-text);">🎯</div><div><div class="kpi-label">Rata-rata Nilai Akhir</div><div class="kpi-value">' + (avgSum !== null ? avgSum : '-') + '</div><div class="kpi-note">' + assessed + ' mapel bernilai</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--success-soft);color:var(--success-text);">📝</div><div><div class="kpi-label">Rata-rata LKPD</div><div class="kpi-value">' + (avgLkpd !== null ? avgLkpd : '-') + '</div><div class="kpi-note">' + lkpdHist.length + ' kiriman LKPD</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--warning-soft);color:var(--warning-text);">🏆</div><div><div class="kpi-label">Ketuntasan KKTP</div><div class="kpi-value">' + tuntasCnt + ' / ' + assessed + '</div><div class="kpi-note">Mapel tuntas</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--purple-soft);color:var(--purple-text);">📈</div><div><div class="kpi-label">Progres Modul</div><div class="kpi-value">' + (rapor.overallProgressPct !== null ? (rapor.overallProgressPct + '%') : '-') + '</div><div class="kpi-note">' + sumHist.length + ' ujian sumatif</div></div></div>' +
    '</div>' +

    '<div class="card">' +
      '<div class="card-header"><div><div class="card-title">Grafik Profil Belajar per Mata Pelajaran</div><div class="card-sub">Perbandingan rata-rata LKPD dan Nilai Akhir Sumatif siswa</div></div></div>' +
      '<div class="chart-box"><canvas id="chart-rp-profile"></canvas></div>' +
    '</div>' +

    '<div class="card">' +
      '<div class="card-header"><div><div class="card-title">Ringkasan Nilai per Mata Pelajaran</div><div class="card-sub">Rekap LKPD, Sumatif Modul, SAS, Remedial, dan status ketuntasan KKTP</div></div></div>' +
      '<div class="table-wrap"><table class="data-table">' +
        '<thead><tr><th>#</th><th>Mata Pelajaran</th><th class="text-center">Progres</th><th class="text-center">LKPD</th><th class="text-center">Sumatif Modul</th><th class="text-center">SAS</th><th class="text-center">Nilai Akhir</th><th>Status</th><th>Predikat</th></tr></thead>' +
        '<tbody>' + (subjRowsHtml || '<tr><td colspan="9" class="text-center text-muted">Belum ada data mata pelajaran.</td></tr>') + '</tbody>' +
      '</table></div>' +
    '</div>' +

    (tps.length
      ? '<div class="card">' +
          '<div class="card-header"><div><div class="card-title">Rincian Ketercapaian Tujuan Pembelajaran (TP)</div><div class="card-sub">Ringkasan capaian TP dari hasil Penilaian Sumatif V4.3</div></div></div>' +
          '<div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Mapel</th><th>Kode TP</th><th>Deskripsi</th><th>Capaian</th><th>Status</th></tr></thead><tbody>' + tpRowsHtml + '</tbody></table></div>' +
        '</div>'
      : '') +

    '<div class="card">' +
      '<div class="card-header"><div><div class="card-title">Riwayat Pengerjaan LKPD (' + lkpdHist.length + ')</div></div></div>' +
      (lkpdHist.length
        ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Mapel</th><th>Paket LKPD</th><th>Nilai</th><th>Status</th><th>Waktu</th>' + (canWrite ? '<th class="text-right no-print">Aksi</th>' : '') + '</tr></thead><tbody>' + lkpdRowsHtml + '</tbody></table></div>'
        : '<div class="text-muted">Belum ada riwayat pengerjaan LKPD.</div>') +
    '</div>' +

    '<div class="card">' +
      '<div class="card-header"><div><div class="card-title">Riwayat Penilaian Sumatif & SAS (' + sumHist.length + ')</div></div></div>' +
      (sumHist.length
        ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Mapel</th><th>Paket Sumatif</th><th>Skor</th><th>Status KKTP</th><th>Waktu</th>' + (canWrite ? '<th class="text-right no-print">Aksi</th>' : '') + '</tr></thead><tbody>' + sumRowsHtml + '</tbody></table></div>'
        : '<div class="text-muted">Belum ada riwayat penilaian sumatif.</div>') +
    '</div>' +

    (refs.length
      ? '<div class="card">' +
          '<div class="card-header"><div><div class="card-title">Catatan Refleksi Belajar Siswa (' + refs.length + ')</div></div></div>' +
          '<div class="table-wrap"><table class="data-table"><thead><tr><th>#</th><th>Mapel</th><th>Pemahaman</th><th>Catatan</th><th>Tanggal</th></tr></thead><tbody>' + refRowsHtml + '</tbody></table></div>' +
        '</div>'
      : '') +

    '<div class="print-only" style="margin-top:28px;">' +
      '<table style="width:100%;text-align:center;border-collapse:collapse;">' +
        '<tr>' +
          '<td style="width:33%;padding:8px;">Orang Tua / Wali Murid<br/><br/><br/><br/>( ...................................... )</td>' +
          '<td style="width:34%;padding:8px;">Guru / Wali Kelas<br/><br/><br/><br/>( ...................................... )</td>' +
          '<td style="width:33%;padding:8px;">Sukahaji, ' + escapeHtml(formatDateShort(new Date().toISOString())) + '<br/>Kepala SDN 1 Sukahaji<br/><br/><br/>( ...................................... )</td>' +
        '</tr>' +
      '</table>' +
    '</div>';

  host.querySelectorAll('[data-rp-lkpd]').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = lkpdHist[Number(btn.getAttribute('data-rp-lkpd'))];
      if (s && typeof openLkpdDetailModal === 'function') openLkpdDetailModal(s);
    });
  });
  host.querySelectorAll('[data-rp-sum]').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = sumHist[Number(btn.getAttribute('data-rp-sum'))];
      if (s && typeof openSumatifDetailModal === 'function') openSumatifDetailModal(s);
    });
  });

  const canvas = document.getElementById('chart-rp-profile');
  if (canvas && subjects.length && typeof Chart !== 'undefined') {
    const txtCol  = typeof getChartTextColor === 'function' ? getChartTextColor() : '#475569';
    const gridCol = typeof getChartGridColor === 'function' ? getChartGridColor() : 'rgba(148,163,184,0.25)';

    registerChart('raporProfileChart', new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: subjects.map(s => s.subject),
        datasets: [
          {
            label: 'Rata-rata LKPD',
            data: subjects.map(s => parseScoreNum(s.avgLkpd) || 0),
            backgroundColor: 'rgba(16, 185, 129, 0.78)',
            borderRadius: 6
          },
          {
            label: 'Nilai Akhir Sumatif',
            data: subjects.map(s => parseScoreNum(s.finalScore !== undefined ? s.finalScore : s.avgSumatif) || 0),
            backgroundColor: 'rgba(37, 99, 235, 0.8)',
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: txtCol, font: { weight: '600' } } } },
        scales: {
          x: { ticks: { color: txtCol }, grid: { display: false } },
          y: { beginAtZero: true, max: 100, ticks: { color: txtCol }, grid: { color: gridCol } }
        }
      }
    }));
  }
}

function exportRaporCSV() {
  const rapor = AnalyticsState.currentRapor;
  if (!rapor || !rapor.student) {
    return showToast('Pilih siswa terlebih dahulu sebelum mengekspor rapor.', 'warning');
  }
  const st = rapor.student;
  const rows = (rapor.subjects || []).map((s, i) => [
    i + 1,
    st.nisn,
    st.nama,
    st.rombel || st.kelas,
    s.subject,
    s.progressPct !== null && s.progressPct !== undefined ? s.progressPct : '-',
    s.avgLkpd !== null && s.avgLkpd !== undefined && s.avgLkpd !== '' ? s.avgLkpd : '-',
    s.avgSumatif !== null && s.avgSumatif !== undefined && s.avgSumatif !== '' ? s.avgSumatif : '-',
    s.sasScore !== null && s.sasScore !== undefined && s.sasScore !== '' ? s.sasScore : '-',
    s.finalScore !== null && s.finalScore !== undefined && s.finalScore !== '' ? s.finalScore : '-',
    s.statusKktp || '-'
  ]);

  if (!rows.length) return showToast('Belum ada nilai mata pelajaran untuk diekspor.', 'warning');
  downloadCSV(
    'Rapor_' + String(st.nama || st.nisn).replace(/\s+/g, '_') + '_' + new Date().toISOString().slice(0, 10),
    ['No', 'NISN', 'Nama Siswa', 'Kelas', 'Mata Pelajaran', 'Progres (%)', 'Rata LKPD', 'Sumatif Modul', 'SAS', 'Nilai Akhir', 'Status KKTP'],
    rows
  );
  showToast('Rapor Siswa CSV berhasil diunduh!', 'success');
}
