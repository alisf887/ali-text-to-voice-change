/**
 * Ali Text to Voice — script.js
 * Modular, production-quality Text-to-Speech controller
 */

'use strict';

/* ============================================================
   LANGUAGE NAME MAP
   Maps BCP-47 lang codes to full readable language names
   ============================================================ */
const LANG_NAMES = {
  'af':'Afrikaans','sq':'Albanian','am':'Amharic','ar':'Arabic',
  'hy':'Armenian','az':'Azerbaijani','eu':'Basque','be':'Belarusian',
  'bn':'Bengali','bs':'Bosnian','bg':'Bulgarian','ca':'Catalan',
  'ceb':'Cebuano','zh':'Chinese','zh-CN':'Chinese (Simplified)',
  'zh-TW':'Chinese (Traditional)','zh-HK':'Chinese (Hong Kong)',
  'hr':'Croatian','cs':'Czech','da':'Danish','nl':'Dutch',
  'en':'English','en-US':'English (United States)','en-GB':'English (United Kingdom)',
  'en-AU':'English (Australia)','en-CA':'English (Canada)',
  'en-IN':'English (India)','en-IE':'English (Ireland)',
  'en-NZ':'English (New Zealand)','en-ZA':'English (South Africa)',
  'eo':'Esperanto','et':'Estonian','fi':'Finnish','fr':'French',
  'fr-FR':'French (France)','fr-CA':'French (Canada)',
  'fr-BE':'French (Belgium)','fr-CH':'French (Switzerland)',
  'gl':'Galician','ka':'Georgian','de':'German',
  'de-DE':'German (Germany)','de-AT':'German (Austria)',
  'de-CH':'German (Switzerland)','el':'Greek','gu':'Gujarati',
  'ht':'Haitian Creole','ha':'Hausa','iw':'Hebrew','he':'Hebrew',
  'hi':'Hindi','hu':'Hungarian','is':'Icelandic','id':'Indonesian',
  'ga':'Irish','it':'Italian','it-IT':'Italian (Italy)',
  'ja':'Japanese','jv':'Javanese','kn':'Kannada','kk':'Kazakh',
  'km':'Khmer','ko':'Korean','ku':'Kurdish','ky':'Kyrgyz',
  'lo':'Lao','lv':'Latvian','lt':'Lithuanian','lb':'Luxembourgish',
  'mk':'Macedonian','mg':'Malagasy','ms':'Malay','ml':'Malayalam',
  'mt':'Maltese','mi':'Maori','mr':'Marathi','mn':'Mongolian',
  'ne':'Nepali','nb':'Norwegian Bokmål','ny':'Nyanja','ps':'Pashto',
  'fa':'Persian','pl':'Polish','pt':'Portuguese',
  'pt-BR':'Portuguese (Brazil)','pt-PT':'Portuguese (Portugal)',
  'pa':'Punjabi','ro':'Romanian','ru':'Russian','sm':'Samoan',
  'gd':'Scottish Gaelic','sr':'Serbian','sn':'Shona','sd':'Sindhi',
  'si':'Sinhala','sk':'Slovak','sl':'Slovenian','so':'Somali',
  'es':'Spanish','es-ES':'Spanish (Spain)','es-MX':'Spanish (Mexico)',
  'es-US':'Spanish (United States)','es-AR':'Spanish (Argentina)',
  'su':'Sundanese','sw':'Swahili','sv':'Swedish','tl':'Filipino',
  'tg':'Tajik','ta':'Tamil','te':'Telugu','th':'Thai','tr':'Turkish',
  'uk':'Ukrainian','ur':'Urdu','uz':'Uzbek','vi':'Vietnamese',
  'cy':'Welsh','xh':'Xhosa','yi':'Yiddish','yo':'Yoruba','zu':'Zulu',
};

/**
 * Get a friendly language name from a BCP-47 tag.
 * Falls back gracefully to the raw tag if unknown.
 */
function getLangName(tag) {
  if (!tag) return 'Unknown';
  if (LANG_NAMES[tag]) return LANG_NAMES[tag];
  // Try base language (e.g. "en" from "en-AU")
  const base = tag.split('-')[0];
  if (LANG_NAMES[base]) {
    // Append region if present
    const parts = tag.split('-');
    if (parts.length > 1) return `${LANG_NAMES[base]} (${parts.slice(1).join('-')})`;
    return LANG_NAMES[base];
  }
  return tag; // fallback to raw tag
}

/* ============================================================
   CONSTANTS
   ============================================================ */
const MAX_CHARS     = 5000;
const WAVEFORM_BARS = 44;

/* ============================================================
   UTILITIES
   ============================================================ */

/** Remove dangerous control characters from text before passing to SpeechSynthesis */
function sanitizeText(str) {
  return str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
}

/** Clamp a number between min/max */
function clamp(val, min, max) { return Math.min(max, Math.max(min, val)); }

/** Return CSS percentage string for slider fill */
function rangePct(value, min, max) {
  return ((value - min) / (max - min) * 100).toFixed(1) + '%';
}

/* ============================================================
   VOICE STORE  — manages the voice list state
   ============================================================ */
const VoiceStore = (() => {
  let _voices = [];
  let _selectedIndex = 0;

  return {
    load() { _voices = window.speechSynthesis.getVoices(); return _voices; },
    get voices()   { return _voices; },
    get selected() { return _voices[_selectedIndex] || null; },

    setIndex(idx) {
      _selectedIndex = clamp(idx, 0, Math.max(0, _voices.length - 1));
    },

    /** Unique language tags across all voices */
    getLanguages() {
      return [...new Set(_voices.map(v => v.lang))].sort();
    },

    /** Filter by language prefix, e.g. "en" matches "en-US", "en-GB" */
    filterByLang(prefix) {
      return prefix ? _voices.filter(v => v.lang.startsWith(prefix)) : _voices;
    },

    findFirstIndex(prefix) {
      if (!prefix) return 0;
      const idx = _voices.findIndex(v => v.lang.startsWith(prefix));
      return idx >= 0 ? idx : 0;
    },
  };
})();

/* ============================================================
   SPEECH CONTROLLER — wraps Web Speech API
   ============================================================ */
const SpeechController = (() => {
  const utt = new SpeechSynthesisUtterance();
  let _state = 'idle';

  return {
    get state() { return _state; },

    configure({ voice, rate, pitch, volume }) {
      if (voice  !== undefined) utt.voice  = voice;
      if (rate   !== undefined) utt.rate   = rate;
      if (pitch  !== undefined) utt.pitch  = pitch;
      if (volume !== undefined) utt.volume = volume;
    },

    speak(text, { onStart, onEnd, onError } = {}) {
      const clean = sanitizeText(text);
      if (!clean) return false;

      utt.text     = clean;
      utt.onstart  = () => { _state = 'speaking'; onStart?.(); };
      utt.onend    = () => { _state = 'idle';     onEnd?.(); };
      utt.onerror  = e  => { _state = 'idle';     onError?.(e); };

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utt);
      return true;
    },

    pause()  {
      if (_state !== 'speaking') return false;
      window.speechSynthesis.pause();
      _state = 'paused';
      return true;
    },

    resume() {
      if (_state !== 'paused') return false;
      window.speechSynthesis.resume();
      _state = 'speaking';
      return true;
    },

    stop() {
      window.speechSynthesis.cancel();
      _state = 'idle';
    },
  };
})();

/* ============================================================
   WAVEFORM VISUALIZER — animates the hero bars
   ============================================================ */
const WaveformVisualizer = (() => {
  let container = null;
  let active = false;

  function init(el) {
    container = el;
    container.innerHTML = '';

    for (let i = 0; i < WAVEFORM_BARS; i++) {
      const bar = document.createElement('div');
      bar.className = 'w-bar';

      // Randomize per-bar animation params for organic look
      const d        = (0.35 + Math.random() * 0.55).toFixed(2) + 's';
      const dl       = (Math.random() * 0.45).toFixed(2) + 's';
      const pk       = Math.floor(10 + Math.random() * 38) + 'px';
      const idlePk   = Math.floor(4 + Math.random() * 10) + 'px';
      const idleDur  = (1.4 + Math.random() * 1.2).toFixed(2) + 's';

      bar.style.setProperty('--d',       active ? d : idleDur);
      bar.style.setProperty('--dl',      dl);
      bar.style.setProperty('--pk',      pk);
      bar.style.setProperty('--idle-pk', idlePk);

      container.appendChild(bar);
    }
  }

  return {
    init,
    start() {
      if (active || !container) return;
      active = true;
      // Update bar durations for active state
      container.querySelectorAll('.w-bar').forEach(bar => {
        const d = (0.35 + Math.random() * 0.55).toFixed(2) + 's';
        bar.style.setProperty('--d', d);
      });
      container.classList.add('active');
    },
    stop() {
      if (!container) return;
      active = false;
      // Update bar durations for idle state
      container.querySelectorAll('.w-bar').forEach(bar => {
        const d = (1.4 + Math.random() * 1.2).toFixed(2) + 's';
        bar.style.setProperty('--d', d);
      });
      container.classList.remove('active');
    },
  };
})();

/* ============================================================
   BACKGROUND CANVAS — animated particle + wave field
   ============================================================ */
const BackgroundCanvas = (() => {
  let canvas, ctx, W, H, raf, t = 0;

  // Floating particles
  const PARTICLES = Array.from({ length: 55 }, () => ({
    x: Math.random(), y: Math.random(),
    vx: (Math.random() - 0.5) * 0.0003,
    vy: (Math.random() - 0.5) * 0.0003,
    r: 0.8 + Math.random() * 1.5,
    a: 0.1 + Math.random() * 0.35,
  }));

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    const isLight = document.documentElement.dataset.theme === 'light';
    const waveAlpha  = isLight ? '0.05' : '0.08';
    const dotAlpha   = isLight ? 0.12  : 0.22;
    const lineAlpha  = isLight ? 0.04  : 0.07;
    const waveColor1 = isLight ? `rgba(100,80,240,${waveAlpha})`  : `rgba(0,229,255,${waveAlpha})`;
    const waveColor2 = isLight ? `rgba(180,40,220,0.04)` : `rgba(124,58,237,0.06)`;

    // Background sine waves
    [
      { amp:55, freq:0.0045, spd:0.007, col:waveColor1, y:0.25 },
      { amp:35, freq:0.006,  spd:0.011, col:waveColor2, y:0.50 },
      { amp:70, freq:0.003,  spd:0.004, col:waveColor1, y:0.75 },
    ].forEach(w => {
      ctx.beginPath();
      ctx.strokeStyle = w.col;
      ctx.lineWidth = 1.5;
      for (let x = 0; x <= W; x += 3) {
        const y = H * w.y + Math.sin(x * w.freq + t * w.spd) * w.amp;
        x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
    });

    // Particles with connecting lines
    PARTICLES.forEach(p => {
      // Move
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0) p.x = 1; if (p.x > 1) p.x = 0;
      if (p.y < 0) p.y = 1; if (p.y > 1) p.y = 0;

      const px = p.x * W, py = p.y * H;

      // Draw dot
      ctx.beginPath();
      ctx.arc(px, py, p.r, 0, Math.PI * 2);
      ctx.fillStyle = isLight
        ? `rgba(100,80,240,${p.a * dotAlpha / 0.22})`
        : `rgba(0,229,255,${p.a * dotAlpha / 0.22})`;
      ctx.fill();

      // Draw lines to nearby particles
      PARTICLES.forEach(q => {
        const dx = (p.x - q.x) * W;
        const dy = (p.y - q.y) * H;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 130 && dist > 0) {
          const alpha = lineAlpha * (1 - dist / 130);
          ctx.beginPath();
          ctx.strokeStyle = isLight
            ? `rgba(100,80,240,${alpha})`
            : `rgba(0,229,255,${alpha})`;
          ctx.lineWidth = 0.6;
          ctx.moveTo(px, py);
          ctx.lineTo(q.x * W, q.y * H);
          ctx.stroke();
        }
      });
    });

    t++;
    raf = requestAnimationFrame(draw);
  }

  return {
    init(el) {
      canvas = el;
      ctx    = canvas.getContext('2d');
      resize();
      window.addEventListener('resize', resize);
      draw();
    },
  };
})();

/* ============================================================
   UI CONTROLLER — DOM references and state reflection
   ============================================================ */
const UI = (() => {
  const el = {
    textInput:    document.getElementById('text-input'),
    voiceSelect:  document.getElementById('voice-select'),
    langFilter:   document.getElementById('lang-filter'),
    speakBtn:     document.getElementById('speak-btn'),
    pauseBtn:     document.getElementById('pause-btn'),
    stopBtn:      document.getElementById('stop-btn'),
    charCounter:  document.getElementById('char-counter'),
    copyBtn:      document.getElementById('copy-btn'),
    clearBtn:     document.getElementById('clear-btn'),
    speedSlider:  document.getElementById('speed-slider'),
    pitchSlider:  document.getElementById('pitch-slider'),
    volumeSlider: document.getElementById('volume-slider'),
    speedVal:     document.getElementById('speed-val'),
    pitchVal:     document.getElementById('pitch-val'),
    volumeVal:    document.getElementById('volume-val'),
    themeToggle:  document.getElementById('theme-toggle'),
    statusBar:    document.getElementById('status-bar'),
    statusMsg:    document.getElementById('status-msg'),
    waveformBars: document.getElementById('waveform-bars'),
    bgCanvas:     document.getElementById('bg-canvas'),
    noApiMsg:     document.getElementById('no-api-msg'),
  };

  function setStatus(msg, state = '') {
    el.statusBar.className = 'status-bar' + (state ? ' ' + state : '');
    el.statusMsg.textContent = msg;
  }

  function updateCharCounter() {
    const len = el.textInput.value.length;
    el.charCounter.textContent = `${len.toLocaleString()} / ${MAX_CHARS.toLocaleString()}`;
    el.charCounter.className = 'char-count'
      + (len > MAX_CHARS * 0.88 ? ' warn' : '')
      + (len >= MAX_CHARS       ? ' limit' : '');
  }

  function updateSliderFill(slider) {
    slider.style.setProperty('--val', rangePct(
      parseFloat(slider.value),
      parseFloat(slider.min),
      parseFloat(slider.max)
    ));
  }

  /** Populate the voice <select> — optionally filtered by lang prefix */
  function populateVoices(langFilter = '') {
    const voices = langFilter
      ? VoiceStore.filterByLang(langFilter)
      : VoiceStore.voices;

    el.voiceSelect.innerHTML = '';

    if (!voices.length) {
      const opt = document.createElement('option');
      opt.disabled = true;
      opt.textContent = 'No voices available';
      el.voiceSelect.appendChild(opt);
      return;
    }

    voices.forEach(voice => {
      const opt = document.createElement('option');
      opt.value = VoiceStore.voices.indexOf(voice);
      // Build a friendly label: "Name — Full Language Name"
      const langLabel = getLangName(voice.lang);
      opt.textContent = `${voice.name} — ${langLabel}`;
      if (voice.default) opt.textContent += ' ★';
      el.voiceSelect.appendChild(opt);
    });

    // Reflect current selection
    const selVoice = VoiceStore.selected;
    if (selVoice) {
      const idx = VoiceStore.voices.indexOf(selVoice);
      if (idx >= 0) el.voiceSelect.value = idx;
    }
  }

  /** Populate the language filter <select> with full names */
  function populateLangFilter() {
    const langs = VoiceStore.getLanguages();
    langs.forEach(tag => {
      const opt = document.createElement('option');
      opt.value = tag;
      opt.textContent = getLangName(tag); // Full name!
      el.langFilter.appendChild(opt);
    });
  }

  /** Reflect playback state across all buttons */
  function setPlaybackState(state) {
    // state: 'idle' | 'loading' | 'speaking' | 'paused'
    el.speakBtn.disabled = ['speaking','paused','loading'].includes(state);
    el.pauseBtn.disabled = ['idle','loading'].includes(state);
    el.stopBtn.disabled  = ['idle','loading'].includes(state);

    el.speakBtn.classList.toggle('loading', state === 'loading');
    el.speakBtn.querySelector('.btn-label').textContent =
      state === 'loading' ? 'Loading…' : 'Play';

    const pLabel = el.pauseBtn.querySelector('.btn-label');
    if (state === 'paused') {
      pLabel.textContent = 'Resume';
      el.pauseBtn.classList.add('resuming');
    } else {
      pLabel.textContent = 'Pause';
      el.pauseBtn.classList.remove('resuming');
    }
  }

  return {
    el,
    setStatus,
    updateCharCounter,
    updateSliderFill,
    populateVoices,
    populateLangFilter,
    setPlaybackState,

    showNoAPI() {
      el.noApiMsg.classList.remove('hidden');
      document.querySelector('.hero').classList.add('hidden');
      document.querySelector('.main-card').classList.add('hidden');
      document.querySelector('.status-bar').classList.add('hidden');
    },
  };
})();

/* ============================================================
   APP — Bootstrap and event wiring
   ============================================================ */
const App = (() => {

  function checkAPI() {
    if (!('speechSynthesis' in window)) {
      UI.showNoAPI();
      return false;
    }
    return true;
  }

  function initVoices() {
    function onReady() {
      VoiceStore.load();
      if (!VoiceStore.voices.length) {
        UI.setStatus('No voices found in this browser.', 'error');
        return;
      }
      VoiceStore.setIndex(VoiceStore.findFirstIndex('en'));
      UI.populateLangFilter();
      UI.populateVoices();
      UI.setStatus('Ready — enter text and press Play');
      SpeechController.configure({
        voice:  VoiceStore.selected,
        rate:   parseFloat(UI.el.speedSlider.value),
        pitch:  parseFloat(UI.el.pitchSlider.value),
        volume: parseFloat(UI.el.volumeSlider.value),
      });
    }

    // Chrome: voiceschanged event; Firefox/Safari: voices available immediately
    const immediate = window.speechSynthesis.getVoices();
    if (immediate.length) onReady();
    else window.speechSynthesis.addEventListener('voiceschanged', onReady, { once:true });
  }

  function bindTextInput() {
    UI.el.textInput.addEventListener('input', () => {
      if (UI.el.textInput.value.length > MAX_CHARS)
        UI.el.textInput.value = UI.el.textInput.value.slice(0, MAX_CHARS);
      UI.updateCharCounter();
    });
    UI.updateCharCounter();
  }

  function bindCopy() {
    UI.el.copyBtn.addEventListener('click', async () => {
      const text = UI.el.textInput.value;
      if (!text.trim()) { UI.setStatus('Nothing to copy.', 'error'); return; }
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        UI.el.textInput.select();
        document.execCommand('copy');
      }
      UI.setStatus('Copied to clipboard!', 'success');
      setTimeout(() => UI.setStatus('Ready'), 2000);
    });
  }

  function bindClear() {
    UI.el.clearBtn.addEventListener('click', () => {
      if (!UI.el.textInput.value.trim()) return;
      SpeechController.stop();
      UI.el.textInput.value = '';
      UI.updateCharCounter();
      UI.setPlaybackState('idle');
      WaveformVisualizer.stop();
      UI.setStatus('Cleared.');
      setTimeout(() => UI.setStatus('Ready'), 1500);
      UI.el.textInput.focus();
    });
  }

  function bindVoiceSelect() {
    UI.el.voiceSelect.addEventListener('change', () => {
      VoiceStore.setIndex(parseInt(UI.el.voiceSelect.value, 10));
      SpeechController.configure({ voice: VoiceStore.selected });
    });
  }

  function bindLangFilter() {
    UI.el.langFilter.addEventListener('change', () => {
      const lang = UI.el.langFilter.value;
      UI.populateVoices(lang);
      const first = VoiceStore.filterByLang(lang)[0];
      if (first) {
        const idx = VoiceStore.voices.indexOf(first);
        VoiceStore.setIndex(idx);
        UI.el.voiceSelect.value = idx;
        SpeechController.configure({ voice: VoiceStore.selected });
      }
    });
  }

  function bindSliders() {
    const { speedSlider, pitchSlider, volumeSlider,
            speedVal, pitchVal, volumeVal } = UI.el;

    [speedSlider, pitchSlider, volumeSlider].forEach(s => UI.updateSliderFill(s));

    speedSlider.addEventListener('input', () => {
      const v = parseFloat(speedSlider.value);
      speedVal.textContent = v.toFixed(1) + '×';
      UI.updateSliderFill(speedSlider);
      SpeechController.configure({ rate: v });
    });

    pitchSlider.addEventListener('input', () => {
      const v = parseFloat(pitchSlider.value);
      pitchVal.textContent = v.toFixed(1);
      UI.updateSliderFill(pitchSlider);
      SpeechController.configure({ pitch: v });
    });

    volumeSlider.addEventListener('input', () => {
      const v = parseFloat(volumeSlider.value);
      volumeVal.textContent = Math.round(v * 100) + '%';
      UI.updateSliderFill(volumeSlider);
      SpeechController.configure({ volume: v });
    });
  }

  function bindPlayback() {
    const { speakBtn, pauseBtn, stopBtn, textInput } = UI.el;

    speakBtn.addEventListener('click', () => {
      const text = textInput.value;
      if (!text.trim()) {
        UI.setStatus('Please enter some text first.', 'error');
        setTimeout(() => UI.setStatus('Ready'), 2500);
        textInput.focus();
        return;
      }

      UI.setPlaybackState('loading');
      const ok = SpeechController.speak(text, {
        onStart() {
          UI.setPlaybackState('speaking');
          UI.setStatus('Speaking…', 'speaking');
          WaveformVisualizer.start();
        },
        onEnd() {
          UI.setPlaybackState('idle');
          UI.setStatus('Done!', 'success');
          WaveformVisualizer.stop();
          setTimeout(() => UI.setStatus('Ready'), 2000);
        },
        onError(e) {
          UI.setPlaybackState('idle');
          const isInterrupt = e?.error === 'interrupted' || e?.error === 'canceled';
          UI.setStatus(isInterrupt ? 'Stopped.' : `Error: ${e?.error || 'unknown'}`,
                       isInterrupt ? '' : 'error');
          WaveformVisualizer.stop();
          setTimeout(() => UI.setStatus('Ready'), 2500);
        },
      });

      if (!ok) {
        UI.setPlaybackState('idle');
        UI.setStatus('Could not start speech.', 'error');
      }
    });

    pauseBtn.addEventListener('click', () => {
      if (SpeechController.state === 'speaking') {
        SpeechController.pause();
        UI.setPlaybackState('paused');
        UI.setStatus('Paused.', 'paused');
        WaveformVisualizer.stop();
      } else if (SpeechController.state === 'paused') {
        SpeechController.resume();
        UI.setPlaybackState('speaking');
        UI.setStatus('Speaking…', 'speaking');
        WaveformVisualizer.start();
      }
    });

    stopBtn.addEventListener('click', () => {
      SpeechController.stop();
      UI.setPlaybackState('idle');
      UI.setStatus('Stopped.');
      WaveformVisualizer.stop();
      setTimeout(() => UI.setStatus('Ready'), 1500);
    });
  }

  function bindTheme() {
    const root = document.documentElement;
    const saved = localStorage.getItem('ali-tts-theme');
    if (saved) root.dataset.theme = saved;

    UI.el.themeToggle.addEventListener('click', () => {
      root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('ali-tts-theme', root.dataset.theme);
    });
  }

  function bindKeyboard() {
    document.addEventListener('keydown', e => {
      const inText = document.activeElement === UI.el.textInput;

      // Space — Play/Pause (not when typing)
      if (e.code === 'Space' && !inText) {
        e.preventDefault();
        const st = SpeechController.state;
        if (st === 'idle')                   UI.el.speakBtn.click();
        else if (st === 'speaking' || st === 'paused') UI.el.pauseBtn.click();
      }
      // Escape — Stop
      if (e.code === 'Escape') UI.el.stopBtn.click();
      // T — Toggle theme (not when typing)
      if (e.code === 'KeyT' && !inText) UI.el.themeToggle.click();
      // Ctrl+Shift+C — Copy
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyC') { e.preventDefault(); UI.el.copyBtn.click(); }
      // Ctrl+Shift+X — Clear
      if (e.ctrlKey && e.shiftKey && e.code === 'KeyX') { e.preventDefault(); UI.el.clearBtn.click(); }
    });
  }

  function init() {
    if (!checkAPI()) return;

    BackgroundCanvas.init(UI.el.bgCanvas);
    WaveformVisualizer.init(UI.el.waveformBars);

    initVoices();
    bindTextInput();
    bindCopy();
    bindClear();
    bindVoiceSelect();
    bindLangFilter();
    bindSliders();
    bindPlayback();
    bindTheme();
    bindKeyboard();

    UI.setPlaybackState('idle');
  }

  return { init };
})();

/* ── Bootstrap ── */
document.addEventListener('DOMContentLoaded', App.init);
