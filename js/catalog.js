/* =========================================================================
   LMS V6.1 — CRUD KATALOG LKPD & SUMATIF, REVISI NILAI & ADMIN MATA PELAJARAN
   ========================================================================= */

(function () {
  'use strict';

  function getSubjectNames() {
    return (window.AppState.subjects || [])
      .map(s => typeof s === 'string' ? s : String(s.name || s.nama || s.subject || '').trim())
      .filter(Boolean);
  }

  /* ---------------- MODAL CRUD KATALOG LKPD (V4.2) ---------------- */
  window.openLkpdCatalogModal = function (item) {
    const isEdit = Boolean(item);
    const subjects = getSubjectNames();
    window.openModal({
      title: isEdit ? 'Edit Katalog LKPD' : 'Publikasi LKPD Digital Baru',
      size: 'md',
      bodyHtml: `
        <div class="form-group">
          <label>ID LKPD * (harus sama dengan ID di file LKPD HTML)</label>
          <input id="kl-id" type="text" value="${window.esc(item?.id || '')}" placeholder="Contoh: LKPD_3.1_Pola_Gambar" ${isEdit ? 'readonly' : ''} />
        </div>
        <div class="form-group">
          <label>Judul LKPD *</label>
          <input id="kl-title" type="text" value="${window.esc(item?.title || '')}" placeholder="Contoh: LKPD 3.1 Pola Gambar" />
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Mata Pelajaran *</label>
            <select id="kl-subj">
              ${subjects.map(s => `<option value="${window.esc(s)}" ${s === item?.subject ? 'selected' : ''}>${window.esc(s)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Kelas *</label>
            <select id="kl-kelas">
              ${window.LMS_CONFIG.CLASSES.map(c => `<option value="${c}" ${c === item?.kelas ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="form-group">
          <label>URL Halaman LKPD (GitHub Pages) *</label>
          <input id="kl-url" type="url" value="${window.esc(item?.url || '')}" placeholder="https://.../LKPD_3.1.html" />
        </div>
        <div class="form-group">
          <label>Deskripsi Singkat</label>
          <textarea id="kl-desc" rows="2">${window.esc(item?.description || '')}</textarea>
        </div>`,
      footerHtml: `<button type="button" class="btn btn-ghost" onclick="window.closeModal()">Batal</button><button type="button" class="btn btn-primary" id="btn-save-kl">Simpan LKPD</button>`,
      onOpen: (body, foot) => {
        foot.querySelector('#btn-save-kl').onclick = async () => {
          const lkpdId  = body.querySelector('#kl-id').value.trim();
          const title   = body.querySelector('#kl-title').value.trim();
          const subject = body.querySelector('#kl-subj').value;
          const kelas   = body.querySelector('#kl-kelas').value;
          const url     = body.querySelector('#kl-url').value.trim();
          const desk    = body.querySelector('#kl-desc').value.trim();
          if (!lkpdId || !title || !url) return window.toast('ID LKPD, Judul, dan URL wajib diisi.', 'warning');

          const action = isEdit ? 'updateLKPD' : 'publishLKPD';
          await window.apiPost(action, {
            lkpdId, id: lkpdId, title, judul: title, subject, mapel: subject, kelas, url, link: url, description: desk, deskripsi: desk
          }, { loadingText: 'Menyimpan katalog LKPD...' });

          window.closeModal();
          window.toast('Katalog LKPD berhasil disimpan!', 'success');
          await window.refreshAllPortalData(false);
          if (window.AppState.currentView === 'dashboard') window.renderDashboardView();
        };
      }
    });
  };

  /* ---------------- MODAL CRUD KATALOG SUMATIF (V4.3) ---------------- */
  window.openSumatifCatalogModal = function (item) {
    const isEdit = Boolean(item);
    const subjects = getSubjectNames();
    window.openModal({
      title: isEdit ? 'Edit Katalog Sumatif' : 'Publikasi Penilaian Sumatif Baru',
      size: 'md',
      bodyHtml: `
        <div class="form-group">
          <label>ID Sumatif * (harus sama dengan sumatifId di file HTML)</label>
          <input id="ks-id" type="text" value="${window.esc(item?.id || '')}" placeholder="Contoh: SAS_PPKN_4_GANJIL" ${isEdit ? 'readonly' : ''} />
        </div>
        <div class="form-group">
          <label>Judul Penilaian Sumatif *</label>
          <input id="ks-title" type="text" value="${window.esc(item?.title || '')}" placeholder="Contoh: SAS Pendidikan Pancasila Kelas 4" />
        </div>
        <div class="form-row-3">
          <div class="form-group">
            <label>Mata Pelajaran</label>
            <select id="ks-subj">
              ${subjects.map(s => `<option value="${window.esc(s)}" ${s === item?.subject ? 'selected' : ''}>${window.esc(s)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Kelas</label>
            <select id="ks-kelas">
              ${window.LMS_CONFIG.CLASSES.map(c => `<option value="${c}" ${c === item?.kelas ? 'selected' : ''}>${c}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>KKTP</label>
            <input id="ks-kktp" type="number" min="0" max="100" value="${item?.kktp || window.LMS_CONFIG.DEFAULT_KKTP}" />
          </div>
        </div>
        <div class="form-group">
          <label>URL Halaman Sumatif *</label>
          <input id="ks-url" type="url" value="${window.esc(item?.url || '')}" placeholder="https://.../SAS_PPKN.html" />
        </div>
        <div class="form-group">
          <label>Deskripsi Singkat</label>
          <textarea id="ks-desc" rows="2">${window.esc(item?.description || '')}</textarea>
        </div>`,
      footerHtml: `<button type="button" class="btn btn-ghost" onclick="window.closeModal()">Batal</button><button type="button" class="btn btn-primary" id="btn-save-ks">Simpan Sumatif</button>`,
      onOpen: (body, foot) => {
        foot.querySelector('#btn-save-ks').onclick = async () => {
          const sumatifId = body.querySelector('#ks-id').value.trim();
          const title     = body.querySelector('#ks-title').value.trim();
          const subject   = body.querySelector('#ks-subj').value;
          const kelas     = body.querySelector('#ks-kelas').value;
          const kktp      = Number(body.querySelector('#ks-kktp').value || 75);
          const url       = body.querySelector('#ks-url').value.trim();
          const desk      = body.querySelector('#ks-desc').value.trim();
          if (!sumatifId || !title || !url) return window.toast('ID Sumatif, Judul, dan URL wajib diisi.', 'warning');

          const action = isEdit ? 'updateSumatif' : 'publishSumatif';
          await window.apiPost(action, {
            sumatifId, id: sumatifId, title, judul: title, examTitle: title, subject, mapel: subject, kelas, kktp, url, link: url, description: desk, deskripsi: desk
          }, { loadingText: 'Menyimpan katalog Sumatif...' });

          window.closeModal();
          window.toast('Katalog Sumatif berhasil disimpan!', 'success');
          await window.refreshAllPortalData(false);
          if (window.AppState.currentView === 'dashboard') window.renderDashboardView();
        };
      }
    });
  };

  window.deleteCatalogItem = async function (kind, id) {
    const ok = await window.confirmDialog({
      title: `Hapus Katalog ${kind}`,
      message: `Hapus paket "${id}" dari katalog? Riwayat pengumpulan siswa tidak ikut terhapus.`,
      okText: 'Ya, Hapus',
      okClass: 'btn-danger'
    });
    if (!ok) return;
    const action = kind === 'LKPD' ? 'deleteLKPD' : 'deleteSumatif';
    await window.apiPost(action, kind === 'LKPD' ? { lkpdId: id, id } : { sumatifId: id, id }, { loadingText: 'Menghapus katalog...' });
    window.toast('Paket berhasil dihapus dari katalog.', 'success');
    await window.refreshAllPortalData(false);
    if (window.AppState.currentView === 'dashboard') window.renderDashboardView();
  };

  /* ---------------- REVISI NILAI, BUKA KUNCI, HAPUS & LOG REVISI ---------------- */
  window.openRevisionModal = function (sub) {
    const isLkpd = sub.kind === 'LKPD';
    window.openModal({
      title: `Revisi Nilai ${sub.kind} — ${sub.nama}`,
      size: 'md',
      bodyHtml: `
        <div class="alert-info" style="font-size:12.5px;">
          Paket: <strong>${window.esc(sub.title)}</strong> (${window.esc(sub.subject)})<br />
          Nilai saat ini: <strong>${window.esc(sub.scoreRaw || '-')}</strong>
        </div>
        ${isLkpd ? `
          <div class="form-group">
            <label>Predikat Nilai Baru (Skala LKPD V4.2) *</label>
            <select id="rv-val">
              <option value="A" ${String(sub.scoreRaw).toUpperCase() === 'A' ? 'selected' : ''}>A — Sangat Baik (Mahir)</option>
              <option value="B" ${String(sub.scoreRaw).toUpperCase() === 'B' ? 'selected' : ''}>B — Baik (Cakap)</option>
              <option value="C" ${String(sub.scoreRaw).toUpperCase() === 'C' ? 'selected' : ''}>C — Cukup (Layak)</option>
              <option value="D" ${String(sub.scoreRaw).toUpperCase() === 'D' ? 'selected' : ''}>D — Perlu Bimbingan</option>
            </select>
          </div>` : `
          <div class="form-group">
            <label>Nilai Akhir Baru (0–100) *</label>
            <input id="rv-val" type="number" min="0" max="100" step="0.5" value="${window.esc(sub.scoreRaw || 0)}" />
          </div>`}
        <div class="form-group">
          <label>Alasan Revisi *</label>
          <textarea id="rv-reason" rows="3" placeholder="Contoh: Penyesuaian skor uraian setelah verifikasi..."></textarea>
        </div>`,
      footerHtml: `<button type="button" class="btn btn-ghost" onclick="window.closeModal()">Batal</button><button type="button" class="btn btn-primary" id="btn-do-rev">Simpan Revisi</button>`,
      onOpen: (body, foot) => {
        foot.querySelector('#btn-do-rev').onclick = async () => {
          const val    = body.querySelector('#rv-val').value.trim();
          const reason = body.querySelector('#rv-reason').value.trim();
          if (!val || !reason) return window.toast('Nilai baru dan alasan revisi wajib diisi.', 'warning');

          if (isLkpd) {
            await window.apiPost('reviseLkpdGrade', {
              submissionId: sub.submissionId,
              subject: sub.subject,
              newGrade: val,
              grade: val,
              reason
            }, { loadingText: 'Menyimpan revisi nilai LKPD...' });
          } else {
            const num = Number(val);
            await window.apiPost('reviseSumatifGrade', {
              submissionId: sub.submissionId,
              subject: sub.subject,
              newScore: num,
              finalScore: num,
              kktp: sub.kktp,
              reason
            }, { loadingText: 'Menyimpan revisi nilai Sumatif...' });
          }

          window.closeModal();
          window.toast('Nilai berhasil direvisi dan dicatat di log audit.', 'success');
          await window.refreshAllPortalData(false);
          if (window.AppState.currentView === 'dashboard') window.renderDashboardView();
        };
      }
    });
  };

  window.handleReopenSubmission = async function (sub) {
    const res = await window.confirmDialog({
      title: 'Buka Kunci Penilaian',
      message: `Buka kembali kunci koreksi untuk ${sub.nama} (${sub.title}) agar dapat dinilai ulang di lembar koreksi?`,
      okText: 'Buka Kunci',
      okClass: 'btn-warning',
      showInput: true,
      inputLabel: 'Alasan Pembukaan Kunci',
      inputPlaceholder: 'Tuliskan alasan singkat...'
    });
    if (!res || !res.ok) return;

    const action = sub.kind === 'LKPD' ? 'reopenLkpdGrade' : 'reopenSumatifGrade';
    await window.apiPost(action, {
      submissionId: sub.submissionId,
      subject: sub.subject,
      reason: res.value || 'Koreksi ulang oleh guru'
    }, { loadingText: 'Membuka kunci penilaian...' });

    window.toast('Kunci penilaian berhasil dibuka.', 'success');
    await window.refreshAllPortalData(false);
    if (window.AppState.currentView === 'dashboard') window.renderDashboardView();
  };

  window.handleDeleteSubmission = async function (sub) {
    const ok = await window.confirmDialog({
      title: 'Hapus Kiriman Siswa',
      message: `Hapus permanen kiriman ${sub.kind} milik ${sub.nama} (${sub.title})? Tindakan ini tidak dapat dibatalkan.`,
      okText: 'Ya, Hapus Permanen',
      okClass: 'btn-danger'
    });
    if (!ok) return;

    const action = sub.kind === 'LKPD' ? 'deleteLKPDSubmission' : 'deleteSumatifSubmission';
    await window.apiPost(action, {
      submissionId: sub.submissionId,
      subject: sub.subject
    }, { loadingText: 'Menghapus kiriman...' });

    window.toast('Kiriman berhasil dihapus.', 'success');
    await window.refreshAllPortalData(false);
    if (window.AppState.currentView === 'dashboard') window.renderDashboardView();
  };

  window.openRevisionLogsModal = async function (submissionId = '') {
    try {
      const res = await window.apiPost('getGradeRevisionLogs', { submissionId }, { loadingText: 'Memuat riwayat revisi...' });
      const logs = res.data || res.logs || [];
      window.openModal({
        title: 'Log Audit Revisi Nilai',
        size: 'lg',
        bodyHtml: !logs.length
          ? `<div class="text-muted text-center" style="padding:24px;">Belum ada catatan revisi nilai.</div>`
          : `
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Waktu</th><th>ID Kiriman / Siswa</th><th>Perubahan</th><th>Alasan</th><th>Oleh</th></tr></thead>
                <tbody>
                  ${logs.map(l => `
                    <tr>
                      <td style="font-size:12px;white-space:nowrap;">${window.formatDateWib(l.timestamp)}</td>
                      <td><strong>${window.esc(l.nama || l.studentName || '-')}</strong><div class="text-soft" style="font-size:11.5px;">${window.esc(l.submissionId || '')}</div></td>
                      <td><span class="badge badge-neutral">${window.esc(l.oldValue ?? l.oldScore ?? '-')}</span> &rarr; <span class="badge badge-primary">${window.esc(l.newValue ?? l.newScore ?? '-')}</span></td>
                      <td>${window.esc(l.reason || l.alasan || '-')}</td>
                      <td>${window.esc(l.revisedBy || l.actor || l.teacher || '-')}</td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>`,
        footerHtml: `<button type="button" class="btn btn-primary" onclick="window.closeModal()">Tutup</button>`
      });
    } catch (err) {
      window.toast('Gagal memuat log revisi: ' + err.message, 'error');
    }
  };

  /* ---------------- HALAMAN ADMIN: KELOLA MATA PELAJARAN ---------------- */
  window.renderAdminSubjectsView = async function () {
    const container = document.getElementById('view-admin');
    if (!container) return;

    try {
      const res = await window.apiPost('getSubjects', {}, { loadingText: 'Memuat daftar mata pelajaran...' });
      const list = res.subjects || res.data || window.AppState.subjects || [];

      container.innerHTML = `
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Manajemen Mata Pelajaran Sekolah</h3>
              <p class="card-sub">Atur mata pelajaran aktif, warna identitas, dan jenjang kelas</p>
            </div>
            <button type="button" class="btn btn-primary btn-sm" id="adm-add-subj">${window.icon('plus', 15)} Tambah Mata Pelajaran</button>
          </div>

          ${!list.length ? `<div class="text-muted text-center" style="padding:24px;">Belum ada mata pelajaran terdaftar.</div>` : `
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr><th>Nama Mata Pelajaran</th><th>ID</th><th>Warna</th><th>Kelas Aktif</th><th class="text-right">Aksi</th></tr>
                </thead>
                <tbody>
                  ${list.map((s, idx) => {
                    const name  = typeof s === 'string' ? s : (s.name || s.nama || '');
                    const id    = s.mapelId || s.id || '';
                    const color = s.color || window.getSubjectColor(name, idx);
                    const kList = Array.isArray(s.kelasList) ? s.kelasList : String(s.kelas || '').split(',').map(x => x.trim()).filter(Boolean);
                    return `
                      <tr>
                        <td><strong>${window.esc(name)}</strong></td>
                        <td class="text-muted">${window.esc(id || '-')}</td>
                        <td><span style="display:inline-flex;align-items:center;gap:6px;"><span class="subj-dot" style="background:${window.esc(color)};"></span>${window.esc(color)}</span></td>
                        <td>${kList.map(c => `<span class="badge badge-neutral" style="margin:1px;">${window.esc(c)}</span>`).join('') || '<span class="text-soft">Semua</span>'}</td>
                        <td class="text-right">
                          <button type="button" class="btn btn-ghost btn-xs" data-adm-edit="${idx}">${window.icon('edit', 13)}</button>
                          <button type="button" class="btn btn-ghost btn-xs" data-adm-del="${window.esc(id || name)}" data-adm-name="${window.esc(name)}" style="color:var(--danger-text);">${window.icon('trash', 13)}</button>
                        </td>
                      </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>`}
        </div>`;

      container.querySelector('#adm-add-subj').onclick = () => openSubjectConfigModal(null);
      container.querySelectorAll('[data-adm-edit]').forEach(btn => {
        btn.onclick = () => openSubjectConfigModal(list[Number(btn.dataset.admEdit)]);
      });
      container.querySelectorAll('[data-adm-del]').forEach(btn => {
        btn.onclick = async () => {
          const ok = await window.confirmDialog({
            title: 'Nonaktifkan Mata Pelajaran',
            message: `Nonaktifkan mata pelajaran "${btn.dataset.admName}"?`,
            okText: 'Ya, Nonaktifkan',
            okClass: 'btn-danger'
          });
          if (!ok) return;
          await window.apiPost('deleteSubject', { mapelId: btn.dataset.admDel, name: btn.dataset.admName }, { loadingText: 'Menghapus mapel...' });
          window.toast('Mata pelajaran dinonaktifkan.', 'success');
          await window.refreshAllPortalData(false);
          window.renderAdminSubjectsView();
        };
      });
    } catch (err) {
      container.innerHTML = `<div class="alert-error">Gagal memuat manajemen mata pelajaran: ${window.esc(err.message)}</div>`;
    }
  };

  function openSubjectConfigModal(subj) {
    const isEdit = Boolean(subj);
    const kList = new Set(Array.isArray(subj?.kelasList) ? subj.kelasList : window.LMS_CONFIG.CLASSES);
    window.openModal({
      title: isEdit ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran Baru',
      size: 'md',
      bodyHtml: `
        <div class="form-group"><label>Nama Mata Pelajaran *</label><input id="sc-name" type="text" value="${window.esc(subj?.name || '')}" placeholder="Contoh: Matematika" /></div>
        <div class="form-row">
          <div class="form-group"><label>Kode / ID (opsional)</label><input id="sc-id" type="text" value="${window.esc(subj?.mapelId || '')}" placeholder="MTK" /></div>
          <div class="form-group"><label>Warna Aksen</label><input id="sc-color" type="text" value="${window.esc(subj?.color || '#4f46e5')}" /></div>
        </div>
        <div class="form-group">
          <label>Jenjang Kelas Aktif</label>
          <div style="display:flex;flex-wrap:wrap;gap:10px;padding:10px;border:1px solid var(--border);border-radius:10px;background:var(--surface-2);">
            ${window.LMS_CONFIG.CLASSES.map(c => `<label style="display:flex;align-items:center;gap:6px;font-weight:600;font-size:12.5px;"><input type="checkbox" class="sc-kls" value="${c}" ${kList.has(c) ? 'checked' : ''} /> ${c}</label>`).join('')}
          </div>
        </div>`,
      footerHtml: `<button type="button" class="btn btn-ghost" onclick="window.closeModal()">Batal</button><button type="button" class="btn btn-primary" id="btn-save-sc">Simpan</button>`,
      onOpen: (body, foot) => {
        foot.querySelector('#btn-save-sc').onclick = async () => {
          const name = body.querySelector('#sc-name').value.trim();
          if (!name) return window.toast('Nama mata pelajaran wajib diisi.', 'warning');
          const kelasList = Array.from(body.querySelectorAll('.sc-kls:checked')).map(c => c.value);
          await window.apiPost('saveSubject', {
            mapelId: body.querySelector('#sc-id').value.trim() || subj?.mapelId || '',
            name,
            color: body.querySelector('#sc-color').value.trim() || '#4f46e5',
            kelasList,
            kelas: kelasList.join(', ')
          }, { loadingText: 'Menyimpan mata pelajaran...' });
          window.closeModal();
          window.toast('Mata pelajaran berhasil disimpan!', 'success');
          await window.refreshAllPortalData(false);
          window.renderAdminSubjectsView();
        };
      }
    });
  }
})();
