/* ================================================================
   HSK 1 Standard Course — Основная логика приложения
   Файл: app.js (навигация, фонетика, учебник, карточки, прописи, квиз)
   ================================================================ */

const STORAGE_KEY = 'zh_hsk1_modular_v1';

const TONE_SVGS = {
  1: '<svg class="tone-svg" viewBox="0 0 110 46"><line x1="8" y1="10" x2="102" y2="10" stroke="currentColor" stroke-opacity="0.15" stroke-dasharray="3 3"/><line x1="8" y1="36" x2="102" y2="36" stroke="currentColor" stroke-opacity="0.15" stroke-dasharray="3 3"/><path d="M16 12 L94 12" fill="none" stroke="var(--primary)" stroke-width="4" stroke-linecap="round"/></svg>',
  2: '<svg class="tone-svg" viewBox="0 0 110 46"><line x1="8" y1="10" x2="102" y2="10" stroke="currentColor" stroke-opacity="0.15" stroke-dasharray="3 3"/><line x1="8" y1="36" x2="102" y2="36" stroke="currentColor" stroke-opacity="0.15" stroke-dasharray="3 3"/><path d="M18 30 Q54 24 92 10" fill="none" stroke="var(--primary)" stroke-width="4" stroke-linecap="round"/></svg>',
  3: '<svg class="tone-svg" viewBox="0 0 110 46"><line x1="8" y1="10" x2="102" y2="10" stroke="currentColor" stroke-opacity="0.15" stroke-dasharray="3 3"/><line x1="8" y1="36" x2="102" y2="36" stroke="currentColor" stroke-opacity="0.15" stroke-dasharray="3 3"/><path d="M16 24 Q46 42 62 36 Q78 30 94 18" fill="none" stroke="var(--primary)" stroke-width="4" stroke-linecap="round"/></svg>',
  4: '<svg class="tone-svg" viewBox="0 0 110 46"><line x1="8" y1="10" x2="102" y2="10" stroke="currentColor" stroke-opacity="0.15" stroke-dasharray="3 3"/><line x1="8" y1="36" x2="102" y2="36" stroke="currentColor" stroke-opacity="0.15" stroke-dasharray="3 3"/><path d="M18 10 Q56 18 92 36" fill="none" stroke="var(--accent)" stroke-width="4" stroke-linecap="round"/></svg>',
  5: '<svg class="tone-svg" viewBox="0 0 110 46"><line x1="8" y1="10" x2="102" y2="10" stroke="currentColor" stroke-opacity="0.15" stroke-dasharray="3 3"/><line x1="8" y1="36" x2="102" y2="36" stroke="currentColor" stroke-opacity="0.15" stroke-dasharray="3 3"/><circle cx="55" cy="24" r="5" fill="var(--text-muted)"/></svg>'
};

const state = {
  theme: 'light',
  audioEngine: 'auto',
  activeTab: 'start',
  roadmap: { phonetics: false, textbook: false, cards: false, write: false, quiz: false },
  completedLessons: [],
  srs: {},
  srsMeta: { streak: 0, lastStudyDay: '', todayDay: '', todayCount: 0, dailyGoal: 15 },
  // Phonetics
  phoneticsSub: 'tones',
  activeSyllable: 'ma',
  earTargetTone: null,
  // Textbook
  activeLessonNum: 1,
  activeLessonSubtab: 'words',
  tbShowPinyin: true,
  tbShowRu: true,
  tbRoleplay: false,
  tbCheckAnswers: {},
  // Flashcards
  fcCategory: 'Все',
  fcQueue: [],
  fcIndex: 0,
  fcFlipped: false,
  // Writing
  writeLessonFilter: 'Все',
  activeWriteChar: '一',
  brushSize: 9,
  inkColor: '#2A2724',
  strokes: [],
  // Quiz
  quizScope: 'all',
  quizMode: 'mixed',
  quizQuestions: [],
  quizIndex: 0,
  quizScore: 0,
  quizStreak: 0,
  quizAnswered: false,
  sbSelectedIndices: []
};

/* ================================================================
   1. PERSISTENCE, BACKUP & THEME
   ================================================================ */
function loadState() {
  try {
    // Also migrate previous progress if user upgrades from single-file version
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('zh_beginner_hub_v2');
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed.theme) state.theme = parsed.theme;
    if (parsed.audioEngine) state.audioEngine = parsed.audioEngine;
    if (parsed.srs && typeof parsed.srs === 'object') state.srs = normalizeSrsMap(parsed.srs);
    if (parsed.srsMeta && typeof parsed.srsMeta === 'object') {
      state.srsMeta = { ...state.srsMeta, ...parsed.srsMeta };
    }
    syncDailyMeta();
    if (Array.isArray(parsed.completedLessons)) state.completedLessons = parsed.completedLessons;
    if (parsed.roadmap && typeof parsed.roadmap === 'object') {
      state.roadmap = {
        ...state.roadmap,
        ...parsed.roadmap,
        phonetics: Boolean(parsed.roadmap.phonetics || parsed.roadmap.tones)
      };
    }
  } catch (e) {}
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      theme: state.theme,
      audioEngine: state.audioEngine,
      srs: state.srs,
      srsMeta: state.srsMeta,
      roadmap: state.roadmap,
      completedLessons: state.completedLessons
    }));
  } catch (e) {}
}

function exportProgress() {
  const payload = {
    app: 'HSK1_Standard_Course',
    exportedAt: new Date().toISOString(),
    theme: state.theme,
    audioEngine: state.audioEngine,
    srs: state.srs,
    srsMeta: state.srsMeta,
    roadmap: state.roadmap,
    completedLessons: state.completedLessons,
    workbook: window.WorkbookUI ? window.WorkbookUI.getExportData() : null
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'hsk1_progress_backup.json';
  a.click();
  URL.revokeObjectURL(url);
}

function importProgress(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (parsed.srs) state.srs = normalizeSrsMap(parsed.srs);
      if (parsed.srsMeta && typeof parsed.srsMeta === 'object') {
        state.srsMeta = { ...state.srsMeta, ...parsed.srsMeta };
      }
      syncDailyMeta();
      if (Array.isArray(parsed.completedLessons)) state.completedLessons = parsed.completedLessons;
      if (parsed.workbook && window.WorkbookUI) window.WorkbookUI.applyImportData(parsed.workbook);
      if (parsed.roadmap) state.roadmap = { ...state.roadmap, ...parsed.roadmap };
      if (parsed.theme) state.theme = parsed.theme;
      if (parsed.audioEngine) state.audioEngine = parsed.audioEngine;
      saveState();
      applyTheme();
      selectAudioEngine(state.audioEngine);
      updateHeaderStats();
      renderRoadmap();
      renderTextbookGrid();
      renderTextbookView();
      renderFcCategories();
      rebuildDeck();
      alert('Прогресс успешно загружен!');
    } catch (e) {
      alert('Не удалось прочитать файл прогресса.');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

function markRoadmap(key) {
  if (!state.roadmap[key]) {
    state.roadmap[key] = true;
    saveState();
    renderRoadmap();
  }
}

function handleMp3Import(event) {
  const files = event.target.files;
  if (!files || !files.length) return;
  window.AudioEngine.registerLocalAudioFiles(files);
  event.target.value = '';
}

function selectAudioEngine(engine) {
  state.audioEngine = engine;
  window.AudioEngine.setAudioEngine(engine, () => saveState());
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  const toggleBtn = document.getElementById('themeToggle');
  if (toggleBtn) toggleBtn.textContent = state.theme === 'dark' ? '☀️' : '🌙';
  if (state.activeTab === 'write') {
    redrawCanvas();
  }
}

function updateHeaderStats() {
  const stats = computeSrsStats();
  const learnedCount = stats.learning + stats.mastered + stats.due;
  const knownEl = document.getElementById('headerKnownCount');
  const lessonEl = document.getElementById('headerLessonCount');
  if (knownEl) knownEl.textContent = `${stats.mastered + stats.learning} / ${window.VOCABULARY.length}`;
  if (lessonEl) lessonEl.textContent = `${state.completedLessons.length} / ${window.HSK1_LESSONS.length}`;

  // Update Nav badge for due cards
  const navBadge = document.getElementById('navDueBadge');
  if (navBadge) {
    navBadge.textContent = String(stats.due);
    navBadge.classList.toggle('show', stats.due > 0);
  }

  // Update Start Page due banner
  const startBanner = document.getElementById('startDueBanner');
  if (startBanner) {
    if (stats.due > 0) {
      startBanner.classList.add('show');
      const t = document.getElementById('startDueTitle');
      const d = document.getElementById('startDueDesc');
      if (t) t.textContent = `Сегодня к повторению: ${stats.due} ${pluralRu(stats.due, 'слово', 'слова', 'слов')}`;
      if (d) d.textContent = state.srsMeta.streak > 0
        ? `Твоя серия: 🔥 ${state.srsMeta.streak} ${pluralRu(state.srsMeta.streak, 'день', 'дня', 'дней')}. Закрой повторения, чтобы не потерять темп!`
        : 'Алгоритм SM-2 напомнил о словах ровно перед тем, как они начнут забываться.';
    } else {
      startBanner.classList.remove('show');
    }
  }

  if (learnedCount >= 3) markRoadmap('cards');
}

function renderRoadmap() {
  ['phonetics', 'textbook', 'cards', 'write', 'quiz'].forEach((key, idx) => {
    const item = document.getElementById('rm-' + key);
    const circle = document.getElementById('rm-circle-' + key);
    if (!item || !circle) return;
    const done = Boolean(state.roadmap[key]);
    item.classList.toggle('done', done);
    circle.textContent = done ? '✓' : String(idx + 1);
  });
}

function switchTab(tabId) {
  state.activeTab = tabId;
  document.querySelectorAll('.nav-tab').forEach(btn => {
    const isActive = btn.dataset.tab === tabId;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });
  document.querySelectorAll('.section').forEach(sec => {
    sec.classList.toggle('active', sec.id === 'tab-' + tabId);
  });

  if (tabId === 'write') {
    requestAnimationFrame(() => {
      setupCanvasDPI();
      redrawCanvas();
      initHanziWriter(state.activeWriteChar);
    });
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ================================================================
   2. PHONETICS LAB (TONES + TABLES + CONTRASTS + COLLOCATIONS)
   ================================================================ */
let toneSeqTimer = null;

function setPhoneticsSub(sub) {
  state.phoneticsSub = sub;
  document.querySelectorAll('#phoneticsSubPills .pill-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.sub === sub);
  });
  renderPhonetics();
}

function renderPhonetics() {
  const box = document.getElementById('phoneticsContent');
  if (!box) return;

  if (state.phoneticsSub === 'tones') {
    const set = window.TONE_SETS[state.activeSyllable].items;
    box.innerHTML = `
      <div class="controls-bar" style="margin-bottom:14px;">
        <div class="pill-group" id="syllableSelector">
          ${Object.keys(window.TONE_SETS).map(k => `
            <button class="pill-btn ${state.activeSyllable === k ? 'active' : ''}" onclick="selectSyllable('${k}')">Слог «${window.TONE_SETS[k].label}»</button>
          `).join('')}
        </div>
        <button class="btn btn-primary btn-sm" onclick="playToneSequence()">▶ Прослушать все подряд</button>
      </div>

      <div class="tones-grid">
        ${set.map((item, idx) => `
          <div class="tone-card" id="tone-card-${idx}" onclick="playSingleTone(${idx})">
            <span class="tone-badge">${item.tone === 5 ? 'Нейтральный' : item.tone + '-й тон'}</span>
            ${TONE_SVGS[item.tone]}
            <div class="tone-zh">${item.zh}</div>
            <div class="tone-py">${item.py}</div>
            <div class="tone-meaning">${item.meaning}</div>
            <div class="tone-tip">${item.tip}</div>
          </div>
        `).join('')}
      </div>

      <div class="ear-trainer">
        <div class="ear-left">
          <h3>Мини-тренажёр: угадай тон на слух</h3>
          <p>Нажми «Послушать звук» и выбери, какой из 4 основных тонов прозвучал.</p>
        </div>
        <div class="ear-controls">
          <button class="audio-btn" id="earPlayBtn" onclick="playEarTone()">🔊 Послушать звук</button>
          <button class="ear-choice" data-tone="1" onclick="guessEarTone(1)">1-й (¯)</button>
          <button class="ear-choice" data-tone="2" onclick="guessEarTone(2)">2-й (ˊ)</button>
          <button class="ear-choice" data-tone="3" onclick="guessEarTone(3)">3-й (ˇ)</button>
          <button class="ear-choice" data-tone="4" onclick="guessEarTone(4)">4-й (ˋ)</button>
        </div>
        <div class="ear-feedback" id="earFeedback">Нажми «Послушать звук», чтобы начать тренировку слуха.</div>
      </div>
    `;
    return;
  }

  if (state.phoneticsSub === 'table') {
    const ph = window.PHONETICS_DATA;
    const renderChips = (arr) => arr.map(c => `
      <button class="ph-chip" onclick="speakChinese('${c.zh}', this); markRoadmap('phonetics');">
        <div class="ph-chip-head">
          <span class="ph-chip-py">${c.py}</span>
          <span class="ph-chip-zh">${c.zh} (${c.sample})</span>
        </div>
        <div class="ph-chip-tip">${c.tip}</div>
      </button>
    `).join('');

    box.innerHTML = `
      <div class="ph-block">
        <h3>Инициали · Часть 1 (Урок 1: b, p, m, f, d, t, n, l, g, k, h, j, q, x)</h3>
        <p>Нажимай на любую карточку, чтобы услышать звук в реальном китайском слоге.</p>
        <div class="ph-chips-grid">${renderChips(ph.initials1)}</div>
      </div>
      <div class="ph-block">
        <h3>Инициали · Часть 2 (Урок 2: z, c, s, zh, ch, sh, r)</h3>
        <p>Обрати внимание: z/c/s — твёрдые свистящие у зубов, а zh/ch/sh/r — шипящие с загнутым вверх языком.</p>
        <div class="ph-chips-grid">${renderChips(ph.initials2)}</div>
      </div>
      <div class="ph-block">
        <h3>Основные финали (гласные и носовые окончания · Уроки 1–2)</h3>
        <p>Самые важные гласные, на которых строятся слоги первых уроков:</p>
        <div class="ph-chips-grid">${renderChips(ph.finals)}</div>
      </div>
    `;
    return;
  }

  if (state.phoneticsSub === 'contrasts') {
    box.innerHTML = window.PHONETICS_DATA.contrastDrills.map(block => `
      <div class="ph-block">
        <h3>${block.title}</h3>
        <p>${block.desc}</p>
        <div class="tb-drill-grid">
          ${block.items.map(it => `
            <button class="tb-drill-btn" onclick="speakChinese('${it.say || it.zh}', this); markRoadmap('phonetics');">
              <div>
                <div class="zh" style="font-size:18px;">${it.zh}</div>
                <div style="font-size:12.5px; color:var(--primary); font-weight:600;">${it.py}</div>
                <div style="font-size:11.5px; color:var(--text-muted);">${it.ru}</div>
              </div>
              <span>🔊</span>
            </button>
          `).join('')}
        </div>
      </div>
    `).join('');
    return;
  }

  if (state.phoneticsSub === 'collocations') {
    box.innerHTML = window.PHONETICS_DATA.toneCollocations.map(group => `
      <div class="ph-block">
        <h3>${group.title}</h3>
        <p>${group.tip}</p>
        <div class="collocation-grid">
          ${group.cols.map(col => `
            <div class="collocation-col">
              <div class="collocation-head">${col.head}</div>
              ${col.items.map(it => `
                <button class="collocation-item" onclick="speakChinese('${it.zh}', this); markRoadmap('phonetics');">
                  <div>
                    <div class="ci-zh">${it.zh}</div>
                    <div class="ci-py">${it.py}</div>
                    <div class="ci-ru">${it.ru}</div>
                  </div>
                  <span style="font-size:13px;">🔊</span>
                </button>
              `).join('')}
            </div>
          `).join('')}
        </div>
      </div>
    `).join('');
  }
}

function selectSyllable(key) {
  state.activeSyllable = key;
  state.earTargetTone = null;
  renderPhonetics();
}

function playSingleTone(idx) {
  const set = window.TONE_SETS[state.activeSyllable].items;
  const item = set[idx];
  if (!item) return;
  document.querySelectorAll('.tone-card').forEach(c => c.classList.remove('playing'));
  const card = document.getElementById('tone-card-' + idx);
  if (card) card.classList.add('playing');
  speakChinese(item.zh);
  markRoadmap('phonetics');
  setTimeout(() => { if (card) card.classList.remove('playing'); }, 950);
}

function playToneSequence() {
  if (toneSeqTimer) { clearTimeout(toneSeqTimer); toneSeqTimer = null; }
  const set = window.TONE_SETS[state.activeSyllable].items;
  markRoadmap('phonetics');
  let i = 0;
  function step() {
    document.querySelectorAll('.tone-card').forEach(c => c.classList.remove('playing'));
    if (i >= set.length) return;
    const card = document.getElementById('tone-card-' + i);
    if (card) card.classList.add('playing');
    speakChinese(set[i].zh);
    i++;
    const delay = window.AudioEngine.getSpeechRate() <= 0.75 ? 1650 : 1250;
    toneSeqTimer = setTimeout(step, delay);
  }
  step();
}

function resetEarButtons() {
  document.querySelectorAll('.ear-choice').forEach(b => b.classList.remove('correct', 'wrong'));
}

function playEarTone() {
  const set = window.TONE_SETS[state.activeSyllable].items.slice(0, 4);
  if (state.earTargetTone === null) {
    state.earTargetTone = set[Math.floor(Math.random() * set.length)];
    resetEarButtons();
    const fb = document.getElementById('earFeedback');
    if (fb) fb.textContent = 'Слушай внимательно и выбери тон...';
  }
  speakChinese(state.earTargetTone.zh, document.getElementById('earPlayBtn'));
  markRoadmap('phonetics');
}

function guessEarTone(toneNum) {
  if (!state.earTargetTone) { playEarTone(); return; }
  resetEarButtons();
  const target = state.earTargetTone;
  const clickedBtn = document.querySelector(`.ear-choice[data-tone="${toneNum}"]`);
  const correctBtn = document.querySelector(`.ear-choice[data-tone="${target.tone}"]`);
  const fb = document.getElementById('earFeedback');

  if (toneNum === target.tone) {
    if (clickedBtn) clickedBtn.classList.add('correct');
    if (fb) fb.innerHTML = `<span style="color:var(--primary)">Верно!</span> Это ${target.tone}-й тон: <strong>${target.py}</strong> (<span class="zh">${target.zh}</span> — ${target.meaning}). Нажми «Послушать звук» для следующего.`;
  } else {
    if (clickedBtn) clickedBtn.classList.add('wrong');
    if (correctBtn) correctBtn.classList.add('correct');
    if (fb) fb.innerHTML = `<span style="color:var(--accent)">Почти!</span> Прозвучал ${target.tone}-й тон: <strong>${target.py}</strong> (<span class="zh">${target.zh}</span> — ${target.meaning}).`;
  }
  state.earTargetTone = null;
}

/* ================================================================
   3. INTERACTIVE TEXTBOOK MODULE (HSK 1 LESSONS 1-9)
   ================================================================ */
function renderTextbookGrid() {
  const grid = document.getElementById('tbLessonGrid');
  if (!grid) return;
  grid.innerHTML = '';

  window.HSK1_LESSONS.forEach(lesson => {
    const isDone = state.completedLessons.includes(lesson.num);
    const isActive = state.activeLessonNum === lesson.num;
    const btn = document.createElement('button');
    btn.className = 'tb-lesson-tile' + (isActive ? ' active' : '') + (isDone ? ' completed' : '');
    btn.innerHTML = `
      <div class="tb-tile-top">
        <span class="tb-num-badge">Урок ${lesson.num}</span>
        <span class="tb-done-mark">${isDone ? '✓ Пройден' : lesson.words.length + ' слов'}</span>
      </div>
      <div class="tb-tile-zh">${lesson.zh}</div>
      <div class="tb-tile-ru">${lesson.ru}</div>
    `;
    btn.onclick = () => selectTextbookLesson(lesson.num);
    grid.appendChild(btn);
  });
}

function selectTextbookLesson(num) {
  state.activeLessonNum = num;
  state.activeLessonSubtab = 'words';
  state.tbCheckAnswers = {};
  renderTextbookGrid();
  renderTextbookView();
  const viewEl = document.getElementById('tbLessonView');
  if (viewEl) viewEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function setTextbookSubtab(subtab) {
  state.activeLessonSubtab = subtab;
  renderTextbookView();
}

function toggleLessonComplete(num) {
  const idx = state.completedLessons.indexOf(num);
  if (idx >= 0) state.completedLessons.splice(idx, 1);
  else state.completedLessons.push(num);
  if (state.completedLessons.length > 0) markRoadmap('textbook');
  saveState();
  updateHeaderStats();
  renderTextbookGrid();
  renderTextbookView();
}

function openLessonFlashcards(num) {
  state.fcCategory = 'Урок ' + num;
  renderFcCategories();
  rebuildDeck();
  switchTab('cards');
}

function openLessonQuiz(num) {
  state.quizScope = String(num);
  updateQuizScopeUI();
  startQuiz('mixed');
  switchTab('quiz');
}

function jumpToWritingChar(ch) {
  state.writeLessonFilter = 'Все';
  renderWriteLessonPills();
  switchTab('write');
  setTimeout(() => selectWriteChar(ch), 70);
}

function playDialogueScene(lessonNum, sceneIdx) {
  const lesson = window.HSK1_LESSONS.find(l => l.num === lessonNum);
  if (!lesson || !lesson.dialogues[sceneIdx]) return;
  const combined = lesson.dialogues[sceneIdx].lines.map(l => l.zh).join(' ');
  speakChinese(combined);
}

function answerLessonCheck(qIdx, optIdx) {
  const lesson = window.HSK1_LESSONS.find(l => l.num === state.activeLessonNum);
  if (!lesson) return;
  state.tbCheckAnswers[qIdx] = optIdx;

  const totalQ = lesson.quiz.length;
  if (Object.keys(state.tbCheckAnswers).length === totalQ) {
    const correctCount = lesson.quiz.reduce((acc, q, i) => acc + (state.tbCheckAnswers[i] === q.ans ? 1 : 0), 0);
    if (correctCount >= Math.ceil(totalQ * 0.75) && !state.completedLessons.includes(lesson.num)) {
      state.completedLessons.push(lesson.num);
      markRoadmap('textbook');
      saveState();
      updateHeaderStats();
      renderTextbookGrid();
    }
  }
  renderTextbookView();
}

function renderTextbookView() {
  const view = document.getElementById('tbLessonView');
  if (!view) return;
  const lesson = window.HSK1_LESSONS.find(l => l.num === state.activeLessonNum) || window.HSK1_LESSONS[0];
  const isDone = state.completedLessons.includes(lesson.num);
  const sub = state.activeLessonSubtab;

  let panelHtml = '';

  if (sub === 'words') {
    const mainWords = lesson.words.filter(w => !w.extra);
    const extraWords = lesson.words.filter(w => w.extra);
    panelHtml = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <div>
          <h3 style="font-size:16px; font-weight:700;">Словарь урока (生词 · ${mainWords.length} осн.${extraWords.length ? ' + ' + extraWords.length + ' доп.' : ''})</h3>
          <p style="font-size:13.5px; color:var(--text-muted);">Нажимай 🔊, чтобы прослушать произношение, затем переходи к карточкам.</p>
        </div>
        <button class="btn btn-soft btn-sm" onclick="openLessonFlashcards(${lesson.num})">🃏 Карточки Урока ${lesson.num} →</button>
      </div>
      <div class="tb-words-grid">
        ${lesson.words.map(w => `
          <div class="tb-word-card ${w.extra ? 'extra-word' : ''}">
            <div class="tb-word-top">
              <div>
                <div class="tb-word-zh">${w.zh}</div>
                <div class="tb-word-py">${w.py}</div>
              </div>
              <button class="audio-btn" style="padding:6px 10px;" onclick="speakChinese('${w.zh}', this)">🔊</button>
            </div>
            <div class="tb-word-ru">${w.ru}</div>
            <div class="tb-word-pos">${w.pos}</div>
          </div>
        `).join('')}
      </div>
    `;
  } else if (sub === 'dialogues') {
    panelHtml = `
      <div class="tb-dlg-controls">
        <div style="display:flex; gap:14px; flex-wrap:wrap; align-items:center;">
          <label class="toggle-label">
            <input type="checkbox" ${state.tbShowPinyin ? 'checked' : ''} onchange="state.tbShowPinyin = this.checked; renderTextbookView();" />
            Пиньинь
          </label>
          <label class="toggle-label">
            <input type="checkbox" ${state.tbShowRu ? 'checked' : ''} onchange="state.tbShowRu = this.checked; renderTextbookView();" />
            Перевод
          </label>
          <label class="toggle-label">
            <input type="checkbox" ${state.tbRoleplay ? 'checked' : ''} onchange="state.tbRoleplay = this.checked; renderTextbookView();" />
            🎭 Ролевая игра (скрыть реплики B)
          </label>
        </div>
      </div>
      ${lesson.dialogues.map((scene, sIdx) => `
        <div class="tb-scene">
          <div class="tb-scene-head">
            <span class="tb-scene-title">${scene.title}</span>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              ${scene.track ? `<button class="mp3-btn" onclick="playTextbookTrack('${scene.track}', 'Урок ${lesson.num} · ${scene.title}', '${scene.lines.map(l => l.zh).join(' ').replace(/'/g, '')}', this)">🎧 Аудио учебника (${scene.track}.mp3)</button>` : ''}
              <button class="audio-btn" onclick="playDialogueScene(${lesson.num}, ${sIdx})">🔊 Диктор (TTS)</button>
            </div>
          </div>
          ${scene.lines.map(ln => {
            const hideB = state.tbRoleplay && ln.sp === 'B';
            return `
              <div class="tb-line ${hideB ? 'role-hidden' : ''}" onclick="if(this.classList.contains('role-hidden')) this.classList.toggle('revealed')">
                <div class="tb-speaker ${ln.sp === 'B' ? 'sp-b' : ''}">${ln.sp}</div>
                <div class="tb-line-body">
                  <div class="tb-line-zh">${ln.zh}</div>
                  ${state.tbShowPinyin ? `<div class="tb-line-py">${ln.py}</div>` : ''}
                  ${state.tbShowRu ? `<div class="tb-line-ru">${ln.ru}</div>` : ''}
                </div>
                <button class="audio-btn" style="padding:6px 10px;" onclick="event.stopPropagation(); speakChinese('${ln.zh.replace(/'/g, '')}', this)">🔊</button>
              </div>
            `;
          }).join('')}
        </div>
      `).join('')}
      ${state.tbRoleplay ? '<p style="font-size:12.5px; color:var(--text-light); margin-top:10px;">Нажми на размытую реплику B, чтобы проверить себя.</p>' : ''}
    `;
  } else if (sub === 'notes') {
    panelHtml = lesson.notes.map(note => `
      <div class="tb-note-card ${note.kind || ''}">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
          <h4 style="margin-bottom:0;">${note.title}</h4>
          ${note.track ? `<button class="mp3-btn" onclick="playTextbookTrack('${note.track}', '${note.title.replace(/'/g, '')}', '${note.examples.map(e => e.zh).join(' ').replace(/'/g, '')}', this)">🎧 Аудио учебника (${note.track}.mp3)</button>` : ''}
        </div>
        <p>${note.text}</p>
        <div class="tb-ex-list">
          ${note.examples.map(ex => `
            <div class="tb-ex-row">
              <div>
                <span class="zh" style="font-size:18px; margin-right:8px;">${ex.zh}</span>
                <span style="color:var(--primary); font-weight:600; font-size:13.5px; margin-right:8px;">${ex.py}</span>
                <span style="color:var(--text-muted); font-size:13.5px;">— ${ex.ru}</span>
              </div>
              <button class="audio-btn" style="padding:5px 10px;" onclick="speakChinese('${ex.zh.split('/')[0].replace(/…/g, '').trim()}', this)">🔊</button>
            </div>
          `).join('')}
        </div>
      </div>
    `).join('');
  } else if (sub === 'phonetics') {
    const ph = lesson.phonetics;
    panelHtml = `
      <div class="tb-note-card phonetics">
        <h4>${ph.ruleTitle}</h4>
        <p><strong>Программа урока (拼音):</strong> ${ph.summary}</p>
        <p style="margin-bottom:0;">${ph.ruleText}</p>
        ${ph.tracks && ph.tracks.length ? `
          <div class="mp3-track-strip">
            ${ph.tracks.map(t => `
              <button class="mp3-btn" onclick="playTextbookTrack('${t.id}', 'Урок ${lesson.num} · ${t.label}', '', this)">🎧 ${t.id}.mp3 · ${t.label}</button>
            `).join('')}
          </div>
        ` : ''}
      </div>
      ${ph.extraLists && ph.extraLists.length ? ph.extraLists.map(lst => `
        <div class="tb-note-card" style="margin-top:14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
            <h4 style="margin-bottom:0;">${lst.title}</h4>
            <button class="mp3-btn" onclick="playTextbookTrack('${lst.track}', '${lst.title}', '${lst.items.map(i => i.zh).join('，')}', this)">🎧 Слушать ${lst.track}.mp3</button>
          </div>
          <div class="tb-drill-grid">
            ${lst.items.map(it => `
              <button class="tb-drill-btn" onclick="speakChinese('${it.zh}', this)">
                <div>
                  <div class="zh" style="font-size:18px;">${it.zh}</div>
                  <div style="font-size:12.5px; color:var(--primary); font-weight:600;">${it.py}</div>
                  <div style="font-size:11.5px; color:var(--text-muted);">${it.ru}</div>
                </div>
                <span>🔊</span>
              </button>
            `).join('')}
          </div>
        </div>
      `).join('') : ''}
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin:16px 0 8px;">
        <strong style="font-size:14.5px;">Слова для отработки из Урока ${lesson.num}:</strong>
        <button class="btn btn-soft btn-sm" onclick="switchTab('phonetics')">Открыть все таблицы фонетики →</button>
      </div>
      <div class="tb-drill-grid">
        ${ph.drills.map(d => `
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
    `;
  } else if (sub === 'chars') {
    const chData = lesson.characters;
    panelHtml = `
      <div class="tb-note-card">
        <h4>${chData.strokesTitle}</h4>
        ${chData.rule ? `<p>${chData.rule}</p>` : ''}
        ${chData.strokes.length ? `
          <table class="stroke-table">
            <thead><tr><th>Черта</th><th>Название</th><th>Направление</th><th>Примеры</th></tr></thead>
            <tbody>
              ${chData.strokes.map(s => `
                <tr>
                  <td class="zh" style="font-size:22px; color:var(--primary);">${s.mark}</td>
                  <td><strong>${s.name}</strong></td>
                  <td>${s.desc}</td>
                  <td class="zh" style="font-size:16px;">${s.ex}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : ''}
        ${chData.radicals.length ? `
          <table class="stroke-table" style="margin-top:10px;">
            <thead><tr><th>Ключ</th><th>Название</th><th>Значение</th><th>Примеры</th></tr></thead>
            <tbody>
              ${chData.radicals.map(r => `
                <tr>
                  <td class="zh" style="font-size:24px; color:var(--accent);">${r.mark}</td>
                  <td><strong>${r.name}</strong></td>
                  <td>${r.desc}</td>
                  <td>${r.ex}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : ''}
      </div>

      <div style="margin-top:16px;">
        <div style="font-size:14.5px; font-weight:700; margin-bottom:4px;">Базовые иероглифы Урока ${lesson.num} для письма:</div>
        <p style="font-size:13px; color:var(--text-muted); margin-bottom:8px;">Нажми на любой знак, чтобы сразу открыть его в прописи «Мицзыгэ» с анимацией черт.</p>
        <div class="tb-chars-row">
          ${chData.chars.map(ch => `
            <button class="tb-char-jump" onclick="jumpToWritingChar('${ch}')">
              <span class="zh">${ch}</span> <span>Пропись →</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  } else if (sub === 'check') {
    const totalQ = lesson.quiz.length;
    const answeredCount = Object.keys(state.tbCheckAnswers).length;
    const correctCount = lesson.quiz.reduce((acc, q, i) => acc + (state.tbCheckAnswers[i] === q.ans ? 1 : 0), 0);

    panelHtml = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:14px;">
        <div>
          <h3 style="font-size:16px; font-weight:700;">Практика и зачёт по Уроку ${lesson.num}</h3>
          <p style="font-size:13.5px; color:var(--text-muted);">Ответь верно минимум на ${Math.ceil(totalQ * 0.75)} из ${totalQ}, чтобы урок засчитался пройденным.</p>
        </div>
        <button class="btn btn-soft btn-sm" onclick="openLessonQuiz(${lesson.num})">✨ Тренировать Урок ${lesson.num} в Квизе</button>
      </div>
      ${lesson.quiz.map((q, qIdx) => {
        const chosen = state.tbCheckAnswers[qIdx];
        const isAnswered = chosen !== undefined;
        return `
          <div class="tb-check-q">
            <div class="tb-check-prompt"><span>${qIdx + 1}. ${q.q}</span></div>
            <div class="tb-check-opts">
              ${q.opts.map((opt, optIdx) => {
                let cls = 'tb-check-opt';
                if (isAnswered) {
                  if (optIdx === q.ans) cls += ' ok';
                  else if (optIdx === chosen) cls += ' err';
                }
                return `<button class="${cls}" ${isAnswered ? 'disabled' : ''} onclick="answerLessonCheck(${qIdx}, ${optIdx})">${opt}</button>`;
              }).join('')}
            </div>
          </div>
        `;
      }).join('')}
      ${answeredCount === totalQ ? `
        <div class="quiz-feedback-box show ${correctCount >= Math.ceil(totalQ * 0.75) ? 'ok' : 'err'}" style="margin-top:12px;">
          <div>
            <strong>Результат: ${correctCount} из ${totalQ}.</strong>
            ${correctCount >= Math.ceil(totalQ * 0.75) ? 'Отлично, урок пройден!' : 'Загляни в диалоги и попробуй ещё раз.'}
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button class="btn btn-secondary btn-sm" onclick="state.tbCheckAnswers={}; renderTextbookView();">Пройти заново</button>
            ${lesson.num < window.HSK1_LESSONS.length ? `<button class="btn btn-primary btn-sm" onclick="selectTextbookLesson(${lesson.num + 1})">Урок ${lesson.num + 1} →</button>` : ''}
          </div>
        </div>
      ` : ''}
    `;
  }

  view.innerHTML = `
    <div class="tb-header-card">
      <div class="tb-header-title">
        <span class="tb-num-badge" style="width:fit-content;">Урок ${lesson.num} из ${window.HSK1_LESSONS.length}</span>
        <div class="tb-header-zh">${lesson.zh}</div>
        <div class="tb-header-py">${lesson.py}</div>
        <div class="tb-header-ru">${lesson.ru}</div>
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
        <button class="audio-btn" onclick="speakChinese('${lesson.zh}', this)">🔊 Название урока</button>
        <button class="btn ${isDone ? 'btn-primary' : 'btn-secondary'} btn-sm" onclick="toggleLessonComplete(${lesson.num})">
          ${isDone ? '✓ Урок пройден' : 'Отметить пройденным'}
        </button>
      </div>
    </div>

    <div class="tb-subtabs">
      <button class="tb-subtab ${sub === 'words' ? 'active' : ''}" onclick="setTextbookSubtab('words')">1. Слова</button>
      <button class="tb-subtab ${sub === 'dialogues' ? 'active' : ''}" onclick="setTextbookSubtab('dialogues')">2. Диалоги</button>
      <button class="tb-subtab ${sub === 'notes' ? 'active' : ''}" onclick="setTextbookSubtab('notes')">3. Грамматика</button>
      <button class="tb-subtab ${sub === 'phonetics' ? 'active' : ''}" onclick="setTextbookSubtab('phonetics')">4. Фонетика</button>
      <button class="tb-subtab ${sub === 'chars' ? 'active' : ''}" onclick="setTextbookSubtab('chars')">5. Иероглифы</button>
      <button class="tb-subtab ${sub === 'check' ? 'active' : ''}" onclick="setTextbookSubtab('check')">6. Зачёт</button>
    </div>

    <div class="tb-panel">${panelHtml}</div>

    <div class="tb-footer-nav">
      <button class="btn btn-secondary btn-sm" ${lesson.num <= 1 ? 'disabled' : ''} onclick="selectTextbookLesson(${lesson.num - 1})">← Предыдущий урок</button>
      <button class="btn btn-primary btn-sm" ${lesson.num >= window.HSK1_LESSONS.length ? 'disabled' : ''} onclick="selectTextbookLesson(${lesson.num + 1})">Следующий урок →</button>
    </div>
  `;
}

/* ================================================================
   4. FLASHCARDS & ANKI SM-2 SPACED REPETITION (BY DATES)
   ================================================================ */
const MIN_MS = 60 * 1000;
const HOUR_MS = 60 * MIN_MS;
const DAY_MS = 24 * HOUR_MS;

function pluralRu(n, one, few, many) {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 19) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

function getLocalDayKey(dateObj = new Date()) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getFutureDayDue(days) {
  // Schedule day-based intervals for 04:00 AM of the target calendar day (just like Anki)
  const d = new Date();
  d.setHours(4, 0, 0, 0);
  d.setDate(d.getDate() + Math.max(1, Math.round(days)));
  return d.getTime();
}

function normalizeSrsMap(rawMap) {
  const now = Date.now();
  const out = {};
  Object.keys(rawMap || {}).forEach(id => {
    const val = rawMap[id];
    if (val === 'known') {
      out[id] = { reps: 2, interval: 4, ease: 2.5, due: getFutureDayDue(4), lapses: 0, lastReview: now };
    } else if (val === 'review') {
      out[id] = { reps: 0, interval: 0, ease: 2.3, due: now, lapses: 1, lastReview: now };
    } else if (val && typeof val === 'object' && typeof val.due === 'number') {
      out[id] = {
        reps: Number(val.reps) || 0,
        interval: Number(val.interval) || 0,
        ease: Math.max(1.3, Math.min(2.8, Number(val.ease) || 2.5)),
        due: val.due,
        lapses: Number(val.lapses) || 0,
        lastReview: Number(val.lastReview) || now
      };
    }
  });
  return out;
}

function syncDailyMeta() {
  const today = getLocalDayKey();
  if (state.srsMeta.todayDay !== today) {
    state.srsMeta.todayDay = today;
    state.srsMeta.todayCount = 0;
  }
  if (state.srsMeta.lastStudyDay) {
    const yest = new Date();
    yest.setDate(yest.getDate() - 1);
    const yestKey = getLocalDayKey(yest);
    if (state.srsMeta.lastStudyDay !== today && state.srsMeta.lastStudyDay !== yestKey) {
      state.srsMeta.streak = 0;
    }
  }
}

function recordDailyReview() {
  syncDailyMeta();
  const today = getLocalDayKey();
  if (state.srsMeta.lastStudyDay !== today) {
    const yest = new Date();
    yest.setDate(yest.getDate() - 1);
    const yestKey = getLocalDayKey(yest);
    if (state.srsMeta.lastStudyDay === yestKey) {
      state.srsMeta.streak = (state.srsMeta.streak || 0) + 1;
    } else {
      state.srsMeta.streak = 1;
    }
    state.srsMeta.lastStudyDay = today;
  }
  state.srsMeta.todayCount = (state.srsMeta.todayCount || 0) + 1;
}

function isCardDue(cardId, now = Date.now()) {
  const rec = state.srs[cardId];
  return Boolean(rec && rec.due <= now);
}

function getCardSrsCategory(cardId, now = Date.now()) {
  const rec = state.srs[cardId];
  if (!rec) return 'new';
  if (rec.due <= now) return 'due';
  if (rec.interval >= 7) return 'mastered';
  return 'learning';
}

function formatDaysShort(days) {
  if (days < 1) return 'сегодня';
  if (days === 1) return '1 дн.';
  if (days < 30) return `${days} дн.`;
  const months = Math.round(days / 30 * 10) / 10;
  return `${months} мес.`;
}

function formatDueBadge(rec, now = Date.now()) {
  if (!rec) return 'нов.';
  const diff = rec.due - now;
  if (diff <= 0) return 'сейчас';
  if (diff < HOUR_MS) return `${Math.max(1, Math.round(diff / MIN_MS))}м`;
  if (diff < DAY_MS) {
    const hours = Math.max(1, Math.round(diff / HOUR_MS));
    return hours >= 18 ? 'завтра' : `${hours}ч`;
  }
  const days = Math.max(1, Math.round(diff / DAY_MS));
  return `${days}д`;
}

function previewSrsSchedule(existingRec, rating, now = Date.now()) {
  const rec = existingRec || { reps: 0, interval: 0, ease: 2.5, due: now, lapses: 0, lastReview: 0 };
  const isNewOrLearning = !existingRec || rec.reps === 0 || rec.interval < 1;
  let nextReps = rec.reps;
  let nextInterval = rec.interval;
  let nextEase = rec.ease;
  let nextLapses = rec.lapses;
  let nextDue = now;
  let label = '';
  let reinsertOffset = 0;

  if (rating === 'again') {
    nextReps = 0;
    nextInterval = 0;
    nextEase = Math.max(1.3, +(rec.ease - 0.2).toFixed(2));
    if (existingRec && rec.reps > 0) nextLapses += 1;
    nextDue = now + 1 * MIN_MS;
    label = '1 мин';
    reinsertOffset = 2;
  } else if (rating === 'hard') {
    nextEase = Math.max(1.3, +(rec.ease - 0.15).toFixed(2));
    if (isNewOrLearning) {
      nextReps = 1;
      nextInterval = 0.5;
      nextDue = now + 10 * MIN_MS;
      label = '10 мин';
      reinsertOffset = 4;
    } else {
      nextInterval = Math.max(1, Math.round(rec.interval * 1.2));
      nextDue = getFutureDayDue(nextInterval);
      label = formatDaysShort(nextInterval);
    }
  } else if (rating === 'good') {
    if (isNewOrLearning) {
      nextReps = 1;
      nextInterval = 1;
      nextDue = getFutureDayDue(1);
      label = '1 дн.';
    } else if (rec.reps === 1) {
      nextReps = 2;
      nextInterval = 3;
      nextDue = getFutureDayDue(3);
      label = '3 дн.';
    } else {
      nextReps = rec.reps + 1;
      nextInterval = Math.max(rec.interval + 1, Math.round(rec.interval * rec.ease));
      nextDue = getFutureDayDue(nextInterval);
      label = formatDaysShort(nextInterval);
    }
  } else if (rating === 'easy') {
    nextEase = Math.min(2.8, +(rec.ease + 0.15).toFixed(2));
    if (isNewOrLearning) {
      nextReps = 2;
      nextInterval = 4;
      nextDue = getFutureDayDue(4);
      label = '4 дн.';
    } else {
      nextReps = rec.reps + 1;
      nextInterval = Math.max(rec.interval + 2, Math.round(rec.interval * rec.ease * 1.3));
      nextDue = getFutureDayDue(nextInterval);
      label = formatDaysShort(nextInterval);
    }
  }

  return {
    record: {
      reps: nextReps,
      interval: nextInterval,
      ease: nextEase,
      due: nextDue,
      lapses: nextLapses,
      lastReview: now
    },
    label,
    reinsertOffset
  };
}

function computeSrsStats() {
  const now = Date.now();
  let due = 0, fresh = 0, learning = 0, mastered = 0, hard = 0;
  let earliestFutureDue = Infinity;

  window.VOCABULARY.forEach(w => {
    const rec = state.srs[w.id];
    if (!rec) {
      fresh++;
      return;
    }
    if (rec.lapses > 0 || rec.interval < 1) hard++;
    if (rec.due <= now) {
      due++;
    } else {
      if (rec.due < earliestFutureDue) earliestFutureDue = rec.due;
      if (rec.interval >= 7) mastered++;
      else learning++;
    }
  });

  return { due, fresh, learning, mastered, hard, earliestFutureDue };
}

function renderSrsDashboard() {
  syncDailyMeta();
  const stats = computeSrsStats();
  const dueEl = document.getElementById('srsStatDue');
  const newEl = document.getElementById('srsStatNew');
  const lrnEl = document.getElementById('srsStatLearning');
  const mstEl = document.getElementById('srsStatMastered');
  const boxDue = document.getElementById('srsBoxDue');

  if (dueEl) dueEl.textContent = String(stats.due);
  if (newEl) newEl.textContent = String(stats.fresh);
  if (lrnEl) lrnEl.textContent = String(stats.learning);
  if (mstEl) mstEl.textContent = String(stats.mastered);
  if (boxDue) boxDue.classList.toggle('due-highlight', stats.due > 0);

  const streakEl = document.getElementById('srsStreakVal');
  const todayEl = document.getElementById('srsTodayVal');
  const goalFill = document.getElementById('srsGoalFill');
  const nextInfo = document.getElementById('srsNextReviewInfo');
  const goal = state.srsMeta.dailyGoal || 15;
  const doneToday = state.srsMeta.todayCount || 0;

  if (streakEl) streakEl.textContent = `${state.srsMeta.streak || 0} ${pluralRu(state.srsMeta.streak || 0, 'день', 'дня', 'дней')}`;
  if (todayEl) todayEl.textContent = `${doneToday} / ${goal}`;
  if (goalFill) goalFill.style.width = `${Math.min(100, Math.round((doneToday / goal) * 100))}%`;

  if (nextInfo) {
    if (stats.due > 0) {
      nextInfo.textContent = `Ждут повторения: ${stats.due}`;
    } else if (isFinite(stats.earliestFutureDue)) {
      const diff = stats.earliestFutureDue - Date.now();
      if (diff < HOUR_MS) nextInfo.textContent = `Следующее: через ${Math.max(1, Math.round(diff / MIN_MS))} мин`;
      else if (diff < DAY_MS) nextInfo.textContent = 'Следующее: завтра утром';
      else nextInfo.textContent = `Следующее: через ${Math.max(1, Math.round(diff / DAY_MS))} дн.`;
    } else {
      nextInfo.textContent = 'Начни с 10 новых слов →';
    }
  }
}

function selectFcCategory(cat) {
  state.fcCategory = cat;
  renderFcCategories();
  rebuildDeck();
}

function openDueReview() {
  state.fcCategory = 'На сегодня';
  renderFcCategories();
  rebuildDeck();
  switchTab('cards');
}

function addNewCardsBatch(count = 10) {
  const now = Date.now();
  const unseen = window.VOCABULARY.filter(w => !state.srs[w.id]);
  const batch = unseen.slice(0, count);
  if (!batch.length) {
    const fb = document.getElementById('fcSrsFeedback');
    if (fb) fb.textContent = 'Все слова курса уже в обороте! Повторяй их по расписанию.';
    return;
  }
  batch.forEach((w, idx) => {
    state.srs[w.id] = { reps: 0, interval: 0, ease: 2.5, due: now - (batch.length - idx) * 1000, lapses: 0, lastReview: 0 };
  });
  saveState();
  state.fcCategory = 'На сегодня';
  updateHeaderStats();
  renderSrsDashboard();
  renderFcCategories();
  rebuildDeck();
  const fb = document.getElementById('fcSrsFeedback');
  if (fb) fb.textContent = `Добавлено ${batch.length} новых слов в план на сегодня!`;
}

function getFilteredVocab() {
  const now = Date.now();
  if (state.fcCategory === 'На сегодня') {
    return window.VOCABULARY
      .filter(w => isCardDue(w.id, now))
      .sort((a, b) => (state.srs[a.id]?.due || 0) - (state.srs[b.id]?.due || 0));
  }
  if (state.fcCategory === 'Новые') {
    return window.VOCABULARY.filter(w => !state.srs[w.id]);
  }
  if (state.fcCategory === 'Трудные') {
    return window.VOCABULARY.filter(w => {
      const r = state.srs[w.id];
      return r && (r.lapses > 0 || r.interval < 1);
    });
  }
  if (state.fcCategory === 'Все') return [...window.VOCABULARY];
  return window.VOCABULARY.filter(w => w.cat === state.fcCategory);
}

function rebuildDeck(preserveCurrentId = null) {
  const now = Date.now();
  const list = getFilteredVocab();

  if (state.fcCategory === 'Все') {
    const dueCards = list.filter(w => isCardDue(w.id, now)).sort((a, b) => state.srs[a.id].due - state.srs[b.id].due);
    const newCards = list.filter(w => !state.srs[w.id]);
    const futureCards = list.filter(w => state.srs[w.id] && !isCardDue(w.id, now)).sort((a, b) => state.srs[a.id].due - state.srs[b.id].due);
    state.fcQueue = [...dueCards, ...newCards, ...futureCards];
  } else {
    state.fcQueue = [...list];
  }

  if (preserveCurrentId) {
    const idx = state.fcQueue.findIndex(w => w.id === preserveCurrentId);
    state.fcIndex = idx >= 0 ? idx : 0;
  } else {
    state.fcIndex = 0;
  }
  state.fcFlipped = false;
  renderSrsDashboard();
  renderFlashcard();
  renderVocabOverview();
}

function renderFcCategories() {
  const stats = computeSrsStats();
  const cats = ['На сегодня', 'Все', ...window.HSK1_LESSONS.map(l => 'Урок ' + l.num), 'Новые', 'Трудные'];
  const wrap = document.getElementById('fcCategoryPills');
  if (!wrap) return;
  wrap.innerHTML = '';

  cats.forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'pill-btn' + (state.fcCategory === cat ? ' active' : '');
    if (cat === 'На сегодня') btn.textContent = `На сегодня (${stats.due})`;
    else if (cat === 'Новые') btn.textContent = `Новые (${stats.fresh})`;
    else if (cat === 'Трудные') btn.textContent = `Трудные (${stats.hard})`;
    else btn.textContent = cat;

    btn.onclick = () => selectFcCategory(cat);
    wrap.appendChild(btn);
  });
}

function updateSrsRatingPreviews(cardId) {
  const rec = cardId ? state.srs[cardId] : null;
  const hasCard = Boolean(cardId);
  ['again', 'hard', 'good', 'easy'].forEach(rating => {
    const key = rating.charAt(0).toUpperCase() + rating.slice(1);
    const btn = document.getElementById('srsBtn' + key);
    const intEl = document.getElementById('srsInt' + key);
    if (btn) btn.disabled = !hasCard;
    if (intEl) {
      intEl.textContent = hasCard ? previewSrsSchedule(rec, rating).label : '—';
    }
  });
}

function renderFlashcard() {
  const cardEl = document.getElementById('flipCard');
  if (!cardEl) return;
  cardEl.classList.toggle('flipped', state.fcFlipped);

  const emptyCta = document.getElementById('fcEmptyCta');
  const srsBar = document.getElementById('fcSrsBar');

  if (!state.fcQueue.length) {
    const stats = computeSrsStats();
    document.getElementById('fcCounter').textContent = 'Очередь пуста';
    document.getElementById('fcStatusChip').textContent = '✓ Всё выполнено';
    document.getElementById('fcStatusChip').className = 'status-chip status-known';
    document.getElementById('fcCatBadge').textContent = state.fcCategory;
    document.getElementById('fcFrontZh').textContent = '很好';
    document.getElementById('fcFrontPy').textContent = 'hěn hǎo';
    document.getElementById('fcBackZh').textContent = '很好';
    document.getElementById('fcBackPy').textContent = 'hěn hǎo';

    if (state.fcCategory === 'На сегодня') {
      document.getElementById('fcBackRu').textContent = 'На сегодня все повторения закрыты!';
      document.getElementById('fcMnemonic').textContent = stats.fresh > 0
        ? `Осталось ещё ${stats.fresh} новых слов. Нажми «+ Взять 10 новых слов», чтобы добавить их в сегодняшнюю тренировку.`
        : 'Ты уже взял в работу все слова курса! Возвращайся завтра — система сама подготовит нужные карточки.';
    } else {
      document.getElementById('fcBackRu').textContent = 'В этой категории пока нет карточек';
      document.getElementById('fcMnemonic').textContent = 'Выбери «Все» или любой урок в фильтре выше.';
    }

    document.getElementById('fcExZh').textContent = '你很好！';
    document.getElementById('fcExPy').textContent = 'Nǐ hěn hǎo!';
    document.getElementById('fcExRu').textContent = 'Ты молодец!';
    if (emptyCta) emptyCta.classList.add('show');
    if (srsBar) srsBar.style.opacity = '0.45';
    updateSrsRatingPreviews(null);
    return;
  }

  if (emptyCta) emptyCta.classList.remove('show');
  if (srsBar) srsBar.style.opacity = '1';

  if (state.fcIndex >= state.fcQueue.length) state.fcIndex = 0;
  const item = state.fcQueue[state.fcIndex];
  const showPy = document.getElementById('showFrontPinyin').checked;

  document.getElementById('fcCounter').textContent = `Карточка ${state.fcIndex + 1} из ${state.fcQueue.length}`;
  document.getElementById('fcCatBadge').textContent = item.cat;
  document.getElementById('fcFrontZh').textContent = item.zh;
  document.getElementById('fcFrontPy').textContent = showPy ? item.py : '•••';

  document.getElementById('fcBackZh').textContent = item.zh;
  document.getElementById('fcBackPy').textContent = item.py;
  document.getElementById('fcBackRu').textContent = item.ru;
  document.getElementById('fcMnemonic').innerHTML = `<strong>Учебник:</strong> ${item.mnemonic}`;
  document.getElementById('fcExZh').textContent = item.exZh;
  document.getElementById('fcExPy').textContent = item.exPy;
  document.getElementById('fcExRu').textContent = item.exRu;

  const rec = state.srs[item.id];
  const catState = getCardSrsCategory(item.id);
  const chip = document.getElementById('fcStatusChip');
  if (catState === 'new') {
    chip.textContent = 'Новое слово';
    chip.className = 'status-chip status-new';
  } else if (catState === 'due') {
    chip.textContent = rec.reps > 0 ? `Повторить (интервал ${formatDaysShort(rec.interval)})` : 'Повторить сейчас';
    chip.className = 'status-chip status-due';
  } else if (catState === 'mastered') {
    chip.textContent = `✓ Закреплено · через ${formatDueBadge(rec)}`;
    chip.className = 'status-chip status-known';
  } else {
    chip.textContent = `Изучается · через ${formatDueBadge(rec)}`;
    chip.className = 'status-chip status-review';
  }

  updateSrsRatingPreviews(item.id);
  renderVocabOverview();
}

function toggleFlip() {
  state.fcFlipped = !state.fcFlipped;
  const cardEl = document.getElementById('flipCard');
  if (cardEl) cardEl.classList.toggle('flipped', state.fcFlipped);
}

function speakCurrentCard(btn) {
  if (!state.fcQueue.length) return;
  speakChinese(state.fcQueue[state.fcIndex].zh, btn);
}

function speakCurrentExample(btn) {
  if (!state.fcQueue.length) return;
  speakChinese(state.fcQueue[state.fcIndex].exZh, btn);
}

function nextCard() {
  if (!state.fcQueue.length) return;
  state.fcFlipped = false;
  state.fcIndex = (state.fcIndex + 1) % state.fcQueue.length;
  renderFlashcard();
}

function prevCard() {
  if (!state.fcQueue.length) return;
  state.fcFlipped = false;
  state.fcIndex = (state.fcIndex - 1 + state.fcQueue.length) % state.fcQueue.length;
  renderFlashcard();
}

function rateCard(rating) {
  if (!state.fcQueue.length) return;
  const current = state.fcQueue[state.fcIndex];
  const outcome = previewSrsSchedule(state.srs[current.id], rating);

  state.srs[current.id] = outcome.record;
  recordDailyReview();
  saveState();
  updateHeaderStats();
  renderSrsDashboard();
  renderFcCategories();

  const fb = document.getElementById('fcSrsFeedback');
  const labelMap = { again: 'Снова', hard: 'Трудно', good: 'Хорошо', easy: 'Легко' };
  if (fb) {
    fb.textContent = `«${current.zh}» (${labelMap[rating]}) → следующее повторение через ${outcome.label}.`;
  }

  if (outcome.reinsertOffset > 0) {
    // Reinsert shortly later in the active queue so user practices it again this session
    state.fcQueue.splice(state.fcIndex, 1);
    const targetPos = Math.min(state.fcIndex + outcome.reinsertOffset, state.fcQueue.length);
    state.fcQueue.splice(targetPos, 0, current);
    state.fcFlipped = false;
    if (state.fcIndex >= state.fcQueue.length) state.fcIndex = 0;
    renderFlashcard();
  } else if (state.fcCategory === 'На сегодня' || state.fcCategory === 'Новые') {
    // Card graduated out of today's due/new queue
    state.fcQueue = state.fcQueue.filter(w => w.id !== current.id);
    state.fcFlipped = false;
    if (state.fcIndex >= state.fcQueue.length) state.fcIndex = 0;
    renderFlashcard();
  } else {
    nextCard();
  }
}

function resetSrsProgress() {
  if (!confirm('Сбросить все интервалы повторения и серию дней для карточек?')) return;
  state.srs = {};
  state.srsMeta = { streak: 0, lastStudyDay: '', todayDay: getLocalDayKey(), todayCount: 0, dailyGoal: 15 };
  saveState();
  updateHeaderStats();
  renderSrsDashboard();
  renderFcCategories();
  rebuildDeck();
  const fb = document.getElementById('fcSrsFeedback');
  if (fb) fb.textContent = 'Прогресс интервального повторения сброшен.';
}

function renderVocabOverview() {
  const grid = document.getElementById('vocabGrid');
  if (!grid) return;
  const list = getFilteredVocab();
  const activeId = state.fcQueue[state.fcIndex]?.id;
  const now = Date.now();
  grid.innerHTML = '';

  list.forEach(item => {
    const rec = state.srs[item.id];
    const catState = getCardSrsCategory(item.id, now);
    const badge = formatDueBadge(rec, now);
    const tagCls = catState === 'due' ? 'is-due' : (catState === 'mastered' ? 'is-mastered' : '');

    const div = document.createElement('div');
    div.className = 'vocab-mini' + (item.id === activeId ? ' active-card' : '');
    div.innerHTML = `
      <div class="vocab-mini-top">
        <span class="vocab-mini-zh">${item.zh}</span>
        <div style="display:flex; align-items:center; gap:5px;">
          <span class="mini-int-tag ${tagCls}">${badge}</span>
          <span class="mini-dot ${catState}"></span>
        </div>
      </div>
      <div class="vocab-mini-py">${item.py}</div>
      <div class="vocab-mini-ru">${item.ru}</div>
    `;
    div.onclick = () => {
      const idx = state.fcQueue.findIndex(w => w.id === item.id);
      if (idx >= 0) {
        state.fcIndex = idx;
        state.fcFlipped = false;
        renderFlashcard();
        window.scrollTo({ top: 180, behavior: 'smooth' });
      }
    };
    grid.appendChild(div);
  });
}

/* ================================================================
   5. CHARACTER WRITING CANVAS (MI ZI GE + HANZI WRITER)
   ================================================================ */
let canvas, ctx;
let isDrawing = false;
let currentStroke = null;
let hanziWriterInstance = null;

function setupCanvasDPI() {
  if (!canvas) return;
  const rect = canvas.getBoundingClientRect();
  if (!rect.width) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawMiZiGeGrid(w, h) {
  const isDark = state.theme === 'dark';
  ctx.fillStyle = isDark ? '#201E1B' : '#FFFDF8';
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.strokeStyle = isDark ? 'rgba(224, 122, 102, 0.28)' : 'rgba(199, 91, 70, 0.25)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
  ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
  ctx.stroke();

  ctx.strokeStyle = isDark ? 'rgba(224, 122, 102, 0.16)' : 'rgba(199, 91, 70, 0.16)';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w, h);
  ctx.moveTo(w, 0); ctx.lineTo(0, h);
  ctx.stroke();
  ctx.restore();

  const traceToggle = document.getElementById('traceToggle');
  if (traceToggle && traceToggle.checked) {
    ctx.save();
    ctx.font = `500 ${Math.round(w * 0.72)}px "Noto Sans SC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isDark ? 'rgba(237, 232, 224, 0.13)' : 'rgba(42, 39, 36, 0.11)';
    ctx.fillText(state.activeWriteChar, w / 2, h / 2 + w * 0.03);
    ctx.restore();
  }
}

function redrawCanvas() {
  if (!canvas || !ctx) return;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width || 320;
  const h = rect.height || 320;
  drawMiZiGeGrid(w, h);

  state.strokes.forEach(stroke => {
    if (stroke.points.length < 1) return;
    ctx.save();
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.lineWidth = stroke.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (stroke.points.length === 1) {
      ctx.beginPath();
      ctx.arc(stroke.points[0].x, stroke.points[0].y, stroke.size / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        const prev = stroke.points[i - 1];
        const curr = stroke.points[i];
        ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + curr.x) / 2, (prev.y + curr.y) / 2);
      }
      const last = stroke.points[stroke.points.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.stroke();
    }
    ctx.restore();
  });
}

function getPointerPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function initCanvasEvents() {
  canvas = document.getElementById('drawCanvas');
  if (!canvas) return;
  ctx = canvas.getContext('2d');

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    isDrawing = true;
    const pos = getPointerPos(e);
    const effectiveColor = (state.theme === 'dark' && state.inkColor === '#2A2724') ? '#EDE8E0' : state.inkColor;
    currentStroke = { color: effectiveColor, size: state.brushSize, points: [pos] };
    state.strokes.push(currentStroke);
    redrawCanvas();
    markRoadmap('write');
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!isDrawing || !currentStroke) return;
    e.preventDefault();
    currentStroke.points.push(getPointerPos(e));
    redrawCanvas();
  });

  const endDrawing = () => { isDrawing = false; currentStroke = null; };
  canvas.addEventListener('pointerup', endDrawing);
  canvas.addEventListener('pointercancel', endDrawing);
}

function clearCanvas() { state.strokes = []; redrawCanvas(); }
function undoStroke() { state.strokes.pop(); redrawCanvas(); }

function setBrushSize(size) {
  state.brushSize = size;
  document.querySelectorAll('.btn-brush').forEach(b => b.classList.toggle('active', Number(b.dataset.size) === size));
}

function setInkColor(color, btnEl) {
  state.inkColor = color;
  document.querySelectorAll('.color-dot').forEach(d => d.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
}

function renderWriteLessonPills() {
  const wrap = document.getElementById('writeLessonPills');
  if (!wrap) return;
  const lessonNums = [...new Set(window.WRITING_CHARS.map(c => c.lesson))].sort((a, b) => a - b);
  const options = ['Все', ...lessonNums.map(n => 'Урок ' + n)];
  wrap.innerHTML = '';
  options.forEach(opt => {
    const btn = document.createElement('button');
    btn.className = 'pill-btn' + (state.writeLessonFilter === opt ? ' active' : '');
    btn.textContent = opt;
    btn.onclick = () => {
      state.writeLessonFilter = opt;
      renderWriteLessonPills();
      renderCharStrip();
      const filtered = getFilteredWriteChars();
      if (filtered.length && !filtered.some(c => c.zh === state.activeWriteChar)) {
        selectWriteChar(filtered[0].zh);
      }
    };
    wrap.appendChild(btn);
  });
}

function getFilteredWriteChars() {
  if (state.writeLessonFilter === 'Все') return window.WRITING_CHARS;
  const num = Number(state.writeLessonFilter.replace('Урок ', ''));
  return window.WRITING_CHARS.filter(c => c.lesson === num);
}

function renderCharStrip() {
  const strip = document.getElementById('charStrip');
  if (!strip) return;
  strip.innerHTML = '';
  getFilteredWriteChars().forEach(item => {
    const btn = document.createElement('button');
    btn.className = 'char-chip' + (item.zh === state.activeWriteChar ? ' active' : '');
    btn.innerHTML = `<span class="zh">${item.zh}</span><span>${item.ru}</span>`;
    btn.onclick = () => selectWriteChar(item.zh);
    strip.appendChild(btn);
  });
}

function selectWriteChar(zh) {
  state.activeWriteChar = zh;
  const info = window.WRITING_CHARS.find(c => c.zh === zh) || window.WRITING_CHARS[0];
  document.getElementById('wrBigZh').textContent = info.zh;
  document.getElementById('wrPy').textContent = info.py;
  document.getElementById('wrRu').textContent = info.ru;
  const strokeWord = info.strokes === 1 ? 'черта' : (info.strokes < 5 ? 'черты' : 'черт');
  document.getElementById('wrStrokes').textContent = `${info.strokes} ${strokeWord}`;
  document.getElementById('wrStory').textContent = info.story;

  renderCharStrip();
  clearCanvas();
  initHanziWriter(info.zh);
}

function speakWritingChar(btn) {
  speakChinese(state.activeWriteChar, btn);
}

function initHanziWriter(char) {
  const box = document.getElementById('hanziWriterBox');
  const status = document.getElementById('hwStatus');
  if (!box) return;
  box.innerHTML = '';

  if (typeof window.HanziWriter === 'undefined') {
    box.innerHTML = `
      <div class="hw-fallback">
        <div class="zh" style="font-size:96px; color:var(--primary); line-height:1.1; margin-bottom:10px;">${char}</div>
        <div>Анимация черт требует интернета (CDN Hanzi Writer).<br>Свободная пропись слева работает полностью офлайн!</div>
      </div>`;
    if (status) status.textContent = 'Офлайн-режим: используй трафарет в сетке Мицзыгэ слева.';
    hanziWriterInstance = null;
    return;
  }

  const size = Math.min(box.clientWidth || 280, 300);
  const isDark = state.theme === 'dark';
  try {
    hanziWriterInstance = window.HanziWriter.create(box, char, {
      width: size,
      height: size,
      padding: 18,
      showOutline: true,
      strokeAnimationSpeed: 1.1,
      delayBetweenStrokes: 260,
      strokeColor: isDark ? '#EDE8E0' : '#2A2724',
      outlineColor: isDark ? '#443F38' : '#DDD6C9',
      radicalColor: '#3B6D5C',
      highlightColor: '#C75B46',
      drawingWidth: 16
    });
    if (status) status.textContent = 'Нажми «Показать порядок черт» или проверь себя прямо здесь.';
  } catch (e) {
    box.innerHTML = `<div class="hw-fallback">Не удалось загрузить анимацию для «${char}».</div>`;
    hanziWriterInstance = null;
  }
}

function animateHanzi() {
  if (!hanziWriterInstance) {
    initHanziWriter(state.activeWriteChar);
    if (!hanziWriterInstance) return;
  }
  document.getElementById('hwStatus').textContent = 'Смотри, в каком направлении идут черты...';
  hanziWriterInstance.animateCharacter({
    onComplete: () => {
      document.getElementById('hwStatus').textContent = 'Готово! Повтори слева или нажми «Проверить себя».';
    }
  });
}

function startHanziQuiz() {
  if (!hanziWriterInstance) {
    initHanziWriter(state.activeWriteChar);
    if (!hanziWriterInstance) return;
  }
  document.getElementById('hwStatus').textContent = 'Проводи черты по очереди прямо в этом окне!';
  hanziWriterInstance.quiz({
    onMistake: () => {
      document.getElementById('hwStatus').textContent = 'Чуть иначе — обрати внимание на подсказку направления.';
    },
    onCorrectStroke: (data) => {
      document.getElementById('hwStatus').textContent = data.strokesRemaining > 0
        ? `Отлично! Осталось черт: ${data.strokesRemaining}.`
        : 'Превосходно! Все черты в верном порядке!';
    },
    onComplete: () => {
      markRoadmap('write');
      document.getElementById('hwStatus').textContent = '✓ Идеально! Все черты в верном порядке.';
    }
  });
}

/* ================================================================
   6. INTERACTIVE QUIZ (STRICTLY TIED TO LESSONS 1-9)
   ================================================================ */
function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function inQuizScope(lessonNum) {
  if (state.quizScope === 'all') return true;
  if (state.quizScope === '1-3') return lessonNum >= 1 && lessonNum <= 3;
  if (state.quizScope === '4-6') return lessonNum >= 4 && lessonNum <= 6;
  if (state.quizScope === '7-9') return lessonNum >= 7 && lessonNum <= 9;
  return lessonNum === Number(state.quizScope);
}

function updateQuizScopeUI() {
  const wrap = document.getElementById('quizScopePills');
  if (!wrap) return;
  const presets = [
    { id: 'all', label: 'Все уроки (1–9)' },
    { id: '1-3', label: 'Уроки 1–3' },
    { id: '4-6', label: 'Уроки 4–6' },
    { id: '7-9', label: 'Уроки 7–9' }
  ];
  if (!presets.some(p => p.id === state.quizScope)) {
    presets.push({ id: state.quizScope, label: 'Урок ' + state.quizScope });
  }
  wrap.innerHTML = presets.map(p => `
    <button class="pill-btn ${state.quizScope === p.id ? 'active' : ''}" onclick="setQuizScope('${p.id}')">${p.label}</button>
  `).join('');
}

function setQuizScope(scope) {
  state.quizScope = scope;
  updateQuizScopeUI();
  startQuiz(state.quizMode);
}

function buildTranslateQuestion(word, distractorPool) {
  const distractors = shuffle(distractorPool.filter(w => w.id !== word.id && w.ru !== word.ru))
    .slice(0, 3)
    .map(w => w.ru);
  return {
    type: 'translate',
    lesson: word.lesson,
    zh: word.zh,
    py: word.py,
    answer: word.ru,
    options: shuffle([word.ru, ...distractors]),
    explain: `Урок ${word.lesson} · ${word.zh} (${word.py}) — «${word.ru}».`
  };
}

function buildListenQuestion(item) {
  return {
    type: 'listen',
    lesson: item.lesson,
    zh: item.zh,
    py: item.py,
    answer: item.py,
    options: shuffle(item.options),
    explain: `Урок ${item.lesson} · Прозвучало «${item.zh}» — ${item.py} (${item.meaning}).`
  };
}

function buildSentenceQuestion(item) {
  const indexed = item.blocks.map((b, idx) => ({ ...b, origIdx: idx }));
  let shuffled = shuffle(indexed);
  if (shuffled.every((b, idx) => b.origIdx === idx) && shuffled.length > 2) {
    [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
  }
  return {
    type: 'sentence',
    lesson: item.lesson,
    ru: item.ru,
    correctBlocks: item.blocks,
    shuffledBlocks: shuffled,
    answerText: item.blocks.map(b => b.zh).join(''),
    note: item.note
  };
}

function startQuiz(mode) {
  state.quizMode = mode;
  state.quizIndex = 0;
  state.quizScore = 0;
  state.quizStreak = 0;
  state.quizAnswered = false;
  state.sbSelectedIndices = [];

  document.querySelectorAll('#quizModePills .pill-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.mode === mode);
  });

  const scopedVocab = window.VOCABULARY.filter(w => inQuizScope(w.lesson));
  const scopedListen = window.LISTEN_QUIZ_BANK.filter(w => inQuizScope(w.lesson));
  const scopedSent = window.SENTENCE_QUIZ_BANK.filter(w => inQuizScope(w.lesson));

  const distractorPool = scopedVocab.length >= 6 ? scopedVocab : window.VOCABULARY;
  const tPool = shuffle(scopedVocab.length ? scopedVocab : window.VOCABULARY).map(w => buildTranslateQuestion(w, distractorPool));
  const lPool = shuffle(scopedListen.length ? scopedListen : window.LISTEN_QUIZ_BANK).map(buildListenQuestion);
  const sPool = shuffle(scopedSent.length ? scopedSent : window.SENTENCE_QUIZ_BANK).map(buildSentenceQuestion);

  if (mode === 'translate') {
    state.quizQuestions = tPool.slice(0, 8);
  } else if (mode === 'listen') {
    state.quizQuestions = lPool.slice(0, 8);
  } else if (mode === 'sentence') {
    state.quizQuestions = sPool.slice(0, 7);
  } else {
    const mixed = [
      ...tPool.slice(0, 3),
      ...lPool.slice(0, Math.min(3, lPool.length)),
      ...sPool.slice(0, Math.min(3, sPool.length))
    ];
    state.quizQuestions = shuffle(mixed);
  }

  updateQuizStatsUI();
  renderQuizQuestion();
}

function updateQuizStatsUI() {
  document.getElementById('quizScore').textContent = state.quizScore;
  document.getElementById('quizStreak').textContent = state.quizStreak;
}

function renderQuizQuestion() {
  const container = document.getElementById('quizContainer');
  if (!container) return;
  const total = state.quizQuestions.length;

  if (state.quizIndex >= total) {
    const pct = total ? Math.round((state.quizScore / total) * 100) : 0;
    let msg = 'Хорошее начало! Повтори слова и диалоги, и результат быстро вырастет.';
    if (pct >= 85) msg = 'Блестящий результат! Материал этих уроков усвоен отлично.';
    else if (pct >= 60) msg = 'Уверенная работа! Ещё один раунд — и будет 100%.';

    container.innerHTML = `
      <div class="quiz-summary">
        <div class="quiz-score-ring">
          <strong>${state.quizScore}/${total}</strong>
          <span>${pct}%</span>
        </div>
        <h2 style="margin-bottom:8px;">Раунд завершён!</h2>
        <p style="color:var(--text-muted); max-width:440px; margin:0 auto 22px;">${msg}</p>
        <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="startQuiz('${state.quizMode}')">Пройти ещё раз</button>
          <button class="btn btn-secondary" onclick="switchTab('textbook')">Вернуться в учебник</button>
        </div>
      </div>
    `;
    return;
  }

  const q = state.quizQuestions[state.quizIndex];
  state.quizAnswered = false;
  state.sbSelectedIndices = [];
  const progressPct = Math.round((state.quizIndex / total) * 100);

  let typeLabel = `Урок ${q.lesson} · Иероглиф → Перевод`;
  if (q.type === 'listen') typeLabel = `Урок ${q.lesson} · Слух → Пиньинь`;
  if (q.type === 'sentence') typeLabel = `Урок ${q.lesson} · Собери фразу`;

  let bodyHtml = '';
  if (q.type === 'translate') {
    bodyHtml = `
      <div class="quiz-prompt">
        <div class="quiz-prompt-label">Выбери правильный перевод:</div>
        <div class="quiz-big-zh">${q.zh}</div>
        <button class="audio-btn" onclick="speakChinese('${q.zh}', this)">🔊 Послушать подсказку</button>
      </div>
      <div class="quiz-options">
        ${q.options.map((opt, idx) => `<button class="quiz-opt" data-idx="${idx}" onclick="answerChoice(${idx})">${opt}</button>`).join('')}
      </div>
    `;
  } else if (q.type === 'listen') {
    bodyHtml = `
      <div class="quiz-prompt">
        <div class="quiz-prompt-label">Послушай запись и выбери верный пиньинь с тонами:</div>
        <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap; margin:16px 0 8px;">
          <button class="btn btn-primary" onclick="speakChinese('${q.zh}', this, 0.94)">🔊 Послушать</button>
          <button class="btn btn-secondary" onclick="speakChinese('${q.zh}', this, 0.65)">🐢 Медленно</button>
        </div>
      </div>
      <div class="quiz-options">
        ${q.options.map((opt, idx) => `<button class="quiz-opt" style="font-size:18px;" data-idx="${idx}" onclick="answerChoice(${idx})">${opt}</button>`).join('')}
      </div>
    `;
  } else if (q.type === 'sentence') {
    bodyHtml = `
      <div class="quiz-prompt" style="margin-bottom:16px;">
        <div class="quiz-prompt-label">Собери китайскую фразу из блоков ниже:</div>
        <div class="quiz-ru-phrase">«${q.ru}»</div>
      </div>
      <div class="sb-answer-zone" id="sbAnswerZone">
        <span class="sb-placeholder">Нажимай на слова ниже, чтобы выстроить предложение...</span>
      </div>
      <div class="sb-bank" id="sbBank"></div>
      <div class="sb-actions">
        <button class="btn btn-secondary btn-sm" id="sbClearBtn" onclick="clearSentenceBuilder()">Очистить</button>
        <button class="btn btn-primary btn-sm" id="sbCheckBtn" onclick="checkSentenceBuilder()">Проверить фразу</button>
      </div>
    `;
  }

  container.innerHTML = `
    <div class="quiz-progress-track"><div class="quiz-progress-fill" style="width:${progressPct}%"></div></div>
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; gap:8px; flex-wrap:wrap;">
      <span class="quiz-type-tag">${typeLabel}</span>
      <span style="font-size:13px; color:var(--text-muted); font-weight:600;">Вопрос ${state.quizIndex + 1} из ${total}</span>
    </div>
    ${bodyHtml}
    <div class="quiz-feedback-box" id="quizFeedbackBox">
      <div id="quizFeedbackText"></div>
      <button class="btn btn-primary btn-sm" onclick="nextQuizQuestion()">Дальше →</button>
    </div>
  `;

  if (q.type === 'sentence') renderSentenceBuilder();
}

function answerChoice(optIdx) {
  if (state.quizAnswered) return;
  state.quizAnswered = true;

  const q = state.quizQuestions[state.quizIndex];
  const isCorrect = q.options[optIdx] === q.answer;
  document.querySelectorAll('.quiz-opt').forEach((btn, idx) => {
    btn.disabled = true;
    if (q.options[idx] === q.answer) btn.classList.add('is-correct');
    else if (idx === optIdx) btn.classList.add('is-wrong');
  });
  finishQuizStep(isCorrect, q.explain);
}

function renderSentenceBuilder() {
  const q = state.quizQuestions[state.quizIndex];
  const zone = document.getElementById('sbAnswerZone');
  const bank = document.getElementById('sbBank');
  if (!zone || !bank) return;

  if (!state.sbSelectedIndices.length) {
    zone.innerHTML = '<span class="sb-placeholder">Нажимай на слова ниже, чтобы выстроить предложение...</span>';
  } else {
    zone.innerHTML = '';
    state.sbSelectedIndices.forEach((bankIdx, pos) => {
      const b = q.shuffledBlocks[bankIdx];
      const tile = document.createElement('button');
      tile.className = 'word-tile';
      tile.disabled = state.quizAnswered;
      tile.innerHTML = `<span class="tile-zh">${b.zh}</span><span class="tile-py">${b.py}</span>`;
      tile.onclick = () => {
        if (state.quizAnswered) return;
        state.sbSelectedIndices.splice(pos, 1);
        renderSentenceBuilder();
      };
      zone.appendChild(tile);
    });
  }

  bank.innerHTML = '';
  q.shuffledBlocks.forEach((b, bankIdx) => {
    const isUsed = state.sbSelectedIndices.includes(bankIdx);
    const tile = document.createElement('button');
    tile.className = 'word-tile' + (isUsed ? ' used' : '');
    tile.disabled = state.quizAnswered || isUsed;
    tile.innerHTML = `<span class="tile-zh">${b.zh}</span><span class="tile-py">${b.py}</span>`;
    tile.onclick = () => {
      if (state.quizAnswered) return;
      state.sbSelectedIndices.push(bankIdx);
      speakChinese(b.zh);
      renderSentenceBuilder();
    };
    bank.appendChild(tile);
  });
}

function clearSentenceBuilder() {
  if (state.quizAnswered) return;
  state.sbSelectedIndices = [];
  renderSentenceBuilder();
}

function checkSentenceBuilder() {
  if (state.quizAnswered || !state.sbSelectedIndices.length) return;
  const q = state.quizQuestions[state.quizIndex];
  state.quizAnswered = true;

  const builtText = state.sbSelectedIndices.map(i => q.shuffledBlocks[i].zh).join('');
  const isCorrect = builtText === q.answerText;
  const zone = document.getElementById('sbAnswerZone');
  zone.classList.add(isCorrect ? 'is-correct' : 'is-wrong');
  document.getElementById('sbClearBtn').disabled = true;
  document.getElementById('sbCheckBtn').disabled = true;
  renderSentenceBuilder();

  const fullPinyin = q.correctBlocks.map(b => b.py).join(' ');
  const explain = isCorrect
    ? `${q.answerText} (${fullPinyin}). ${q.note}`
    : `Правильный порядок: <strong>${q.answerText}</strong> (${fullPinyin}). ${q.note}`;

  speakChinese(q.answerText);
  finishQuizStep(isCorrect, explain);
}

function finishQuizStep(isCorrect, explainHtml) {
  if (isCorrect) {
    state.quizScore++;
    state.quizStreak++;
  } else {
    state.quizStreak = 0;
  }
  updateQuizStatsUI();
  if (state.quizIndex >= 2) markRoadmap('quiz');

  const box = document.getElementById('quizFeedbackBox');
  const txt = document.getElementById('quizFeedbackText');
  box.className = 'quiz-feedback-box show ' + (isCorrect ? 'ok' : 'err');
  txt.innerHTML = (isCorrect ? '<strong>✓ Верно!</strong> ' : '<strong>✕ Не совсем.</strong> ') + explainHtml;
}

function nextQuizQuestion() {
  state.quizIndex++;
  renderQuizQuestion();
  const q = state.quizQuestions[state.quizIndex];
  if (q && q.type === 'listen') {
    speakChinese(q.zh, null, 0.94);
  }
}

/* ================================================================
   7. INITIALIZATION
   ================================================================ */
function initApp() {
  loadState();
  applyTheme();
  selectAudioEngine(state.audioEngine || 'auto');
  updateHeaderStats();
  renderRoadmap();

  // Wire header & nav events
  document.getElementById('themeToggle').addEventListener('click', () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    saveState();
    applyTheme();
  });
  document.getElementById('soundPanelToggle').addEventListener('click', () => toggleSoundPanel());
  document.querySelectorAll('.nav-tab').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  document.getElementById('showFrontPinyin').addEventListener('change', renderFlashcard);
  document.getElementById('traceToggle').addEventListener('change', redrawCanvas);

  document.addEventListener('keydown', (e) => {
    if (state.activeTab !== 'cards') return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.code === 'Space') { e.preventDefault(); toggleFlip(); }
    else if (e.code === 'ArrowRight') nextCard();
    else if (e.code === 'ArrowLeft') prevCard();
    else if (e.key === '1') rateCard('again');
    else if (e.key === '2') rateCard('hard');
    else if (e.key === '3') rateCard('good');
    else if (e.key === '4') rateCard('easy');
  });

  window.addEventListener('resize', () => {
    if (state.activeTab === 'write') {
      setupCanvasDPI();
      redrawCanvas();
    }
  });

  // Init modules
  renderPhonetics();
  renderTextbookGrid();
  renderTextbookView();
  if (window.WorkbookUI) window.WorkbookUI.init();
  const initialStats = computeSrsStats();
  state.fcCategory = initialStats.due > 0 ? 'На сегодня' : 'Все';
  renderSrsDashboard();
  renderFcCategories();
  rebuildDeck();
  initCanvasEvents();
  renderWriteLessonPills();
  selectWriteChar('一');
  updateQuizScopeUI();
  startQuiz('mixed');
}

window.addEventListener('DOMContentLoaded', initApp);
