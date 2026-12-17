// =========================================================================
// FILE 10/12 : js/catalog.js
// KATALOG LKPD/SUMATIF, MONITORING, KOREKSI, REVISI NILAI & LOG AUDIT
// LMS V6.0 — SD NEGERI 1 SUKAHAJI
// =========================================================================

const CatalogState = {
  subTab: 'lkpd',           // 'lkpd' | 'sumatif' di dalam tab Katalog Ruang Mapel
  monitoringTab: 'lkpd',    // 'lkpd' | 'sumatif' | 'audit'
  filters: {
    subject: 'ALL',
    kelas: 'ALL',
    status: 'ALL',
    kktp: 'ALL',
    search: ''
  },
  auditLogs: [],
  auditLoaded: false
};

// =========================================================================
// 1. HELPER INTERNAL (DEDUPLIKASI, CLIPBOARD, RESOLUSI FIELD)
// =========================================================================
function getLkpdCatalogId(item) {
  return String((item && (item.lkpdId || item.id || item.kode)) || '').trim();
}

function getLkpdCatalogTitle(item) {
  return String((item && (item.title || item.judul || item.lkpdTitle)) || getLkpdCatalogId(item) || 'LKPD').trim();
}

function getLkpdCatalogUrl(item) {
  const raw = String((item && (item.url || item.link)) || '').trim();
  if (raw) return raw;
  const id = getLkpdCatalogId(item).toLowerCase();
  return (id && AppState.lkpdUrlMap && AppState.lkpdUrlMap[id]) || '';
}

function getSumatifCatalogId(item) {
  return String((item && (item.sumatifId || item.id || item.kode)) || '').trim();
}

function getSumatifCatalogTitle(item) {
  return String((item && (item.title || item.judul || item.examTitle)) || getSumatifCatalogId(item) || 'Sumatif').trim();
}

function getSumatifCatalogUrl(item) {
  const raw = String((item && (item.url || item.link)) || '').trim();
  if (raw) return raw;
  const id = getSumatifCatalogId(item).toLowerCase();
  return (id && AppState.sumatifUrlMap && AppState.sumatifUrlMap[id]) || '';
}

function getSumatifCatalogKktp(item) {
  const direct = Number(item && item.kktp);
  if (!isNaN(direct) && direct > 0 && direct <= 100) return direct;
  const id = getSumatifCatalogId(item).toLowerCase();
  const mapped = Number(id && AppState.sumatifKktpMap && AppState.sumatifKktpMap[id]);
  return (!isNaN(mapped) && mapped > 0 && mapped <= 100) ? mapped : 75;
}

function getUniqueLkpdSubmissions(list) {
  const map = {};
  (list || []).forEach(s => {
    const key = String(s.submissionId || '').trim()
      || (String(s.lkpdId || '').trim() + '|' + String(s.nisn || '').trim() + '|' + String(s.timestamp || ''));
    const prev = map[key];
    if (!prev) {
      map[key] = s;
      return;
    }
    const prevGraded = String(prev.status || '').trim() === 'Sudah Dinilai';
    const currGraded = String(s.status || '').trim() === 'Sudah Dinilai';
    if ((currGraded && !prevGraded) || (currGraded === prevGraded && new Date(s.timestamp) >= new Date(prev.timestamp))) {
      map[key] = s;
    }
  });
  return Object.values(map).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
}

function hasScoreValue(val) {
  return val !== null && val !== undefined && String(val).trim() !== '';
}

function formatScoreDisplay(val) {
  return hasScoreValue(val) ? String(val) : '-';
}

async function copyTextToClipboard(text, successMsg) {
  const val = String(text || '').trim();
  if (!val) {
    showToast('Tautan masih kosong.', 'warning');
    return;
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(val);
    } else {
      const ta = document.createElement('textarea');
      ta.value = val;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    showToast(successMsg || 'Tautan berhasil disalin!', 'success');
  } catch (e) {
    showToast('Gagal menyalin tautan. Silakan salin manual.', 'error');
  }
}

function getAllowedKelasOptions() {
  if (isStudentRole()) return [AppState.user.kelas || 'Kelas 4'];
  return (AppState.permissions.allowedClasses && AppState.permissions.allowedClasses.length)
    ? AppState.permissions.allowedClasses
    : ALL_CLASSES;
}

function refreshCatalogHost(subjectName, kelasFilter) {
  const host = document.getElementById('subject-tab-content');
  if (host && AppState.currentView === 'subject-detail' && AppState.activeSubjectTab === 'katalog') {
    renderSubjectCatalogTab(host, subjectName || AppState.activeSubject, kelasFilter || AppState.activeKelasFilter);
  } else if (AppState.currentView === 'subject-detail' && typeof renderSubjectDetailView === 'function') {
    renderSubjectDetailView();
  }
}

// =========================================================================
// 2. TAB KATALOG LKPD & SUMATIF (DI DALAM RUANG MATA PELAJARAN)
// =========================================================================
function renderSubjectCatalogTab(host, subjectName, kelasFilter) {
  if (!host) return;

  const canWrite  = isStaffWriter();
  const isSiswa   = isStudentRole();
  const subjLow   = String(subjectName || '').trim().toLowerCase();
  const klsActive = isSiswa ? (AppState.user.kelas || '') : (kelasFilter || '');

  const matchItem = (it) => {
    if (String(it.subject || '').trim().toLowerCase() !== subjLow) return false;
    if (klsActive && klsActive !== 'ALL' && it.kelas && String(it.kelas) !== String(klsActive)) return false;
    return true;
  };

  const lkpdList = (AppState.katalogLKPD || []).filter(matchItem);
  const sumList  = (AppState.katalogSumatif || []).filter(matchItem);

  // Hitung kiriman per paket agar guru tahu aktivitas masing-masing paket
  const lkpdSubCount = {};
  getUniqueLkpdSubmissions(AppState.lkpdSubmissions || []).forEach(s => {
    const k = String(s.lkpdId || '').trim().toLowerCase();
    if (k) lkpdSubCount[k] = (lkpdSubCount[k] || 0) + 1;
  });
  const sumSubCount = {};
  (AppState.sumatifSubmissions || []).forEach(s => {
    const k = String(s.sumatifId || '').trim().toLowerCase();
    if (k) sumSubCount[k] = (sumSubCount[k] || 0) + 1;
  });

  host.innerHTML =
    '<div class="card">' +
      '<div class="card-header">' +
        '<div>' +
          '<div class="card-title">Katalog Paket LKPD & Sumatif — ' + escapeHtml(subjectName) + '</div>' +
          '<div class="card-sub">Kelola tautan LKPD V4.2 dan Sumatif V4.3 yang dapat ditautkan ke dalam Modul, Topik, atau SAS</div>' +
        '</div>' +
        '<div class="btn-group">' +
          '<button type="button" class="btn btn-sm ' + (CatalogState.subTab === 'lkpd' ? 'btn-primary' : 'btn-outline') + '" id="cat-tab-lkpd">📝 Katalog LKPD (' + lkpdList.length + ')</button>' +
          '<button type="button" class="btn btn-sm ' + (CatalogState.subTab === 'sumatif' ? 'btn-primary' : 'btn-outline') + '" id="cat-tab-sumatif">🎯 Katalog Sumatif (' + sumList.length + ')</button>' +
          (canWrite
            ? (CatalogState.subTab === 'lkpd'
                ? '<button type="button" class="btn btn-success btn-sm" id="cat-btn-add-lkpd">+ Tambah LKPD</button>'
                : '<button type="button" class="btn btn-success btn-sm" id="cat-btn-add-sumatif">+ Tambah Sumatif</button>')
            : '') +
        '</div>' +
      '</div>' +
      '<div class="filter-bar mb-2" style="padding:10px 12px;">' +
        '<div class="filter-item" style="flex:2;">' +
          '<label for="cat-search-input">Cari Judul atau ID Paket</label>' +
          '<input id="cat-search-input" type="text" placeholder="Ketik kata kunci..." />' +
        '</div>' +
      '</div>' +
      '<div id="cat-table-host"></div>' +
    '</div>';

  const drawTable = () => {
    const tHost = document.getElementById('cat-table-host');
    const q = (document.getElementById('cat-search-input').value || '').trim().toLowerCase();

    if (CatalogState.subTab === 'lkpd') {
      const filtered = lkpdList.filter(it => {
        if (!q) return true;
        return getLkpdCatalogId(it).toLowerCase().indexOf(q) !== -1
          || getLkpdCatalogTitle(it).toLowerCase().indexOf(q) !== -1;
      });

      if (!filtered.length) {
        tHost.innerHTML =
          '<div class="empty-state">' +
            '<div class="empty-icon">📝</div>' +
            '<h4>Belum Ada Paket LKPD</h4>' +
            '<p>' + (canWrite ? 'Klik tombol "+ Tambah LKPD" untuk mendaftarkan tautan LKPD V4.2.' : 'Belum ada paket LKPD tersedia untuk kelas Anda.') + '</p>' +
          '</div>';
        return;
      }

      const rows = filtered.map((it, idx) => {
        const id    = getLkpdCatalogId(it);
        const title = getLkpdCatalogTitle(it);
        const url   = getLkpdCatalogUrl(it);
        const cnt   = lkpdSubCount[id.toLowerCase()] || 0;
        const launchUrl = isSiswa
          ? buildExternalUrl(url, {
              nisn: AppState.user.username,
              nama: AppState.user.nama,
              kelas: AppState.user.kelas,
              rombel: AppState.user.rombel || AppState.user.kelas,
              lkpdId: id
            })
          : url;

        return (
          '<tr>' +
            '<td>' + (idx + 1) + '</td>' +
            '<td><strong>' + escapeHtml(title) + '</strong><div class="text-muted" style="font-size:11.5px;">ID: ' + escapeHtml(id || '-') + (it.kelas ? ' • ' + escapeHtml(it.kelas) : '') + '</div></td>' +
            '<td><span class="badge badge-success">' + cnt + ' kiriman</span></td>' +
            '<td>' + (url ? '<span class="badge badge-primary">Tersedia</span>' : '<span class="badge badge-warning">URL Kosong</span>') + '</td>' +
            '<td class="text-right">' +
              '<div class="btn-group" style="justify-content:flex-end;">' +
                (url
                  ? '<button type="button" class="btn btn-primary btn-xs" data-cat-preview-lkpd="' + idx + '">▶ ' + (isSiswa ? 'Kerjakan' : 'Pratinjau') + '</button>' +
                    '<a class="btn btn-outline btn-xs" href="' + escapeAttr(launchUrl) + '" target="_blank" rel="noopener noreferrer">↗️ Buka</a>' +
                    (canWrite ? '<button type="button" class="btn btn-ghost btn-xs" data-cat-copy="' + escapeAttr(url) + '">📋 Salin</button>' : '')
                  : '') +
                (canWrite
                  ? '<button type="button" class="btn btn-outline btn-xs" data-cat-edit-lkpd="' + idx + '">✏️</button>' +
                    '<button type="button" class="btn btn-danger-outline btn-xs" data-cat-del-lkpd="' + idx + '">🗑️</button>'
                  : '') +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      }).join('');

      tHost.innerHTML =
        '<div class="table-wrap"><table class="data-table">' +
          '<thead><tr><th>#</th><th>Judul & ID LKPD</th><th>Aktivitas</th><th>Tautan</th><th class="text-right">Aksi</th></tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table></div>';

      tHost.querySelectorAll('[data-cat-preview-lkpd]').forEach(btn => {
        btn.addEventListener('click', () => {
          const it = filtered[Number(btn.getAttribute('data-cat-preview-lkpd'))];
          if (!it) return;
          const id  = getLkpdCatalogId(it);
          const url = isSiswa
            ? buildExternalUrl(getLkpdCatalogUrl(it), {
                nisn: AppState.user.username,
                nama: AppState.user.nama,
                kelas: AppState.user.kelas,
                rombel: AppState.user.rombel || AppState.user.kelas,
                lkpdId: id
              })
            : getLkpdCatalogUrl(it);
          openSmartViewer({
            itemType: 'LKPD',
            title: getLkpdCatalogTitle(it),
            url: url,
            infoText: 'ID LKPD: ' + id + ' • ' + subjectName + (it.kelas ? ' (' + it.kelas + ')' : '')
          });
        });
      });
      tHost.querySelectorAll('[data-cat-copy]').forEach(btn => {
        btn.addEventListener('click', () => copyTextToClipboard(btn.getAttribute('data-cat-copy'), 'URL LKPD berhasil disalin!'));
      });
      tHost.querySelectorAll('[data-cat-edit-lkpd]').forEach(btn => {
        btn.addEventListener('click', () => {
          const it = filtered[Number(btn.getAttribute('data-cat-edit-lkpd'))];
          if (it) openKatalogLkpdModal(it, subjectName, klsActive, () => refreshCatalogHost(subjectName, kelasFilter));
        });
      });
      tHost.querySelectorAll('[data-cat-del-lkpd]').forEach(btn => {
        btn.addEventListener('click', () => {
          const it = filtered[Number(btn.getAttribute('data-cat-del-lkpd'))];
          if (it) handleDeleteKatalogLkpd(it, () => refreshCatalogHost(subjectName, kelasFilter));
        });
      });
    } else {
      const filtered = sumList.filter(it => {
        if (!q) return true;
        return getSumatifCatalogId(it).toLowerCase().indexOf(q) !== -1
          || getSumatifCatalogTitle(it).toLowerCase().indexOf(q) !== -1;
      });

      if (!filtered.length) {
        tHost.innerHTML =
          '<div class="empty-state">' +
            '<div class="empty-icon">🎯</div>' +
            '<h4>Belum Ada Paket Sumatif</h4>' +
            '<p>' + (canWrite ? 'Klik tombol "+ Tambah Sumatif" untuk mendaftarkan paket Penilaian Sumatif V4.3.' : 'Belum ada paket sumatif tersedia untuk kelas Anda.') + '</p>' +
          '</div>';
        return;
      }

      const rows = filtered.map((it, idx) => {
        const id    = getSumatifCatalogId(it);
        const title = getSumatifCatalogTitle(it);
        const url   = getSumatifCatalogUrl(it);
        const kktp  = getSumatifCatalogKktp(it);
        const cnt   = sumSubCount[id.toLowerCase()] || 0;
        const launchUrl = isSiswa
          ? buildExternalUrl(url, {
              nisn: AppState.user.username,
              nama: AppState.user.nama,
              kelas: AppState.user.kelas,
              rombel: AppState.user.rombel || AppState.user.kelas,
              sumatifId: id
            })
          : url;

        return (
          '<tr>' +
            '<td>' + (idx + 1) + '</td>' +
            '<td><strong>' + escapeHtml(title) + '</strong><div class="text-muted" style="font-size:11.5px;">ID: ' + escapeHtml(id || '-') + (it.kelas ? ' • ' + escapeHtml(it.kelas) : '') + '</div></td>' +
            '<td><span class="badge badge-warning">KKTP ' + kktp + '</span></td>' +
            '<td><span class="badge badge-purple">' + cnt + ' peserta</span></td>' +
            '<td class="text-right">' +
              '<div class="btn-group" style="justify-content:flex-end;">' +
                (url
                  ? '<button type="button" class="btn btn-primary btn-xs" data-cat-preview-sum="' + idx + '">▶ ' + (isSiswa ? 'Mulai' : 'Pratinjau') + '</button>' +
                    '<a class="btn btn-outline btn-xs" href="' + escapeAttr(launchUrl) + '" target="_blank" rel="noopener noreferrer">↗️ Buka</a>' +
                    (canWrite ? '<button type="button" class="btn btn-ghost btn-xs" data-cat-copy="' + escapeAttr(url) + '">📋 Salin</button>' : '')
                  : '') +
                (!isSiswa ? '<button type="button" class="btn btn-outline btn-xs" data-cat-analitik-sum="' + escapeAttr(id) + '">📊 Analitik</button>' : '') +
                (canWrite
                  ? '<button type="button" class="btn btn-outline btn-xs" data-cat-edit-sum="' + idx + '">✏️</button>' +
                    '<button type="button" class="btn btn-danger-outline btn-xs" data-cat-del-sum="' + idx + '">🗑️</button>'
                  : '') +
              '</div>' +
            '</td>' +
          '</tr>'
        );
      }).join('');

      tHost.innerHTML =
        '<div class="table-wrap"><table class="data-table">' +
          '<thead><tr><th>#</th><th>Judul & ID Sumatif</th><th>KKTP</th><th>Peserta</th><th class="text-right">Aksi</th></tr></thead>' +
          '<tbody>' + rows + '</tbody>' +
        '</table></div>';

      tHost.querySelectorAll('[data-cat-preview-sum]').forEach(btn => {
        btn.addEventListener('click', () => {
          const it = filtered[Number(btn.getAttribute('data-cat-preview-sum'))];
          if (!it) return;
          const id  = getSumatifCatalogId(it);
          const url = isSiswa
            ? buildExternalUrl(getSumatifCatalogUrl(it), {
                nisn: AppState.user.username,
                nama: AppState.user.nama,
                kelas: AppState.user.kelas,
                rombel: AppState.user.rombel || AppState.user.kelas,
                sumatifId: id
              })
            : getSumatifCatalogUrl(it);
          openSmartViewer({
            itemType: 'SUMATIF_MODUL',
            title: getSumatifCatalogTitle(it),
            url: url,
            infoText: 'ID Sumatif: ' + id + ' • KKTP ' + getSumatifCatalogKktp(it)
          });
        });
      });
      tHost.querySelectorAll('[data-cat-copy]').forEach(btn => {
        btn.addEventListener('click', () => copyTextToClipboard(btn.getAttribute('data-cat-copy'), 'URL Sumatif berhasil disalin!'));
      });
      tHost.querySelectorAll('[data-cat-analitik-sum]').forEach(btn => {
        btn.addEventListener('click', () => {
          navigateTo('analytics', {
            subject: subjectName,
            kelas: klsActive || 'ALL',
            sumatifId: btn.getAttribute('data-cat-analitik-sum')
          });
        });
      });
      tHost.querySelectorAll('[data-cat-edit-sum]').forEach(btn => {
        btn.addEventListener('click', () => {
          const it = filtered[Number(btn.getAttribute('data-cat-edit-sum'))];
          if (it) openKatalogSumatifModal(it, subjectName, klsActive, () => refreshCatalogHost(subjectName, kelasFilter));
        });
      });
      tHost.querySelectorAll('[data-cat-del-sum]').forEach(btn => {
        btn.addEventListener('click', () => {
          const it = filtered[Number(btn.getAttribute('data-cat-del-sum'))];
          if (it) handleDeleteKatalogSumatif(it, () => refreshCatalogHost(subjectName, kelasFilter));
        });
      });
    }
  };

  document.getElementById('cat-tab-lkpd').addEventListener('click', () => {
    CatalogState.subTab = 'lkpd';
    renderSubjectCatalogTab(host, subjectName, kelasFilter);
  });
  document.getElementById('cat-tab-sumatif').addEventListener('click', () => {
    CatalogState.subTab = 'sumatif';
    renderSubjectCatalogTab(host, subjectName, kelasFilter);
  });
  document.getElementById('cat-search-input').addEventListener('input', drawTable);

  const btnAddL = document.getElementById('cat-btn-add-lkpd');
  const btnAddS = document.getElementById('cat-btn-add-sumatif');
  if (btnAddL) {
    btnAddL.addEventListener('click', () => {
      openKatalogLkpdModal(null, subjectName, klsActive, () => refreshCatalogHost(subjectName, kelasFilter));
    });
  }
  if (btnAddS) {
    btnAddS.addEventListener('click', () => {
      openKatalogSumatifModal(null, subjectName, klsActive, () => refreshCatalogHost(subjectName, kelasFilter));
    });
  }

  drawTable();
}

// =========================================================================
// 3. MODAL CRUD KATALOG LKPD & KATALOG SUMATIF
// =========================================================================
function openKatalogLkpdModal(existing, defaultSubject, defaultKelas, onSaved) {
  const isEdit     = Boolean(existing);
  const subjects   = AppState.subjects || AppState.allSubjects || [];
  const kelasOpts  = getAllowedKelasOptions();
  const selSubject = (existing && existing.subject) || defaultSubject || (subjects[0] && subjects[0].name) || '';
  const selKelas   = (existing && existing.kelas) || (defaultKelas !== 'ALL' ? defaultKelas : '') || kelasOpts[0] || 'Kelas 4';

  const bodyHtml =
    '<form id="form-kat-lkpd" class="form-stack">' +
      '<div class="form-grid">' +
        '<div class="form-group">' +
          '<label for="fkl-id">ID LKPD (Unik) *</label>' +
          '<input id="fkl-id" type="text" required value="' + escapeAttr(existing ? getLkpdCatalogId(existing) : '') + '" placeholder="Contoh: LKPD-MTK-4-01"' + (isEdit ? ' readonly' : '') + ' />' +
          '<span class="form-hint">Harus sama dengan parameter lkpdId pada file LKPD V4.2.</span>' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="fkl-subject">Mata Pelajaran *</label>' +
          '<select id="fkl-subject">' +
            subjects.map(s => '<option value="' + escapeAttr(s.name) + '"' + (s.name.toLowerCase() === selSubject.toLowerCase() ? ' selected' : '') + '>' + escapeHtml(s.name) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="fkl-kelas">Jenjang Kelas *</label>' +
          '<select id="fkl-kelas">' +
            kelasOpts.map(k => '<option value="' + escapeAttr(k) + '"' + (k === selKelas ? ' selected' : '') + '>' + escapeHtml(k) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="fkl-title">Judul Paket LKPD *</label>' +
          '<input id="fkl-title" type="text" required value="' + escapeAttr(existing ? getLkpdCatalogTitle(existing) : '') + '" placeholder="Contoh: LKPD Pecahan Senilai" />' +
        '</div>' +
        '<div class="form-group full">' +
          '<label for="fkl-url">Tautan Web App / Halaman LKPD *</label>' +
          '<input id="fkl-url" type="url" required value="' + escapeAttr(existing ? getLkpdCatalogUrl(existing) : '') + '" placeholder="https://... atau link GitHub Pages LKPD" />' +
        '</div>' +
        '<div class="form-group full">' +
          '<label for="fkl-desc">Deskripsi / Petunjuk Singkat</label>' +
          '<textarea id="fkl-desc" placeholder="Instruksi pengerjaan untuk siswa...">' + escapeHtml((existing && (existing.description || existing.deskripsi)) || '') + '</textarea>' +
        '</div>' +
      '</div>' +
    '</form>';

  const footerHtml =
    '<button type="button" class="btn btn-ghost" data-close-modal="modal-generic">Batal</button>' +
    '<button type="button" class="btn btn-primary" id="btn-save-kat-lkpd">💾 Simpan Paket LKPD</button>';

  openModal(isEdit ? 'Edit Paket LKPD' : 'Tambah Paket LKPD Baru', bodyHtml, {
    size: 'modal-md',
    footerHtml: footerHtml,
    onOpen: () => {
      document.getElementById('btn-save-kat-lkpd').addEventListener('click', async () => {
        const lkpdId  = document.getElementById('fkl-id').value.trim();
        const subject = document.getElementById('fkl-subject').value;
        const kelas   = document.getElementById('fkl-kelas').value;
        const title   = document.getElementById('fkl-title').value.trim();
        const url     = document.getElementById('fkl-url').value.trim();
        const desc    = document.getElementById('fkl-desc').value.trim();

        if (!lkpdId || !title || !url) {
          showToast('ID LKPD, Judul, dan Tautan URL wajib diisi.', 'warning');
          return;
        }

        const res = await apiPost('saveKatalogLKPD', {
          lkpdId: lkpdId,
          subject: subject,
          kelas: kelas,
          title: title,
          url: url,
          description: desc
        }, { loaderText: 'Menyimpan katalog LKPD...' });

        if (res && res.status === 'success') {
          closeModal('modal-generic');
          showToast(res.message || 'Paket LKPD berhasil disimpan!', 'success');
          await loadPortalData({ clearViewCaches: false });
          if (typeof onSaved === 'function') onSaved(lkpdId);
        } else {
          showToast((res && res.message) || 'Gagal menyimpan paket LKPD.', 'error');
        }
      });
    }
  });
}

async function handleDeleteKatalogLkpd(item, onDeleted) {
  const id    = getLkpdCatalogId(item);
  const title = getLkpdCatalogTitle(item);
  const conf  = await openConfirmModal({
    title: 'Arsipkan Paket LKPD',
    message: 'Hapus "' + title + '" (' + id + ') dari katalog aktif? Riwayat nilai siswa tetap tersimpan.',
    okText: 'Ya, Arsipkan',
    okClass: 'btn-danger'
  });
  if (!conf.confirmed) return;

  const res = await apiPost('deleteKatalogLKPD', { lkpdId: id, subject: item.subject }, { loaderText: 'Mengarsipkan paket LKPD...' });
  if (res && res.status === 'success') {
    showToast(res.message || 'Paket LKPD berhasil diarsipkan.', 'success');
    await loadPortalData({ clearViewCaches: false });
    if (typeof onDeleted === 'function') onDeleted();
  } else {
    showToast((res && res.message) || 'Gagal mengarsipkan paket LKPD.', 'error');
  }
}

function openKatalogSumatifModal(existing, defaultSubject, defaultKelas, onSaved) {
  const isEdit     = Boolean(existing);
  const subjects   = AppState.subjects || AppState.allSubjects || [];
  const kelasOpts  = getAllowedKelasOptions();
  const selSubject = (existing && existing.subject) || defaultSubject || (subjects[0] && subjects[0].name) || '';
  const selKelas   = (existing && existing.kelas) || (defaultKelas !== 'ALL' ? defaultKelas : '') || kelasOpts[0] || 'Kelas 4';

  const bodyHtml =
    '<form id="form-kat-sumatif" class="form-stack">' +
      '<div class="form-grid">' +
        '<div class="form-group">' +
          '<label for="fks-id">ID Sumatif (Unik) *</label>' +
          '<input id="fks-id" type="text" required value="' + escapeAttr(existing ? getSumatifCatalogId(existing) : '') + '" placeholder="Contoh: SAS-Matematika-kls4"' + (isEdit ? ' readonly' : '') + ' />' +
          '<span class="form-hint">Harus sama dengan parameter sumatifId pada file Sumatif V4.3.</span>' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="fks-subject">Mata Pelajaran *</label>' +
          '<select id="fks-subject">' +
            subjects.map(s => '<option value="' + escapeAttr(s.name) + '"' + (s.name.toLowerCase() === selSubject.toLowerCase() ? ' selected' : '') + '>' + escapeHtml(s.name) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="fks-kelas">Jenjang Kelas *</label>' +
          '<select id="fks-kelas">' +
            kelasOpts.map(k => '<option value="' + escapeAttr(k) + '"' + (k === selKelas ? ' selected' : '') + '>' + escapeHtml(k) + '</option>').join('') +
          '</select>' +
        '</div>' +
        '<div class="form-group">' +
          '<label for="fks-kktp">Batas KKTP (0–100) *</label>' +
          '<input id="fks-kktp" type="number" min="0" max="100" required value="' + escapeAttr(existing ? getSumatifCatalogKktp(existing) : 75) + '" />' +
        '</div>' +
        '<div class="form-group full">' +
          '<label for="fks-title">Judul Paket Sumatif *</label>' +
          '<input id="fks-title" type="text" required value="' + escapeAttr(existing ? getSumatifCatalogTitle(existing) : '') + '" placeholder="Contoh: Sumatif Akhir Semester Matematika Kelas 4" />' +
        '</div>' +
        '<div class="form-group full">' +
          '<label for="fks-url">Tautan Web App / Halaman Sumatif *</label>' +
          '<input id="fks-url" type="url" required value="' + escapeAttr(existing ? getSumatifCatalogUrl(existing) : '') + '" placeholder="https://... atau link GitHub Pages Sumatif" />' +
        '</div>' +
      '</div>' +
    '</form>';

  const footerHtml =
    '<button type="button" class="btn btn-ghost" data-close-modal="modal-generic">Batal</button>' +
    '<button type="button" class="btn btn-primary" id="btn-save-kat-sum">💾 Simpan Paket Sumatif</button>';

  openModal(isEdit ? 'Edit Paket Sumatif' : 'Tambah Paket Sumatif Baru', bodyHtml, {
    size: 'modal-md',
    footerHtml: footerHtml,
    onOpen: () => {
      document.getElementById('btn-save-kat-sum').addEventListener('click', async () => {
        const sumatifId = document.getElementById('fks-id').value.trim();
        const subject   = document.getElementById('fks-subject').value;
        const kelas     = document.getElementById('fks-kelas').value;
        const kktp      = Number(document.getElementById('fks-kktp').value || 75);
        const title     = document.getElementById('fks-title').value.trim();
        const url       = document.getElementById('fks-url').value.trim();

        if (!sumatifId || !title || !url) {
          showToast('ID Sumatif, Judul, dan Tautan URL wajib diisi.', 'warning');
          return;
        }
        if (isNaN(kktp) || kktp < 0 || kktp > 100) {
          showToast('Nilai KKTP harus di antara 0 sampai 100.', 'warning');
          return;
        }

        const res = await apiPost('saveKatalogSumatif', {
          sumatifId: sumatifId,
          subject: subject,
          kelas: kelas,
          kktp: kktp,
          title: title,
          url: url
        }, { loaderText: 'Menyimpan katalog Sumatif...' });

        if (res && res.status === 'success') {
          closeModal('modal-generic');
          showToast(res.message || 'Paket Sumatif berhasil disimpan!', 'success');
          await loadPortalData({ clearViewCaches: false });
          if (typeof onSaved === 'function') onSaved(sumatifId);
        } else {
          showToast((res && res.message) || 'Gagal menyimpan paket Sumatif.', 'error');
        }
      });
    }
  });
}

async function handleDeleteKatalogSumatif(item, onDeleted) {
  const id    = getSumatifCatalogId(item);
  const title = getSumatifCatalogTitle(item);
  const conf  = await openConfirmModal({
    title: 'Arsipkan Paket Sumatif',
    message: 'Hapus "' + title + '" (' + id + ') dari katalog aktif? Seluruh nilai siswa tetap tersimpan aman.',
    okText: 'Ya, Arsipkan',
    okClass: 'btn-danger'
  });
  if (!conf.confirmed) return;

  const res = await apiPost('deleteKatalogSumatif', { sumatifId: id, subject: item.subject }, { loaderText: 'Mengarsipkan paket Sumatif...' });
  if (res && res.status === 'success') {
    showToast(res.message || 'Paket Sumatif berhasil diarsipkan.', 'success');
    await loadPortalData({ clearViewCaches: false });
    if (typeof onDeleted === 'function') onDeleted();
  } else {
    showToast((res && res.message) || 'Gagal mengarsipkan paket Sumatif.', 'error');
  }
}

// =========================================================================
// 4. VIEW MONITORING, KOREKSI, REVISI NILAI & LOG AUDIT
// =========================================================================
function renderMonitoringView(opts = {}) {
  const container = document.getElementById('view-monitoring');
  if (!container || !AppState.user) return;

  if (opts.tab) CatalogState.monitoringTab = opts.tab;
  if (opts.subject) CatalogState.filters.subject = opts.subject;
  if (opts.kelas) CatalogState.filters.kelas = opts.kelas;
  if (opts.status) CatalogState.filters.status = opts.status;

  const pending = getPendingGradingCount();
  const isKepsek = AppState.user.role === 'Kepala Sekolah';
  const subjects = AppState.subjects || AppState.allSubjects || [];
  const kelasOpts = getAllowedKelasOptions();
  const f = CatalogState.filters;

  container.innerHTML =
    (isKepsek
      ? '<div class="alert-info">Mode Supervisi Kepala Sekolah: Anda dapat memantau seluruh kiriman siswa, rincian nilai, serta Log Audit perubahan nilai secara <strong>read-only</strong>.</div>'
      : '') +

    '<div class="tabs-bar">' +
      '<button type="button" class="tab-btn' + (CatalogState.monitoringTab === 'lkpd' ? ' active' : '') + '" data-mon-tab="lkpd">📝 Kiriman LKPD' + (pending.lkpd > 0 ? ' (' + pending.lkpd + ')' : '') + '</button>' +
      '<button type="button" class="tab-btn' + (CatalogState.monitoringTab === 'sumatif' ? ' active' : '') + '" data-mon-tab="sumatif">🎯 Kiriman Sumatif' + (pending.sumatif > 0 ? ' (' + pending.sumatif + ')' : '') + '</button>' +
      '<button type="button" class="tab-btn' + (CatalogState.monitoringTab === 'audit' ? ' active' : '') + '" data-mon-tab="audit">🧾 Log Audit Nilai</button>' +
    '</div>' +

    '<div class="filter-bar">' +
      '<div class="filter-item">' +
        '<label for="mon-filter-subject">Mata Pelajaran</label>' +
        '<select id="mon-filter-subject">' +
          '<option value="ALL"' + (f.subject === 'ALL' ? ' selected' : '') + '>Semua Mapel</option>' +
          subjects.map(s => '<option value="' + escapeAttr(s.name) + '"' + (f.subject === s.name ? ' selected' : '') + '>' + escapeHtml(s.name) + '</option>').join('') +
        '</select>' +
      '</div>' +
      '<div class="filter-item">' +
        '<label for="mon-filter-kelas">Jenjang Kelas</label>' +
        '<select id="mon-filter-kelas">' +
          '<option value="ALL"' + (f.kelas === 'ALL' ? ' selected' : '') + '>Semua Kelas</option>' +
          kelasOpts.map(k => '<option value="' + escapeAttr(k) + '"' + (f.kelas === k ? ' selected' : '') + '>' + escapeHtml(k) + '</option>').join('') +
        '</select>' +
      '</div>' +
      (CatalogState.monitoringTab !== 'audit'
        ? '<div class="filter-item">' +
            '<label for="mon-filter-status">Status Nilai</label>' +
            '<select id="mon-filter-status">' +
              '<option value="ALL"' + (f.status === 'ALL' ? ' selected' : '') + '>Semua Status</option>' +
              '<option value="Belum Dinilai"' + (f.status === 'Belum Dinilai' ? ' selected' : '') + '>Menunggu Koreksi</option>' +
              '<option value="Sudah Dinilai"' + (f.status === 'Sudah Dinilai' ? ' selected' : '') + '>Sudah Dinilai</option>' +
            '</select>' +
          '</div>'
        : '') +
      (CatalogState.monitoringTab === 'sumatif'
        ? '<div class="filter-item">' +
            '<label for="mon-filter-kktp">Ketuntasan KKTP</label>' +
            '<select id="mon-filter-kktp">' +
              '<option value="ALL"' + (f.kktp === 'ALL' ? ' selected' : '') + '>Semua</option>' +
              '<option value="Tuntas"' + (f.kktp === 'Tuntas' ? ' selected' : '') + '>Tuntas</option>' +
              '<option value="Belum Tuntas"' + (f.kktp === 'Belum Tuntas' ? ' selected' : '') + '>Belum Tuntas</option>' +
            '</select>' +
          '</div>'
        : '') +
      '<div class="filter-item" style="flex:1.5;">' +
        '<label for="mon-filter-search">Pencarian</label>' +
        '<input id="mon-filter-search" type="text" value="' + escapeAttr(f.search) + '" placeholder="Nama siswa, NISN, judul paket..." />' +
      '</div>' +
      '<div class="btn-group">' +
        '<button type="button" class="btn btn-ghost btn-sm" id="mon-btn-reset">Reset</button>' +
        '<button type="button" class="btn btn-outline btn-sm" id="mon-btn-csv">⬇️ CSV</button>' +
        '<button type="button" class="btn btn-outline btn-sm" id="mon-btn-print">🖨️ Cetak</button>' +
      '</div>' +
    '</div>' +

    '<div id="mon-content-host"></div>';

  // Bind tab clicks
  container.querySelectorAll('[data-mon-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      CatalogState.monitoringTab = btn.getAttribute('data-mon-tab');
      renderMonitoringView();
    });
  });

  const drawActiveTab = () => {
    f.subject = document.getElementById('mon-filter-subject').value;
    f.kelas   = document.getElementById('mon-filter-kelas').value;
    const stEl = document.getElementById('mon-filter-status');
    const kkEl = document.getElementById('mon-filter-kktp');
    if (stEl) f.status = stEl.value;
    if (kkEl) f.kktp = kkEl.value;
    f.search  = document.getElementById('mon-filter-search').value.trim();

    if (CatalogState.monitoringTab === 'lkpd') drawMonitoringLkpdTable();
    else if (CatalogState.monitoringTab === 'sumatif') drawMonitoringSumatifTable();
    else drawMonitoringAuditTable();
  };

  document.getElementById('mon-filter-subject').addEventListener('change', drawActiveTab);
  document.getElementById('mon-filter-kelas').addEventListener('change', drawActiveTab);
  const stEl = document.getElementById('mon-filter-status');
  const kkEl = document.getElementById('mon-filter-kktp');
  if (stEl) stEl.addEventListener('change', drawActiveTab);
  if (kkEl) kkEl.addEventListener('change', drawActiveTab);
  document.getElementById('mon-filter-search').addEventListener('input', drawActiveTab);

  document.getElementById('mon-btn-reset').addEventListener('click', () => {
    CatalogState.filters = { subject: 'ALL', kelas: 'ALL', status: 'ALL', kktp: 'ALL', search: '' };
    renderMonitoringView();
  });
  document.getElementById('mon-btn-print').addEventListener('click', () => window.print());
  document.getElementById('mon-btn-csv').addEventListener('click', exportCurrentMonitoringCSV);

  if (CatalogState.monitoringTab === 'audit') {
    loadAndDrawAuditLogs();
  } else {
    drawActiveTab();
  }
}

// --- A. TAB MONITORING LKPD ---
function getFilteredLkpdSubmissions() {
  const f = CatalogState.filters;
  const q = (f.search || '').toLowerCase();
  return getUniqueLkpdSubmissions(AppState.lkpdSubmissions || []).filter(s => {
    if (f.subject !== 'ALL' && String(s.subject || '').toLowerCase() !== f.subject.toLowerCase()) return false;
    if (f.kelas !== 'ALL' && String(s.kelas || '') !== f.kelas) return false;
    const isGraded = String(s.status || '').trim() === 'Sudah Dinilai';
    if (f.status === 'Sudah Dinilai' && !isGraded) return false;
    if (f.status === 'Belum Dinilai' && isGraded) return false;
    if (q) {
      const hay = [s.nama, s.nisn, s.lkpdTitle, s.lkpdId, s.subject, s.kelas].join(' ').toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });
}

function drawMonitoringLkpdTable() {
  const host = document.getElementById('mon-content-host');
  if (!host) return;

  const list     = getFilteredLkpdSubmissions();
  const graded   = list.filter(s => String(s.status || '').trim() === 'Sudah Dinilai');
  const pending  = list.length - graded.length;
  const numVals  = graded.map(s => parseScoreNum(s.grade)).filter(v => v !== null);
  const avgScore = numVals.length ? Math.round(numVals.reduce((a, b) => a + b, 0) / numVals.length) : null;
  const canWrite = isStaffWriter();

  const rowsHtml = list.map((s, idx) => {
    const isGraded = String(s.status || '').trim() === 'Sudah Dinilai';
    return (
      '<tr>' +
        '<td>' + (idx + 1) + '</td>' +
        '<td><strong>' + escapeHtml(s.nama || '-') + '</strong><div class="text-muted" style="font-size:11.5px;">NISN ' + escapeHtml(s.nisn || '-') + ' • ' + escapeHtml(s.rombel || s.kelas || '-') + '</div></td>' +
        '<td>' + escapeHtml(s.subject || '-') + '</td>' +
        '<td><strong>' + escapeHtml(s.lkpdTitle || s.lkpdId || '-') + '</strong><div class="text-muted" style="font-size:11.5px;">ID: ' + escapeHtml(s.lkpdId || '-') + '</div></td>' +
        '<td class="fw-700">' + escapeHtml(formatScoreDisplay(s.grade)) + '</td>' +
        '<td><span class="badge ' + (isGraded ? 'badge-success' : 'badge-warning') + '">' + escapeHtml(isGraded ? 'Sudah Dinilai' : 'Menunggu Koreksi') + '</span></td>' +
        '<td class="text-muted">' + escapeHtml(formatDateIndo(s.timestamp)) + '</td>' +
        '<td class="text-right">' +
          '<button type="button" class="btn ' + (isGraded ? 'btn-outline' : 'btn-primary') + ' btn-xs" data-open-lkpd="' + idx + '">' +
            (canWrite ? (isGraded ? '✏️ Detail / Revisi' : '✅ Koreksi') : '👁️ Lihat Detail') +
          '</button>' +
        '</td>' +
      '</tr>'
    );
  }).join('');

  host.innerHTML =
    '<div class="kpi-grid mb-2">' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary-text);">📝</div><div><div class="kpi-label">Total Kiriman LKPD</div><div class="kpi-value">' + list.length + '</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--success-soft);color:var(--success-text);">✅</div><div><div class="kpi-label">Sudah Dinilai</div><div class="kpi-value">' + graded.length + '</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--warning-soft);color:var(--warning-text);">⏳</div><div><div class="kpi-label">Menunggu Koreksi</div><div class="kpi-value">' + pending + '</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--purple-soft);color:var(--purple-text);">⭐</div><div><div class="kpi-label">Rata-rata Nilai</div><div class="kpi-value">' + (avgScore !== null ? avgScore : '-') + '</div></div></div>' +
    '</div>' +
    '<div class="card">' +
      (list.length
        ? '<div class="table-wrap"><table class="data-table">' +
            '<thead><tr><th>#</th><th>Siswa</th><th>Mapel</th><th>Paket LKPD</th><th>Nilai</th><th>Status</th><th>Waktu Kirim</th><th class="text-right">Aksi</th></tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table></div>'
        : '<div class="empty-state"><div class="empty-icon">📭</div><h4>Tidak Ada Kiriman LKPD</h4><p>Belum ada data yang sesuai dengan filter aktif Anda.</p></div>'
      ) +
    '</div>';

  host.querySelectorAll('[data-open-lkpd]').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = list[Number(btn.getAttribute('data-open-lkpd'))];
      if (s) openLkpdDetailModal(s);
    });
  });
}

async function openLkpdDetailModal(sub) {
  const canWrite = isStaffWriter();
  const isGraded = String(sub.status || '').trim() === 'Sudah Dinilai';
  const oldGrade = hasScoreValue(sub.grade) ? sub.grade : '';

  const res = await apiPost('getSubmissionDetail', {
    submissionId: sub.submissionId,
    subject: sub.subject,
    lkpdId: sub.lkpdId,
    nisn: sub.nisn
  }, { loaderText: 'Memuat detail jawaban LKPD...', silent: false });

  const detail = (res && res.status === 'success' && res.data) ? res.data : sub;
  const answers = Array.isArray(detail.answers)
    ? detail.answers
    : (Array.isArray(detail.items) ? detail.items : parseJsonSafe(detail.answersJson, []));

  let answersHtml = '';
  if (Array.isArray(answers) && answers.length) {
    answersHtml =
      '<div class="table-wrap mt-2"><table class="data-table">' +
        '<thead><tr><th>No</th><th>Pertanyaan / Tugas</th><th>Jawaban Siswa</th></tr></thead>' +
        '<tbody>' +
          answers.map((a, i) => {
            const qText = a.question || a.soal || a.label || ('Bagian ' + (i + 1));
            const aText = a.answer !== undefined ? a.answer : (a.jawaban !== undefined ? a.jawaban : '');
            return '<tr><td>' + (i + 1) + '</td><td>' + escapeHtml(qText) + '</td><td style="white-space:pre-line;">' + escapeHtml(String(aText)) + '</td></tr>';
          }).join('') +
        '</tbody></table></div>';
  } else if (detail.jawaban || detail.workUrl || detail.fileUrl) {
    const link = detail.workUrl || detail.fileUrl || '';
    answersHtml =
      '<div class="card mt-2" style="background:var(--surface-2);">' +
        (detail.jawaban ? '<p style="white-space:pre-line;">' + escapeHtml(detail.jawaban) + '</p>' : '') +
        (link ? '<div class="mt-2"><a href="' + escapeAttr(link) + '" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm">↗️ Buka Lampiran Pekerjaan Siswa</a></div>' : '') +
      '</div>';
  } else {
    answersHtml = '<div class="alert-info mt-2">Rincian jawaban butir tidak tersedia pada indeks ini. Anda tetap dapat memberikan nilai dan umpan balik di bawah.</div>';
  }

  const bodyHtml =
    '<div class="revise-summary-strip">' +
      '<div class="revise-stat"><small>Siswa</small><strong style="font-size:15px;">' + escapeHtml(sub.nama || '-') + '</strong></div>' +
      '<div class="revise-stat"><small>Kelas / NISN</small><strong style="font-size:14px;">' + escapeHtml((sub.rombel || sub.kelas || '-') + ' / ' + (sub.nisn || '-')) + '</strong></div>' +
      '<div class="revise-stat"><small>Nilai Saat Ini</small><strong>' + escapeHtml(formatScoreDisplay(oldGrade)) + '</strong></div>' +
      '<div class="revise-stat"><small>Status</small><strong>' + escapeHtml(sub.status || 'Menunggu') + '</strong></div>' +
    '</div>' +
    answersHtml +
    (canWrite
      ? '<div class="card mt-3" style="background:var(--surface-2);">' +
          '<div class="card-title mb-2">' + (isGraded ? 'Revisi Penilaian LKPD' : 'Input Nilai LKPD') + '</div>' +
          '<div class="form-grid">' +
            '<div class="form-group">' +
              '<label for="lkpd-grade-val">Nilai (0–100) *</label>' +
              '<input id="lkpd-grade-val" type="number" min="0" max="100" value="' + escapeAttr(parseScoreNum(oldGrade) !== null ? parseScoreNum(oldGrade) : '') + '" placeholder="Contoh: 85" />' +
            '</div>' +
            '<div class="form-group">' +
              '<label for="lkpd-grade-note">Catatan / Umpan Balik Guru</label>' +
              '<input id="lkpd-grade-note" type="text" value="' + escapeAttr(detail.feedback || detail.catatan || '') + '" placeholder="Pesan singkat untuk siswa..." />' +
            '</div>' +
            (isGraded
              ? '<div class="form-group full">' +
                  '<label for="lkpd-grade-reason">Alasan Revisi Nilai (Wajib untuk Log Audit) *</label>' +
                  '<input id="lkpd-grade-reason" type="text" placeholder="Contoh: Koreksi ulang jawaban nomor 3..." />' +
                '</div>'
              : '') +
          '</div>' +
        '</div>'
      : (detail.feedback || detail.catatan
          ? '<div class="alert-info mt-3"><strong>Catatan Guru:</strong> ' + escapeHtml(detail.feedback || detail.catatan) + '</div>'
          : ''));

  const footerHtml =
    '<button type="button" class="btn btn-ghost" data-close-modal="modal-generic">Tutup</button>' +
    (canWrite ? '<button type="button" class="btn btn-success" id="btn-save-lkpd-grade">💾 Simpan Nilai LKPD</button>' : '');

  openModal('Detail LKPD — ' + (sub.lkpdTitle || sub.lkpdId || ''), bodyHtml, {
    size: 'modal-lg',
    subtitle: (sub.subject || '-') + ' • Dikirim ' + formatDateIndo(sub.timestamp),
    footerHtml: footerHtml,
    onOpen: () => {
      const saveBtn = document.getElementById('btn-save-lkpd-grade');
      if (!saveBtn) return;
      saveBtn.addEventListener('click', async () => {
        const valRaw = document.getElementById('lkpd-grade-val').value.trim();
        const score  = Number(valRaw);
        const note   = document.getElementById('lkpd-grade-note').value.trim();
        const reasonEl = document.getElementById('lkpd-grade-reason');
        const reason = reasonEl ? reasonEl.value.trim() : '';

        if (valRaw === '' || isNaN(score) || score < 0 || score > 100) {
          showToast('Masukkan nilai yang valid (0–100).', 'warning');
          return;
        }
        if (isGraded && !reason) {
          showToast('Alasan revisi wajib diisi agar tercatat pada Log Audit.', 'warning');
          return;
        }

        const saveRes = await apiPost('saveLkpdGrade', {
          submissionId: sub.submissionId,
          subject: sub.subject,
          lkpdId: sub.lkpdId,
          nisn: sub.nisn,
          nama: sub.nama,
          grade: score,
          feedback: note,
          reason: reason || 'Penilaian awal LKPD'
        }, { loaderText: 'Menyimpan nilai LKPD...' });

        if (saveRes && saveRes.status === 'success') {
          closeModal('modal-generic');
          showToast(saveRes.message || 'Nilai LKPD berhasil disimpan!', 'success');
          await loadPortalData();
          drawMonitoringLkpdTable();
        } else {
          showToast((saveRes && saveRes.message) || 'Gagal menyimpan nilai LKPD.', 'error');
        }
      });
    }
  });
}

// --- B. TAB MONITORING & REVISI SUMATIF V4.3 ---
function getFilteredSumatifSubmissions() {
  const f = CatalogState.filters;
  const q = (f.search || '').toLowerCase();
  return (AppState.sumatifSubmissions || []).filter(s => {
    if (f.subject !== 'ALL' && String(s.subject || '').toLowerCase() !== f.subject.toLowerCase()) return false;
    if (f.kelas !== 'ALL' && String(s.kelas || '') !== f.kelas) return false;
    const isGraded = String(s.status || '').trim() === 'Sudah Dinilai';
    if (f.status === 'Sudah Dinilai' && !isGraded) return false;
    if (f.status === 'Belum Dinilai' && isGraded) return false;
    if (f.kktp !== 'ALL') {
      const kktpSt = String(s.statusKktp || '').trim();
      if (f.kktp === 'Tuntas' && kktpSt !== 'Tuntas') return false;
      if (f.kktp === 'Belum Tuntas' && (!isGraded || kktpSt === 'Tuntas')) return false;
    }
    if (q) {
      const hay = [s.nama, s.nisn, s.examTitle, s.sumatifId, s.subject, s.kelas].join(' ').toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  }).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
}

function drawMonitoringSumatifTable() {
  const host = document.getElementById('mon-content-host');
  if (!host) return;

  const list      = getFilteredSumatifSubmissions();
  const graded    = list.filter(s => String(s.status || '').trim() === 'Sudah Dinilai');
  const pending   = list.length - graded.length;
  const tuntasCnt = graded.filter(s => String(s.statusKktp || '').trim() === 'Tuntas').length;
  const tuntasPct = graded.length ? Math.round((tuntasCnt / graded.length) * 100) : 0;
  const canWrite  = isStaffWriter();

  const rowsHtml = list.map((s, idx) => {
    const isGraded = String(s.status || '').trim() === 'Sudah Dinilai';
    const isTuntas = String(s.statusKktp || '').trim() === 'Tuntas';
    const kktpVal  = Number(AppState.sumatifKktpMap && AppState.sumatifKktpMap[String(s.sumatifId || '').toLowerCase()]) || 75;
    const statusBadge = !isGraded ? 'badge-warning' : (isTuntas ? 'badge-success' : 'badge-danger');
    const statusText  = !isGraded ? 'Menunggu Validasi' : (isTuntas ? 'Tuntas' : 'Belum Tuntas');

    return (
      '<tr>' +
        '<td>' + (idx + 1) + '</td>' +
        '<td><strong>' + escapeHtml(s.nama || '-') + '</strong><div class="text-muted" style="font-size:11.5px;">NISN ' + escapeHtml(s.nisn || '-') + ' • ' + escapeHtml(s.rombel || s.kelas || '-') + '</div></td>' +
        '<td>' + escapeHtml(s.subject || '-') + '</td>' +
        '<td><strong>' + escapeHtml(s.examTitle || s.sumatifId || '-') + '</strong><div class="text-muted" style="font-size:11.5px;">ID: ' + escapeHtml(s.sumatifId || '-') + '</div></td>' +
        '<td class="fw-700 ' + (isGraded ? (isTuntas ? 'score-pass' : 'score-fail') : '') + '">' + (isGraded ? escapeHtml(formatScoreDisplay(s.finalScore)) : '-') + '</td>' +
        '<td>' + kktpVal + '</td>' +
        '<td><span class="badge ' + statusBadge + '">' + statusText + '</span></td>' +
        '<td class="text-muted">' + escapeHtml(formatDateIndo(s.timestamp)) + '</td>' +
        '<td class="text-right">' +
          '<button type="button" class="btn ' + (isGraded ? 'btn-outline' : 'btn-primary') + ' btn-xs" data-open-sum="' + idx + '">' +
            (canWrite ? (isGraded ? '✏️ Detail / Revisi' : '✅ Validasi') : '👁️ Lihat Rincian') +
          '</button>' +
        '</td>' +
      '</tr>'
    );
  }).join('');

  host.innerHTML =
    '<div class="kpi-grid mb-2">' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary-text);">🎯</div><div><div class="kpi-label">Total Hasil Sumatif</div><div class="kpi-value">' + list.length + '</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--success-soft);color:var(--success-text);">✅</div><div><div class="kpi-label">Sudah Divalidasi</div><div class="kpi-value">' + graded.length + '</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--warning-soft);color:var(--warning-text);">⏳</div><div><div class="kpi-label">Menunggu Validasi</div><div class="kpi-value">' + pending + '</div></div></div>' +
      '<div class="kpi-card"><div class="kpi-icon" style="background:var(--purple-soft);color:var(--purple-text);">🏆</div><div><div class="kpi-label">Ketuntasan KKTP</div><div class="kpi-value">' + (graded.length ? (tuntasPct + '%') : '-') + '</div></div></div>' +
    '</div>' +
    '<div class="card">' +
      (list.length
        ? '<div class="table-wrap"><table class="data-table">' +
            '<thead><tr><th>#</th><th>Siswa</th><th>Mapel</th><th>Paket Sumatif</th><th>Skor</th><th>KKTP</th><th>Status</th><th>Waktu Ujian</th><th class="text-right">Aksi</th></tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table></div>'
        : '<div class="empty-state"><div class="empty-icon">📭</div><h4>Tidak Ada Kiriman Sumatif</h4><p>Belum ada hasil penilaian sumatif yang sesuai filter Anda.</p></div>'
      ) +
    '</div>';

  host.querySelectorAll('[data-open-sum]').forEach(btn => {
    btn.addEventListener('click', () => {
      const s = list[Number(btn.getAttribute('data-open-sum'))];
      if (s) openSumatifDetailModal(s);
    });
  });
}

async function openSumatifDetailModal(sub) {
  const canWrite = isStaffWriter();
  const kktpVal  = Number(AppState.sumatifKktpMap && AppState.sumatifKktpMap[String(sub.sumatifId || '').toLowerCase()]) || 75;
  const oldScore = parseScoreNum(sub.finalScore);

  const res = await apiPost('getSumatifSubmissionDetail', {
    submissionId: sub.submissionId,
    subject: sub.subject,
    sumatifId: sub.sumatifId,
    nisn: sub.nisn
  }, { loaderText: 'Memuat rincian butir soal sumatif...' });

  const detail    = (res && res.status === 'success' && res.data) ? res.data : sub;
  const items     = Array.isArray(detail.items)
    ? detail.items
    : (Array.isArray(detail.details) ? detail.details : parseJsonSafe(detail.itemsJson || detail.detailsJson, []));
  const tpSummary = parseJsonSafe(detail.tpSummaryJson || detail.tpSummary, {});
  const tpKeys    = Object.keys(tpSummary || {});

  const tpHtml = tpKeys.length
    ? '<div class="mb-2"><div class="fw-700 mb-2" style="font-size:13px;">Ringkasan Ketercapaian per TP</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
          tpKeys.map(k => {
            const t = tpSummary[k];
            const pct = Number(t.pct || 0);
            const cls = (t.status === 'Tuntas' || pct >= kktpVal) ? 'badge-success' : 'badge-danger';
            return '<span class="badge ' + cls + '">' + escapeHtml(t.code || k) + ': ' + pct + '%</span>';
          }).join('') +
        '</div></div>'
    : '';

  const hasItems = Array.isArray(items) && items.length > 0;
  const itemsTableHtml = hasItems
    ? '<div class="table-wrap mt-2"><table class="data-table" id="sum-items-table">' +
        '<thead><tr><th>No</th><th>Tipe / TP</th><th>Pertanyaan & Jawaban Siswa</th><th>Kunci / Rubrik</th><th>Maks</th><th>Skor</th></tr></thead>' +
        '<tbody>' +
          items.map((it, i) => {
            const maxSc = Number(it.maxScore !== undefined ? it.maxScore : (it.bobot !== undefined ? it.bobot : 1));
            const curSc = Number(it.score !== undefined ? it.score : (it.skor !== undefined ? it.skor : 0));
            return (
              '<tr data-item-idx="' + i + '" data-max="' + maxSc + '">' +
                '<td>' + (it.no || (i + 1)) + '</td>' +
                '<td><span class="badge badge-neutral">' + escapeHtml(it.type || it.tipe || '-') + '</span>' + (it.tpCode ? '<div class="mt-1"><span class="badge badge-purple">' + escapeHtml(it.tpCode) + '</span></div>' : '') + '</td>' +
                '<td style="min-width:200px;"><div class="fw-600" style="font-size:12.5px;">' + escapeHtml(it.question || it.soal || '-') + '</div><div class="text-muted mt-1" style="font-size:12px;">Jawaban: <strong style="color:var(--text);">' + escapeHtml(String(it.studentAnswer !== undefined ? it.studentAnswer : (it.jawaban !== undefined ? it.jawaban : '-'))) + '</strong></div></td>' +
                '<td class="text-muted" style="font-size:12px;">' + escapeHtml(String(it.key || it.kunci || it.rubrik || '-')) + '</td>' +
                '<td class="fw-700 text-center">' + maxSc + '</td>' +
                '<td>' +
                  (canWrite
                    ? '<input type="number" step="0.5" min="0" max="' + maxSc + '" class="score-input-sm sum-item-score-inp" data-idx="' + i + '" value="' + curSc + '" />'
                    : '<strong>' + curSc + '</strong>') +
                '</td>' +
              '</tr>'
            );
          }).join('') +
        '</tbody></table></div>'
    : '<div class="alert-info mt-2">Rincian butir soal belum dikembalikan oleh server untuk paket ini. ' + (canWrite ? 'Anda tetap dapat melakukan penyesuaian skor akhir langsung di bawah.' : '') + '</div>';

  const bodyHtml =
    '<div class="revise-summary-strip">' +
      '<div class="revise-stat"><small>Siswa</small><strong style="font-size:15px;">' + escapeHtml(sub.nama || '-') + '</strong></div>' +
      '<div class="revise-stat"><small>Skor Awal</small><strong>' + (oldScore !== null ? oldScore : '-') + '</strong></div>' +
      '<div class="revise-stat"><small>Skor Baru (Live)</small><strong id="sum-live-score" style="color:var(--primary);">' + (oldScore !== null ? oldScore : '-') + '</strong></div>' +
      '<div class="revise-stat"><small>KKTP</small><strong>' + kktpVal + '</strong></div>' +
      '<div class="revise-stat"><small>Status KKTP</small><strong id="sum-live-status">' + escapeHtml(sub.statusKktp || '-') + '</strong></div>' +
    '</div>' +
    tpHtml +
    itemsTableHtml +
    (canWrite
      ? '<div class="card mt-3" style="background:var(--surface-2);">' +
          '<div class="form-grid">' +
            (!hasItems
              ? '<div class="form-group">' +
                  '<label for="sum-direct-score">Skor Akhir Baru (0–100) *</label>' +
                  '<input id="sum-direct-score" type="number" min="0" max="100" value="' + escapeAttr(oldScore !== null ? oldScore : '') + '" />' +
                '</div>'
              : '') +
            '<div class="form-group' + (hasItems ? ' full' : '') + '">' +
              '<label for="sum-revise-reason">Alasan Validasi / Revisi Nilai (Wajib untuk Log Audit) *</label>' +
              '<input id="sum-revise-reason" type="text" placeholder="Contoh: Validasi uraian nomor 15 & 16 sesuai rubrik..." />' +
            '</div>' +
          '</div>' +
        '</div>'
      : '');

  const footerHtml =
    '<button type="button" class="btn btn-ghost" data-close-modal="modal-generic">Tutup</button>' +
    (canWrite ? '<button type="button" class="btn btn-success" id="btn-save-sum-revise">💾 Simpan & Validasi Nilai</button>' : '');

  openModal('Rincian Sumatif — ' + (sub.examTitle || sub.sumatifId || ''), bodyHtml, {
    size: 'modal-xl',
    subtitle: (sub.subject || '-') + ' • NISN ' + (sub.nisn || '-') + ' • ' + (sub.rombel || sub.kelas || '-'),
    footerHtml: footerHtml,
    onOpen: () => {
      const liveScoreEl  = document.getElementById('sum-live-score');
      const liveStatusEl = document.getElementById('sum-live-status');

      const recalcLive = () => {
        let newFinal = null;
        if (hasItems) {
          let earned = 0;
          let maxTot = 0;
          document.querySelectorAll('.sum-item-score-inp').forEach(inp => {
            const tr = inp.closest('tr');
            const m  = Number(tr && tr.getAttribute('data-max')) || 1;
            let v    = Number(inp.value || 0);
            if (isNaN(v) || v < 0) v = 0;
            if (v > m) v = m;
            earned += v;
            maxTot += m;
          });
          newFinal = maxTot > 0 ? Math.round((earned / maxTot) * 100) : 0;
        } else {
          const directEl = document.getElementById('sum-direct-score');
          if (directEl && directEl.value.trim() !== '') {
            newFinal = Math.min(100, Math.max(0, Number(directEl.value)));
          }
        }
        if (newFinal !== null) {
          if (liveScoreEl) liveScoreEl.textContent = String(newFinal);
          if (liveStatusEl) {
            const tuntas = newFinal >= kktpVal;
            liveStatusEl.textContent = tuntas ? 'Tuntas' : 'Belum Tuntas';
            liveStatusEl.style.color = tuntas ? 'var(--success-text)' : 'var(--danger-text)';
          }
        }
        return newFinal;
      };

      document.querySelectorAll('.sum-item-score-inp').forEach(inp => {
        inp.addEventListener('input', recalcLive);
      });
      const dirEl = document.getElementById('sum-direct-score');
      if (dirEl) dirEl.addEventListener('input', recalcLive);

      const saveBtn = document.getElementById('btn-save-sum-revise');
      if (!saveBtn) return;
      saveBtn.addEventListener('click', async () => {
        const reason = (document.getElementById('sum-revise-reason').value || '').trim();
        if (!reason) {
          showToast('Alasan validasi/revisi wajib diisi agar tercatat pada Log Audit.', 'warning');
          return;
        }

        const finalScore = recalcLive();
        if (finalScore === null || isNaN(finalScore)) {
          showToast('Skor akhir tidak valid.', 'warning');
          return;
        }

        const updatedItems = hasItems
          ? items.map((it, idx) => {
              const inp = document.querySelector('.sum-item-score-inp[data-idx="' + idx + '"]');
              const sc  = inp ? Number(inp.value || 0) : Number(it.score || 0);
              return Object.assign({}, it, { score: sc });
            })
          : null;

        const saveRes = await apiPost('reviseSumatifSubmission', {
          submissionId: sub.submissionId,
          subject: sub.subject,
          sumatifId: sub.sumatifId,
          nisn: sub.nisn,
          nama: sub.nama,
          finalScore: finalScore,
          statusKktp: finalScore >= kktpVal ? 'Tuntas' : 'Belum Tuntas',
          items: updatedItems,
          reason: reason
        }, { loaderText: 'Menyimpan revisi & mencatat log audit...' });

        if (saveRes && saveRes.status === 'success') {
          closeModal('modal-generic');
          showToast(saveRes.message || 'Nilai Sumatif berhasil diperbarui & diaudit!', 'success');
          CatalogState.auditLoaded = false;
          await loadPortalData();
          drawMonitoringSumatifTable();
        } else {
          showToast((saveRes && saveRes.message) || 'Gagal menyimpan revisi Sumatif.', 'error');
        }
      });
    }
  });
}

// --- C. TAB LOG AUDIT PERUBAHAN NILAI ---
async function loadAndDrawAuditLogs() {
  const host = document.getElementById('mon-content-host');
  if (host) {
    host.innerHTML = '<div class="card text-center text-muted" style="padding:36px;">Memuat riwayat log audit nilai...</div>';
  }
  const res = await apiPost('getAuditLogs', {
    subject: CatalogState.filters.subject === 'ALL' ? '' : CatalogState.filters.subject,
    kelas: CatalogState.filters.kelas === 'ALL' ? '' : CatalogState.filters.kelas
  }, { loaderText: 'Memuat log audit...' });

  if (res && res.status === 'success') {
    CatalogState.auditLogs = res.data || [];
    CatalogState.auditLoaded = true;
  } else {
    CatalogState.auditLogs = [];
  }
  drawMonitoringAuditTable();
}

function getFilteredAuditLogs() {
  const f = CatalogState.filters;
  const q = (f.search || '').toLowerCase();
  return (CatalogState.auditLogs || []).filter(log => {
    if (f.subject !== 'ALL' && log.subject && String(log.subject).toLowerCase() !== f.subject.toLowerCase()) return false;
    if (f.kelas !== 'ALL' && log.kelas && String(log.kelas) !== f.kelas) return false;
    if (q) {
      const hay = [log.actor, log.nama, log.studentName, log.nisn, log.subject, log.refId, log.reason, log.alasan, log.type].join(' ').toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  });
}

function drawMonitoringAuditTable() {
  const host = document.getElementById('mon-content-host');
  if (!host) return;

  if (!CatalogState.auditLoaded) {
    loadAndDrawAuditLogs();
    return;
  }

  const list = getFilteredAuditLogs();
  const rowsHtml = list.map((log, idx) => {
    const oldVal = log.oldScore !== undefined ? log.oldScore : (log.nilaiLama !== undefined ? log.nilaiLama : '-');
    const newVal = log.newScore !== undefined ? log.newScore : (log.nilaiBaru !== undefined ? log.nilaiBaru : '-');
    const tipe   = String(log.type || log.tipe || 'NILAI').toUpperCase();
    return (
      '<tr>' +
        '<td>' + (idx + 1) + '</td>' +
        '<td class="text-muted">' + escapeHtml(formatDateIndo(log.timestamp)) + '</td>' +
        '<td><span class="badge ' + (tipe.indexOf('SUMATIF') !== -1 ? 'badge-warning' : 'badge-success') + '">' + escapeHtml(tipe) + '</span></td>' +
        '<td><strong>' + escapeHtml(log.actor || log.user || '-') + '</strong><div class="text-muted" style="font-size:11.5px;">' + escapeHtml(log.role || log.peran || '') + '</div></td>' +
        '<td><strong>' + escapeHtml(log.studentName || log.nama || '-') + '</strong><div class="text-muted" style="font-size:11.5px;">' + escapeHtml(log.nisn || '') + (log.subject ? ' • ' + escapeHtml(log.subject) : '') + '</div></td>' +
        '<td>' + escapeHtml(log.refId || log.paketId || log.submissionId || '-') + '</td>' +
        '<td><span class="badge badge-neutral">' + escapeHtml(String(oldVal)) + '</span> → <span class="badge badge-primary">' + escapeHtml(String(newVal)) + '</span></td>' +
        '<td style="max-width:240px;">' + escapeHtml(log.reason || log.alasan || '-') + '</td>' +
      '</tr>'
    );
  }).join('');

  host.innerHTML =
    '<div class="card">' +
      '<div class="card-header">' +
        '<div><div class="card-title">Log Audit Perubahan Nilai (' + list.length + ')</div><div class="card-sub">Jejak digital setiap validasi & revisi nilai LKPD maupun Penilaian Sumatif</div></div>' +
        '<button type="button" class="btn btn-ghost btn-sm" id="btn-reload-audit">🔄 Segarkan Log</button>' +
      '</div>' +
      (list.length
        ? '<div class="table-wrap"><table class="data-table">' +
            '<thead><tr><th>#</th><th>Waktu</th><th>Jenis</th><th>Petugas</th><th>Siswa</th><th>Referensi</th><th>Perubahan</th><th>Alasan Revisi</th></tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table></div>'
        : '<div class="empty-state"><div class="empty-icon">🧾</div><h4>Belum Ada Catatan Audit</h4><p>Belum ada perubahan nilai tercatat pada filter yang dipilih.</p></div>'
      ) +
    '</div>';

  const rBtn = document.getElementById('btn-reload-audit');
  if (rBtn) rBtn.addEventListener('click', loadAndDrawAuditLogs);
}

// =========================================================================
// 5. EKSPOR CSV MONITORING & AUDIT
// =========================================================================
function exportCurrentMonitoringCSV() {
  const stamp = new Date().toISOString().slice(0, 10);
  if (CatalogState.monitoringTab === 'lkpd') {
    const list = getFilteredLkpdSubmissions();
    if (!list.length) return showToast('Tidak ada data LKPD untuk diekspor.', 'warning');
    downloadCSV(
      'Monitoring_LKPD_' + stamp,
      ['No', 'Waktu', 'NISN', 'Nama Siswa', 'Kelas', 'Mapel', 'ID LKPD', 'Judul LKPD', 'Nilai', 'Status'],
      list.map((s, i) => [
        i + 1, formatDateIndo(s.timestamp), s.nisn, s.nama, s.rombel || s.kelas,
        s.subject, s.lkpdId, s.lkpdTitle, formatScoreDisplay(s.grade), s.status
      ])
    );
  } else if (CatalogState.monitoringTab === 'sumatif') {
    const list = getFilteredSumatifSubmissions();
    if (!list.length) return showToast('Tidak ada data Sumatif untuk diekspor.', 'warning');
    downloadCSV(
      'Monitoring_Sumatif_' + stamp,
      ['No', 'Waktu', 'NISN', 'Nama Siswa', 'Kelas', 'Mapel', 'ID Sumatif', 'Judul Paket', 'Skor Akhir', 'Status KKTP', 'Status Validasi'],
      list.map((s, i) => [
        i + 1, formatDateIndo(s.timestamp), s.nisn, s.nama, s.rombel || s.kelas,
        s.subject, s.sumatifId, s.examTitle, formatScoreDisplay(s.finalScore), s.statusKktp, s.status
      ])
    );
  } else {
    const list = getFilteredAuditLogs();
    if (!list.length) return showToast('Tidak ada data Log Audit untuk diekspor.', 'warning');
    downloadCSV(
      'Log_Audit_Nilai_' + stamp,
      ['No', 'Waktu', 'Jenis', 'Petugas', 'Peran', 'NISN', 'Siswa', 'Mapel', 'Referensi', 'Skor Lama', 'Skor Baru', 'Alasan'],
      list.map((l, i) => [
        i + 1, formatDateIndo(l.timestamp), l.type || l.tipe, l.actor || l.user, l.role || l.peran,
        l.nisn, l.studentName || l.nama, l.subject, l.refId || l.submissionId,
        l.oldScore !== undefined ? l.oldScore : l.nilaiLama,
        l.newScore !== undefined ? l.newScore : l.nilaiBaru,
        l.reason || l.alasan
      ])
    );
  }
  showToast('File CSV berhasil diunduh!', 'success');
}
