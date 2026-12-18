/* =========================================================================
   LMS V6.2 — MESIN KUIS ASESMEN AWAL/PENGAYAAN & PENAMPIL MATERI TERPADU
   - Editor Visual + Impor Cepat (Bulk Paste Word/ChatGPT/Gemini)
   - Pemain Kuis Interaktif Ramah Siswa SD + Penilaian Sisi Server
   - Rekap Hasil Diagnostik Kuis untuk Guru
   - Penampil Materi Embedded (YouTube, Google Drive Video/PDF/Buku, Slides)
   ========================================================================= */

(function () {
  'use strict';

  /* =========================================================================
     1. PENAMPIL MATERI TERPADU (TANPA KELUAR DARI LMS)
     ========================================================================= */
  function resolveEmbedInfo(rawUrl) {
    const url = String(rawUrl || '').trim();
    if (!url) return { kind: 'EMPTY', embedUrl: '', openUrl: '' };

    // 1. YouTube (watch, youtu.be, shorts, live, embed)
    const ytMatch = url.match(/(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts|live)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i);
    if (ytMatch && ytMatch[1]) {
      return {
        kind: 'YOUTUBE',
        label: 'Video YouTube',
        embedUrl: `https://www.youtube.com/embed/${ytMatch[1]}?rel=0`,
        openUrl: url
      };
    }

    // 2. Google Slides (Presentasi)
    const slideMatch = url.match(/docs\.google\.com\/presentation\/d\/([a-zA-Z0-9_-]+)/i);
    if (slideMatch && slideMatch[1]) {
      return {
        kind: 'SLIDES',
        label: 'Slide Presentasi',
        embedUrl: `https://docs.google.com/presentation/d/${slideMatch[1]}/embed?start=false&loop=false&delayms=3000`,
        openUrl: url
      };
    }

    // 3. Google Docs / Sheets
    const docMatch = url.match(/docs\.google\.com\/(document|spreadsheets)\/d\/([a-zA-Z0-9_-]+)/i);
    if (docMatch && docMatch[2]) {
      return {
        kind: 'DOCS',
        label: 'Dokumen Google',
        embedUrl: `https://docs.google.com/${docMatch[1]}/d/${docMatch[2]}/preview`,
        openUrl: url
      };
    }

    // 4. Google Drive (Video, PDF, Buku Digital, Gambar)
    const driveMatch = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?.*id=)([a-zA-Z0-9_-]+)/i);
    if (driveMatch && driveMatch[1]) {
      return {
        kind: 'GDRIVE',
        label: 'Media / Buku Google Drive',
        embedUrl: `https://drive.google.com/file/d/${driveMatch[1]}/preview`,
        openUrl: url
      };
    }

    // 5. Gambar Langsung
    if (/\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(url)) {
      return {
        kind: 'IMAGE',
        label: 'Gambar Materi',
        embedUrl: url,
        openUrl: url
      };
    }

    // 6. Tautan Web / Canva / PDF eksternal
    return {
      kind: 'WEB',
      label: 'Tautan Materi Web',
      embedUrl: url,
      openUrl: url
    };
  }

  window.openMaterialViewerModal = function (item, opts = {}) {
    const effUrl = item.effectiveUrl || item.url || '';
    const info   = resolveEmbedInfo(effUrl);
    const isStudent = window.getUserRole() === 'Siswa';
    const st     = item.studentState || {};

    let viewerHtml = '';
    if (info.kind === 'EMPTY') {
      viewerHtml = `<div class="alert-info">Materi ini tidak memiliki tautan media. Baca petunjuk di bawah untuk mempelajarinya.</div>`;
    } else if (info.kind === 'IMAGE') {
      viewerHtml = `
        <div style="text-align:center;background:var(--surface-2);border:1.5px solid var(--border);border-radius:14px;padding:14px;">
          <img src="${window.esc(info.embedUrl)}" alt="${window.esc(item.judul)}" style="max-width:100%;max-height:62vh;border-radius:10px;object-fit:contain;" />
        </div>`;
    } else {
      viewerHtml = `
        <div class="material-frame-wrap">
          <iframe src="${window.esc(info.embedUrl)}" title="${window.esc(item.judul)}" allow="autoplay; fullscreen; encrypted-media" allowfullscreen></iframe>
        </div>
        <div class="text-muted mt-2" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <span>Sumber: <strong>${window.esc(info.label)}</strong></span>
          <a href="${window.esc(info.openUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-xs">${window.icon('external', 13)} Buka di Tab Baru (Jika tidak muncul)</a>
        </div>`;
    }

    window.openModal({
      title: `📖 ${item.judul || 'Materi Belajar'}`,
      size: 'xl',
      bodyHtml: `
        ${item.deskripsi ? `<div class="alert-info" style="margin-bottom:14px;white-space:pre-line;">${window.esc(item.deskripsi)}</div>` : ''}
        ${viewerHtml}
      `,
      footerHtml: `
        <button type="button" class="btn btn-ghost" onclick="window.closeModal()">Tutup</button>
        ${isStudent ? `
          <button type="button" class="btn ${st.completed ? 'btn-outline' : 'btn-success'} btn-lg" id="btn-viewer-done">
            ${window.icon('checkCircle', 18)} ${st.completed ? 'Sudah Dipelajari (Tandai Ulang)' : 'Saya Sudah Selesai Membaca / Menonton'}
          </button>` : ''}
      `,
      onOpen: (body, foot) => {
        const doneBtn = foot.querySelector('#btn-viewer-done');
        if (doneBtn) {
          doneBtn.onclick = async () => {
            await window.apiPost('markItemProgress', {
              itemId: item.itemId,
              modulId: item.modulId || '',
              status: 'Selesai'
            }, { loadingText: 'Menyimpan progres belajar...' });
            window.closeModal();
            window.toast('Hebat! Materi sudah ditandai selesai.', 'success');
            if (typeof opts.onCompleted === 'function') opts.onCompleted();
          };
        }
      }
    });
  };

  /* =========================================================================
     2. PARSER IMPOR CEPAT (BULK PASTE SOAL DARI WORD / CHATGPT / GEMINI)
     ========================================================================= */
  function parseBulkQuizText(rawText) {
    const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
    const questions = [];
    let current = null;

    const pushCurrent = () => {
      if (!current || !current.q.trim()) return;
      if (current.options.length < 2) {
        current.options = ['Benar', 'Salah'];
        current.type = 'BS';
      }
      if (current.answer < 0 || current.answer >= current.options.length) current.answer = 0;
      questions.push(current);
    };

    const letterToIndex = (ch) => {
      const idx = 'ABCDEF'.indexOf(String(ch || '').trim().toUpperCase());
      return idx >= 0 ? idx : 0;
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const optMatch = line.match(/^([A-F])[.)]\s+(.+)$/i);
      const ansMatch = line.match(/^(?:kunci|jawaban|answer)\s*[:=\-]?\s*([A-F]|benar|salah)/i);
      const expMatch = line.match(/^(?:pembahasan|penjelasan|catatan)\s*[:=\-]?\s*(.+)$/i);
      const qNumMatch = line.match(/^(?:soal\s*)?\d+[.)]\s+(.+)$/i);

      if (ansMatch && current) {
        const val = ansMatch[1].toUpperCase();
        if (val === 'BENAR') current.answer = 0;
        else if (val === 'SALAH') current.answer = 1;
        else current.answer = letterToIndex(val);
        continue;
      }

      if (expMatch && current) {
        current.explanation = expMatch[1].trim();
        continue;
      }

      if (optMatch && current) {
        current.options.push(optMatch[2].trim());
        current.type = current.options.length <= 2 ? current.type : 'PG';
        continue;
      }

      if (qNumMatch || !current) {
        pushCurrent();
        current = {
          q: qNumMatch ? qNumMatch[1].trim() : line,
          type: 'PG',
          options: [],
          answer: 0,
          explanation: ''
        };
      } else if (current.options.length === 0) {
        current.q += '\n' + line;
      } else {
        // Tambahan baris pada opsi terakhir
        current.options[current.options.length - 1] += ' ' + line;
      }
    }
    pushCurrent();
    return questions;
  }

  /* =========================================================================
     3. BUILDER KUIS CANGGIH & MUDAH (UNTUK GURU)
     ========================================================================= */
  window.openQuizBuilderModal = function ({ initialConfig = {}, title = 'Pengaturan Kuis Interaktif', onSave }) {
    const cfg = Object.assign({
      quizMode: 'NATIVE',
      timeLimitMin: 0,
      passingScore: 70,
      shuffleQuestions: false,
      shuffleOptions: false,
      showResultToStudent: true,
      questions: []
    }, initialConfig || {});

    let questions = (Array.isArray(cfg.questions) && cfg.questions.length)
      ? cfg.questions.map(q => ({
          q: String(q.q || ''),
          type: q.type || 'PG',
          options: Array.isArray(q.options) && q.options.length ? q.options.slice() : ['', '', '', ''],
          answer: Number(q.answer || 0),
          explanation: String(q.explanation || '')
        }))
      : [{ q: '', type: 'PG', options: ['', '', '', ''], answer: 0, explanation: '' }];

    let activeTab = 'visual';

    window.openModal({
      title: `✨ ${title}`,
      size: 'lg',
      bodyHtml: `
        <div class="alert-info" style="margin-bottom:14px;">
          Susun soal dengan klik langsung atau gunakan tab <strong>⚡ Impor Cepat</strong> untuk menempel banyak soal sekaligus dari Word / Gemini / ChatGPT.
        </div>

        <div class="form-row-3" style="background:var(--surface-2);padding:12px 14px;border-radius:12px;border:1px solid var(--border);margin-bottom:14px;">
          <div class="form-group">
            <label>Batas Waktu (Menit, 0 = Bebas)</label>
            <input id="qb-time" type="number" min="0" max="120" value="${Number(cfg.timeLimitMin || 0)}" />
          </div>
          <div class="form-group">
            <label>Ambang Siap Belajar (%)</label>
            <input id="qb-pass" type="number" min="0" max="100" value="${Number(cfg.passingScore || 70)}" />
          </div>
          <div class="form-group">
            <label>Tampilkan Pembahasan ke Siswa</label>
            <select id="qb-show">
              <option value="1" ${cfg.showResultToStudent !== false ? 'selected' : ''}>Ya, Tampilkan Skor &amp; Pembahasan</option>
              <option value="0" ${cfg.showResultToStudent === false ? 'selected' : ''}>Hanya Tanda Selesai</option>
            </select>
          </div>
        </div>

        <div style="display:flex;gap:18px;flex-wrap:wrap;margin-bottom:14px;">
          <label style="display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:600;cursor:pointer;">
            <input type="checkbox" id="qb-shuf-q" ${cfg.shuffleQuestions ? 'checked' : ''} /> Acak urutan soal tiap siswa
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:13.5px;font-weight:600;cursor:pointer;">
            <input type="checkbox" id="qb-shuf-o" ${cfg.shuffleOptions ? 'checked' : ''} /> Acak pilihan jawaban
          </label>
        </div>

        <div class="tabs-bar" style="margin-bottom:14px;">
          <button type="button" class="tab-btn active" data-qb-tab="visual">📝 Editor Soal (<span id="qb-cnt">${questions.length}</span>)</button>
          <button type="button" class="tab-btn" data-qb-tab="bulk">⚡ Impor Cepat (Tempel Soal)</button>
        </div>

        <div id="qb-panel-visual">
          <div id="qb-list"></div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:10px;">
            <button type="button" class="btn btn-outline btn-sm" id="qb-add-pg">${window.icon('plus', 14)} Tambah Pilihan Ganda</button>
            <button type="button" class="btn btn-outline btn-sm" id="qb-add-bs">${window.icon('plus', 14)} Tambah Benar / Salah</button>
          </div>
        </div>

        <div id="qb-panel-bulk" class="hidden">
          <div class="form-group">
            <label>Tempel Daftar Soal di Sini (Format: Nomor, A/B/C/D, Kunci: B, Pembahasan: ...)</label>
            <textarea id="qb-bulk-text" rows="10" placeholder="Contoh:
1. Lambang sila pertama Pancasila adalah...
A. Rantai
B. Bintang
C. Pohon Beringin
D. Kepala Banteng
Kunci: B
Pembahasan: Sila pertama dilambangkan dengan bintang emas.

2. Bendera Indonesia berwarna merah dan putih.
A. Benar
B. Salah
Kunci: A"></textarea>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="qb-parse-append">⚡ Tambahkan ke Daftar Soal</button>
            <button type="button" class="btn btn-outline btn-sm" id="qb-parse-replace">🔄 Ganti Semua Soal dengan Hasil Impor</button>
          </div>
        </div>
      `,
      footerHtml: `
        <button type="button" class="btn btn-ghost" onclick="window.closeModal()">Batal</button>
        <button type="button" class="btn btn-primary" id="qb-save">${window.icon('check', 15)} Simpan Susunan Kuis</button>
      `,
      onOpen: (body, foot) => {
        const listEl = body.querySelector('#qb-list');
        const cntEl  = body.querySelector('#qb-cnt');

        const syncDomToState = () => {
          listEl.querySelectorAll('.quiz-builder-item').forEach((card, idx) => {
            const q = questions[idx];
            if (!q) return;
            q.q = card.querySelector('.qb-q-input')?.value || '';
            q.explanation = card.querySelector('.qb-exp-input')?.value || '';
            const optInputs = card.querySelectorAll('.qb-opt-input');
            q.options = Array.from(optInputs).map(inp => inp.value);
            const checkedRadio = card.querySelector(`input[name="qb-ans-${idx}"]:checked`);
            if (checkedRadio) q.answer = Number(checkedRadio.value);
          });
        };

        const renderQuestions = () => {
          cntEl.textContent = questions.length;
          if (!questions.length) {
            listEl.innerHTML = `<div class="text-muted text-center" style="padding:20px;">Belum ada soal. Tambahkan soal di bawah atau pakai Impor Cepat.</div>`;
            return;
          }
          listEl.innerHTML = questions.map((q, idx) => `
            <div class="quiz-builder-item" data-qidx="${idx}">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
                <div style="display:flex;align-items:center;gap:8px;">
                  <span class="badge badge-primary">Soal ${idx + 1}</span>
                  <span class="badge badge-neutral">${q.type === 'BS' ? 'Benar / Salah' : 'Pilihan Ganda'}</span>
                </div>
                <button type="button" class="btn btn-ghost btn-xs qb-del" data-qidx="${idx}" style="color:var(--danger-text);">${window.icon('trash', 13)} Hapus</button>
              </div>
              <div class="form-group">
                <label>Pertanyaan *</label>
                <textarea class="qb-q-input" rows="2" placeholder="Tuliskan pertanyaan untuk siswa...">${window.esc(q.q)}</textarea>
              </div>
              <div class="form-group">
                <label>Pilihan Jawaban (klik bulatan di kiri untuk menandai Kunci Jawaban Benar)</label>
                <div style="display:grid;gap:8px;">
                  ${q.options.map((opt, oIdx) => `
                    <div style="display:flex;align-items:center;gap:8px;">
                      <input type="radio" name="qb-ans-${idx}" value="${oIdx}" ${Number(q.answer) === oIdx ? 'checked' : ''} style="width:18px;height:18px;cursor:pointer;flex-shrink:0;" title="Tandai sebagai kunci benar" />
                      <span class="badge badge-neutral" style="min-width:28px;justify-content:center;">${String.fromCharCode(65 + oIdx)}</span>
                      <input type="text" class="qb-opt-input" value="${window.esc(opt)}" placeholder="Pilihan ${String.fromCharCode(65 + oIdx)}" />
                    </div>
                  `).join('')}
                </div>
              </div>
              <div class="form-group">
                <label>Pembahasan Singkat (Opsional)</label>
                <input type="text" class="qb-exp-input" value="${window.esc(q.explanation || '')}" placeholder="Penjelasan singkat mengapa jawaban tersebut benar..." />
              </div>
            </div>
          `).join('');

          listEl.querySelectorAll('.qb-del').forEach(btn => {
            btn.onclick = () => {
              syncDomToState();
              questions.splice(Number(btn.dataset.qidx), 1);
              renderQuestions();
            };
          });
        };

        const switchTab = (tab) => {
          activeTab = tab;
          body.querySelectorAll('[data-qb-tab]').forEach(b => b.classList.toggle('active', b.dataset.qbTab === tab));
          body.querySelector('#qb-panel-visual').classList.toggle('hidden', tab !== 'visual');
          body.querySelector('#qb-panel-bulk').classList.toggle('hidden', tab !== 'bulk');
        };

        body.querySelectorAll('[data-qb-tab]').forEach(btn => {
          btn.onclick = () => {
            if (activeTab === 'visual') syncDomToState();
            switchTab(btn.dataset.qbTab);
          };
        });

        body.querySelector('#qb-add-pg').onclick = () => {
          syncDomToState();
          questions.push({ q: '', type: 'PG', options: ['', '', '', ''], answer: 0, explanation: '' });
          renderQuestions();
        };

        body.querySelector('#qb-add-bs').onclick = () => {
          syncDomToState();
          questions.push({ q: '', type: 'BS', options: ['Benar', 'Salah'], answer: 0, explanation: '' });
          renderQuestions();
        };

        const runBulkParse = (replaceAll) => {
          const raw = body.querySelector('#qb-bulk-text').value.trim();
          if (!raw) return window.toast('Tempel teks soal terlebih dahulu.', 'warning');
          const parsed = parseBulkQuizText(raw);
          if (!parsed.length) return window.toast('Format soal belum terbaca. Pastikan soal diawali nomor (1., 2.) dan pilihan A., B., C., D.', 'warning');
          syncDomToState();
          if (replaceAll) {
            questions = parsed;
          } else {
            // Hapus 1 slot kosong bawaan jika belum diisi
            if (questions.length === 1 && !questions[0].q.trim()) questions = [];
            questions = questions.concat(parsed);
          }
          renderQuestions();
          switchTab('visual');
          window.toast(`Berhasil mengimpor ${parsed.length} soal!`, 'success');
        };

        body.querySelector('#qb-parse-append').onclick = () => runBulkParse(false);
        body.querySelector('#qb-parse-replace').onclick = () => runBulkParse(true);

        foot.querySelector('#qb-save').onclick = () => {
          if (activeTab === 'visual') syncDomToState();
          const cleaned = questions
            .map(q => ({
              q: String(q.q || '').trim(),
              type: q.type || 'PG',
              options: (q.options || []).map(o => String(o || '').trim()).filter(Boolean),
              answer: Number(q.answer || 0),
              explanation: String(q.explanation || '').trim()
            }))
            .filter(q => q.q && q.options.length >= 2);

          if (!cleaned.length) {
            return window.toast('Minimal isi 1 soal lengkap beserta pilihan jawabannya.', 'warning');
          }
          cleaned.forEach(q => {
            if (q.answer < 0 || q.answer >= q.options.length) q.answer = 0;
          });

          const finalCfg = {
            quizMode: 'NATIVE',
            timeLimitMin: Number(body.querySelector('#qb-time').value || 0),
            passingScore: Number(body.querySelector('#qb-pass').value || 70),
            showResultToStudent: body.querySelector('#qb-show').value === '1',
            shuffleQuestions: body.querySelector('#qb-shuf-q').checked,
            shuffleOptions: body.querySelector('#qb-shuf-o').checked,
            questions: cleaned
          };

          window.closeModal();
          if (typeof onSave === 'function') onSave(finalCfg);
        };

        renderQuestions();
      }
    });
  };

  /* =========================================================================
     4. PEMAIN KUIS INTERAKTIF (RAMAH SISWA SD + REVIEW HASIL)
     ========================================================================= */
  window.openQuizRunnerModal = function (item, opts = {}) {
    const cfg       = item.config || {};
    const rawQs     = Array.isArray(cfg.questions) ? cfg.questions : [];
    const st        = item.studentState || {};
    const isStudent = window.getUserRole() === 'Siswa';
    const isPreview = !isStudent;

    if (!rawQs.length) {
      return window.toast('Soal kuis pada aktivitas ini belum disusun oleh guru.', 'warning');
    }

    // Jika siswa sudah pernah mengerjakan dan pembahasan boleh ditampilkan, tampilkan ringkasan hasil + review
    if (isStudent && st.completed) {
      const savedAns = window.parseJsonSafe(st.answersJson, {});
      const picked = Array.isArray(savedAns.selected) ? savedAns.selected : [];
      const showReview = cfg.showResultToStudent !== false && rawQs[0].answer !== undefined;
      const readiness = savedAns.readiness || ((st.score >= (cfg.passingScore || 70)) ? 'Siap Belajar' : 'Perlu Pendampingan');

      window.openModal({
        title: `🎯 Hasil Kuis: ${item.judul}`,
        size: 'lg',
        bodyHtml: `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;padding:18px 20px;border-radius:16px;background:var(--primary-soft);border:1.5px solid #c7d2fe;margin-bottom:16px;">
            <div>
              <div style="font-size:13px;font-weight:700;color:var(--primary-text);">Nilai Kuis Anda</div>
              <div style="font-size:32px;font-weight:800;color:var(--primary);line-height:1.15;">${st.score !== null && st.score !== undefined ? st.score : 100}</div>
              <div class="text-muted mt-1">${savedAns.correctCount !== undefined ? `${savedAns.correctCount} dari ${savedAns.totalQuestions || rawQs.length} soal benar` : 'Sudah dikerjakan'}</div>
            </div>
            <div style="text-align:right;">
              <span class="badge ${readiness === 'Siap Belajar' ? 'badge-success' : (readiness === 'Berkembang' ? 'badge-warning' : 'badge-info')}" style="font-size:14px;padding:7px 14px;">${window.esc(readiness)}</span>
            </div>
          </div>
          ${showReview ? rawQs.map((q, idx) => {
            const ch = picked[idx] !== undefined ? Number(picked[idx]) : -1;
            const ok = ch === Number(q.answer);
            return `
              <div style="border:1.5px solid ${ok ? '#86efac' : '#fca5a5'};background:${ok ? '#f0fdf4' : '#fef2f2'};border-radius:14px;padding:14px 16px;margin-bottom:12px;">
                <div style="font-weight:700;font-size:15px;margin-bottom:8px;">${idx + 1}. ${window.esc(q.q)}</div>
                <div style="font-size:13.5px;">Jawaban kamu: <strong>${ch >= 0 && q.options[ch] ? window.esc(q.options[ch]) : 'Tidak dijawab'}</strong> ${ok ? '✅' : '❌'}</div>
                ${!ok && q.options[q.answer] ? `<div style="font-size:13.5px;color:var(--success-text);margin-top:3px;">Jawaban benar: <strong>${window.esc(q.options[q.answer])}</strong></div>` : ''}
                ${q.explanation ? `<div class="text-muted mt-1">💡 ${window.esc(q.explanation)}</div>` : ''}
              </div>`;
          }).join('') : `<div class="alert-info">Aktivitas ini sudah kamu selesaikan. Silakan lanjutkan ke langkah belajar berikutnya!</div>`}
        `,
        footerHtml: `<button type="button" class="btn btn-primary" onclick="window.closeModal()">Tutup</button>`
      });
      return;
    }

    // Susun urutan tampil (bisa acak bila diaktifkan dan bukan preview guru)
    let displayQuestions = rawQs.map((q, origIdx) => {
      const optList = (q.options || []).map((txt, oIdx) => ({ txt, origOptIdx: oIdx }));
      if (cfg.shuffleOptions && !isPreview) {
        for (let i = optList.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [optList[i], optList[j]] = [optList[j], optList[i]];
        }
      }
      return { q: q.q, type: q.type, origQIdx: origIdx, options: optList };
    });

    if (cfg.shuffleQuestions && !isPreview) {
      for (let i = displayQuestions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [displayQuestions[i], displayQuestions[j]] = [displayQuestions[j], displayQuestions[i]];
      }
    }

    const chosenOrigAnswers = new Array(rawQs.length).fill(-1);
    let curSlide = 0;
    let startedAt = Date.now();
    let timerId = null;

    window.openModal({
      title: `${isPreview ? '👁️ Pratinjau Kuis: ' : '🧭 '}${item.judul}`,
      size: 'lg',
      bodyHtml: `<div id="qr-root"></div>`,
      footerHtml: `<div id="qr-foot" style="display:flex;align-items:center;justify-content:space-between;width:100%;gap:10px;flex-wrap:wrap;"></div>`,
      onOpen: (body, foot) => {
        const root = body.querySelector('#qr-root');
        const footBox = foot.querySelector('#qr-foot');

        const stopTimer = () => { if (timerId) { clearInterval(timerId); timerId = null; } };

        const submitQuiz = async () => {
          stopTimer();
          if (isPreview) {
            window.closeModal();
            return window.toast('Pratinjau selesai. Untuk mengisi kuis sebagai siswa, gunakan akun Siswa.', 'info');
          }
          const durationSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
          const res = await window.apiPost('markItemProgress', {
            itemId: item.itemId,
            modulId: item.modulId || '',
            status: 'Selesai',
            durationSec,
            answers: { selected: chosenOrigAnswers }
          }, { loadingText: 'Memeriksa jawaban kuis...' });

          const sum = res.quizSummary;
          if (sum) {
            root.innerHTML = `
              <div style="text-align:center;padding:24px 16px;">
                <div style="font-size:48px;margin-bottom:8px;">🎉</div>
                <h2 style="font-size:22px;font-weight:800;margin-bottom:6px;">Kuis Selesai!</h2>
                ${sum.showResultToStudent ? `
                  <div style="font-size:42px;font-weight:800;color:var(--primary);margin:10px 0;">${sum.score}</div>
                  <p style="font-size:15.5px;font-weight:700;margin-bottom:10px;">Benar ${sum.correctCount} dari ${sum.totalQuestions} soal</p>
                  <span class="badge ${sum.readiness === 'Siap Belajar' ? 'badge-success' : (sum.readiness === 'Berkembang' ? 'badge-warning' : 'badge-info')}" style="font-size:14px;padding:7px 16px;">Status: ${window.esc(sum.readiness)}</span>
                ` : `<p class="text-muted">Jawabanmu sudah tersimpan dengan baik. Kamu bisa melanjutkan ke langkah berikutnya!</p>`}
              </div>`;
            footBox.innerHTML = `<div></div><button type="button" class="btn btn-primary btn-lg" id="qr-finish-close">Lanjut Belajar</button>`;
            footBox.querySelector('#qr-finish-close').onclick = () => {
              window.closeModal();
              if (typeof opts.onCompleted === 'function') opts.onCompleted();
            };
          } else {
            window.closeModal();
            window.toast('Kuis berhasil dikirim!', 'success');
            if (typeof opts.onCompleted === 'function') opts.onCompleted();
          }
        };

        const renderQuestionSlide = () => {
          const dq = displayQuestions[curSlide];
          const pickedOrig = chosenOrigAnswers[dq.origQIdx];
          const answeredCnt = chosenOrigAnswers.filter(x => x !== -1).length;

          const timeLimitSec = Number(cfg.timeLimitMin || 0) * 60;
          let timerBadge = '';
          if (timeLimitSec > 0 && !isPreview) {
            const left = Math.max(0, timeLimitSec - Math.floor((Date.now() - startedAt) / 1000));
            const mm = String(Math.floor(left / 60)).padStart(2, '0');
            const ss = String(left % 60).padStart(2, '0');
            timerBadge = `<span class="badge ${left <= 60 ? 'badge-danger' : 'badge-warning'}" id="qr-timer">⏱️ ${mm}:${ss}</span>`;
          }

          root.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
              <span class="badge badge-primary" style="font-size:13px;">Soal ${curSlide + 1} dari ${displayQuestions.length}</span>
              <div style="display:flex;gap:8px;align-items:center;">
                <span class="badge badge-neutral">${answeredCnt}/${displayQuestions.length} terjawab</span>
                ${timerBadge}
              </div>
            </div>

            <div class="quiz-nav-dots">
              ${displayQuestions.map((x, idx) => {
                const isAns = chosenOrigAnswers[x.origQIdx] !== -1;
                return `<button type="button" class="quiz-dot ${idx === curSlide ? 'active' : ''} ${isAns ? 'answered' : ''}" data-dot="${idx}">${idx + 1}</button>`;
              }).join('')}
            </div>

            <div class="quiz-question-box">
              <div class="quiz-q-text">${curSlide + 1}. ${window.esc(dq.q)}</div>
              <div class="quiz-options">
                ${dq.options.map((opt, idx) => {
                  const sel = pickedOrig === opt.origOptIdx;
                  return `
                    <button type="button" class="quiz-opt-btn ${sel ? 'selected' : ''}" data-opt="${opt.origOptIdx}">
                      <span class="quiz-opt-letter">${String.fromCharCode(65 + idx)}</span>
                      <span>${window.esc(opt.txt)}</span>
                    </button>`;
                }).join('')}
              </div>
            </div>
          `;

          root.querySelectorAll('[data-dot]').forEach(b => {
            b.onclick = () => { curSlide = Number(b.dataset.dot); renderQuestionSlide(); };
          });
          root.querySelectorAll('[data-opt]').forEach(b => {
            b.onclick = () => {
              chosenOrigAnswers[dq.origQIdx] = Number(b.dataset.opt);
              renderQuestionSlide();
            };
          });

          const isLast = curSlide === displayQuestions.length - 1;
          footBox.innerHTML = `
            <button type="button" class="btn btn-outline" id="qr-prev" ${curSlide === 0 ? 'disabled' : ''}>⬅️ Sebelumnya</button>
            <div style="display:flex;gap:10px;">
              ${!isLast
                ? `<button type="button" class="btn btn-primary" id="qr-next">Berikutnya ➡️</button>`
                : `<button type="button" class="btn btn-success btn-lg" id="qr-submit">${isPreview ? 'Tutup Pratinjau' : '✅ Kumpulkan Jawaban'}</button>`}
            </div>
          `;

          const prevBtn = footBox.querySelector('#qr-prev');
          if (prevBtn) prevBtn.onclick = () => { curSlide = Math.max(0, curSlide - 1); renderQuestionSlide(); };
          const nextBtn = footBox.querySelector('#qr-next');
          if (nextBtn) nextBtn.onclick = () => { curSlide = Math.min(displayQuestions.length - 1, curSlide + 1); renderQuestionSlide(); };
          const subBtn = footBox.querySelector('#qr-submit');
          if (subBtn) subBtn.onclick = async () => {
            const emptyCnt = chosenOrigAnswers.filter(x => x === -1).length;
            if (!isPreview && emptyCnt > 0) {
              const ok = await window.confirmDialog({
                title: 'Kumpulkan Jawaban Kuis?',
                message: `Masih ada ${emptyCnt} soal yang belum dijawab. Tetap kumpulkan sekarang?`,
                okText: 'Ya, Kumpulkan'
              });
              if (!ok) return;
            }
            submitQuiz();
          };
        };

        // Layar pembuka yang ramah sebelum mulai
        root.innerHTML = `
          <div style="text-align:center;padding:20px 12px;">
            <div style="font-size:44px;margin-bottom:8px;">🧭</div>
            <h3 style="font-size:20px;font-weight:800;margin-bottom:8px;">${window.esc(item.judul)}</h3>
            ${item.deskripsi ? `<p class="text-muted" style="max-width:520px;margin:0 auto 16px;">${window.esc(item.deskripsi)}</p>` : ''}
            <div style="display:inline-flex;gap:10px;flex-wrap:wrap;justify-content:center;margin-bottom:18px;">
              <span class="badge badge-primary" style="font-size:13.5px;padding:6px 14px;">📝 ${rawQs.length} Soal</span>
              <span class="badge badge-info" style="font-size:13.5px;padding:6px 14px;">⏱️ ${Number(cfg.timeLimitMin || 0) > 0 ? cfg.timeLimitMin + ' Menit' : 'Waktu Fleksibel'}</span>
            </div>
            <div>
              <button type="button" class="btn btn-primary btn-lg" id="qr-start">🚀 ${isPreview ? 'Mulai Pratinjau Soal' : 'Mulai Kerjakan Kuis'}</button>
            </div>
          </div>
        `;
        footBox.innerHTML = `<div></div><button type="button" class="btn btn-ghost" onclick="window.closeModal()">Tutup</button>`;

        root.querySelector('#qr-start').onclick = () => {
          startedAt = Date.now();
          const timeLimitSec = Number(cfg.timeLimitMin || 0) * 60;
          if (timeLimitSec > 0 && !isPreview) {
            timerId = setInterval(() => {
              const left = timeLimitSec - Math.floor((Date.now() - startedAt) / 1000);
              const tEl = body.querySelector('#qr-timer');
              if (tEl && left >= 0) {
                const mm = String(Math.floor(left / 60)).padStart(2, '0');
                const ss = String(left % 60).padStart(2, '0');
                tEl.textContent = `⏱️ ${mm}:${ss}`;
              }
              if (left <= 0) submitQuiz();
            }, 1000);
          }
          renderQuestionSlide();
        };
      }
    });
  };

  /* =========================================================================
     5. REKAP HASIL DIAGNOSTIK KUIS UNTUK GURU
     ========================================================================= */
  window.openQuizResultsModal = async function (item) {
    try {
      const res = await window.apiPost('getQuizResults', {
        itemId: item.itemId,
        kelas: window.AppState.workspace?.kelas || item.kelas || ''
      }, { loadingText: 'Memuat hasil diagnostik kuis...' });

      const rows   = res.results || [];
      const qStats = res.questionStats || [];
      const avg    = rows.length ? Math.round(rows.reduce((a, b) => a + Number(b.score || 0), 0) / rows.length) : 0;
      const siap   = rows.filter(r => r.readiness === 'Siap Belajar').length;

      window.openModal({
        title: `📊 Hasil Kuis: ${item.judul}`,
        size: 'lg',
        bodyHtml: `
          <div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px;">
            <div class="kpi-card">
              <div><div class="kpi-label">Siswa Mengerjakan</div><div class="kpi-value">${rows.length}/${res.totalStudents || rows.length}</div></div>
            </div>
            <div class="kpi-card">
              <div><div class="kpi-label">Rata-rata Skor</div><div class="kpi-value">${rows.length ? avg : '-'}</div></div>
            </div>
            <div class="kpi-card">
              <div><div class="kpi-label">Siap Belajar</div><div class="kpi-value">${siap}</div></div>
            </div>
          </div>

          ${!rows.length ? `<div class="text-muted text-center" style="padding:24px;">Belum ada siswa yang mengerjakan kuis ini.</div>` : `
            <div class="table-wrap" style="margin-bottom:18px;">
              <table class="data-table">
                <thead><tr><th>Nama Siswa</th><th>Skor</th><th>Kategori Kesiapan</th><th>Durasi</th><th>Waktu</th></tr></thead>
                <tbody>
                  ${rows.map(r => {
                    const cls = r.readiness === 'Siap Belajar' ? 'badge-success' : (r.readiness === 'Berkembang' ? 'badge-warning' : 'badge-danger');
                    return `
                      <tr>
                        <td><strong>${window.esc(r.nama)}</strong><div class="text-soft">${window.esc(r.nisn)}</div></td>
                        <td><strong>${r.score}</strong>${r.correctCount !== null ? ` (${r.correctCount}/${r.totalQuestions})` : ''}</td>
                        <td><span class="badge ${cls}">${window.esc(r.readiness)}</span></td>
                        <td>${r.durationSec ? r.durationSec + ' dtk' : '-'}</td>
                        <td class="text-muted">${window.formatDateWib(r.timestamp)}</td>
                      </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>`}

          ${qStats.length ? `
            <h4 style="font-size:15px;font-weight:800;margin-bottom:10px;">Tingkat Pemahaman Per Soal</h4>
            <div class="table-wrap">
              <table class="data-table">
                <thead><tr><th>No</th><th>Pertanyaan</th><th>Menjawab Benar</th></tr></thead>
                <tbody>
                  ${qStats.map(q => {
                    const pct = q.attemptCount ? Math.round((q.correctCount / q.attemptCount) * 100) : 0;
                    return `
                      <tr>
                        <td><strong>${q.index + 1}</strong></td>
                        <td>${window.esc(q.q)}</td>
                        <td><span class="badge ${pct >= 70 ? 'badge-success' : 'badge-warning'}">${q.correctCount}/${q.attemptCount} (${pct}%)</span></td>
                      </tr>`;
                  }).join('')}
                </tbody>
              </table>
            </div>` : ''}
        `,
        footerHtml: `<button type="button" class="btn btn-primary" onclick="window.closeModal()">Tutup</button>`
      });
    } catch (err) {
      window.toast('Gagal memuat hasil kuis: ' + err.message, 'error');
    }
  };
})();
