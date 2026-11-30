/* Trải nghiệm kể chuyện từng màn – chia tay Quỳnh Trang, F4 Thường Tín. */
(() => {
  'use strict';

  /* ================= Tiện ích ================= */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasGsap = !!window.gsap;
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* bỏ qua */ } },
  };
  const isoDate = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const fmtDate = (iso) => { if (!iso) return '--'; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
  const upper = (s) => s.toLocaleUpperCase('vi');

  /* ================= Cấu hình ================= */
  const now0 = new Date();
  const nextYear = new Date(now0); nextYear.setFullYear(now0.getFullYear() + 1);
  const cfg = Object.assign({ friend: 'Quỳnh Trang', me: 'F4 Thường Tín', depart: isoDate(now0), ret: isoDate(nextYear) }, store.get('cfg', {}));
  const qs = new URLSearchParams(location.search);
  if (qs.get('ten')) cfg.friend = qs.get('ten');
  if (qs.get('tu')) cfg.me = qs.get('tu');
  if (qs.get('di')) cfg.depart = qs.get('di');
  if (qs.get('ve')) cfg.ret = qs.get('ve');

  function bind() {
    $$('[data-bind="friend"]').forEach((e) => { e.textContent = cfg.friend; });
    $$('[data-bind="friendUpper"]').forEach((e) => { e.textContent = upper(cfg.friend); });
    $$('[data-bind="depart"]').forEach((e) => { e.textContent = fmtDate(cfg.depart); });
    $$('[data-bind="ret"]').forEach((e) => { e.textContent = fmtDate(cfg.ret); });
    document.title = `Hẹn ngày về, ${cfg.friend}!`;
  }

  /* ================= Ảnh (dùng chung với trang kỷ niệm) ================= */
  const db = (() => {
    let p;
    const open = () => p || (p = new Promise((res, rej) => {
      const r = indexedDB.open('chiaTayBan', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id', autoIncrement: true });
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    const tx = async (mode, fn) => {
      const d = await open();
      return new Promise((res, rej) => {
        const t = d.transaction('photos', mode); const req = fn(t.objectStore('photos'));
        t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error);
      });
    };
    return { all: () => tx('readonly', (s) => s.getAll()), add: (r) => tx('readwrite', (s) => s.add(r)) };
  })();
  let photos = [];
  async function loadPhotos() {
    const preset = (window.PRESET_PHOTOS || []).map((x) => (typeof x === 'string' ? { src: x, caption: '' } : { src: x.src, caption: x.caption || '' }));
    let saved = [];
    try { saved = (await db.all()).map((r) => ({ src: URL.createObjectURL(r.blob), caption: r.caption || '' })); } catch { /* không có IndexedDB */ }
    photos = [...preset, ...saved];
  }
  function shrink(file, max = 1600) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        c.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/jpeg', 0.88);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('decode')); };
      img.src = url;
    });
  }

  /* =====================================================================
     BỘ HIỆU ỨNG CANVAS: sao/xuyên không gian, chữ hạt, tuyết, pháo hoa,
     pháo giấy, đốm sáng
     ===================================================================== */
  const cv = $('#fx'); const ctx = cv.getContext('2d');
  const DPR = Math.min(2, window.devicePixelRatio || 1);
  let W = 0, H = 0;
  function resize() {
    W = innerWidth; H = innerHeight;
    cv.width = W * DPR; cv.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resize(); addEventListener('resize', resize);
  const ptr = { x: -9999, y: -9999, down: false };
  addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; }, { passive: true });
  addEventListener('pointerdown', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.down = true; }, { passive: true });
  addEventListener('pointerup', () => { ptr.down = false; setTimeout(() => { if (!ptr.down && matchMedia('(hover: none)').matches) { ptr.x = ptr.y = -9999; } }, 300); });

  const FX = { fade: 0.35, tickers: new Set() };

  // --- Sao bay (xuyên không gian khi speed lớn)
  FX.stars = { speed: 0.4, list: [] };
  for (let i = 0; i < 520; i++) FX.stars.list.push({ x: rand(-1, 1), y: rand(-1, 1), z: rand(0.05, 1), pz: 0 });
  function drawStars(dt) {
    const s = FX.stars; const cx = W / 2; const cy = H / 2; const f = Math.max(W, H) * 0.5;
    ctx.lineCap = 'round';
    for (const st of s.list) {
      st.pz = st.z;
      st.z -= s.speed * 0.0016 * dt;
      if (st.z <= 0.02) { st.x = rand(-1, 1); st.y = rand(-1, 1); st.z = 1; st.pz = 1; continue; }
      const sx = cx + (st.x / st.z) * f; const sy = cy + (st.y / st.z) * f;
      if (sx < -50 || sx > W + 50 || sy < -50 || sy > H + 50) { st.z = 1; st.pz = 1; continue; }
      const px = cx + (st.x / st.pz) * f; const py = cy + (st.y / st.pz) * f;
      const a = clamp(1 - st.z, 0, 1);
      const w = (1 - st.z) * 2.2 + 0.3;
      ctx.strokeStyle = s.speed > 6 ? `rgba(${180 + a * 75},${200 + a * 55},255,${a})` : `rgba(255,255,255,${a})`;
      ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(sx + 0.1, sy + 0.1); ctx.stroke();
    }
  }

  // --- Chữ ghép từ hạt sáng
  const TXT_COLORS = ['#ffd36b', '#fff3c4', '#ffffff', '#ff9f4a'];
  FX.text = { parts: [] };
  async function textTargets(lines, { y, maxH }) {
    try { await Promise.race([document.fonts.load('900 100px "Be Vietnam Pro"'), sleep(1500)]); } catch { /* font dự phòng */ }
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    let size = Math.min(maxH / (lines.length * 1.05), 220);
    const fontOf = (s) => `900 ${s}px "Be Vietnam Pro", system-ui, sans-serif`;
    g.font = fontOf(size);
    const widest = Math.max(...lines.map((l) => g.measureText(l).width));
    if (widest > W * 0.9) size *= (W * 0.9) / widest;
    g.font = fontOf(size); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
    const lh = size * 1.08; const top = y - ((lines.length - 1) * lh) / 2;
    lines.forEach((l, i) => g.fillText(l, W / 2, top + i * lh));
    const data = g.getImageData(0, 0, W, H).data;
    const gap = W < 600 ? 3 : 4;
    const pts = [];
    for (let yy = 0; yy < H; yy += gap) for (let xx = 0; xx < W; xx += gap) if (data[(yy * W + xx) * 4 + 3] > 140) pts.push({ x: xx, y: yy });
    // giới hạn số hạt cho máy yếu
    const MAX = W < 600 ? 1800 : 3200;
    while (pts.length > MAX) pts.splice(Math.floor(Math.random() * pts.length), 1);
    return pts;
  }
  async function formText(lines, opts = {}) {
    const pts = await textTargets(lines, { y: opts.y ?? H * 0.42, maxH: opts.maxH ?? H * 0.3 });
    const P = FX.text.parts;
    pts.sort(() => Math.random() - 0.5);
    for (let i = 0; i < pts.length; i++) {
      let p = P[i];
      if (!p) {
        const a = rand(0, Math.PI * 2); const r = rand(0, 40);
        p = { x: W / 2 + Math.cos(a) * r, y: (opts.y ?? H * 0.42) + Math.sin(a) * r, vx: Math.cos(a) * rand(5, 30), vy: Math.sin(a) * rand(5, 30), c: Math.floor(Math.random() * 4), s: rand(1.2, 2.4), life: 1 };
        P.push(p);
      }
      p.tx = pts[i].x; p.ty = pts[i].y; p.free = false; p.life = 1;
    }
    for (let i = pts.length; i < P.length; i++) { P[i].free = true; P[i].vx += rand(-8, 8); P[i].vy += rand(-8, 8); }
  }
  function explodeText(power = 18) {
    for (const p of FX.text.parts) {
      p.free = true;
      const a = Math.atan2(p.y - H / 2, p.x - W / 2) + rand(-0.6, 0.6);
      p.vx = Math.cos(a) * rand(2, power); p.vy = Math.sin(a) * rand(2, power);
    }
  }
  function drawText(dt) {
    const P = FX.text.parts; if (!P.length) return;
    const k = dt / 16.7; const R = ptr.down ? 140 : 90;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      if (p.free) {
        p.vy += 0.05 * k; p.life -= 0.012 * k;
        if (p.life <= 0) { P.splice(i, 1); continue; }
      } else {
        p.vx += (p.tx - p.x) * 0.045 * k; p.vy += (p.ty - p.y) * 0.045 * k;
        const dx = p.x - ptr.x; const dy = p.y - ptr.y; const d2 = dx * dx + dy * dy;
        if (d2 < R * R) { const d = Math.sqrt(d2) || 1; const f = ((R - d) / R) * 9 * k; p.vx += (dx / d) * f; p.vy += (dy / d) * f; }
      }
      p.vx *= p.free ? 0.985 : 0.84; p.vy *= p.free ? 0.985 : 0.84;
      p.x += p.vx * k; p.y += p.vy * k;
    }
    for (let c = 0; c < 4; c++) {
      ctx.fillStyle = TXT_COLORS[c];
      for (const p of P) {
        if (p.c !== c) continue;
        ctx.globalAlpha = p.life * (0.75 + Math.random() * 0.25);
        ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
      }
    }
    ctx.globalAlpha = 1;
  }

  // --- Tuyết
  FX.snow = { rate: 0, list: [] };
  function drawSnow(dt) {
    const s = FX.snow; const k = dt / 16.7; const want = Math.floor(s.rate * (W < 600 ? 90 : 160));
    while (s.list.length < want) s.list.push({ x: rand(0, W), y: rand(-H, 0), r: rand(0.8, 3.6), v: rand(0.6, 2), d: rand(0, 6.28) });
    if (s.list.length > want) s.list.splice(0, Math.min(4, s.list.length - want));
    ctx.fillStyle = '#fff';
    for (const f of s.list) {
      f.y += f.v * k * (0.6 + f.r / 3); f.d += 0.02 * k; f.x += Math.sin(f.d) * 0.7 * k + 0.3 * k;
      if (f.y > H + 5) { f.y = -5; f.x = rand(0, W); }
      if (f.x > W + 5) f.x = -5;
      ctx.globalAlpha = 0.5 + f.r / 8;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function snowBurst(x, y, n = 60) {
    for (let i = 0; i < n; i++) FX.sparks.push({ x, y, vx: rand(-4, 4), vy: rand(-5, 1), life: 1, c: '#e8f4ff', g: 0.06, s: rand(1, 3) });
  }

  // --- Pháo hoa + tia lửa
  FX.sparks = []; FX.rockets = []; FX.autoFw = false; let lastAuto = 0;
  const FW_COLORS = ['#ffd36b', '#ff5a6a', '#7ad7ff', '#b78bff', '#7dffb5', '#ffffff', '#ff9ad5'];
  function launch(tx, ty) {
    FX.rockets.push({ x: tx + rand(-30, 30), y: H + 10, tx, ty, c: FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)] });
  }
  function burst(x, y, c, shape) {
    const n = W < 600 ? 70 : 110;
    const heart = shape === 'heart' || (shape !== 'ring' && Math.random() < 0.18);
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      let vx, vy;
      if (heart) {
        vx = 16 * Math.sin(t) ** 3 * 0.32; vy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 0.32;
      } else { const sp = rand(2, 7); vx = Math.cos(t) * sp; vy = Math.sin(t) * sp; }
      FX.sparks.push({ x, y, vx, vy, life: 1, c: Math.random() < 0.15 ? '#fff' : c, g: 0.045, s: rand(1.4, 2.6), tw: Math.random() < 0.3 });
    }
  }
  function drawFireworks(dt, t) {
    const k = dt / 16.7;
    if (FX.autoFw && t - lastAuto > 650) { lastAuto = t; launch(rand(W * 0.12, W * 0.88), rand(H * 0.1, H * 0.45)); }
    for (let i = FX.rockets.length - 1; i >= 0; i--) {
      const r = FX.rockets[i];
      r.x += (r.tx - r.x) * 0.04 * k; r.y += (r.ty - r.y) * 0.06 * k - 2 * k;
      ctx.fillStyle = r.c; ctx.beginPath(); ctx.arc(r.x, r.y, 2.2, 0, 6.283); ctx.fill();
      FX.sparks.push({ x: r.x, y: r.y, vx: rand(-0.4, 0.4), vy: rand(0.5, 1.5), life: 0.5, c: '#ffcf8a', g: 0, s: 1.4 });
      if (r.y <= r.ty + 6) { burst(r.x, r.y, r.c); FX.rockets.splice(i, 1); }
    }
    for (let i = FX.sparks.length - 1; i >= 0; i--) {
      const p = FX.sparks[i];
      p.vx *= 0.975; p.vy = p.vy * 0.975 + p.g * k; p.x += p.vx * k; p.y += p.vy * k; p.life -= 0.011 * k;
      if (p.life <= 0) { FX.sparks.splice(i, 1); continue; }
      ctx.globalAlpha = p.tw ? p.life * (Math.random() < 0.5 ? 1 : 0.2) : p.life;
      ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 6.283); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // --- Pháo giấy
  FX.confetti = [];
  function confetti(x, y, n = 140) {
    const cols = ['#ffd36b', '#ff5a6a', '#7ad7ff', '#7dffb5', '#ffffff', '#b78bff'];
    for (let i = 0; i < n; i++) {
      const a = rand(-Math.PI, 0); const sp = rand(4, 14);
      FX.confetti.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: rand(0, 6.28), vr: rand(-0.3, 0.3), w: rand(5, 10), h: rand(3, 6), c: cols[i % cols.length], life: 1 });
    }
  }
  function drawConfetti(dt) {
    const k = dt / 16.7;
    for (let i = FX.confetti.length - 1; i >= 0; i--) {
      const p = FX.confetti[i];
      p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.22 * k; p.x += p.vx * k; p.y += p.vy * k; p.r += p.vr * k; p.life -= 0.004 * k;
      if (p.y > H + 20 || p.life <= 0) { FX.confetti.splice(i, 1); continue; }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.scale(1, Math.cos(p.r * 2));
      ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
    }
  }

  // --- Đốm sáng bokeh
  FX.bokeh = { on: false, list: [] };
  const bokehSprite = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,220,150,.9)'); gr.addColorStop(0.5, 'rgba(255,170,120,.35)'); gr.addColorStop(1, 'rgba(255,150,120,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c;
  })();
  function drawBokeh(dt) {
    const b = FX.bokeh; const k = dt / 16.7;
    if (b.on && b.list.length < 26) b.list.push({ x: rand(0, W), y: b.list.length < 18 ? rand(0, H) : H + 40, r: rand(8, 38), v: rand(0.3, 1.1), a: 0 });
    for (let i = b.list.length - 1; i >= 0; i--) {
      const p = b.list[i];
      p.y -= p.v * k; p.x += Math.sin(p.y / 60) * 0.3 * k;
      p.a = b.on ? Math.min(0.22, p.a + 0.004 * k) : p.a - 0.01 * k;
      if (p.y < -60 || p.a <= 0) { b.list.splice(i, 1); continue; }
      ctx.globalAlpha = p.a; ctx.drawImage(bokehSprite, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
    ctx.globalAlpha = 1;
  }

  // --- Vòng lặp chính
  let lastT = performance.now();
  function loop(t) {
    const dt = Math.min(50, t - lastT); lastT = t;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = `rgba(0,0,0,${FX.fade})`; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    drawStars(dt);
    drawBokeh(dt);
    drawText(dt);
    drawFireworks(dt, t);
    ctx.globalCompositeOperation = 'source-over';
    drawSnow(dt);
    drawConfetti(dt);
    FX.tickers.forEach((fn) => fn(dt, t));
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  const tween = (obj, props) => (hasGsap ? gsap.to(obj, props) : Object.assign(obj, props));
  function shakeStage() { const s = $('#stage'); s.classList.remove('shake'); void s.offsetWidth; s.classList.add('shake'); if (navigator.vibrate) navigator.vibrate(60); }

  /* ================= Chữ lật kiểu bảng điện ================= */
  const CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZĐ0123456789';
  function flapTo(el, text, { step = 45, spin = 6, stagger = 1 } = {}) {
    el.innerHTML = '';
    [...upper(text)].forEach((ch, i) => {
      const c = document.createElement('span'); c.className = ch === ' ' ? 'c sp' : 'c';
      el.appendChild(c);
      if (ch === ' ') return;
      let n = reduce ? 0 : spin + i * stagger;
      const tick = () => {
        c.classList.remove('flip'); void c.offsetWidth; c.classList.add('flip');
        c.textContent = n <= 0 ? ch : CHARSET[Math.floor(Math.random() * CHARSET.length)];
        if (n-- > 0) setTimeout(tick, step);
      };
      tick();
    });
  }

  /* =====================================================================
     ĐIỀU KHIỂN MÀN
     ===================================================================== */
  const sceneEls = $$('.scene');
  const nav = $('.nav'); const btnNext = $('#btnNext'); const btnBack = $('#btnBack');
  let cur = -1; let busy = false; let token = 0; let readyTimer;
  const S = {};
  const progress = $('#progress');
  sceneEls.forEach(() => progress.appendChild(document.createElement('i')));

  function setReady(on) {
    clearTimeout(readyTimer);
    const id = sceneEls[cur]?.dataset.id;
    const noNext = id === 'boot' || id === 'finale';
    nav.classList.toggle('hide-next', !on || noNext);
    nav.classList.toggle('hide-back', cur <= 1);
  }
  function readyIn(ms) { const my = token; readyTimer = setTimeout(() => { if (my === token) setReady(true); }, ms); }

  function go(i) {
    if (busy || i === cur || i < 0 || i >= sceneEls.length) return;
    busy = true; token++;
    const prev = sceneEls[cur]; const next = sceneEls[i]; const prevId = prev?.dataset.id;
    setReady(false);
    const swap = () => {
      if (prev) { S[prevId]?.leave?.(); prev.classList.remove('active'); }
      cur = i;
      next.classList.add('active');
      $$('i', progress).forEach((el, k) => { el.className = k < i ? 'done' : k === i ? 'now' : ''; });
      setReady(false);
      S[next.dataset.id]?.enter?.(token);
    };
    if (!prev || !hasGsap) { swap(); busy = false; return; }
    const wipe = $('#wipe');
    gsap.timeline({ onComplete: () => { busy = false; } })
      .fromTo(wipe, { clipPath: 'circle(0% at 50% 100%)' }, { clipPath: 'circle(150% at 50% 100%)', duration: 0.55, ease: 'power3.in' })
      .add(swap)
      .fromTo(next, { scale: 1.08, filter: 'blur(10px)' }, { scale: 1, filter: 'blur(0px)', duration: 0.9, ease: 'expo.out', clearProps: 'transform,filter' }, '+=0.02')
      .to(wipe, { clipPath: 'circle(0% at 50% 0%)', duration: 0.6, ease: 'power3.out' }, '<');
  }
  const goNext = () => go(cur + 1);
  const goBack = () => go(cur - 1);
  btnNext.addEventListener('click', goNext);
  btnBack.addEventListener('click', goBack);
  addEventListener('keydown', (e) => {
    if (!$('#settings').hidden) return;
    if ((e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') && !nav.classList.contains('hide-next')) { e.preventDefault(); goNext(); }
    if (e.key === 'ArrowLeft' && cur > 1) goBack();
  });
  // vuốt trái/phải để chuyển màn (trừ khi đang xoay vòng ảnh)
  let sx = 0, sy = 0, sOk = false;
  addEventListener('touchstart', (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; sOk = !e.target.closest('.carousel, .e-paper, .modal, .zoom'); }, { passive: true });
  addEventListener('touchend', (e) => {
    if (!sOk) return;
    const t = e.changedTouches[0]; const dx = t.clientX - sx; const dy = t.clientY - sy;
    if (Math.abs(dx) > 70 && Math.abs(dy) < 60) {
      if (dx < 0 && !nav.classList.contains('hide-next')) goNext();
      if (dx > 0 && cur > 1) goBack();
    }
  }, { passive: true });

  /* ================= 1. Khởi động ================= */
  S.boot = {
    async enter(tk) {
      FX.stars.speed = 0.3; FX.fade = 0.35;
      const box = $('#termLines'); box.innerHTML = '';
      const btn = $('#btnStart'); btn.hidden = true;
      const fill = $('#loadFill'); const pct = $('#loadPct');
      const lines = [
        ['> Khởi động hệ thống F4 AIRLINES…', ''],
        ['> Kết nối trạm Thường Tín ........ OK', 'ok'],
        [`> Hành khách: ${upper(cfg.friend)}`, ''],
        ['> Hành trình: HAN ✈ SVO · 6.700 km', ''],
        ['> Nạp kỷ niệm của F4 ............. OK', 'ok'],
        ['> CẢNH BÁO: độ nhớ nhau vượt ngưỡng!', 'warn'],
        ['> Sẵn sàng cất cánh.', 'ok'],
      ];
      for (let i = 0; i < lines.length; i++) {
        const p = document.createElement('p'); p.className = lines[i][1]; box.appendChild(p);
        for (const ch of lines[i][0]) { if (tk !== token) return; p.textContent += ch; await sleep(reduce ? 0 : 16); }
        const v = Math.round(((i + 1) / lines.length) * 100);
        fill.style.transition = 'width .35s'; fill.style.width = `${v}%`; pct.textContent = `${v}%`;
        await sleep(140);
      }
      if (tk !== token) return;
      btn.hidden = false;
      if (hasGsap) gsap.from(btn, { scale: 0.3, opacity: 0, duration: 0.9, ease: 'elastic.out(1, .5)' });
    },
  };
  $('#btnStart').addEventListener('click', () => {
    const m = $('#music'); if (m && m.readyState > 0) m.play().then(() => { $('#btnMusic').textContent = '🔊'; }).catch(() => {});
    goNext();
  });

  /* ================= 2. Xuyên không gian ================= */
  let introTl;
  $$('#introLines .ln, #introBig').forEach((ln) => {
    ln.innerHTML = ln.innerHTML.split(/(<br>)/).map((part) => (part === '<br>' ? part : part.split(' ').map((w) => `<span class="w">${w} </span>`).join(''))).join('');
  });
  S.intro = {
    enter() {
      FX.fade = 0.3;
      if (!hasGsap) { FX.stars.speed = 3; $('#introBig').style.opacity = 1; readyIn(500); return; }
      gsap.set('#introLines', { opacity: 1, y: 0, filter: 'none' });
      gsap.set('#introBig', { opacity: 0 });
      introTl = gsap.timeline();
      introTl.to(FX.stars, { speed: 9, duration: 1.6, ease: 'power2.out' }, 0);
      $$('#introLines .ln').forEach((ln, i) => {
        introTl.fromTo($$('.w', ln), { opacity: 0, y: 30, rotateX: -80, filter: 'blur(12px)' },
          { opacity: 1, y: 0, rotateX: 0, filter: 'blur(0px)', duration: 0.9, stagger: 0.08, ease: 'power3.out' }, 0.4 + i * 1.2);
      });
      introTl.to('#introLines', { opacity: 0, y: -40, filter: 'blur(14px)', duration: 0.8, ease: 'power2.in' }, 5.2)
        .to(FX.stars, { speed: 70, duration: 1.4, ease: 'power3.in' }, 5.2)
        .to(FX, { fade: 0.08, duration: 1.2 }, 5.2)
        .add(() => { $('#wipe').style.background = '#fff'; }, 6.5)
        .fromTo('#wipe', { clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(150% at 50% 50%)', duration: 0.25, ease: 'power2.in' }, 6.5)
        .to(FX.stars, { speed: 2.5, duration: 0.1 }, 6.75)
        .to(FX, { fade: 0.3, duration: 0.1 }, 6.75)
        .to('#wipe', { opacity: 0, duration: 0.8 }, 6.8)
        .add(() => { const w = $('#wipe'); w.style.background = ''; gsap.set(w, { clipPath: 'circle(0% at 50% 50%)', opacity: 1 }); }, 7.7)
        .set('#introBig', { opacity: 1 }, 6.8)
        .fromTo('#introBig .w', { opacity: 0, scale: 2.4, filter: 'blur(16px)' }, { opacity: 1, scale: 1, filter: 'blur(0px)', duration: 1, stagger: 0.09, ease: 'expo.out' }, 6.8)
        .add(() => setReady(true), 7.8);
    },
    leave() { introTl?.kill(); FX.fade = 0.35; tween(FX.stars, { speed: 0.6, duration: 1 }); window.gsap?.set('#wipe', { clipPath: 'circle(0% at 50% 50%)', opacity: 1, background: '' }); },
  };

  /* ================= 3. Tên từ hạt sáng ================= */
  S.name = {
    async enter(tk) {
      FX.stars.speed = 0.5;
      const small = W < 600;
      if (hasGsap) gsap.set(['#nameKicker', '#nameSub', '#nameHint'], { opacity: 0, y: 20 });
      const nm = upper(cfg.friend).trim();
      const nameLines = small && nm.includes(' ') ? nm.split(/\s+/) : [nm];
      await formText(nameLines, { y: H * (small ? 0.42 : 0.44), maxH: small ? H * 0.12 * nameLines.length + H * 0.08 : H * 0.3 });
      if (tk !== token || !hasGsap) { readyIn(800); return; }
      gsap.timeline()
        .fromTo('#shock', { scale: 0, opacity: 1 }, { scale: 60, opacity: 0, duration: 1.4, ease: 'expo.out' }, 0.7)
        .add(shakeStage, 0.7)
        .add(() => burst(W / 2, H * 0.44, '#ffd36b', 'ring'), 0.7)
        .to('#nameKicker', { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 1)
        .to('#nameSub', { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 1.3)
        .to('#nameHint', { opacity: 0.8, y: 0, duration: 0.8 }, 2.2)
        .add(() => setReady(true), 2.2);
    },
    leave() { explodeText(22); },
  };

  /* ================= 4. Vòng ảnh 3D ================= */
  const PLACEHOLDERS = [['🍻', 'Quán quen'], ['🏍️', 'Phượt đêm'], ['⚽', 'Đá bóng chiều'], ['🎤', 'Karaoke'], ['🎮', 'Net xuyên đêm'], ['🌾', 'Thường Tín'], ['🍜', 'Bát phở sáng'], ['📸', 'Ảnh dìm hàng']];
  const car = { rot: 0, vel: 0, r: 300, built: false, drag: false };
  function buildCarousel() {
    const ring = $('#ring'); ring.innerHTML = '';
    const cw = W < 600 ? 120 : 180;
    ring.style.setProperty('--cw', `${cw}px`);
    const items = photos.slice(0, 16).map((p) => ({ src: p.src, cap: p.caption }));
    for (let i = 0; items.length < 8; i++) items.push({ ph: PLACEHOLDERS[i % PLACEHOLDERS.length] });
    const n = items.length; const step = 360 / n;
    car.r = Math.round(cw / 2 / Math.tan(Math.PI / n)) + (W < 600 ? 50 : 150);
    items.forEach((it, i) => {
      const f = document.createElement('figure'); f.className = 'card3d' + (it.ph ? ' ph' : '');
      f.style.transform = `rotateY(${i * step}deg) translateZ(${car.r}px)`;
      if (it.ph) f.innerHTML = `<div class="emo">${it.ph[0]}</div><figcaption>${it.ph[1]}</figcaption>`;
      else {
        const img = new Image(); img.src = it.src; img.alt = it.cap || 'Kỷ niệm'; f.appendChild(img);
        const fc = document.createElement('figcaption'); fc.textContent = it.cap || ''; f.appendChild(fc);
        f.dataset.src = it.src; f.dataset.cap = it.cap || '';
      }
      ring.appendChild(f);
    });
    car.built = true;
  }
  const carTick = (dt) => {
    if (!car.drag) { car.vel += (0.35 - car.vel) * 0.02; car.rot -= car.vel * (dt / 16.7) * 0.3; }
    $('#ring').style.transform = `translateZ(${-car.r}px) rotateX(-6deg) rotateY(${car.rot}deg)`;
  };
  (() => {
    const el = $('#carousel'); let lx = 0, moved = 0;
    el.addEventListener('pointerdown', (e) => { car.drag = true; lx = e.clientX; moved = 0; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', (e) => { if (!car.drag) return; const dx = e.clientX - lx; lx = e.clientX; moved += Math.abs(dx); car.rot += dx * 0.35; car.vel = -dx * 0.6; });
    el.addEventListener('pointerup', (e) => {
      car.drag = false;
      if (moved < 6) {
        el.releasePointerCapture(e.pointerId);
        const card = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.classList?.contains('card3d'));
        if (card?.dataset.src) openZoom(card.dataset.src, card.dataset.cap);
      }
    });
  })();
  function openZoom(src, cap) {
    const z = $('#zoom'); $('#zoomImg').src = src; $('#zoomCap').textContent = cap || '';
    z.hidden = false;
    if (hasGsap) gsap.fromTo('#zoom figure', { scale: 0.3, rotate: -10, opacity: 0 }, { scale: 1, rotate: 0, opacity: 1, duration: 0.6, ease: 'back.out(1.6)' });
  }
  $('#zoom').addEventListener('click', () => { $('#zoom').hidden = true; });
  $('#memInput').addEventListener('change', async (e) => {
    const files = [...e.target.files].filter((f) => f.type.startsWith('image/')); e.target.value = '';
    for (const f of files) {
      try {
        const blob = await shrink(f); const caption = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 40);
        await db.add({ blob, caption }); photos.push({ src: URL.createObjectURL(blob), caption });
      } catch { /* bỏ qua ảnh lỗi */ }
    }
    buildCarousel(); car.vel = 8; fillBoardingPhoto();
  });
  S.memories = {
    enter() {
      FX.stars.speed = 0.25; FX.bokeh.on = true;
      buildCarousel(); car.vel = 14; FX.tickers.add(carTick);
      if (hasGsap) {
        gsap.fromTo('#carousel', { scale: 0.2, opacity: 0, rotateX: 70 }, { scale: 1, opacity: 1, rotateX: 0, duration: 1.6, ease: 'expo.out' });
        gsap.fromTo('.shimmer', { y: -40, opacity: 0, letterSpacing: '0.4em' }, { y: 0, opacity: 1, letterSpacing: '0em', duration: 1.2, ease: 'power3.out' });
        gsap.fromTo('.mem-actions', { opacity: 0 }, { opacity: 1, delay: 1, duration: 0.8 });
      }
      readyIn(1500);
    },
    leave() { FX.bokeh.on = false; FX.tickers.delete(carTick); $('#zoom').hidden = true; },
  };

  /* ================= 5. Lên máy bay ================= */
  function fillBoardingPhoto() {
    const b = $('#bpPhoto');
    if (photos[0]) { b.innerHTML = ''; const img = new Image(); img.src = photos[0].src; img.alt = cfg.friend; b.appendChild(img); }
  }
  (() => { const bc = $('#barcode'); for (let i = 0; i < 46; i++) { const x = document.createElement('i'); x.style.width = `${[1, 1, 2, 3, 1, 2][i % 6]}px`; bc.appendChild(x); } })();
  let boardTl, clockTimer;
  S.boarding = {
    enter() {
      FX.stars.speed = 0.3;
      const clock = () => { const d = new Date(); $('#clock').textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
      clock(); clockTimer = setInterval(clock, 10000);
      fillBoardingPhoto();
      $$('.dboard .flap').forEach((el, i) => setTimeout(() => flapTo(el, el.dataset.t, { spin: 7, stagger: 1 }), 200 + i * 160));
      if (!hasGsap) { $('#bpass').style.transform = 'none'; $('#stamp').style.opacity = 1; readyIn(500); return; }
      gsap.set('#bpass', { y: 0, yPercent: -105 }); gsap.set('#stamp', { opacity: 0, scale: 3 });
      gsap.fromTo('.dboard', { y: -30, opacity: 0, rotateX: 40 }, { y: 0, opacity: 1, rotateX: 0, duration: 0.8, ease: 'power3.out' });
      boardTl = gsap.timeline({ delay: 1.6 })
        .to('#bpass', { yPercent: 0, duration: 2.4, ease: 'steps(24)' })
        .to('#stamp', { opacity: 0.92, scale: 1, duration: 0.22, ease: 'power4.in' }, '+=0.3')
        .add(() => {
          shakeStage();
          const r = $('#stamp').getBoundingClientRect();
          confetti(r.left + r.width / 2, r.top + r.height / 2, W < 600 ? 110 : 180);
          snowBurst(r.left + r.width / 2, r.top + r.height / 2, 30);
        })
        .add(() => setReady(true), '+=0.4');
    },
    leave() { boardTl?.kill(); clearInterval(clockTimer); },
  };

  /* ================= 6. Bay trên địa cầu ================= */
  const HAN = { lat: 21.0285, lng: 105.8542, name: 'Hà Nội' };
  const SVO = { lat: 55.9726, lng: 37.4146, name: 'Moskva' };
  const D2R = Math.PI / 180;
  const toVec = (p) => [Math.cos(p.lat * D2R) * Math.cos(p.lng * D2R), Math.cos(p.lat * D2R) * Math.sin(p.lng * D2R), Math.sin(p.lat * D2R)];
  const VA = toVec(HAN); const VB = toVec(SVO);
  const OMEGA = Math.acos(VA[0] * VB[0] + VA[1] * VB[1] + VA[2] * VB[2]);
  function gc(t) {
    const s = Math.sin(OMEGA); const a = Math.sin((1 - t) * OMEGA) / s; const b = Math.sin(t * OMEGA) / s;
    const v = [VA[0] * a + VB[0] * b, VA[1] * a + VB[1] * b, VA[2] * a + VB[2] * b];
    return { lat: Math.asin(v[2]) / D2R, lng: Math.atan2(v[1], v[0]) / D2R };
  }
  let globe; let flightRaf; const planeD = { lat: HAN.lat, lng: HAN.lng, alt: 0.01, plane: true };
  function makeGlobe() {
    const box = $('#globeBox');
    if (!window.Globe) { box.innerHTML = '<div class="globe-fallback">🌏✈️</div>'; return null; }
    const IMG = 'https://cdn.jsdelivr.net/npm/three-globe@2.41.1/example/img/';
    const mk = (d) => {
      if (d.el) return d.el;
      const el = document.createElement('div');
      if (d.plane) { el.className = 'g-plane'; el.innerHTML = '<span>✈️</span>'; } else { el.className = 'g-city'; el.innerHTML = `<b>${d.name}</b><i></i>`; }
      d.el = el; return el;
    };
    const g = Globe()(box)
      .width(box.clientWidth).height(box.clientHeight)
      .backgroundColor('rgba(0,0,0,0)')
      .globeImageUrl(IMG + 'earth-night.jpg').bumpImageUrl(IMG + 'earth-topology.png')
      .showAtmosphere(true).atmosphereColor('#8fb8ff').atmosphereAltitude(0.22)
      .arcsData([{ startLat: HAN.lat, startLng: HAN.lng, endLat: SVO.lat, endLng: SVO.lng }])
      .arcColor(() => ['rgba(255,211,107,.9)', 'rgba(255,90,106,.9)']).arcStroke(0.6).arcAltitude(0.25)
      .arcDashLength(0.06).arcDashGap(0.02).arcDashAnimateTime(1500)
      .ringsData([HAN, SVO]).ringColor(() => (t) => `rgba(255,211,107,${1 - t})`).ringMaxRadius(5).ringPropagationSpeed(3).ringRepeatPeriod(900)
      .htmlElementsData([HAN, SVO]).htmlElement(mk).htmlAltitude(0.01);
    // máy bay là lớp phủ riêng, đặt theo toạ độ màn hình mỗi khung hình
    const pl = document.createElement('div'); pl.className = 'g-plane'; pl.innerHTML = '<span>✈️</span>';
    box.parentElement.appendChild(pl); planeD.el = pl;
    g.controls().enableZoom = false; g.controls().enableRotate = false;
    addEventListener('resize', () => g.width(box.clientWidth).height(box.clientHeight));
    return g;
  }
  S.flight = {
    enter(tk) {
      FX.stars.speed = 0.15;
      if (!globe) globe = makeGlobe();
      globe?.resumeAnimation?.();
      $('#landed').style.opacity = 0;
      const status = $('#hudStatus');
      const phases = [[0, 'Chuẩn bị cất cánh từ Nội Bài…'], [0.06, 'Cất cánh! Tạm biệt Hà Nội 👋'], [0.18, 'Đang bay qua bầu trời Trung Quốc'], [0.45, 'Băng qua thảo nguyên Kazakhstan'], [0.72, 'Đã vào không phận Liên bang Nga'], [0.92, 'Chuẩn bị hạ cánh Sheremetyevo']];
      let ph = 0;
      globe?.pointOfView({ lat: HAN.lat - 8, lng: HAN.lng, altitude: 2.8 }, 0);
      globe?.pointOfView({ lat: HAN.lat - 4, lng: HAN.lng, altitude: 1.25 }, 1600);
      const DUR = reduce ? 3000 : 12000; let t0 = 0;
      const step = (ts) => {
        if (tk !== token) return;
        if (!t0) t0 = ts;
        const k = clamp((ts - t0) / DUR, 0, 1);
        const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
        const pos = gc(e); const ahead = gc(Math.min(1, e + 0.01));
        planeD.lat = pos.lat; planeD.lng = pos.lng; planeD.alt = 0.01 + Math.sin(e * Math.PI) * 0.2;
        if (globe) {
          globe.pointOfView({ lat: pos.lat - 6 + Math.sin(e * Math.PI) * 2, lng: pos.lng, altitude: 1.25 + Math.sin(e * Math.PI) * 0.9 }, 0);
          const a = globe.getScreenCoords(pos.lat, pos.lng, planeD.alt); const b = globe.getScreenCoords(ahead.lat, ahead.lng, planeD.alt);
          if (a && b && planeD.el) {
            planeD.el.style.left = `${a.x}px`; planeD.el.style.top = `${a.y}px`;
            const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
            const sc = 1 + Math.sin(e * Math.PI) * 0.6;
            $('span', planeD.el).style.transform = `rotate(${ang + 45}deg) scale(${sc})`;
          }
        }
        const climb = clamp(Math.min(e / 0.1, (1 - e) / 0.08), 0, 1);
        $('#hudKm').textContent = Math.round(e * 6700).toLocaleString('vi-VN');
        $('#hudAlt').textContent = Math.round(climb * 10700).toLocaleString('vi-VN');
        $('#hudSpd').textContent = Math.round(climb * 880 + (k < 1 ? rand(-6, 6) : 0)).toLocaleString('vi-VN');
        while (ph < phases.length && e >= phases[ph][0]) status.textContent = phases[ph++][1];
        if (k < 1) { flightRaf = requestAnimationFrame(step); return; }
        status.textContent = 'Đã hạ cánh an toàn ✔';
        if (hasGsap) gsap.fromTo('#landed', { scale: 2.5, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(2)' });
        else $('#landed').style.opacity = 1;
        for (let i = 0; i < 4; i++) setTimeout(() => launch(rand(W * 0.2, W * 0.8), rand(H * 0.15, H * 0.4)), i * 300);
        setReady(true);
      };
      setTimeout(() => { if (tk === token) flightRaf = requestAnimationFrame(step); }, 1700);
    },
    leave() { cancelAnimationFrame(flightRaf); globe?.pauseAnimation?.(); },
  };

  /* ================= 7. Moskva tuyết ================= */
  (() => { const f = $('.frost'); f.innerHTML = [...f.textContent].map((c) => `<span class="w">${c}</span>`).join(''); })();
  S.moscow = {
    enter() {
      FX.stars.speed = 0.08; FX.snow.rate = 2.6; FX.fade = 1;
      if (hasGsap) {
        gsap.timeline()
          .fromTo('.kremlin', { yPercent: 100 }, { yPercent: 0, duration: 1.4, ease: 'expo.out' }, 0)
          .fromTo('.aurora', { opacity: 0 }, { opacity: 0.75, duration: 2 }, 0)
          .fromTo('.weather', { y: -20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6 }, 0.4)
          .fromTo('.frost .w', { y: -120, opacity: 0, rotate: () => rand(-40, 40) }, { y: 0, opacity: 1, rotate: 0, duration: 1, stagger: 0.08, ease: 'bounce.out' }, 0.6)
          .fromTo('.msk-text .ln', { opacity: 0, y: 20, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.9, stagger: 0.7 }, 1.6);
      }
      readyIn(3500);
    },
    leave() { FX.snow.rate = 0; FX.fade = 0.35; },
  };
  $('.scene[data-id="moscow"]').addEventListener('pointerdown', (e) => snowBurst(e.clientX, e.clientY, 40));

  /* ================= 8. Lá thư ================= */
  const LETTER = () => (store.get('letter', null) || [
    `Gửi ${cfg.friend},`,
    'Thế là cái ngày ấy cũng đến. Cậu khoác ba lô lên đường, bay hơn 6.700 cây số từ Thường Tín tới một nơi tuyết trắng, lạnh hơn ở nhà nhiều lắm. F4 từ hôm nay tạm thời thành F3 — nghe buồn thật đấy.',
    'Bọn tớ không giỏi nói mấy lời sến súa, nên làm cái này thay lời muốn nói. Những chuyến đi, những bữa ngồi với nhau đến khuya, cả những lần cãi nhau rồi lại làm lành — bọn tớ nhớ hết.',
    'Sang bên đó nhớ ăn uống đầy đủ, mặc thật ấm, giữ gìn sức khoẻ. Có chuyện gì cứ nhắn về, lệch múi giờ thì cả nhóm vẫn trả lời.',
    'Ở nhà còn ba đứa F4, cứ yên tâm. Bọn tớ giữ chỗ cho cậu, đợi ngày cậu về để F4 lại đủ bộ.',
    'Lên đường bình an nhé. Береги себя!',
    `— ${cfg.me}`,
  ]).join('\n\n');
  let typing = { skip: false };
  S.letter = {
    async enter(tk) {
      FX.stars.speed = 0.2; FX.bokeh.on = true;
      const paper = $('#ePaper'); const txt = $('#eText'); txt.textContent = '';
      paper.classList.remove('open'); paper.removeAttribute('style');
      const skipBtn = $('#btnSkipType'); typing = { skip: false };
      if (hasGsap) {
        gsap.set('.e-flap', { transform: 'perspective(900px) rotateX(0deg)', zIndex: 4 });
        gsap.set(['.e-back', '.e-front', '.e-flap'], { opacity: 1, y: 0 });
        await gsap.fromTo('#env3d', { y: 200, opacity: 0, rotate: -8 }, { y: 0, opacity: 1, rotate: 0, duration: 1, ease: 'back.out(1.4)', clearProps: 'transform' });
        if (tk !== token) return;
        await gsap.to('.e-flap', { transform: 'perspective(900px) rotateX(180deg)', duration: 0.7, ease: 'power2.inOut' });
        gsap.set('.e-flap', { zIndex: 1 });
        await gsap.to(paper, { yPercent: -70, duration: 0.8, ease: 'power2.out' });
        if (tk !== token) return;
        const r = paper.getBoundingClientRect();
        gsap.set(paper, { position: 'fixed', left: r.left, top: r.top, width: r.width, height: r.height, yPercent: 0, right: 'auto', zIndex: 20 });
        gsap.to(['.e-back', '.e-front', '.e-flap'], { y: 300, opacity: 0, duration: 0.8, ease: 'power2.in' });
        const tw = Math.min(W - 28, 560);
        await gsap.to(paper, { left: (W - tw) / 2, top: 64, width: tw, height: H - 64 - 96, duration: 0.9, ease: 'expo.inOut' });
      }
      if (tk !== token) return;
      paper.classList.add('open');
      window.gsap?.to(skipBtn, { opacity: 1, duration: 0.4 });
      readyIn(5000);
      const full = LETTER();
      for (let i = 0; i < full.length; i++) {
        if (tk !== token) return;
        if (typing.skip) { txt.textContent = full; break; }
        txt.textContent += full[i];
        if (i % 3 === 0) paper.scrollTop = paper.scrollHeight;
        const ch = full[i];
        await sleep(reduce ? 0 : ch === '\n' ? 160 : /[.,!—]/.test(ch) ? 120 : 28);
      }
      paper.scrollTop = paper.scrollHeight;
      window.gsap?.to(skipBtn, { opacity: 0, duration: 0.3 });
      setReady(true);
    },
    leave() {
      FX.bokeh.on = false; typing.skip = true;
      const paper = $('#ePaper'); paper.removeAttribute('style'); paper.classList.remove('open');
      if (hasGsap) gsap.set(['#ePaper', '#btnSkipType'], { clearProps: 'all' });
    },
  };
  $('#btnSkipType').addEventListener('click', () => { typing.skip = true; });

  /* ================= 9. Chòm sao F4 ================= */
  const C_PTS = [[60, 180], [150, 95], [245, 160], [335, 70]];
  const C_LINES = [[0, 1], [1, 2], [2, 3], [0, 2]];
  (() => {
    const g = $('#cLines');
    C_LINES.forEach(([a, b], i) => {
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      l.setAttribute('x1', C_PTS[a][0]); l.setAttribute('y1', C_PTS[a][1]); l.setAttribute('x2', C_PTS[b][0]); l.setAttribute('y2', C_PTS[b][1]);
      l.dataset.i = i; if (a === 3 || b === 3) l.classList.add('to-me');
      l.setAttribute('pathLength', '1'); l.style.strokeDasharray = '1'; l.style.strokeDashoffset = '1';
      g.appendChild(l);
    });
    $$('.star4').forEach((s, i) => { s.style.left = `${(C_PTS[i][0] / 400) * 100}%`; s.style.top = `${(C_PTS[i][1] / 260) * 100}%`; });
  })();
  let f4Tl;
  function setCap(html) {
    const cap = $('#f4Cap');
    if (!hasGsap) { cap.innerHTML = html; return; }
    gsap.timeline().to(cap, { opacity: 0, y: -10, filter: 'blur(8px)', duration: 0.3 })
      .add(() => { cap.innerHTML = html; })
      .fromTo(cap, { opacity: 0, y: 14, filter: 'blur(8px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.6 });
  }
  const trailTick = () => {
    const me = $('.star4.me'); const r = me.getBoundingClientRect();
    for (let i = 0; i < 3; i++) FX.sparks.push({ x: r.left + rand(-4, 4), y: r.top + rand(-4, 4), vx: rand(-1, 1), vy: rand(-1, 1), life: 0.9, c: '#ffd36b', g: 0, s: rand(1, 2.4) });
  };
  S.f4 = {
    enter() {
      FX.stars.speed = 0.15;
      const nm = cfg.friend;
      if (!hasGsap) { setCap(`F4 — MÃI ĐỦ BỘ ✊<span class="sm">Chỗ của ${nm} vẫn luôn để trống chờ ngày về</span>`); readyIn(500); return; }
      const me = $('.star4.me'); const others = $$('.star4:not(.me)');
      gsap.set('.star4', { scale: 0, opacity: 1, x: 0, y: 0 }); gsap.set('#cLines line', { strokeDashoffset: 1, opacity: 1 });
      $('#f4Cap').innerHTML = '';
      const away = () => { const r = me.getBoundingClientRect(); return { x: W + 80 - r.left, y: -r.top - 80 }; };
      f4Tl = gsap.timeline()
        .to('.star4', { scale: 1, duration: 0.8, stagger: 0.25, ease: 'back.out(3)' }, 0.2)
        .to('#cLines line', { strokeDashoffset: 0, duration: 0.6, stagger: 0.2 }, 1.2)
        .add(() => setCap('F4 Thường Tín<span class="sm">bốn đứa, một hội, chung một bầu trời</span>'), 1.4)
        .to('#cLines line.to-me', { opacity: 0, duration: 0.4 }, 4.4)
        .add(() => FX.tickers.add(trailTick), 4.5)
        .to(me, { x: () => away().x, y: () => away().y, scale: 0.3, duration: 1.8, ease: 'power2.in' }, 4.5)
        .to(others, { opacity: 0.35, duration: 1 }, 4.8)
        .add(() => { FX.tickers.delete(trailTick); setCap(`Từ hôm nay, F4 tạm thời thành F3…<span class="sm">${nm} bay đi xa rồi</span>`); }, 6.3)
        .add(() => setCap('…nhưng chỉ là <span class="gold">TẠM THỜI</span> thôi!'), 9)
        .add(() => FX.tickers.add(trailTick), 10.2)
        .to(me, { x: 0, y: 0, scale: 1.6, duration: 1.4, ease: 'power3.out' }, 10.2)
        .add(() => {
          FX.tickers.delete(trailTick); shakeStage();
          const r = me.getBoundingClientRect(); burst(r.left, r.top, '#ffd36b', 'heart');
          for (let i = 0; i < 3; i++) setTimeout(() => launch(rand(W * 0.2, W * 0.8), rand(H * 0.1, H * 0.35)), 200 + i * 350);
        }, 11.5)
        .to(me, { scale: 1, duration: 0.6, ease: 'elastic.out(1, .4)' }, 11.6)
        .to(others, { opacity: 1, duration: 0.4 }, 11.6)
        .to(others, { scale: 1.3, duration: 0.4, yoyo: true, repeat: 1, ease: 'power2.out' }, 11.6)
        .to('#cLines line.to-me', { opacity: 1, strokeDashoffset: 0, duration: 0.6 }, 11.7)
        .add(() => setCap(`F4 — MÃI ĐỦ BỘ ✊<span class="sm">Chỗ của ${nm} vẫn luôn để trống chờ ngày về</span>`), 11.8)
        .add(() => setReady(true), 12.6);
    },
    leave() { f4Tl?.kill(); FX.tickers.delete(trailTick); },
  };

  /* ================= 10. Đếm ngược ================= */
  let cdTimer;
  function tickCd() {
    const now = Date.now(); const dep = new Date(`${cfg.depart}T00:00:00`).getTime(); const ret = new Date(`${cfg.ret}T00:00:00`).getTime();
    let diff = Math.max(0, ret - now);
    const d = Math.floor(diff / 864e5); diff -= d * 864e5; const h = Math.floor(diff / 36e5); diff -= h * 36e5; const m = Math.floor(diff / 6e4); diff -= m * 6e4; const s = Math.floor(diff / 1e3);
    $('#cdD').textContent = d; $('#cdH').textContent = String(h).padStart(2, '0'); $('#cdM').textContent = String(m).padStart(2, '0'); $('#cdS').textContent = String(s).padStart(2, '0');
    const pct = ret > dep ? clamp(((now - dep) / (ret - dep)) * 100, 0, 100) : 0;
    $('#tripFill').style.width = `${pct}%`; $('#tripPlane').style.left = `${pct}%`;
    $('#tripText').textContent = now >= ret ? `Đến ngày về rồi! Chào mừng ${cfg.friend} về nhà 🎉` : `Còn ${d} ngày nữa là F4 lại đủ bộ`;
  }
  S.promise = {
    enter() {
      FX.stars.speed = 0.3; tickCd(); cdTimer = setInterval(tickCd, 1000);
      if (hasGsap) {
        gsap.fromTo('.cd > div', { y: 60, opacity: 0, rotateX: -90 }, { y: 0, opacity: 1, rotateX: 0, duration: 0.9, stagger: 0.12, ease: 'back.out(1.6)' });
        gsap.fromTo('.trip', { scaleX: 0 }, { scaleX: 1, duration: 1, delay: 0.6, ease: 'power3.out' });
        gsap.fromTo('#btnPinky', { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.8, delay: 1.1, ease: 'elastic.out(1, .5)' });
      }
      readyIn(1200);
    },
    leave() { clearInterval(cdTimer); },
  };
  $('#btnPinky').addEventListener('click', (e) => {
    burst(e.clientX, e.clientY - 40, '#ff9ad5', 'heart'); confetti(e.clientX, e.clientY, 120); shakeStage();
    setTimeout(goNext, 900);
  });

  /* ================= 11. Pháo hoa ================= */
  S.finale = {
    async enter(tk) {
      FX.stars.speed = 0.2; FX.autoFw = true; FX.fade = 0.18;
      const small = W < 600;
      if (hasGsap) gsap.set(['.final-ru', '.final-sign', '.final-actions'], { opacity: 0, y: 20 });
      await formText(small ? ['HẸN', 'NGÀY VỀ'] : ['HẸN NGÀY VỀ'], { y: H * (small ? 0.36 : 0.4), maxH: small ? H * 0.3 : H * 0.26 });
      if (tk !== token) return;
      if (hasGsap) gsap.to(['.final-ru', '.final-sign', '.final-actions'], { opacity: 1, y: 0, duration: 0.9, stagger: 0.3, delay: 1, ease: 'power3.out' });
      for (let i = 0; i < 5; i++) setTimeout(() => launch(rand(W * 0.1, W * 0.9), rand(H * 0.08, H * 0.35)), i * 220);
      setReady(true);
    },
    leave() { FX.autoFw = false; FX.fade = 0.35; explodeText(12); },
  };
  $('.scene[data-id="finale"]').addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a')) return;
    launch(e.clientX, e.clientY);
  });
  $('#btnReplay').addEventListener('click', () => go(1));

  /* ================= Nhạc nền (tuỳ chọn: thả file music.mp3 vào thư mục) ================= */
  const music = $('#music'); const btnMusic = $('#btnMusic');
  music.addEventListener('canplay', () => { btnMusic.hidden = false; }, { once: true });
  music.addEventListener('error', () => { btnMusic.hidden = true; });
  btnMusic.addEventListener('click', () => {
    if (music.paused) music.play().then(() => { btnMusic.textContent = '🔊'; }).catch(() => {});
    else { music.pause(); btnMusic.textContent = '🔈'; }
  });

  /* ================= Tuỳ chỉnh ================= */
  const modal = $('#settings'); const form = $('#settingsForm');
  $('#btnSettings').addEventListener('click', () => {
    form.friend.value = cfg.friend; form.me.value = cfg.me; form.depart.value = cfg.depart; form.ret.value = cfg.ret;
    modal.hidden = false;
  });
  $('#closeSettings').addEventListener('click', () => { modal.hidden = true; });
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.hidden = true; });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    cfg.friend = form.friend.value.trim() || cfg.friend; cfg.me = form.me.value.trim() || cfg.me;
    cfg.depart = form.depart.value || cfg.depart; cfg.ret = form.ret.value || cfg.ret;
    store.set('cfg', cfg); bind(); modal.hidden = true;
  });

  /* ================= Khởi động ================= */
  bind();
  const startAt = clamp(parseInt(qs.get('man'), 10) - 1 || 0, 0, sceneEls.length - 1);
  loadPhotos().then(() => { fillBoardingPhoto(); go(startAt); });
})();
