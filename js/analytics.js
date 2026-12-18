/* =========================================================================
   LMS V6.1 — REKAP UTUH MAPEL, ANALITIK SUMATIF & TP, LEGER SEKOLAH & RAPOR A4
   100% SINKRON ReportsLeger.gs & Sumatif V4.3
   ========================================================================= */

(function () {
  'use strict';

  const AnalState = {
    subject: '',
    sumatifId: 'ALL',
    kelas: 'ALL',
    legerKelas: '',
    legerSem: 'ALL',
    legerTa: 'ALL',
    raporNisn: ''
  };

  window.openAnalyticsForPackage = function (subject, sumatifId, kelas) {
    AnalState.subject = subject || '';
    AnalState.sumatifId = sumatifId || 'ALL';
    AnalState.kelas = kelas || (window.AppState.subjectFilter && window.AppState.subjectFilter.kelas) || 'ALL';
    return window.navigateTo('analytics');
  };

  function getAllowedClasses() {
    const permCls = (window.AppState.permissions && window.AppState.permissions.allowedClasses) || [];
    return permCls.length ? permCls.map(window.normalizeKelas) : window.LMS_CONFIG.CLASSES;
  }

  function getSubjectNames() {
    return (window.AppState.subjects || [])
      .map(s => typeof s === 'string' ? s : String(s.name || s.nama || s.subject || '').trim())
      .filter(Boolean);
  }

  /* =========================================================================
     1. TAB REKAP UTUH MAPEL (DIPANGGIL DARI RUANG MAPEL js/modules.js)
     ========================================================================= */
  window.renderSubjectMasteryTab = async function (target, workspace) {
    if (!target || !workspace) return;
    target.innerHTML = `<div class="card text-center text-muted" style="padding:32px;">Menyusun rekap nilai utuh &amp; ketercapaian TP...</div>`;

    try {
      const rep = await window.apiPost('getSubjectMasteryReport', {
        subject: workspace.subject,
        kelas: workspace.kelas,
        semester: window.AppState.subjectFilter.semester,
        tahunAjaran: window.AppState.subjectFilter.tahunAjaran
      }, { silent: false });

      const sum  = rep.summary || {};
      const cols = rep.columns || [];
      const rows = rep.studentRows || [];
      const tps  = rep.tpMasteryChart || [];

      target.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary);">${window.icon('users', 20)}</div>
            <div><div class="kpi-label">Siswa Dinilai</div><div class="kpi-value">${sum.gradedStudents || 0}/${sum.totalStudents || 0}</div><div class="kpi-note">${window.esc(rep.kelas)}</div></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--info-soft);color:var(--info);">${window.icon('chart', 20)}</div>
            <div><div class="kpi-label">Rata-rata Kelas</div><div class="kpi-value">${sum.classAvg || 0}</div><div class="kpi-note">Nilai akhir efektif</div></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--success-soft);color:var(--success);">${window.icon('checkCircle', 20)}</div>
            <div><div class="kpi-label">Ketuntasan Kelas</div><div class="kpi-value">${sum.tuntasPct || 0}%</div><div class="kpi-note">${sum.tuntasCount || 0} siswa tuntas</div></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--purple-soft);color:var(--purple);">${window.icon('target', 20)}</div>
            <div><div class="kpi-label">Cakupan TP Terukur</div><div class="kpi-value">${tps.length}</div><div class="kpi-note">${cols.length} kolom asesmen</div></div>
          </div>
        </div>

        <div class="chart-grid">
          <div class="card">
            <div class="card-header"><div><h3 class="card-title">Rata-rata Nilai per Modul &amp; SAS</h3><p class="card-sub">Nilai efektif setelah kebijakan remedial</p></div></div>
            <div class="chart-box"><canvas id="chart-sub-cols"></canvas></div>
          </div>
          <div class="card">
            <div class="card-header"><div><h3 class="card-title">Ketercapaian Tujuan Pembelajaran (TP)</h3><p class="card-sub">Persentase skor rata-rata tiap kode TP</p></div></div>
            <div class="chart-box"><canvas id="chart-sub-tp"></canvas></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div><h3 class="card-title">Matriks Nilai Utuh — ${window.esc(rep.subject)} (${window.esc(rep.kelas)})</h3><p class="card-sub">Tanda [R] menandakan nilai sudah melewati penyesuaian remedial</p></div>
            <button type="button" class="btn btn-outline btn-xs" id="btn-export-mastery">${window.icon('download', 14)} Ekspor CSV</button>
          </div>
          ${!rows.length ? `<div class="text-muted text-center" style="padding:24px;">Belum ada data siswa.</div>` : `
            <div class="table-wrap">
              <table class="data-table leger-table">
                <thead>
                  <tr>
                    <th class="sticky-col">Siswa</th>
                    <th>LKPD</th>
                    ${cols.map(c => `<th title="${window.esc(c.label)}">${window.esc(c.shortLabel)}<div style="font-size:10px;font-weight:600;color:var(--text-soft);">KKTP ${c.kktp}</div></th>`).join('')}
                    <th>Nilai Akhir</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${rows.map(r => `
                    <tr>
                      <td class="sticky-col">
                        <button type="button" class="btn-link" onclick="window.navigateTo('rapor', { nisn: '${window.esc(r.nisn)}' })">${window.esc(r.nama)}</button>
                        <div class="text-soft" style="font-size:11px;">${window.esc(r.nisn)}</div>
                      </td>
                      <td>${r.lkpdDone} selesai</td>
                      ${cols.map(c => {
                        const sc = (r.scores && r.scores[c.colId]) || {};
                        if (sc.effective === null || sc.effective === undefined) {
                          return `<td class="text-soft">${sc.pending ? 'Menunggu' : '-'}</td>`;
                        }
                        const cls = sc.passed ? 'score-pass' : 'score-fail';
                        const remTag = sc.remedial !== null && sc.remedial !== undefined ? `<span class="score-rem-tag" title="Awal: ${sc.original}, Remedial: ${sc.remedial}">R</span>` : '';
                        return `<td class="${cls}">${sc.effective}${remTag}</td>`;
                      }).join('')}
                      <td><strong>${r.nilaiAkhir !== null ? r.nilaiAkhir : '-'}</strong></td>
                      <td><span class="badge ${r.status === 'Tuntas' ? 'badge-success' : (r.status === 'Perlu Bimbingan' ? 'badge-danger' : 'badge-neutral')}">${window.esc(r.status)}</span></td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>`}
        </div>
      `;

      // Gambar grafik
      if (typeof window.Chart === 'function') {
        const colChart = rep.columnChart || [];
        const c1 = document.getElementById('chart-sub-cols');
        if (c1) {
          window.registerChart('subCols', new window.Chart(c1, {
            type: 'bar',
            data: {
              labels: colChart.length ? colChart.map(x => x.label) : ['Belum ada asesmen'],
              datasets: [{
                label: 'Rata-rata Nilai',
                data: colChart.length ? colChart.map(x => x.avgScore) : [0],
                backgroundColor: '#4f46e5',
                borderRadius: 6
              }]
            },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 100 } } }
          }));
        }

        const c2 = document.getElementById('chart-sub-tp');
        if (c2) {
          window.registerChart('subTp', new window.Chart(c2, {
            type: 'bar',
            data: {
              labels: tps.length ? tps.map(x => x.code) : ['Belum ada TP'],
              datasets: [{
                label: 'Penguasaan (%)',
                data: tps.length ? tps.map(x => x.avgPct) : [0],
                backgroundColor: tps.map(x => x.avgPct >= 75 ? '#059669' : '#d97706'),
                borderRadius: 6
              }]
            },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 100 } } }
          }));
        }
      }

      const btnExp = target.querySelector('#btn-export-mastery');
      if (btnExp) {
        btnExp.onclick = () => {
          const headers = ['NISN', 'Nama', 'Kelas', 'LKPD Selesai', ...cols.map(c => c.shortLabel), 'Nilai Akhir', 'Status'];
          const csvRows = rows.map(r => [
            r.nisn, r.nama, r.kelas, r.lkpdDone,
            ...cols.map(c => (r.scores && r.scores[c.colId] && r.scores[c.colId].effective !== null) ? r.scores[c.colId].effective : ''),
            r.nilaiAkhir ?? '', r.status
          ]);
          window.exportCsv(`Rekap_${rep.subject}_${rep.kelas}.csv`, headers, csvRows);
        };
      }
    } catch (err) {
      target.innerHTML = `<div class="alert-error">Gagal memuat rekap mapel: ${window.esc(err.message)}</div>`;
    }
  };

  /* =========================================================================
     2. HALAMAN ANALITIK SUMATIF, PENGUASAAN TP & ANALISIS BUTIR SOAL
     ========================================================================= */
  window.renderAnalyticsView = async function () {
    const container = document.getElementById('view-analytics');
    if (!container) return;

    const subjects = getSubjectNames();
    const classes  = getAllowedClasses();
    if (!AnalState.subject && subjects.length) AnalState.subject = subjects[0];

    const sumCatalog = (window.AppState.sumatifCatalog || []).filter(c => {
      const s = String(c.subject || c.mapel || '').trim();
      return !AnalState.subject || s.toLowerCase() === AnalState.subject.toLowerCase();
    });

    container.innerHTML = `
      <div class="filter-bar">
        <div class="filter-item">
          <label>Mata Pelajaran</label>
          <select id="an-subj">
            ${subjects.map(s => `<option value="${window.esc(s)}" ${s === AnalState.subject ? 'selected' : ''}>${window.esc(s)}</option>`).join('')}
          </select>
        </div>
        <div class="filter-item">
          <label>Paket Sumatif</label>
          <select id="an-pkg">
            <option value="ALL">Semua Paket Sumatif</option>
            ${sumCatalog.map(c => {
              const id = String(c.sumatifId || c.id || '').trim();
              const tt = String(c.title || c.judul || id).trim();
              return `<option value="${window.esc(id)}" ${AnalState.sumatifId === id ? 'selected' : ''}>${window.esc(tt)}</option>`;
            }).join('')}
          </select>
        </div>
        <div class="filter-item" style="max-width:160px;">
          <label>Kelas</label>
          <select id="an-kls">
            <option value="ALL">Semua Kelas</option>
            ${classes.map(c => `<option value="${window.esc(c)}" ${AnalState.kelas === c ? 'selected' : ''}>${window.esc(c)}</option>`).join('')}
          </select>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="an-btn-load">${window.icon('chart', 15)} Analisis</button>
      </div>
      <div id="an-result"></div>
    `;

    container.querySelector('#an-subj').addEventListener('change', (e) => {
      AnalState.subject = e.target.value;
      AnalState.sumatifId = 'ALL';
      window.renderAnalyticsView();
    });
    container.querySelector('#an-pkg').addEventListener('change', (e) => { AnalState.sumatifId = e.target.value; loadAnalyticsData(); });
    container.querySelector('#an-kls').addEventListener('change', (e) => { AnalState.kelas = e.target.value; loadAnalyticsData(); });
    container.querySelector('#an-btn-load').onclick = loadAnalyticsData;

    await loadAnalyticsData();
  };

  async function loadAnalyticsData() {
    const out = document.getElementById('an-result');
    if (!out || !AnalState.subject) return;

    try {
      const res = await window.apiPost('getSumatifAnalytics', {
        subject: AnalState.subject,
        sumatifId: AnalState.sumatifId === 'ALL' ? '' : AnalState.sumatifId,
        kelas: AnalState.kelas === 'ALL' ? '' : AnalState.kelas
      }, { loadingText: 'Menganalisis data sumatif & butir soal...' });

      // Ambil baris kiriman dari respons analitik (dukung berbagai bentuk respons backend)
      const rows = res.submissions || res.records || res.rows || res.data || [];
      const tpList = normalizeTpAnalytics(res, rows);
      const itemList = normalizeItemAnalytics(res, rows);

      const graded = rows.filter(r => (r.status === 'Sudah Dinilai' || r.gradeStatus === 'Sudah Dinilai' || r.finalScore !== undefined));
      const scores = graded.map(r => Number(r.finalScore)).filter(n => !Number.isNaN(n));
      const avg = res.summary?.avgScore ?? (scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0);
      const maxS = scores.length ? Math.max(...scores) : 0;
      const minS = scores.length ? Math.min(...scores) : 0;
      const tuntas = graded.filter(r => r.statusKktp === 'Tuntas' || Number(r.finalScore) >= 75).length;
      const tuntasPct = res.summary?.tuntasPct ?? (graded.length ? Math.round((tuntas / graded.length) * 100) : 0);
      const remedialStudents = graded.filter(r => r.statusKktp === 'Perlu Bimbingan' || Number(r.finalScore) < 75);

      out.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary);">${window.icon('users', 20)}</div>
            <div><div class="kpi-label">Peserta Dinilai</div><div class="kpi-value">${graded.length}</div><div class="kpi-note">${window.esc(AnalState.subject)}</div></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--info-soft);color:var(--info);">${window.icon('chart', 20)}</div>
            <div><div class="kpi-label">Rata-rata Skor</div><div class="kpi-value">${avg}</div><div class="kpi-note">Tertinggi ${maxS} &bull; Terendah ${minS}</div></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--success-soft);color:var(--success);">${window.icon('checkCircle', 20)}</div>
            <div><div class="kpi-label">Tuntas KKTP</div><div class="kpi-value">${tuntasPct}%</div><div class="kpi-note">${tuntas} siswa tuntas</div></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--danger-soft);color:var(--danger);">${window.icon('refresh', 20)}</div>
            <div><div class="kpi-label">Perlu Remedial</div><div class="kpi-value">${remedialStudents.length}</div><div class="kpi-note">Di bawah batas KKTP</div></div>
          </div>
        </div>

        <div class="chart-grid">
          <div class="card">
            <div class="card-header"><div><h3 class="card-title">Penguasaan per Tujuan Pembelajaran (TP)</h3><p class="card-sub">Berdasarkan rincian <code>tpSummaryJson</code> Sumatif V4.3</p></div></div>
            <div class="chart-box"><canvas id="chart-an-tp"></canvas></div>
          </div>
          <div class="card">
            <div class="card-header"><div><h3 class="card-title">Analisis Tingkat Penguasaan Butir Soal</h3><p class="card-sub">Persentase keberhasilan siswa per nomor soal</p></div></div>
            <div class="chart-box"><canvas id="chart-an-item"></canvas></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div><h3 class="card-title">Rincian Tujuan Pembelajaran &amp; Rekomendasi Tindak Lanjut</h3><p class="card-sub">TP dengan penguasaan &lt; 75% direkomendasikan untuk penguatan ulang</p></div>
          </div>
          ${!tpList.length ? `<div class="text-muted text-center" style="padding:20px;">Belum ada data TP pada filter ini.</div>` : `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Kode TP</th><th>Deskripsi TP</th><th>Rata-rata (%)</th><th>Status</th><th>Rekomendasi</th></tr></thead>
                <tbody>
                  ${tpList.map(t => `
                    <tr>
                      <td><span class="badge badge-primary">${window.esc(t.code)}</span></td>
                      <td>${window.esc(t.title)}</td>
                      <td><strong>${t.pct}%</strong></td>
                      <td><span class="badge ${t.pct >= 75 ? 'badge-success' : 'badge-danger'}">${t.pct >= 75 ? 'Tuntas' : 'Perlu Penguatan'}</span></td>
                      <td class="text-muted">${t.pct >= 75 ? 'Lanjutkan pengayaan / materi berikutnya' : 'Ulas ulang konsep & berikan latihan terbimbing'}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>`}
        </div>

        ${itemList.length ? `
          <div class="card">
            <div class="card-header"><div><h3 class="card-title">Tabel Analisis Butir Soal</h3><p class="card-sub">Indeks penguasaan &amp; kategori tingkat kesukaran</p></div></div>
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>No. Soal</th><th>TP</th><th>Tipe</th><th>Penguasaan (%)</th><th>Kategori</th></tr></thead>
                <tbody>
                  ${itemList.map(it => {
                    const cat = it.pct >= 75 ? { lbl: 'Mudah', cls: 'badge-success' }
                      : it.pct >= 45 ? { lbl: 'Sedang', cls: 'badge-warning' }
                      : { lbl: 'Sukar', cls: 'badge-danger' };
                    return `
                      <tr>
                        <td><strong>No. ${window.esc(it.qnum)}</strong></td>
                        <td><span class="badge badge-neutral">${window.esc(it.tp || '-')}</span></td>
                        <td>${window.esc(it.type || '-')}</td>
                        <td><strong>${it.pct}%</strong></td>
                        <td><span class="badge ${cat.cls}">${cat.lbl}</span></td>
                      </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>` : ''}
      `;

      if (typeof window.Chart === 'function') {
        const cTp = document.getElementById('chart-an-tp');
        if (cTp) {
          window.registerChart('anTp', new window.Chart(cTp, {
            type: 'bar',
            data: {
              labels: tpList.length ? tpList.map(t => t.code) : ['Belum ada TP'],
              datasets: [{
                label: 'Penguasaan TP (%)',
                data: tpList.length ? tpList.map(t => t.pct) : [0],
                backgroundColor: tpList.map(t => t.pct >= 75 ? '#059669' : '#dc2626'),
                borderRadius: 6
              }]
            },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 100 } } }
          }));
        }

        const cIt = document.getElementById('chart-an-item');
        if (cIt) {
          window.registerChart('anItem', new window.Chart(cIt, {
            type: 'bar',
            data: {
              labels: itemList.length ? itemList.map(x => 'No.' + x.qnum) : ['Belum ada butir'],
              datasets: [{
                label: 'Benar / Penguasaan (%)',
                data: itemList.length ? itemList.map(x => x.pct) : [0],
                backgroundColor: '#4f46e5',
                borderRadius: 5
              }]
            },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 100 } } }
          }));
        }
      }
    } catch (err) {
      out.innerHTML = `<div class="alert-error">Gagal memuat analitik: ${window.esc(err.message)}</div>`;
    }
  }

  function normalizeTpAnalytics(res, rows) {
    const direct = res.tpAnalytics || res.tpSummary || res.tpMastery || [];
    if (Array.isArray(direct) && direct.length) {
      return direct.map(t => ({
        code: String(t.code || t.tp || '-'),
        title: String(t.title || t.deskripsi || t.label || t.code || '-'),
        pct: Math.round(Number(t.avgPct ?? t.pct ?? 0))
      }));
    }
    const agg = {};
    rows.forEach(r => {
      const tpObj = window.parseJsonSafe(r.tpSummaryJson || r.tpSummary, {});
      Object.keys(tpObj || {}).forEach(k => {
        const t = tpObj[k];
        if (!t) return;
        const code = String(t.code || k);
        if (!agg[code]) agg[code] = { code, title: String(t.title || t.label || code), earned: 0, max: 0 };
        agg[code].earned += Number(t.earned || 0);
        agg[code].max    += Number(t.max || 0);
      });
    });
    return Object.values(agg).map(g => ({
      code: g.code,
      title: g.title,
      pct: g.max > 0 ? Math.round((g.earned / g.max) * 100) : 0
    })).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
  }

  function normalizeItemAnalytics(res, rows) {
    const direct = res.itemAnalytics || res.itemAnalysis || [];
    if (Array.isArray(direct) && direct.length) {
      return direct.map(x => ({
        qnum: x.qnum || x.no || x.number || '-',
        tp: x.tp || '-',
        type: x.type || '-',
        pct: Math.round(Number(x.avgPct ?? x.pct ?? (Number(x.ratio || 0) * 100)))
      }));
    }
    const agg = {};
    rows.forEach(r => {
      const arr = window.parseJsonSafe(r.itemScoresJson || r.itemScores, []);
      (Array.isArray(arr) ? arr : []).forEach(it => {
        const q = String(it.qnum || '');
        if (!q) return;
        if (!agg[q]) agg[q] = { qnum: q, tp: it.tp || '-', type: it.type || '-', earned: 0, max: 0 };
        agg[q].earned += Number(it.earned || 0);
        agg[q].max    += Number(it.max || 0);
      });
    });
    return Object.values(agg).map(g => ({
      qnum: g.qnum,
      tp: g.tp,
      type: g.type,
      pct: g.max > 0 ? Math.round((g.earned / g.max) * 100) : 0
    })).sort((a, b) => Number(a.qnum) - Number(b.qnum));
  }

  /* =========================================================================
     3. HALAMAN LEGER NILAI SUMATIF SEKOLAH (getSchoolSumatifLeger)
     ========================================================================= */
  window.renderLegerView = async function () {
    const container = document.getElementById('view-leger');
    if (!container) return;

    const classes = getAllowedClasses();
    if (!AnalState.legerKelas || !classes.includes(AnalState.legerKelas)) {
      AnalState.legerKelas = classes[0] || 'Kelas 4';
    }

    container.innerHTML = `
      <div class="filter-bar no-print">
        <div class="filter-item" style="max-width:170px;">
          <label>Kelas</label>
          <select id="lg-kls">
            ${classes.map(c => `<option value="${window.esc(c)}" ${c === AnalState.legerKelas ? 'selected' : ''}>${window.esc(c)}</option>`).join('')}
          </select>
        </div>
        <div class="filter-item" style="max-width:170px;">
          <label>Semester</label>
          <select id="lg-sem">
            <option value="ALL" ${AnalState.legerSem === 'ALL' ? 'selected' : ''}>Semua Semester</option>
            ${window.LMS_CONFIG.SEMESTERS.map(s => `<option value="${s}" ${AnalState.legerSem === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="filter-item" style="max-width:170px;">
          <label>Tahun Ajaran</label>
          <select id="lg-ta">
            <option value="ALL" ${AnalState.legerTa === 'ALL' ? 'selected' : ''}>Semua Tahun</option>
            <option value="2025/2026" ${AnalState.legerTa === '2025/2026' ? 'selected' : ''}>2025/2026</option>
            <option value="2026/2027" ${AnalState.legerTa === '2026/2027' ? 'selected' : ''}>2026/2027</option>
          </select>
        </div>
        <div class="btn-group">
          <button type="button" class="btn btn-primary btn-sm" id="lg-reload">${window.icon('refresh', 14)} Muat Leger</button>
          <button type="button" class="btn btn-outline btn-sm" id="lg-csv">${window.icon('download', 14)} CSV</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="window.print()">${window.icon('printer', 14)} Cetak</button>
        </div>
      </div>
      <div id="lg-body"></div>
    `;

    container.querySelector('#lg-kls').onchange = (e) => { AnalState.legerKelas = e.target.value; loadLegerData(); };
    container.querySelector('#lg-sem').onchange = (e) => { AnalState.legerSem = e.target.value; loadLegerData(); };
    container.querySelector('#lg-ta').onchange  = (e) => { AnalState.legerTa = e.target.value; loadLegerData(); };
    container.querySelector('#lg-reload').onclick = loadLegerData;
    container.querySelector('#lg-csv').onclick = exportCurrentLegerCsv;

    await loadLegerData();
  };

  async function loadLegerData() {
    const out = document.getElementById('lg-body');
    if (!out) return;

    try {
      const res = await window.apiPost('getSchoolSumatifLeger', {
        kelas: AnalState.legerKelas,
        semester: AnalState.legerSem,
        tahunAjaran: AnalState.legerTa
      }, { loadingText: `Menyusun leger ${AnalState.legerKelas}...` });

      window.AppState.legerCache = res;
      const subs = res.subjects || [];
      const sumSub = res.subjectSummary || [];
      const rows = res.rows || [];

      out.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div><h3 class="card-title">Rata-rata Nilai Lintas Mata Pelajaran — ${window.esc(res.kelas)}</h3><p class="card-sub">Perbandingan capaian sumatif tiap mapel</p></div>
          </div>
          <div class="chart-box" style="height:240px;"><canvas id="chart-leger-subj"></canvas></div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Leger Nilai Sumatif — ${window.esc(res.kelas)}</h3>
              <p class="card-sub">${rows.length} siswa &bull; Klik nama siswa untuk membuka Rapor Terpadu</p>
            </div>
          </div>
          ${!rows.length ? `<div class="text-muted text-center" style="padding:24px;">Belum ada data leger untuk kelas ini.</div>` : `
            <div class="table-wrap">
              <table class="data-table leger-table">
                <thead>
                  <tr>
                    <th class="sticky-col">Nama Siswa</th>
                    ${subs.map(s => `<th>${window.esc(s.name)}</th>`).join('')}
                    <th>Rata-rata</th>
                    <th>Mapel Tuntas</th>
                  </tr>
                </thead>
                <tbody>
                  ${rows.map(r => `
                    <tr>
                      <td class="sticky-col">
                        <button type="button" class="btn-link" onclick="window.navigateTo('rapor', { nisn: '${window.esc(r.nisn)}' })">${window.esc(r.nama)}</button>
                        <div class="text-soft" style="font-size:11px;">${window.esc(r.nisn)}</div>
                      </td>
                      ${subs.map(s => {
                        const cell = (r.perSubject && r.perSubject[s.name]) || {};
                        if (cell.finalScore === null || cell.finalScore === undefined) return `<td class="text-soft">-</td>`;
                        const cls = cell.passed ? 'score-pass' : 'score-fail';
                        const rem = cell.remedialCount > 0 ? `<span class="score-rem-tag">R</span>` : '';
                        return `<td class="${cls}">${cell.finalScore}${rem}</td>`;
                      }).join('')}
                      <td><strong>${r.rataRata !== null ? r.rataRata : '-'}</strong></td>
                      <td><span class="badge badge-primary">${r.tuntasMapel}/${r.jumlahMapelDinilai}</span></td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>`}
        </div>
      `;

      if (typeof window.Chart === 'function') {
        const ctx = document.getElementById('chart-leger-subj');
        if (ctx) {
          window.registerChart('legerSubj', new window.Chart(ctx, {
            type: 'bar',
            data: {
              labels: sumSub.length ? sumSub.map(s => s.name) : ['Belum ada mapel'],
              datasets: [{
                label: 'Rata-rata Kelas',
                data: sumSub.length ? sumSub.map(s => s.avgScore) : [0],
                backgroundColor: sumSub.map((s, i) => s.color || window.getSubjectColor(s.name, i)),
                borderRadius: 6
              }]
            },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 100 } } }
          }));
        }
      }
    } catch (err) {
      out.innerHTML = `<div class="alert-error">Gagal memuat leger: ${window.esc(err.message)}</div>`;
    }
  }

  function exportCurrentLegerCsv() {
    const res = window.AppState.legerCache;
    if (!res || !(res.rows || []).length) return window.toast('Belum ada data leger untuk diekspor.', 'warning');
    const subs = res.subjects || [];
    const headers = ['NISN', 'Nama Siswa', 'Kelas', ...subs.map(s => s.name), 'Rata-rata', 'Mapel Tuntas'];
    const rows = res.rows.map(r => [
      r.nisn, r.nama, r.kelas,
      ...subs.map(s => (r.perSubject && r.perSubject[s.name] && r.perSubject[s.name].finalScore !== null) ? r.perSubject[s.name].finalScore : ''),
      r.rataRata ?? '', `${r.tuntasMapel}/${r.jumlahMapelDinilai}`
    ]);
    window.exportCsv(`Leger_Sumatif_${res.kelas}.csv`, headers, rows);
  }

  /* =========================================================================
     4. HALAMAN RAPOR & PROGRES TERPADU SISWA (getStudentFullReport)
     ========================================================================= */
  window.renderRaporView = async function (preselectedNisn) {
    const container = document.getElementById('view-rapor');
    if (!container) return;

    const isStudent = window.getUserRole() === 'Siswa';
    let targetNisn  = isStudent ? window.getUserId() : (preselectedNisn || AnalState.raporNisn || '');

    // Kumpulkan daftar siswa untuk pemilih (mode Guru/Admin/Kepsek)
    const studentMap = {};
    (window.AppState.sumatifSubmissions || []).forEach(x => { if (x.nisn) studentMap[x.nisn] = { nisn: x.nisn, nama: x.nama, kelas: x.kelas }; });
    (window.AppState.lkpdSubmissions || []).forEach(x => { if (x.nisn && !studentMap[x.nisn]) studentMap[x.nisn] = { nisn: x.nisn, nama: x.nama, kelas: x.kelas }; });
    if (window.AppState.legerCache && window.AppState.legerCache.rows) {
      window.AppState.legerCache.rows.forEach(x => { if (x.nisn) studentMap[x.nisn] = { nisn: x.nisn, nama: x.nama, kelas: x.kelas }; });
    }
    const studentList = Object.values(studentMap).sort((a, b) => String(a.nama).localeCompare(String(b.nama)));
    if (!targetNisn && studentList.length) targetNisn = studentList[0].nisn;
    AnalState.raporNisn = targetNisn;

    container.innerHTML = `
      <div class="filter-bar no-print">
        ${!isStudent ? `
          <div class="filter-item">
            <label>Pilih Siswa</label>
            <select id="rp-select-nisn">
              ${studentList.map(s => `<option value="${window.esc(s.nisn)}" ${s.nisn === targetNisn ? 'selected' : ''}>${window.esc(s.nama)} (${window.esc(s.nisn)}) ${s.kelas ? '• ' + window.esc(s.kelas) : ''}</option>`).join('') || '<option value="">Masukkan NISN di kanan</option>'}
            </select>
          </div>
          <div class="filter-item" style="max-width:210px;">
            <label>Atau Cari NISN Langsung</label>
            <input id="rp-manual-nisn" type="text" value="${window.esc(targetNisn)}" placeholder="NISN siswa..." />
          </div>` : ''}
        <div class="btn-group">
          <button type="button" class="btn btn-primary btn-sm" id="rp-btn-load">${window.icon('file', 14)} Muat Rapor</button>
          <button type="button" class="btn btn-outline btn-sm" onclick="window.print()">${window.icon('printer', 14)} Cetak Rapor A4</button>
        </div>
      </div>
      <div id="rp-body"></div>
    `;

    const sel = container.querySelector('#rp-select-nisn');
    const inp = container.querySelector('#rp-manual-nisn');
    if (sel) sel.onchange = () => { AnalState.raporNisn = sel.value; if (inp) inp.value = sel.value; loadRaporData(sel.value); };
    container.querySelector('#rp-btn-load').onclick = () => {
      const n = isStudent ? window.getUserId() : ((inp && inp.value.trim()) || (sel && sel.value) || '');
      AnalState.raporNisn = n;
      loadRaporData(n);
    };

    if (targetNisn) await loadRaporData(targetNisn);
    else {
      const body = document.getElementById('rp-body');
      if (body) body.innerHTML = `<div class="empty-state"><div class="empty-icon">${window.icon('file', 26)}</div><h4>Pilih Siswa</h4><p>Pilih siswa atau masukkan NISN untuk menampilkan Rapor Terpadu.</p></div>`;
    }
  };

  async function loadRaporData(nisn) {
    const out = document.getElementById('rp-body');
    if (!out || !nisn) return;

    try {
      const res = await window.apiPost('getStudentFullReport', { nisn }, { loadingText: 'Menyiapkan rapor siswa...' });
      const st   = res.student || { nisn, nama: nisn, kelas: '-' };
      const sums = res.sumatifHistory || [];
      const lkpds = res.lkpdHistory || [];
      const refs = res.reflections || [];

      const gradedSum = sums.filter(s => s.status === 'Sudah Dinilai' || s.gradeStatus === 'Sudah Dinilai' || s.finalScore !== undefined);
      const avgSum = gradedSum.length
        ? Math.round(gradedSum.reduce((a, b) => a + Number(b.finalScore || 0), 0) / gradedSum.length)
        : 0;

      out.innerHTML = `
        <div class="card">
          <div class="print-only" style="border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;text-align:center;">
            <strong style="font-size:17px;">LAPORAN HASIL BELAJAR &amp; PROGRES SISWA</strong>
            <div style="font-size:13px;">${window.esc(window.LMS_CONFIG.SCHOOL_NAME)} &bull; ${window.esc(window.LMS_CONFIG.SCHOOL_SUB)}</div>
          </div>

          <div class="section-bar">
            <div>
              <h2 style="font-size:20px;font-weight:800;">${window.esc(st.nama)}</h2>
              <div class="text-muted mt-1">NISN: <strong>${window.esc(st.nisn)}</strong> &bull; Kelas: <strong>${window.esc(st.kelas || '-')}</strong></div>
            </div>
            <div class="btn-group">
              <span class="badge badge-primary" style="font-size:13px;padding:6px 12px;">Rata-rata Sumatif: ${gradedSum.length ? avgSum : '-'}</span>
              <span class="badge badge-purple" style="font-size:13px;padding:6px 12px;">LKPD Selesai: ${lkpds.length}</span>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><div><h3 class="card-title">Riwayat Penilaian Sumatif &amp; Ketercapaian TP</h3><p class="card-sub">Daftar hasil sumatif modul dan SAS</p></div></div>
          ${!sums.length ? `<div class="text-muted text-center" style="padding:18px;">Belum ada riwayat penilaian sumatif.</div>` : `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Mata Pelajaran</th><th>Paket Sumatif</th><th>Nilai</th><th>Status KKTP</th><th>Rincian TP</th></tr></thead>
                <tbody>
                  ${sums.map(s => {
                    const sm = window.getScoreMeta(s.finalScore, s.kktp || 75);
                    const tpObj = window.parseJsonSafe(s.tpSummaryJson || s.tpSummary, {});
                    const tpBadges = Object.keys(tpObj || {}).map(k => {
                      const t = tpObj[k];
                      const pct = Math.round(Number(t.pct ?? (t.max ? (t.earned / t.max) * 100 : 0)));
                      return `<span class="badge ${pct >= 75 ? 'badge-success' : 'badge-warning'}" title="${window.esc(t.title || k)}" style="margin:2px;">${window.esc(t.code || k)}: ${pct}%</span>`;
                    }).join('');
                    return `
                      <tr>
                        <td><strong>${window.esc(s.subject || '-')}</strong></td>
                        <td>${window.esc(s.examTitle || s.sumatifId || '-')}</td>
                        <td><span class="badge ${sm.badgeClass}">${window.esc(sm.display)}</span></td>
                        <td><span class="badge ${s.statusKktp === 'Tuntas' ? 'badge-success' : 'badge-danger'}">${window.esc(s.statusKktp || s.status || '-')}</span></td>
                        <td>${tpBadges || '<span class="text-soft">-</span>'}</td>
                      </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>`}
        </div>

        <div class="card">
          <div class="card-header"><div><h3 class="card-title">Riwayat LKPD Digital (Skala A–D)</h3><p class="card-sub">Rekam jejak aktivitas proyek &amp; lembar kerja siswa</p></div></div>
          ${!lkpds.length ? `<div class="text-muted text-center" style="padding:18px;">Belum ada riwayat pengumpulan LKPD.</div>` : `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Waktu</th><th>Mata Pelajaran</th><th>Judul LKPD</th><th>Predikat</th><th>Status</th></tr></thead>
                <tbody>
                  ${lkpds.map(l => {
                    const sm = window.getScoreMeta(l.grade, 75);
                    return `
                      <tr>
                        <td class="text-muted" style="font-size:12px;">${window.formatDateWib(l.timestamp)}</td>
                        <td>${window.esc(l.subject || '-')}</td>
                        <td><strong>${window.esc(l.lkpdTitle || l.title || l.lkpdId || '-')}</strong></td>
                        <td><span class="badge ${sm.badgeClass}">${window.esc(sm.display)}</span></td>
                        <td><span class="badge ${l.status === 'Sudah Dinilai' ? 'badge-success' : 'badge-warning'}">${window.esc(l.status || '-')}</span></td>
                      </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>`}
        </div>

        ${refs.length ? `
          <div class="card">
            <div class="card-header"><div><h3 class="card-title">Catatan Refleksi Siswa</h3></div></div>
            <div style="display:flex;flex-direction:column;gap:10px;">
              ${refs.map(r => `
                <div style="border:1px solid var(--border);border-radius:10px;padding:12px 14px;background:var(--surface-2);">
                  <div style="display:flex;justify-content:space-between;gap:8px;">
                    <strong>${window.esc(r.subject || 'Umum')}</strong>
                    <span class="text-soft" style="font-size:12px;">${window.formatDateWib(r.timestamp)}</span>
                  </div>
                  ${r.answers && r.answers.paham ? `<div class="text-muted mt-1"><strong>Dipahami:</strong> ${window.esc(r.answers.paham)}</div>` : ''}
                  ${r.answers && r.answers.kesulitan ? `<div class="text-muted mt-1"><strong>Kesulitan:</strong> ${window.esc(r.answers.kesulitan)}</div>` : ''}
                </div>`).join('')}
            </div>
          </div>` : ''}
      `;
    } catch (err) {
      out.innerHTML = `<div class="alert-error">Gagal memuat rapor siswa: ${window.esc(err.message)}</div>`;
    }
  }
})();
