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

  let MasterySubTab = 'tp'; // 'tp' | 'achievement' | 'sumatif'
  let MasteryViewMode = 'effective'; // 'effective' | 'raw'

  function ensureXlsxLoaded() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
      sc.onload = () => window.XLSX ? resolve(window.XLSX) : reject(new Error('Library Excel tidak tersedia.'));
      sc.onerror = () => reject(new Error('Gagal memuat library Excel dari CDN. Periksa koneksi internet Anda.'));
      document.head.appendChild(sc);
    });
  }

  function assignRanksByField(rows, valGetter) {
    const valid = rows
      .map((r, idx) => ({ idx, val: valGetter(r) }))
      .filter(x => x.val !== null && x.val !== undefined && !Number.isNaN(Number(x.val)));
    valid.sort((a, b) => Number(b.val) - Number(a.val));
    const ranks = {};
    let curRank = 0, lastVal = null;
    valid.forEach((x, i) => {
      const num = Number(x.val);
      if (lastVal === null || num < lastVal) {
        curRank = i + 1;
        lastVal = num;
      }
      ranks[x.idx] = curRank;
    });
    return ranks;
  }

  function computeFairTpKatrol(rep, { targetTp = 'ALL', method = 'PROPORTIONAL_ALL', kktp = 75, targetMax = 95 }) {
    const tpCols = rep.tpColumns || [];
    const rows   = rep.studentRows || [];
    const targetCodes = targetTp === 'ALL' ? tpCols.map(t => t.code) : [targetTp];
    const adjustments = [];
    const affectedTps = [];

    // Simpan peta nilai efektif hasil simulasi untuk menghitung rata-rata & peringkat baru
    const simTpMap = {}; // nisn -> { code -> newVal }
    rows.forEach(r => {
      simTpMap[r.nisn] = {};
      tpCols.forEach(tc => {
        const c = (r.tpScores && r.tpScores[tc.code]) || {};
        simTpMap[r.nisn][tc.code] = (c.effectivePct !== null && c.effectivePct !== undefined) ? Number(c.effectivePct) : null;
      });
    });

    targetCodes.forEach(code => {
      const entries = [];
      rows.forEach(r => {
        const cell = (r.tpScores && r.tpScores[code]) || {};
        if (cell.rawPct !== null && cell.rawPct !== undefined && !Number.isNaN(Number(cell.rawPct))) {
          entries.push({ nisn: r.nisn, nama: r.nama, raw: Number(cell.rawPct) });
        }
      });
      if (!entries.length) return;
      const below = entries.filter(e => e.raw < kktp);
      if (!below.length) return;

      affectedTps.push(code);
      const minRaw = Math.min(...entries.map(e => e.raw));
      const maxRaw = Math.max(...entries.map(e => e.raw));
      const above  = entries.filter(e => e.raw >= kktp);
      const minAbove = above.length ? Math.min(...above.map(e => e.raw)) : null;
      const minBelow = Math.min(...below.map(e => e.raw));
      const maxBelow = Math.max(...below.map(e => e.raw));

      entries.forEach(e => {
        let newVal = e.raw;
        if (method === 'PROPORTIONAL_ALL') {
          const effTargetMax = Math.min(100, Math.max(Number(targetMax || 95), maxRaw, kktp));
          if (maxRaw === minRaw) {
            newVal = kktp;
          } else {
            newVal = Math.round(kktp + ((e.raw - minRaw) / (maxRaw - minRaw)) * (effTargetMax - kktp));
          }
          newVal = Math.max(e.raw, Math.min(100, newVal));
        } else {
          // BELOW_KKTP_ONLY: siswa sudah >= KKTP tetap, < KKTP dinaikkan berjenjang aman tanpa menyalip >= KKTP
          if (e.raw < kktp) {
            const safeUpper = (minAbove !== null) ? Math.max(kktp, minAbove - 1) : kktp;
            if (maxBelow === minBelow || safeUpper <= kktp) {
              newVal = kktp;
            } else {
              newVal = Math.round(kktp + ((e.raw - minBelow) / (maxBelow - minBelow)) * (safeUpper - kktp));
            }
            newVal = Math.max(e.raw, Math.min(100, newVal));
          }
        }

        simTpMap[e.nisn][code] = newVal;
        if (newVal !== e.raw || method === 'PROPORTIONAL_ALL') {
          adjustments.push({
            nisn: e.nisn,
            nama: e.nama,
            tpCode: code,
            rawScore: e.raw,
            adjustedScore: newVal,
            delta: newVal - e.raw
          });
        }
      });
    });

    // Hitung peringkat sebelum & sesudah simulasi berdasarkan rata-rata seluruh TP siswa
    const rawRanks = assignRanksByField(rows, r => r.tpAvgRaw);
    const simAvgs = {};
    rows.forEach(r => {
      const vals = tpCols.map(tc => simTpMap[r.nisn][tc.code]).filter(v => v !== null && v !== undefined);
      simAvgs[r.nisn] = vals.length ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
    });
    const simRanks = assignRanksByField(rows, r => simAvgs[r.nisn]);

    const previewRows = adjustments.map(a => {
      const rIdx = rows.findIndex(r => r.nisn === a.nisn);
      return {
        ...a,
        rawAvg: rIdx >= 0 ? rows[rIdx].tpAvgRaw : null,
        simAvg: simAvgs[a.nisn],
        rankBefore: rIdx >= 0 ? (rawRanks[rIdx] || '-') : '-',
        rankAfter: rIdx >= 0 ? (simRanks[rIdx] || '-') : '-'
      };
    });

    return { adjustments, previewRows, affectedTps, simTpMap, simAvgs, rawRanks, simRanks };
  }

  function openTpKatrolModal(rep, onSaved) {
    const tpCols = rep.tpColumns || [];
    const rows   = rep.studentRows || [];
    const defaultKktp = Number(rep.defaultKktp || window.LMS_CONFIG.DEFAULT_KKTP || 75);

    if (!tpCols.length) {
      return window.toast('Belum ada data Tujuan Pembelajaran (TP) dari Sumatif yang sudah dinilai.', 'warning');
    }

    // Cari nilai maksimum asli di kelas untuk default Target Maks yang aman
    let maxObserved = defaultKktp;
    rows.forEach(r => {
      tpCols.forEach(tc => {
        const sc = (r.tpScores && r.tpScores[tc.code]) || {};
        if (sc.rawPct !== null && sc.rawPct !== undefined && Number(sc.rawPct) > maxObserved) {
          maxObserved = Number(sc.rawPct);
        }
      });
    });
    const defaultTargetMax = Math.min(100, Math.max(maxObserved, Math.min(100, defaultKktp + 20)));

    window.openModal({
      title: `✨ Naikkan Nilai < KKTP (Adil & Menjaga Peringkat) — ${rep.subject}`,
      size: 'xl',
      bodyHtml: `
        <div class="alert-info" style="margin-bottom:14px;font-size:13.5px;">
          Nilai asli Sumatif siswa tetap tersimpan aman di database. Fitur ini menghitung penyesuaian yang adil agar siswa di bawah KKTP mencapai ketuntasan tanpa menggeser peringkat secara tidak adil.
        </div>

        <div class="form-row-3" style="background:var(--surface-2);padding:14px 16px;border-radius:14px;border:1px solid var(--border);margin-bottom:14px;">
          <div class="form-group">
            <label>Pilih Tujuan Pembelajaran (TP)</label>
            <select id="kt-tp">
              <option value="ALL">Semua TP yang Memiliki Nilai &lt; KKTP</option>
              ${tpCols.map(tc => `<option value="${window.esc(tc.code)}">${window.esc(tc.code)} — ${window.esc(tc.title)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>Metode Penambahan Nilai</label>
            <select id="kt-method">
              <option value="PROPORTIONAL_ALL">Skala Proporsional Utuh (Peringkat 100% Terjaga)</option>
              <option value="BELOW_KKTP_ONLY">Khusus Siswa &lt; KKTP Saja (Siswa Tuntas Tetap)</option>
            </select>
          </div>
          <div class="form-group">
            <label>Batas KKTP</label>
            <input id="kt-kktp" type="number" min="1" max="100" value="${defaultKktp}" />
          </div>
        </div>

        <div id="kt-max-wrap" class="form-row" style="margin-bottom:14px;align-items:center;">
          <div class="form-group" style="margin-bottom:0;">
            <label>Target Nilai Tertinggi (Skala Proporsional, otomatis &ge; nilai tertinggi asli)</label>
            <input id="kt-max" type="number" min="${defaultKktp}" max="100" value="${defaultTargetMax}" />
          </div>
          <div id="kt-method-desc" class="text-muted" style="font-size:13px;padding-top:18px;"></div>
        </div>

        <div id="kt-summary" style="margin-bottom:12px;"></div>
        <div id="kt-preview" style="max-height:340px;overflow:auto;border:1px solid var(--border);border-radius:12px;"></div>
      `,
      footerHtml: `
        ${rep.hasSavedKatrol ? `<button type="button" class="btn btn-outline" id="kt-reset" style="margin-right:auto;color:var(--danger-text);">${window.icon('refresh', 14)} Reset ke Nilai Asli</button>` : ''}
        <button type="button" class="btn btn-ghost" onclick="window.closeModal()">Batal</button>
        <button type="button" class="btn btn-primary" id="kt-save">${window.icon('check', 15)} Terapkan &amp; Simpan Penyesuaian</button>
      `,
      onOpen: (body, foot) => {
        const tpSel   = body.querySelector('#kt-tp');
        const methSel = body.querySelector('#kt-method');
        const kktpInp = body.querySelector('#kt-kktp');
        const maxInp  = body.querySelector('#kt-max');
        const maxWrap = body.querySelector('#kt-max-wrap');
        const descEl  = body.querySelector('#kt-method-desc');
        const sumEl   = body.querySelector('#kt-summary');
        const prevEl  = body.querySelector('#kt-preview');
        let latestResult = null;

        const updatePreview = () => {
          const method = methSel.value;
          const kktp   = Math.max(1, Math.min(100, Number(kktpInp.value || 75)));
          const tMax   = Math.max(kktp, Math.min(100, Number(maxInp.value || 95)));
          maxWrap.querySelector('#kt-max').disabled = (method !== 'PROPORTIONAL_ALL');
          descEl.innerHTML = method === 'PROPORTIONAL_ALL'
            ? 'Semua nilai pada TP terkait dipetakan proporsional dari rentang <code>[Min Asli .. Maks Asli]</code> ke <code>[KKTP .. Target Maks]</code> sehingga selisih nilai proporsional dan ranking tidak pernah tertukar.'
            : 'Siswa yang sudah tuntas (&ge; KKTP) nilainya tetap. Siswa &lt; KKTP dinaikkan berjenjang ke batas KKTP (atau maksimal 1 poin di bawah siswa tuntas terendah) agar tidak menyalip siswa yang tuntas murni.';

          latestResult = computeFairTpKatrol(rep, {
            targetTp: tpSel.value,
            method,
            kktp,
            targetMax: tMax
          });

          const changedCount = latestResult.previewRows.filter(x => x.delta > 0).length;
          if (!latestResult.previewRows.length) {
            sumEl.innerHTML = `<div class="alert-success">Semua siswa pada pilihan TP ini sudah mencapai atau melampaui KKTP (${kktp}). Tidak ada nilai yang perlu dinaikkan.</div>`;
            prevEl.innerHTML = `<div class="text-muted text-center" style="padding:24px;">Tidak ada data di bawah KKTP.</div>`;
            return;
          }

          sumEl.innerHTML = `
            <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
              <span class="badge badge-primary">TP Terdampak: ${latestResult.affectedTps.map(window.esc).join(', ')}</span>
              <span class="badge badge-success">${changedCount} nilai siswa dinaikkan</span>
              <span class="badge badge-info">Total baris tersimpan: ${latestResult.previewRows.length}</span>
            </div>`;

          prevEl.innerHTML = `
            <table class="data-table">
              <thead>
                <tr>
                  <th>Nama Siswa</th>
                  <th>Kode TP</th>
                  <th>Nilai Asli</th>
                  <th>Penambahan</th>
                  <th>Nilai Baru</th>
                  <th>Peringkat Rata TP</th>
                </tr>
              </thead>
              <tbody>
                ${latestResult.previewRows.map(pr => `
                  <tr>
                    <td><strong>${window.esc(pr.nama)}</strong><div class="text-soft" style="font-size:11.5px;">${window.esc(pr.nisn)}</div></td>
                    <td><span class="badge badge-neutral">${window.esc(pr.tpCode)}</span></td>
                    <td class="${pr.rawScore >= kktp ? 'score-pass' : 'score-fail'}">${pr.rawScore}</td>
                    <td>${pr.delta > 0 ? `<span class="badge badge-success">+${pr.delta}</span>` : `<span class="badge badge-neutral">0</span>`}</td>
                    <td><strong class="score-pass">${pr.adjustedScore}</strong></td>
                    <td>
                      <span class="badge badge-neutral">#${pr.rankBefore} &rarr; #${pr.rankAfter}</span>
                      ${pr.rankBefore === pr.rankAfter ? '<span class="badge badge-success" style="margin-left:4px;">Tetap</span>' : ''}
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table>`;
        };

        tpSel.addEventListener('change', updatePreview);
        methSel.addEventListener('change', updatePreview);
        kktpInp.addEventListener('input', updatePreview);
        maxInp.addEventListener('input', updatePreview);
        updatePreview();

        foot.querySelector('#kt-save').onclick = async () => {
          if (!latestResult || !latestResult.adjustments.length) {
            return window.toast('Tidak ada nilai di bawah KKTP untuk disesuaikan.', 'warning');
          }
          const kktp = Math.max(1, Math.min(100, Number(kktpInp.value || 75)));
          const tMax = Math.max(kktp, Math.min(100, Number(maxInp.value || 95)));
          const res = await window.apiPost('saveTpScoreAdjustments', {
            subject: rep.subject,
            kelas: rep.kelas,
            semester: rep.semester || 'ALL',
            tahunAjaran: rep.tahunAjaran || 'ALL',
            method: methSel.value,
            kktp: kktp,
            params: { targetTp: tpSel.value, targetMax: tMax },
            adjustments: latestResult.adjustments
          }, { loadingText: 'Menyimpan penyesuaian nilai...' });
          window.closeModal();
          window.toast(res.message || 'Penyesuaian nilai berhasil disimpan!', 'success');
          if (typeof onSaved === 'function') onSaved();
        };

        const resetBtn = foot.querySelector('#kt-reset');
        if (resetBtn) {
          resetBtn.onclick = async () => {
            const tpLabel = tpSel.value === 'ALL' ? 'semua TP' : tpSel.value;
            const ok = await window.confirmDialog({
              title: 'Reset ke Nilai Asli Sumatif',
              message: `Kembalikan nilai ${tpLabel} pada ${rep.subject} (${rep.kelas}) ke nilai asli Sumatif?`,
              okText: 'Ya, Reset', okClass: 'btn-danger'
            });
            if (!ok) return;
            const res = await window.apiPost('resetTpScoreAdjustments', {
              subject: rep.subject,
              kelas: rep.kelas,
              semester: rep.semester || 'ALL',
              tahunAjaran: rep.tahunAjaran || 'ALL',
              tpCode: tpSel.value
            }, { loadingText: 'Mengembalikan nilai asli...' });
            window.closeModal();
            window.toast(res.message || 'Nilai berhasil dikembalikan ke Nilai Asli.', 'success');
            if (typeof onSaved === 'function') onSaved();
          };
        }
      }
    });
  }

  function buildTpReportExportModel(rep, useRawMode) {
    const tpCols = rep.tpColumns || [];
    const rows   = rep.studentRows || [];
    const kktp   = Number(rep.defaultKktp || 75);
    const ranks  = assignRanksByField(rows, r => useRawMode ? r.tpAvgRaw : r.tpAvgEffective);

    const preparedRows = rows.map((r, idx) => {
      const tpVals = {};
      tpCols.forEach(tc => {
        const cell = (r.tpScores && r.tpScores[tc.code]) || {};
        const v = useRawMode ? cell.rawPct : cell.effectivePct;
        tpVals[tc.code] = {
          val: (v !== null && v !== undefined) ? Number(v) : null,
          raw: (cell.rawPct !== null && cell.rawPct !== undefined) ? Number(cell.rawPct) : null,
          delta: Number(cell.delta || 0),
          hasAdj: Boolean(cell.hasAdjustment && !useRawMode),
          kktp: Number(cell.kktp || kktp)
        };
      });
      const avg = useRawMode ? r.tpAvgRaw : r.tpAvgEffective;
      const status = (avg === null || avg === undefined)
        ? 'Belum Ada Nilai'
        : (avg >= kktp ? 'Tuntas' : 'Perlu Bimbingan');

      // Rekapitulasi TP Terbaik & TP Perlu Bimbingan (< KKTP) per siswa
      const scoredTps = tpCols
        .map(tc => {
          const c = tpVals[tc.code];
          return (c && c.val !== null) ? { code: tc.code, title: tc.title || tc.code, val: c.val, kktp: c.kktp } : null;
        })
        .filter(Boolean);

      let bestTps = [];
      let bestScore = null;
      let guidanceTps = [];
      if (scoredTps.length) {
        bestScore = Math.max(...scoredTps.map(x => x.val));
        bestTps = scoredTps.filter(x => x.val === bestScore);
        guidanceTps = scoredTps.filter(x => x.val < x.kktp).sort((a, b) => a.val - b.val);
      }

      const formatTpWithDesc = (x) => {
        const hasDesc = x.title && x.title.trim() && x.title.trim().toLowerCase() !== x.code.trim().toLowerCase();
        return hasDesc ? `${x.code} — ${x.title} (${x.val})` : `${x.code} (${x.val})`;
      };

      const bestSummary = bestTps.length
        ? `${bestTps.map(x => x.code).join(', ')} (${bestScore})`
        : '-';
      const bestDetailed = bestTps.length
        ? bestTps.map(formatTpWithDesc).join('; ')
        : '-';
      const guidanceSummary = !scoredTps.length
        ? '-'
        : (guidanceTps.length ? guidanceTps.map(x => `${x.code} (${x.val})`).join(', ') : 'Tuntas Semua TP');
      const guidanceDetailed = !scoredTps.length
        ? '-'
        : (guidanceTps.length ? guidanceTps.map(formatTpWithDesc).join('; ') : 'Tuntas Semua TP');

      const narasiTerbaik = bestTps.length
        ? `Menunjukkan penguasaan sangat baik pada ${bestTps.map(x => `${x.code} (${x.title})`).join('; ')} dengan capaian ${bestScore}.`
        : '-';
      const narasiBimbingan = !scoredTps.length
        ? '-'
        : (guidanceTps.length
            ? `Perlu bimbingan lebih lanjut pada ${guidanceTps.map(x => `${x.code} (${x.title}: ${x.val})`).join('; ')}.`
            : 'Sudah menuntaskan seluruh Tujuan Pembelajaran dengan baik.');

      return {
        no: idx + 1,
        nisn: r.nisn,
        nama: r.nama,
        kelas: r.kelas,
        tpVals,
        avg: (avg !== null && avg !== undefined) ? Number(avg) : null,
        rank: ranks[idx] || '-',
        status,
        bestScore,
        bestTps,
        guidanceTps,
        bestSummary,
        bestDetailed,
        guidanceSummary,
        guidanceDetailed,
        narasiTerbaik,
        narasiBimbingan
      };
    });

    const tpSummaries = tpCols.map(tc => {
      const nums = preparedRows.map(r => r.tpVals[tc.code].val).filter(v => v !== null);
      const tuntas = nums.filter(v => v >= kktp).length;
      return {
        code: tc.code,
        title: tc.title,
        avg: nums.length ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length) : '-',
        max: nums.length ? Math.max(...nums) : '-',
        min: nums.length ? Math.min(...nums) : '-',
        tuntasPct: nums.length ? Math.round((tuntas / nums.length) * 100) + '%' : '-'
      };
    });

    const avgNums = preparedRows.map(r => r.avg).filter(v => v !== null);
    const tuntasTotal = avgNums.filter(v => v >= kktp).length;

    return {
      kktp,
      preparedRows,
      tpSummaries,
      overallAvg: avgNums.length ? Math.round(avgNums.reduce((a, b) => a + b, 0) / avgNums.length) : '-',
      overallMax: avgNums.length ? Math.max(...avgNums) : '-',
      overallMin: avgNums.length ? Math.min(...avgNums) : '-',
      overallTuntasPct: avgNums.length ? `${tuntasTotal}/${avgNums.length} (${Math.round((tuntasTotal / avgNums.length) * 100)}%)` : '-'
    };
  }

  async function exportTpMatrixExcel(rep, useRawMode) {
    try {
      const XLSX = await ensureXlsxLoaded();
      const tpCols = rep.tpColumns || [];
      const model  = buildTpReportExportModel(rep, useRawMode);
      const modeLabel = useRawMode ? 'Nilai Asli Sumatif' : (rep.hasSavedKatrol ? 'Nilai Penyesuaian (Katrol KKTP)' : 'Nilai Asli Sumatif');
      const totalCols = 3 + tpCols.length + 5; // No, NISN, Nama + TPs + Rata-rata, Rank, Status, TP Terbaik, Perlu Bimbingan
      const padRow = (arr) => {
        const out = arr.slice();
        while (out.length < totalCols) out.push('');
        return out;
      };

      const aoa = [
        padRow([window.LMS_CONFIG.SCHOOL_NAME.toUpperCase()]),
        padRow([window.LMS_CONFIG.SCHOOL_SUB]),
        padRow(['REKAP NILAI & PENCAPAIAN TUJUAN PEMBELAJARAN (TP) — SUMBER DATA SUMATIF']),
        padRow([`Mata Pelajaran: ${rep.subject}`, '', `Kelas: ${rep.kelas}`, `KKTP: ${model.kktp}`, `Sumber Nilai: ${modeLabel}`]),
        padRow([]),
        ['No', 'NISN', 'Nama Siswa', ...tpCols.map(tc => tc.code), 'Rata-rata TP', 'Peringkat', 'Status Ketuntasan', 'TP Terbaik', 'TP Perlu Bimbingan']
      ];

      model.preparedRows.forEach(r => {
        aoa.push([
          r.no,
          r.nisn,
          r.nama,
          ...tpCols.map(tc => r.tpVals[tc.code].val !== null ? r.tpVals[tc.code].val : '-'),
          r.avg !== null ? r.avg : '-',
          r.rank,
          r.status,
          r.bestDetailed,
          r.guidanceDetailed
        ]);
      });

      aoa.push(['', '', 'Rata-rata Kelas', ...model.tpSummaries.map(s => s.avg), model.overallAvg, '', '', '', '']);
      aoa.push(['', '', 'Nilai Tertinggi', ...model.tpSummaries.map(s => s.max), model.overallMax, '', '', '', '']);
      aoa.push(['', '', 'Nilai Terendah',  ...model.tpSummaries.map(s => s.min), model.overallMin, '', '', '', '']);
      aoa.push(['', '', 'Ketuntasan KKTP', ...model.tpSummaries.map(s => s.tuntasPct), model.overallTuntasPct, '', '', '', '']);

      const ws1 = XLSX.utils.aoa_to_sheet(aoa);
      ws1['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: totalCols - 1 } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: totalCols - 1 } },
        { s: { r: 2, c: 0 }, e: { r: 2, c: totalCols - 1 } }
      ];
      ws1['!cols'] = [
        { wch: 5 },
        { wch: 15 },
        { wch: 30 },
        ...tpCols.map(() => ({ wch: 11 })),
        { wch: 13 },
        { wch: 11 },
        { wch: 18 },
        { wch: 44 },
        { wch: 46 }
      ];
      ws1['!pageSetup'] = { orientation: 'landscape', paperSize: 9, fitToWidth: 1, fitToHeight: 0 };

      const ws2 = XLSX.utils.json_to_sheet(tpCols.map((tc, i) => ({
        No: i + 1,
        Kode_TP: tc.code,
        Deskripsi_Tujuan_Pembelajaran: tc.title,
        Rata_Rata_Kelas: model.tpSummaries[i] ? model.tpSummaries[i].avg : '-',
        Ketuntasan: model.tpSummaries[i] ? model.tpSummaries[i].tuntasPct : '-'
      })));
      ws2['!cols'] = [{ wch: 5 }, { wch: 14 }, { wch: 62 }, { wch: 16 }, { wch: 14 }];

      const ws3 = XLSX.utils.json_to_sheet(model.preparedRows.map(r => ({
        No: r.no,
        NISN: r.nisn,
        Nama_Siswa: r.nama,
        Rata_Rata_TP: r.avg !== null ? r.avg : '-',
        TP_Terbaik_Ringkas: r.bestSummary,
        TP_Terbaik_Lengkap_Deskripsi: r.bestDetailed,
        TP_Perlu_Bimbingan_Ringkas: r.guidanceSummary,
        TP_Perlu_Bimbingan_Lengkap_Deskripsi: r.guidanceDetailed,
        Narasi_Capaian_Terbaik: r.narasiTerbaik,
        Narasi_Perlu_Bimbingan: r.narasiBimbingan
      })));
      ws3['!cols'] = [{ wch: 5 }, { wch: 15 }, { wch: 28 }, { wch: 14 }, { wch: 20 }, { wch: 46 }, { wch: 24 }, { wch: 48 }, { wch: 52 }, { wch: 52 }];
      ws3['!pageSetup'] = { orientation: 'landscape', paperSize: 9, fitToWidth: 1, fitToHeight: 0 };

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws1, 'Rekap_Nilai_TP');
      XLSX.utils.book_append_sheet(wb, ws3, 'Pencapaian_TP_Siswa');
      XLSX.utils.book_append_sheet(wb, ws2, 'Daftar_TP');
      const safeName = `Rekap_TP_${rep.subject}_${rep.kelas}`.replace(/[^a-zA-Z0-9_-]+/g, '_');
      XLSX.writeFile(wb, `${safeName}.xlsx`);
      window.toast('File Excel siap cetak berhasil diunduh!', 'success');
    } catch (err) {
      window.toast('Gagal mengekspor Excel: ' + (err.message || err), 'error');
    }
  }

  function printTpMatrixPdf(rep, useRawMode) {
    const tpCols = rep.tpColumns || [];
    const model  = buildTpReportExportModel(rep, useRawMode);
    const modeLabel = useRawMode ? 'Nilai Asli Sumatif' : (rep.hasSavedKatrol ? 'Nilai Penyesuaian (Katrol Adil)' : 'Nilai Asli Sumatif');
    const teacherName = (window.AppState.user && window.AppState.user.nama) || '........................................';
    const todayStr = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    const win = window.open('', '_blank');
    if (!win) {
      return window.toast('Izinkan pop-up browser untuk membuka pratinjau cetak PDF.', 'warning');
    }

    const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Rekap Nilai TP — ${window.esc(rep.subject)} (${window.esc(rep.kelas)})</title>
  <style>
    @page { size: A4 landscape; margin: 11mm; }
    * { box-sizing: border-box; font-family: 'Segoe UI', Arial, sans-serif; }
    body { margin: 0; color: #0f172a; font-size: 11px; line-height: 1.4; }
    .kop { text-align: center; border-bottom: 2.5px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; }
    .kop h1 { font-size: 15px; margin: 0; letter-spacing: 0.4px; }
    .kop .sub { font-size: 11px; color: #334155; margin-top: 2px; }
    .kop .title { font-size: 13px; font-weight: 700; margin-top: 6px; text-transform: uppercase; }
    .meta { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; font-size: 11px; background: #f8fafc; border: 1px solid #cbd5e1; padding: 7px 10px; border-radius: 6px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    th, td { border: 1px solid #475569; padding: 5px 6px; text-align: center; }
    th { background: #e2e8f0; font-weight: 700; font-size: 10.5px; }
    td.left, th.left { text-align: left; }
    .fail { color: #b91c1c; font-weight: 700; background: #fef2f2; }
    .pass { color: #0f172a; }
    .kat { font-size: 9px; color: #047857; font-weight: 700; margin-left: 2px; }
    .tp-desc-mini { font-size: 9.5px; color: #334155; font-weight: 400; margin-top: 2px; line-height: 1.3; }
    tfoot td { background: #f1f5f9; font-weight: 700; }
    .tp-legend { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; margin-bottom: 14px; font-size: 10.5px; }
    .tp-legend strong { display: block; margin-bottom: 4px; }
    .tp-legend-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 4px 16px; }
    .ttd-row { display: flex; justify-content: space-between; margin-top: 14px; page-break-inside: avoid; }
    .ttd-box { width: 250px; text-align: center; font-size: 11px; }
    .ttd-space { height: 54px; }
    .no-print-bar { background: #1e293b; color: #fff; padding: 8px 14px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; border-radius: 6px; }
    @media print { .no-print-bar { display: none; } }
  </style>
</head>
<body>
  <div class="no-print-bar">
    <span>Pratinjau Cetak PDF A4 Landscape — Gunakan opsi <strong>Save as PDF / Simpan sebagai PDF</strong> atau cetak langsung.</span>
    <button onclick="window.print()" style="padding:6px 14px;font-weight:700;cursor:pointer;border:0;border-radius:6px;background:#4f46e5;color:#fff;">Cetak / Simpan PDF</button>
  </div>
  <div class="kop">
    <h1>${window.esc(window.LMS_CONFIG.SCHOOL_NAME.toUpperCase())}</h1>
    <div class="sub">${window.esc(window.LMS_CONFIG.SCHOOL_SUB)}</div>
    <div class="title">Rekap Nilai Siswa per Tujuan Pembelajaran (TP) — Data Sumatif</div>
  </div>
  <div class="meta">
    <div><strong>Mata Pelajaran:</strong> ${window.esc(rep.subject)}</div>
    <div><strong>Kelas:</strong> ${window.esc(rep.kelas)}</div>
    <div><strong>Semester / TA:</strong> ${window.esc(rep.semester || 'Semua')} / ${window.esc(rep.tahunAjaran || 'Semua')}</div>
    <div><strong>KKTP:</strong> ${model.kktp}</div>
    <div><strong>Mode Data:</strong> ${window.esc(modeLabel)}</div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:28px;">No</th>
        <th style="width:86px;">NISN</th>
        <th class="left" style="min-width:165px;">Nama Siswa</th>
        ${tpCols.map(tc => `<th>${window.esc(tc.code)}</th>`).join('')}
        <th style="width:52px;">Rata2</th>
        <th style="width:38px;">Rank</th>
        <th style="min-width:155px;">TP Terbaik (Deskripsi)</th>
        <th style="min-width:165px;">Perlu Bimbingan (Deskripsi)</th>
        <th style="width:76px;">Status</th>
      </tr>
    </thead>
    <tbody>
      ${model.preparedRows.map(r => `
        <tr>
          <td>${r.no}</td>
          <td>${window.esc(r.nisn)}</td>
          <td class="left"><strong>${window.esc(r.nama)}</strong></td>
          ${tpCols.map(tc => {
            const c = r.tpVals[tc.code];
            if (c.val === null) return `<td>-</td>`;
            const cls = c.val < model.kktp ? 'fail' : 'pass';
            const tag = (c.hasAdj && c.delta > 0) ? `<span class="kat">+${c.delta}</span>` : '';
            return `<td class="${cls}">${c.val}${tag}</td>`;
          }).join('')}
          <td><strong>${r.avg !== null ? r.avg : '-'}</strong></td>
          <td>${r.rank}</td>
          <td class="left">${r.bestTps.length ? r.bestTps.map(x => `<div><strong>${window.esc(x.code)} (${x.val})</strong><div class="tp-desc-mini">${window.esc(x.title)}</div></div>`).join('') : '-'}</td>
          <td class="left ${r.guidanceTps.length ? 'fail' : ''}">${!r.bestTps.length ? '-' : (r.guidanceTps.length ? r.guidanceTps.map(x => `<div><strong>${window.esc(x.code)} (${x.val})</strong><div class="tp-desc-mini">${window.esc(x.title)}</div></div>`).join('') : 'Tuntas Semua TP')}</td>
          <td>${window.esc(r.status)}</td>
        </tr>`).join('')}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="3" class="left">Rata-rata Kelas</td>
        ${model.tpSummaries.map(s => `<td>${s.avg}</td>`).join('')}
        <td>${model.overallAvg}</td>
        <td>-</td>
        <td colspan="3">${model.overallTuntasPct}</td>
      </tr>
      <tr>
        <td colspan="3" class="left">Ketuntasan (&ge; KKTP ${model.kktp})</td>
        ${model.tpSummaries.map(s => `<td>${s.tuntasPct}</td>`).join('')}
        <td colspan="5">${model.overallTuntasPct}</td>
      </tr>
    </tfoot>
  </table>
  ${tpCols.length ? `
    <div class="tp-legend">
      <strong>Keterangan Kode Tujuan Pembelajaran (TP):</strong>
      <div class="tp-legend-grid">
        ${tpCols.map(tc => `<div><strong>${window.esc(tc.code)}:</strong> ${window.esc(tc.title)}</div>`).join('')}
      </div>
    </div>` : ''}
  <div class="ttd-row">
    <div class="ttd-box">
      <div>Mengetahui,</div>
      <div>Kepala ${window.esc(window.LMS_CONFIG.SCHOOL_NAME)}</div>
      <div class="ttd-space"></div>
      <div><strong>................................................</strong></div>
      <div>NIP. ........................................</div>
    </div>
    <div class="ttd-box">
      <div>Cihaurbeuti, ${window.esc(todayStr)}</div>
      <div>Guru Mata Pelajaran / Guru Kelas</div>
      <div class="ttd-space"></div>
      <div><strong>${window.esc(teacherName)}</strong></div>
      <div>NIP. ........................................</div>
    </div>
  </div>
  <script>window.addEventListener('load', function(){ setTimeout(function(){ window.print(); }, 250); });</script>
</body>
</html>`;

    win.document.open();
    win.document.write(html);
    win.document.close();
  }

  /* =========================================================================
     1. TAB REKAP UTUH MAPEL & REKAP NILAI PER TP (DIPANGGIL DARI RUANG MAPEL)
     ========================================================================= */
  window.renderSubjectMasteryTab = async function (target, workspace) {
    if (!target || !workspace) return;
    target.innerHTML = `<div class="card text-center text-muted" style="padding:32px;">Menyusun rekap nilai per Tujuan Pembelajaran (TP) &amp; Sumatif...</div>`;

    try {
      const rep = await window.apiPost('getSubjectMasteryReport', {
        subject: workspace.subject,
        kelas: workspace.kelas,
        semester: window.AppState.subjectFilter.semester,
        tahunAjaran: window.AppState.subjectFilter.tahunAjaran
      }, { silent: false });

      const sum    = rep.summary || {};
      const cols   = rep.columns || [];
      const tpCols = rep.tpColumns || [];
      const rows   = rep.studentRows || [];
      const tps    = rep.tpMasteryChart || [];
      const kktp   = Number(rep.defaultKktp || 75);
      const isStaff = ['Admin', 'Guru', 'Kepala Sekolah'].includes(window.getUserRole());
      const canKatrol = window.isTeacherOrAdmin();

      const useRawMode = MasteryViewMode === 'raw';
      const tpModel = buildTpReportExportModel(rep, useRawMode);
      const belowKktpCount = rows.filter(r =>
        tpCols.some(tc => {
          const c = r.tpScores && r.tpScores[tc.code];
          return c && c.effectivePct !== null && c.effectivePct < kktp;
        })
      ).length;

      target.innerHTML = `
        <div class="kpi-grid">
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--primary-soft);color:var(--primary);">${window.icon('users', 20)}</div>
            <div><div class="kpi-label">Siswa Dinilai</div><div class="kpi-value">${sum.gradedStudents || 0}/${sum.totalStudents || 0}</div><div class="kpi-note">${window.esc(rep.kelas)}</div></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--info-soft);color:var(--info);">${window.icon('chart', 20)}</div>
            <div><div class="kpi-label">Rata-rata TP Kelas</div><div class="kpi-value">${tpModel.overallAvg}</div><div class="kpi-note">${useRawMode ? 'Nilai Asli Sumatif' : (rep.hasSavedKatrol ? 'Setelah Penyesuaian' : 'Nilai Sumatif')}</div></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--success-soft);color:var(--success);">${window.icon('checkCircle', 20)}</div>
            <div><div class="kpi-label">Ketuntasan TP Kelas</div><div class="kpi-value">${tpModel.overallTuntasPct}</div><div class="kpi-note">Batas KKTP ${kktp}</div></div>
          </div>
          <div class="kpi-card">
            <div class="kpi-icon" style="background:var(--purple-soft);color:var(--purple);">${window.icon('target', 20)}</div>
            <div><div class="kpi-label">Jumlah TP Terukur</div><div class="kpi-value">${tpCols.length}</div><div class="kpi-note">${belowKktpCount} siswa ada TP &lt; KKTP</div></div>
          </div>
        </div>

        <div class="chart-grid">
          <div class="card">
            <div class="card-header"><div><h3 class="card-title">Ketercapaian Tujuan Pembelajaran (TP)</h3><p class="card-sub">Persentase penguasaan rata-rata tiap kode TP dari data Sumatif</p></div></div>
            <div class="chart-box"><canvas id="chart-sub-tp"></canvas></div>
          </div>
          <div class="card">
            <div class="card-header"><div><h3 class="card-title">Rata-rata Nilai per Modul &amp; SAS</h3><p class="card-sub">Nilai efektif setelah kebijakan remedial</p></div></div>
            <div class="chart-box"><canvas id="chart-sub-cols"></canvas></div>
          </div>
        </div>

        <div class="tabs-bar" style="margin-bottom:14px;">
          <button type="button" class="tab-btn ${MasterySubTab === 'tp' ? 'active' : ''}" data-mast-tab="tp">${window.icon('target', 15)} Rekap Nilai per TP (${tpCols.length})</button>
          <button type="button" class="tab-btn ${MasterySubTab === 'achievement' ? 'active' : ''}" data-mast-tab="achievement">${window.icon('award', 15)} Pencapaian TP &amp; Deskripsi</button>
          <button type="button" class="tab-btn ${MasterySubTab === 'sumatif' ? 'active' : ''}" data-mast-tab="sumatif">${window.icon('layers', 15)} Rekap per Modul &amp; SAS (${cols.length})</button>
        </div>

        <div id="mast-panel-tp" class="${MasterySubTab === 'tp' ? '' : 'hidden'}">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Rekap Nilai per Tujuan Pembelajaran (TP) — ${window.esc(rep.subject)} (${window.esc(rep.kelas)})</h3>
                <p class="card-sub">Data diambil dari hasil Sumatif yang sudah dinilai &bull; KKTP: <strong>${kktp}</strong> ${rep.hasSavedKatrol ? '&bull; <span class="badge badge-success">Penyesuaian Nilai Aktif</span>' : ''}</p>
              </div>
              <div class="btn-group">
                ${rep.hasSavedKatrol ? `
                  <select id="tp-view-mode" style="padding:6px 10px;border-radius:10px;border:1.5px solid var(--border);background:var(--surface);font-size:13px;font-weight:700;">
                    <option value="effective" ${MasteryViewMode !== 'raw' ? 'selected' : ''}>Tampilkan: Nilai Penyesuaian</option>
                    <option value="raw" ${MasteryViewMode === 'raw' ? 'selected' : ''}>Tampilkan: Nilai Asli Sumatif</option>
                  </select>` : ''}
                ${(canKatrol && isStaff && tpCols.length) ? `
                  <button type="button" class="btn btn-primary btn-sm" id="btn-tp-katrol">${window.icon('spark', 14)} Naikkan Nilai (&lt; KKTP)</button>` : ''}
                <button type="button" class="btn btn-outline btn-sm" id="btn-tp-excel">${window.icon('download', 14)} Ekspor Excel</button>
                <button type="button" class="btn btn-outline btn-sm" id="btn-tp-pdf">${window.icon('printer', 14)} Cetak / PDF</button>
              </div>
            </div>

            ${(!rows.length || !tpCols.length) ? `
              <div class="text-muted text-center" style="padding:28px;">
                ${!rows.length ? 'Belum ada data siswa di kelas ini.' : 'Belum ada rincian nilai Tujuan Pembelajaran (TP) dari Sumatif yang sudah dinilai.'}
              </div>` : `
              <div class="table-wrap">
                <table class="data-table leger-table">
                  <thead>
                    <tr>
                      <th class="sticky-col">Siswa</th>
                      ${tpCols.map(tc => `<th title="${window.esc(tc.title)}">${window.esc(tc.code)}<div style="font-size:10.5px;font-weight:600;color:var(--text-soft);max-width:130px;overflow:hidden;text-overflow:ellipsis;">${window.esc(tc.title)}</div></th>`).join('')}
                      <th>Rata-rata TP</th>
                      <th>Peringkat</th>
                      <th>TP Terbaik</th>
                      <th>Perlu Bimbingan</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${tpModel.preparedRows.map(r => `
                      <tr>
                        <td class="sticky-col">
                          <button type="button" class="btn-link" onclick="window.navigateTo('rapor', { nisn: '${window.esc(r.nisn)}' })">${window.esc(r.nama)}</button>
                          <div class="text-soft" style="font-size:11.5px;">${window.esc(r.nisn)}</div>
                        </td>
                        ${tpCols.map(tc => {
                          const c = r.tpVals[tc.code];
                          if (c.val === null) return `<td class="text-soft">-</td>`;
                          const cls = c.val >= kktp ? 'score-pass' : 'score-fail';
                          const deltaTag = (c.hasAdj && c.delta > 0)
                            ? `<span class="score-rem-tag" title="Asli: ${c.raw}, Ditambah: +${c.delta}">+${c.delta}</span>`
                            : '';
                          return `<td class="${cls}">${c.val}${deltaTag}</td>`;
                        }).join('')}
                        <td><strong>${r.avg !== null ? r.avg : '-'}</strong></td>
                        <td><span class="badge badge-neutral">#${r.rank}</span></td>
                        <td style="min-width:190px;white-space:normal;">
                          ${r.bestTps.length ? `
                            <span class="badge badge-success">${window.esc(r.bestSummary)}</span>
                            <div class="text-muted" style="font-size:12px;margin-top:4px;">${r.bestTps.map(x => `${window.esc(x.code)}: ${window.esc(x.title)}`).join('<br/>')}</div>
                          ` : '<span class="text-soft">-</span>'}
                        </td>
                        <td style="min-width:200px;white-space:normal;">
                          ${!r.bestTps.length ? '<span class="text-soft">-</span>' : (r.guidanceTps.length ? `
                            <span class="badge badge-danger">${window.esc(r.guidanceSummary)}</span>
                            <div class="text-muted" style="font-size:12px;margin-top:4px;">${r.guidanceTps.map(x => `${window.esc(x.code)}: ${window.esc(x.title)} (${x.val})`).join('<br/>')}</div>
                          ` : `<span class="badge badge-success">Tuntas Semua TP</span>`)}
                        </td>
                        <td><span class="badge ${r.status === 'Tuntas' ? 'badge-success' : (r.status === 'Perlu Bimbingan' ? 'badge-danger' : 'badge-neutral')}">${window.esc(r.status)}</span></td>
                      </tr>`).join('')}
                  </tbody>
                  <tfoot>
                    <tr style="background:var(--surface-2);font-weight:700;">
                      <td class="sticky-col">Rata-rata Kelas</td>
                      ${tpModel.tpSummaries.map(s => `<td>${s.avg}</td>`).join('')}
                      <td>${tpModel.overallAvg}</td>
                      <td>-</td>
                      <td colspan="3">${tpModel.overallTuntasPct}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>`}
          </div>
        </div>

        <div id="mast-panel-achievement" class="${MasterySubTab === 'achievement' ? '' : 'hidden'}">
          <div class="card">
            <div class="card-header">
              <div>
                <h3 class="card-title">Rekapitulasi Pencapaian TP per Anak — ${window.esc(rep.subject)} (${window.esc(rep.kelas)})</h3>
                <p class="card-sub">Menampilkan TP dengan pencapaian terbaik, TP yang masih perlu bimbingan (&lt; KKTP ${kktp}), dan ringkasan deskripsi siap rapor.</p>
              </div>
              <div class="btn-group">
                <button type="button" class="btn btn-outline btn-sm" id="btn-ach-excel">${window.icon('download', 14)} Ekspor Excel</button>
                <button type="button" class="btn btn-outline btn-sm" id="btn-ach-pdf">${window.icon('printer', 14)} Cetak / PDF</button>
              </div>
            </div>
            ${(!rows.length || !tpCols.length) ? `
              <div class="text-muted text-center" style="padding:28px;">Belum ada rincian pencapaian TP dari Sumatif pada mata pelajaran ini.</div>` : `
              <div class="table-wrap">
                <table class="data-table">
                  <thead>
                    <tr>
                      <th style="width:42px;">No</th>
                      <th>Siswa</th>
                      <th>Rata2 TP</th>
                      <th>Pencapaian TP Terbaik</th>
                      <th>TP Perlu Bimbingan (&lt; KKTP ${kktp})</th>
                      <th>Deskripsi Capaian (Siap Rapor)</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${tpModel.preparedRows.map(r => `
                      <tr>
                        <td>${r.no}</td>
                        <td>
                          <button type="button" class="btn-link" onclick="window.navigateTo('rapor', { nisn: '${window.esc(r.nisn)}' })">${window.esc(r.nama)}</button>
                          <div class="text-soft" style="font-size:11.5px;">${window.esc(r.nisn)}</div>
                        </td>
                        <td><strong>${r.avg !== null ? r.avg : '-'}</strong></td>
                        <td>
                          ${r.bestTps.length ? `
                            <span class="badge badge-success">${window.esc(r.bestSummary)}</span>
                            <div class="text-muted" style="font-size:12px;margin-top:4px;">${r.bestTps.map(x => window.esc(x.title)).join('; ')}</div>
                          ` : '<span class="text-soft">-</span>'}
                        </td>
                        <td>
                          ${!r.bestTps.length ? '<span class="text-soft">-</span>' : (r.guidanceTps.length ? `
                            <span class="badge badge-danger">${window.esc(r.guidanceSummary)}</span>
                            <div class="text-muted" style="font-size:12px;margin-top:4px;">${r.guidanceTps.map(x => `${window.esc(x.code)}: ${window.esc(x.title)} (${x.val})`).join('<br/>')}</div>
                          ` : `<span class="badge badge-success">Semua TP Tuntas (&ge; ${kktp})</span>`)}
                        </td>
                        <td style="font-size:12.5px;min-width:250px;">
                          ${r.bestTps.length ? `
                            <div><strong style="color:var(--success-text);">Terbaik:</strong> ${window.esc(r.narasiTerbaik)}</div>
                            <div class="mt-1"><strong style="color:${r.guidanceTps.length ? 'var(--danger-text)' : 'var(--text-muted)'};">Tindak Lanjut:</strong> ${window.esc(r.narasiBimbingan)}</div>
                          ` : '<span class="text-soft">Belum ada nilai sumatif.</span>'}
                        </td>
                      </tr>`).join('')}
                  </tbody>
                </table>
              </div>`}
          </div>
        </div>

        <div id="mast-panel-sumatif" class="${MasterySubTab === 'sumatif' ? '' : 'hidden'}">
          <div class="card">
            <div class="card-header">
              <div><h3 class="card-title">Matriks Nilai per Paket Sumatif — ${window.esc(rep.subject)} (${window.esc(rep.kelas)})</h3><p class="card-sub">Tanda [R] menandakan nilai sudah melewati penyesuaian remedial</p></div>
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
                backgroundColor: tps.map(x => x.avgPct >= kktp ? '#059669' : '#d97706'),
                borderRadius: 6
              }]
            },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, max: 100 } } }
          }));
        }
      }

      target.querySelectorAll('[data-mast-tab]').forEach(btn => {
        btn.onclick = () => {
          MasterySubTab = btn.dataset.mastTab;
          target.querySelectorAll('[data-mast-tab]').forEach(b => b.classList.toggle('active', b === btn));
          target.querySelector('#mast-panel-tp').classList.toggle('hidden', MasterySubTab !== 'tp');
          target.querySelector('#mast-panel-achievement').classList.toggle('hidden', MasterySubTab !== 'achievement');
          target.querySelector('#mast-panel-sumatif').classList.toggle('hidden', MasterySubTab !== 'sumatif');
        };
      });

      const modeSel = target.querySelector('#tp-view-mode');
      if (modeSel) {
        modeSel.onchange = () => {
          MasteryViewMode = modeSel.value;
          window.renderSubjectMasteryTab(target, workspace);
        };
      }

      const btnKatrol = target.querySelector('#btn-tp-katrol');
      if (btnKatrol) {
        btnKatrol.onclick = () => openTpKatrolModal(rep, () => {
          MasteryViewMode = 'effective';
          window.renderSubjectMasteryTab(target, workspace);
        });
      }

      const btnTpExcel = target.querySelector('#btn-tp-excel');
      if (btnTpExcel) {
        btnTpExcel.onclick = () => {
          if (!rows.length || !tpCols.length) return window.toast('Belum ada data TP untuk diekspor.', 'warning');
          exportTpMatrixExcel(rep, useRawMode);
        };
      }

      const btnTpPdf = target.querySelector('#btn-tp-pdf');
      if (btnTpPdf) {
        btnTpPdf.onclick = () => {
          if (!rows.length || !tpCols.length) return window.toast('Belum ada data TP untuk dicetak.', 'warning');
          printTpMatrixPdf(rep, useRawMode);
        };
      }

      const btnAchExcel = target.querySelector('#btn-ach-excel');
      if (btnAchExcel) {
        btnAchExcel.onclick = () => {
          if (!rows.length || !tpCols.length) return window.toast('Belum ada data TP untuk diekspor.', 'warning');
          exportTpMatrixExcel(rep, useRawMode);
        };
      }
      const btnAchPdf = target.querySelector('#btn-ach-pdf');
      if (btnAchPdf) {
        btnAchPdf.onclick = () => {
          if (!rows.length || !tpCols.length) return window.toast('Belum ada data TP untuk dicetak.', 'warning');
          printTpMatrixPdf(rep, useRawMode);
        };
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
        <button type="button" class="btn btn-outline btn-sm" id="an-btn-tp-rekap">${window.icon('target', 15)} Rekap Nilai TP &amp; Katrol</button>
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
    container.querySelector('#an-btn-tp-rekap').onclick = () => {
      if (AnalState.kelas && AnalState.kelas !== 'ALL') {
        window.AppState.subjectFilter.kelas = AnalState.kelas;
      }
      window.AppState.currentSubjectTab = 'rekap';
      MasterySubTab = 'tp';
      window.navigateTo('subject', { subject: AnalState.subject });
    };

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

      // Rekapitulasi TP Terbaik & Perlu Bimbingan per Mata Pelajaran untuk siswa ini
      const tpDescMap = res.tpDescriptions || {};
      const tpBySubj = {};
      gradedSum.forEach(s => {
        const subj = String(s.subject || 'Umum').trim();
        const kktp = Number(s.kktp || 75);
        const tpObj = window.parseJsonSafe(s.tpSummaryJson || s.tpSummary, {});
        if (!tpBySubj[subj]) tpBySubj[subj] = { subject: subj, kktp, tps: {} };
        Object.keys(tpObj || {}).forEach(k => {
          const t = tpObj[k];
          if (!t) return;
          const code = String(t.code || k).trim();
          const officialTitle = tpDescMap[subj.toLowerCase() + '|' + code.toLowerCase()];
          const title = officialTitle || String(t.title || code).trim();
          if (!tpBySubj[subj].tps[code]) {
            tpBySubj[subj].tps[code] = { code, title, earned: 0, max: 0, pctList: [] };
          }
          const max = Number(t.max || 0);
          const earned = Number(t.earned || 0);
          if (max > 0) {
            tpBySubj[subj].tps[code].earned += earned;
            tpBySubj[subj].tps[code].max += max;
          } else if (t.pct !== undefined && t.pct !== null) {
            tpBySubj[subj].tps[code].pctList.push(Number(t.pct));
          }
        });
      });

      const subjectTpRecap = Object.values(tpBySubj).map(entry => {
        const tpVals = Object.values(entry.tps).map(t => {
          const val = t.max > 0
            ? Math.round((t.earned / t.max) * 100)
            : (t.pctList.length ? Math.round(t.pctList.reduce((a, b) => a + b, 0) / t.pctList.length) : 0);
          return { code: t.code, title: t.title, val };
        }).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));

        if (!tpVals.length) return null;
        const avgTp = Math.round(tpVals.reduce((a, b) => a + b.val, 0) / tpVals.length);
        const bestScore = Math.max(...tpVals.map(x => x.val));
        const bestTps = tpVals.filter(x => x.val === bestScore);
        const guidanceTps = tpVals.filter(x => x.val < entry.kktp).sort((a, b) => a.val - b.val);
        return {
          subject: entry.subject,
          kktp: entry.kktp,
          avgTp,
          bestScore,
          bestTps,
          guidanceTps
        };
      }).filter(Boolean).sort((a, b) => a.subject.localeCompare(b.subject));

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

        ${subjectTpRecap.length ? `
          <div class="card">
            <div class="card-header"><div><h3 class="card-title">Rekapitulasi Pencapaian Tujuan Pembelajaran (TP) per Mata Pelajaran</h3><p class="card-sub">TP terbaik dan TP yang masih perlu bimbingan (&lt; KKTP) berdasarkan hasil Sumatif</p></div></div>
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>Mata Pelajaran</th><th>Rata2 TP</th><th>Pencapaian TP Terbaik</th><th>TP Perlu Bimbingan</th></tr></thead>
                <tbody>
                  ${subjectTpRecap.map(rec => `
                    <tr>
                      <td><strong>${window.esc(rec.subject)}</strong><div class="text-soft" style="font-size:11.5px;">KKTP ${rec.kktp}</div></td>
                      <td><strong>${rec.avgTp}</strong></td>
                      <td>
                        <span class="badge badge-success">${window.esc(rec.bestTps.map(x => `${x.code} (${x.val})`).join(', '))}</span>
                        <div class="text-muted" style="font-size:12px;margin-top:3px;">${rec.bestTps.map(x => window.esc(x.title)).join('; ')}</div>
                      </td>
                      <td>
                        ${rec.guidanceTps.length ? `
                          <span class="badge badge-danger">${window.esc(rec.guidanceTps.map(x => `${x.code} (${x.val})`).join(', '))}</span>
                          <div class="text-muted" style="font-size:12px;margin-top:3px;">${rec.guidanceTps.map(x => `${window.esc(x.code)}: ${window.esc(x.title)}`).join('; ')}</div>
                        ` : `<span class="badge badge-success">Semua TP Tuntas</span>`}
                      </td>
                    </tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>` : ''}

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
