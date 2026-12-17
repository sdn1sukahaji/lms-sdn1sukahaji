// =========================================================================
// FILE 9/12 : js/dashboard.js
// DASBOR MULTI-PERAN, DAFTAR MATA PELAJARAN & KURIKULUM ADMIN
// LMS V6.0 — SD NEGERI 1 SUKAHAJI
// =========================================================================

// =========================================================================
// HELPER STATISTIK RINGKAS DARI DATA PORTAL
// =========================================================================
function getDashboardMetrics() {
  const lkpdSubs = AppState.lkpdSubmissions || [];
  const sumSubs  = AppState.sumatifSubmissions || [];

  // Hitung kiriman LKPD unik berdasarkan submissionId
  const lkpdUniqueMap = {};
  lkpdSubs.forEach(s => {
    const key = s.submissionId || (s.lkpdId + '_' + s.nisn + '_' + s.timestamp);
    if (!lkpdUniqueMap[key]) lkpdUniqueMap[key] = s;
  });
  const uniqueLkpd = Object.values(lkpdUniqueMap);
  const pendingLkpd = uniqueLkpd.filter(s => String(s.status || '').trim() !== 'Sudah Dinilai');
  const gradedLkpd  = uniqueLkpd.filter(s => String(s.status || '').trim() === 'Sudah Dinilai');

  const pendingSum = sumSubs.filter(s => String(s.status || '').trim() !== 'Sudah Dinilai');
  const gradedSum  = sumSubs.filter(s => String(s.status || '').trim() === 'Sudah Dinilai');

  let sumTotalScore = 0;
  let sumScoreCount = 0;
  let sumTuntas     = 0;

  gradedSum.forEach(s => {
    const sc = parseScoreNum(s.finalScore);
    if (sc !== null) {
      sumTotalScore += sc;
      sumScoreCount++;
    }
    if (String(s.statusKktp || '').trim() === 'Tuntas' || (sc !== null && sc >= 75)) {
      sumTuntas++;
    }
  });

  const avgSumatif = sumScoreCount ? Math.round(sumTotalScore / sumScoreCount) : 0;
  const tuntasPct  = gradedSum.length ? Math.round((sumTuntas / gradedSum.length) * 100) : 0;

  const totalModules = Object.values(AppState.moduleCounts || {}).reduce((acc, v) => acc + Number(v || 0), 0);

  return {
    uniqueLkpd,
    pendingLkpd,
    gradedLkpd,
    sumSubs,
    pendingSum,
    gradedSum,
    avgSumatif,
    tuntasPct,
    sumTuntas,
    totalModules
  };
}

function getSubjectStatsMap(kelasFilter) {
  const stats = {};
  (AppState.allSubjects || AppState.subjects || []).forEach(s => {
    stats[s.name.toLowerCase()] = {
      name: s.name,
      icon: s.icon || '📘',
      color: s.color || '#2563eb',
      modules: Number((AppState.moduleCounts || {})[s.name.toLowerCase()] || 0),
      katLkpd: 0,
      katSum: 0,
      subLkpd: 0,
      subSum: 0,
      sumGraded: 0,
      sumTuntas: 0,
      sumScoreSum: 0
    };
  });

  const matchKelas = (k) => !kelasFilter || kelasFilter === 'ALL' || !k || String(k) === String(kelasFilter);

  (AppState.katalogLKPD || []).forEach(k => {
    const key = String(k.subject || '').trim().toLowerCase();
    if (stats[key] && matchKelas(k.kelas)) stats[key].katLkpd++;
  });

  (AppState.katalogSumatif || []).forEach(k => {
    const key = String(k.subject || '').trim().toLowerCase();
    if (stats[key] && matchKelas(k.kelas)) stats[key].katSum++;
  });

  const lkpdSeen = {};
  (AppState.lkpdSubmissions || []).forEach(s => {
    if (!matchKelas(s.kelas)) return;
    const key = String(s.subject || '').trim().toLowerCase();
    const uid = s.submissionId || (s.lkpdId + '_' + s.nisn);
    if (stats[key] && !lkpdSeen[uid]) {
      lkpdSeen[uid] = true;
      stats[key].subLkpd++;
    }
  });

  (AppState.sumatifSubmissions || []).forEach(s => {
    if (!matchKelas(s.kelas)) return;
    const key = String(s.subject || '').trim().toLowerCase();
    if (!stats[key]) return;
    stats[key].subSum++;
    if (String(s.status || '').trim() === 'Sudah Dinilai') {
      const sc = parseScoreNum(s.finalScore);
      stats[key].sumGraded++;
      if (sc !== null) stats[key].sumScoreSum += sc;
      if (String(s.statusKktp || '').trim() === 'Tuntas' || (sc !== null && sc >= 75)) {
        stats[key].sumTuntas++;
      }
    }
  });

  Object.keys(stats).forEach(k => {
    const st = stats[k];
    st.avgScore  = st.sumGraded ? Math.round(st.sumScoreSum / st.sumGraded) : 0;
    st.tuntasPct = st.sumGraded ? Math.round((st.sumTuntas / st.sumGraded) * 100) : 0;
  });

  return stats;
}

function getChartTextColor() {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? '#cbd5e1' : '#475569';
}

function getChartGridColor() {
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'rgba(148,163,184,0.14)' : 'rgba(148,163,184,0.25)';
}

// =========================================================================
// 1. VIEW DASBOR MULTI-PERAN
// =========================================================================
function renderDashboardView() {
  const container = document.getElementById('view-dashboard');
  if (!container || !AppState.user) return;

  destroyChart('dashSubjectPerf');

  if (AppState.user.role === 'Siswa') {
    renderStudentDashboard(container);
  } else {
    renderStaffDashboard(container);
  }
}

// --- A. DASBOR SISWA ---
function renderStudentDashboard(container) {
  const u       = AppState.user;
  const m       = getDashboardMetrics();
  const subs    = AppState.subjects || [];
  const stats   = getSubjectStatsMap(u.kelas || '');

  // Gabungkan aktivitas kiriman terbaru siswa
  const recent = [];
  m.uniqueLkpd.forEach(s => {
    recent.push({
      ts: s.timestamp,
      type: 'LKPD',
      badge: 'badge-success',
      subject: s.subject,
      title: s.lkpdTitle || s.lkpdId,
      score: s.grade !== undefined && s.grade !== '' ? s.grade : '-',
      status: s.status || 'Menunggu Nilai',
      passed: null
    });
  });
  m.sumSubs.forEach(s => {
    const sc = parseScoreNum(s.finalScore);
    recent.push({
      ts: s.timestamp,
      type: 'SUMATIF',
      badge: 'badge-warning',
      subject: s.subject,
      title: s.examTitle || s.sumatifId,
      score: s.status === 'Sudah Dinilai' ? s.finalScore : 'Menunggu',
      status: s.status === 'Sudah Dinilai' ? (s.statusKktp || 'Dinilai') : 'Menunggu Validasi',
      passed: s.status === 'Sudah Dinilai' ? (s.statusKktp === 'Tuntas' || (sc !== null && sc >= 75)) : null
    });
  });
  recent.sort((a, b) => new Date(b.ts) - new Date(a.ts));

  const subjectCardsHtml = subs.length
    ? subs.map(s => {
        const st = stats[s.name.toLowerCase()] || {};
        return (
          '<div class="subject-card" data-open-subject="' + escapeAttr(s.name) + '">' +
            '<div class="subject-card-top">' +
              '<div class="subject-icon-box" style="background:' + escapeAttr(s.bg || '#dbeafe') + ';color:' + escapeAttr(s.color || '#2563eb') + ';">' +
                escapeHtml(s.icon || '📘') +
              '</div>' +
              '<div>' +
                '<div class="fw-700" style="font-size:15px;">' + escapeHtml(s.name) + '</div>' +
                '<div class="text-muted" style="font-size:12px;">' + escapeHtml(u.rombel || u.kelas || '') + '</div>' +
              '</div>' +
            '</div>' +
            '<div class="subject-card-stats">' +
              '<span class="badge badge-primary">📦 ' + (st.modules || 0) + ' Modul</span>' +
              '<span class="badge badge-success">📝 ' + (st.subLkpd || 0) + ' LKPD</span>' +
              '<span class="badge badge-warning">🎯 ' + (st.subSum || 0) + ' Sumatif</span>' +
            '</div>' +
          '</div>'
        );
      }).join('')
    : '<div class="empty-state"><div class="empty-icon">📚</div><h4>Belum Ada Mata Pelajaran</h4><p>Hubungi wali kelas atau admin untuk mengatur mata pelajaran kelas Anda.</p></div>';

  const recentRowsHtml = recent.slice(0, 8).map(r => {
    const statusClass = r.passed === true ? 'badge-success' : (r.passed === false ? 'badge-danger' : 'badge-neutral');
    return (
      '<tr>' +
        '<td><span class="badge ' + r.badge + '">' + escapeHtml(r.type) + '</span></td>' +
        '<td><strong>' + escapeHtml(r.subject || '-') + '</strong></td>' +
        '<td>' + escapeHtml(r.title || '-') + '</td>' +
        '<td class="fw-700">' + escapeHtml(String(r.score)) + '</td>' +
        '<td><span class="badge ' + statusClass + '">' + escapeHtml(r.status) + '</span></td>' +
        '<td class="text-muted">' + escapeHtml(formatDateIndo(r.ts)) + '</td>' +
      '</tr>'
    );
  }).join('');

  container.innerHTML =
    '<div class="card" style="background:linear-gradient(135deg, var(--primary-soft), var(--surface));">' +
      '<div class="section-bar">' +
        '<div>' +
          '<h3 style="font-size:19px;font-weight:800;">Halo, ' + escapeHtml(u.nama || u.username) + '! 👋</h3>' +
          '<p class="text-muted mt-1">' + escapeHtml(u.rombel || u.kelas || 'Siswa') + ' &bull; NISN ' + escapeHtml(u.username || '-') + ' &bull; Semangat belajar hari ini!</p>' +
        '</div>' +
        '<div class="btn-group">' +
          '<button type="button" class="btn btn-primary btn-sm" id="dash-btn-all-subjects">📚 Buka Mata Pelajaran</button>' +
          '<button type="button" class="btn btn-outline btn-sm" id="dash-btn-my-rapor">🎓 Lihat Rapor Saya</button>' +
        '</div>' +
      '</div>' +
    '</div>' +

    '<div class="kpi-grid">' +
      '<div class="kpi-card">' +
        '<div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary-text);">📚</div>' +
        '<div><div class="kpi-label">Mata Pelajaran</div><div class="kpi-value">' + subs.length + '</div><div class="kpi-note">' + m.totalModules + ' modul tersedia</div></div>' +
      '</div>' +
      '<div class="kpi-card">' +
        '<div class="kpi-icon" style="background:var(--success-soft);color:var(--success-text);">📝</div>' +
        '<div><div class="kpi-label">LKPD Dikerjakan</div><div class="kpi-value">' + m.uniqueLkpd.length + '</div><div class="kpi-note">' + m.gradedLkpd.length + ' sudah dinilai</div></div>' +
      '</div>' +
      '<div class="kpi-card">' +
        '<div class="kpi-icon" style="background:var(--warning-soft);color:var(--warning-text);">🎯</div>' +
        '<div><div class="kpi-label">Rata-rata Sumatif</div><div class="kpi-value">' + (m.gradedSum.length ? m.avgSumatif : '-') + '</div><div class="kpi-note">' + m.sumSubs.length + ' ujian dikerjakan</div></div>' +
      '</div>' +
      '<div class="kpi-card">' +
        '<div class="kpi-icon" style="background:var(--purple-soft);color:var(--purple-text);">🏆</div>' +
        '<div><div class="kpi-label">Ketuntasan KKTP</div><div class="kpi-value">' + (m.gradedSum.length ? (m.tuntasPct + '%') : '-') + '</div><div class="kpi-note">' + m.sumTuntas + ' dari ' + m.gradedSum.length + ' tuntas</div></div>' +
      '</div>' +
    '</div>' +

    '<div class="card">' +
      '<div class="card-header">' +
        '<div><div class="card-title">Mata Pelajaran Saya</div><div class="card-sub">Klik kartu mata pelajaran untuk membuka modul, materi, LKPD, dan penilaian</div></div>' +
      '</div>' +
      '<div class="subject-grid">' + subjectCardsHtml + '</div>' +
    '</div>' +

    '<div class="card">' +
      '<div class="card-header">' +
        '<div><div class="card-title">Aktivitas & Nilai Terbaru</div><div class="card-sub">Rekaman 8 pengerjaan LKPD dan Penilaian Sumatif terakhir Anda</div></div>' +
        '<button type="button" class="btn btn-ghost btn-sm" id="dash-btn-rapor-2">Lihat Riwayat Lengkap →</button>' +
      '</div>' +
      (recent.length
        ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>Jenis</th><th>Mapel</th><th>Aktivitas</th><th>Nilai</th><th>Status</th><th>Waktu</th></tr></thead><tbody>' + recentRowsHtml + '</tbody></table></div>'
        : '<div class="empty-state"><div class="empty-icon">✨</div><h4>Belum Ada Kiriman</h4><p>Mulai pelajari modul dan kerjakan LKPD atau Sumatif dari menu Mata Pelajaran.</p></div>'
      ) +
    '</div>';

  container.querySelectorAll('[data-open-subject]').forEach(el => {
    el.addEventListener('click', () => openSubjectWorkspace(el.getAttribute('data-open-subject'), 'modul'));
  });
  const btnSub = document.getElementById('dash-btn-all-subjects');
  const btnRap = document.getElementById('dash-btn-my-rapor');
  const btnRp2 = document.getElementById('dash-btn-rapor-2');
  if (btnSub) btnSub.addEventListener('click', () => navigateTo('subjects'));
  if (btnRap) btnRap.addEventListener('click', () => navigateTo('rapor'));
  if (btnRp2) btnRp2.addEventListener('click', () => navigateTo('rapor'));
}

// --- B. DASBOR GURU, KEPALA SEKOLAH & ADMIN ---
function renderStaffDashboard(container) {
  const u       = AppState.user;
  const m       = getDashboardMetrics();
  const subs    = AppState.subjects || [];
  const pending = m.pendingLkpd.length + m.pendingSum.length;
  const stats   = getSubjectStatsMap('');

  const roleHeading = u.role === 'Kepala Sekolah'
    ? 'Dasbor Eksekutif Kepala Sekolah'
    : (u.role === 'Admin' ? 'Dasbor Administrator LMS' : 'Dasbor Pengajaran Guru');

  const roleDesc = u.role === 'Guru'
    ? ('Ruang kerja pengampu: ' + (u.penugasan || 'Guru') + ' • Kelas: ' + ((AppState.permissions.allowedClasses || []).join(', ') || '-'))
    : 'Pemantauan terpadu progres modul, ketercapaian KKTP, leger sumatif, dan audit nilai sekolah.';

  // Antrean koreksi terbaru
  const pendingList = [];
  m.pendingLkpd.forEach(s => {
    pendingList.push({
      ts: s.timestamp,
      type: 'LKPD',
      badge: 'badge-success',
      nama: s.nama,
      kelas: s.rombel || s.kelas || '-',
      subject: s.subject,
      title: s.lkpdTitle || s.lkpdId
    });
  });
  m.pendingSum.forEach(s => {
    pendingList.push({
      ts: s.timestamp,
      type: 'SUMATIF',
      badge: 'badge-warning',
      nama: s.nama,
      kelas: s.rombel || s.kelas || '-',
      subject: s.subject,
      title: s.examTitle || s.sumatifId
    });
  });
  pendingList.sort((a, b) => new Date(b.ts) - new Date(a.ts));

  const pendingRowsHtml = pendingList.slice(0, 7).map(p => (
    '<tr>' +
      '<td><span class="badge ' + p.badge + '">' + escapeHtml(p.type) + '</span></td>' +
      '<td><strong>' + escapeHtml(p.nama || '-') + '</strong><div class="text-muted" style="font-size:11.5px;">' + escapeHtml(p.kelas) + '</div></td>' +
      '<td>' + escapeHtml(p.subject || '-') + '</td>' +
      '<td>' + escapeHtml(p.title || '-') + '</td>' +
      '<td class="text-muted">' + escapeHtml(formatDateIndo(p.ts)) + '</td>' +
    '</tr>'
  )).join('');

  const subjectSummaryRows = subs.map(s => {
    const st = stats[s.name.toLowerCase()] || {};
    const tuntasBadge = st.sumGraded
      ? (st.tuntasPct >= 75 ? 'badge-success' : 'badge-warning')
      : 'badge-neutral';
    return (
      '<tr>' +
        '<td><strong>' + escapeHtml(s.icon || '📘') + ' ' + escapeHtml(s.name) + '</strong></td>' +
        '<td><span class="badge badge-primary">' + (st.modules || 0) + ' Modul</span></td>' +
        '<td>' + (st.katLkpd || 0) + ' LKPD &bull; ' + (st.katSum || 0) + ' Sumatif</td>' +
        '<td>' + (st.subLkpd || 0) + ' LKPD &bull; ' + (st.subSum || 0) + ' Sumatif</td>' +
        '<td class="fw-700">' + (st.sumGraded ? st.avgScore : '-') + '</td>' +
        '<td><span class="badge ' + tuntasBadge + '">' + (st.sumGraded ? (st.tuntasPct + '%') : 'Belum Ada') + '</span></td>' +
        '<td class="text-right"><button type="button" class="btn btn-outline btn-xs" data-open-subject="' + escapeAttr(s.name) + '">Buka Ruang →</button></td>' +
      '</tr>'
    );
  }).join('');

  container.innerHTML =
    '<div class="card" style="background:linear-gradient(135deg, var(--primary-soft), var(--surface));">' +
      '<div class="section-bar">' +
        '<div>' +
          '<h3 style="font-size:19px;font-weight:800;">' + escapeHtml(roleHeading) + '</h3>' +
          '<p class="text-muted mt-1">' + escapeHtml(roleDesc) + '</p>' +
        '</div>' +
        '<div class="btn-group">' +
          '<button type="button" class="btn btn-primary btn-sm" data-quick-nav="subjects">📚 Ruang Mapel</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-quick-nav="monitoring">✅ Monitoring' + (pending > 0 ? ' (' + pending + ')' : '') + '</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-quick-nav="leger">📋 Leger Sumatif</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-quick-nav="analytics">📊 Analitik TP</button>' +
          (u.role === 'Admin' ? '<button type="button" class="btn btn-ghost btn-sm" data-quick-nav="curriculum">⚙️ Kurikulum</button>' : '') +
        '</div>' +
      '</div>' +
    '</div>' +

    '<div class="kpi-grid">' +
      '<div class="kpi-card">' +
        '<div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary-text);">📚</div>' +
        '<div><div class="kpi-label">Mapel & Modul Aktif</div><div class="kpi-value">' + subs.length + ' <span style="font-size:14px;font-weight:600;color:var(--text-muted);">/ ' + m.totalModules + ' Modul</span></div><div class="kpi-note">' + (AppState.katalogLKPD.length + AppState.katalogSumatif.length) + ' paket di katalog</div></div>' +
      '</div>' +
      '<div class="kpi-card">' +
        '<div class="kpi-icon" style="background:' + (pending > 0 ? 'var(--danger-soft)' : 'var(--success-soft)') + ';color:' + (pending > 0 ? 'var(--danger-text)' : 'var(--success-text)') + ';">📥</div>' +
        '<div><div class="kpi-label">Antrean Koreksi</div><div class="kpi-value">' + pending + '</div><div class="kpi-note">' + m.pendingLkpd.length + ' LKPD &bull; ' + m.pendingSum.length + ' Sumatif</div></div>' +
      '</div>' +
      '<div class="kpi-card">' +
        '<div class="kpi-icon" style="background:var(--warning-soft);color:var(--warning-text);">🎯</div>' +
        '<div><div class="kpi-label">Rata-rata Sumatif</div><div class="kpi-value">' + (m.gradedSum.length ? m.avgSumatif : '-') + '</div><div class="kpi-note">Dari ' + m.gradedSum.length + ' hasil dinilai</div></div>' +
      '</div>' +
      '<div class="kpi-card">' +
        '<div class="kpi-icon" style="background:var(--success-soft);color:var(--success-text);">🏆</div>' +
        '<div><div class="kpi-label">Ketuntasan KKTP</div><div class="kpi-value">' + (m.gradedSum.length ? (m.tuntasPct + '%') : '-') + '</div><div class="kpi-note">' + m.sumTuntas + ' tuntas &bull; ' + m.uniqueLkpd.length + ' kiriman LKPD</div></div>' +
      '</div>' +
    '</div>' +

    '<div class="chart-grid">' +
      '<div class="card">' +
        '<div class="card-header">' +
          '<div><div class="card-title">Grafik Rata-rata & Ketuntasan per Mapel</div><div class="card-sub">Berdasarkan hasil Penilaian Sumatif yang telah divalidasi</div></div>' +
        '</div>' +
        '<div class="chart-box"><canvas id="chart-dash-subject-perf"></canvas></div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-header">' +
          '<div><div class="card-title">Antrean Menunggu Koreksi</div><div class="card-sub">Kiriman LKPD & Uraian Sumatif yang perlu ditindaklanjuti</div></div>' +
          '<button type="button" class="btn btn-primary btn-xs" data-quick-nav="monitoring">Buka Koreksi →</button>' +
        '</div>' +
        (pendingList.length
          ? '<div class="table-wrap"><table class="data-table"><thead><tr><th>Jenis</th><th>Siswa</th><th>Mapel</th><th>Paket</th><th>Waktu</th></tr></thead><tbody>' + pendingRowsHtml + '</tbody></table></div>'
          : '<div class="empty-state" style="padding:30px 16px;"><div class="empty-icon">🎉</div><h4>Semua Kiriman Sudah Dinilai!</h4><p>Tidak ada antrean koreksi LKPD atau Sumatif saat ini.</p></div>'
        ) +
      '</div>' +
    '</div>' +

    '<div class="card">' +
      '<div class="card-header">' +
        '<div><div class="card-title">Ringkasan Aktivitas per Mata Pelajaran</div><div class="card-sub">Akses cepat ke ruang modul, topik, dan rekap masing-masing mata pelajaran</div></div>' +
      '</div>' +
      '<div class="table-wrap"><table class="data-table"><thead><tr><th>Mata Pelajaran</th><th>Modul</th><th>Katalog</th><th>Kiriman Siswa</th><th>Rata-rata Sumatif</th><th>Ketuntasan</th><th class="text-right">Aksi</th></tr></thead><tbody>' +
        (subjectSummaryRows || '<tr><td colspan="7" class="text-center text-muted">Belum ada mata pelajaran aktif.</td></tr>') +
      '</tbody></table></div>' +
    '</div>';

  container.querySelectorAll('[data-quick-nav]').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.getAttribute('data-quick-nav')));
  });
  container.querySelectorAll('[data-open-subject]').forEach(btn => {
    btn.addEventListener('click', () => openSubjectWorkspace(btn.getAttribute('data-open-subject'), 'modul'));
  });

  // Render Chart.js Performa per Mapel
  const canvas = document.getElementById('chart-dash-subject-perf');
  if (canvas && typeof Chart !== 'undefined') {
    const labels   = subs.map(s => s.name);
    const avgVals  = subs.map(s => (stats[s.name.toLowerCase()] && stats[s.name.toLowerCase()].avgScore) || 0);
    const tuntVals = subs.map(s => (stats[s.name.toLowerCase()] && stats[s.name.toLowerCase()].tuntasPct) || 0);
    const txtCol   = getChartTextColor();
    const gridCol  = getChartGridColor();

    registerChart('dashSubjectPerf', new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: labels,
        datasets: [
          {
            label: 'Rata-rata Nilai',
            data: avgVals,
            backgroundColor: 'rgba(37, 99, 235, 0.78)',
            borderRadius: 6
          },
          {
            label: '% Tuntas KKTP',
            data: tuntVals,
            backgroundColor: 'rgba(16, 185, 129, 0.78)',
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: txtCol, font: { weight: '600' } } }
        },
        scales: {
          x: { ticks: { color: txtCol }, grid: { display: false } },
          y: { beginAtZero: true, max: 100, ticks: { color: txtCol }, grid: { color: gridCol } }
        }
      }
    }));
  }
}

// =========================================================================
// 2. VIEW DAFTAR MATA PELAJARAN
// =========================================================================
function renderSubjectsView() {
  const container = document.getElementById('view-subjects');
  if (!container || !AppState.user) return;

  const isSiswa    = isStudentRole();
  const allowedCls = isSiswa
    ? [AppState.user.kelas || 'Kelas 4']
    : (AppState.permissions.allowedClasses && AppState.permissions.allowedClasses.length
        ? AppState.permissions.allowedClasses
        : ALL_CLASSES);

  const selectedKelas = isSiswa
    ? (AppState.user.kelas || '')
    : (AppState.activeKelasFilter || 'ALL');

  const classOptions = !isSiswa
    ? '<option value="ALL"' + (selectedKelas === 'ALL' ? ' selected' : '') + '>Semua Kelas Akses</option>' +
      allowedCls.map(k => '<option value="' + escapeAttr(k) + '"' + (selectedKelas === k ? ' selected' : '') + '>' + escapeHtml(k) + '</option>').join('')
    : '<option value="' + escapeAttr(selectedKelas) + '">' + escapeHtml(selectedKelas) + '</option>';

  container.innerHTML =
    '<div class="filter-bar">' +
      '<div class="filter-item">' +
        '<label for="subj-filter-kelas">Jenjang Kelas</label>' +
        '<select id="subj-filter-kelas"' + (isSiswa ? ' disabled' : '') + '>' + classOptions + '</select>' +
      '</div>' +
      '<div class="filter-item" style="flex:2;">' +
        '<label for="subj-filter-search">Cari Mata Pelajaran</label>' +
        '<input id="subj-filter-search" type="text" placeholder="Ketik nama mata pelajaran..." />' +
      '</div>' +
      (AppState.user.role === 'Admin'
        ? '<div class="btn-group"><button type="button" class="btn btn-primary" id="btn-goto-curriculum">⚙️ Kelola Kurikulum & Mapel</button></div>'
        : '') +
    '</div>' +
    '<div id="subjects-grid-host" class="subject-grid"></div>';

  const drawGrid = () => {
    const host   = document.getElementById('subjects-grid-host');
    const klsVal = document.getElementById('subj-filter-kelas').value;
    const q      = (document.getElementById('subj-filter-search').value || '').trim().toLowerCase();

    if (!isSiswa && klsVal !== 'ALL') {
      AppState.activeKelasFilter = klsVal;
    }

    const stats = getSubjectStatsMap(klsVal === 'ALL' ? '' : klsVal);
    const list  = (AppState.subjects || []).filter(s => {
      if (q && s.name.toLowerCase().indexOf(q) === -1) return false;
      if (klsVal && klsVal !== 'ALL' && Array.isArray(s.kelasList) && s.kelasList.length) {
        return s.kelasList.includes(klsVal);
      }
      return true;
    });

    if (!list.length) {
      host.innerHTML =
        '<div class="empty-state" style="grid-column:1/-1;">' +
          '<div class="empty-icon">🔍</div>' +
          '<h4>Mata Pelajaran Tidak Ditemukan</h4>' +
          '<p>Ubah filter jenjang kelas atau kata kunci pencarian Anda.</p>' +
        '</div>';
      return;
    }

    host.innerHTML = list.map(s => {
      const st = stats[s.name.toLowerCase()] || {};
      const pengampuBadge = s.pengampuType === 'Guru Mapel' ? 'badge-purple' : 'badge-neutral';
      return (
        '<div class="subject-card" data-open-subject="' + escapeAttr(s.name) + '">' +
          '<div class="subject-card-top">' +
            '<div class="subject-icon-box" style="background:' + escapeAttr(s.bg || '#dbeafe') + ';color:' + escapeAttr(s.color || '#2563eb') + ';">' +
              escapeHtml(s.icon || '📘') +
            '</div>' +
            '<div style="min-width:0;flex:1;">' +
              '<div class="fw-700" style="font-size:15.5px;">' + escapeHtml(s.name) + '</div>' +
              '<div class="mt-1"><span class="badge ' + pengampuBadge + '">' + escapeHtml(s.pengampuType || 'Guru Kelas') + '</span></div>' +
            '</div>' +
          '</div>' +
          '<div class="text-muted" style="font-size:12px;">Jenjang: ' + escapeHtml((s.kelasList || ALL_CLASSES).join(', ')) + '</div>' +
          '<div class="subject-card-stats">' +
            '<span class="badge badge-primary">📦 ' + (st.modules || 0) + ' Modul</span>' +
            '<span class="badge badge-success">📝 ' + (st.katLkpd || 0) + ' LKPD</span>' +
            '<span class="badge badge-warning">🎯 ' + (st.katSum || 0) + ' Sumatif</span>' +
            (st.sumGraded ? '<span class="badge badge-purple">⭐ Rata-rata ' + st.avgScore + '</span>' : '') +
          '</div>' +
        '</div>'
      );
    }).join('');

    host.querySelectorAll('[data-open-subject]').forEach(card => {
      card.addEventListener('click', () => {
        const klsNow = document.getElementById('subj-filter-kelas').value;
        if (!isSiswa && klsNow && klsNow !== 'ALL') AppState.activeKelasFilter = klsNow;
        openSubjectWorkspace(card.getAttribute('data-open-subject'), 'modul');
      });
    });
  };

  document.getElementById('subj-filter-kelas').addEventListener('change', drawGrid);
  document.getElementById('subj-filter-search').addEventListener('input', drawGrid);
  const btnCur = document.getElementById('btn-goto-curriculum');
  if (btnCur) btnCur.addEventListener('click', () => navigateTo('curriculum'));

  drawGrid();
}

// =========================================================================
// 3. VIEW PENGATURAN KURIKULUM & MATA PELAJARAN (KHUSUS ADMIN)
// =========================================================================
function renderCurriculumView() {
  const container = document.getElementById('view-curriculum');
  if (!container) return;

  if (!AppState.user || AppState.user.role !== 'Admin') {
    container.innerHTML = '<div class="alert-error">Halaman ini khusus untuk Administrator LMS.</div>';
    return;
  }

  const list = AppState.allSubjects || [];

  const rowsHtml = list.map((s, idx) => {
    const isAktif = String(s.status || 'Aktif') !== 'Nonaktif';
    const kelasBadges = (s.kelasList || []).map(k => '<span class="badge badge-neutral">' + escapeHtml(k) + '</span>').join(' ');
    return (
      '<tr>' +
        '<td>' + (idx + 1) + '</td>' +
        '<td>' +
          '<div style="display:flex;align-items:center;gap:10px;">' +
            '<span style="width:34px;height:34px;border-radius:8px;display:inline-flex;align-items:center;justify-content:center;font-size:18px;background:' + escapeAttr(s.bg || '#dbeafe') + ';color:' + escapeAttr(s.color || '#2563eb') + ';">' + escapeHtml(s.icon || '📘') + '</span>' +
            '<div><strong>' + escapeHtml(s.name) + '</strong><div class="text-muted" style="font-size:11.5px;">ID: ' + escapeHtml(s.mapelId || '-') + '</div></div>' +
          '</div>' +
        '</td>' +
        '<td><span class="badge ' + (s.pengampuType === 'Guru Mapel' ? 'badge-purple' : 'badge-primary') + '">' + escapeHtml(s.pengampuType || 'Guru Kelas') + '</span></td>' +
        '<td><div style="display:flex;flex-wrap:wrap;gap:4px;">' + (kelasBadges || '-') + '</div></td>' +
        '<td><span class="badge ' + (isAktif ? 'badge-success' : 'badge-danger') + '">' + (isAktif ? 'Aktif' : 'Nonaktif') + '</span></td>' +
        '<td class="text-right">' +
          '<div class="btn-group" style="justify-content:flex-end;">' +
            '<button type="button" class="btn btn-outline btn-xs" data-edit-mapel="' + escapeAttr(s.mapelId || s.name) + '">✏️ Edit</button>' +
            '<button type="button" class="btn btn-danger-outline btn-xs" data-del-mapel="' + escapeAttr(s.mapelId || s.name) + '" data-del-name="' + escapeAttr(s.name) + '">🗑️ Arsipkan</button>' +
          '</div>' +
        '</td>' +
      '</tr>'
    );
  }).join('');

  container.innerHTML =
    '<div class="card">' +
      '<div class="card-header">' +
        '<div>' +
          '<div class="card-title">Daftar Mata Pelajaran Kurikulum Merdeka</div>' +
          '<div class="card-sub">Atur mata pelajaran aktif, jenjang kelas (Kelas 1–6), dan jenis pengampu (Guru Kelas / Guru Mapel)</div>' +
        '</div>' +
        '<button type="button" class="btn btn-primary btn-sm" id="btn-add-mapel">+ Tambah Mata Pelajaran</button>' +
      '</div>' +
      '<div class="table-wrap">' +
        '<table class="data-table">' +
          '<thead><tr><th>#</th><th>Mata Pelajaran</th><th>Jenis Pengampu</th><th>Jenjang Kelas</th><th>Status</th><th class="text-right">Aksi</th></tr></thead>' +
          '<tbody>' + (rowsHtml || '<tr><td colspan="6" class="text-center text-muted">Belum ada data mata pelajaran.</td></tr>') + '</tbody>' +
        '</table>' +
      '</div>' +
    '</div>';

  document.getElementById('btn-add-mapel').addEventListener('click', () => openSubjectFormModal(null));

  container.querySelectorAll('[data-edit-mapel]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-edit-mapel');
      const obj = list.find(x => (x.mapelId || x.name) === id);
      if (obj) openSubjectFormModal(obj);
    });
  });

  container.querySelectorAll('[data-del-mapel]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id   = btn.getAttribute('data-del-mapel');
      const name = btn.getAttribute('data-del-name');
      const conf = await openConfirmModal({
        title: 'Arsipkan Mata Pelajaran',
        message: 'Nonaktifkan mata pelajaran "' + name + '" dari daftar aktif? Data nilai lama siswa tetap tersimpan aman.',
        okText: 'Ya, Nonaktifkan',
        okClass: 'btn-danger'
      });
      if (!conf.confirmed) return;

      const res = await apiPost('deleteSubject', { mapelId: id, name: name }, { loaderText: 'Mengarsipkan mata pelajaran...' });
      if (res && res.status === 'success') {
        showToast(res.message || 'Mata pelajaran berhasil diarsipkan.', 'success');
        await loadPortalData();
        renderCurriculumView();
      } else {
        showToast((res && res.message) || 'Gagal mengarsipkan mata pelajaran.', 'error');
      }
    });
  });
}

function openSubjectFormModal(existing) {
  const isEdit    = Boolean(existing);
  const selectedK = (existing && Array.isArray(existing.kelasList) && existing.kelasList.length)
    ? existing.kelasList
    : ALL_CLASSES;

  const kelasChecks = ALL_CLASSES.map(k => (
    '<label class="checkbox-pill">' +
      '<input type="checkbox" name="mapel-kelas" value="' + escapeAttr(k) + '"' + (selectedK.includes(k) ? ' checked' : '') + ' />' +
      '<span>' + escapeHtml(k) + '</span>' +
    '</label>'
  )).join('');

  const bodyHtml =
    '<form id="form-subject-master" class="form-stack">' +
      '<div class="form-grid">' +
        '<div class="form-group">' +
          '<label for="fm-name">Nama Mata Pelajaran *</label>' +
          '<input id="fm-name" type="text" required value="' + escapeAttr(existing ? existing.name : '') + '" placeholder="Contoh: Bahasa Sunda, IPAS, Koding" />' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="fm-pengampu">Jenis Pengampu *</label>' +
          '<select id="fm-pengampu">' +
            '<option value="Guru Kelas"' + (!existing || existing.pengampuType !== 'Guru Mapel' ? ' selected' : '') + '>Guru Kelas (Wali Kelas)</option>' +
            '<option value="Guru Mapel"' + (existing && existing.pengampuType === 'Guru Mapel' ? ' selected' : '') + '>Guru Mapel (PAIBP / PJOK / Mulok)</option>' +
          '</select>' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="fm-icon">Ikon Emoji</label>' +
          '<input id="fm-icon" type="text" value="' + escapeAttr(existing ? (existing.icon || '📘') : '📘') + '" placeholder="📘" />' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="fm-color">Warna Aksen (Hex)</label>' +
          '<input id="fm-color" type="text" value="' + escapeAttr(existing ? (existing.color || '#2563eb') : '#2563eb') + '" placeholder="#2563eb" />' +
        '</div>' +
        '<div class="form-group full">' +
          '<label>Aktif pada Jenjang Kelas *</label>' +
          '<div class="checkbox-grid">' + kelasChecks + '</div>' +
        '</div>' +
      '</div>' +
    '</form>';

  const footerHtml =
    '<button type="button" class="btn btn-ghost" data-close-modal="modal-generic">Batal</button>' +
    '<button type="button" class="btn btn-primary" id="btn-save-mapel-submit">💾 Simpan Mata Pelajaran</button>';

  openModal(isEdit ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran Baru', bodyHtml, {
    size: 'modal-md',
    footerHtml: footerHtml,
    onOpen: () => {
      document.getElementById('btn-save-mapel-submit').addEventListener('click', async () => {
        const name         = document.getElementById('fm-name').value.trim();
        const pengampuType = document.getElementById('fm-pengampu').value;
        const icon         = document.getElementById('fm-icon').value.trim() || '📘';
        const color        = document.getElementById('fm-color').value.trim() || '#2563eb';
        const kelasList    = Array.from(document.querySelectorAll('input[name="mapel-kelas"]:checked')).map(c => c.value);

        if (!name) {
          showToast('Nama mata pelajaran wajib diisi.', 'warning');
          return;
        }
        if (!kelasList.length) {
          showToast('Pilih minimal satu jenjang kelas.', 'warning');
          return;
        }

        const res = await apiPost('saveSubject', {
          mapelId: existing ? existing.mapelId : '',
          name: name,
          pengampuType: pengampuType,
          icon: icon,
          color: color,
          bg: existing && existing.bg ? existing.bg : '#dbeafe',
          kelasList: kelasList,
          status: 'Aktif'
        }, { loaderText: 'Menyimpan mata pelajaran...' });

        if (res && res.status === 'success') {
          closeModal('modal-generic');
          showToast(res.message || 'Mata pelajaran berhasil disimpan!', 'success');
          await loadPortalData();
          renderCurriculumView();
        } else {
          showToast((res && res.message) || 'Gagal menyimpan mata pelajaran.', 'error');
        }
      });
    }
  });
}
