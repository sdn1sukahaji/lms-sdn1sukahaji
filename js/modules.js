/* =========================================================================
   LMS V6.1 — RUANG MATA PELAJARAN (MODUL, TOPIK, AKTIVITAS, SAS, TP,
              REFLEKSI & OVERRIDE) — 100% SINKRON CurriculumEngine.gs
   ========================================================================= */

(function () {
  'use strict';

  const ITEM_META = {
    ASESMEN_AWAL:   { label: 'Asesmen Awal',     icon: 'compass',     bg: 'var(--info-soft)',    color: 'var(--info-text)',    badge: 'badge-info' },
    MATERI:         { label: 'Materi Belajar',   icon: 'book',        bg: 'var(--primary-soft)', color: 'var(--primary-text)', badge: 'badge-primary' },
    LKPD:           { label: 'LKPD Digital',     icon: 'clipboard',   bg: 'var(--purple-soft)',  color: 'var(--purple-text)',  badge: 'badge-purple' },
    SUMATIF_MODUL:  { label: 'Sumatif BAB',      icon: 'award',       bg: 'var(--warning-soft)', color: 'var(--warning-text)', badge: 'badge-warning' },
    REMEDIAL_MODUL: { label: 'Remedial BAB',     icon: 'refresh',     bg: 'var(--danger-soft)',  color: 'var(--danger-text)',  badge: 'badge-danger' },
    PENGAYAAN_MODUL:{ label: 'Pengayaan BAB',    icon: 'spark',       bg: 'var(--success-soft)', color: 'var(--success-text)', badge: 'badge-success' },
    REFLEKSI_SISWA: { label: 'Refleksi Siswa',   icon: 'message',     bg: 'var(--success-soft)', color: 'var(--success-text)', badge: 'badge-success' },
    SAS:            { label: 'SAS (Akhir Sem.)', icon: 'award',       bg: 'var(--warning-soft)', color: 'var(--warning-text)', badge: 'badge-warning' },
    REMEDIAL_SAS:   { label: 'Remedial SAS',     icon: 'refresh',     bg: 'var(--danger-soft)',  color: 'var(--danger-text)',  badge: 'badge-danger' }
  };

  function getAllowedClassesForView() {
    const role = window.getUserRole();
    if (role === 'Siswa') return [window.getUserKelas()].filter(Boolean);
    const permCls = (window.AppState.permissions && window.AppState.permissions.allowedClasses) || [];
    if (permCls.length) return permCls.map(window.normalizeKelas);
    return window.LMS_CONFIG.CLASSES;
  }

  function findItemById(itemId) {
    const ws = window.AppState.workspace;
    if (!ws) return null;
    for (const m of (ws.modules || [])) {
      for (const it of (m.items || [])) if (it.itemId === itemId) return it;
      for (const t of (m.topics || [])) {
        for (const it of (t.items || [])) if (it.itemId === itemId) return it;
      }
    }
    return (ws.sasItems || []).find(it => it.itemId === itemId) || null;
  }

  function findModulById(modulId) {
    const ws = window.AppState.workspace;
    return ws ? (ws.modules || []).find(m => m.modulId === modulId) || null : null;
  }

  function findTopikById(topikId) {
    const ws = window.AppState.workspace;
    if (!ws) return null;
    for (const m of (ws.modules || [])) {
      const f = (m.topics || []).find(t => t.topikId === topikId);
      if (f) return f;
    }
    return null;
  }

  // Ambil display nilai huruf LKPD jika backend belum menyertakan scoreDisplay
  function resolveStudentScoreDisplay(item) {
    const st = item.studentState || {};
    if (st.scoreDisplay !== undefined && st.scoreDisplay !== null && st.scoreDisplay !== '') {
      return st.scoreDisplay;
    }
    if (item.itemType === 'LKPD' && st.submissionId) {
      const hit = (window.AppState.lkpdSubmissions || []).find(x => String(x.submissionId) === String(st.submissionId));
      if (hit && hit.grade) return hit.grade;
    }
    return st.effectiveScore ?? st.score ?? '';
  }

  function collectAllSumatifItems(scopeFilter = 'ALL') {
    const ws = window.AppState.workspace;
    if (!ws) return [];
    const list = [];
    if (scopeFilter === 'ALL' || scopeFilter === 'MODUL') {
      (ws.modules || []).forEach(m => {
        (m.items || []).forEach(it => {
          if (it.itemType === 'SUMATIF_MODUL') list.push({ ...it, modulJudul: m.judul });
        });
      });
    }
    if (scopeFilter === 'ALL' || scopeFilter === 'SAS') {
      (ws.sasItems || []).forEach(it => {
        if (it.itemType === 'SAS') list.push({ ...it, modulJudul: 'SAS' });
      });
    }
    return list;
  }

  function getCatalogId(row, type) {
    if (!row) return '';
    if (type === 'LKPD') return String(row.lkpdId || row.id || row.kode || '').trim();
    return String(row.sumatifId || row.id || row.kode || '').trim();
  }

  function getCatalogTitle(row) {
    if (!row) return '';
    return String(row.title || row.judul || row.nama || row.name || getCatalogId(row, '')).trim();
  }

  function getCatalogUrl(row) {
    if (!row) return '';
    return String(row.url || row.link || row.fileUrl || '').trim();
  }

  /* ---------------- RENDER UTAMA RUANG MAPEL ---------------- */
  window.renderSubjectView = async function (subjectName, tabOverride) {
    const container = document.getElementById('view-subject');
    if (!container) return;

    const subject = subjectName || window.AppState.currentSubject;
    if (!subject) {
      container.innerHTML = `<div class="empty-state"><div class="empty-icon">${window.icon('book', 26)}</div><h4>Pilih Mata Pelajaran</h4><p>Silakan pilih salah satu mata pelajaran pada sidebar kiri.</p></div>`;
      return;
    }

    const role = window.getUserRole();
    const classes = getAllowedClassesForView();
    if (!window.AppState.subjectFilter.kelas || !classes.includes(window.AppState.subjectFilter.kelas)) {
      window.AppState.subjectFilter.kelas = classes[0] || 'Kelas 4';
    }
    if (tabOverride) window.AppState.currentSubjectTab = tabOverride;

    try {
      const ws = await window.apiPost('getSubjectWorkspace', {
        subject,
        kelas: window.AppState.subjectFilter.kelas,
        semester: window.AppState.subjectFilter.semester,
        tahunAjaran: window.AppState.subjectFilter.tahunAjaran
      }, { loadingText: `Membuka ruang ${subject}...` });

      window.AppState.workspace = ws;
      drawWorkspace(container);
    } catch (err) {
      container.innerHTML = `<div class="alert-error">Gagal memuat ruang ${window.esc(subject)}: ${window.esc(err.message)}</div>`;
    }
  };

  function drawWorkspace(container) {
    const ws = window.AppState.workspace;
    if (!ws) return;

    const role      = window.getUserRole();
    const canEdit   = window.isTeacherOrAdmin();
    const isStudent = role === 'Siswa';
    const isStaff   = window.isStaff();
    const classes   = getAllowedClassesForView();
    const activeTab = window.AppState.currentSubjectTab || 'alur';
    const accent    = window.getSubjectColor(ws.subject);

    const taOptions = Array.from(new Set([
      window.LMS_CONFIG.DEFAULT_TA,
      ...(ws.modules || []).map(m => m.tahunAjaran).filter(Boolean),
      '2025/2026', '2026/2027'
    ]));

    const prog = ws.studentSummary;

    container.innerHTML = `
      <div class="hero-banner" style="background:linear-gradient(130deg, ${accent} 0%, #312e81 65%, #0f766e 100%);">
        <div style="position:relative;z-index:1;">
          <div style="font-size:12px;font-weight:700;opacity:0.85;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:4px;">
            Ruang Mata Pelajaran &bull; ${window.esc(ws.kelas)}
          </div>
          <h2>${window.esc(ws.subject)}</h2>
          <p>
            ${(ws.modules || []).length} Modul &bull; ${(ws.tpList || []).length} Tujuan Pembelajaran &bull; ${(ws.sasItems || []).length} Asesmen Akhir Semester
          </p>
          ${isStudent && prog ? `
            <div style="margin-top:12px;max-width:340px;">
              <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-bottom:5px;">
                <span>Progres Belajar Anda</span>
                <span>${prog.doneItems}/${prog.totalItems} (${prog.progressPct}%)</span>
              </div>
              <div class="progress-track" style="background:rgba(255,255,255,0.24);">
                <div class="progress-fill" style="width:${prog.progressPct}%;background:#34d399;"></div>
              </div>
            </div>` : ''}
        </div>
        <div class="hero-actions">
          ${canEdit ? `
            <button type="button" class="btn btn-hero-light btn-sm" data-act="add-modul">${window.icon('plus', 15)} Buat Modul</button>
            <button type="button" class="btn btn-hero-glass btn-sm" data-act="add-sas">${window.icon('award', 15)} Tambah SAS</button>
            <button type="button" class="btn btn-hero-glass btn-sm" data-act="add-tp">${window.icon('target', 15)} Tambah TP</button>
          ` : ''}
        </div>
      </div>

      <div class="filter-bar">
        ${!isStudent ? `
          <div class="filter-item">
            <label for="ws-filter-kelas">Kelas</label>
            <select id="ws-filter-kelas">
              ${classes.map(c => `<option value="${window.esc(c)}" ${c === ws.kelas ? 'selected' : ''}>${window.esc(c)}</option>`).join('')}
            </select>
          </div>` : ''}
        <div class="filter-item">
          <label for="ws-filter-sem">Semester</label>
          <select id="ws-filter-sem">
            <option value="ALL" ${window.AppState.subjectFilter.semester === 'ALL' ? 'selected' : ''}>Semua Semester</option>
            ${window.LMS_CONFIG.SEMESTERS.map(s => `<option value="${s}" ${window.AppState.subjectFilter.semester === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
        </div>
        <div class="filter-item">
          <label for="ws-filter-ta">Tahun Ajaran</label>
          <select id="ws-filter-ta">
            <option value="ALL" ${window.AppState.subjectFilter.tahunAjaran === 'ALL' ? 'selected' : ''}>Semua Tahun</option>
            ${taOptions.map(t => `<option value="${window.esc(t)}" ${window.AppState.subjectFilter.tahunAjaran === t ? 'selected' : ''}>${window.esc(t)}</option>`).join('')}
          </select>
        </div>
        <button type="button" class="btn btn-outline btn-sm" data-act="reload-ws">${window.icon('refresh', 14)} Muat Ulang</button>
      </div>

      <div class="tabs-bar" role="tablist">
        <button type="button" class="tab-btn ${activeTab === 'alur' ? 'active' : ''}" data-tab="alur">${window.icon('layers', 15)} Alur Modul</button>
        <button type="button" class="tab-btn ${activeTab === 'sas' ? 'active' : ''}" data-tab="sas">${window.icon('award', 15)} SAS (${(ws.sasItems || []).length})</button>
        <button type="button" class="tab-btn ${activeTab === 'tp' ? 'active' : ''}" data-tab="tp">${window.icon('target', 15)} Master TP (${(ws.tpList || []).length})</button>
        <button type="button" class="tab-btn ${activeTab === 'refleksi' ? 'active' : ''}" data-tab="refleksi">${window.icon('message', 15)} Refleksi</button>
        ${isStaff ? `<button type="button" class="tab-btn ${activeTab === 'override' ? 'active' : ''}" data-tab="override">${window.icon('unlock', 15)} Override (${(ws.overrides || []).length})</button>` : ''}
        ${isStaff ? `<button type="button" class="tab-btn ${activeTab === 'rekap' ? 'active' : ''}" data-tab="rekap">${window.icon('chart', 15)} Rekap Nilai &amp; TP</button>` : ''}
      </div>

      <div id="ws-tab-content"></div>
    `;

    // Pasang listener filter & tab
    const fk = container.querySelector('#ws-filter-kelas');
    if (fk) fk.addEventListener('change', () => { window.AppState.subjectFilter.kelas = fk.value; window.renderSubjectView(ws.subject); });
    const fs = container.querySelector('#ws-filter-sem');
    if (fs) fs.addEventListener('change', () => { window.AppState.subjectFilter.semester = fs.value; window.renderSubjectView(ws.subject); });
    const ft = container.querySelector('#ws-filter-ta');
    if (ft) ft.addEventListener('change', () => { window.AppState.subjectFilter.tahunAjaran = ft.value; window.renderSubjectView(ws.subject); });

    container.querySelectorAll('.tab-btn[data-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        window.AppState.currentSubjectTab = btn.dataset.tab;
        container.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === btn));
        renderWorkspaceTab(container.querySelector('#ws-tab-content'));
      });
    });

    // Delegasi aksi klik
    container.onclick = (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      handleWorkspaceAction(btn.dataset.act, btn.dataset);
    };

    renderWorkspaceTab(container.querySelector('#ws-tab-content'));
  }

  function renderWorkspaceTab(target) {
    if (!target) return;
    const tab = window.AppState.currentSubjectTab || 'alur';
    if (tab === 'alur') target.innerHTML = renderModulesTab();
    else if (tab === 'sas') target.innerHTML = renderSasTab();
    else if (tab === 'tp') target.innerHTML = renderTpTab();
    else if (tab === 'refleksi') target.innerHTML = renderRefleksiTab();
    else if (tab === 'override') target.innerHTML = renderOverrideTab();
    else if (tab === 'rekap') {
      if (typeof window.renderSubjectMasteryTab === 'function') {
        window.renderSubjectMasteryTab(target, window.AppState.workspace);
      } else {
        target.innerHTML = `<div class="alert-info">Modul Rekap Mapel sedang disiapkan di <code>js/analytics.js</code>.</div>`;
      }
    }
  }

  /* ---------------- RENDER TAB 1: ALUR MODUL & TOPIK (6 LANGKAH BAB) ---------------- */
  function renderModulesTab() {
    const ws = window.AppState.workspace;
    const mods = ws.modules || [];
    const sasItems = ws.sasItems || [];
    const canEdit = window.isTeacherOrAdmin();

    if (!mods.length) {
      return `
        <div class="empty-state">
          <div class="empty-icon">${window.icon('layers', 26)}</div>
          <h4>Belum ada modul / BAB pada ${window.esc(ws.subject)} (${window.esc(ws.kelas)})</h4>
          <p>${canEdit ? 'Mulai bangun alur belajar dengan membuat BAB pertama, lalu susun Asesmen Awal, Materi Ajar, Topik &amp; LKPD, Sumatif BAB, Remedial/Pengayaan, dan Refleksi.' : 'Guru belum memublikasikan modul ajar untuk kelas dan semester ini.'}</p>
          ${canEdit ? `<button type="button" class="btn btn-primary btn-sm mt-2" data-act="add-modul">${window.icon('plus', 15)} Buat Modul / BAB Pertama</button>` : ''}
        </div>`;
    }

    const renderStageBlock = (cls, stepNum, title, subtitle, addBtnHtml, contentHtml) => `
      <div class="bab-stage ${cls}">
        <div class="bab-stage-head">
          <div class="bab-stage-title">
            <span class="step-pill">Langkah ${stepNum}</span>
            <div>
              <div>${title}</div>
              ${subtitle ? `<div class="text-muted" style="font-size:13px;font-weight:500;">${subtitle}</div>` : ''}
            </div>
          </div>
          ${addBtnHtml || ''}
        </div>
        <div class="bab-stage-list">${contentHtml}</div>
      </div>`;

    const modulesHtml = mods.map((m, idx) => {
      const st = m.studentState;
      const items = m.items || [];
      const awalItems    = items.filter(i => i.itemType === 'ASESMEN_AWAL');
      const materiItems  = items.filter(i => i.itemType === 'MATERI');
      const directTopikItems = items.filter(i => i.itemType === 'LKPD');
      const sumatifItems = items.filter(i => i.itemType === 'SUMATIF_MODUL');
      const tindakItems  = items.filter(i => i.itemType === 'REMEDIAL_MODUL' || i.itemType === 'PENGAYAAN_MODUL');
      const reflItems    = items.filter(i => i.itemType === 'REFLEKSI_SISWA');
      const guruRefs     = (ws.reflections || []).filter(r => r.modulId === m.modulId && r.tipe !== 'REFLEKSI_SISWA');
      const schedTxt = (m.startAt || m.endAt)
        ? `${m.startReadable !== '-' ? m.startReadable : 'Sekarang'} s.d. ${m.endReadable !== '-' ? m.endReadable : 'Tanpa batas'}`
        : '';

      const renderRows = (arr) => arr.map(it => renderActivityRow(it)).filter(Boolean).join('');
      const awalHtml    = renderRows(awalItems);
      const materiHtml  = renderRows(materiItems);
      const directLkpdHtml = renderRows(directTopikItems);
      const sumatifHtml = renderRows(sumatifItems);
      const tindakHtml  = renderRows(tindakItems);
      const reflHtml    = renderRows(reflItems);
      const topicsHtml  = (m.topics || []).map((t, tIdx) => {
        const topicRows = renderRows(t.items || []);
        return `
          <div class="topic-box">
            <div class="topic-header">
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong style="font-size:15px;">Topik ${tIdx + 1}: ${window.esc(t.judul)}</strong>
                  <span class="badge ${t.modeUrutan === 'Berurutan' ? 'badge-warning' : 'badge-neutral'}">${window.esc(t.modeUrutan)}</span>
                  ${t.isActive === false ? `<span class="badge badge-danger">Nonaktif</span>` : ''}
                  ${t.studentProgress ? `<span class="badge badge-success">${t.studentProgress.done}/${t.studentProgress.total} selesai</span>` : ''}
                </div>
                ${t.deskripsi ? `<div class="text-muted mt-1" style="font-size:13.5px;">${window.esc(t.deskripsi)}</div>` : ''}
              </div>
              ${canEdit ? `
                <div class="btn-group">
                  <button type="button" class="btn ${t.isActive !== false ? 'btn-outline' : 'btn-success'} btn-xs" data-act="toggle-status" data-target-type="TOPIK" data-target-id="${window.esc(t.topikId)}" data-next-active="${t.isActive === false ? '1' : '0'}" title="${t.isActive === false ? 'Aktifkan topik untuk siswa' : 'Nonaktifkan topik sementara'}">${t.isActive === false ? 'Aktifkan' : 'Nonaktifkan'}</button>
                  <button type="button" class="btn btn-outline btn-xs" data-act="add-item" data-modul-id="${window.esc(m.modulId)}" data-topik-id="${window.esc(t.topikId)}" data-item-type="LKPD" data-scope="MODUL">${window.icon('plus', 12)} LKPD / Aktivitas</button>
                  <button type="button" class="btn btn-ghost btn-xs" data-act="edit-topik" data-topik-id="${window.esc(t.topikId)}" title="Edit Topik">${window.icon('edit', 14)}</button>
                  <button type="button" class="btn btn-ghost btn-xs" data-act="del-topik" data-topik-id="${window.esc(t.topikId)}" title="Arsipkan Topik" style="color:var(--danger-text);">${window.icon('trash', 14)}</button>
                </div>` : ''}
            </div>
            <div class="topic-items">
              ${topicRows || `<div class="text-muted" style="padding:8px 6px;font-size:13.5px;">Belum ada LKPD / aktivitas pada topik ini.</div>`}
            </div>
          </div>`;
      }).join('');

      const stage1 = (canEdit || awalHtml) ? renderStageBlock(
        'bab-stage-awal', 1, 'Asesmen Awal (Diagnostik)',
        'Kuis singkat untuk memetakan kesiapan belajar sebelum materi dimulai',
        canEdit ? `<button type="button" class="btn btn-outline btn-xs" data-act="add-item" data-modul-id="${window.esc(m.modulId)}" data-item-type="ASESMEN_AWAL" data-scope="MODUL">${window.icon('plus', 13)} Asesmen Awal / Kuis</button>` : '',
        awalHtml || `<div class="text-muted" style="font-size:13.5px;">Belum ada kuis asesmen awal. Klik tombol tambah untuk membuat kuis interaktif langsung di LMS.</div>`
      ) : '';

      const stage2 = (canEdit || materiHtml) ? renderStageBlock(
        'bab-stage-materi', 2, 'Materi Ajar',
        'Video YouTube, Video/Buku PDF Google Drive, Slide, atau tautan sumber belajar',
        canEdit ? `<button type="button" class="btn btn-outline btn-xs" data-act="add-item" data-modul-id="${window.esc(m.modulId)}" data-item-type="MATERI" data-scope="MODUL">${window.icon('plus', 13)} Materi Ajar</button>` : '',
        materiHtml || `<div class="text-muted" style="font-size:13.5px;">Belum ada materi ajar pada BAB ini.</div>`
      ) : '';

      const stage3 = (canEdit || topicsHtml || directLkpdHtml) ? renderStageBlock(
        'bab-stage-topik', 3, 'Topik Pembahasan &amp; LKPD',
        'Sub-topik materi lengkap dengan lembar kerja siswa (LKPD)',
        canEdit ? `<button type="button" class="btn btn-outline btn-xs" data-act="add-topik" data-modul-id="${window.esc(m.modulId)}">${window.icon('plus', 13)} Topik Baru</button>` : '',
        (topicsHtml + directLkpdHtml) || `<div class="text-muted" style="font-size:13.5px;">Belum ada topik. Klik "+ Topik Baru" lalu tambahkan LKPD di dalamnya.</div>`
      ) : '';

      const stage4 = (canEdit || sumatifHtml) ? renderStageBlock(
        'bab-stage-sumatif', 4, 'Asesmen Sumatif Akhir BAB',
        'Ujian akhir modul untuk mengukur ketuntasan Tujuan Pembelajaran (KKTP)',
        canEdit ? `<button type="button" class="btn btn-outline btn-xs" data-act="add-item" data-modul-id="${window.esc(m.modulId)}" data-item-type="SUMATIF_MODUL" data-scope="MODUL">${window.icon('plus', 13)} Sumatif BAB</button>` : '',
        sumatifHtml || `<div class="text-muted" style="font-size:13.5px;">Belum ada asesmen sumatif akhir BAB.</div>`
      ) : '';

      const stage5 = (canEdit || tindakHtml) ? renderStageBlock(
        'bab-stage-tindak', 5, 'Remedial &amp; Pengayaan',
        'Remedial otomatis terbuka jika nilai &lt; KKTP; Pengayaan terbuka jika sudah tuntas (&ge; KKTP)',
        canEdit ? `
          <div class="btn-group">
            <button type="button" class="btn btn-outline btn-xs" data-act="add-item" data-modul-id="${window.esc(m.modulId)}" data-item-type="REMEDIAL_MODUL" data-scope="MODUL">${window.icon('plus', 12)} Remedial</button>
            <button type="button" class="btn btn-outline btn-xs" data-act="add-item" data-modul-id="${window.esc(m.modulId)}" data-item-type="PENGAYAAN_MODUL" data-scope="MODUL">${window.icon('plus', 12)} Pengayaan</button>
          </div>` : '',
        tindakHtml || `<div class="text-muted" style="font-size:13.5px;">Opsional: tambahkan aktivitas Remedial dan/atau Pengayaan yang terhubung dengan Sumatif BAB.</div>`
      ) : '';

      const guruRefBox = (canEdit || guruRefs.length) ? `
        <div style="background:var(--surface);border:1px solid var(--border);border-radius:12px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div>
            <strong style="font-size:14px;">Refleksi Guru (${guruRefs.length})</strong>
            <div class="text-muted" style="font-size:13px;">${guruRefs.length ? window.esc((guruRefs[0].answers && guruRefs[0].answers.catatan) || guruRefs[0].tindakLanjut || 'Sudah ada catatan refleksi guru untuk BAB ini.') : 'Catat evaluasi pembelajaran guru &amp; tindak lanjut BAB ini.'}</div>
          </div>
          ${canEdit ? `<button type="button" class="btn btn-outline btn-xs" data-act="add-refleksi-modul" data-modul-id="${window.esc(m.modulId)}">${window.icon('edit', 13)} Isi Refleksi Guru</button>` : ''}
        </div>` : '';

      const stage6 = (canEdit || reflHtml || guruRefs.length) ? renderStageBlock(
        'bab-stage-refleksi', 6, 'Refleksi Siswa &amp; Guru',
        'Umpan balik pemahaman siswa dan evaluasi guru setelah menyelesaikan BAB',
        canEdit ? `<button type="button" class="btn btn-outline btn-xs" data-act="add-item" data-modul-id="${window.esc(m.modulId)}" data-item-type="REFLEKSI_SISWA" data-scope="MODUL">${window.icon('plus', 13)} Refleksi Siswa</button>` : '',
        (reflHtml + guruRefBox) || `<div class="text-muted" style="font-size:13.5px;">Belum ada aktivitas refleksi siswa pada BAB ini.</div>`
      ) : '';

      return `
        <article class="module-card">
          <div class="module-header">
            <div style="flex:1;min-width:250px;">
              <div class="module-title-row">
                <span class="module-num">${idx + 1}</span>
                <h3 style="font-size:18px;font-weight:800;">${window.esc(m.judul)}</h3>
                <span class="badge badge-neutral">${window.esc(m.semester)} ${window.esc(m.tahunAjaran)}</span>
                <span class="badge ${m.modeUrutan === 'Berurutan' ? 'badge-warning' : 'badge-info'}">${m.modeUrutan === 'Berurutan' ? 'Alur Berurutan' : 'Alur Bebas'}</span>
                ${m.isActive === false ? `<span class="badge badge-danger">BAB Nonaktif</span>` : ''}
                ${st && st.locked ? `<span class="badge badge-danger">${window.icon('lock', 12)} Terkunci</span>` : ''}
                ${st && st.completed ? `<span class="badge badge-success">${window.icon('checkCircle', 12)} Selesai</span>` : ''}
              </div>
              ${schedTxt ? `<div class="text-muted mt-1" style="display:flex;align-items:center;gap:6px;font-size:13.5px;">${window.icon('clock', 14)} ${window.esc(schedTxt)}</div>` : ''}
              ${st && st.lockReason ? `<div class="mt-1" style="color:var(--danger-text);font-weight:700;font-size:13.5px;">${window.esc(st.lockReason)}</div>` : ''}
              ${(m.tpList || []).length ? `
                <div class="mt-1" style="display:flex;flex-wrap:wrap;gap:6px;">
                  ${m.tpList.map(t => `<span class="badge badge-primary" title="${window.esc(t.deskripsi)}">${window.esc(t.kodeTp)}</span>`).join('')}
                </div>` : ''}
            </div>

            <div class="btn-group">
              ${st ? `
                <div style="min-width:145px;margin-right:6px;">
                  <div style="font-size:12.5px;font-weight:700;color:var(--text-muted);text-align:right;margin-bottom:4px;">${st.doneItems}/${st.totalItems} (${st.progressPct}%)</div>
                  <div class="progress-track"><div class="progress-fill" style="width:${st.progressPct}%;"></div></div>
                </div>` : ''}
              ${canEdit ? `
                <button type="button" class="btn ${m.isActive !== false ? 'btn-outline' : 'btn-success'} btn-xs" data-act="toggle-status" data-target-type="MODUL" data-target-id="${window.esc(m.modulId)}" data-next-active="${m.isActive === false ? '1' : '0'}" title="${m.isActive === false ? 'Aktifkan BAB untuk siswa' : 'Nonaktifkan BAB sementara'}">${m.isActive === false ? 'Aktifkan BAB' : 'Nonaktifkan'}</button>
                <button type="button" class="btn btn-outline btn-xs" data-act="add-topik" data-modul-id="${window.esc(m.modulId)}">${window.icon('plus', 13)} Topik</button>
                <button type="button" class="btn btn-outline btn-xs" data-act="add-item" data-modul-id="${window.esc(m.modulId)}" data-scope="MODUL">${window.icon('plus', 13)} Aktivitas</button>
                <button type="button" class="btn btn-ghost btn-xs" data-act="edit-modul" data-modul-id="${window.esc(m.modulId)}" title="Edit Modul">${window.icon('edit', 14)}</button>
                <button type="button" class="btn btn-ghost btn-xs" data-act="dup-modul" data-modul-id="${window.esc(m.modulId)}" title="Duplikasi Modul">${window.icon('copy', 14)}</button>
                <button type="button" class="btn btn-ghost btn-xs" data-act="del-modul" data-modul-id="${window.esc(m.modulId)}" title="Arsipkan Modul" style="color:var(--danger-text);">${window.icon('trash', 14)}</button>
              ` : ''}
            </div>
          </div>

          <div class="module-body">
            ${(m.tataCara || m.tujuanPembelajaran || m.petaKonsep || m.materiPokok) ? `
              <details style="background:var(--surface-2);border:1px solid var(--border);border-radius:12px;padding:12px 16px;">
                <summary style="cursor:pointer;font-size:14.5px;font-weight:700;color:var(--primary-text);">Panduan, Tujuan Pembelajaran &amp; Peta Konsep</summary>
                <div class="form-row mt-2" style="font-size:14px;">
                  ${m.tataCara ? `<div><strong>Tata Cara Pengerjaan</strong><div class="text-muted mt-1" style="white-space:pre-line;">${window.esc(m.tataCara)}</div></div>` : ''}
                  ${m.tujuanPembelajaran ? `<div><strong>Tujuan Pembelajaran</strong><div class="text-muted mt-1" style="white-space:pre-line;">${window.esc(m.tujuanPembelajaran)}</div></div>` : ''}
                  ${m.petaKonsep ? `<div><strong>Peta Konsep</strong><div class="text-muted mt-1" style="white-space:pre-line;">${window.esc(m.petaKonsep)}</div></div>` : ''}
                  ${m.materiPokok ? `<div><strong>Materi Pokok</strong><div class="text-muted mt-1" style="white-space:pre-line;">${window.esc(m.materiPokok)}</div></div>` : ''}
                </div>
              </details>` : ''}

            ${stage1}
            ${stage2}
            ${stage3}
            ${stage4}
            ${stage5}
            ${stage6}
          </div>
        </article>`;
    }).join('');

    const sasSummaryCard = (sasItems.length || canEdit) ? `
      <div class="card mt-4" style="border:1.5px solid #fde68a;background:linear-gradient(180deg, #fffdf5 0%, var(--surface) 100%);">
        <div class="card-header">
          <div>
            <h3 class="card-title" style="display:flex;align-items:center;gap:8px;">
              ${window.icon('award', 20)} Tahap Akhir Semester — Sumatif Akhir Semester (SAS)
            </h3>
            <p class="card-sub">Evaluasi akhir semester setelah seluruh BAB tuntas, lengkap dengan ketercapaian TP &amp; analisis butir soal.</p>
          </div>
          <div class="btn-group">
            ${canEdit ? `<button type="button" class="btn btn-primary btn-sm" data-act="add-sas">${window.icon('plus', 14)} Tambah SAS</button>` : ''}
            ${canEdit ? `<button type="button" class="btn btn-outline btn-sm" data-act="open-sumatif-analytics" data-subject="${window.esc(ws.subject)}">${window.icon('chart', 14)} Analitik TP &amp; Butir</button>` : ''}
          </div>
        </div>
        ${sasItems.length ? `<div class="bab-stage-list">${sasItems.map(it => renderActivityRow(it)).filter(Boolean).join('')}</div>` : `<div class="text-muted" style="font-size:14px;">Belum ada paket Sumatif Akhir Semester (SAS) yang ditautkan.</div>`}
      </div>` : '';

    return modulesHtml + sasSummaryCard;
  }

  function renderActivityRow(it) {
    const meta      = ITEM_META[it.itemType] || ITEM_META.MATERI;
    const isStudent = window.getUserRole() === 'Siswa';
    const canEdit   = window.isTeacherOrAdmin();
    const st        = it.studentState;
    const cs        = it.classStats;
    const cfg       = it.config || {};

    // Sembunyikan remedial bila tidak wajib bagi siswa tersebut
    if (isStudent && st && st.remedialHidden) return '';

    const isNativeQuiz = (it.itemType === 'ASESMEN_AWAL' || it.itemType === 'PENGAYAAN_MODUL') && cfg.quizMode === 'NATIVE';
    const hasQuizQuestions = Array.isArray(cfg.questions) && cfg.questions.length > 0;
    const rawScore = st ? resolveStudentScoreDisplay(it) : '';
    const scoreMeta = st && rawScore !== '' && rawScore !== null ? window.getScoreMeta(rawScore, it.kktp) : null;
    const effUrl = it.effectiveUrl || it.url || '';
    const archiveUrl = (st && st.submissionId && effUrl)
      ? window.buildSubmissionLink(effUrl, st.submissionId, 'siswa')
      : '';
    const isEmbedMateri = Boolean(effUrl) && !isNativeQuiz && (it.itemType === 'MATERI' || it.itemType === 'PENGAYAAN_MODUL') && cfg.viewMode !== 'EXTERNAL';
    const savedQuizInfo = (st && st.answersJson && typeof st.answersJson === 'object') ? st.answersJson : null;

    const statusBadge = (() => {
      if (!isStudent || !st) return '';
      if (st.locked) return `<span class="badge badge-danger">${window.icon('lock', 12)} Terkunci</span>`;
      if (st.remedialRequired && !st.completed) return `<span class="badge badge-danger">Wajib Remedial</span>`;
      if (st.completed) {
        if (scoreMeta && scoreMeta.kind !== 'empty') {
          return `<span class="badge ${scoreMeta.badgeClass}">Nilai: ${window.esc(scoreMeta.display)}</span>`;
        }
        return `<span class="badge badge-success">${window.icon('check', 12)} ${window.esc(st.gradeStatus || 'Selesai')}</span>`;
      }
      return `<span class="badge badge-neutral">Belum dikerjakan</span>`;
    })();

    const readinessBadge = (isStudent && st && st.completed && savedQuizInfo && savedQuizInfo.readiness)
      ? `<span class="badge badge-info">${window.esc(savedQuizInfo.readiness)}</span>`
      : '';

    const teacherStat = (!isStudent && cs)
      ? (cs.avgScore !== undefined
          ? `<span class="badge badge-info">${cs.doneCount}/${cs.totalStudents} kirim &bull; Rata ${cs.avgScore} &bull; Tuntas ${cs.tuntasPct}%</span>`
          : `<span class="badge badge-neutral">${cs.doneCount}/${cs.totalStudents} selesai</span>`)
      : '';

    const modeBadge = isNativeQuiz
      ? `<span class="badge badge-purple">Kuis Interaktif (${hasQuizQuestions ? cfg.questions.length : 0} soal)</span>`
      : (isEmbedMateri ? `<span class="badge badge-neutral">Tampil di LMS</span>` : '');

    return `
      <div class="activity-row ${st && st.completed ? 'is-done' : ''} ${st && st.locked ? 'is-locked' : ''}">
        <div class="activity-main">
          <div class="activity-type-ico" style="background:${meta.bg};color:${meta.color};">
            ${window.icon(meta.icon, 19)}
          </div>
          <div style="min-width:0;flex:1;">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="font-size:15px;">${window.esc(it.judul)}</strong>
              <span class="badge ${meta.badge}">${meta.label}</span>
              ${!isStudent && it.isActive === false ? `<span class="badge badge-danger">Nonaktif</span>` : ''}
              ${modeBadge}
              ${it.refId ? `<span class="badge badge-neutral" title="ID Katalog Terhubung">${window.esc(it.refId)}</span>` : ''}
              ${statusBadge}
              ${readinessBadge}
              ${teacherStat}
            </div>
            ${it.deskripsi ? `<div class="text-muted mt-1" style="font-size:13.5px;">${window.esc(it.deskripsi)}</div>` : ''}
            ${st && st.lockReason ? `<div style="font-size:13px;color:var(--danger-text);font-weight:700;margin-top:4px;">${window.esc(st.lockReason)}</div>` : ''}
            ${(it.startAt || it.endAt) && (it.scope === 'SAS' || it.itemType === 'SUMATIF_MODUL' || it.itemType === 'SAS' || it.itemType === 'REMEDIAL_SAS') ? `<div class="text-soft" style="font-size:12.5px;margin-top:3px;">Jadwal: ${window.esc(it.startReadable)} s.d. ${window.esc(it.endReadable)}</div>` : ''}
          </div>
        </div>

        <div class="btn-group">
          ${isStudent ? `
            ${(!st || !st.locked) ? `
              ${it.itemType === 'REFLEKSI_SISWA' ? `
                <button type="button" class="btn btn-primary btn-xs" data-act="open-refleksi-siswa" data-item-id="${window.esc(it.itemId)}" data-modul-id="${window.esc(it.modulId)}">${st && st.completed ? 'Lihat / Edit Refleksi' : 'Isi Refleksi'}</button>
              ` : isNativeQuiz && hasQuizQuestions ? `
                <button type="button" class="btn btn-primary btn-xs" data-act="open-quiz" data-item-id="${window.esc(it.itemId)}">${window.icon('spark', 13)} ${st && st.completed ? 'Lihat Hasil Kuis' : 'Mulai Kuis'}</button>
              ` : isEmbedMateri ? `
                <button type="button" class="btn btn-primary btn-xs" data-act="open-materi" data-item-id="${window.esc(it.itemId)}">${window.icon('book', 13)} Lihat Materi</button>
              ` : `
                ${effUrl ? `<a class="btn btn-primary btn-xs" href="${window.esc(archiveUrl || effUrl)}" target="_blank" rel="noopener">${window.icon('external', 13)} ${archiveUrl ? 'Lihat Hasil' : 'Buka'}</a>` : ''}
                ${(it.itemType === 'MATERI' || it.itemType === 'PENGAYAAN_MODUL' || (it.itemType === 'ASESMEN_AWAL' && !it.refId)) ? `
                  <button type="button" class="btn ${st && st.completed ? 'btn-outline' : 'btn-success'} btn-xs" data-act="mark-done" data-item-id="${window.esc(it.itemId)}" data-modul-id="${window.esc(it.modulId)}">${window.icon('check', 13)} ${st && st.completed ? 'Sudah Selesai' : 'Tandai Selesai'}</button>
                ` : ''}
              `}
            ` : ''}
          ` : `
            ${isNativeQuiz ? `
              ${hasQuizQuestions ? `<button type="button" class="btn btn-outline btn-xs" data-act="open-quiz" data-item-id="${window.esc(it.itemId)}">${window.icon('compass', 13)} Pratinjau</button>` : ''}
              <button type="button" class="btn btn-primary btn-xs" data-act="quiz-results" data-item-id="${window.esc(it.itemId)}">${window.icon('chart', 13)} Hasil Kuis</button>
              ${canEdit ? `<button type="button" class="btn btn-outline btn-xs" data-act="edit-quiz" data-item-id="${window.esc(it.itemId)}">${window.icon('spark', 13)} Kelola Soal</button>` : ''}
            ` : isEmbedMateri ? `
              <button type="button" class="btn btn-outline btn-xs" data-act="open-materi" data-item-id="${window.esc(it.itemId)}">${window.icon('book', 13)} Pratinjau Materi</button>
            ` : `
              ${effUrl ? `<a class="btn btn-outline btn-xs" href="${window.esc(effUrl)}" target="_blank" rel="noopener">${window.icon('external', 13)} Buka</a>` : ''}
            `}
            ${(it.itemType === 'SUMATIF_MODUL' || it.itemType === 'SAS') && it.refId ? `
              <button type="button" class="btn btn-outline btn-xs" data-act="open-sumatif-analytics" data-subject="${window.esc(it.subject || '')}" data-ref-id="${window.esc(it.refId)}" title="Lihat Analisis Butir &amp; TP">${window.icon('chart', 13)} Analitik</button>
            ` : ''}
            ${canEdit ? `
              <button type="button" class="btn ${it.isActive !== false ? 'btn-outline' : 'btn-success'} btn-xs" data-act="toggle-status" data-target-type="ITEM" data-target-id="${window.esc(it.itemId)}" data-next-active="${it.isActive === false ? '1' : '0'}" title="${it.isActive === false ? 'Aktifkan aktivitas untuk siswa' : 'Nonaktifkan sementara'}">${it.isActive === false ? 'Aktifkan' : 'Nonaktifkan'}</button>
              <button type="button" class="btn btn-ghost btn-xs" data-act="edit-item" data-item-id="${window.esc(it.itemId)}" title="Edit Aktivitas">${window.icon('edit', 14)}</button>
              <button type="button" class="btn btn-ghost btn-xs" data-act="del-item" data-item-id="${window.esc(it.itemId)}" title="Hapus Aktivitas" style="color:var(--danger-text);">${window.icon('trash', 14)}</button>
            ` : ''}
          `}
        </div>
      </div>`;
  }

  /* ---------------- RENDER TAB 2: SAS ---------------- */
  function renderSasTab() {
    const ws = window.AppState.workspace;
    const sas = ws.sasItems || [];
    const canEdit = window.isTeacherOrAdmin();

    if (!sas.length) {
      return `
        <div class="empty-state">
          <div class="empty-icon">${window.icon('award', 26)}</div>
          <h4>Belum ada Sumatif Akhir Semester (SAS)</h4>
          <p>Tambahkan SAS atau Remedial SAS beserta cakupan modul yang diujikan.</p>
          ${canEdit ? `<button type="button" class="btn btn-primary btn-sm mt-2" data-act="add-sas">${window.icon('plus', 15)} Tambah SAS</button>` : ''}
        </div>`;
    }

    return `<div class="card">${sas.map(it => {
      const modNames = (it.coveredModulIds || []).map(id => {
        const mm = findModulById(id);
        return mm ? mm.judul : id;
      });
      return `
        <div style="margin-bottom:10px;">
          ${renderActivityRow(it)}
          ${modNames.length ? `<div class="text-muted" style="font-size:12px;padding:4px 12px;">Cakupan modul: ${modNames.map(window.esc).join(', ')} &bull; KKTP: <strong>${it.kktp}</strong> &bull; Remedial: <strong>${window.esc(it.remedialPolicy)}</strong></div>` : ''}
        </div>`;
    }).join('')}</div>`;
  }

  /* ---------------- RENDER TAB 3: MASTER TP ---------------- */
  function renderTpTab() {
    const ws = window.AppState.workspace;
    const tps = ws.tpList || [];
    const canEdit = window.isTeacherOrAdmin();

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Master Tujuan Pembelajaran (TP)</h3>
            <p class="card-sub">${window.esc(ws.subject)} &bull; ${window.esc(ws.kelas)}</p>
          </div>
          ${canEdit ? `<button type="button" class="btn btn-primary btn-sm" data-act="add-tp">${window.icon('plus', 14)} Tambah TP</button>` : ''}
        </div>
        ${!tps.length ? `<div class="text-muted text-center" style="padding:24px;">Belum ada TP tercatat.</div>` : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Kode TP</th><th>Deskripsi</th><th>Modul Terkait</th><th>Semester / TA</th>${canEdit ? '<th class="text-right">Aksi</th>' : ''}</tr>
              </thead>
              <tbody>
                ${tps.map(t => {
                  const mm = t.modulId ? findModulById(t.modulId) : null;
                  return `
                    <tr>
                      <td><span class="badge badge-primary">${window.esc(t.kodeTp)}</span></td>
                      <td>${window.esc(t.deskripsi)}</td>
                      <td>${mm ? window.esc(mm.judul) : '<span class="text-soft">Umum</span>'}</td>
                      <td>${window.esc(t.semester)} ${window.esc(t.tahunAjaran)}</td>
                      ${canEdit ? `
                        <td class="text-right">
                          <button type="button" class="btn btn-ghost btn-xs" data-act="edit-tp" data-tp-id="${window.esc(t.tpId)}">${window.icon('edit', 13)}</button>
                          <button type="button" class="btn btn-ghost btn-xs" data-act="del-tp" data-tp-id="${window.esc(t.tpId)}" style="color:var(--danger-text);">${window.icon('trash', 13)}</button>
                        </td>` : ''}
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>`}
      </div>`;
  }

  /* ---------------- RENDER TAB 4: REFLEKSI ---------------- */
  function renderRefleksiTab() {
    const ws = window.AppState.workspace;
    const refs = ws.reflections || [];
    const canEdit = window.isTeacherOrAdmin();

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Refleksi Pembelajaran &amp; Tindak Lanjut</h3>
            <p class="card-sub">Catatan siswa, refleksi guru, dan evaluasi ketercapaian TP</p>
          </div>
          <div class="btn-group">
            ${canEdit
              ? `<button type="button" class="btn btn-primary btn-sm" data-act="add-refleksi-guru">${window.icon('plus', 14)} Isi Refleksi Guru / TP</button>`
              : `<button type="button" class="btn btn-primary btn-sm" data-act="open-refleksi-siswa">${window.icon('plus', 14)} Kirim Refleksi Saya</button>`}
          </div>
        </div>
        ${!refs.length ? `<div class="text-muted text-center" style="padding:24px;">Belum ada catatan refleksi.</div>` : `
          <div style="display:flex;flex-direction:column;gap:12px;">
            ${refs.map(r => {
              const mm = r.modulId ? findModulById(r.modulId) : null;
              const ans = r.answers || {};
              return `
                <div style="border:1px solid var(--border);border-radius:12px;padding:14px 16px;background:var(--surface-2);">
                  <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:6px;">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <strong>${window.esc(r.nama)}</strong>
                      <span class="badge ${r.tipe === 'REFLEKSI_SISWA' ? 'badge-success' : 'badge-purple'}">${window.esc(r.tipe)}</span>
                      ${mm ? `<span class="badge badge-neutral">${window.esc(mm.judul)}</span>` : ''}
                      ${r.rating ? `<span class="badge badge-warning">Skor ${r.rating}/5</span>` : ''}
                    </div>
                    <span class="text-soft" style="font-size:12px;">${window.formatDateWib(r.timestamp)}</span>
                  </div>
                  ${ans.catatan ? `<p style="font-size:13.5px;">${window.esc(ans.catatan)}</p>` : ''}
                  ${ans.paham ? `<div class="text-muted mt-1"><strong>Yang sudah dipahami:</strong> ${window.esc(ans.paham)}</div>` : ''}
                  ${ans.kesulitan ? `<div class="text-muted mt-1"><strong>Kesulitan:</strong> ${window.esc(ans.kesulitan)}</div>` : ''}
                  ${r.tindakLanjut ? `<div class="mt-1" style="font-size:12.5px;color:var(--primary-text);"><strong>Tindak Lanjut:</strong> ${window.esc(r.tindakLanjut)}</div>` : ''}
                </div>`;
            }).join('')}
          </div>`}
      </div>`;
  }

  /* ---------------- RENDER TAB 5: OVERRIDE SISWA ---------------- */
  function renderOverrideTab() {
    const ws = window.AppState.workspace;
    const list = ws.overrides || [];
    const canEdit = window.isTeacherOrAdmin();

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Buka Kunci &amp; Perpanjangan Khusus Siswa</h3>
            <p class="card-sub">Beri pengecualian deadline atau buka kunci prasyarat per siswa</p>
          </div>
          ${canEdit ? `<button type="button" class="btn btn-primary btn-sm" data-act="add-override">${window.icon('unlock', 14)} Tambah Override</button>` : ''}
        </div>
        ${!list.length ? `<div class="text-muted text-center" style="padding:24px;">Tidak ada kebijakan override aktif.</div>` : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr><th>Siswa</th><th>Target</th><th>Buka Kunci</th><th>Perpanjang Sampai</th><th>Alasan</th>${canEdit ? '<th class="text-right">Aksi</th>' : ''}</tr>
              </thead>
              <tbody>
                ${list.map(o => `
                  <tr>
                    <td><strong>${window.esc(o.nama || o.nisn)}</strong><div class="text-soft" style="font-size:11.5px;">${window.esc(o.nisn)}</div></td>
                    <td><span class="badge badge-neutral">${window.esc(o.targetType)}</span> <span class="text-muted">${window.esc(o.targetId)}</span></td>
                    <td>${o.unlockForce ? '<span class="badge badge-success">Ya</span>' : '<span class="badge badge-neutral">Tidak</span>'}</td>
                    <td>${window.esc(o.extendReadable || '-')}</td>
                    <td>${window.esc(o.reason || '-')}</td>
                    ${canEdit ? `<td class="text-right"><button type="button" class="btn btn-ghost btn-xs" data-act="del-override" data-override-id="${window.esc(o.overrideId)}" style="color:var(--danger-text);">${window.icon('trash', 13)} Cabut</button></td>` : ''}
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>`}
      </div>`;
  }

  /* ---------------- PENGATUR AKSI ---------------- */
  async function handleWorkspaceAction(act, data) {
    const ws = window.AppState.workspace;
    if (!ws) return;

    if (act === 'reload-ws') return window.renderSubjectView(ws.subject);
    if (act === 'toggle-status') {
      const nextActive = data.nextActive === '1';
      await window.apiPost('toggleLmsStatus', {
        targetType: data.targetType,
        targetId: data.targetId,
        isActive: nextActive
      }, { loadingText: nextActive ? 'Mengaktifkan...' : 'Menonaktifkan...' });
      window.toast(nextActive ? 'Berhasil diaktifkan untuk siswa.' : 'Berhasil dinonaktifkan (disembunyikan dari siswa).', 'success');
      return window.renderSubjectView(ws.subject);
    }
    if (act === 'add-modul') return openModulModal(null);
    if (act === 'edit-modul') return openModulModal(findModulById(data.modulId));
    if (act === 'dup-modul') return openDuplicateModulModal(findModulById(data.modulId));
    if (act === 'del-modul') {
      const ok = await window.confirmDialog({
        title: 'Arsipkan Modul',
        message: 'Modul akan diarsipkan dari daftar aktif. Riwayat nilai siswa tetap aman.',
        okText: 'Ya, Arsipkan', okClass: 'btn-danger'
      });
      if (!ok) return;
      await window.apiPost('deleteModul', { modulId: data.modulId }, { loadingText: 'Mengarsipkan modul...' });
      window.toast('Modul berhasil diarsipkan.', 'success');
      return window.renderSubjectView(ws.subject);
    }

    if (act === 'add-topik') return openTopikModal(null, data.modulId);
    if (act === 'edit-topik') return openTopikModal(findTopikById(data.topikId), null);
    if (act === 'del-topik') {
      const ok = await window.confirmDialog({ title: 'Arsipkan Topik', message: 'Arsipkan topik ini?', okText: 'Ya, Arsipkan', okClass: 'btn-danger' });
      if (!ok) return;
      await window.apiPost('deleteTopik', { topikId: data.topikId }, { loadingText: 'Mengarsipkan topik...' });
      window.toast('Topik diarsipkan.', 'success');
      return window.renderSubjectView(ws.subject);
    }

    if (act === 'add-item') return openItemModal(null, { scope: data.scope || 'MODUL', modulId: data.modulId || '', topikId: data.topikId || '', itemType: data.itemType || '' });
    if (act === 'add-sas') return openItemModal(null, { scope: 'SAS', modulId: '', topikId: '', itemType: 'SAS' });
    if (act === 'edit-item') return openItemModal(findItemById(data.itemId), {});
    if (act === 'open-quiz') {
      const it = findItemById(data.itemId);
      if (!it || typeof window.openQuizRunnerModal !== 'function') return;
      return window.openQuizRunnerModal(it, { onCompleted: () => window.renderSubjectView(ws.subject) });
    }
    if (act === 'quiz-results') {
      const it = findItemById(data.itemId);
      if (!it || typeof window.openQuizResultsModal !== 'function') return;
      return window.openQuizResultsModal(it);
    }
    if (act === 'edit-quiz') {
      const it = findItemById(data.itemId);
      if (!it || typeof window.openQuizBuilderModal !== 'function') return;
      return window.openQuizBuilderModal({
        initialConfig: it.config || {},
        title: `Kelola Soal Kuis: ${it.judul}`,
        onSave: async (finalCfg) => {
          await window.apiPost('saveItem', {
            itemId: it.itemId,
            scope: it.scope || 'MODUL',
            subject: it.subject || ws.subject,
            kelas: it.kelas || ws.kelas,
            semester: it.semester || (ws.semester !== 'ALL' ? ws.semester : 'Ganjil'),
            tahunAjaran: it.tahunAjaran || (ws.tahunAjaran !== 'ALL' ? ws.tahunAjaran : window.LMS_CONFIG.DEFAULT_TA),
            modulId: it.modulId || '',
            topikId: it.topikId || '',
            itemType: it.itemType,
            urutan: it.urutan || 1,
            judul: it.judul,
            deskripsi: it.deskripsi || '',
            url: it.url || '',
            refId: it.refId || '',
            kktp: it.kktp || window.LMS_CONFIG.DEFAULT_KKTP,
            remedialPolicy: it.remedialPolicy || 'MAX_KKTP',
            linkedItemId: it.linkedItemId || '',
            coveredModulIds: it.coveredModulIds || [],
            startAt: it.startAt || '',
            endAt: it.endAt || '',
            lockRule: it.lockRule || 'BEBAS',
            minReadSec: it.minReadSec || 0,
            config: finalCfg
          }, { loadingText: 'Menyimpan bank soal kuis...' });
          window.toast('Soal kuis berhasil disimpan!', 'success');
          window.renderSubjectView(ws.subject);
        }
      });
    }
    if (act === 'open-materi') {
      const it = findItemById(data.itemId);
      if (!it || typeof window.openMaterialViewerModal !== 'function') return;
      return window.openMaterialViewerModal(it, { onCompleted: () => window.renderSubjectView(ws.subject) });
    }
    if (act === 'open-sumatif-analytics') {
      if (typeof window.openAnalyticsForPackage === 'function') {
        return window.openAnalyticsForPackage(data.subject || ws.subject, data.refId || 'ALL', ws.kelas);
      }
      return window.navigateTo('analytics');
    }
    if (act === 'del-item') {
      const ok = await window.confirmDialog({ title: 'Arsipkan Aktivitas', message: 'Aktivitas akan diarsipkan dari modul.', okText: 'Ya, Arsipkan', okClass: 'btn-danger' });
      if (!ok) return;
      await window.apiPost('deleteItem', { itemId: data.itemId }, { loadingText: 'Mengarsipkan...' });
      window.toast('Aktivitas berhasil diarsipkan.', 'success');
      return window.renderSubjectView(ws.subject);
    }

    if (act === 'add-tp') return openTpModal(null);
    if (act === 'edit-tp') return openTpModal((ws.tpList || []).find(t => t.tpId === data.tpId) || null);
    if (act === 'del-tp') {
      const ok = await window.confirmDialog({ title: 'Hapus TP', message: 'Hapus Tujuan Pembelajaran ini?', okText: 'Ya, Hapus', okClass: 'btn-danger' });
      if (!ok) return;
      await window.apiPost('deleteMasterTP', { tpId: data.tpId }, { loadingText: 'Menghapus TP...' });
      window.toast('TP dihapus.', 'success');
      return window.renderSubjectView(ws.subject);
    }

    if (act === 'mark-done') {
      const ok = await window.confirmDialog({ title: 'Tandai Selesai', message: 'Apakah Anda sudah selesai mempelajari aktivitas ini?', okText: 'Ya, Selesai' });
      if (!ok) return;
      await window.apiPost('markItemProgress', { itemId: data.itemId, modulId: data.modulId || '', status: 'Selesai' }, { loadingText: 'Menyimpan progres...' });
      window.toast('Progres belajar tersimpan!', 'success');
      return window.renderSubjectView(ws.subject);
    }

    if (act === 'open-refleksi-siswa') return openRefleksiModal('REFLEKSI_SISWA', data.modulId || '', data.itemId || '');
    if (act === 'add-refleksi-guru') return openRefleksiModal('REFLEKSI_GURU', '', '');
    if (act === 'add-refleksi-modul') return openRefleksiModal('REFLEKSI_GURU', data.modulId || '', '');

    if (act === 'add-override') return openOverrideModal();
    if (act === 'del-override') {
      const ok = await window.confirmDialog({ title: 'Cabut Override', message: 'Cabut kebijakan buka kunci / perpanjangan ini?', okText: 'Ya, Cabut', okClass: 'btn-danger' });
      if (!ok) return;
      await window.apiPost('deleteStudentOverride', { overrideId: data.overrideId }, { loadingText: 'Mencabut override...' });
      window.toast('Override dicabut.', 'success');
      return window.renderSubjectView(ws.subject);
    }
  }

  /* ---------------- MODAL: MODUL ---------------- */
  function openModulModal(mod) {
    const ws = window.AppState.workspace;
    const isEdit = Boolean(mod);
    window.openModal({
      title: isEdit ? 'Edit Modul Ajar' : 'Buat Modul Ajar Baru',
      size: 'lg',
      bodyHtml: `
        <form id="frm-modul">
          <div class="form-row">
            <div class="form-group">
              <label>Judul Modul *</label>
              <input id="m-judul" type="text" value="${window.esc(mod?.judul || '')}" placeholder="Contoh: Modul 1 — Pola Gambar & Bilangan" required />
            </div>
            <div class="form-group">
              <label>Urutan</label>
              <input id="m-urutan" type="number" min="1" value="${mod?.urutan || ((ws.modules || []).length + 1)}" />
            </div>
          </div>
          <div class="form-row-3">
            <div class="form-group">
              <label>Semester</label>
              <select id="m-sem">
                ${window.LMS_CONFIG.SEMESTERS.map(s => `<option value="${s}" ${(mod?.semester || (ws.semester !== 'ALL' ? ws.semester : 'Ganjil')) === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label>Tahun Ajaran</label>
              <input id="m-ta" type="text" value="${window.esc(mod?.tahunAjaran || window.LMS_CONFIG.DEFAULT_TA)}" />
            </div>
            <div class="form-group">
              <label>Mode Urutan</label>
              <select id="m-mode">
                <option value="Berurutan" ${(!mod || mod.modeUrutan === 'Berurutan') ? 'selected' : ''}>Berurutan (Wajib Selesai Bertahap)</option>
                <option value="Bebas" ${mod?.modeUrutan === 'Bebas' ? 'selected' : ''}>Bebas</option>
              </select>
            </div>
          </div>
          <div class="form-row-3">
            <div class="form-group"><label>Mulai (WIB)</label><input id="m-start" type="datetime-local" value="${window.esc(mod?.startAt || '')}" /></div>
            <div class="form-group"><label>Batas Waktu (WIB)</label><input id="m-end" type="datetime-local" value="${window.esc(mod?.endAt || '')}" /></div>
            <div class="form-group"><label>Status BAB</label>
              <select id="m-active">
                <option value="1" ${(!mod || mod.isActive !== false) ? 'selected' : ''}>Aktif (Tampil untuk Siswa)</option>
                <option value="0" ${mod && mod.isActive === false ? 'selected' : ''}>Nonaktif (Sembunyikan)</option>
              </select>
            </div>
          </div>
          <div class="form-group"><label>Tata Cara Pengerjaan</label><textarea id="m-tata" rows="2">${window.esc(mod?.tataCara || '')}</textarea></div>
          <div class="form-group"><label>Tujuan Pembelajaran</label><textarea id="m-tp" rows="2">${window.esc(mod?.tujuanPembelajaran || '')}</textarea></div>
          <div class="form-row">
            <div class="form-group"><label>Peta Konsep</label><textarea id="m-peta" rows="2">${window.esc(mod?.petaKonsep || '')}</textarea></div>
            <div class="form-group"><label>Materi Pokok</label><textarea id="m-pokok" rows="2">${window.esc(mod?.materiPokok || '')}</textarea></div>
          </div>
        </form>`,
      footerHtml: `<button type="button" class="btn btn-ghost" onclick="window.closeModal()">Batal</button><button type="button" class="btn btn-primary" id="btn-save-modul">Simpan Modul</button>`,
      onOpen: (body, foot) => {
        foot.querySelector('#btn-save-modul').onclick = async () => {
          const judul = body.querySelector('#m-judul').value.trim();
          if (!judul) return window.toast('Judul Modul wajib diisi.', 'warning');
          await window.apiPost('saveModul', {
            modulId: mod?.modulId || '',
            subject: ws.subject,
            kelas: ws.kelas,
            semester: body.querySelector('#m-sem').value,
            tahunAjaran: body.querySelector('#m-ta').value.trim(),
            urutan: Number(body.querySelector('#m-urutan').value || 1),
            judul,
            tataCara: body.querySelector('#m-tata').value.trim(),
            tujuanPembelajaran: body.querySelector('#m-tp').value.trim(),
            petaKonsep: body.querySelector('#m-peta').value.trim(),
            materiPokok: body.querySelector('#m-pokok').value.trim(),
            startAt: body.querySelector('#m-start').value,
            endAt: body.querySelector('#m-end').value,
            modeUrutan: body.querySelector('#m-mode').value,
            isActive: body.querySelector('#m-active').value === '1'
          }, { loadingText: 'Menyimpan modul...' });
          window.closeModal();
          window.toast('Modul berhasil disimpan!', 'success');
          window.renderSubjectView(ws.subject);
        };
      }
    });
  }

  /* ---------------- MODAL: DUPLIKASI MODUL ---------------- */
  function openDuplicateModulModal(mod) {
    if (!mod) return;
    const classes = getAllowedClassesForView();
    window.openModal({
      title: `Duplikasi Modul: ${mod.judul}`,
      size: 'md',
      bodyHtml: `
        <div class="form-group"><label>Judul Modul Baru</label><input id="dp-judul" type="text" value="${window.esc(mod.judul)} (Salinan)" /></div>
        <div class="form-row">
          <div class="form-group"><label>Kelas Tujuan</label><select id="dp-kelas">${classes.map(c => `<option value="${window.esc(c)}" ${c === mod.kelas ? 'selected' : ''}>${window.esc(c)}</option>`).join('')}</select></div>
          <div class="form-group"><label>Semester Tujuan</label><select id="dp-sem">${window.LMS_CONFIG.SEMESTERS.map(s => `<option value="${s}" ${s === mod.semester ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        </div>
        <div class="form-group"><label>Tahun Ajaran Tujuan</label><input id="dp-ta" type="text" value="${window.esc(mod.tahunAjaran)}" /></div>
        <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;"><input type="checkbox" id="dp-sched" /> Salin juga jadwal mulai &amp; batas waktu</label>`,
      footerHtml: `<button type="button" class="btn btn-ghost" onclick="window.closeModal()">Batal</button><button type="button" class="btn btn-primary" id="btn-do-dup">Duplikasi</button>`,
      onOpen: (body, foot) => {
        foot.querySelector('#btn-do-dup').onclick = async () => {
          await window.apiPost('duplicateModul', {
            sourceModulId: mod.modulId,
            newJudul: body.querySelector('#dp-judul').value.trim(),
            targetKelas: body.querySelector('#dp-kelas').value,
            targetSemester: body.querySelector('#dp-sem').value,
            targetTahunAjaran: body.querySelector('#dp-ta').value.trim(),
            copySchedule: body.querySelector('#dp-sched').checked
          }, { loadingText: 'Menduplikasi modul...' });
          window.closeModal();
          window.toast('Modul berhasil diduplikasi!', 'success');
          window.renderSubjectView(window.AppState.workspace.subject);
        };
      }
    });
  }

  /* ---------------- MODAL: TOPIK ---------------- */
  function openTopikModal(topik, modulId) {
    const mId = topik?.modulId || modulId;
    window.openModal({
      title: topik ? 'Edit Topik' : 'Tambah Topik di Modul',
      size: 'md',
      bodyHtml: `
        <div class="form-group"><label>Judul Topik *</label><input id="tpk-judul" type="text" value="${window.esc(topik?.judul || '')}" placeholder="Contoh: Topik 1 — Nilai Tempat Bilangan" required /></div>
        <div class="form-group"><label>Deskripsi</label><textarea id="tpk-desk" rows="2" placeholder="Ringkasan materi atau instruksi topik">${window.esc(topik?.deskripsi || '')}</textarea></div>
        <div class="form-row-3">
          <div class="form-group"><label>Urutan</label><input id="tpk-urut" type="number" min="1" value="${topik?.urutan || 1}" /></div>
          <div class="form-group"><label>Mode Urutan</label><select id="tpk-mode"><option value="Berurutan" ${(!topik || topik.modeUrutan === 'Berurutan') ? 'selected' : ''}>Berurutan</option><option value="Bebas" ${topik?.modeUrutan === 'Bebas' ? 'selected' : ''}>Bebas</option></select></div>
          <div class="form-group"><label>Status Topik</label><select id="tpk-active"><option value="1" ${(!topik || topik.isActive !== false) ? 'selected' : ''}>Aktif (Tampil ke Siswa)</option><option value="0" ${topik && topik.isActive === false ? 'selected' : ''}>Nonaktif (Sembunyikan)</option></select></div>
        </div>
        <div class="alert-info" style="font-size:13.5px;">Jadwal aktif topik otomatis mengikuti jadwal <strong>Modul / BAB induk</strong> dan terbuka bertahap setelah aktivitas sebelumnya selesai.</div>`,
      footerHtml: `<button type="button" class="btn btn-ghost" onclick="window.closeModal()">Batal</button><button type="button" class="btn btn-primary" id="btn-save-topik">Simpan Topik</button>`,
      onOpen: (body, foot) => {
        foot.querySelector('#btn-save-topik').onclick = async () => {
          const judul = body.querySelector('#tpk-judul').value.trim();
          if (!judul) return window.toast('Judul Topik wajib diisi.', 'warning');
          await window.apiPost('saveTopik', {
            topikId: topik?.topikId || '',
            modulId: mId,
            urutan: Number(body.querySelector('#tpk-urut').value || 1),
            judul,
            deskripsi: body.querySelector('#tpk-desk').value.trim(),
            startAt: '',
            endAt: '',
            modeUrutan: body.querySelector('#tpk-mode').value,
            isActive: body.querySelector('#tpk-active').value === '1'
          }, { loadingText: 'Menyimpan topik...' });
          window.closeModal();
          window.toast('Topik tersimpan!', 'success');
          window.renderSubjectView(window.AppState.workspace.subject);
        };
      }
    });
  }

  /* ---------------- MODAL: AKTIVITAS / ITEM / SAS ---------------- */
  function openItemModal(item, defaults = {}) {
    const ws = window.AppState.workspace;
    const scope = item?.scope || defaults.scope || 'MODUL';
    const curType = item?.itemType || defaults.itemType || (scope === 'SAS' ? 'SAS' : 'MATERI');
    const typeOptions = scope === 'SAS'
      ? ['SAS', 'REMEDIAL_SAS']
      : ['ASESMEN_AWAL', 'MATERI', 'LKPD', 'SUMATIF_MODUL', 'REMEDIAL_MODUL', 'PENGAYAAN_MODUL', 'REFLEKSI_SISWA'];

    const lkpdCat = window.AppState.lkpdCatalog || [];
    const sumCat  = window.AppState.sumatifCatalog || [];
    const modOpts = ws.modules || [];
    const curMod  = item?.modulId || defaults.modulId || '';
    const curTop  = item?.topikId || defaults.topikId || '';
    const covIds  = new Set(item?.coveredModulIds || []);
    const parentSumList = collectAllSumatifItems(scope);
    const itemConfig = JSON.parse(JSON.stringify(defaults.config || item?.config || {}));
    if (curType === 'ASESMEN_AWAL' && !item && !itemConfig.quizMode && !item?.url && !item?.refId) {
      itemConfig.quizMode = 'NATIVE';
    }
    const curQuizMode = itemConfig.quizMode || (curType === 'ASESMEN_AWAL' && !item?.url && !item?.refId ? 'NATIVE' : 'EXTERNAL');
    const curViewMode = itemConfig.viewMode || 'EMBED';
    const qCount = Array.isArray(itemConfig.questions) ? itemConfig.questions.length : 0;

    window.openModal({
      title: item?.itemId ? 'Edit Aktivitas' : (scope === 'SAS' ? 'Tambah Asesmen Akhir Semester' : 'Tambah Aktivitas ke Modul'),
      size: 'lg',
      bodyHtml: `
        <div class="form-row">
          <div class="form-group">
            <label>Jenis Aktivitas</label>
            <select id="it-type">${typeOptions.map(t => `<option value="${t}" ${t === curType ? 'selected' : ''}>${(ITEM_META[t] && ITEM_META[t].label) || t}</option>`).join('')}</select>
          </div>
          <div class="form-group">
            <label>Judul Aktivitas *</label>
            <input id="it-judul" type="text" value="${window.esc(item?.judul || '')}" placeholder="Contoh: Kuis Kesiapan Bab 1 / Video Materi / LKPD 3.1" />
          </div>
        </div>

        ${scope === 'MODUL' ? `
          <div class="form-row">
            <div class="form-group">
              <label>Modul</label>
              <select id="it-modul">${modOpts.map(m => `<option value="${window.esc(m.modulId)}" ${m.modulId === curMod ? 'selected' : ''}>${window.esc(m.judul)}</option>`).join('')}</select>
            </div>
            <div class="form-group">
              <label>Topik (Opsional)</label>
              <select id="it-topik"><option value="">— Di luar topik (utama modul) —</option></select>
            </div>
          </div>` : `
          <div class="form-group">
            <label>Cakupan Modul (centang modul yang diujikan)</label>
            <div style="display:flex;flex-wrap:wrap;gap:10px;padding:10px;border:1px solid var(--border);border-radius:10px;background:var(--surface-2);">
              ${modOpts.map(m => `<label style="display:flex;align-items:center;gap:6px;font-weight:600;font-size:13.5px;"><input type="checkbox" class="it-cov" value="${window.esc(m.modulId)}" ${covIds.has(m.modulId) ? 'checked' : ''} /> ${window.esc(m.judul)}</label>`).join('') || '<span class="text-muted">Belum ada modul.</span>'}
            </div>
          </div>`}

        <div id="it-quiz-box" class="hidden" style="background:var(--info-soft);border:1.5px solid #cfe2ff;border-radius:14px;padding:14px 16px;margin-bottom:14px;">
          <div class="form-row" style="align-items:end;margin-bottom:8px;">
            <div class="form-group" style="margin-bottom:0;">
              <label>Mode Penyajian Kuis</label>
              <select id="it-quiz-mode">
                <option value="NATIVE" ${curQuizMode === 'NATIVE' ? 'selected' : ''}>Kuis Interaktif Langsung di LMS (Rekomendasi)</option>
                <option value="EXTERNAL" ${curQuizMode !== 'NATIVE' ? 'selected' : ''}>Tautan Luar / Katalog Sumatif</option>
              </select>
            </div>
            <div id="it-quiz-builder-wrap" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
              <span class="badge badge-purple" id="it-quiz-count">${qCount} soal tersimpan</span>
              <button type="button" class="btn btn-primary btn-sm" id="btn-launch-quiz-builder">${window.icon('spark', 14)} ${qCount ? 'Edit Soal Kuis' : 'Susun Soal Kuis'}</button>
            </div>
          </div>
          <div class="text-muted" style="font-size:13px;">Guru dapat menulis soal langsung, mengunduh &amp; mengunggah <strong>Template Excel (.xlsx)</strong> (PG &amp; Benar/Salah), atau tempel teks di Editor Kuis.</div>
        </div>

        <div id="it-viewmode-wrap" class="form-group hidden">
          <label>Cara Membuka Materi</label>
          <select id="it-viewmode">
            <option value="EMBED" ${curViewMode !== 'EXTERNAL' ? 'selected' : ''}>Tampilkan Langsung di LMS (YouTube, Video/PDF/Buku Google Drive, Google Slides)</option>
            <option value="EXTERNAL" ${curViewMode === 'EXTERNAL' ? 'selected' : ''}>Buka di Tab Baru (Tautan Situs Luar)</option>
          </select>
        </div>

        <div id="it-ref-wrap" class="form-group hidden">
          <label>Tautkan dari Katalog (otomatis mengisi URL &amp; KKTP)</label>
          <select id="it-ref"></select>
        </div>

        <div id="it-url-row" class="form-row">
          <div class="form-group"><label>URL Sumber / Tautan (YouTube, Google Drive, Slides, atau Eksternal)</label><input id="it-url" type="url" value="${window.esc(item?.url || '')}" placeholder="https://..." /></div>
          <div class="form-group"><label>ID Referensi Katalog (manual)</label><input id="it-refid" type="text" value="${window.esc(item?.refId || '')}" placeholder="Otomatis terisi dari katalog" /></div>
        </div>

        <div id="it-kktp-row" class="form-row-3">
          <div class="form-group"><label>KKTP</label><input id="it-kktp" type="number" min="0" max="100" value="${item?.kktp || window.LMS_CONFIG.DEFAULT_KKTP}" /></div>
          <div class="form-group"><label>Kebijakan Remedial</label>
            <select id="it-rempol">
              <option value="MAX_KKTP" ${(item?.remedialPolicy || 'MAX_KKTP') === 'MAX_KKTP' ? 'selected' : ''}>MAX_KKTP (Maks KKTP)</option>
              <option value="BEST" ${item?.remedialPolicy === 'BEST' ? 'selected' : ''}>BEST (Nilai Terbaik)</option>
              <option value="LATEST" ${item?.remedialPolicy === 'LATEST' ? 'selected' : ''}>LATEST (Nilai Terakhir)</option>
            </select>
          </div>
          <div class="form-group"><label>Urutan</label><input id="it-urut" type="number" min="1" value="${item?.urutan || 1}" /></div>
        </div>

        <div id="it-link-wrap" class="form-group hidden">
          <label>Sumatif / SAS Induk (Remedial terbuka jika &lt; KKTP; Pengayaan terbuka jika &ge; KKTP)</label>
          <select id="it-link">
            <option value="">— Otomatis ikuti Sumatif BAB ini (atau pilih manual) —</option>
            ${parentSumList.map(p => `<option value="${window.esc(p.itemId)}" ${p.itemId === item?.linkedItemId ? 'selected' : ''}>${window.esc(p.judul)} (${window.esc(p.modulJudul)})</option>`).join('')}
          </select>
        </div>

        <div class="form-row">
          <div class="form-group"><label>Status Aktivitas</label>
            <select id="it-active">
              <option value="1" ${(!item || item.isActive !== false) ? 'selected' : ''}>Aktif (Tampil untuk Siswa)</option>
              <option value="0" ${item && item.isActive === false ? 'selected' : ''}>Nonaktif (Sembunyikan Sementara)</option>
            </select>
          </div>
          <div class="form-group"><label>Aturan Akses / Kunci Tahap</label>
            <select id="it-lock">
              <option value="BEBAS" ${(item?.lockRule || 'BEBAS') === 'BEBAS' ? 'selected' : ''}>Otomatis Ikuti Urutan BAB / Topik</option>
              <option value="SELESAI_SEBELUMNYA" ${item?.lockRule === 'SELESAI_SEBELUMNYA' ? 'selected' : ''}>Wajib Selesai Sebelumnya</option>
              <option value="TUNTAS_KKTP" ${item?.lockRule === 'TUNTAS_KKTP' ? 'selected' : ''}>Wajib Tuntas KKTP Sebelumnya</option>
            </select>
          </div>
        </div>

        <div id="it-sched-wrap" class="form-row hidden">
          <div class="form-group"><label>Mulai (WIB)</label><input id="it-start" type="datetime-local" value="${window.esc(item?.startAt || '')}" /></div>
          <div class="form-group"><label>Batas Waktu (WIB)</label><input id="it-end" type="datetime-local" value="${window.esc(item?.endAt || '')}" /></div>
        </div>
        <div id="it-inherit-sched" class="alert-info hidden" style="margin-bottom:14px;font-size:13.5px;">
          Jadwal aktivitas ini <strong>otomatis mengikuti jadwal Modul / BAB induk</strong>, dan dapat diaktifkan/nonaktifkan atau terbuka bertahap setelah aktivitas sebelumnya selesai.
        </div>

        <div class="form-group"><label>Deskripsi / Petunjuk</label><textarea id="it-desk" rows="2">${window.esc(item?.deskripsi || '')}</textarea></div>`,
      footerHtml: `<button type="button" class="btn btn-ghost" onclick="window.closeModal()">Batal</button><button type="button" class="btn btn-primary" id="btn-save-item">Simpan Aktivitas</button>`,
      onOpen: (body, foot) => {
        const typeEl    = body.querySelector('#it-type');
        const refWrap   = body.querySelector('#it-ref-wrap');
        const refSel    = body.querySelector('#it-ref');
        const refInp    = body.querySelector('#it-refid');
        const urlRow    = body.querySelector('#it-url-row');
        const urlInp    = body.querySelector('#it-url');
        const kktpInp   = body.querySelector('#it-kktp');
        const linkWrp   = body.querySelector('#it-link-wrap');
        const modSel    = body.querySelector('#it-modul');
        const topSel    = body.querySelector('#it-topik');
        const quizBox   = body.querySelector('#it-quiz-box');
        const quizMode  = body.querySelector('#it-quiz-mode');
        const quizBWrap = body.querySelector('#it-quiz-builder-wrap');
        const viewWrp   = body.querySelector('#it-viewmode-wrap');
        const viewSel   = body.querySelector('#it-viewmode');
        const schedWrap = body.querySelector('#it-sched-wrap');
        const inhSched  = body.querySelector('#it-inherit-sched');

        const populateTopics = () => {
          if (!modSel || !topSel) return;
          const mm = findModulById(modSel.value);
          topSel.innerHTML = `<option value="">— Di luar topik (utama modul) —</option>` +
            ((mm && mm.topics) || []).map(t => `<option value="${window.esc(t.topikId)}" ${t.topikId === curTop ? 'selected' : ''}>${window.esc(t.judul)}</option>`).join('');
        };

        const syncDynamicFields = () => {
          const t = typeEl.value;
          const supportsQuiz = t === 'ASESMEN_AWAL' || t === 'PENGAYAAN_MODUL';
          const isNativeQuiz = supportsQuiz && quizMode.value === 'NATIVE';
          const needLkpd = t === 'LKPD';
          const needSum  = ['SUMATIF_MODUL', 'REMEDIAL_MODUL', 'SAS', 'REMEDIAL_SAS'].includes(t) || (t === 'ASESMEN_AWAL' && !isNativeQuiz);
          const isLinkedPost = t === 'REMEDIAL_MODUL' || t === 'REMEDIAL_SAS' || t === 'PENGAYAAN_MODUL';
          const showViewMode = (t === 'MATERI') || (t === 'PENGAYAAN_MODUL' && !isNativeQuiz);
          const hasOwnSchedule = scope === 'SAS' || t === 'SUMATIF_MODUL' || t === 'SAS' || t === 'REMEDIAL_SAS';

          quizBox.classList.toggle('hidden', !supportsQuiz);
          quizBWrap.classList.toggle('hidden', !isNativeQuiz);
          viewWrp.classList.toggle('hidden', !showViewMode);
          linkWrp.classList.toggle('hidden', !isLinkedPost);
          refWrap.classList.toggle('hidden', !(needLkpd || needSum));
          urlRow.classList.toggle('hidden', isNativeQuiz);
          schedWrap.classList.toggle('hidden', !hasOwnSchedule);
          inhSched.classList.toggle('hidden', hasOwnSchedule);

          if (needLkpd) {
            refSel.innerHTML = `<option value="">— Pilih dari Katalog LKPD —</option>` +
              lkpdCat.map(r => {
                const id = getCatalogId(r, 'LKPD');
                return `<option value="${window.esc(id)}" data-url="${window.esc(getCatalogUrl(r))}" data-title="${window.esc(getCatalogTitle(r))}" ${id === refInp.value ? 'selected' : ''}>${window.esc(getCatalogTitle(r))} (${window.esc(id)})</option>`;
              }).join('');
          } else if (needSum) {
            refSel.innerHTML = `<option value="">— Pilih dari Katalog Sumatif —</option>` +
              sumCat.map(r => {
                const id = getCatalogId(r, 'SUMATIF');
                return `<option value="${window.esc(id)}" data-url="${window.esc(getCatalogUrl(r))}" data-kktp="${window.esc(r.kktp || 75)}" data-title="${window.esc(getCatalogTitle(r))}" ${id === refInp.value ? 'selected' : ''}>${window.esc(getCatalogTitle(r))} (${window.esc(id)})</option>`;
              }).join('');
          }
        };

        refSel.addEventListener('change', () => {
          const opt = refSel.selectedOptions[0];
          if (!opt || !opt.value) return;
          refInp.value = opt.value;
          if (opt.dataset.url && !urlInp.value) urlInp.value = opt.dataset.url;
          if (opt.dataset.kktp) kktpInp.value = opt.dataset.kktp;
          const jEl = body.querySelector('#it-judul');
          if (jEl && !jEl.value.trim() && opt.dataset.title) jEl.value = opt.dataset.title;
        });

        body.querySelector('#btn-launch-quiz-builder').addEventListener('click', () => {
          if (typeof window.openQuizBuilderModal !== 'function') {
            return window.toast('Komponen Editor Kuis belum termuat.', 'error');
          }
          const covered = Array.from(body.querySelectorAll('.it-cov:checked')).map(cb => cb.value);
          const draftItem = {
            ...(item || {}),
            itemId: item?.itemId || '',
            scope,
            modulId: modSel ? modSel.value : '',
            topikId: topSel ? topSel.value : '',
            itemType: typeEl.value,
            urutan: Number(body.querySelector('#it-urut').value || 1),
            judul: body.querySelector('#it-judul').value.trim(),
            deskripsi: body.querySelector('#it-desk').value.trim(),
            url: urlInp.value.trim(),
            refId: refInp.value.trim(),
            kktp: Number(kktpInp.value || 75),
            remedialPolicy: body.querySelector('#it-rempol').value,
            linkedItemId: body.querySelector('#it-link').value,
            coveredModulIds: covered,
            startAt: body.querySelector('#it-start').value,
            endAt: body.querySelector('#it-end').value,
            lockRule: body.querySelector('#it-lock').value,
            isActive: body.querySelector('#it-active').value === '1',
            config: { ...itemConfig, quizMode: 'NATIVE' }
          };
          window.openQuizBuilderModal({
            initialConfig: draftItem.config,
            title: `Atur Soal Kuis: ${draftItem.judul || 'Asesmen Awal'}`,
            onSave: (finalCfg) => {
              openItemModal({ ...draftItem, config: finalCfg }, { scope, config: finalCfg });
            }
          });
        });

        typeEl.addEventListener('change', syncDynamicFields);
        quizMode.addEventListener('change', syncDynamicFields);
        if (modSel) modSel.addEventListener('change', populateTopics);
        populateTopics();
        syncDynamicFields();

        foot.querySelector('#btn-save-item').onclick = async () => {
          const judul = body.querySelector('#it-judul').value.trim();
          if (!judul) return window.toast('Judul Aktivitas wajib diisi.', 'warning');
          const t = typeEl.value;
          const supportsQuiz = t === 'ASESMEN_AWAL' || t === 'PENGAYAAN_MODUL';
          const isNativeQuiz = supportsQuiz && quizMode.value === 'NATIVE';
          if (isNativeQuiz && !(Array.isArray(itemConfig.questions) && itemConfig.questions.length)) {
            return window.toast('Klik "Susun Soal Kuis" terlebih dahulu untuk mengisi minimal 1 soal.', 'warning');
          }
          const covered = Array.from(body.querySelectorAll('.it-cov:checked')).map(cb => cb.value);
          const finalConfig = { ...itemConfig };
          if (supportsQuiz) finalConfig.quizMode = quizMode.value;
          if (t === 'MATERI' || (t === 'PENGAYAAN_MODUL' && !isNativeQuiz)) {
            finalConfig.viewMode = viewSel.value;
          }

          const hasOwnSchedule = scope === 'SAS' || t === 'SUMATIF_MODUL' || t === 'SAS' || t === 'REMEDIAL_SAS';
          await window.apiPost('saveItem', {
            itemId: item?.itemId || '',
            scope,
            subject: ws.subject,
            kelas: ws.kelas,
            semester: ws.semester !== 'ALL' ? ws.semester : 'Ganjil',
            tahunAjaran: ws.tahunAjaran !== 'ALL' ? ws.tahunAjaran : window.LMS_CONFIG.DEFAULT_TA,
            modulId: modSel ? modSel.value : '',
            topikId: topSel ? topSel.value : '',
            itemType: t,
            urutan: Number(body.querySelector('#it-urut').value || 1),
            judul,
            deskripsi: body.querySelector('#it-desk').value.trim(),
            url: isNativeQuiz ? '' : urlInp.value.trim(),
            refId: isNativeQuiz ? '' : refInp.value.trim(),
            kktp: Number(kktpInp.value || 75),
            remedialPolicy: body.querySelector('#it-rempol').value,
            linkedItemId: body.querySelector('#it-link').value,
            coveredModulIds: covered,
            startAt: hasOwnSchedule ? body.querySelector('#it-start').value : '',
            endAt: hasOwnSchedule ? body.querySelector('#it-end').value : '',
            lockRule: body.querySelector('#it-lock').value,
            isActive: body.querySelector('#it-active').value === '1',
            minReadSec: 0,
            config: finalConfig
          }, { loadingText: 'Menyimpan aktivitas...' });

          window.closeModal();
          window.toast('Aktivitas berhasil disimpan!', 'success');
          window.renderSubjectView(ws.subject);
        };
      }
    });
  }

  /* ---------------- MODAL: MASTER TP ---------------- */
  function openTpModal(tp) {
    const ws = window.AppState.workspace;
    window.openModal({
      title: tp ? 'Edit Tujuan Pembelajaran' : 'Tambah Tujuan Pembelajaran',
      size: 'md',
      bodyHtml: `
        <div class="form-row">
          <div class="form-group"><label>Kode TP *</label><input id="tpf-kode" type="text" value="${window.esc(tp?.kodeTp || '')}" placeholder="TP.4.1" /></div>
          <div class="form-group"><label>Urutan</label><input id="tpf-urut" type="number" min="1" value="${tp?.urutan || ((ws.tpList || []).length + 1)}" /></div>
        </div>
        <div class="form-group"><label>Modul Terkait</label>
          <select id="tpf-mod">
            <option value="">— Umum —</option>
            ${(ws.modules || []).map(m => `<option value="${window.esc(m.modulId)}" ${m.modulId === tp?.modulId ? 'selected' : ''}>${window.esc(m.judul)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Deskripsi TP *</label><textarea id="tpf-desk" rows="3">${window.esc(tp?.deskripsi || '')}</textarea></div>`,
      footerHtml: `<button type="button" class="btn btn-ghost" onclick="window.closeModal()">Batal</button><button type="button" class="btn btn-primary" id="btn-save-tp">Simpan TP</button>`,
      onOpen: (body, foot) => {
        foot.querySelector('#btn-save-tp').onclick = async () => {
          const kodeTp = body.querySelector('#tpf-kode').value.trim();
          const deskripsi = body.querySelector('#tpf-desk').value.trim();
          if (!kodeTp || !deskripsi) return window.toast('Kode TP dan Deskripsi wajib diisi.', 'warning');
          await window.apiPost('saveMasterTP', {
            tpId: tp?.tpId || '',
            subject: ws.subject,
            kelas: ws.kelas,
            semester: ws.semester !== 'ALL' ? ws.semester : 'Ganjil',
            tahunAjaran: ws.tahunAjaran !== 'ALL' ? ws.tahunAjaran : window.LMS_CONFIG.DEFAULT_TA,
            modulId: body.querySelector('#tpf-mod').value,
            kodeTp, deskripsi,
            urutan: Number(body.querySelector('#tpf-urut').value || 1)
          }, { loadingText: 'Menyimpan TP...' });
          window.closeModal();
          window.toast('Tujuan Pembelajaran tersimpan!', 'success');
          window.renderSubjectView(ws.subject);
        };
      }
    });
  }

  /* ---------------- MODAL: REFLEKSI ---------------- */
  function openRefleksiModal(tipe, modulId, itemId) {
    const ws = window.AppState.workspace;
    const isGuru = tipe !== 'REFLEKSI_SISWA';
    window.openModal({
      title: isGuru ? 'Isi Refleksi Guru / TP' : 'Isi Refleksi Belajar',
      size: 'md',
      bodyHtml: `
        ${isGuru ? `
          <div class="form-group"><label>Jenis Refleksi</label>
            <select id="rf-tipe"><option value="REFLEKSI_GURU">Refleksi Guru</option><option value="REFLEKSI_TP">Refleksi Ketercapaian TP</option></select>
          </div>` : ''}
        <div class="form-group"><label>Modul</label>
          <select id="rf-mod">
            <option value="">— Umum —</option>
            ${(ws.modules || []).map(m => `<option value="${window.esc(m.modulId)}" ${m.modulId === modulId ? 'selected' : ''}>${window.esc(m.judul)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group"><label>Tingkat Pemahaman / Keberhasilan (1–5)</label><input id="rf-rate" type="number" min="1" max="5" value="4" /></div>
        ${!isGuru ? `
          <div class="form-group"><label>Hal yang sudah saya pahami</label><textarea id="rf-paham" rows="2"></textarea></div>
          <div class="form-group"><label>Hal yang masih membingungkan</label><textarea id="rf-sulit" rows="2"></textarea></div>
        ` : `<div class="form-group"><label>Catatan Refleksi</label><textarea id="rf-catatan" rows="3"></textarea></div>`}
        <div class="form-group"><label>${isGuru ? 'Rencana Tindak Lanjut' : 'Harapan / Pertanyaan untuk Guru'}</label><textarea id="rf-tindak" rows="2"></textarea></div>`,
      footerHtml: `<button type="button" class="btn btn-ghost" onclick="window.closeModal()">Batal</button><button type="button" class="btn btn-primary" id="btn-save-rf">Simpan Refleksi</button>`,
      onOpen: (body, foot) => {
        foot.querySelector('#btn-save-rf').onclick = async () => {
          const finalTipe = isGuru ? body.querySelector('#rf-tipe').value : 'REFLEKSI_SISWA';
          const answers = isGuru
            ? { catatan: body.querySelector('#rf-catatan').value.trim() }
            : { paham: body.querySelector('#rf-paham').value.trim(), kesulitan: body.querySelector('#rf-sulit').value.trim() };
          await window.apiPost('saveRefleksi', {
            tipe: finalTipe,
            subject: ws.subject,
            kelas: ws.kelas,
            semester: ws.semester !== 'ALL' ? ws.semester : 'Ganjil',
            tahunAjaran: ws.tahunAjaran !== 'ALL' ? ws.tahunAjaran : window.LMS_CONFIG.DEFAULT_TA,
            modulId: body.querySelector('#rf-mod').value,
            itemId: itemId || '',
            rating: Number(body.querySelector('#rf-rate').value || 4),
            answers,
            tindakLanjut: body.querySelector('#rf-tindak').value.trim()
          }, { loadingText: 'Menyimpan refleksi...' });
          window.closeModal();
          window.toast('Refleksi berhasil disimpan!', 'success');
          window.renderSubjectView(ws.subject);
        };
      }
    });
  }

  /* ---------------- MODAL: OVERRIDE SISWA ---------------- */
  function openOverrideModal() {
    const ws = window.AppState.workspace;
    const students = ws.classStudents || [];
    const targets = [];
    (ws.modules || []).forEach(m => {
      targets.push({ type: 'MODUL', id: m.modulId, label: `[Modul] ${m.judul}` });
      (m.topics || []).forEach(t => {
        targets.push({ type: 'TOPIK', id: t.topikId, label: `[Topik] ${t.judul}` });
        (t.items || []).forEach(it => targets.push({ type: 'ITEM', id: it.itemId, label: `[Aktivitas] ${it.judul}` }));
      });
      (m.items || []).forEach(it => targets.push({ type: 'ITEM', id: it.itemId, label: `[Aktivitas] ${it.judul}` }));
    });
    (ws.sasItems || []).forEach(it => targets.push({ type: 'ITEM', id: it.itemId, label: `[SAS] ${it.judul}` }));

    window.openModal({
      title: 'Tambah Override Siswa',
      size: 'md',
      bodyHtml: `
        <div class="form-group"><label>Siswa *</label>
          <select id="ov-siswa">
            ${students.map(s => `<option value="${window.esc(s.nisn)}" data-nama="${window.esc(s.nama)}">${window.esc(s.nama)} (${window.esc(s.nisn)})</option>`).join('') || '<option value="">Tidak ada data siswa</option>'}
          </select>
        </div>
        <div class="form-group"><label>Target *</label>
          <select id="ov-target">
            ${targets.map(t => `<option value="${window.esc(t.id)}" data-type="${t.type}">${window.esc(t.label)}</option>`).join('')}
          </select>
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-size:13px;margin-bottom:12px;cursor:pointer;"><input type="checkbox" id="ov-unlock" checked /> Buka kunci paksa (abaikan prasyarat/jadwal mulai)</label>
        <div class="form-group"><label>Perpanjang Deadline Hingga (WIB)</label><input id="ov-ext" type="datetime-local" /></div>
        <div class="form-group"><label>Alasan Pengecualian</label><textarea id="ov-reason" rows="2" placeholder="Contoh: Sakit / izin resmi"></textarea></div>`,
      footerHtml: `<button type="button" class="btn btn-ghost" onclick="window.closeModal()">Batal</button><button type="button" class="btn btn-primary" id="btn-save-ov">Aktifkan Override</button>`,
      onOpen: (body, foot) => {
        foot.querySelector('#btn-save-ov').onclick = async () => {
          const sSel = body.querySelector('#ov-siswa');
          const tSel = body.querySelector('#ov-target');
          if (!sSel.value || !tSel.value) return window.toast('Siswa dan Target wajib dipilih.', 'warning');
          await window.apiPost('saveStudentOverride', {
            nisn: sSel.value,
            nama: sSel.selectedOptions[0]?.dataset.nama || '',
            targetType: tSel.selectedOptions[0]?.dataset.type || 'ITEM',
            targetId: tSel.value,
            unlockForce: body.querySelector('#ov-unlock').checked,
            extendUntil: body.querySelector('#ov-ext').value,
            reason: body.querySelector('#ov-reason').value.trim()
          }, { loadingText: 'Menyimpan override...' });
          window.closeModal();
          window.toast('Override berhasil diaktifkan!', 'success');
          window.renderSubjectView(ws.subject);
        };
      }
    });
  }
})();
