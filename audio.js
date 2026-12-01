/* ================================================================
   HSK 1 Standard Course — Аудио-движок
   Файл: audio.js
   Поддерживает:
   1. Официальные MP3 учебника (папка audio/XX-Y.mp3, рядом XX-Y.mp3
      или подключённые вручную через кнопку «📂 Подключить MP3»)
   2. Облачную озвучку Youdao -> Google TTS -> Web Speech API
   ================================================================ */

(function () {
  let cachedZhVoice = null;
  let activeAudioTrigger = null;
  let speechWatchdog = null;
  let audioPlaybackToken = 0;
  let currentRate = 0.94;
  let currentEngine = 'auto';

  // Map of lowercase filename (e.g. "01-1.mp3") -> blob URL from file picker
  const localBlobMap = new Map();
  const workbookBlobMap = new Map();

  // Separate persistent Audio elements: one for TTS, one for official MP3 tracks
  const sharedAudio = new Audio();
  sharedAudio.preload = 'auto';

  const trackAudio = new Audio();
  trackAudio.preload = 'auto';
  let currentTrackInfo = null;

  function getChineseVoices() {
    if (!('speechSynthesis' in window)) return [];
    const voices = window.speechSynthesis.getVoices() || [];
    return voices.filter(v => {
      const lang = (v.lang || '').toLowerCase().replace('_', '-');
      return lang.startsWith('zh') || /chinese|mandarin|普通话|中文|xiaoxiao|ting-ting/i.test(v.name || '');
    });
  }

  function pickChineseVoice() {
    const zhVoices = getChineseVoices();
    if (!zhVoices.length) {
      cachedZhVoice = null;
      return null;
    }
    cachedZhVoice =
      zhVoices.find(v => /zh[-_]cn/i.test(v.lang) && /natural|online|xiaoxiao|yunxi|ting/i.test(v.name)) ||
      zhVoices.find(v => /zh[-_]cn/i.test(v.lang) && !/google/i.test(v.name)) ||
      zhVoices.find(v => /zh[-_]cn/i.test(v.lang)) ||
      zhVoices[0];
    return cachedZhVoice;
  }

  function updateSoundDiagnostics(statusHtml = null) {
    const diagEl = document.getElementById('soundDiagText');
    const resEl = document.getElementById('soundLastResult');
    if (diagEl) {
      const mp3Note = localBlobMap.size > 0
        ? `Подключено MP3 учебника: ${localBlobMap.size} шт.`
        : 'Для MP3 учебника: положи файлы в папку audio/ рядом с index.html или нажми «📂 Подключить MP3».';
      diagEl.textContent = mp3Note;
    }
    if (resEl && statusHtml !== null) {
      resEl.innerHTML = statusHtml;
    }
  }

  if ('speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = () => {
      pickChineseVoice();
      updateSoundDiagnostics();
    };
    pickChineseVoice();
  }

  function clearTriggerState() {
    if (activeAudioTrigger) {
      activeAudioTrigger.classList.remove('speaking');
      activeAudioTrigger = null;
    }
  }

  function formatTime(sec) {
    if (!isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  function updateTrackBarUI() {
    const bar = document.getElementById('mp3PlayerBar');
    if (!bar) return;
    if (!currentTrackInfo) {
      bar.classList.remove('visible');
      return;
    }
    bar.classList.add('visible');
    const titleEl = document.getElementById('mp3BarTitle');
    const playBtn = document.getElementById('mp3BarPlayPause');
    const timeEl = document.getElementById('mp3BarTime');
    const seekEl = document.getElementById('mp3BarSeek');

    if (titleEl) titleEl.textContent = `${currentTrackInfo.file} · ${currentTrackInfo.label}`;
    if (playBtn) playBtn.textContent = trackAudio.paused ? '▶' : '⏸';
    if (timeEl) timeEl.textContent = `${formatTime(trackAudio.currentTime)} / ${formatTime(trackAudio.duration)}`;
    if (seekEl && isFinite(trackAudio.duration) && trackAudio.duration > 0) {
      seekEl.value = String(Math.round((trackAudio.currentTime / trackAudio.duration) * 100));
    }
  }

  trackAudio.addEventListener('timeupdate', updateTrackBarUI);
  trackAudio.addEventListener('loadedmetadata', updateTrackBarUI);
  trackAudio.addEventListener('play', updateTrackBarUI);
  trackAudio.addEventListener('pause', updateTrackBarUI);
  trackAudio.addEventListener('ended', () => {
    clearTriggerState();
    updateTrackBarUI();
  });

  function stopTrackAudio(hideBar = false) {
    trackAudio.onplaying = null;
    trackAudio.onerror = null;
    try { trackAudio.pause(); } catch (e) {}
    if (hideBar) {
      currentTrackInfo = null;
      updateTrackBarUI();
    } else {
      updateTrackBarUI();
    }
  }

  function stopAllAudio() {
    audioPlaybackToken++;
    if (speechWatchdog) {
      clearTimeout(speechWatchdog);
      speechWatchdog = null;
    }
    sharedAudio.onplaying = null;
    sharedAudio.onended = null;
    sharedAudio.onerror = null;
    try { sharedAudio.pause(); } catch (e) {}

    stopTrackAudio(false);

    if ('speechSynthesis' in window && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
    clearTriggerState();
  }

  /* ==================== OFFICIAL TEXTBOOK MP3 PLAYBACK ==================== */
  function registerLocalAudioFiles(fileList) {
    if (!fileList || !fileList.length) return 0;
    let added = 0;
    Array.from(fileList).forEach(file => {
      if (!/\.mp3$/i.test(file.name)) return;
      const key = file.name.toLowerCase();
      if (localBlobMap.has(key)) {
        try { URL.revokeObjectURL(localBlobMap.get(key)); } catch (e) {}
      }
      localBlobMap.set(key, URL.createObjectURL(file));
      added++;
    });
    updateSoundDiagnostics(
      added > 0
        ? `<span class="sound-badge-ok">✓ Загружено MP3 учебника: ${added} (всего ${localBlobMap.size})</span>`
        : '<span class="sound-badge-warn">MP3-файлы не найдены в выборе.</span>'
    );
    return added;
  }

  function tryTrackSources(urls, index, token, trackFile, label, fallbackText, triggerEl) {
    if (token !== audioPlaybackToken) return;
    if (index >= urls.length) {
      // No local MP3 found -> gracefully fallback to online/browser TTS
      currentTrackInfo = null;
      updateTrackBarUI();
      updateSoundDiagnostics(
        `<span class="sound-badge-warn">Файл audio/${trackFile} не найден — включена обычная озвучка.</span>`
      );
      if (fallbackText) {
        speakChinese(fallbackText, triggerEl);
      } else {
        clearTriggerState();
      }
      return;
    }

    const url = urls[index];
    let failed = false;
    const handleFail = () => {
      if (failed || token !== audioPlaybackToken) return;
      failed = true;
      trackAudio.onplaying = null;
      trackAudio.onerror = null;
      tryTrackSources(urls, index + 1, token, trackFile, label, fallbackText, triggerEl);
    };

    trackAudio.onplaying = () => {
      if (token !== audioPlaybackToken) return;
      currentTrackInfo = { file: trackFile, label: label || 'Аудио учебника' };
      updateTrackBarUI();
      updateSoundDiagnostics(`<span class="sound-badge-ok">✓ Играет запись учебника: ${trackFile}</span>`);
    };
    trackAudio.onerror = handleFail;

    try {
      trackAudio.src = url;
      trackAudio.playbackRate = Math.max(0.6, Math.min(1.4, currentRate));
      const p = trackAudio.play();
      if (p && typeof p.catch === 'function') p.catch(() => handleFail());
    } catch (e) {
      handleFail();
    }
  }

  function playTextbookTrack(trackId, label = '', fallbackText = '', triggerEl = null) {
    if (!trackId) {
      if (fallbackText) speakChinese(fallbackText, triggerEl);
      return;
    }
    const cleanId = String(trackId).replace(/\.mp3$/i, '');
    const trackFile = `${cleanId}.mp3`;

    // Toggle pause/play if user clicks the same active track
    if (currentTrackInfo && currentTrackInfo.file === trackFile && trackAudio.src) {
      if (trackAudio.paused) {
        trackAudio.play().catch(() => {});
        if (triggerEl) {
          activeAudioTrigger = triggerEl;
          triggerEl.classList.add('speaking');
        }
      } else {
        trackAudio.pause();
        clearTriggerState();
      }
      updateTrackBarUI();
      return;
    }

    stopAllAudio();
    const token = audioPlaybackToken;
    if (triggerEl) {
      activeAudioTrigger = triggerEl;
      triggerEl.classList.add('speaking');
    }

    const candidates = [];
    const blobUrl = localBlobMap.get(trackFile.toLowerCase());
    if (blobUrl) candidates.push(blobUrl);
    candidates.push(`audio/${trackFile}`);
    candidates.push(`./${trackFile}`);

    tryTrackSources(candidates, 0, token, trackFile, label, fallbackText, triggerEl);
  }


  function registerWorkbookAudioFiles(fileList) {
    if (!fileList || !fileList.length) return 0;
    let added = 0;
    Array.from(fileList).forEach(file => {
      if (!/\.mp3$/i.test(file.name)) return;
      const key = file.name.toLowerCase();
      if (workbookBlobMap.has(key)) {
        try { URL.revokeObjectURL(workbookBlobMap.get(key)); } catch (e) {}
      }
      workbookBlobMap.set(key, URL.createObjectURL(file));
      added++;
    });
    updateSoundDiagnostics(
      added > 0
        ? `<span class="sound-badge-ok">✓ Загружено MP3 тетради: ${added} (всего ${workbookBlobMap.size})</span>`
        : '<span class="sound-badge-warn">MP3-файлы тетради не найдены.</span>'
    );
    return added;
  }

  function playWorkbookTrack(trackId, label = '', fallbackText = '', triggerEl = null) {
    if (!trackId) {
      if (fallbackText) speakChinese(fallbackText, triggerEl);
      return;
    }
    const cleanId = String(trackId).replace(/\.mp3$/i, '');
    const trackFile = `${cleanId}.mp3`;
    const displayFile = `wb/${trackFile}`;

    if (currentTrackInfo && currentTrackInfo.file === displayFile && trackAudio.src) {
      if (trackAudio.paused) {
        trackAudio.play().catch(() => {});
        if (triggerEl) {
          activeAudioTrigger = triggerEl;
          triggerEl.classList.add('speaking');
        }
      } else {
        trackAudio.pause();
        clearTriggerState();
      }
      updateTrackBarUI();
      return;
    }

    stopAllAudio();
    const token = audioPlaybackToken;
    if (triggerEl) {
      activeAudioTrigger = triggerEl;
      triggerEl.classList.add('speaking');
    }

    const candidates = [];
    const blobUrl = workbookBlobMap.get(trackFile.toLowerCase());
    if (blobUrl) candidates.push(blobUrl);
    candidates.push(`workbook_audio/${trackFile}`);
    candidates.push(`wb_audio/${trackFile}`);

    tryTrackSources(candidates, 0, token, displayFile, label || 'Аудио тетради', fallbackText, triggerEl);
  }

  function toggleMp3Pause() {
    if (!currentTrackInfo) return;
    if (trackAudio.paused) trackAudio.play().catch(() => {});
    else trackAudio.pause();
    updateTrackBarUI();
  }

  function seekMp3(percent) {
    if (!isFinite(trackAudio.duration) || trackAudio.duration <= 0) return;
    trackAudio.currentTime = (Number(percent) / 100) * trackAudio.duration;
    updateTrackBarUI();
  }

  function rewindMp3(deltaSec) {
    if (!currentTrackInfo) return;
    trackAudio.currentTime = Math.max(0, Math.min(trackAudio.duration || 0, trackAudio.currentTime + deltaSec));
    updateTrackBarUI();
  }

  function closeMp3Bar() {
    stopTrackAudio(true);
    clearTriggerState();
  }

  /* ==================== TTS ENGINE (YOUDAO -> GOOGLE -> BROWSER) ==================== */
  function cleanChineseForTts(text) {
    return String(text || '')
      .replace(/[—–]+/g, '，')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function buildYoudaoUrl(text) {
    return `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(cleanChineseForTts(text))}&le=zh`;
  }

  function buildGoogleTtsUrl(text) {
    return `https://translate.google.com/translate_tts?ie=UTF-8&tl=zh-CN&client=tw-ob&q=${encodeURIComponent(cleanChineseForTts(text))}`;
  }

  function playCloudAudio(url, label, rate, token, onSuccessEnd, onFail) {
    if (token !== audioPlaybackToken) return;
    let finished = false;
    let started = false;

    const failOnce = () => {
      if (finished || token !== audioPlaybackToken) return;
      finished = true;
      if (speechWatchdog) { clearTimeout(speechWatchdog); speechWatchdog = null; }
      sharedAudio.onplaying = null;
      sharedAudio.onended = null;
      sharedAudio.onerror = null;
      try { sharedAudio.pause(); } catch (e) {}
      onFail();
    };

    const doneOnce = () => {
      if (finished || token !== audioPlaybackToken) return;
      finished = true;
      if (speechWatchdog) { clearTimeout(speechWatchdog); speechWatchdog = null; }
      clearTriggerState();
      onSuccessEnd();
    };

    sharedAudio.onplaying = () => {
      if (token !== audioPlaybackToken) return;
      started = true;
      if (speechWatchdog) { clearTimeout(speechWatchdog); speechWatchdog = null; }
      updateSoundDiagnostics(`<span class="sound-badge-ok">✓ Играет через ${label}</span>`);
    };
    sharedAudio.onended = doneOnce;
    sharedAudio.onerror = failOnce;

    speechWatchdog = setTimeout(() => {
      if (!started && !finished && token === audioPlaybackToken) failOnce();
    }, 3200);

    try {
      sharedAudio.src = url;
      sharedAudio.playbackRate = Math.max(0.5, Math.min(1.5, rate));
      const p = sharedAudio.play();
      if (p && typeof p.catch === 'function') p.catch(() => failOnce());
    } catch (e) {
      failOnce();
    }
  }

  function playBrowserSpeech(text, rate, token, onFail) {
    if (token !== audioPlaybackToken) return;
    if (!('speechSynthesis' in window)) {
      clearTriggerState();
      if (onFail) onFail();
      return;
    }

    const synth = window.speechSynthesis;
    const utter = new SpeechSynthesisUtterance(cleanChineseForTts(text));
    utter.lang = 'zh-CN';
    utter.rate = Math.max(0.5, Math.min(1.3, rate));
    utter.pitch = 1.0;

    const voice = cachedZhVoice || pickChineseVoice();
    if (voice) utter.voice = voice;
    window.__activeUtterance = utter;

    let started = false;
    let finished = false;

    utter.onstart = () => {
      if (token !== audioPlaybackToken) return;
      started = true;
      if (speechWatchdog) { clearTimeout(speechWatchdog); speechWatchdog = null; }
      updateSoundDiagnostics(`<span class="sound-badge-ok">✓ Играет (${voice ? voice.name : 'системный голос'})</span>`);
    };
    utter.onend = () => {
      if (finished || token !== audioPlaybackToken) return;
      finished = true;
      if (speechWatchdog) { clearTimeout(speechWatchdog); speechWatchdog = null; }
      clearTriggerState();
    };
    utter.onerror = () => {
      if (finished || token !== audioPlaybackToken) return;
      finished = true;
      if (speechWatchdog) { clearTimeout(speechWatchdog); speechWatchdog = null; }
      clearTriggerState();
      if (onFail) onFail();
    };

    speechWatchdog = setTimeout(() => {
      if (!started && !finished && token === audioPlaybackToken) {
        finished = true;
        clearTriggerState();
        if (onFail) onFail();
      }
    }, 1500);

    try {
      if (synth.paused) synth.resume();
      synth.speak(utter);
    } catch (e) {
      clearTriggerState();
      if (onFail) onFail();
    }
  }

  function speakChinese(text, triggerEl = null, customRate = null) {
    if (!text) return;
    stopAllAudio();
    const token = audioPlaybackToken;
    const rate = customRate !== null ? customRate : currentRate;

    if (triggerEl) {
      activeAudioTrigger = triggerEl;
      triggerEl.classList.add('speaking');
    }

    const isOnline = navigator.onLine !== false;
    const onAllFailed = () => {
      clearTriggerState();
      updateSoundDiagnostics('<span class="sound-badge-warn">Нет звука? Нажми 🔊 вверху и смени источник.</span>');
    };

    if (currentEngine === 'browser' || (!isOnline && currentEngine === 'auto')) {
      playBrowserSpeech(text, rate, token, onAllFailed);
      return;
    }

    if (currentEngine === 'youdao') {
      playCloudAudio(buildYoudaoUrl(text), 'Youdao', rate, token, () => {}, () => {
        playBrowserSpeech(text, rate, token, onAllFailed);
      });
      return;
    }

    if (currentEngine === 'google') {
      playCloudAudio(buildGoogleTtsUrl(text), 'Google TTS', rate, token, () => {}, () => {
        playBrowserSpeech(text, rate, token, onAllFailed);
      });
      return;
    }

    playCloudAudio(buildYoudaoUrl(text), 'Youdao', rate, token, () => {}, () => {
      playCloudAudio(buildGoogleTtsUrl(text), 'Google TTS', rate, token, () => {}, () => {
        playBrowserSpeech(text, rate, token, onAllFailed);
      });
    });
  }

  function setSpeechRate(rate) {
    currentRate = rate;
    trackAudio.playbackRate = Math.max(0.6, Math.min(1.4, rate));
    const n = document.getElementById('speedNormal');
    const s = document.getElementById('speedSlow');
    if (n) n.classList.toggle('active', rate > 0.75);
    if (s) s.classList.toggle('active', rate <= 0.75);
  }

  function getSpeechRate() {
    return currentRate;
  }

  function setAudioEngine(engine, persistFn = null) {
    currentEngine = engine || 'auto';
    document.querySelectorAll('#audioEnginePills .pill-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.engine === currentEngine);
    });
    updateSoundDiagnostics('');
    if (typeof persistFn === 'function') persistFn(currentEngine);
  }

  function toggleSoundPanel(forceState = null) {
    const panel = document.getElementById('soundPanel');
    const btn = document.getElementById('soundPanelToggle');
    if (!panel || !btn) return;
    const nextOpen = forceState !== null ? forceState : !panel.classList.contains('open');
    panel.classList.toggle('open', nextOpen);
    btn.classList.toggle('active-toggle', nextOpen);
    if (nextOpen) {
      pickChineseVoice();
      updateSoundDiagnostics();
    }
  }

  function testSoundEngine(btn) {
    updateSoundDiagnostics('Запуск озвучки...');
    speakChinese('你好', btn);
  }

  window.AudioEngine = {
    speakChinese,
    playTextbookTrack,
    registerLocalAudioFiles,
    registerWorkbookAudioFiles,
    playWorkbookTrack,
    stopAllAudio,
    setSpeechRate,
    getSpeechRate,
    setAudioEngine,
    toggleSoundPanel,
    testSoundEngine,
    toggleMp3Pause,
    seekMp3,
    rewindMp3,
    closeMp3Bar
  };

  window.speakChinese = speakChinese;
  window.playTextbookTrack = playTextbookTrack;
  window.playWorkbookTrack = playWorkbookTrack;
  window.setSpeechRate = setSpeechRate;
  window.toggleSoundPanel = toggleSoundPanel;
  window.testSoundEngine = testSoundEngine;
  window.toggleMp3Pause = toggleMp3Pause;
  window.seekMp3 = seekMp3;
  window.rewindMp3 = rewindMp3;
  window.closeMp3Bar = closeMp3Bar;
})();
