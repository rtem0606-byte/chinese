/* ================================================================
   HSK 1 Standard Course Workbook — Интерактивная рабочая тетрадь
   Файл: workbook.js (Уроки 1–15 + Пробный экзамен HSK 1)
   ================================================================ */

(function () {
  const WB_STORAGE_KEY = 'zh_hsk1_workbook_v1';

  const wbState = {
    activeId: 1, // 1..15 or 'exam'
    activeSub: 'reading', // depends on lesson type
    showPinyin: true,
    showRu: false,
    completedUnits: [], // [1, 2, ..., 'exam']
    // Ephemeral exercise state per rendered view
    answers: {},
    checked: {},
    pairTargets: {}, // for pronunciation minimal pairs: { pairIdx: 0|1 }
    activeRadicalChar: null
  };

  function loadWbState() {
    try {
      const raw = localStorage.getItem(WB_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.completedUnits)) wbState.completedUnits = parsed.completedUnits;
      if (typeof parsed.showPinyin === 'boolean') wbState.showPinyin = parsed.showPinyin;
    } catch (e) {}
  }

  function saveWbState() {
    try {
      localStorage.setItem(WB_STORAGE_KEY, JSON.stringify({
        completedUnits: wbState.completedUnits,
        showPinyin: wbState.showPinyin
      }));
    } catch (e) {}
    updateWbHeaderPill();
  }

  function updateWbHeaderPill() {
    const el = document.getElementById('headerWbCount');
    if (el) el.textContent = `${wbState.completedUnits.length} / 16`;
  }

  function markWbUnitComplete(id, forceVal = null) {
    const idx = wbState.completedUnits.indexOf(id);
    if (forceVal === true) {
      if (idx < 0) wbState.completedUnits.push(id);
    } else if (forceVal === false) {
      if (idx >= 0) wbState.completedUnits.splice(idx, 1);
    } else {
      if (idx >= 0) wbState.completedUnits.splice(idx, 1);
      else wbState.completedUnits.push(id);
    }
    saveWbState();
    renderWbGrid();
    renderWbView();
  }

  /* ==================== GRID OF 15 LESSONS + MODEL TEST ==================== */
  function renderWbGrid() {
    const grid = document.getElementById('wbLessonGrid');
    if (!grid || !window.WORKBOOK_LESSONS) return;
    grid.innerHTML = '';

    window.WORKBOOK_LESSONS.forEach(l => {
      const isDone = wbState.completedUnits.includes(l.num);
      const isActive = wbState.activeId === l.num;
      const btn = document.createElement('button');
      btn.className = 'wb-tile' + (isActive ? ' active' : '') + (isDone ? ' done' : '') + (l.part2 ? ' part2' : '');
      btn.innerHTML = `
        <div class="wb-tile-top">
          <span class="tb-num-badge">Урок ${l.num}</span>
          <span class="wb-tile-status">${isDone ? '✓' : (l.part2 ? 'Ч.2' : '')}</span>
        </div>
        <div class="wb-tile-zh">${l.zh}</div>
        <div class="wb-tile-ru">${l.ru}</div>
      `;
      btn.onclick = () => selectWbUnit(l.num);
      grid.appendChild(btn);
    });

    // Special Tile: HSK 1 Model Test
    const examDone = wbState.completedUnits.includes('exam');
    const examActive = wbState.activeId === 'exam';
    const examBtn = document.createElement('button');
    examBtn.className = 'wb-tile exam-tile' + (examActive ? ' active' : '') + (examDone ? ' done' : '');
    examBtn.innerHTML = `
      <div class="wb-tile-top">
        <span class="tb-num-badge" style="color:var(--accent); border-color:var(--accent-border);">Экзамен</span>
        <span class="wb-tile-status">${examDone ? '✓ Сдан' : '20 вопр.'}</span>
      </div>
      <div class="wb-tile-zh">模拟试卷</div>
      <div class="wb-tile-ru">Пробный HSK 1</div>
    `;
    examBtn.onclick = () => selectWbUnit('exam');
    grid.appendChild(examBtn);
  }

  function selectWbUnit(id) {
    wbState.activeId = id;
    wbState.answers = {};
    wbState.checked = {};
    wbState.pairTargets = {};
    wbState.activeRadicalChar = null;

    if (id === 'exam') {
      wbState.activeSub = 'exam';
    } else {
      const lesson = window.WORKBOOK_LESSONS.find(l => l.num === id);
      wbState.activeSub = (lesson && lesson.type === 'phonetics_intro') ? 'drills' : 'reading';
    }
    renderWbGrid();
    renderWbView();
    const view = document.getElementById('wbUnitView');
    if (view) view.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function setWbSub(sub) {
    wbState.activeSub = sub;
    renderWbView();
  }

  /* ==================== INTERACTIVE HANDLERS ==================== */
  function wbSetAns(key, val) {
    wbState.answers[key] = val;
    renderWbView();
  }

  function wbCheckSection(secKey) {
    wbState.checked[secKey] = true;
    renderWbView();
  }

  function wbResetSection(secKey, prefix) {
    wbState.checked[secKey] = false;
    Object.keys(wbState.answers).forEach(k => {
      if (k.startsWith(prefix)) delete wbState.answers[k];
    });
    renderWbView();
  }

  function wbPlayMinimalPair(pairIdx, pair) {
    if (wbState.pairTargets[pairIdx] === undefined) {
      wbState.pairTargets[pairIdx] = Math.random() < 0.5 ? 0 : 1;
    }
    const chosen = pair[wbState.pairTargets[pairIdx]];
    window.speakChinese(chosen.zh);
  }

  function wbGuessMinimalPair(pairIdx, sideIdx, pair) {
    if (wbState.pairTargets[pairIdx] === undefined) {
      wbPlayMinimalPair(pairIdx, pair);
      return;
    }
    wbState.answers['pair_' + pairIdx] = sideIdx;
    renderWbView();
  }

  function wbNextMinimalPair(pairIdx) {
    delete wbState.pairTargets[pairIdx];
    delete wbState.answers['pair_' + pairIdx];
    renderWbView();
  }

  function wbSelectRadicalChar(ch) {
    wbState.activeRadicalChar = (wbState.activeRadicalChar === ch) ? null : ch;
    renderWbView();
  }

  function wbAssignRadical(groupId) {
    if (!wbState.activeRadicalChar) return;
    wbState.answers['rad_' + wbState.activeRadicalChar] = groupId;
    wbState.activeRadicalChar = null;
    renderWbView();
  }

  function wbRemoveRadical(ch) {
    delete wbState.answers['rad_' + ch];
    renderWbView();
  }

  function wbJumpToChar(ch) {
    if (typeof window.jumpToWritingChar === 'function') {
      window.jumpToWritingChar(ch);
    }
  }

  function handleWbMp3Import(event) {
    const files = event.target.files;
    if (!files || !files.length) return;
    if (window.AudioEngine && window.AudioEngine.registerWorkbookAudioFiles) {
      window.AudioEngine.registerWorkbookAudioFiles(files);
    }
    event.target.value = '';
  }

  /* ==================== RENDERING: LESSONS 1-2 ==================== */
  function renderIntroLesson(lesson) {
    const sub = wbState.activeSub;
    let body = '';

    if (sub === 'drills') {
      body = `
        <div class="wb-card-block">
          <div class="wb-block-head">
            <div>
              <h4>Упр. 1 · Читай вслух односложные слова (4 тона)</h4>
              <p>Нажимай на любой слог, чтобы услышать эталонное произношение и повторить.</p>
            </div>
            <button class="mp3-btn" onclick="playWorkbookTrack('${lesson.tracks[0].id}', 'Тетрадь Ур.${lesson.num} · Односложные', '', this)">🎧 Трек ${lesson.tracks[0].id}.mp3</button>
          </div>
          <div class="wb-mono-grid">
            ${lesson.monoRows.map(row => `
              <div class="wb-mono-row">
                ${row.map(cell => `
                  <button class="wb-syllable-btn" onclick="speakChinese('${cell.zh}', this)">
                    <span class="wb-syl-py">${cell.py}</span>
                    <span class="wb-syl-zh">${cell.zh}</span>
                  </button>
                `).join('')}
              </div>
            `).join('')}
          </div>
        </div>

        <div class="wb-card-block">
          <div class="wb-block-head">
            <div>
              <h4>Упр. 2 · Читай вслух двусложные слова (20 слов)</h4>
              <p>Слова из рабочей тетради для тренировки сочетаний тонов и слогов.</p>
            </div>
            <button class="mp3-btn" onclick="playWorkbookTrack('${lesson.tracks[1].id}', 'Тетрадь Ур.${lesson.num} · Двусложные', '', this)">🎧 Трек ${lesson.tracks[1].id}.mp3</button>
          </div>
          <div class="tb-drill-grid">
            ${lesson.diWords.map(w => `
              <button class="tb-drill-btn" onclick="speakChinese('${w.zh}', this)">
                <div>
                  <div style="font-weight:700; color:var(--primary); font-size:14px;">${w.py}</div>
                  <div class="zh" style="font-size:16px;">${w.zh}</div>
                  <div style="font-size:11.5px; color:var(--text-muted);">${w.ru}</div>
                </div>
                <span>🔊</span>
              </button>
            `).join('')}
          </div>
        </div>
      `;
    } else if (sub === 'loanwords') {
      const checked = Boolean(wbState.checked.loan);
      let score = 0;
      lesson.loanwords.forEach(item => {
        if (wbState.answers['loan_' + item.id] === item.id) score++;
      });

      body = `
        <div class="wb-card-block">
          <div class="wb-block-head">
            <div>
              <h4>Упр. 3 · Прочитай и угадай заимствованные слова!</h4>
              <p>Послушай китайское звучание и подбери, какое международное слово за ним прячется.</p>
            </div>
          </div>
          <div class="wb-match-list">
            ${lesson.loanwords.map((item, idx) => {
              const userVal = wbState.answers['loan_' + item.id] || '';
              let cls = '';
              if (checked) cls = (userVal === item.id) ? 'is-ok' : 'is-err';
              return `
                <div class="wb-match-row ${cls}">
                  <div class="wb-match-left">
                    <span class="wb-qnum">${idx + 1}.</span>
                    <span style="font-size:26px;">${item.icon}</span>
                    <strong>${item.ru}</strong>
                  </div>
                  <div class="wb-match-right">
                    <select class="wb-select" onchange="WorkbookUI.setAns('loan_${item.id}', this.value)">
                      <option value="">Выбери слово...</option>
                      ${lesson.loanwords.map(opt => `
                        <option value="${opt.id}" ${userVal === opt.id ? 'selected' : ''}>${opt.id}. ${opt.py} (${opt.zh})</option>
                      `).join('')}
                    </select>
                    <button class="audio-btn" style="padding:5px 10px;" onclick="speakChinese('${item.zh}', this)">🔊</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          <div class="wb-check-bar">
            <button class="btn btn-primary btn-sm" onclick="WorkbookUI.checkSection('loan')">Проверить</button>
            <button class="btn btn-secondary btn-sm" onclick="WorkbookUI.resetSection('loan', 'loan_')">Сбросить</button>
            ${checked ? `<span class="wb-score-tag">Результат: <strong>${score} / ${lesson.loanwords.length}</strong></span>` : ''}
          </div>
        </div>

        <div class="wb-card-block">
          <div class="wb-block-head">
            <div>
              <h4>Упр. 7 · Подбери диалог к ситуации</h4>
              <p>Прочитай ситуацию и выбери подходящий мини-диалог из урока.</p>
            </div>
          </div>
          <div class="wb-ref-box">
            ${lesson.dialogueOptions.map(o => `
              <div class="wb-ref-item">
                <span class="wb-opt-letter">${o.id}</span>
                <div>
                  <div class="zh" style="font-size:16px;">${o.zh}</div>
                  ${wbState.showPinyin ? `<div style="font-size:12.5px; color:var(--primary);">${o.py}</div>` : ''}
                </div>
              </div>
            `).join('')}
          </div>
          <div class="wb-match-list" style="margin-top:12px;">
            ${lesson.dialogueMatch.map((m, idx) => {
              const userVal = wbState.answers['dlg_' + idx] || '';
              let cls = '';
              if (wbState.checked.dlg) cls = (userVal === m.ans) ? 'is-ok' : 'is-err';
              return `
                <div class="wb-match-row ${cls}">
                  <div class="wb-match-left"><span class="wb-qnum">${idx + 1}.</span> <span>${m.sit}</span></div>
                  <div class="wb-match-right">
                    <select class="wb-select" onchange="WorkbookUI.setAns('dlg_${idx}', this.value)">
                      <option value="">Ответ...</option>
                      ${lesson.dialogueOptions.map(o => `<option value="${o.id}" ${userVal === o.id ? 'selected' : ''}>${o.id}</option>`).join('')}
                    </select>
                    ${wbState.checked.dlg && userVal !== m.ans ? `<span class="wb-ans-hint">Верно: ${m.ans}</span>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          <div class="wb-check-bar">
            <button class="btn btn-primary btn-sm" onclick="WorkbookUI.checkSection('dlg')">Проверить диалоги</button>
            <button class="btn btn-secondary btn-sm" onclick="WorkbookUI.resetSection('dlg', 'dlg_')">Сбросить</button>
          </div>
        </div>
      `;
    } else if (sub === 'tones') {
      const checked = Boolean(wbState.checked.tq);
      let score = 0;
      lesson.toneQuiz.forEach((it, idx) => {
        if (Number(wbState.answers['tq_' + idx]) === it.ans) score++;
      });

      body = `
        <div class="wb-card-block">
          <div class="wb-block-head">
            <div>
              <h4>Упр. 6 · Послушай слог и расставь тон (1–4)</h4>
              <p>Нажимай 🔊 рядом со слогом и отмечай, какой тон прозвучал — прямо как в задании 6 рабочей тетради.</p>
            </div>
            <button class="mp3-btn" onclick="playWorkbookTrack('${lesson.tracks[4].id}', 'Тетрадь Ур.${lesson.num} · Тоны', '', this)">🎧 Трек ${lesson.tracks[4].id}.mp3</button>
          </div>

          <div class="wb-tone-quiz-grid">
            ${lesson.toneQuiz.map((it, idx) => {
              const userVal = Number(wbState.answers['tq_' + idx] || 0);
              let cls = '';
              if (checked) cls = (userVal === it.ans) ? 'is-ok' : 'is-err';
              return `
                <div class="wb-tq-card ${cls}">
                  <div class="wb-tq-top">
                    <span class="wb-qnum">${idx + 1}.</span>
                    <strong style="font-size:17px;">${checked ? it.py : it.base}</strong>
                    <button class="audio-btn" style="padding:4px 9px;" onclick="speakChinese('${it.zh}', this)">🔊</button>
                  </div>
                  <div class="wb-tq-btns">
                    ${[1, 2, 3, 4].map(t => `
                      <button class="wb-mini-tone ${userVal === t ? 'selected' : ''}" onclick="WorkbookUI.setAns('tq_${idx}', ${t})">${t}</button>
                    `).join('')}
                  </div>
                  ${checked ? `<div class="wb-tq-ans">${it.zh} · ${it.py} (${it.ru})</div>` : ''}
                </div>
              `;
            }).join('')}
          </div>

          <div class="wb-check-bar">
            <button class="btn btn-primary btn-sm" onclick="WorkbookUI.checkSection('tq')">Проверить тоны</button>
            <button class="btn btn-secondary btn-sm" onclick="WorkbookUI.resetSection('tq', 'tq_')">Сбросить</button>
            ${checked ? `<span class="wb-score-tag">Результат: <strong>${score} / ${lesson.toneQuiz.length}</strong></span>` : ''}
          </div>
        </div>
      `;
    } else if (sub === 'chars') {
      body = renderWbCharsSection(lesson);
    }

    return {
      subtabs: [
        { id: 'drills', label: '1. Чтение слогов' },
        { id: 'loanwords', label: '2. Угадай и диалоги' },
        { id: 'tones', label: '3. Расставь тоны' },
        { id: 'chars', label: '4. Иероглифы' }
      ],
      body
    };
  }

  /* ==================== RENDERING: STANDARD LESSONS 3-15 ==================== */
  function renderStandardLesson(lesson) {
    const sub = wbState.activeSub;
    let body = '';

    if (sub === 'reading') {
      const p2 = lesson.readingP2;
      const p2Checked = Boolean(wbState.checked.r2);
      let p2Score = 0;
      p2.questions.forEach(q => {
        if (wbState.answers['r2_' + q.qNum] === q.ans) p2Score++;
      });

      const p3Checked = Boolean(wbState.checked.r3);
      let p3Total = 0, p3Score = 0;
      lesson.readingP3.forEach(grp => {
        grp.items.forEach(it => {
          p3Total++;
          if (wbState.answers['r3_' + it.qNum] === it.ans) p3Score++;
        });
      });

      body = `
        <div class="wb-card-block">
          <div class="wb-block-head">
            <div>
              <h4>Чтение · Часть II (№${p2.questions[0].qNum}–${p2.questions[p2.questions.length - 1].qNum}): Подбери правильный ответ</h4>
              <p>Формат экзамена HSK 1: прочитай вопрос и выбери подходящую реплику из списка A–E.</p>
            </div>
            <div style="display:flex; gap:12px; flex-wrap:wrap;">
              <label class="toggle-label"><input type="checkbox" ${wbState.showPinyin ? 'checked' : ''} onchange="WorkbookUI.togglePinyin(this.checked)" /> Пиньинь</label>
              <label class="toggle-label"><input type="checkbox" ${wbState.showRu ? 'checked' : ''} onchange="WorkbookUI.toggleRu(this.checked)" /> Подсказка перевода</label>
            </div>
          </div>

          <div class="wb-ref-box">
            ${p2.options.map(opt => `
              <div class="wb-ref-item">
                <span class="wb-opt-letter">${opt.id}</span>
                <div style="flex:1;">
                  <div class="zh" style="font-size:17px;">${opt.zh}</div>
                  ${wbState.showPinyin ? `<div style="font-size:12.5px; color:var(--primary);">${opt.py}</div>` : ''}
                  ${wbState.showRu ? `<div style="font-size:12px; color:var(--text-muted);">${opt.ru}</div>` : ''}
                </div>
                <button class="audio-btn" style="padding:4px 9px;" onclick="speakChinese('${opt.zh}', this)">🔊</button>
              </div>
            `).join('')}
          </div>

          <div class="wb-match-list" style="margin-top:14px;">
            ${p2.questions.map(q => {
              const userVal = wbState.answers['r2_' + q.qNum] || '';
              let cls = '';
              if (p2Checked) cls = (userVal === q.ans) ? 'is-ok' : 'is-err';
              return `
                <div class="wb-match-row ${cls}">
                  <div class="wb-match-left">
                    <span class="wb-qnum">${q.qNum}.</span>
                    <div>
                      <div class="zh" style="font-size:18px;">${q.zh}</div>
                      ${wbState.showPinyin ? `<div style="font-size:12.5px; color:var(--primary);">${q.py}</div>` : ''}
                      ${wbState.showRu ? `<div style="font-size:12px; color:var(--text-muted);">${q.ru}</div>` : ''}
                    </div>
                  </div>
                  <div class="wb-match-right">
                    <button class="audio-btn" style="padding:4px 9px;" onclick="speakChinese('${q.zh}', this)">🔊</button>
                    <select class="wb-select" onchange="WorkbookUI.setAns('r2_${q.qNum}', this.value)">
                      <option value="">—</option>
                      ${p2.options.map(o => `<option value="${o.id}" ${userVal === o.id ? 'selected' : ''}>${o.id}</option>`).join('')}
                    </select>
                    ${p2Checked && userVal !== q.ans ? `<span class="wb-ans-hint">Верно: ${q.ans}</span>` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="wb-check-bar">
            <button class="btn btn-primary btn-sm" onclick="WorkbookUI.checkSection('r2')">Проверить Часть II</button>
            <button class="btn btn-secondary btn-sm" onclick="WorkbookUI.resetSection('r2', 'r2_')">Сбросить</button>
            ${p2Checked ? `<span class="wb-score-tag">Результат: <strong>${p2Score} / ${p2.questions.length}</strong></span>` : ''}
          </div>
        </div>

        <div class="wb-card-block">
          <div class="wb-block-head">
            <div>
              <h4>Чтение · Часть III: Заполни пропуски словами из банка</h4>
              <p>Выбирай подходящее слово для каждого предложения точно по тетради.</p>
            </div>
          </div>

          ${lesson.readingP3.map((grp, gIdx) => `
            <div class="wb-bank-group">
              <div class="wb-word-bank">
                ${grp.bank.map(b => `
                  <button class="wb-bank-pill" onclick="speakChinese('${b.zh.replace(/…/g, '')}', this)">
                    <span class="wb-opt-letter">${b.id}</span>
                    <span class="zh" style="font-size:16px;">${b.zh}</span>
                    ${wbState.showPinyin ? `<span style="font-size:12px; color:var(--primary);">${b.py}</span>` : ''}
                  </button>
                `).join('')}
              </div>

              <div class="wb-match-list" style="margin-top:10px;">
                ${grp.items.map(it => {
                  const userVal = wbState.answers['r3_' + it.qNum] || '';
                  let cls = '';
                  if (p3Checked) cls = (userVal === it.ans) ? 'is-ok' : 'is-err';
                  const ansObj = grp.bank.find(b => b.id === it.ans);
                  return `
                    <div class="wb-match-row ${cls}">
                      <div class="wb-match-left">
                        <span class="wb-qnum">${it.qNum}.</span>
                        <div>
                          <div class="zh" style="font-size:18px;">${it.zh}</div>
                          ${wbState.showPinyin ? `<div style="font-size:12.5px; color:var(--primary);">${it.py}</div>` : ''}
                        </div>
                      </div>
                      <div class="wb-match-right">
                        <select class="wb-select" onchange="WorkbookUI.setAns('r3_${it.qNum}', this.value)">
                          <option value="">Слово...</option>
                          ${grp.bank.map(b => `<option value="${b.id}" ${userVal === b.id ? 'selected' : ''}>${b.id}. ${b.zh}</option>`).join('')}
                        </select>
                        ${p3Checked && userVal !== it.ans ? `<span class="wb-ans-hint">${it.ans} (${ansObj ? ansObj.zh : ''})</span>` : ''}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          `).join('')}

          <div class="wb-check-bar">
            <button class="btn btn-primary btn-sm" onclick="WorkbookUI.checkSection('r3')">Проверить Часть III</button>
            <button class="btn btn-secondary btn-sm" onclick="WorkbookUI.resetSection('r3', 'r3_')">Сбросить</button>
            ${p3Checked ? `<span class="wb-score-tag">Результат: <strong>${p3Score} / ${p3Total}</strong></span>` : ''}
          </div>
        </div>
      `;
    } else if (sub === 'listening') {
      const lChecked = Boolean(wbState.checked.lst);
      let lScore = 0;
      lesson.listeningP3.forEach(q => {
        if (Number(wbState.answers['lst_' + q.qNum]) === q.ans) lScore++;
      });

      body = `
        <div class="wb-card-block">
          <div class="wb-block-head">
            <div>
              <h4>Аудирование · Часть III (Вопросы с вариантами A / B / C)</h4>
              <p>
                Можно слушать <strong>встроенного диктора</strong> по каждому вопросу сразу без скачивания,
                либо запустить <strong>официальный MP3 тетради</strong> (положи аудио тетради в папку <code>workbook_audio/</code>).
              </p>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button class="mp3-btn" onclick="playWorkbookTrack('${lesson.listenTrack}', 'Тетрадь Ур.${lesson.num} · Аудирование', '', this)">🎧 Трек тетради (${lesson.listenTrack}.mp3)</button>
              <button class="btn btn-secondary btn-sm" onclick="document.getElementById('wbMp3Input').click()">📂 Выбрать MP3 тетради</button>
            </div>
          </div>

          <div class="wb-listen-list">
            ${lesson.listeningP3.map(q => {
              const userVal = wbState.answers['lst_' + q.qNum];
              const isPicked = userVal !== undefined;
              return `
                <div class="tb-check-q">
                  <div class="tb-check-prompt">
                    <span><strong>Вопрос ${q.qNum}.</strong> Послушай фразу и выбери ответ:</span>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                      <button class="audio-btn" onclick="speakChinese('${q.promptZh}', this, 0.92)">🔊 Послушать</button>
                      <button class="btn btn-secondary btn-sm" onclick="speakChinese('${q.promptZh}', this, 0.65)">🐢 Медленно</button>
                    </div>
                  </div>
                  <div class="wb-listen-opts">
                    ${q.opts.map((opt, oIdx) => {
                      let cls = 'tb-check-opt';
                      if (lChecked) {
                        if (oIdx === q.ans) cls += ' ok';
                        else if (Number(userVal) === oIdx) cls += ' err';
                      } else if (isPicked && Number(userVal) === oIdx) {
                        cls += ' selected-opt';
                      }
                      return `<button class="${cls}" onclick="WorkbookUI.setAns('lst_${q.qNum}', ${oIdx})">${opt}</button>`;
                    }).join('')}
                  </div>
                  ${lChecked ? `<div class="wb-transcript"><strong>Текст записи:</strong> <span class="zh">${q.promptZh}</span></div>` : ''}
                </div>
              `;
            }).join('')}
          </div>

          <div class="wb-check-bar">
            <button class="btn btn-primary btn-sm" onclick="WorkbookUI.checkSection('lst')">Проверить ответы</button>
            <button class="btn btn-secondary btn-sm" onclick="WorkbookUI.resetSection('lst', 'lst_')">Сбросить</button>
            ${lChecked ? `<span class="wb-score-tag">Результат: <strong>${lScore} / ${lesson.listeningP3.length}</strong></span>` : ''}
          </div>
        </div>
      `;
    } else if (sub === 'pron') {
      let blocks = [];

      // Header MP3 button for pronunciation track
      blocks.push(`
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
          <span style="font-size:13.5px; color:var(--text-muted);">Раздел «语音 Pronunciation» из Урока ${lesson.num} рабочей тетради.</span>
          <button class="mp3-btn" onclick="playWorkbookTrack('${lesson.pronTrack}', 'Тетрадь Ур.${lesson.num} · Фонетика', '', this)">🎧 Трек фонетики (${lesson.pronTrack}.mp3)</button>
        </div>
      `);

      // Minimal Pairs (Lessons 3-9)
      if (lesson.pronPairs) {
        blocks.push(`
          <div class="wb-card-block">
            <div class="wb-block-head">
              <div>
                <h4>Часть I · Угадай услышанное слово (Минимальные пары)</h4>
                <p>Нажми 🔊 в строке — прозвучит одно из двух похожих слов тетради. Выбери, какое именно прозвучало.</p>
              </div>
            </div>
            <div class="wb-pairs-grid">
              ${lesson.pronPairs.map((pair, idx) => {
                const targetIdx = wbState.pairTargets[idx];
                const userVal = wbState.answers['pair_' + idx];
                const answered = userVal !== undefined;
                return `
                  <div class="wb-pair-row">
                    <span class="wb-qnum">${idx + 1}.</span>
                    <button class="audio-btn" style="padding:5px 10px;" onclick="WorkbookUI.playPair(${idx})">🔊</button>
                    ${[0, 1].map(side => {
                      let cls = 'wb-pair-btn';
                      if (answered) {
                        if (side === targetIdx) cls += ' ok';
                        else if (side === userVal) cls += ' err';
                      }
                      return `<button class="${cls}" onclick="WorkbookUI.guessPair(${idx}, ${side})">${pair[side].py}${answered ? ' <span class="zh" style="opacity:0.75;">(' + pair[side].zh + ')</span>' : ''}</button>`;
                    }).join('')}
                    ${answered ? `<button class="btn btn-secondary btn-sm" style="padding:4px 8px;" onclick="WorkbookUI.nextPair(${idx})" title="Повторить с новым выбором">↻</button>` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `);
      }

      // Sandhi Quiz (Lessons 3-4: 不 / 一)
      if (lesson.sandhiQuiz) {
        const sq = lesson.sandhiQuiz;
        const checked = Boolean(wbState.checked.sandhi);
        let sc = 0;
        sq.items.forEach((it, idx) => { if (Number(wbState.answers['sd_' + idx]) === it.ans) sc++; });
        blocks.push(`
          <div class="wb-card-block">
            <div class="wb-block-head">
              <div>
                <h4>Часть II · Расставь тон для «${sq.target}» (Сандхи)</h4>
                <p>${sq.desc}</p>
              </div>
            </div>
            <div class="wb-tone-quiz-grid">
              ${sq.items.map((it, idx) => {
                const userVal = Number(wbState.answers['sd_' + idx] || 0);
                let cls = '';
                if (checked) cls = (userVal === it.ans) ? 'is-ok' : 'is-err';
                return `
                  <div class="wb-tq-card ${cls}">
                    <div class="wb-tq-top">
                      <span class="wb-qnum">${idx + 9}.</span>
                      <span class="zh" style="font-size:20px;">${it.zh}</span>
                      <button class="audio-btn" style="padding:4px 9px;" onclick="speakChinese('${it.zh}', this)">🔊</button>
                    </div>
                    <div style="font-size:13px; color:var(--text-muted); margin-bottom:6px;">___ ${it.tail}</div>
                    <div style="display:flex; gap:6px;">
                      ${sq.choices.map(c => `
                        <button class="wb-mini-tone ${userVal === c.val ? 'selected' : ''}" style="flex:1; font-size:12px;" onclick="WorkbookUI.setAns('sd_${idx}', ${c.val})">${c.label}</button>
                      `).join('')}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            <div class="wb-check-bar">
              <button class="btn btn-primary btn-sm" onclick="WorkbookUI.checkSection('sandhi')">Проверить тоны «${sq.target}»</button>
              <button class="btn btn-secondary btn-sm" onclick="WorkbookUI.resetSection('sandhi', 'sd_')">Сбросить</button>
              ${checked ? `<span class="wb-score-tag">Результат: <strong>${sc} / ${sq.items.length}</strong></span>` : ''}
            </div>
          </div>
        `);
      }

      // Suffix Neutral Tone Drills (Lesson 10)
      if (lesson.suffixDrills) {
        blocks.push(`
          <div class="wb-card-block">
            <div class="wb-block-head">
              <div>
                <h4>Часть II · Слова с суффиксами -子, -头, -们 (Нейтральный тон)</h4>
                <p>Нажимай на слова тетради и обращай внимание, как легко и коротко звучит второй слог.</p>
              </div>
            </div>
            <div class="tb-drill-grid">
              ${lesson.suffixDrills.map(d => `
                <button class="tb-drill-btn" onclick="speakChinese('${d.zh}', this)">
                  <div>
                    <div class="zh" style="font-size:18px;">${d.zh}</div>
                    <div style="font-size:12.5px; color:var(--primary); font-weight:600;">${d.py}</div>
                    <div style="font-size:11.5px; color:var(--text-muted);">${d.ru}</div>
                  </div>
                  <span>🔊</span>
                </button>
              `).join('')}
            </div>
          </div>
        `);
      }

      // Chant (Lesson 11: 《做早操》)
      if (lesson.chant) {
        blocks.push(`
          <div class="wb-card-block">
            <div class="wb-block-head">
              <div>
                <h4>${lesson.chant.title}</h4>
                <p>Слушай и повторяй вслух — отличная разминка на нейтральный тон и ритм речи.</p>
              </div>
              <button class="audio-btn" onclick="speakChinese('${lesson.chant.lines.map(l => l.zh).join(' ')}', this)">▶ Всё стихотворение</button>
            </div>
            <div class="tb-ex-list">
              ${lesson.chant.lines.map(ln => `
                <div class="tb-ex-row">
                  <div>
                    <div class="zh" style="font-size:19px;">${ln.zh}</div>
                    <div style="color:var(--primary); font-size:13.5px; font-weight:600;">${ln.py}</div>
                    <div style="color:var(--text-muted); font-size:13px;">${ln.ru}</div>
                  </div>
                  <button class="audio-btn" style="padding:5px 10px;" onclick="speakChinese('${ln.zh}', this)">🔊</button>
                </div>
              `).join('')}
            </div>
          </div>
        `);
      }

      // Trisyllabic Word Underliner (Lessons 12-15)
      if (lesson.trisyllabic) {
        const checked = Boolean(wbState.checked.tri);
        let sc = 0;
        lesson.trisyllabic.forEach(s => { if (Number(wbState.answers['tri_' + s.qNum]) === s.ansIdx) sc++; });
        blocks.push(`
          <div class="wb-card-block">
            <div class="wb-block-head">
              <div>
                <h4>Часть II · Найди и выдели трёхсложное слово в предложении</h4>
                <p>Послушай предложение и кликни по слову из 3 слогов (как в задании №6–10 тетради).</p>
              </div>
            </div>
            <div class="wb-match-list">
              ${lesson.trisyllabic.map(s => {
                const picked = wbState.answers['tri_' + s.qNum];
                return `
                  <div class="wb-tri-row">
                    <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:8px;">
                      <span class="wb-qnum">${s.qNum}.</span>
                      <button class="audio-btn" style="padding:4px 10px;" onclick="speakChinese('${s.zh}', this)">🔊 Послушать</button>
                      ${checked ? `<span class="zh" style="font-size:16px; color:var(--text-muted);">${s.zh} — <strong>${s.ru}</strong></span>` : ''}
                    </div>
                    <div class="wb-tri-tokens">
                      ${s.tokens.map((tok, tIdx) => {
                        let cls = 'wb-tri-tok';
                        if (checked) {
                          if (tIdx === s.ansIdx) cls += ' ok';
                          else if (Number(picked) === tIdx) cls += ' err';
                        } else if (Number(picked) === tIdx) {
                          cls += ' selected';
                        }
                        return `<button class="${cls}" onclick="WorkbookUI.setAns('tri_${s.qNum}', ${tIdx})">${tok}</button>`;
                      }).join('')}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
            <div class="wb-check-bar">
              <button class="btn btn-primary btn-sm" onclick="WorkbookUI.checkSection('tri')">Проверить</button>
              <button class="btn btn-secondary btn-sm" onclick="WorkbookUI.resetSection('tri', 'tri_')">Сбросить</button>
              ${checked ? `<span class="wb-score-tag">Результат: <strong>${sc} / ${lesson.trisyllabic.length}</strong></span>` : ''}
            </div>
          </div>
        `);
      }

      body = blocks.join('');
    } else if (sub === 'chars') {
      body = renderWbCharsSection(lesson);
    }

    return {
      subtabs: [
        { id: 'reading', label: '1. Чтение (HSK)' },
        { id: 'listening', label: '2. Аудирование' },
        { id: 'pron', label: '3. Фонетика' },
        { id: 'chars', label: '4. Иероглифы' }
      ],
      body
    };
  }

  function renderWbCharsSection(lesson) {
    let html = '';

    // Similar character comparison (L12, L13)
    if (lesson.similarChars && lesson.similarChars.length) {
      html += `
        <div class="wb-card-block">
          <div class="wb-block-head">
            <div>
              <h4>Сравни похожие иероглифы</h4>
              <p>На этих парах чаще всего путаются новички — запомни отличие.</p>
            </div>
          </div>
          <div class="wb-similar-grid">
            ${lesson.similarChars.map(pair => `
              <div class="wb-similar-card">
                <div style="display:flex; justify-content:space-around; gap:10px; margin-bottom:8px;">
                  <div class="zh" style="font-size:20px; font-weight:700; color:var(--primary);">${pair.a}</div>
                  <div class="zh" style="font-size:20px; font-weight:700; color:var(--accent);">${pair.b}</div>
                </div>
                <div style="font-size:13px; color:var(--text-muted); text-align:center;">${pair.tip}</div>
              </div>
            `).join('')}
          </div>
        </div>
      `;
    }

    // Radical grouping mini-game (Lessons 7-15)
    if (lesson.radicalsGame) {
      const rg = lesson.radicalsGame;
      const checked = Boolean(wbState.checked.rad);
      const unassigned = rg.items.filter(it => !wbState.answers['rad_' + it.zh]);
      let sc = 0;
      rg.items.forEach(it => { if (wbState.answers['rad_' + it.zh] === it.ans) sc++; });

      html += `
        <div class="wb-card-block">
          <div class="wb-block-head">
            <div>
              <h4>Разложи иероглифы по ключам (偏旁)</h4>
              <p>Кликни по иероглифу ниже, затем нажми на нужную корзину ключа (значение незнакомых знаков учить не нужно — ищи только ключ!).</p>
            </div>
          </div>

          <div class="wb-rad-pool">
            ${unassigned.length ? unassigned.map(it => `
              <button class="wb-rad-chip ${wbState.activeRadicalChar === it.zh ? 'picked' : ''}" onclick="WorkbookUI.selectRadChar('${it.zh}')">${it.zh}</button>
            `).join('') : '<span style="font-size:13px; color:var(--text-light);">Все иероглифы разложены по корзинам!</span>'}
          </div>

          <div class="wb-rad-buckets">
            ${rg.groups.map(g => {
              const placed = rg.items.filter(it => wbState.answers['rad_' + it.zh] === g.id);
              return `
                <div class="wb-rad-bucket ${wbState.activeRadicalChar ? 'ready-drop' : ''}" onclick="WorkbookUI.assignRad('${g.id}')">
                  <div class="wb-rad-bucket-head">
                    <span class="zh" style="font-size:26px; color:var(--accent);">${g.mark}</span>
                    <strong>${g.name}</strong>
                  </div>
                  <div class="wb-rad-placed">
                    ${placed.length ? placed.map(it => {
                      let cls = 'wb-rad-chip placed';
                      if (checked) cls += (it.ans === g.id) ? ' ok' : ' err';
                      return `<button class="${cls}" onclick="event.stopPropagation(); WorkbookUI.removeRad('${it.zh}')" title="Убрать обратно">${it.zh}</button>`;
                    }).join('') : '<span style="font-size:12.5px; color:var(--text-light);">Нажми сюда, чтобы положить выбранный знак</span>'}
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="wb-check-bar">
            <button class="btn btn-primary btn-sm" onclick="WorkbookUI.checkSection('rad')">Проверить ключи</button>
            <button class="btn btn-secondary btn-sm" onclick="WorkbookUI.resetSection('rad', 'rad_')">Сбросить</button>
            ${checked ? `<span class="wb-score-tag">Результат: <strong>${sc} / ${rg.items.length}</strong></span>` : ''}
          </div>
        </div>
      `;
    }

    // Direct jump to Writing Canvas
    html += `
      <div class="wb-card-block">
        <div class="wb-block-head">
          <div>
            <h4>Прописи Урока ${lesson.num} (独体字)</h4>
            <p>Нажми на любой иероглиф, чтобы открыть его в прописи «Мицзыгэ» с анимацией порядка черт.</p>
          </div>
        </div>
        <div class="tb-chars-row">
          ${lesson.chars.map(ch => `
            <button class="tb-char-jump" onclick="WorkbookUI.jumpChar('${ch}')">
              <span class="zh">${ch}</span> <span>Написать в прописи →</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
    return html;
  }

  /* ==================== RENDERING: HSK 1 MODEL TEST ==================== */
  function renderModelTest() {
    const mt = window.HSK1_MODEL_TEST;
    const checked = Boolean(wbState.checked.exam);
    let score = 0;
    mt.part1.forEach(q => { if (wbState.answers['ex_' + q.qNum] === q.ans) score++; });
    mt.part2.items.forEach(q => { if (wbState.answers['ex_' + q.qNum] === q.ans) score++; });
    mt.part3.items.forEach(q => { if (wbState.answers['ex_' + q.qNum] === q.ans) score++; });
    mt.part4.items.forEach(q => { if (wbState.answers['ex_' + q.qNum] === q.ans) score++; });

    const passed = score >= 12;
    if (checked && passed && !wbState.completedUnits.includes('exam')) {
      wbState.completedUnits.push('exam');
      saveWbState();
      renderWbGrid();
    }

    return `
      <div class="tb-header-card">
        <div class="tb-header-title">
          <span class="tb-num-badge" style="width:fit-content; color:var(--accent); border-color:var(--accent-border);">Приложение тетради · HSK 1</span>
          <div class="tb-header-zh">HSK (一级) 模拟试卷</div>
          <div class="tb-header-ru">${mt.desc}</div>
        </div>
        <label class="toggle-label">
          <input type="checkbox" ${wbState.showPinyin ? 'checked' : ''} onchange="WorkbookUI.togglePinyin(this.checked)" />
          Показывать пиньинь (как на настоящем HSK 1)
        </label>
      </div>

      ${checked ? `
        <div class="quiz-feedback-box show ${passed ? 'ok' : 'err'}" style="margin-top:0;">
          <div>
            <strong style="font-size:16px;">Итог экзамена (Чтение): ${score} из 20 (${Math.round(score / 20 * 100)}%)</strong><br>
            ${passed ? '🎉 Поздравляем! Проходной порог HSK 1 (60%) пройден!' : 'Пока чуть ниже 60% (нужно минимум 12 из 20). Просмотри ошибки ниже и попробуй ещё раз.'}
          </div>
          <button class="btn btn-secondary btn-sm" onclick="WorkbookUI.resetSection('exam', 'ex_')">Сдать заново</button>
        </div>
      ` : ''}

      <!-- Part 1: Q21-25 -->
      <div class="wb-card-block">
        <h4>Часть I (№21–25) · Совпадает ли картинка со словом? (✓ или ✕)</h4>
        <div class="wb-match-list" style="margin-top:12px;">
          ${mt.part1.map(q => {
            const val = wbState.answers['ex_' + q.qNum];
            let cls = '';
            if (checked) cls = (val === q.ans) ? 'is-ok' : 'is-err';
            return `
              <div class="wb-match-row ${cls}">
                <div class="wb-match-left">
                  <span class="wb-qnum">${q.qNum}.</span>
                  <span style="font-size:28px;">${q.icon}</span>
                  <div>
                    <div style="font-size:13px; color:var(--text-muted);">${q.scene}</div>
                    <div>
                      <span class="zh" style="font-size:20px; margin-right:8px;">${q.zh}</span>
                      ${wbState.showPinyin ? `<span style="color:var(--primary); font-weight:600;">${q.py}</span>` : ''}
                    </div>
                    ${checked ? `<div style="font-size:12px; color:var(--text-muted); margin-top:2px;">${q.explain}</div>` : ''}
                  </div>
                </div>
                <div class="wb-match-right">
                  <button class="wb-tf-btn ${val === true ? 'selected' : ''}" onclick="WorkbookUI.setAns('ex_${q.qNum}', true)">✓ Верно</button>
                  <button class="wb-tf-btn ${val === false ? 'selected' : ''}" onclick="WorkbookUI.setAns('ex_${q.qNum}', false)">✕ Неверно</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Part 2: Q26-30 -->
      <div class="wb-card-block">
        <h4>Часть II (№26–30) · Соотнеси предложение со сценой A–F</h4>
        <div class="wb-ref-box" style="margin-top:10px;">
          ${mt.part2.scenes.map(s => `
            <div class="wb-ref-item">
              <span class="wb-opt-letter">${s.id}</span>
              <span style="font-size:22px;">${s.icon}</span>
              <span style="font-size:13.5px;">${s.desc}</span>
            </div>
          `).join('')}
        </div>
        <div class="wb-match-list" style="margin-top:12px;">
          ${mt.part2.items.map(q => {
            const val = wbState.answers['ex_' + q.qNum] || '';
            let cls = '';
            if (checked) cls = (val === q.ans) ? 'is-ok' : 'is-err';
            return `
              <div class="wb-match-row ${cls}">
                <div class="wb-match-left">
                  <span class="wb-qnum">${q.qNum}.</span>
                  <div>
                    <div class="zh" style="font-size:17px;">${q.zh}</div>
                    ${wbState.showPinyin ? `<div style="font-size:12.5px; color:var(--primary);">${q.py}</div>` : ''}
                  </div>
                </div>
                <div class="wb-match-right">
                  <select class="wb-select" onchange="WorkbookUI.setAns('ex_${q.qNum}', this.value)">
                    <option value="">—</option>
                    ${mt.part2.scenes.map(s => `<option value="${s.id}" ${val === s.id ? 'selected' : ''}>${s.id}</option>`).join('')}
                  </select>
                  ${checked && val !== q.ans ? `<span class="wb-ans-hint">Верно: ${q.ans}</span>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Part 3: Q31-35 -->
      <div class="wb-card-block">
        <h4>Часть III (№31–35) · Подбери ответ на вопрос</h4>
        <div class="wb-ref-box" style="margin-top:10px;">
          ${mt.part3.options.map(o => `
            <div class="wb-ref-item">
              <span class="wb-opt-letter">${o.id}</span>
              <div>
                <div class="zh" style="font-size:16px;">${o.zh}</div>
                ${wbState.showPinyin ? `<div style="font-size:12.5px; color:var(--primary);">${o.py}</div>` : ''}
              </div>
            </div>
          `).join('')}
        </div>
        <div class="wb-match-list" style="margin-top:12px;">
          ${mt.part3.items.map(q => {
            const val = wbState.answers['ex_' + q.qNum] || '';
            let cls = '';
            if (checked) cls = (val === q.ans) ? 'is-ok' : 'is-err';
            return `
              <div class="wb-match-row ${cls}">
                <div class="wb-match-left">
                  <span class="wb-qnum">${q.qNum}.</span>
                  <div>
                    <div class="zh" style="font-size:17px;">${q.zh}</div>
                    ${wbState.showPinyin ? `<div style="font-size:12.5px; color:var(--primary);">${q.py}</div>` : ''}
                  </div>
                </div>
                <div class="wb-match-right">
                  <select class="wb-select" onchange="WorkbookUI.setAns('ex_${q.qNum}', this.value)">
                    <option value="">—</option>
                    ${mt.part3.options.map(o => `<option value="${o.id}" ${val === o.id ? 'selected' : ''}>${o.id}</option>`).join('')}
                  </select>
                  ${checked && val !== q.ans ? `<span class="wb-ans-hint">Верно: ${q.ans}</span>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <!-- Part 4: Q36-40 -->
      <div class="wb-card-block">
        <h4>Часть IV (№36–40) · Вставь пропущенное слово</h4>
        <div class="wb-word-bank" style="margin-top:10px;">
          ${mt.part4.bank.map(b => `
            <span class="wb-bank-pill" style="cursor:default;">
              <span class="wb-opt-letter">${b.id}</span>
              <span class="zh" style="font-size:16px;">${b.zh}</span>
              ${wbState.showPinyin ? `<span style="font-size:12px; color:var(--primary);">${b.py}</span>` : ''}
            </span>
          `).join('')}
        </div>
        <div class="wb-match-list" style="margin-top:12px;">
          ${mt.part4.items.map(q => {
            const val = wbState.answers['ex_' + q.qNum] || '';
            let cls = '';
            if (checked) cls = (val === q.ans) ? 'is-ok' : 'is-err';
            return `
              <div class="wb-match-row ${cls}">
                <div class="wb-match-left">
                  <span class="wb-qnum">${q.qNum}.</span>
                  <div>
                    <div class="zh" style="font-size:17px;">${q.zh}</div>
                    ${wbState.showPinyin ? `<div style="font-size:12.5px; color:var(--primary);">${q.py}</div>` : ''}
                  </div>
                </div>
                <div class="wb-match-right">
                  <select class="wb-select" onchange="WorkbookUI.setAns('ex_${q.qNum}', this.value)">
                    <option value="">Слово...</option>
                    ${mt.part4.bank.map(b => `<option value="${b.id}" ${val === b.id ? 'selected' : ''}>${b.id}. ${b.zh}</option>`).join('')}
                  </select>
                  ${checked && val !== q.ans ? `<span class="wb-ans-hint">Верно: ${q.ans}</span>` : ''}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div style="display:flex; justify-content:center; gap:12px; flex-wrap:wrap; margin-top:6px;">
        <button class="btn btn-primary" onclick="WorkbookUI.checkSection('exam')">✓ Сдать пробный экзамен HSK 1</button>
        <button class="btn btn-secondary" onclick="WorkbookUI.resetSection('exam', 'ex_')">Сбросить ответы</button>
      </div>
    `;
  }

  /* ==================== MAIN VIEW RENDERER ==================== */
  function renderWbView() {
    const view = document.getElementById('wbUnitView');
    if (!view || !window.WORKBOOK_LESSONS) return;

    if (wbState.activeId === 'exam') {
      view.innerHTML = renderModelTest();
      return;
    }

    const lesson = window.WORKBOOK_LESSONS.find(l => l.num === wbState.activeId) || window.WORKBOOK_LESSONS[0];
    const isDone = wbState.completedUnits.includes(lesson.num);
    const rendered = lesson.type === 'phonetics_intro'
      ? renderIntroLesson(lesson)
      : renderStandardLesson(lesson);

    view.innerHTML = `
      <div class="tb-header-card">
        <div class="tb-header-title">
          <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
            <span class="tb-num-badge">Тетрадь · Урок ${lesson.num} из 15</span>
            ${lesson.part2 ? '<span class="tb-num-badge" style="color:var(--amber); border-color:var(--amber-border);">Уроки 10–15 (Часть 2)</span>' : ''}
          </div>
          <div class="tb-header-zh">${lesson.zh}</div>
          <div class="tb-header-py">${lesson.py}</div>
          <div class="tb-header-ru">${lesson.ru}</div>
        </div>
        <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
          <button class="btn ${isDone ? 'btn-primary' : 'btn-secondary'} btn-sm" onclick="WorkbookUI.toggleDone(${lesson.num})">
            ${isDone ? '✓ Тетрадь выполнена' : 'Отметить выполненным'}
          </button>
        </div>
      </div>

      <div class="tb-subtabs">
        ${rendered.subtabs.map(t => `
          <button class="tb-subtab ${wbState.activeSub === t.id ? 'active' : ''}" onclick="WorkbookUI.setSub('${t.id}')">${t.label}</button>
        `).join('')}
      </div>

      <div class="wb-panel-wrap">${rendered.body}</div>

      <div class="tb-footer-nav">
        <button class="btn btn-secondary btn-sm" ${lesson.num <= 1 ? 'disabled' : ''} onclick="WorkbookUI.selectUnit(${lesson.num - 1})">← Урок ${lesson.num - 1}</button>
        ${lesson.num < 15
          ? `<button class="btn btn-primary btn-sm" onclick="WorkbookUI.selectUnit(${lesson.num + 1})">Урок ${lesson.num + 1} →</button>`
          : `<button class="btn btn-primary btn-sm" onclick="WorkbookUI.selectUnit('exam')">Пробный экзамен HSK 1 →</button>`}
      </div>
    `;
  }

  function initWorkbook() {
    loadWbState();
    updateWbHeaderPill();
    renderWbGrid();
    renderWbView();
  }

  window.WorkbookUI = {
    init: initWorkbook,
    selectUnit: selectWbUnit,
    setSub: setWbSub,
    toggleDone: markWbUnitComplete,
    setAns: wbSetAns,
    checkSection: wbCheckSection,
    resetSection: wbResetSection,
    togglePinyin: (v) => { wbState.showPinyin = v; saveWbState(); renderWbView(); },
    toggleRu: (v) => { wbState.showRu = v; renderWbView(); },
    playPair: (idx) => {
      const l = window.WORKBOOK_LESSONS.find(x => x.num === wbState.activeId);
      if (l && l.pronPairs && l.pronPairs[idx]) wbPlayMinimalPair(idx, l.pronPairs[idx]);
    },
    guessPair: (idx, side) => {
      const l = window.WORKBOOK_LESSONS.find(x => x.num === wbState.activeId);
      if (l && l.pronPairs && l.pronPairs[idx]) wbGuessMinimalPair(idx, side, l.pronPairs[idx]);
    },
    nextPair: wbNextMinimalPair,
    selectRadChar: wbSelectRadicalChar,
    assignRad: wbAssignRadical,
    removeRad: wbRemoveRadical,
    jumpChar: wbJumpToChar,
    handleWbMp3Import,
    getExportData: () => ({ completedUnits: wbState.completedUnits }),
    applyImportData: (d) => {
      if (d && Array.isArray(d.completedUnits)) {
        wbState.completedUnits = d.completedUnits;
        saveWbState();
        renderWbGrid();
        renderWbView();
      }
    }
  };
})();
