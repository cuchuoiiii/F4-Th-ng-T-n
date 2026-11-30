/* Âm thanh tổng hợp bằng Web Audio API — không cần file nhạc.
   window.AU: init(), toggle(), music(on), sfx: whoosh, click, thud, boom, rise, chime, beep, jet(on), wind(on), rustle */
(() => {
  'use strict';
  let ac = null, master, sfxBus, musicBus, reverb, noiseBuf;
  let enabled = true;
  let lastClick = 0;
  const MOBILE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
    || (navigator.maxTouchPoints > 1 && matchMedia('(hover: none)').matches);

  function poke() {
    if (ac?.state === 'suspended') ac.resume().catch(() => {});
  }
  function whenRunning(fn) {
    if (!ac) return;
    if (ac.state === 'running') { fn(); return; }
    ac.resume().then(fn).catch(() => {});
  }

  function makeImpulse(sec = 2.6, decay = 2.2) {
    const len = ac.sampleRate * sec; const buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay; }
    return buf;
  }
  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC();
    master = ac.createGain(); master.gain.value = enabled ? (MOBILE ? 1 : 0.9) : 0;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ac.destination);
    reverb = ac.createConvolver(); reverb.buffer = makeImpulse();
    const revGain = ac.createGain(); revGain.gain.value = 0.35; reverb.connect(revGain); revGain.connect(master);
    sfxBus = ac.createGain(); sfxBus.gain.value = 0.7; sfxBus.connect(master); sfxBus.connect(reverb);
    musicBus = ac.createGain(); musicBus.gain.value = 0; musicBus.connect(master); musicBus.connect(reverb);
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // iOS/Safari: ngữ cảnh mới thường ở trạng thái suspended — phải resume trong cử chỉ người dùng
    if (ac.state === 'suspended') ac.resume().catch(() => {});
  }
  const ok = () => { poke(); return ac && enabled; };
  const t = () => ac.currentTime;
  function noise(loop = false) { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = loop; return s; }
  function env(g, a, peak, hold, rel) {
    const n = t(); g.gain.cancelScheduledValues(n); g.gain.setValueAtTime(0.0001, n);
    g.gain.exponentialRampToValueAtTime(peak, n + a); g.gain.setValueAtTime(peak, n + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, n + a + hold + rel);
  }

  const sfx = {
    whoosh(dur = 0.7, vol = 0.5) {
      if (!ok()) return; const s = noise(); const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(300, t()); f.frequency.exponentialRampToValueAtTime(4000, t() + dur * 0.6); f.frequency.exponentialRampToValueAtTime(600, t() + dur);
      const g = ac.createGain(); env(g, dur * 0.4, vol, 0, dur * 0.6);
      s.connect(f); f.connect(g); g.connect(sfxBus); s.start(); s.stop(t() + dur + 0.1);
    },
    click(vol = 0.12) {
      poke(); if (!ok()) return; const now = performance.now(); if (now - lastClick < 28) return; lastClick = now;
      const s = noise(); const f = ac.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800 + Math.random() * 1500;
      const g = ac.createGain(); env(g, 0.001, vol, 0, 0.03);
      s.connect(f); f.connect(g); g.connect(sfxBus); s.start(); s.stop(t() + 0.05);
    },
    thud(vol = 0.9) {
      if (!ok()) return; const o = ac.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(140, t()); o.frequency.exponentialRampToValueAtTime(38, t() + 0.35);
      const g = ac.createGain(); env(g, 0.005, vol, 0.02, 0.4); o.connect(g); g.connect(sfxBus); o.start(); o.stop(t() + 0.5);
      const s = noise(); const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      const g2 = ac.createGain(); env(g2, 0.002, vol * 0.5, 0, 0.12); s.connect(f); f.connect(g2); g2.connect(sfxBus); s.start(); s.stop(t() + 0.2);
    },
    boom(vol = 0.45) {
      if (!ok()) return; const s = noise(); const f = ac.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(1200, t()); f.frequency.exponentialRampToValueAtTime(120, t() + 1);
      const g = ac.createGain(); env(g, 0.005, vol, 0, 1.1); s.connect(f); f.connect(g); g.connect(sfxBus); s.start(); s.stop(t() + 1.3);
      // lách tách
      for (let i = 0; i < 14; i++) setTimeout(() => sfx.click(0.05 + Math.random() * 0.06), 250 + Math.random() * 900);
    },
    rise(dur = 1.4, vol = 0.35) {
      if (!ok()) return; const o = ac.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(90, t()); o.frequency.exponentialRampToValueAtTime(1400, t() + dur);
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(300, t()); f.frequency.exponentialRampToValueAtTime(5000, t() + dur);
      const g = ac.createGain(); env(g, dur * 0.85, vol, 0, dur * 0.2);
      o.connect(f); f.connect(g); g.connect(sfxBus); o.start(); o.stop(t() + dur + 0.3);
      sfx.whoosh(dur, vol * 0.8);
    },
    chime(freq = 880, vol = 0.18, dur = 2.2) {
      if (!ok()) return;
      [1, 2.01, 3.02].forEach((m, i) => {
        const o = ac.createOscillator(); o.type = i ? 'sine' : 'triangle'; o.frequency.value = freq * m;
        const g = ac.createGain(); env(g, 0.004, vol / (i + 1), 0, dur / (i + 1)); o.connect(g); g.connect(sfxBus); o.start(); o.stop(t() + dur + 0.1);
      });
    },
    chord(root = 440) { [1, 1.26, 1.5, 2].forEach((m, i) => setTimeout(() => sfx.chime(root * m, 0.14), i * 90)); },
    beep(freq = 880, vol = 0.25) {
      poke(); if (!ok()) return; const o = ac.createOscillator(); o.type = 'square'; o.frequency.value = freq;
      if (MOBILE) vol *= 1.35;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2400;
      const g = ac.createGain(); env(g, 0.005, vol, 0.12, 0.25); o.connect(f); f.connect(g); g.connect(sfxBus); o.start(); o.stop(t() + 0.5);
    },
    rustle() {
      if (!ok()) return;
      for (let i = 0; i < 5; i++) setTimeout(() => {
        const s = noise(); const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2500 + Math.random() * 2500; f.Q.value = 0.8;
        const g = ac.createGain(); env(g, 0.01, 0.12, 0.02, 0.12); s.connect(f); f.connect(g); g.connect(sfxBus); s.start(); s.stop(t() + 0.2);
      }, i * 70);
    },
  };

  // Âm nền liên tục: động cơ phản lực, gió tuyết
  const loops = {};
  function loopNoise(name, on, build, vol, fadeIn = 1.5) {
    if (!ac) return;
    if (on && !loops[name]) {
      const s = noise(true); const g = ac.createGain(); g.gain.value = 0.0001;
      const out = build(s); out.connect(g); g.connect(sfxBus); s.start();
      g.gain.exponentialRampToValueAtTime(vol, t() + fadeIn);
      loops[name] = { s, g };
    } else if (!on && loops[name]) {
      const { s, g } = loops[name]; delete loops[name];
      g.gain.cancelScheduledValues(t()); g.gain.setValueAtTime(Math.max(g.gain.value, 0.0001), t());
      g.gain.exponentialRampToValueAtTime(0.0001, t() + 1.2); s.stop(t() + 1.3);
    }
  }
  sfx.jet = (on) => loopNoise('jet', on, (s) => {
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520;
    const f2 = ac.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 180; f2.gain.value = 10;
    s.connect(f); f.connect(f2); return f2;
  }, 0.32, 2.5);
  sfx.wind = (on) => loopNoise('wind', on, (s) => {
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 600; f.Q.value = 0.7;
    const lfo = ac.createOscillator(); lfo.frequency.value = 0.15; const lg = ac.createGain(); lg.gain.value = 350;
    lfo.connect(lg); lg.connect(f.frequency); lfo.start();
    s.connect(f); return f;
  }, 0.22, 2);

  // Nhạc nền ambient: Am – F – C – G, pad + arpeggio chuông
  const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 55, 64], [55, 59, 62]];
  const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
  let musicTimer = null, step = 0, nextTime = 0, intensity = 0.6;
  function padNote(freq, when, dur) {
    [-6, 6].forEach((det) => {
      const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.value = freq; o.detune.value = det;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; f.Q.value = 0.5;
      const g = ac.createGain(); g.gain.setValueAtTime(0.0001, when);
      const pad = 0.035 * (MOBILE ? 1.65 : 1);
      g.gain.exponentialRampToValueAtTime(pad, when + 1.2); g.gain.setValueAtTime(pad, when + dur - 1);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.6);
      o.connect(f); f.connect(g); g.connect(musicBus); o.start(when); o.stop(when + dur + 0.8);
    });
  }
  function pluck(freq, when, vol) {
    const o = ac.createOscillator(); o.type = 'triangle'; o.frequency.value = freq;
    const g = ac.createGain(); g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, when + 1.6);
    o.connect(g); g.connect(musicBus); o.start(when); o.stop(when + 1.7);
  }
  const BAR = 4.0; const EIGHTH = BAR / 8;
  function schedule() {
    while (nextTime < t() + 0.6) {
      const bar = Math.floor(step / 8) % 4; const ch = CHORDS[bar]; const i8 = step % 8;
      if (i8 === 0) { ch.forEach((n) => padNote(mtof(n), nextTime, BAR)); padNote(mtof(ch[0] - 12), nextTime, BAR); }
      const pattern = [0, 1, 2, 1, 2, 1, 0, 2];
      if (Math.random() < 0.55 + intensity * 0.4) pluck(mtof(ch[pattern[i8]] + 24), nextTime, 0.035 + intensity * 0.04);
      nextTime += EIGHTH; step++;
    }
  }
  function music(on) {
    if (!ac) return;
    const startMusic = () => {
      nextTime = t() + 0.08; step = 0; schedule(); musicTimer = setInterval(schedule, 200);
      const peak = MOBILE ? 1.25 : 1;
      const fade = MOBILE ? 1.2 : 4;
      musicBus.gain.cancelScheduledValues(t()); musicBus.gain.setValueAtTime(0.0001, t());
      musicBus.gain.exponentialRampToValueAtTime(peak, t() + fade);
    };
    if (on && !musicTimer) whenRunning(startMusic);
    else if (!on && musicTimer) {
      clearInterval(musicTimer); musicTimer = null;
      musicBus.gain.cancelScheduledValues(t()); musicBus.gain.setValueAtTime(Math.max(musicBus.gain.value, 0.0001), t()); musicBus.gain.exponentialRampToValueAtTime(0.0001, t() + 1.5);
    }
  }
  /** Hạ nhẹ nhạc synth khi MP3 chạy (điện thoại: không tắt hẳn — MP3 có thể im khi gạt im lặng) */
  function underMp3(on) {
    if (!ac) return;
    if (on) {
      setIntensity(MOBILE ? 0.42 : 0.5);
      if (!MOBILE && musicTimer) music(false);
      else if (MOBILE && !musicTimer) music(true);
      else if (MOBILE && musicTimer) {
        const peak = 0.38;
        musicBus.gain.cancelScheduledValues(t());
        musicBus.gain.exponentialRampToValueAtTime(peak, t() + 1.2);
      }
    } else {
      setIntensity(0.6);
      if (musicTimer) {
        const peak = MOBILE ? 1.25 : 1;
        musicBus.gain.cancelScheduledValues(t());
        musicBus.gain.exponentialRampToValueAtTime(peak, t() + 0.8);
      } else music(true);
    }
  }

  /** Mở phiên âm thanh (gọi trong cử chỉ chạm / click) — iOS cần tiếng ngắn để “kích” loa */
  function unlock() {
    init(); poke();
    whenRunning(() => sfx.beep(523, MOBILE ? 0.12 : 0.06));
  }

  window.AU = {
    init, music, unlock, underMp3, ...sfx,
    setIntensity(v) { intensity = v; },
    get enabled() { return enabled; },
    toggle() {
      enabled = !enabled;
      if (ac) { master.gain.cancelScheduledValues(t()); master.gain.setTargetAtTime(enabled ? 0.9 : 0, t(), 0.1); }
      return enabled;
    },
  };
})();
