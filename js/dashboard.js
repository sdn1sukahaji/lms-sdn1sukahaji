/* =========================================================================
   LMS V6.1 — DASBOR UTAMA, RINGKASAN MAPEL, KATALOG & MONITORING PENILAIAN
   ========================================================================= */

(function () {
  'use strict';

  const DashState = {
    tab: 'ringkasan', // ringkasan | katalog | monitoring
    catType: 'ALL',   // ALL | LKPD | SUMATIF
    catSearch: '',
    monType: 'ALL',   // ALL | LKPD | SUMATIF
    monSubject: 'ALL',
    monKelas: 'ALL',
    monStatus: 'ALL',
    monSearch: ''
  };

  /* ---------------- HELPER NORMALISASI DATA KATALOG & KIRIMAN ---------------- */
  function normalizeCatalogRows() {
    const lkpd = (window.AppState.lkpdCatalog || []).map(r => ({
      kind: 'LKPD',
      id: String(r.lkpdId || r.id || r.kode || '').trim(),
      title: String(r.title || r.judul || r.nama || r.lkpdTitle || r.lkpdId || '-').trim(),
      subject: String(r.subject || r.mapel || r.mataPelajaran || '-').trim(),
      kelas: window.normalizeKelas(r.kelas || r.className || ''),
      url: String(r.url || r.link || r.fileUrl || '').trim(),
      kktp: null,
      teacher: String(r.teacher || r.guru || r.createdBy || '').trim(),
      description: String(r.description || r.deskripsi || '').trim(),
      raw: r
    }));

    const sumatif = (window.AppState.sumatifCatalog || []).map(r => ({
      kind: 'SUMATIF',
      id: String(r.sumatifId || r.id || r.kode || '').trim(),
      title: String(r.title || r.judul || r.examTitle || r.nama || r.sumatifId || '-').trim(),
      subject: String(r.subject || r.mapel || r.mataPelajaran || '-').trim(),
      kelas: window.normalizeKelas(r.kelas || r.className || ''),
      url: String(r.url || r.link || r.fileUrl || '').trim(),
      kktp: Number(r.kktp || window.LMS_CONFIG.DEFAULT_KKTP),
      teacher: String(r.teacher || r.guru || r.createdBy || '').trim(),
      description: String(r.description || r.deskripsi || '').trim(),
      raw: r
    }));

    return lkpd.concat(sumatif);
  }

  function buildCatalogUrlLookup() {
    const map = {};
    normalizeCatalogRows().forEach(c => {
      if (c.id && c.url) map[c.kind + ':' + c.id.toLowerCase()] = c.url;
    });
    return map;
  }

  function buildCatalogTitleLookup() {
    const map = {};
    normalizeCatalogRows().forEach(c => {
      if (c.id && c.title) map[c.kind + ':' + c.id.toLowerCase()] = c.title;
    });
    return map;
  }

  function normalizeSubmissionRows() {
    const role   = window.getUserRole();
    const myId   = window.getUserId();
    const urlMap = buildCatalogUrlLookup();
    const ttlMap = buildCatalogTitleLookup();

    const lkpd = (window.AppState.lkpdSubmissions || []).map(r => {
      const refId = String(r.lkpdId || '').trim();
      const baseUrl = String(r.url || r.link || urlMap['LKPD:' + refId.toLowerCase()] || '').trim();
      return {
        kind: 'LKPD',
        timestamp: r.timestamp,
        submissionId: String(r.submissionId || '').trim(),
        refId,
        title: String(r.lkpdTitle || r.title || ttlMap['LKPD:' + refId.toLowerCase()] || refId || 'LKPD').trim(),
        subject: String(r.subject || r.mapel || '-').trim(),
        nisn: String(r.nisn || '').trim(),
        nama: String(r.nama || r.studentName || '-').trim(),
        kelas: window.normalizeKelas(r.kelas || ''),
        scoreRaw: r.grade !== undefined && r.grade !== '' ? r.grade : '',
        status: String(r.status || 'Belum Dinilai').trim(),
        statusKktp: '',
        kktp: 75,
        baseUrl,
        raw: r
      };
    });

    const sumatif = (window.AppState.sumatifSubmissions || []).map(r => {
      const refId = String(r.sumatifId || '').trim();
      const baseUrl = String(r.url || r.link || urlMap['SUMATIF:' + refId.toLowerCase()] || '').trim();
      return {
        kind: 'SUMATIF',
        timestamp: r.timestamp,
        submissionId: String(r.submissionId || '').trim(),
        refId,
        title: String(r.examTitle || r.title || ttlMap['SUMATIF:' + refId.toLowerCase()] || refId || 'Sumatif').trim(),
        subject: String(r.subject || r.mapel || '-').trim(),
        nisn: String(r.nisn || '').trim(),
        nama: String(r.nama || r.studentName || '-').trim(),
        kelas: window.normalizeKelas(r.kelas || ''),
        scoreRaw: r.finalScore !== undefined && r.finalScore !== '' ? r.finalScore : '',
        status: String(r.status || r.gradeStatus || 'Belum Dinilai').trim(),
        statusKktp: String(r.statusKktp || '').trim(),
        kktp: Number(r.kktp || 75),
        baseUrl,
        raw: r
      };
    });

    let combined = lkpd.concat(sumatif);
    if (role === 'Siswa' && myId) {
      combined = combined.filter(x => x.nisn === myId);
    }
    combined.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    return combined;
  }

  /* ---------------- RENDER UTAMA DASBOR ---------------- */
  window.renderDashboardView = async function () {
    const container = document.getElementById('view-dashboard');
    if (!container) return;

    const role      = window.getUserRole();
    const nama      = window.getUserName();
    const kls       = window.getUserKelas();
    const canEdit   = window.isTeacherOrAdmin();
    const isStaff   = window.isStaff();
    const subjects  = window.AppState.subjects || [];
    const catalogs  = normalizeCatalogRows();
    const subs      = normalizeSubmissionRows();

    const lkpdSubs  = subs.filter(x => x.kind === 'LKPD');
    const sumSubs   = subs.filter(x => x.kind === 'SUMATIF');
    const pending   = subs.filter(x => x.status !== 'Sudah Dinilai').length;
    const gradedSum = sumSubs.filter(x => x.status === 'Sudah Dinilai' && window.getScoreMeta(x.scoreRaw, x.kktp).num !== null);
    const avgSum    = gradedSum.length
      ? Math.round(gradedSum.reduce((a, b) => a + window.getScoreMeta(b.scoreRaw, b.kktp).num, 0) / gradedSum.length)
      : 0;
    const tuntasCnt = gradedSum.filter(x => x.statusKktp === 'Tuntas' || window.getScoreMeta(x.scoreRaw, x.kktp).passed === true).length;
    const tuntasPct = gradedSum.length ? Math.round((tuntasCnt / gradedSum.length) * 100) : 0;

    container.innerHTML = `
      <div class="hero-banner">
        <div style="position:relative;z-index:1;">
          <div style="font-size:12px;font-weight:700;opacity:0.86;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:4px;">
            ${window.esc(window.LMS_CONFIG.SCHOOL_NAME)} &bull; ${window.esc(role)}${kls ? ' • ' + window.esc(kls) : ''}
          </div>
          <h2>Halo, ${window.esc(nama)}</h2>
          <p>
            ${role === 'Siswa'
              ? 'Pilih mata pelajaran di bawah untuk melanjutkan modul ajar, LKPD digital, dan penilaian sumatif Anda.'
              : 'Pantau aktivitas belajar siswa, kelola katalog LKPD/Sumatif, dan evaluasi ketuntasan TP dalam satu dasbor terpadu.'}
          </p>
        </div>
        <div class="hero-actions">
          ${canEdit ? `
            <button type="button" class="btn btn-hero-light btn-sm" data-dash-act="add-lkpd">${window.icon('plus', 15)} Publikasi LKPD</button>
            <button type="button" class="btn btn-hero-glass btn-sm" data-dash-act="add-sumatif">${window.icon('award', 15)} Publikasi Sumatif</button>
          ` : `
            <button type="button" class="btn btn-hero-light btn-sm" onclick="window.navigateTo('rapor')">${window.icon('file', 15)} Buka Rapor Saya</button>
          `}
        </div>
      </div>

      <div class="kpi-grid">
        <div class="kpi-card">
          <div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary);">${window.icon('book', 22)}</div>
          <div>
            <div class="kpi-label">Mata Pelajaran Aktif</div>
            <div class="kpi-value">${subjects.length}</div>
            <div class="kpi-note">Tersedia di ruang belajar</div>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-icon" style="background:var(--purple-soft);color:var(--purple);">${window.icon('clipboard', 22)}</div>
          <div>
            <div class="kpi-label">Katalog LKPD &amp; Sumatif</div>
            <div class="kpi-value">${catalogs.length}</div>
            <div class="kpi-note">${catalogs.filter(c => c.kind === 'LKPD').length} LKPD &bull; ${catalogs.filter(c => c.kind === 'SUMATIF').length} Sumatif</div>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-icon" style="background:var(--warning-soft);color:var(--warning);">${window.icon('layers', 22)}</div>
          <div>
            <div class="kpi-label">${role === 'Siswa' ? 'Kiriman Saya' : 'Total Pengumpulan'}</div>
            <div class="kpi-value">${subs.length}</div>
            <div class="kpi-note">${pending > 0 ? `${pending} menunggu koreksi` : 'Semua sudah dinilai'}</div>
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-icon" style="background:var(--success-soft);color:var(--success);">${window.icon('award', 22)}</div>
          <div>
            <div class="kpi-label">Rata-rata Sumatif</div>
            <div class="kpi-value">${gradedSum.length ? avgSum : '-'}</div>
            <div class="kpi-note">${gradedSum.length ? `Ketuntasan KKTP ${tuntasPct}%` : 'Belum ada nilai sumatif'}</div>
          </div>
        </div>
      </div>

      <div class="tabs-bar" role="tablist">
        <button type="button" class="tab-btn ${DashState.tab === 'ringkasan' ? 'active' : ''}" data-dash-tab="ringkasan">${window.icon('book', 15)} Ruang Mapel &amp; Ringkasan</button>
        <button type="button" class="tab-btn ${DashState.tab === 'katalog' ? 'active' : ''}" data-dash-tab="katalog">${window.icon('clipboard', 15)} Katalog LKPD &amp; Sumatif (${catalogs.length})</button>
        <button type="button" class="tab-btn ${DashState.tab === 'monitoring' ? 'active' : ''}" data-dash-tab="monitoring">${window.icon('checkCircle', 15)} ${isStaff ? 'Monitoring & Koreksi' : 'Riwayat Kiriman'} (${subs.length})</button>
      </div>

      <div id="dash-tab-body"></div>
    `;

    container.querySelectorAll('[data-dash-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        DashState.tab = btn.dataset.dashTab;
        container.querySelectorAll('[data-dash-tab]').forEach(b => b.classList.toggle('active', b === btn));
        renderDashTabBody(container.querySelector('#dash-tab-body'), catalogs, subs);
      });
    });

    container.querySelectorAll('[data-dash-act]').forEach(btn => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.dashAct;
        if (act === 'add-lkpd' && typeof window.openLkpdCatalogModal === 'function') window.openLkpdCatalogModal(null);
        if (act === 'add-sumatif' && typeof window.openSumatifCatalogModal === 'function') window.openSumatifCatalogModal(null);
      });
    });

    renderDashTabBody(container.querySelector('#dash-tab-body'), catalogs, subs);
  };

  /* ---------------- RENDER ISI SUB-TAB DASBOR ---------------- */
  function renderDashTabBody(target, catalogs, subs) {
    if (!target) return;
    if (DashState.tab === 'ringkasan') renderRingkasanTab(target, catalogs, subs);
    else if (DashState.tab === 'katalog') renderKatalogTab(target, catalogs);
    else renderMonitoringTab(target, subs);
  }

  /* TAB 1: RUANG MAPEL + GRAFIK RINGKASAN */
  function renderRingkasanTab(target, catalogs, subs) {
    const subjects = window.AppState.subjects || [];
    const counts   = window.AppState.moduleCounts || {};

    const mapelCards = subjects.length ? `
      <div class="subject-grid">
        ${subjects.map((s, idx) => {
          const name  = typeof s === 'string' ? s : String(s.name || s.nama || s.subject || '').trim();
          const color = (s && s.color) || window.getSubjectColor(name, idx);
          const modN  = counts[name.toLowerCase()] ?? s.moduleCount ?? 0;
          const subCat = catalogs.filter(c => c.subject.toLowerCase() === name.toLowerCase()).length;
          const subKrm = subs.filter(x => x.subject.toLowerCase() === name.toLowerCase()).length;
          return `
            <div class="subject-card" style="--subj-accent:${window.esc(color)};" data-open-subj="${window.esc(name)}">
              <div class="subject-card-top">
                <div class="subject-icon-box" style="color:${window.esc(color)};">${window.icon('book', 20)}</div>
                <span class="badge badge-primary">${modN} Modul</span>
              </div>
              <div>
                <h3>${window.esc(name)}</h3>
                <div class="text-muted mt-1">Buka alur modul, topik, materi, LKPD &amp; sumatif</div>
              </div>
              <div class="subject-card-stats">
                <span><strong>${subCat}</strong> Paket Katalog</span>
                <span>&bull;</span>
                <span><strong>${subKrm}</strong> Kiriman</span>
              </div>
            </div>`;
        }).join('')}
      </div>` : `
      <div class="empty-state">
        <div class="empty-icon">${window.icon('book', 26)}</div>
        <h4>Belum ada Mata Pelajaran</h4>
        <p>Administrator dapat menambahkan mata pelajaran melalui menu Kelola Mata Pelajaran.</p>
      </div>`;

    target.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Ruang Mata Pelajaran</h3>
            <p class="card-sub">Klik salah satu mata pelajaran untuk masuk ke ruang kurikulum modular</p>
          </div>
          ${window.isStaff() ? `
            <div class="btn-group">
              <button type="button" class="btn btn-outline btn-xs" onclick="window.navigateTo('analytics')">${window.icon('chart', 14)} Analitik TP</button>
              <button type="button" class="btn btn-outline btn-xs" onclick="window.navigateTo('leger')">${window.icon('file', 14)} Leger Sumatif</button>
            </div>` : ''}
        </div>
        ${mapelCards}
      </div>

      <div class="chart-grid">
        <div class="card">
          <div class="card-header">
            <div><h3 class="card-title">Aktivitas Pengumpulan per Mapel</h3><p class="card-sub">Perbandingan kiriman LKPD dan Sumatif</p></div>
          </div>
          <div class="chart-box"><canvas id="chart-dash-activity"></canvas></div>
        </div>
        <div class="card">
          <div class="card-header">
            <div><h3 class="card-title">Distribusi Status Penilaian</h3><p class="card-sub">Tuntas, Perlu Bimbingan, dan Menunggu Koreksi</p></div>
          </div>
          <div class="chart-box"><canvas id="chart-dash-status"></canvas></div>
        </div>
      </div>
    `;

    target.querySelectorAll('[data-open-subj]').forEach(card => {
      card.addEventListener('click', () => window.navigateTo('subject', { subject: card.dataset.openSubj }));
    });

    drawDashboardCharts(subjects, subs);
  }

  function drawDashboardCharts(subjects, subs) {
    if (typeof window.Chart !== 'function') return;

    const labels = subjects.slice(0, 8).map(s => typeof s === 'string' ? s : (s.name || s.nama || ''));
    const lkpdData = labels.map(n => subs.filter(x => x.kind === 'LKPD' && x.subject.toLowerCase() === n.toLowerCase()).length);
    const sumData  = labels.map(n => subs.filter(x => x.kind === 'SUMATIF' && x.subject.toLowerCase() === n.toLowerCase()).length);

    const ctx1 = document.getElementById('chart-dash-activity');
    if (ctx1) {
      window.registerChart('dashActivity', new window.Chart(ctx1, {
        type: 'bar',
        data: {
          labels: labels.length ? labels : ['Belum ada data'],
          datasets: [
            { label: 'LKPD', data: labels.length ? lkpdData : [0], backgroundColor: '#7c3aed', borderRadius: 6 },
            { label: 'Sumatif', data: labels.length ? sumData : [0], backgroundColor: '#4f46e5', borderRadius: 6 }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { position: 'bottom' } },
          scales: { y: { beginAtZero: true, ticks: { precision: 0 } } }
        }
      }));
    }

    const tuntas = subs.filter(x => x.status === 'Sudah Dinilai' && (x.statusKktp === 'Tuntas' || window.getScoreMeta(x.scoreRaw, x.kktp).passed === true)).length;
    const belumTuntas = subs.filter(x => x.status === 'Sudah Dinilai' && (x.statusKktp === 'Perlu Bimbingan' || window.getScoreMeta(x.scoreRaw, x.kktp).passed === false)).length;
    const menunggu = subs.filter(x => x.status !== 'Sudah Dinilai').length;

    const ctx2 = document.getElementById('chart-dash-status');
    if (ctx2) {
      window.registerChart('dashStatus', new window.Chart(ctx2, {
        type: 'doughnut',
        data: {
          labels: ['Tuntas / Baik (A-B)', 'Perlu Bimbingan (C-D / <KKTP)', 'Menunggu Koreksi'],
          datasets: [{
            data: (tuntas + belumTuntas + menunggu) ? [tuntas, belumTuntas, menunggu] : [1, 0, 0],
            backgroundColor: (tuntas + belumTuntas + menunggu) ? ['#059669', '#dc2626', '#d97706'] : ['#cbd5e1'],
            borderWidth: 0
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '64%',
          plugins: { legend: { position: 'bottom' } }
        }
      }));
    }
  }

  /* TAB 2: KATALOG LKPD & SUMATIF */
  function renderKatalogTab(target, catalogs) {
    const canEdit = window.isTeacherOrAdmin();
    const filtered = catalogs.filter(c => {
      if (DashState.catType !== 'ALL' && c.kind !== DashState.catType) return false;
      if (DashState.catSearch) {
        const q = DashState.catSearch.toLowerCase();
        const hay = `${c.id} ${c.title} ${c.subject} ${c.kelas}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    target.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Katalog LKPD V4.2 &amp; Penilaian Sumatif V4.3</h3>
            <p class="card-sub">Daftar paket interaktif yang siap dibuka siswa atau ditautkan ke dalam Modul Ajar</p>
          </div>
          ${canEdit ? `
            <div class="btn-group">
              <button type="button" class="btn btn-primary btn-xs" id="cat-add-lkpd">${window.icon('plus', 14)} Tambah LKPD</button>
              <button type="button" class="btn btn-outline btn-xs" id="cat-add-sumatif">${window.icon('plus', 14)} Tambah Sumatif</button>
            </div>` : ''}
        </div>

        <div class="filter-bar inline-bar">
          <div class="filter-item" style="max-width:190px;">
            <label>Jenis Paket</label>
            <select id="cat-filt-type">
              <option value="ALL" ${DashState.catType === 'ALL' ? 'selected' : ''}>Semua Jenis</option>
              <option value="LKPD" ${DashState.catType === 'LKPD' ? 'selected' : ''}>LKPD Digital</option>
              <option value="SUMATIF" ${DashState.catType === 'SUMATIF' ? 'selected' : ''}>Sumatif / SAS</option>
            </select>
          </div>
          <div class="filter-item">
            <label>Cari Judul / ID / Mapel</label>
            <input id="cat-filt-q" type="text" value="${window.esc(DashState.catSearch)}" placeholder="Ketik kata kunci..." />
          </div>
        </div>

        ${!filtered.length ? `<div class="text-muted text-center" style="padding:28px;">Tidak ada paket katalog yang sesuai filter.</div>` : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Jenis</th>
                  <th>Judul &amp; ID Paket</th>
                  <th>Mapel &amp; Kelas</th>
                  <th>KKTP / Info</th>
                  <th class="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map(c => `
                  <tr>
                    <td><span class="badge ${c.kind === 'LKPD' ? 'badge-purple' : 'badge-warning'}">${c.kind}</span></td>
                    <td>
                      <strong>${window.esc(c.title)}</strong>
                      <div class="text-soft" style="font-size:11.5px;">ID: ${window.esc(c.id || '-')}</div>
                    </td>
                    <td>
                      <div>${window.esc(c.subject)}</div>
                      <div class="text-soft" style="font-size:11.5px;">${window.esc(c.kelas || 'Semua Kelas')}</div>
                    </td>
                    <td>${c.kind === 'SUMATIF' ? `<span class="badge badge-info">KKTP ${c.kktp}</span>` : `<span class="badge badge-neutral">Skala A–D</span>`}</td>
                    <td class="text-right">
                      <div class="btn-group" style="justify-content:flex-end;">
                        ${c.url ? `<a class="btn btn-primary btn-xs" href="${window.esc(c.url)}" target="_blank" rel="noopener">${window.icon('external', 12)} Buka</a>` : '<span class="text-soft" style="font-size:12px;">Tanpa URL</span>'}
                        ${canEdit ? `
                          <button type="button" class="btn btn-ghost btn-xs" data-cat-edit="${c.kind}" data-cat-id="${window.esc(c.id)}" title="Edit">${window.icon('edit', 13)}</button>
                          <button type="button" class="btn btn-ghost btn-xs" data-cat-del="${c.kind}" data-cat-id="${window.esc(c.id)}" title="Hapus" style="color:var(--danger-text);">${window.icon('trash', 13)}</button>
                        ` : ''}
                      </div>
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>`}
      </div>
    `;

    const sel = target.querySelector('#cat-filt-type');
    if (sel) sel.addEventListener('change', () => { DashState.catType = sel.value; renderKatalogTab(target, catalogs); });
    const inp = target.querySelector('#cat-filt-q');
    if (inp) inp.addEventListener('input', () => { DashState.catSearch = inp.value; renderKatalogTab(target, catalogs); });

    const bL = target.querySelector('#cat-add-lkpd');
    if (bL) bL.onclick = () => window.openLkpdCatalogModal && window.openLkpdCatalogModal(null);
    const bS = target.querySelector('#cat-add-sumatif');
    if (bS) bS.onclick = () => window.openSumatifCatalogModal && window.openSumatifCatalogModal(null);

    target.querySelectorAll('[data-cat-edit]').forEach(btn => {
      btn.onclick = () => {
        const hit = catalogs.find(x => x.kind === btn.dataset.catEdit && x.id === btn.dataset.catId);
        if (!hit) return;
        if (hit.kind === 'LKPD' && window.openLkpdCatalogModal) window.openLkpdCatalogModal(hit);
        if (hit.kind === 'SUMATIF' && window.openSumatifCatalogModal) window.openSumatifCatalogModal(hit);
      };
    });

    target.querySelectorAll('[data-cat-del]').forEach(btn => {
      btn.onclick = () => {
        if (window.deleteCatalogItem) window.deleteCatalogItem(btn.dataset.catDel, btn.dataset.catId);
      };
    });
  }

  /* TAB 3: MONITORING & KOREKSI PENILAIAN */
  function renderMonitoringTab(target, subs) {
    const canEdit   = window.isTeacherOrAdmin();
    const isStaff   = window.isStaff();
    const viewRole  = isStaff ? 'guru' : 'siswa';
    const subjects  = Array.from(new Set(subs.map(s => s.subject).filter(Boolean))).sort();
    const classes   = Array.from(new Set(subs.map(s => s.kelas).filter(Boolean))).sort();

    const filtered = subs.filter(x => {
      if (DashState.monType !== 'ALL' && x.kind !== DashState.monType) return false;
      if (DashState.monSubject !== 'ALL' && x.subject !== DashState.monSubject) return false;
      if (DashState.monKelas !== 'ALL' && x.kelas !== DashState.monKelas) return false;
      if (DashState.monStatus === 'PENDING' && x.status === 'Sudah Dinilai') return false;
      if (DashState.monStatus === 'GRADED' && x.status !== 'Sudah Dinilai') return false;
      if (DashState.monSearch) {
        const q = DashState.monSearch.toLowerCase();
        const hay = `${x.nama} ${x.nisn} ${x.title} ${x.subject} ${x.submissionId}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    target.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${isStaff ? 'Monitoring & Koreksi Pengumpulan' : 'Riwayat Pengumpulan Saya'}</h3>
            <p class="card-sub">Mendukung predikat huruf LKPD (A–D) dan skor angka Sumatif + KKTP</p>
          </div>
          ${isStaff ? `
            <button type="button" class="btn btn-outline btn-xs" id="mon-btn-logs">${window.icon('clock', 14)} Log Revisi Nilai</button>` : ''}
        </div>

        <div class="filter-bar inline-bar">
          <div class="filter-item" style="max-width:140px;">
            <label>Jenis</label>
            <select id="mon-type">
              <option value="ALL" ${DashState.monType === 'ALL' ? 'selected' : ''}>Semua</option>
              <option value="LKPD" ${DashState.monType === 'LKPD' ? 'selected' : ''}>LKPD</option>
              <option value="SUMATIF" ${DashState.monType === 'SUMATIF' ? 'selected' : ''}>Sumatif</option>
            </select>
          </div>
          <div class="filter-item">
            <label>Mata Pelajaran</label>
            <select id="mon-subj">
              <option value="ALL">Semua Mapel</option>
              ${subjects.map(s => `<option value="${window.esc(s)}" ${DashState.monSubject === s ? 'selected' : ''}>${window.esc(s)}</option>`).join('')}
            </select>
          </div>
          ${isStaff ? `
            <div class="filter-item" style="max-width:140px;">
              <label>Kelas</label>
              <select id="mon-kls">
                <option value="ALL">Semua</option>
                ${classes.map(c => `<option value="${window.esc(c)}" ${DashState.monKelas === c ? 'selected' : ''}>${window.esc(c)}</option>`).join('')}
              </select>
            </div>` : ''}
          <div class="filter-item" style="max-width:165px;">
            <label>Status</label>
            <select id="mon-stat">
              <option value="ALL" ${DashState.monStatus === 'ALL' ? 'selected' : ''}>Semua Status</option>
              <option value="PENDING" ${DashState.monStatus === 'PENDING' ? 'selected' : ''}>Menunggu Koreksi</option>
              <option value="GRADED" ${DashState.monStatus === 'GRADED' ? 'selected' : ''}>Sudah Dinilai</option>
            </select>
          </div>
          <div class="filter-item">
            <label>Cari Siswa / Paket</label>
            <input id="mon-q" type="text" value="${window.esc(DashState.monSearch)}" placeholder="Nama, NISN, atau judul..." />
          </div>
        </div>

        ${!filtered.length ? `<div class="text-muted text-center" style="padding:28px;">Belum ada data kiriman yang cocok.</div>` : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Siswa</th>
                  <th>Paket &amp; Mapel</th>
                  <th>Nilai</th>
                  <th>Status</th>
                  <th class="text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.slice(0, 120).map(x => {
                  const sm = window.getScoreMeta(x.scoreRaw, x.kktp);
                  const openUrl = window.buildSubmissionLink(x.baseUrl, x.submissionId, viewRole);
                  const statusCls = x.status !== 'Sudah Dinilai'
                    ? 'badge-warning'
                    : (x.statusKktp === 'Perlu Bimbingan' ? 'badge-danger' : 'badge-success');
                  const statusTxt = x.status !== 'Sudah Dinilai'
                    ? x.status
                    : (x.statusKktp || 'Sudah Dinilai');
                  return `
                    <tr>
                      <td style="white-space:nowrap;font-size:12px;" class="text-muted">${window.formatDateWib(x.timestamp)}</td>
                      <td>
                        <strong>${window.esc(x.nama)}</strong>
                        <div class="text-soft" style="font-size:11.5px;">${window.esc(x.nisn)} ${x.kelas ? '• ' + window.esc(x.kelas) : ''}</div>
                      </td>
                      <td>
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                          <span class="badge ${x.kind === 'LKPD' ? 'badge-purple' : 'badge-info'}">${x.kind}</span>
                          <strong>${window.esc(x.title)}</strong>
                        </div>
                        <div class="text-soft" style="font-size:11.5px;">${window.esc(x.subject)}</div>
                      </td>
                      <td><span class="badge ${sm.badgeClass}" style="font-size:12.5px;">${window.esc(sm.display)}</span></td>
                      <td><span class="badge ${statusCls}">${window.esc(statusTxt)}</span></td>
                      <td class="text-right">
                        <div class="btn-group" style="justify-content:flex-end;">
                          ${openUrl ? `<a class="btn btn-primary btn-xs" href="${window.esc(openUrl)}" target="_blank" rel="noopener">${window.icon('external', 12)} ${isStaff ? 'Koreksi / Lihat' : 'Arsip'}</a>` : ''}
                          ${canEdit ? `
                            <button type="button" class="btn btn-outline btn-xs" data-mon-rev="${x.kind}" data-mon-id="${window.esc(x.submissionId)}" title="Revisi Nilai">${window.icon('edit', 12)} Revisi</button>
                            <button type="button" class="btn btn-ghost btn-xs" data-mon-reopen="${x.kind}" data-mon-id="${window.esc(x.submissionId)}" title="Buka Kunci Koreksi">${window.icon('unlock', 13)}</button>
                            <button type="button" class="btn btn-ghost btn-xs" data-mon-del="${x.kind}" data-mon-id="${window.esc(x.submissionId)}" title="Hapus Kiriman" style="color:var(--danger-text);">${window.icon('trash', 13)}</button>
                          ` : ''}
                        </div>
                      </td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
          ${filtered.length > 120 ? `<div class="text-muted text-center mt-2">Menampilkan 120 kiriman terbaru dari total ${filtered.length} data. Gunakan filter untuk mempersempit hasil.</div>` : ''}`}
      </div>
    `;

    const bind = (id, key, ev = 'change') => {
      const el = target.querySelector(id);
      if (el) el.addEventListener(ev, () => { DashState[key] = el.value; renderMonitoringTab(target, subs); });
    };
    bind('#mon-type', 'monType');
    bind('#mon-subj', 'monSubject');
    bind('#mon-kls', 'monKelas');
    bind('#mon-stat', 'monStatus');
    bind('#mon-q', 'monSearch', 'input');

    const btnLogs = target.querySelector('#mon-btn-logs');
    if (btnLogs) btnLogs.onclick = () => window.openRevisionLogsModal && window.openRevisionLogsModal('');

    target.querySelectorAll('[data-mon-rev]').forEach(btn => {
      btn.onclick = () => {
        const hit = subs.find(s => s.kind === btn.dataset.monRev && s.submissionId === btn.dataset.monId);
        if (hit && window.openRevisionModal) window.openRevisionModal(hit);
      };
    });
    target.querySelectorAll('[data-mon-reopen]').forEach(btn => {
      btn.onclick = () => {
        const hit = subs.find(s => s.kind === btn.dataset.monReopen && s.submissionId === btn.dataset.monId);
        if (hit && window.handleReopenSubmission) window.handleReopenSubmission(hit);
      };
    });
    target.querySelectorAll('[data-mon-del]').forEach(btn => {
      btn.onclick = () => {
        const hit = subs.find(s => s.kind === btn.dataset.monDel && s.submissionId === btn.dataset.monId);
        if (hit && window.handleDeleteSubmission) window.handleDeleteSubmission(hit);
      };
    });
  }
})();
