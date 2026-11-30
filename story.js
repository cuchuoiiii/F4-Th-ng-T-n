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
  const LE = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1; // máy little-endian (gần như mọi máy)
  const idle = (fn, timeout = 1500) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout }) : setTimeout(fn, 250));
  const mkCanvas = (w = 1, h = 1) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const vib = (p) => { try { navigator.vibrate?.(p); } catch { /* không hỗ trợ */ } };
  const loadImg = (src) => new Promise((res, rej) => {
    const img = new Image(); img.decoding = 'async';
    img.onload = () => (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(() => res(img));
    img.onerror = rej; img.src = src;
  });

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

  const TOUCH_MOBILE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)
    || (navigator.maxTouchPoints > 1 && matchMedia('(hover: none)').matches);
  let audioArmed = false;
  let starting = false;
  let mp3Started = false;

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
    const preset = (window.PRESET_PHOTOS || []).map((x) => (typeof x === 'string' ? { src: x, caption: '' } : { src: x.src, caption: x.caption || '', finale: !!x.finale }));
    let saved = [];
    try { saved = (await db.all()).map((r) => ({ src: URL.createObjectURL(r.blob), caption: r.caption || '' })); } catch { /* không có IndexedDB */ }
    photos = [...preset, ...saved];
    // ảnh thu nhỏ cho các hiệu ứng nhiều ảnh (đỡ tốn bộ nhớ trên điện thoại)
    // tối đa 2 ảnh giải mã cùng lúc (ảnh gốc 4096px ~45MB/ảnh khi giải mã → không được giải mã cả 16 ảnh một lúc)
    let qi = 0;
    const worker = async () => { while (qi < photos.length) { const ph = photos[qi++]; ph.thumb = await makeThumb(ph.src, 480, ph).catch(() => ph.src); } };
    THUMBS = Promise.all([worker(), worker()]).catch(() => {});
    await Promise.race([THUMBS, sleep(6000)]);
  }
  let THUMBS = Promise.resolve();
  // ph (tuỳ chọn): ghi lại kích thước gốc + đánh dấu ảnh thu nhỏ thật (thumbOk) để hiệu ứng nhiều ảnh dùng
  function makeThumb(src, max = 480, ph = null) {
    return new Promise((res, rej) => {
      const img = new Image(); img.decoding = 'async';
      img.onload = () => {
        if (ph) { ph.w = img.naturalWidth; ph.h = img.naturalHeight; }
        const done = () => { img.onload = img.onerror = null; img.src = ''; }; // thả ảnh gốc đã giải mã
        const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        try {
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); done();
          c.toBlob((b) => { c.width = c.height = 0; if (!b) { rej(new Error('thumb')); return; } if (ph) ph.thumbOk = true; res(URL.createObjectURL(b)); }, 'image/jpeg', 0.82);
        } catch (e) { done(); rej(e); } // mở bằng file:// → canvas bị khoá, dùng ảnh gốc
      };
      img.onerror = rej; img.src = src;
    });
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
  // bộ đệm phát sáng (bloom) + bộ đệm ảnh hạt: cấp phát lười, đánh dấu cần làm lại khi đổi cỡ
  const BL = { ok: false, b2: mkCanvas(), bq: mkCanvas(), be: mkCanvas() };
  const PB = { c: null, x: null, id: null, u32: null, w: 0, h: 0 };
  function resize() {
    W = innerWidth; H = innerHeight;
    cv.width = W * DPR; cv.height = H * DPR; ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    BL.ok = false;
  }
  resize(); addEventListener('resize', resize);
  const ptr = { x: -9999, y: -9999, down: false };
  addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; }, { passive: true });
  addEventListener('pointerdown', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.down = true; }, { passive: true });
  addEventListener('pointerup', () => { ptr.down = false; setTimeout(() => { if (!ptr.down && matchMedia('(hover: none)').matches) { ptr.x = ptr.y = -9999; } }, 300); });

  const FX = { fade: 0.35, tickers: new Set() };
  // bloom vẽ lên #sky (được xoá mỗi khung) nên không bị cộng dồn với vệt mờ của #fx
  FX.bloom = false; FX.bloomAmt = 1;
  // tickers vẽ lên #sky SAU bloom (ảnh thật, tia sáng) để ánh sáng cộng không làm cháy ảnh
  FX.skyTickers = new Set();
  // bộ điều tốc chất lượng: base = trung vị dt đo lúc đầu (máy khoá 30Hz vẫn không bị coi là chậm)
  const Q = { ema: 16, slow: 0, fast: 0, mul: 1, bloomOK: !reduce, base: 0, samples: [], stepped: false, armed: false };
  const sparkRoom = (n = 1) => FX.sparks.length + n <= 900;
  function sizeBloom() {
    const w2 = Math.max(1, Math.ceil(cv.width / 2)), h2 = Math.max(1, Math.ceil(cv.height / 2));
    BL.b2.width = w2; BL.b2.height = h2;
    BL.bq.width = Math.ceil(w2 / 2); BL.bq.height = Math.ceil(h2 / 2);
    BL.be.width = Math.ceil(BL.bq.width / 2); BL.be.height = Math.ceil(BL.bq.height / 2);
    BL.x2 = BL.b2.getContext('2d'); BL.xq = BL.bq.getContext('2d'); BL.xe = BL.be.getContext('2d');
    [BL.x2, BL.xq, BL.xe].forEach((g) => { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'low'; });
    BL.ok = true;
  }
  function drawBloom() {
    if (!BL.ok) sizeBloom();
    try {
      // thu nhỏ 2 bước (1/2 → 1/4 → 1/8) để hạt 1–2px không nhấp nháy
      BL.x2.clearRect(0, 0, BL.b2.width, BL.b2.height); BL.x2.drawImage(cv, 0, 0, BL.b2.width, BL.b2.height);
      BL.xq.clearRect(0, 0, BL.bq.width, BL.bq.height); BL.xq.drawImage(BL.b2, 0, 0, BL.bq.width, BL.bq.height);
      BL.xe.clearRect(0, 0, BL.be.width, BL.be.height); BL.xe.drawImage(BL.bq, 0, 0, BL.be.width, BL.be.height);
      sctx.globalCompositeOperation = 'lighter';
      sctx.globalAlpha = 0.55 * FX.bloomAmt; sctx.drawImage(BL.bq, 0, 0, W, H);
      sctx.globalAlpha = 0.45 * FX.bloomAmt; sctx.drawImage(BL.be, 0, 0, W, H);
    } finally { sctx.globalAlpha = 1; sctx.globalCompositeOperation = 'source-over'; }
  }
  function govern(raw) {
    if (document.hidden || busy || raw > 250) return;
    if (!Q.base) {
      if (!Q.armed) return; // chỉ đo sau khi đã giải mã xong ảnh (lúc đó khung hình chậm giả tạo)
      Q.samples.push(raw);
      if (Q.samples.length >= 90) {
        const m = Q.samples.slice().sort((a, b) => a - b)[45];
        // gần 33ms → máy khoá 30Hz; còn lại coi là ~60Hz trở lên (không để base phình vì khựng lúc đầu)
        Q.base = m > 26 ? Math.min(m, 34) : clamp(m, 6, 17.5); Q.ema = Q.base; Q.samples = null;
      }
      return;
    }
    // đo cả khi tắt bloom nhưng đang có phần nặng (trái tim ảnh + tia sáng, ảnh hạt màn cuối)
    const heavy = FX.bloom || HEART.on || FX.text.photoPhase;
    if (!heavy || sceneEls[cur]?.dataset.id === 'flight') return;
    Q.ema = Q.ema * 0.9 + Math.min(raw, 100) * 0.1;
    const slowT = Math.max(22, Q.base * 1.4); const fastT = Q.base * 1.12;
    if (Q.ema > slowT) {
      if (++Q.slow > 90) { Q.slow = 0; if (!Q.stepped) { Q.stepped = true; if (Q.bloomOK && FX.bloom) Q.bloomOK = false; else Q.mul = Math.max(0.6, Q.mul - 0.2); } }
    } else Q.slow = 0;
    if (Q.ema < fastT) { if (++Q.fast > 240) { Q.fast = 0; Q.mul = Math.min(1, Q.mul + 0.1); } } else Q.fast = 0;
  }
  function resetGovern() { Q.ema = Q.base || 16; Q.slow = 0; Q.fast = 0; Q.stepped = false; }

  // --- Sao bay (xuyên không gian khi speed lớn)
  FX.stars = { speed: 0.4, list: [] };
  for (let i = 0; i < 520; i++) FX.stars.list.push({ x: rand(-1, 1), y: rand(-1, 1), z: rand(0.05, 1), pz: 0 });
  function drawStars(dt) {
    const s = FX.stars; const cx = W / 2; const cy = H / 2; const f = Math.max(W, H) * 0.5;
    const vis = clamp((s.speed - 0.9) / 3, 0, 1); // đứng yên: ẩn vạch, để lộ bầu trời
    if (vis <= 0) return;
    ctx.lineCap = 'round';
    for (const st of s.list) {
      st.pz = st.z;
      st.z -= s.speed * 0.0016 * dt;
      if (st.z <= 0.02) { st.x = rand(-1, 1); st.y = rand(-1, 1); st.z = 1; st.pz = 1; continue; }
      const sx = cx + (st.x / st.z) * f; const sy = cy + (st.y / st.z) * f;
      if (sx < -50 || sx > W + 50 || sy < -50 || sy > H + 50) { st.z = 1; st.pz = 1; continue; }
      const px = cx + (st.x / st.pz) * f; const py = cy + (st.y / st.pz) * f;
      const a = clamp(1 - st.z, 0, 1) * vis;
      const w = (1 - st.z) * 2.2 + 0.3;
      ctx.strokeStyle = `rgba(${170 + a * 85},${195 + a * 60},255,${a})`;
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
    c.width = c.height = 0; // trả bộ nhớ canvas ngay (Safari giới hạn tổng bộ nhớ canvas)
    const gap = W < 600 ? 3 : 4;
    const pts = [];
    for (let yy = 0; yy < H; yy += gap) for (let xx = 0; xx < W; xx += gap) if (data[(yy * W + xx) * 4 + 3] > 140) pts.push({ x: xx, y: yy });
    // giới hạn số hạt cho máy yếu (xáo trộn một phần, O(n))
    return capShuffle(pts, Math.round((W < 600 ? 1800 : 3200) * Q.mul));
  }
  function capShuffle(arr, max) {
    const n = Math.min(max, arr.length);
    for (let i = 0; i < n; i++) { const j = i + Math.floor(Math.random() * (arr.length - i)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
    arr.length = n; return arr;
  }
  async function formText(lines, opts = {}) {
    const pts = await textTargets(lines, { y: opts.y ?? H * 0.42, maxH: opts.maxH ?? H * 0.3 });
    const P = FX.text.parts;
    for (let i = 0; i < pts.length; i++) {
      let p = P[i];
      if (!p) {
        const a = rand(0, Math.PI * 2); const r = rand(0, 40);
        p = { x: W / 2 + Math.cos(a) * r, y: (opts.y ?? H * 0.42) + Math.sin(a) * r, vx: Math.cos(a) * rand(5, 30), vy: Math.sin(a) * rand(5, 30), c: Math.floor(Math.random() * 4), s: rand(1.2, 2.4), life: 1 };
        P.push(p);
      }
      p.tx = pts[i].x; p.ty = pts[i].y; p.by = undefined; p.free = false; p.life = 1;
      p.rgb = undefined; // về lại chế độ hạt chữ thường (màu theo bảng TXT_COLORS)
    }
    for (let i = pts.length; i < P.length; i++) { P[i].free = true; P[i].vx += rand(-8, 8); P[i].vy += rand(-8, 8); }
  }

  /* --- Ảnh ghép từ hạt sáng (màn cuối): mỗi hạt mang màu thật của ảnh (p.rgb), vẽ qua bộ đệm Uint32 nửa độ phân giải */
  FX.text.mixT = 0; FX.text.blk = 1; FX.text.noRepel = false;
  const GOLD_RGB = (0xff << 24) | (107 << 16) | (211 << 8) | 255;
  const rectFor = (w, h) => {
    let dw = Math.min(W * 0.86, 520); let dh = (dw * h) / w;
    if (dh > H * 0.46) { dh = H * 0.46; dw = (dh * w) / h; }
    return { x0: (W - dw) / 2, y0: H * 0.38 - dh / 2, dw, dh };
  };
  async function imageTargets(ph) {
    const img = await loadImg(ph.thumb);
    const w = img.naturalWidth, h = img.naturalHeight; if (!w || !h) return null;
    const rc = rectFor(w, h);
    const cap = Math.round((W < 600 ? 1800 : 3200) * Q.mul);
    // lưới suy ra từ số hạt cho phép → ảnh dày đặc như tranh ghép, không lấm tấm
    const gap = Math.max(2, Math.ceil(Math.sqrt((rc.dw * rc.dh) / cap)));
    const cw = Math.max(1, Math.floor(rc.dw / gap)), chh = Math.max(1, Math.floor(rc.dh / gap));
    const c = mkCanvas(cw, chh); const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, cw, chh);
    let data;
    try { data = g.getImageData(0, 0, cw, chh).data; } catch { c.width = c.height = 0; return null; } // mở bằng file:// → canvas bị khoá
    c.width = c.height = 0;
    const pts = []; const sx = rc.dw / cw, sy = rc.dh / chh;
    for (let j = 0; j < chh; j++) {
      for (let i = 0; i < cw; i++) {
        const o = (j * cw + i) * 4; if (data[o + 3] < 10) continue;
        const ex = (i + 0.5) / cw - 0.5, ey = (j + 0.5) / chh - 0.5; const rr = Math.sqrt(ex * ex + ey * ey) / 0.7071;
        if (rr > 0.72 && Math.random() > 1 - ((rr - 0.72) / 0.28) * 0.4) continue; // viền mềm
        pts.push({ x: rc.x0 + (i + 0.5) * sx, y: rc.y0 + (j + 0.5) * sy, rgb: (0xff << 24) | (data[o + 2] << 16) | (data[o + 1] << 8) | data[o] });
      }
    }
    capShuffle(pts, cap);
    return { pts, gap: Math.max(sx, sy), rect: rc };
  }
  async function formImage(ph, tk) {
    if (!LE) return null;
    const res = await imageTargets(ph).catch(() => null); if (!res || !res.pts.length) return null;
    if (tk !== undefined && tk !== token) return null; // đã rời màn trong lúc chờ ảnh → không đụng vào hạt
    const P = FX.text.parts; const pts = res.pts;
    FX.text.mixT = 0; FX.text.blk = Math.max(1, Math.ceil(res.gap / 2));
    const R = Math.max(W, H) * 0.7;
    for (let i = 0; i < pts.length; i++) {
      let p = P[i]; if (!p) { p = { c: 0, s: 2 }; P.push(p); }
      if (FX.sparks.length && Math.random() < 0.3) { const s = FX.sparks[Math.floor(Math.random() * FX.sparks.length)]; p.x = s.x; p.y = s.y; }
      else { const a = rand(0, Math.PI * 2); p.x = W / 2 + Math.cos(a) * R; p.y = H * 0.38 + Math.sin(a) * R; }
      p.vx = 0; p.vy = 0; p.tx = pts[i].x; p.ty = pts[i].y; p.by = p.ty; p.rgb = pts[i].rgb; p.md = rand(0, 0.35); p.free = false; p.life = 1;
    }
    for (let i = pts.length; i < P.length; i++) P[i].free = true;
    return res;
  }
  async function morphToText(lines, opts, tk) {
    const pts = await textTargets(lines, opts);
    if (tk !== undefined && tk !== token) return; // đã rời màn trong lúc chờ phông
    const live = FX.text.parts.filter((p) => !p.free);
    while (live.length < pts.length) { // thêm hạt vàng nếu chữ cần nhiều hạt hơn ảnh
      const src = live.length ? live[Math.floor(Math.random() * live.length)] : { x: W / 2, y: H / 2 };
      const p = { x: src.x, y: src.y, vx: 0, vy: 0, c: 0, s: 2, life: 1, free: false, rgb: GOLD_RGB, md: 0 };
      FX.text.parts.push(p); live.push(p);
    }
    live.sort((a, b) => a.x - b.x); pts.sort((a, b) => a.x - b.x);
    const used = new Uint8Array(live.length);
    for (let i = 0; i < pts.length; i++) {
      const k = Math.min(live.length - 1, Math.floor((i * live.length) / pts.length)); const p = live[k];
      used[k] = 1; p.tx = pts[i].x; p.ty = pts[i].y; p.by = undefined; p.life = 1;
      if (p.rgb === undefined) { p.rgb = GOLD_RGB; p.md = 0; }
    }
    live.forEach((p, k) => { if (!used[k]) { p.free = true; p.vx += rand(-4, 4); p.vy += rand(-4, 4); } });
    if (hasGsap) gsap.to(FX.text, { mixT: 1, duration: 1.6, ease: 'sine.inOut' }); else FX.text.mixT = 1;
  }
  function ensurePB() {
    const w = Math.ceil(W / 2), h = Math.ceil(H / 2);
    if (!PB.c || PB.w !== w || PB.h !== h) {
      if (!PB.c) PB.c = mkCanvas();
      PB.c.width = w; PB.c.height = h; PB.w = w; PB.h = h; PB.x = PB.c.getContext('2d');
      PB.id = PB.x.createImageData(w, h); PB.u32 = new Uint32Array(PB.id.data.buffer);
    }
  }
  function drawPhotoParts(P) {
    ensurePB();
    const { u32, w, h } = PB; u32.fill(0);
    const mt = FX.text.mixT; const blk = FX.text.blk;
    for (let n = 0; n < P.length; n++) {
      const p = P[n]; if (p.rgb === undefined) continue;
      const m = mt <= 0 ? 0 : clamp((mt - p.md) / 0.65, 0, 1);
      let r = p.rgb & 255, g = (p.rgb >>> 8) & 255, b = (p.rgb >>> 16) & 255;
      if (m > 0.001) { r += (255 - r) * m; g += (211 - g) * m; b += (107 - b) * m; }
      const a = (clamp(p.life, 0, 1) * 255) | 0; if (!a) continue;
      const col = (a << 24) | ((b | 0) << 16) | ((g | 0) << 8) | (r | 0);
      const bs = Math.max(1, Math.round(blk * (1 - m) + m)); // khối to khi là ảnh, thu về 1 điểm khi thành chữ
      const ix = ((p.x * 0.5) - bs / 2) | 0, iy = ((p.y * 0.5) - bs / 2) | 0;
      for (let yy = 0; yy < bs; yy++) {
        const row = iy + yy; if (row < 0 || row >= h) continue; const base = row * w;
        for (let xx = 0; xx < bs; xx++) { const cx = ix + xx; if (cx >= 0 && cx < w) u32[base + cx] = col; }
      }
    }
    PB.x.putImageData(PB.id, 0, 0);
    ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.imageSmoothingEnabled = false;
    ctx.drawImage(PB.c, 0, 0, W, H); ctx.restore();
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
    const k = dt / 16.7; const R = ptr.down ? 140 : 90; const repel = !FX.text.noRepel;
    let nPhoto = 0;
    for (let i = P.length - 1; i >= 0; i--) {
      const p = P[i];
      if (p.free) {
        p.vy += 0.05 * k; p.life -= 0.012 * k;
        if (p.life <= 0) { P[i] = P[P.length - 1]; P.pop(); continue; } // xoá kiểu hoán đổi, O(1)
      } else {
        p.vx += (p.tx - p.x) * 0.045 * k; p.vy += (p.ty - p.y) * 0.045 * k;
        if (repel) {
          const dx = p.x - ptr.x; const dy = p.y - ptr.y; const d2 = dx * dx + dy * dy;
          if (d2 < R * R) { const d = Math.sqrt(d2) || 1; const f = ((R - d) / R) * 9 * k; p.vx += (dx / d) * f; p.vy += (dy / d) * f; }
        }
      }
      p.vx *= p.free ? 0.985 : 0.84; p.vy *= p.free ? 0.985 : 0.84;
      p.x += p.vx * k; p.y += p.vy * k;
      if (p.rgb !== undefined) nPhoto++;
    }
    if (nPhoto < P.length) {
      for (let c = 0; c < 4; c++) {
        ctx.fillStyle = TXT_COLORS[c];
        for (const p of P) {
          if (p.c !== c || p.rgb !== undefined) continue;
          ctx.globalAlpha = p.life * (0.75 + Math.random() * 0.25);
          ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
        }
      }
      ctx.globalAlpha = 1;
    }
    if (nPhoto) drawPhotoParts(P);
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
  let lastBoom = 0;
  function burst(x, y, c, shape) {
    if (performance.now() - lastBoom > 140) { lastBoom = performance.now(); AU.boom(0.22 + Math.random() * 0.15); }
    const n = Math.round((W < 600 ? 70 : 110) * Q.mul);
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

  /* ---------- Bầu trời: tinh vân, Ngân Hà, sao lấp lánh, sao băng (canvas #sky riêng, vẽ lại mỗi khung) ---------- */
  const skyCv = $('#sky'); const sctx = skyCv.getContext('2d');
  const SKY = { alpha: 1, meteorRate: 1, stars: [], meteors: [], base: null, px: 0, py: 0 };
  const STAR_COLORS = ['#cfe0ff', '#ffffff', '#ffffff', '#ffe9c4', '#ffd9a0', '#bcd0ff'];
  const glowSprite = (color) => {
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, '#fff'); gr.addColorStop(0.12, color); gr.addColorStop(0.35, color + '55'); gr.addColorStop(1, color + '00');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return c;
  };
  const GLOW = STAR_COLORS.map(glowSprite);
  const FLARE = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 30); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(180,200,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    const ray = (horiz) => {
      const lg = horiz ? g.createLinearGradient(0, 64, 128, 64) : g.createLinearGradient(64, 0, 64, 128);
      lg.addColorStop(0, 'rgba(200,220,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,.95)'); lg.addColorStop(1, 'rgba(200,220,255,0)');
      g.fillStyle = lg; if (horiz) g.fillRect(0, 63, 128, 2); else g.fillRect(63, 0, 2, 128);
    };
    ray(true); ray(false); return c;
  })();
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;
  function buildSky() {
    skyCv.width = W * DPR; skyCv.height = H * DPR; sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    // lớp nền tĩnh (vẽ 1 lần): tinh vân + Ngân Hà + sao mờ
    const BW = Math.round(W * 1.12), BH = Math.round(H * 1.12);
    const b = document.createElement('canvas'); b.width = BW; b.height = BH; const g = b.getContext('2d');
    g.globalCompositeOperation = 'lighter';
    const NEB = ['106,60,200', '42,111,219', '208,74,154', '40,170,190', '120,80,255'];
    for (let i = 0; i < 7; i++) {
      const x = rand(0, BW), y = rand(0, BH), r = rand(0.25, 0.6) * Math.max(BW, BH);
      const gr = g.createRadialGradient(x, y, 0, x, y, r); const col = NEB[i % NEB.length];
      gr.addColorStop(0, `rgba(${col},${rand(0.1, 0.18)})`); gr.addColorStop(0.5, `rgba(${col},0.05)`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.fillRect(0, 0, BW, BH);
    }
    // dải Ngân Hà chéo
    const ang = -0.55; const cx = BW / 2, cy = BH / 2; const L = Math.hypot(BW, BH) / 2; const bw = Math.min(BW, BH) * 0.16;
    const along = (t, off) => [cx + Math.cos(ang) * t * L - Math.sin(ang) * off, cy + Math.sin(ang) * t * L + Math.cos(ang) * off];
    for (let i = 0; i < 26; i++) {
      const [x, y] = along(rand(-1, 1), gauss() * bw * 0.5); const r = rand(0.6, 1.4) * bw;
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(190,200,255,.07)'); gr.addColorStop(1, 'rgba(190,200,255,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const dots = W < 600 ? 1400 : 2600;
    for (let i = 0; i < dots; i++) {
      const [x, y] = along(rand(-1, 1), gauss() * bw); g.fillStyle = `rgba(230,235,255,${rand(0.08, 0.5)})`;
      const sz = rand(0.4, 1.2); g.fillRect(x, y, sz, sz);
    }
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(255,255,255,${rand(0.05, 0.35)})`; const sz = rand(0.4, 1); g.fillRect(rand(0, BW), rand(0, BH), sz, sz); }
    // vệt bụi tối giữa dải
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 14; i++) {
      const [x, y] = along(rand(-0.8, 0.8), gauss() * bw * 0.15); const r = rand(0.35, 0.8) * bw;
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(5,8,26,.16)'); gr.addColorStop(0.6, 'rgba(5,8,26,.07)'); gr.addColorStop(1, 'rgba(5,8,26,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    SKY.base = b;
    const n = W < 600 ? 110 : 210;
    const keep = SKY.stars.filter((st) => st.lantern); // sao từ đèn trời: giữ lại khi đổi cỡ màn hình
    if (SKY.stars.length - keep.length === n) return; // toạ độ sao đã chuẩn hoá 0–1 → giữ nguyên, không nhảy chỗ
    SKY.stars = Array.from({ length: n }, () => ({
      x: Math.random(), y: Math.random(), z: rand(0.2, 1), r: rand(0.6, 2.2) ** 1.3, c: Math.floor(Math.random() * GLOW.length),
      ph: rand(0, 6.28), sp: rand(0.0008, 0.003), flare: Math.random() < 0.06,
    })).concat(keep);
  }
  const dropLanternStars = () => { SKY.stars = SKY.stars.filter((st) => !st.lantern); };

  // Chòm sao F4 ở lại trên bầu trời sau màn chòm sao (vẽ nhỏ ở dải trên cùng, qua màn hẹn ước + màn cuối)
  SKY.constel = null;
  const C_NAMES = ['Chung', 'Trường', 'Toàn', null];
  function constelPts() {
    const bw = Math.min(W * 0.62, 320); const bh = bw * 0.42; const x0 = (W - bw) / 2; const y0 = Math.max(44, H * 0.06);
    return C_PTS.map(([x, y], i) => ({ x: x0 + (x / 400) * bw, y: y0 + ((y - 70) / 110) * bh, gold: i === 3, name: C_NAMES[i] || cfg.friend }));
  }
  function drawConstel() {
    const K = SKY.constel; if (!K || K.a <= 0.01) return;
    const pts = constelPts(); const a = K.a * SKY.alpha;
    sctx.globalCompositeOperation = 'lighter';
    sctx.strokeStyle = `rgba(255,236,190,${0.22 * a})`; sctx.lineWidth = 1;
    sctx.beginPath(); C_LINES.forEach(([i, j]) => { sctx.moveTo(pts[i].x, pts[i].y); sctx.lineTo(pts[j].x, pts[j].y); }); sctx.stroke();
    pts.forEach((p) => {
      const sz = p.gold ? 22 + K.flare * 30 : 14;
      sctx.globalAlpha = a; sctx.drawImage(GLOW[p.gold ? 4 : 1], p.x - sz / 2, p.y - sz / 2, sz, sz);
      if (p.gold) { const fs = 34 + K.flare * 90; sctx.globalAlpha = a * (0.5 + K.flare * 0.5); sctx.drawImage(FLARE, p.x - fs / 2, p.y - fs / 2, fs, fs); }
    });
    sctx.globalCompositeOperation = 'source-over'; sctx.globalAlpha = a * 0.6;
    sctx.font = '600 9px "Be Vietnam Pro", system-ui, sans-serif'; sctx.textAlign = 'center'; sctx.textBaseline = 'top';
    pts.forEach((p) => { sctx.fillStyle = p.gold ? '#ffd36b' : '#cfd6ee'; sctx.fillText(p.name, p.x, p.y + 8); });
    sctx.globalAlpha = 1;
  }
  buildSky();
  let skyW = W, skyH = H, skyRT = 0;
  addEventListener('resize', () => {
    clearTimeout(skyRT);
    skyRT = setTimeout(() => {
      // đổi cỡ nhỏ (bàn phím, thanh địa chỉ): chỉ chỉnh kích thước canvas; nền ảnh được kéo giãn khi vẽ
      if (Math.abs(W - skyW) > skyW * 0.15 || Math.abs(H - skyH) > skyH * 0.15) { skyW = W; skyH = H; buildSky(); }
      else { skyCv.width = W * DPR; skyCv.height = H * DPR; sctx.setTransform(DPR, 0, 0, DPR, 0, 0); }
    }, 150);
  });

  function spawnMeteor(big) {
    const sp = rand(9, 17) * (0.6 + Math.min(W, 1400) / 1400);
    const a = rand(2.35, 2.75); // bay chéo xuống bên trái
    SKY.meteors.push({
      x: rand(W * 0.25, W * 1.15), y: rand(-H * 0.1, H * 0.45), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      len: rand(120, 280) * (big ? 1.5 : 1), w: rand(1.2, 2.2) * (big ? 1.4 : 1), life: 1, decay: rand(0.009, 0.016),
      tint: Math.random() < 0.25 ? '160,220,255' : Math.random() < 0.2 ? '255,210,140' : '255,255,255',
    });
  }
  function meteorShower(n = 10, gap = 140) { for (let i = 0; i < n; i++) setTimeout(() => spawnMeteor(Math.random() < 0.3), i * gap + rand(0, gap)); }

  function drawSky(dt, t) {
    sctx.globalCompositeOperation = 'source-over'; sctx.globalAlpha = 1;
    sctx.clearRect(0, 0, W, H);
    if (SKY.alpha <= 0.01) return;
    // trôi nhẹ theo ngón tay/chuột (thị sai), không có thì tự trôi chậm
    const tx = ptr.x > -999 ? ptr.x / W - 0.5 : Math.sin(t / 9000) * 0.35;
    const ty = ptr.y > -999 ? ptr.y / H - 0.5 : Math.cos(t / 11000) * 0.25;
    SKY.px += (tx - SKY.px) * 0.03; SKY.py += (ty - SKY.py) * 0.03;
    sctx.globalAlpha = SKY.alpha;
    sctx.drawImage(SKY.base, -W * 0.06 - SKY.px * W * 0.04, -H * 0.06 - SKY.py * H * 0.04, W * 1.12, H * 1.12);
    sctx.globalCompositeOperation = 'lighter';
    for (const st of SKY.stars) {
      const tw = 0.55 + 0.45 * Math.sin(t * st.sp + st.ph);
      const x = st.x * W - SKY.px * 40 * st.z; const y = st.y * H - SKY.py * 40 * st.z;
      const sz = st.r * (0.8 + 0.4 * tw) * 5;
      sctx.globalAlpha = SKY.alpha * (0.35 + 0.65 * tw);
      sctx.drawImage(GLOW[st.c], x - sz / 2, y - sz / 2, sz, sz);
      if (st.flare) { const fs = 26 + 22 * tw; sctx.globalAlpha = SKY.alpha * tw * 0.8; sctx.drawImage(FLARE, x - fs / 2, y - fs / 2, fs, fs); }
    }
    // sao băng
    if (Math.random() < (dt / 1000) * SKY.meteorRate * 0.45) spawnMeteor();
    const k = dt / 16.7;
    for (let i = SKY.meteors.length - 1; i >= 0; i--) {
      const m = SKY.meteors[i];
      m.x += m.vx * k; m.y += m.vy * k; m.life -= m.decay * k;
      if (m.life <= 0 || m.y > H + 50 || m.x < -300) { SKY.meteors.splice(i, 1); continue; }
      const sp = Math.hypot(m.vx, m.vy); const tx2 = m.x - (m.vx / sp) * m.len; const ty2 = m.y - (m.vy / sp) * m.len;
      const a = Math.sin(Math.min(1, m.life) * Math.PI) * SKY.alpha; // sáng dần rồi tắt
      const gr = sctx.createLinearGradient(m.x, m.y, tx2, ty2);
      gr.addColorStop(0, `rgba(${m.tint},${a})`); gr.addColorStop(0.25, `rgba(${m.tint},${a * 0.45})`); gr.addColorStop(1, `rgba(${m.tint},0)`);
      sctx.globalAlpha = 1; sctx.strokeStyle = gr; sctx.lineWidth = m.w; sctx.lineCap = 'round';
      sctx.beginPath(); sctx.moveTo(m.x, m.y); sctx.lineTo(tx2, ty2); sctx.stroke();
      sctx.globalAlpha = a; const hs = m.w * 9; sctx.drawImage(GLOW[1], m.x - hs / 2, m.y - hs / 2, hs, hs);
      if (Math.random() < 0.25 && sparkRoom()) FX.sparks.push({ x: m.x, y: m.y, vx: rand(-0.5, 0.5), vy: rand(-0.2, 0.6), life: 0.5, c: '#fff6dc', g: 0.02, s: rand(0.6, 1.3) });
    }
    sctx.globalAlpha = 1; sctx.globalCompositeOperation = 'source-over';
    drawConstel();
  }

  // --- Vòng lặp chính
  let lastT = performance.now();
  document.addEventListener('visibilitychange', () => { lastT = performance.now(); resetGovern(); });
  const runTicks = (set, dt, t) => set.forEach((fn) => { try { fn(dt, t); } catch (e) { set.delete(fn); console.warn('ticker', e); } });
  function loop(t) {
    requestAnimationFrame(loop); // xếp khung sau trước: lỗi ở một hiệu ứng không làm đứng cả bộ máy
    const raw = t - lastT; const dt = clamp(raw, 0, 50); lastT = t;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = `rgba(0,0,0,${FX.fade})`; ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    drawSky(dt, t);
    drawStars(dt);
    drawBokeh(dt);
    drawText(dt);
    drawFireworks(dt, t);
    ctx.globalCompositeOperation = 'source-over';
    drawSnow(dt);
    drawConfetti(dt);
    runTicks(FX.tickers, dt, t);
    if (FX.bloom && Q.bloomOK && FX.bloomAmt > 0.01) drawBloom();
    runTicks(FX.skyTickers, dt, t);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalAlpha = 1; sctx.setTransform(DPR, 0, 0, DPR, 0, 0); sctx.globalAlpha = 1;
    govern(raw);
  }
  requestAnimationFrame(loop);

  const AU = window.AU || new Proxy({}, { get: () => () => {} });
  const fb = (px) => (W < 600 ? {} : { filter: `blur(${px}px)` }); // lọc mờ chỉ dùng trên màn hình lớn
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
        AU.click(0.07);
        if (n-- > 0) setTimeout(tick, step);
      };
      tick();
    });
  }

  /* =====================================================================
     CHUYỂN MÀN "MỰC LOANG" (WebGL): vết mực xanh đêm loang ra với viền sáng
     tách màu. Không có vòng rAF riêng — GSAP chỉ vẽ khi đang chuyển màn.
     Lỗi/không hỗ trợ → quay về hiệu ứng clip-path cũ.
     ===================================================================== */
  const GLW = (() => {
    const c = $('#glwipe');
    const api = { use: () => false, warm() {}, run: () => Promise.resolve(), abort() {} };
    if (!c || reduce || !hasGsap) return api;
    let gl = null; let failed = false; let U = {}; let tw = null; let pending = null; let st = null;
    const VS = 'attribute vec2 aPos;void main(){gl_Position=vec4(aPos,0.,1.);}';
    const FS = [
      '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
      'uniform vec2 uRes,uO;uniform float uP,uT,uSeed,uE;uniform vec3 uC0,uC1,uRim;',
      // hàm băm không dùng sin (ổn định trên GPU điện thoại độ chính xác thấp)
      'float hh(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1127,.1301,.0997));q+=dot(q,q.yzx+21.37);return fract((q.x+q.y)*q.z);}',
      'float vn(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);',
      ' return mix(mix(hh(i),hh(i+vec2(1.,0.)),u.x),mix(hh(i+vec2(0.,1.)),hh(i+vec2(1.,1.)),u.x),u.y);}',
      'float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}',
      'void main(){',
      ' vec2 uv=gl_FragCoord.xy/uRes;float asp=uRes.x/uRes.y;',
      ' vec2 q=vec2(uv.x*asp,uv.y),o=vec2(uO.x*asp,uO.y);',
      ' float d=clamp(distance(q,o)/(1.25*max(asp,1.)),0.,1.);',
      ' float f=(1.-d)*.65+fbm(q*3.+vec2(uSeed,uT*.15+uSeed*.7))*.55;',
      ' float thr=1.2-uP*1.45;',
      ' float m=smoothstep(thr-.03,thr,f);',
      ' float rG=1.-smoothstep(0.,uE,abs(f-thr));',
      ' float rR=1.-smoothstep(0.,uE,abs(f-thr-.012));',
      ' float rB=1.-smoothstep(0.,uE,abs(f-thr+.012));',
      ' float live=step(.001,uP)*step(uP,.999);',
      ' vec3 rim=vec3(rR*uRim.r,rG*uRim.g,rB*uRim.b)*1.5*live;',
      ' vec3 cov=mix(uC1,uC0,uv.y)*m;',
      ' float a=max(m,max(rG,max(rR,rB))*.9*live);',
      ' gl_FragColor=vec4(min(cov+rim,vec3(a)),a);', // màu đã nhân alpha: rgb <= a
      '}',
    ].join('\n');
    function size() {
      c.width = Math.max(2, Math.ceil(innerWidth * 0.5)); c.height = Math.max(2, Math.ceil(innerHeight * 0.5));
      if (gl) gl.viewport(0, 0, c.width, c.height);
    }
    function init() {
      if (failed) return false; if (gl) return !gl.isContextLost();
      try {
        gl = c.getContext('webgl', { premultipliedAlpha: true, antialias: false, alpha: true, depth: false, stencil: false, powerPreference: 'low-power' });
        if (!gl) throw new Error('no webgl');
        const sh = (type, src) => {
          const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
          if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'compile');
          return s;
        };
        const prog = gl.createProgram();
        gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
        gl.useProgram(prog);
        const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, 'aPos'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        U = {}; ['uRes', 'uO', 'uP', 'uT', 'uSeed', 'uE', 'uC0', 'uC1', 'uRim'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
        gl.clearColor(0, 0, 0, 0);
        size();
        return true;
      } catch { gl = null; failed = true; c.style.display = 'none'; return false; }
    }
    function draw() {
      if (!gl || !st) return;
      gl.uniform2f(U.uRes, c.width, c.height); // dùng kích thước bộ đệm thật (iOS ẩn/hiện thanh địa chỉ)
      gl.uniform2f(U.uO, st.origin[0], st.origin[1]);
      gl.uniform1f(U.uP, st.p); gl.uniform1f(U.uT, (performance.now() / 1000) % 1000);
      gl.uniform1f(U.uSeed, st.seed); gl.uniform1f(U.uE, st.e);
      gl.uniform3fv(U.uC0, st.c0); gl.uniform3fv(U.uC1, st.c1); gl.uniform3fv(U.uRim, st.rim);
      gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function abort() {
      tw?.kill(); tw = null; c.style.display = 'none';
      const r = pending; pending = null; r?.();
    }
    c.addEventListener('webglcontextlost', (e) => { e.preventDefault(); failed = true; gl = null; abort(); });
    c.addEventListener('webglcontextrestored', () => { gl = null; failed = false; });
    addEventListener('resize', () => { if (gl) size(); });
    api.use = () => init();
    // biên dịch shader + vẽ 1 khung trong suốt lúc rảnh, để lần chuyển màn đầu không bị khựng
    api.warm = () => { if (!init()) return; st = { p: 0, origin: [0.5, 0], seed: 1, e: 0.035, c0: [0, 0, 0], c1: [0, 0, 0], rim: [0, 0, 0] }; draw(); };
    api.abort = abort;
    api.run = (from, to, o) => new Promise((resolve) => {
      if (!init()) { resolve(); return; }
      tw?.kill();
      st = Object.assign({ p: from }, o);
      pending = resolve;
      c.style.display = 'block'; draw(); // vẽ ngay khung đầu → iOS không loé khung cũ
      tw = gsap.to(st, {
        p: to, duration: o.dur, ease: o.ease, onUpdate: draw,
        onComplete: () => { draw(); if (to === 0) { gl?.clear(gl.COLOR_BUFFER_BIT); c.style.display = 'none'; } tw = null; const r = pending; pending = null; r?.(); },
      });
    });
    return api;
  })();
  const WIPE_RIM = { finale: [1, 0.83, 0.42], f4: [1, 0.83, 0.42], moscow: [0.95, 0.97, 1], letter: [1, 0.55, 0.65], promise: [1, 0.55, 0.65], def: [0.48, 0.84, 1] };
  const WIPE_C0 = [0.02, 0.03, 0.1];
  const WIPE_C1 = { moscow: [0.106, 0.165, 0.267], finale: [0.165, 0.086, 0.188], def: [0.1, 0.07, 0.25] };
  const WIPE_HERO = { moscow: 1, letter: 1, f4: 1, finale: 1 };
  let lastTap = null;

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
    setReady(false); resetGovern();
    const id = next.dataset.id;
    const swap = () => {
      if (prev) { S[prevId]?.leave?.(); prev.classList.remove('active'); }
      cur = i;
      next.classList.add('active');
      $$('i', progress).forEach((el, k) => { el.className = k < i ? 'done' : k === i ? 'now' : ''; });
      setReady(false);
      tween(SKY, { alpha: 1, duration: 1 }); SKY.meteorRate = 1.2;
      FX.bloom = false; FX.bloomAmt = 1; // không màn nào để rò hiệu ứng phát sáng sang màn sau
      if (id === 'boot' || id === 'intro' || id === 'name') dropLanternStars();
      if (id !== 'promise' && id !== 'finale') SKY.constel = null;
      S[id]?.enter?.(token);
    };
    if (!prev || !hasGsap) { swap(); busy = false; return; }
    lastTap = null;
    const dur = reduce ? 0.01 : 0.22;
    gsap.timeline({ onComplete: () => { busy = false; } })
      .to(prev, { opacity: 0, duration: dur * 0.45, ease: 'power1.in' }, 0)
      .add(swap, dur * 0.35)
      .fromTo(next, { opacity: 0 }, { opacity: 1, duration: dur, ease: 'power1.out', clearProps: 'opacity' }, dur * 0.35)
      .set(prev, { clearProps: 'opacity' });
  }
  const goNext = () => go(cur + 1);
  const goBack = () => go(cur - 1);
  btnNext.addEventListener('click', goNext);
  btnNext.addEventListener('pointerdown', (e) => { lastTap = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  btnBack.addEventListener('click', goBack);
  addEventListener('keydown', (e) => {
    if (!$('#settings').hidden) return;
    if ((e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') && !nav.classList.contains('hide-next')) { e.preventDefault(); goNext(); }
    if (e.key === 'ArrowLeft' && cur > 1) goBack();
  });
  // vuốt trái/phải để chuyển màn (trừ khi đang xoay vòng ảnh)
  let sx = 0, sy = 0, sOk = false;
  addEventListener('touchstart', (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; sOk = !e.target.closest('.carousel, .e-paper, .modal, .zoom, .scratch, .lantern-hold'); }, { passive: true });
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
      FX.stars.speed = 0.3; FX.fade = 0.35; SKY.meteorRate = 2;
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
        ['> Tổ bay tiễn: ĐỨC CHUNG · TỪ TRƯỜNG · TỪ TOÀN', ''],
        ['> Sẵn sàng cất cánh.', 'ok'],
      ];
      for (let i = 0; i < lines.length; i++) {
        const p = document.createElement('p'); p.className = lines[i][1]; box.appendChild(p);
        for (const ch of lines[i][0]) { if (tk !== token) return; p.textContent += ch; if (ch !== ' ') AU.click(0.06); await sleep(reduce ? 0 : 16); }
        const v = Math.round(((i + 1) / lines.length) * 100);
        fill.style.transition = 'width .35s'; fill.style.width = `${v}%`; pct.textContent = `${v}%`;
        await sleep(140);
      }
      if (tk !== token) return;
      btn.hidden = false;
      if (hasGsap) gsap.from(btn, { scale: 0.3, opacity: 0, duration: 0.9, ease: 'elastic.out(1, .5)' });
    },
  };
  const primeAudio = () => { if (!audioArmed) { audioArmed = true; startStoryAudio(); } };
  const btnStartEl = $('#btnStart');
  btnStartEl.addEventListener('touchstart', primeAudio, { passive: true });
  btnStartEl.addEventListener('click', async () => {
    if (starting) return; starting = true;
    primeAudio();
    if (TOUCH_MOBILE) AU.beep(880, 0.22);
    const btn = $('#btnStart'); const box = $('#count321');
    if (hasGsap && !reduce) {
      gsap.to(['.terminal', btn, '.scene[data-id="boot"] .hint-small'], { opacity: 0, scale: 0.9, duration: 0.4 });
      for (const n of ['3', '2', '1']) {
        box.textContent = n; AU.beep(n === '1' ? 1320 : 880, 0.2);
        tween(FX.stars, { speed: FX.stars.speed + 4, duration: 0.6 });
        await gsap.fromTo(box, { scale: 2.6, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: 'expo.out' });
        await gsap.to(box, { scale: 0.6, opacity: 0, duration: 0.4, delay: 0.1, ease: 'power2.in' });
      }
      box.textContent = '';
      AU.thud(0.8);
      await gsap.fromTo('#flare', { opacity: 1, scale: 0 }, { scale: 60, opacity: 0, duration: 0.9, ease: 'expo.out' });
    }
    goNext();
    setTimeout(() => {
      starting = false;
      if (hasGsap) gsap.set(['.terminal', btn, '.scene[data-id="boot"] .hint-small'], { clearProps: 'opacity,transform' });
    }, 1500);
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
      [0, 1, 2].forEach((i) => introTl.add(() => AU.chime([523, 587, 659][i], 0.08, 2.5), 0.4 + i * 1.2));
      $$('#introLines .ln').forEach((ln, i) => {
        introTl.fromTo($$('.w', ln), { opacity: 0, y: 30, rotateX: -80, ...fb(12) },
          { opacity: 1, y: 0, rotateX: 0, ...fb(0), duration: 0.9, stagger: 0.08, ease: 'power3.out' }, 0.4 + i * 1.2);
      });
      introTl.to('#introLines', { opacity: 0, y: -40, ...fb(14), duration: 0.8, ease: 'power2.in' }, 5.2)
        .to(FX.stars, { speed: 70, duration: 1.4, ease: 'power3.in' }, 5.2)
        .add(() => AU.rise(1.4, 0.4), 5.2)
        .add(() => { AU.thud(1); AU.boom(0.4); }, 6.5)
        .add(() => AU.chord(392), 6.9)
        .to(FX, { fade: 0.08, duration: 1.2 }, 5.2)
        .add(() => { $('#wipe').style.background = '#fff'; }, 6.5)
        .fromTo('#wipe', { clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(150% at 50% 50%)', duration: 0.25, ease: 'power2.in' }, 6.5)
        .to(FX.stars, { speed: 2.5, duration: 0.1 }, 6.75)
        .to(FX, { fade: 0.3, duration: 0.1 }, 6.75)
        .to('#wipe', { opacity: 0, duration: 0.8 }, 6.8)
        .add(() => { const w = $('#wipe'); w.style.background = ''; gsap.set(w, { clipPath: 'circle(0% at 50% 50%)', opacity: 1 }); }, 7.7)
        .set('#introBig', { opacity: 1 }, 6.8)
        .fromTo('#introBig .w', { opacity: 0, scale: 2.4, ...fb(16) }, { opacity: 1, scale: 1, ...fb(0), duration: 1, stagger: 0.09, ease: 'expo.out' }, 6.8)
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
      FX.bloom = true; FX.bloomAmt = 0.35; // quầng nhẹ, không làm nhoè dấu tiếng Việt
      await formText(nameLines, { y: H * (small ? 0.42 : 0.44), maxH: small ? H * 0.12 * nameLines.length + H * 0.08 : H * 0.3 });
      if (tk !== token || !hasGsap) { readyIn(800); return; }
      gsap.timeline()
        .fromTo('#shock', { scale: 0, opacity: 1 }, { scale: 60, opacity: 0, duration: 1.4, ease: 'expo.out' }, 0.7)
        .add(shakeStage, 0.7)
        .add(() => { AU.thud(1); AU.chord(523); meteorShower(12, 120); }, 0.7)
        .add(() => burst(W / 2, H * 0.44, '#ffd36b', 'ring'), 0.7)
        .to('#nameKicker', { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 1)
        .to('#nameSub', { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 1.3)
        .to('#nameHint', { opacity: 0.8, y: 0, duration: 0.8 }, 2.2)
        .add(() => setReady(true), 2.2);
    },
    leave() { explodeText(22); FX.bloom = false; },
  };

  /* ================= 3b. Đường hầm kỷ niệm: ảnh thật bay về phía người xem ================= */
  const PLACEHOLDERS = [['🍻', 'Quán quen'], ['🏍️', 'Phượt đêm'], ['⚽', 'Đá bóng chiều'], ['🎤', 'Karaoke'], ['🎮', 'Net xuyên đêm'], ['🌾', 'Thường Tín'], ['🍜', 'Bát phở sáng'], ['📸', 'Ảnh dìm hàng']];
  const tun = { cards: [], speed: 14, boost: 0 };
  const Z_FAR = -4200, Z_NEAR = 420;
  function placeCard(c) {
    const a = rand(0, Math.PI * 2); const r = rand(0.45, 1);
    c.x = Math.cos(a) * r * Math.max(W * 0.55, 220); c.y = Math.sin(a) * r * Math.max(H * 0.42, 220);
    c.rot = rand(-28, 28);
  }
  function buildTunnel() {
    const box = $('#tunnel'); box.innerHTML = ''; tun.cards = [];
    const N = W < 600 ? 18 : 28;
    for (let i = 0; i < N; i++) {
      const el = document.createElement('figure'); el.className = 'tcard';
      const p = photos.length ? photos[i % photos.length] : null;
      if (p) { const img = new Image(); img.decoding = 'async'; img.src = p.thumb || p.src; img.alt = ''; el.appendChild(img); }
      else { el.classList.add('ph'); el.innerHTML = `<span>${PLACEHOLDERS[i % PLACEHOLDERS.length][0]}</span>`; }
      box.appendChild(el);
      const c = { el, z: Z_FAR + (i / N) * (Z_NEAR - Z_FAR) }; placeCard(c); tun.cards.push(c);
    }
  }
  const tunnelTick = (dt) => {
    const k = dt / 16.7; tun.boost *= 0.95;
    const v = (tun.speed + tun.boost) * k;
    for (const c of tun.cards) {
      c.z += v;
      if (c.z > Z_NEAR) { c.z -= Z_NEAR - Z_FAR; placeCard(c); }
      const op = c.z < Z_FAR + 900 ? (c.z - Z_FAR) / 900 : c.z > Z_NEAR - 160 ? (Z_NEAR - c.z) / 160 : 1;
      c.el.style.opacity = clamp(op, 0, 1).toFixed(3);
      c.el.style.transform = `translate3d(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px, ${c.z.toFixed(1)}px) rotate(${c.rot}deg)`;
    }
  };
  let tunTl;
  S.tunnel = {
    enter() {
      FX.stars.speed = 5; buildTunnel(); FX.tickers.add(tunnelTick);
      tun.speed = 90; tween(tun, { speed: 13, duration: 2.6, ease: 'power3.out' });
      AU.rise(1.2, 0.3);
      if (!hasGsap) { $$('.tl').forEach((x) => { x.style.opacity = 1; }); readyIn(1500); return; }
      gsap.set('.tl', { opacity: 0 });
      tunTl = gsap.timeline()
        .fromTo('.tl', { opacity: 0, scale: 0.6, ...fb(14), letterSpacing: '0.3em' },
          { opacity: 1, scale: 1, ...fb(0), letterSpacing: '0em', duration: 1.1, stagger: 1.5, ease: 'expo.out' }, 0.8)
        .add(() => AU.chime(659, 0.1), 0.8).add(() => AU.chime(784, 0.1), 2.3)
        .add(() => { AU.chord(523); tun.boost = 60; AU.whoosh(1, 0.4); }, 3.8)
        .add(() => setReady(true), 4.6);
    },
    leave() { tunTl?.kill(); FX.tickers.delete(tunnelTick); FX.stars.speed = 0.4; },
  };
  $('.scene[data-id="tunnel"]').addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    tun.boost = Math.min(160, tun.boost + 55); AU.whoosh(0.6, 0.3); FX.stars.speed = 12; tween(FX.stars, { speed: 5, duration: 1.2 });
  });

  /* ================= 4. Vòng ảnh 3D ================= */
  const car = { rot: 0, vel: 0, r: 300, built: false, drag: false };
  function buildCarousel() {
    const ring = $('#ring'); ring.innerHTML = '';
    const cw = W < 600 ? 120 : 180;
    ring.style.setProperty('--cw', `${cw}px`);
    const items = photos.slice(0, 16).map((p) => ({ src: p.src, thumb: p.thumb || p.src, cap: p.caption }));
    for (let i = 0; items.length < 8; i++) items.push({ ph: PLACEHOLDERS[i % PLACEHOLDERS.length] });
    const n = items.length; const step = 360 / n;
    car.r = Math.round(cw / 2 / Math.tan(Math.PI / n)) + (W < 600 ? 50 : 150);
    items.forEach((it, i) => {
      const f = document.createElement('figure'); f.className = 'card3d' + (it.ph ? ' ph' : '');
      f.style.transform = `rotateY(${i * step}deg) translateZ(${car.r}px)`;
      if (it.ph) f.innerHTML = `<div class="emo">${it.ph[0]}</div><figcaption>${it.ph[1]}</figcaption>`;
      else {
        const img = new Image(); img.decoding = 'async'; img.src = it.thumb; img.alt = it.cap || 'Kỷ niệm'; f.appendChild(img);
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
        await db.add({ blob, caption }); const src = URL.createObjectURL(blob);
        const ph = { src, caption }; ph.thumb = await makeThumb(src, 480, ph).catch(() => src); photos.push(ph);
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

  /* ================= 5. Lên máy bay: vé in ra, cào lớp bạc để lộ "chiều về" ================= */
  function fillBoardingPhoto() {
    const b = $('#bpPhoto');
    if (photos[0]) { b.innerHTML = ''; const img = new Image(); img.decoding = 'async'; img.src = photos[0].thumb || photos[0].src; img.alt = cfg.friend; b.appendChild(img); }
  }
  (() => { const bc = $('#barcode'); for (let i = 0; i < 46; i++) { const x = document.createElement('i'); x.style.width = `${[1, 1, 2, 3, 1, 2][i % 6]}px`; bc.appendChild(x); } })();
  let boardTl, clockTimer;
  const SC = { on: false, down: false, revealed: true, my: -1, g: null, rect: null, lx: 0, ly: 0, tDust: 0, tClick: 0, tVib: 0, tCheck: 0, cov: null, skipT: 0 };
  function paintFoil() {
    const el = $('#scratch'); const w = el.offsetWidth, h = el.offsetHeight;
    if (w < 10 || h < 10) return false;
    const d = Math.min(W < 600 ? 1.5 : 2, DPR);
    el.width = Math.round(w * d); el.height = Math.round(h * d);
    let g; try { g = el.getContext('2d'); } catch { return false; }
    if (!g) return false;
    g.setTransform(d, 0, 0, d, 0, 0); g.globalCompositeOperation = 'source-over';
    const L = Math.hypot(w, h); const gr = g.createLinearGradient(0, 0, L * Math.cos(0.52), L * Math.sin(0.52));
    [[0, '#9aa1ad'], [0.35, '#eef1f6'], [0.5, '#b9bec8'], [0.62, '#f7f8fb'], [1, '#8f96a3']].forEach(([o, c]) => gr.addColorStop(o, c));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 10;
    for (let i = 0; i < 6; i++) { const x = (i / 5) * (w + h) - h; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + h, h); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.35)';
    for (let i = 0; i < 400; i++) g.fillRect(Math.random() * w, Math.random() * h, 1, 1);
    g.fillStyle = 'rgba(60,66,80,.25)';
    for (let i = 0; i < 160; i++) g.fillRect(Math.random() * w, Math.random() * h, 1, 1);
    g.font = '800 13px "Be Vietnam Pro", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#5b6270';
    g.fillText('✦ CÀO ĐỂ XEM ✦', w / 2, h / 2);
    SC.g = g; return true;
  }
  function scratchReveal() {
    if (SC.revealed || SC.my !== token) return;
    SC.revealed = true; SC.down = false;
    clearTimeout(SC.skipT);
    $('#btnScratchSkip').hidden = true;
    const hint = $('#scratchHint');
    if (hasGsap) {
      gsap.to(hint, { opacity: 0, duration: 0.3, onComplete: () => { hint.hidden = true; } });
      gsap.to('#scratch', { opacity: 0, scale: 1.04, duration: 0.5, onComplete: () => { $('#scratch').style.display = 'none'; } });
      gsap.fromTo('#bsRet', { textShadow: '0 0 0px rgba(255,211,107,0)' }, { textShadow: '0 0 18px rgba(255,190,60,1)', yoyo: true, repeat: 3, duration: 0.4 });
    } else { hint.hidden = true; $('#scratch').style.display = 'none'; }
    AU.chime(1047, 0.12);
    vib(20);
    boardTl?.play();
  }
  (() => {
    const el = $('#scratch');
    const active = () => SC.on && !SC.revealed && SC.my === token && sceneEls[cur]?.dataset.id === 'boarding';
    const loc = (e) => { const r = SC.rect; const kx = r.width ? el.offsetWidth / r.width : 1; const ky = r.height ? el.offsetHeight / r.height : 1; return { x: (e.clientX - r.left) * kx, y: (e.clientY - r.top) * ky }; };
    const stroke = (x0, y0, x1, y1) => {
      const g = SC.g; if (!g) return;
      // nét cào phải đặc hoàn toàn (paintFoil để lại strokeStyle alpha .18 → chỉ xoá được 18%/nét)
      g.globalCompositeOperation = 'destination-out'; g.strokeStyle = '#000'; g.globalAlpha = 1; g.lineWidth = 28; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.globalCompositeOperation = 'source-over';
    };
    const coverage = (force) => {
      const now = performance.now(); if (!force && now - SC.tCheck < 250) return; SC.tCheck = now;
      if (!SC.cov) SC.cov = mkCanvas(40, 24);
      const cg = SC.cov.getContext('2d', { willReadFrequently: true });
      cg.clearRect(0, 0, 40, 24); cg.drawImage(el, 0, 0, 40, 24);
      let clear = 0; const d = cg.getImageData(0, 0, 40, 24).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] < 16) clear++;
      if (clear / 960 >= 0.55) scratchReveal();
    };
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (!active()) return;
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
      SC.down = true; SC.rect = el.getBoundingClientRect(); // đo lại mỗi nét (vé đang trượt/rung)
      const p = loc(e); SC.lx = p.x; SC.ly = p.y; stroke(p.x, p.y, p.x + 0.1, p.y);
      AU.rustle();
    });
    el.addEventListener('pointermove', (e) => {
      if (!SC.down || !active()) return;
      const p = loc(e); stroke(SC.lx, SC.ly, p.x, p.y); SC.lx = p.x; SC.ly = p.y;
      const now = performance.now();
      if (now - SC.tDust > 16 && FX.sparks.length < 600) {
        SC.tDust = now;
        for (let i = 0; i < 3; i++) FX.sparks.push({ x: e.clientX, y: e.clientY, vx: rand(-1.2, 1.2), vy: rand(-1, 0.5), life: 0.8, c: Math.random() < 0.5 ? '#e6e9ef' : '#aab1bd', g: 0.14, s: rand(0.8, 1.8) });
      }
      if (now - SC.tClick > 60) { SC.tClick = now; AU.click(0.05); }
      if (now - SC.tVib > 120) { SC.tVib = now; vib(4); }
      coverage(false);
    });
    const up = () => { if (!SC.down) return; SC.down = false; if (active()) coverage(true); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    $('#btnScratchSkip').addEventListener('click', () => scratchReveal());
  })();
  S.boarding = {
    enter(tk) {
      FX.stars.speed = 0.3;
      const clock = () => { const d = new Date(); $('#clock').textContent = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
      clock(); clockTimer = setInterval(clock, 10000);
      fillBoardingPhoto();
      $$('.dboard .flap').forEach((el, i) => setTimeout(() => flapTo(el, el.dataset.t, { spin: 7, stagger: 1 }), 200 + i * 160));
      const sc = $('#scratch'); sc.style.cssText = '';
      SC.my = tk; SC.revealed = false; SC.on = false; SC.down = false; SC.g = null;
      $('#scratchHint').hidden = true; $('#btnScratchSkip').hidden = true;
      const useFoil = hasGsap && !reduce;
      if (!useFoil) { sc.style.display = 'none'; SC.revealed = true; } else {
        // phủ lớp bạc sau khi bố cục xong; khung 0×0 → thử lại 1 lần, vẫn hỏng thì bỏ lớp bạc
        requestAnimationFrame(() => {
          if (tk !== token) return;
          if (paintFoil()) { SC.on = true; return; }
          requestAnimationFrame(() => {
            if (tk !== token) return;
            if (paintFoil()) SC.on = true; else { sc.style.display = 'none'; SC.revealed = true; }
          });
        });
      }
      if (!hasGsap) { $('#bpass').style.transform = 'none'; $('#stamp').style.opacity = 1; readyIn(500); return; }
      gsap.set('#bpass', { y: 0, yPercent: -105 }); gsap.set('#stamp', { opacity: 0, scale: 3 });
      gsap.fromTo('.dboard', { y: -30, opacity: 0, rotateX: 40 }, { y: 0, opacity: 1, rotateX: 0, duration: 0.8, ease: 'power3.out' });
      boardTl = gsap.timeline({ delay: 1.6 })
        .to('#bpass', { yPercent: 0, duration: 2.4, ease: 'steps(24)', onUpdate() { if (Math.random() < 0.5) AU.click(0.09); } })
        .add(() => {
          // dừng chờ người xem cào (nếu có lớp bạc)
          if (!SC.on || SC.revealed || tk !== token) { SC.revealed = true; return; }
          boardTl.pause();
          const hint = $('#scratchHint'); hint.hidden = false; gsap.fromTo(hint, { opacity: 0, y: 8 }, { opacity: 0.85, y: 0, duration: 0.5 });
          SC.skipT = setTimeout(() => { if (tk === token && !SC.revealed) $('#btnScratchSkip').hidden = false; }, 8000);
        })
        .to('#stamp', { opacity: 0.92, scale: 1, duration: 0.22, ease: 'power4.in' }, '+=0.3')
        .add(() => {
          shakeStage(); AU.thud(1); setTimeout(() => AU.chord(523), 150);
          const r = $('#stamp').getBoundingClientRect();
          confetti(r.left + r.width / 2, r.top + r.height / 2, W < 600 ? 110 : 180);
          snowBurst(r.left + r.width / 2, r.top + r.height / 2, 30);
        })
        .add(() => setReady(true), '+=0.4');
      readyIn(20000); // lưới an toàn: nút Tiếp theo luôn hiện
    },
    leave() {
      boardTl?.kill(); clearInterval(clockTimer); clearTimeout(SC.skipT);
      SC.on = false; SC.down = false; SC.revealed = true;
      $('#scratchHint').hidden = true; $('#btnScratchSkip').hidden = true;
      window.gsap?.killTweensOf(['#scratch', '#bsRet', '#scratchHint']);
      const sc = $('#scratch'); sc.width = 0; sc.height = 0; SC.g = null; // trả bộ nhớ canvas
      if (SC.cov) { SC.cov.width = 0; SC.cov.height = 0; SC.cov = null; }
    },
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
      if (!audioArmed) { audioArmed = true; startStoryAudio(); }
      else armAudio();
      playMp3Track();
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
        status.textContent = 'Đã hạ cánh an toàn ✔'; AU.jet(false); AU.thud(0.6); setTimeout(() => AU.chord(659), 250);
        if (hasGsap) gsap.fromTo('#landed', { scale: 2.5, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.5, ease: 'back.out(2)' });
        else $('#landed').style.opacity = 1;
        for (let i = 0; i < 4; i++) setTimeout(() => launch(rand(W * 0.2, W * 0.8), rand(H * 0.15, H * 0.4)), i * 300);
        setReady(true);
      };
      setTimeout(() => { if (tk === token) { AU.jet(true); flightRaf = requestAnimationFrame(step); } }, 1700);
    },
    leave() { cancelAnimationFrame(flightRaf); globe?.pauseAnimation?.(); AU.jet(false); },
  };

  /* ================= 7. Moskva tuyết ================= */
  (() => { const f = $('.frost'); f.innerHTML = [...f.textContent].map((c) => `<span class="w">${c}</span>`).join(''); })();
  S.moscow = {
    enter() {
      FX.stars.speed = 0.08; FX.snow.rate = 2.6; FX.fade = 1; tween(SKY, { alpha: 0.35, duration: 1.5 }); AU.wind(true); setTimeout(() => AU.chord(440), 900);
      if (hasGsap) {
        gsap.timeline()
          .fromTo('.kremlin', { yPercent: 100 }, { yPercent: 0, duration: 1.4, ease: 'expo.out' }, 0)
          .fromTo('.aurora', { opacity: 0 }, { opacity: 0.75, duration: 2 }, 0)
          .fromTo('.weather', { y: -20, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6 }, 0.4)
          .fromTo('.frost .w', { y: -120, opacity: 0, rotate: () => rand(-40, 40) }, { y: 0, opacity: 1, rotate: 0, duration: 1, stagger: 0.08, ease: 'bounce.out' }, 0.6)
          .fromTo('.msk-text .ln', { opacity: 0, y: 20, ...fb(8) }, { opacity: 1, y: 0, ...fb(0), duration: 0.9, stagger: 0.7 }, 1.6);
      }
      readyIn(3500);
    },
    leave() { FX.snow.rate = 0; FX.fade = 0.35; AU.wind(false); },
  };
  $('.scene[data-id="moscow"]').addEventListener('pointerdown', (e) => snowBurst(e.clientX, e.clientY, 40));

  /* ================= 8. Lá thư ================= */
  const LETTER = () => (store.get('letter', null) || [
    `Gửi ${cfg.friend},`,
    'Cấp ba học cùng nhau mà nhạt nhẽo như người dưng, chẳng ngờ lên đại học tự nhiên hợp cạ, dính nhau thành hội bốn đứa đi đâu cũng có mặt. Nghĩ lại mấy năm qua toàn những trò tào lao mà vui: từ cái kèo thịt xiên nướng vỉa hè đều như vắt chanh mỗi tuần, những buổi tự nhiên nổi hứng lượn lờ đón gió thu Hà Nội, cho tới màn "phổ cập" chửi bậy chẳng cần giữ kẽ — nghe thì bỗ bã nhưng lại là thứ gắn kết cả lũ nhất.',
    'Mai mày xách balo sang tận nước Nga xa xôi để rèn luyện rồi. Bên đó chỉ có tuyết trắng với hàng bạch dương, thiếu hẳn mấy quán thịt xiên nghi ngút khói và ba đứa ở nhà luôn sẵn sàng tấu hài. Nhớ giữ vững tác phong "bộ đội chính quy, tinh nhuệ, đúng giờ" nhé, đừng có sang bển lại quen thói giờ cao su ở nhà kẻo ăn kỷ luật ngập mặt đấy!',
    'Trời Nga lạnh buốt, sang đó nhớ mặc thật ấm, giữ gìn sức khỏe. Bên đó có vấn đề gì cứ gọi cho bọn tao, tuy không giúp được nhiều nhưng chắc chắn hóng được! Cứ vững vàng rèn luyện cho thật rực rỡ, ở đây lúc nào cũng có ba đứa bạn thân chờ ngày đồng chí hoàn thành nhiệm vụ trở về, để lại kéo nhau ra làm vài chục xiên thịt nướng cho bõ những ngày xa cách. Thượng lộ bình an!',
    `— ${cfg.me}\nĐức Chung · Từ Trường · Từ Toàn`,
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
        AU.rustle();
        await gsap.to('.e-flap', { transform: 'perspective(900px) rotateX(180deg)', duration: 0.7, ease: 'power2.inOut' });
        AU.rustle();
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
        txt.textContent += full[i]; if (i % 2 === 0 && full[i] !== ' ') AU.click(0.035);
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
    if (!sparkRoom(3)) return;
    for (let i = 0; i < 3; i++) FX.sparks.push({ x: r.left + rand(-4, 4), y: r.top + rand(-4, 4), vx: rand(-1, 1), vy: rand(-1, 1), life: 0.9, c: '#ffd36b', g: 0, s: rand(1, 2.4) });
  };

  /* --- Tia sáng thể tích (god rays) từ ngôi sao vàng: mờ nhẹ khi đi, rực nhất khi trở về.
         Vật che (3 sao còn lại, tên, chú thích) đo 1 lần rồi lưu — không đọc layout mỗi khung. */
  const GR = { int: 0, decay: 0.5, bufs: null, ctxs: null, base: null, occ: null };
  function grBufs() {
    const w = Math.ceil(W / 4), h = Math.ceil(H / 4);
    if (!GR.bufs || GR.bufs[0].width !== w || GR.bufs[0].height !== h) {
      GR.bufs = [0, 1, 2].map(() => mkCanvas(w, h)); GR.ctxs = GR.bufs.map((c) => c.getContext('2d'));
    }
  }
  function grRelease() { if (GR.bufs) GR.bufs.forEach((c) => { c.width = 0; c.height = 0; }); GR.bufs = null; GR.ctxs = null; }
  function grCache() {
    const me = $('.star4.me'); const r = me.getBoundingClientRect();
    GR.base = { x: r.left - (Number(gsap.getProperty(me, 'x')) || 0), y: r.top - (Number(gsap.getProperty(me, 'y')) || 0) };
    GR.occ = {
      stars: $$('.star4:not(.me)').map((s) => { const q = s.getBoundingClientRect(); return [q.left, q.top]; }),
      labels: $$('.star4:not(.me) span').map((s) => s.getBoundingClientRect()),
      cap: $('#f4Cap').getBoundingClientRect(),
    };
  }
  const godTick = () => {
    if (GR.int < 0.01 || !GR.base || !GR.occ) return;
    grBufs();
    const [A] = GR.ctxs; const w = GR.bufs[0].width, h = GR.bufs[0].height;
    const me = $('.star4.me');
    const L = { x: (GR.base.x + (Number(gsap.getProperty(me, 'x')) || 0)) / 4, y: (GR.base.y + (Number(gsap.getProperty(me, 'y')) || 0)) / 4 };
    // 1) bộ đệm che khuất: nền đen + nguồn sáng + vật che màu đen
    A.setTransform(1, 0, 0, 1, 0, 0); A.globalCompositeOperation = 'source-over'; A.globalAlpha = 1;
    A.fillStyle = '#000'; A.fillRect(0, 0, w, h);
    const rad = 10 + 14 * Math.min(1.2, GR.int);
    const g = A.createRadialGradient(L.x, L.y, 0, L.x, L.y, rad);
    g.addColorStop(0, '#fff'); g.addColorStop(0.25, 'rgba(255,240,200,.9)'); g.addColorStop(1, 'rgba(255,240,200,0)');
    A.fillStyle = g; A.fillRect(L.x - rad, L.y - rad, rad * 2, rad * 2);
    A.fillStyle = '#000';
    for (const [x, y] of GR.occ.stars) { A.beginPath(); A.arc(x / 4, y / 4, 2.4, 0, 6.283); A.fill(); }
    for (const r of GR.occ.labels) A.fillRect(r.left / 4 - 1, r.top / 4 - 1, r.width / 4 + 2, r.height / 4 + 2);
    const cr = GR.occ.cap; A.globalAlpha = 0.7; A.fillRect(cr.left / 4, cr.top / 4, cr.width / 4, cr.height / 4); A.globalAlpha = 1;
    // 2) làm nhoè hướng tâm kiểu ping-pong, mỗi lượt nhân đôi độ dài tia
    let si = 0; let di = 1;
    for (const s of [1.06, 1.12, 1.25, 1.5]) {
      const src = GR.bufs[si]; const D = GR.ctxs[di];
      D.setTransform(1, 0, 0, 1, 0, 0); D.globalAlpha = 1; D.globalCompositeOperation = 'source-over';
      D.clearRect(0, 0, w, h); D.drawImage(src, 0, 0);
      D.globalCompositeOperation = 'lighter'; D.globalAlpha = GR.decay;
      D.setTransform(s, 0, 0, s, L.x * (1 - s), L.y * (1 - s)); D.drawImage(src, 0, 0);
      D.setTransform(1, 0, 0, 1, 0, 0); D.globalAlpha = 1; D.globalCompositeOperation = 'source-over';
      si = di; di = di === 1 ? 2 : 1;
    }
    // 3) nhuộm vàng ấm rồi cộng sáng lên bầu trời
    const T = GR.ctxs[si]; T.globalCompositeOperation = 'multiply'; T.fillStyle = '#ffd690'; T.fillRect(0, 0, w, h); T.globalCompositeOperation = 'source-over';
    sctx.globalCompositeOperation = 'lighter'; sctx.globalAlpha = Math.min(1, GR.int * 0.9);
    sctx.drawImage(GR.bufs[si], 0, 0, W, H);
    sctx.globalAlpha = 1; sctx.globalCompositeOperation = 'source-over';
  };

  /* --- Trái tim ghép từ ảnh thật (polaroid nhỏ), đập 2 nhịp như tim thật. Ảnh vẽ từ sprite nhỏ dựng sẵn lúc rảnh. */
  const HEART = { on: false, t0: 0, alpha: 1, tiles: [], spr: [], big: [], cs: 0, C: null, HW: 0, path: null, beatN: -1, beats: 0, building: null, lastBeat: 1 };
  const heartCell = () => (W < 600 ? 58 : 72);
  function buildHeartSprites() {
    const cs = heartCell();
    if (HEART.building && HEART.cs === cs) return HEART.building;
    HEART.cs = cs;
    HEART.building = (async () => {
      const d = DPR; // DPR đã giới hạn 2 → sprite khớp điểm ảnh thật, không bị mờ
      await Promise.race([THUMBS, sleep(8000)]);
      const ok = photos.filter((p) => p.thumbOk); const pool = ok.length ? ok : photos; // không giải mã ảnh gốc khi đã có ảnh thu nhỏ
      const S1 = Math.ceil(cs * d); const S2 = Math.ceil(cs * 2.2 * d);
      const spr = []; const big = [];
      for (const ph of pool.slice(0, 16)) {
        let img;
        try { img = await loadImg(ph.thumbOk ? ph.thumb : (ph.thumb || ph.src)); } catch { continue; }
        const iw = img.naturalWidth, ih = img.naturalHeight; if (!iw || !ih) continue;
        const m = Math.min(iw, ih); const sx = (iw - m) / 2; const sy = (ih - m) / 2;
        const mk = (S) => {
          const c = mkCanvas(S, S); const g = c.getContext('2d'); const b = Math.max(2, Math.round(S * 0.045));
          g.fillStyle = '#fbf7ee'; g.fillRect(0, 0, S, S); // viền polaroid
          g.imageSmoothingQuality = 'high'; g.drawImage(img, sx, sy, m, m, b, b, S - 2 * b, S - 2 * b);
          return c;
        };
        spr.push(mk(S1)); big.push(mk(S2));
        img.src = ''; // thả ảnh gốc, chỉ giữ sprite nhỏ
      }
      HEART.spr = spr; HEART.big = big;
      return spr.length;
    })().catch(() => 0);
    return HEART.building;
  }
  function heartLayout() {
    const r = $('#stars4').getBoundingClientRect();
    const C = { x: r.left + r.width / 2, y: r.top + r.height / 2 + r.height * 0.1 };
    const HW = Math.min(W * 0.92, 440); const k = HW / 34;
    const raw = [];
    for (let i = 0; i < 120; i++) {
      const t = (i / 120) * Math.PI * 2;
      raw.push([16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]);
    }
    const minY = Math.min(...raw.map((p) => p[1])); const maxY = Math.max(...raw.map((p) => p[1])); const midY = (minY + maxY) / 2;
    const poly = raw.map(([x, y]) => [C.x + x * k, C.y + (y - midY) * k]);
    const path = new Path2D(); poly.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y))); path.closePath();
    const inside = (x, y) => {
      let c = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i]; const [xj, yj] = poly[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      }
      return c;
    };
    const cs = HEART.cs; const xs = poly.map((p) => p[0]); const ys = poly.map((p) => p[1]);
    const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
    const cols = Math.floor((bx1 - bx0) / cs); const rows = Math.floor((by1 - by0) / cs);
    const ox = bx0 + ((bx1 - bx0) - cols * cs) / 2 + cs / 2; const oy = by0 + ((by1 - by0) - rows * cs) / 2 + cs / 2;
    let cells = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const x = ox + i * cs; const y = oy + j * cs; if (inside(x, y)) cells.push([x, y]); }
    const cap = Math.max(8, Math.round(24 * Q.mul));
    if (cells.length > cap) cells = capShuffle(cells, cap);
    const n = HEART.spr.length; const order = capShuffle([...Array(n).keys()], n); // mỗi ảnh xuất hiện ít nhất 1 lần
    HEART.tiles = cells.map(([hx, hy], i) => ({
      hx, hy, bi: order[i % n], sx0: rand(-W * 0.3, W * 1.3), sy0: Math.random() < 0.5 ? -cs * 2 : H + cs * 2,
      rot0: rand(-3, 3), rotE: rand(-0.16, 0.16), delay: (Math.hypot(hx - C.x, hy - C.y) / HW) * 0.6, zoom: 1, cx: hx, cy: hy,
    }));
    Object.assign(HEART, { C, HW, path, beatN: -1, beats: 0 });
  }
  const heartTick = (dt, t) => {
    if (!HEART.on || !HEART.tiles.length) return;
    const el = t - HEART.t0; const C = HEART.C; const cs = HEART.cs;
    const ph = (el % 1050) / 1050;
    const beat = reduce ? 1 : 1 + 0.055 * Math.exp(-((ph / 0.07) ** 2)) + 0.035 * Math.exp(-(((ph - 0.24) / 0.07) ** 2));
    HEART.lastBeat = beat;
    const bn = Math.floor(el / 1050);
    if (!reduce && el > 1400 && bn !== HEART.beatN) { HEART.beatN = bn; if (HEART.beats++ < 6) { AU.thud(0.18); vib([12, 90, 18]); } }
    let zt = null;
    const put = (x, y, rot, sc) => { const co = Math.cos(rot) * sc, si = Math.sin(rot) * sc; sctx.setTransform(DPR * co, DPR * si, -DPR * si, DPR * co, DPR * x, DPR * y); };
    sctx.globalCompositeOperation = 'source-over';
    for (const tl of HEART.tiles) {
      const p = reduce ? 1 : clamp((el / 1000 - tl.delay) / 0.9, 0, 1);
      if (p <= 0) continue;
      const e = 1 - (1 - p) ** 3;
      const x = tl.sx0 + (tl.hx - tl.sx0) * e; const y = tl.sy0 + (tl.hy - tl.sy0) * e - Math.sin(e * Math.PI) * 60;
      tl.rot = tl.rot0 * (1 - e) + tl.rotE * e;
      tl.cx = C.x + (x - C.x) * beat; tl.cy = C.y + (y - C.y) * beat;
      if (tl.zoom > 1.01) { zt = tl; continue; }
      put(tl.cx, tl.cy, tl.rot, beat);
      sctx.globalAlpha = HEART.alpha * 0.62 * Math.min(1, p * 2);
      const sp = HEART.spr[tl.bi]; if (!sp) continue;
      sctx.drawImage(sp, -cs / 2, -cs / 2, cs, cs);
    }
    const landed = reduce || el > 1700;
    if (landed) {
      // viền vàng + vệt sáng quét qua trái tim
      sctx.setTransform(DPR * beat, 0, 0, DPR * beat, DPR * C.x * (1 - beat), DPR * C.y * (1 - beat));
      sctx.globalAlpha = 0.7 * HEART.alpha; sctx.strokeStyle = '#ffd36b'; sctx.lineWidth = 2 / beat; sctx.stroke(HEART.path);
      if (!reduce) {
        sctx.save(); sctx.clip(HEART.path); sctx.globalCompositeOperation = 'lighter';
        const sx = C.x - HEART.HW / 2 + ((t / 3000) % 1.4) * HEART.HW * 1.2;
        const g = sctx.createLinearGradient(sx - 30, 0, sx + 30, 0);
        g.addColorStop(0, 'rgba(255,230,170,0)'); g.addColorStop(0.5, 'rgba(255,230,170,.35)'); g.addColorStop(1, 'rgba(255,230,170,0)');
        sctx.globalAlpha = HEART.alpha; sctx.fillStyle = g; sctx.fillRect(sx - 30, 0, 60, H);
        sctx.restore();
      }
    }
    if (zt) {
      // ảnh được chạm: phóng to, kéo vào trong màn hình cho dễ xem
      const z = zt.zoom; const half = (cs * z) / 2 + 10; const k = (z - 1) / 1.2;
      const x = zt.cx + (clamp(zt.cx, half, W - half) - zt.cx) * k; const y = zt.cy + (clamp(zt.cy, half + 40, H - half - 90) - zt.cy) * k;
      put(x, y, zt.rot * (1 - k), z);
      sctx.globalAlpha = HEART.alpha * (0.62 + 0.38 * Math.min(1, k));
      const zs = HEART.big[zt.bi] || HEART.spr[zt.bi]; if (zs) sctx.drawImage(zs, -cs / 2, -cs / 2, cs, cs);
    }
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0); sctx.globalAlpha = 1; sctx.globalCompositeOperation = 'source-over';
  };
  $('.scene[data-id="f4"]').addEventListener('pointerdown', (e) => {
    if (!HEART.on || !hasGsap || e.target.closest('button')) return;
    const b = HEART.lastBeat; let best = null; let bd = HEART.cs * 0.6 * b;
    for (const tl of HEART.tiles) { const d = Math.hypot(e.clientX - tl.cx, e.clientY - tl.cy); if (d < bd) { bd = d; best = tl; } }
    if (!best) return;
    HEART.tiles.forEach((tl) => { if (tl !== best && tl.zoom > 1) { gsap.killTweensOf(tl); gsap.to(tl, { zoom: 1, duration: 0.25 }); } });
    gsap.killTweensOf(best);
    gsap.timeline().to(best, { zoom: 2.2, duration: 0.35, ease: 'back.out(2)' }).to(best, { zoom: 1, duration: 0.4, ease: 'power2.inOut' }, '+=1.2');
    AU.chime(880 + Math.random() * 440, 0.08, 1);
  });

  S.f4 = {
    enter(tk) {
      FX.stars.speed = 0.15; FX.bloom = !reduce; FX.bloomAmt = 0.8;
      const scene = $('.scene[data-id="f4"]'); scene.classList.remove('heart-on');
      HEART.on = false; GR.int = 0;
      if (photos.length) buildHeartSprites(); // thường đã dựng sẵn lúc rảnh
      const nm = cfg.friend;
      if (!hasGsap) { setCap(`F4 — MÃI ĐỦ BỘ ✊<span class="sm">Chỗ của ${nm} vẫn luôn để trống chờ ngày về</span>`); readyIn(500); return; }
      const me = $('.star4.me'); const others = $$('.star4:not(.me)');
      gsap.set('.star4', { scale: 0, opacity: 1, x: 0, y: 0 }); gsap.set('#cLines line', { strokeDashoffset: 1, opacity: 1 });
      $('#f4Cap').innerHTML = '';
      const away = () => { const r = me.getBoundingClientRect(); return { x: W + 80 - r.left, y: -r.top - 80 }; };
      const rays = !reduce;
      const startHeart = () => {
        if (tk !== token) return false;
        if (HEART.spr.length < 3) return false;
        heartLayout(); if (!HEART.tiles.length) return false;
        HEART.t0 = performance.now(); HEART.alpha = 1; HEART.on = true;
        FX.skyTickers.add(heartTick); scene.classList.add('heart-on');
        if (!reduce) [0, 1, 2, 3, 4, 5].forEach((i) => setTimeout(() => { if (tk === token) AU.click(0.08); }, 400 + i * 120));
        return true;
      };
      f4Tl = gsap.timeline()
        .to('.star4', { scale: 1, duration: 0.8, stagger: 0.25, ease: 'back.out(3)' }, 0.2)
        .to('#cLines line', { strokeDashoffset: 0, duration: 0.6, stagger: 0.2 }, 1.2)
        .add(() => setCap('F4 Thường Tín<span class="sm">Quỳnh Trang · Đức Chung · Từ Trường · Từ Toàn<br>bốn đứa, một hội, chung một bầu trời</span>'), 1.4)
        .add(() => [0, 1, 2, 3].forEach((i) => setTimeout(() => AU.chime([523, 659, 784, 1047][i], 0.1), i * 250)), 0.2)
        .to('#cLines line.to-me', { opacity: 0, duration: 0.4 }, 4.4)
        .add(() => { FX.bloom = false; if (rays) { grCache(); FX.skyTickers.add(godTick); } }, 4.4)
        .add(() => { FX.tickers.add(trailTick); AU.whoosh(1.8, 0.45); }, 4.5)
        .to(me, { x: () => away().x, y: () => away().y, scale: 0.3, duration: 1.8, ease: 'power2.in' }, 4.5)
        .to(others, { opacity: 0.35, duration: 1 }, 4.8)
        .add(() => { FX.tickers.delete(trailTick); setCap(`Từ hôm nay, F4 tạm thời thành F3…<span class="sm">${nm} bay đi xa rồi, Chung · Trường · Toàn ở lại chờ</span>`); }, 6.3)
        .add(() => setCap('…nhưng chỉ là <span class="gold">TẠM THỜI</span> thôi!'), 9)
        .add(() => { FX.tickers.add(trailTick); AU.rise(1.3, 0.35); }, 10.2)
        .to(me, { x: 0, y: 0, scale: 1.6, duration: 1.4, ease: 'power3.out' }, 10.2)
        .add(() => { if (rays) grCache(); }, 10.6)
        .add(() => {
          FX.tickers.delete(trailTick); shakeStage(); AU.thud(1); AU.chord(523); meteorShower(10, 110);
          const r = me.getBoundingClientRect();
          if (!startHeart()) burst(r.left, r.top, '#ffd36b', 'heart'); // dự phòng: trái tim pháo hoa như cũ
          for (let i = 0; i < 3; i++) setTimeout(() => launch(rand(W * 0.2, W * 0.8), rand(H * 0.1, H * 0.35)), 200 + i * 350);
        }, 11.5)
        .to(me, { scale: 1, duration: 0.6, ease: 'elastic.out(1, .4)' }, 11.6)
        .to(others, { opacity: 1, duration: 0.4 }, 11.6)
        .to(others, { scale: 1.3, duration: 0.4, yoyo: true, repeat: 1, ease: 'power2.out' }, 11.6)
        .to('#cLines line.to-me', { opacity: 1, strokeDashoffset: 0, duration: 0.6 }, 11.7)
        .add(() => setCap(`F4 — MÃI ĐỦ BỘ ✊<span class="sm">Chỗ của ${nm} vẫn luôn để trống chờ ngày về</span>`), 11.8)
        .add(() => setReady(true), 12.6);
      if (rays) {
        // đi: loé nhẹ, ngắn · về: rực rỡ nhất
        f4Tl.fromTo(GR, { int: 0 }, { int: 0.5, duration: 0.6, ease: 'power2.out' }, 4.4)
          .to(GR, { int: 0, duration: 1.0, ease: 'power1.in' }, 5.2)
          .to(GR, { int: 1.2, duration: 0.5, ease: 'power2.out' }, 10.6)
          .to(GR, { int: 0, duration: 1.6, ease: 'power1.in' }, 12.2);
      }
    },
    leave() {
      f4Tl?.kill(); FX.tickers.delete(trailTick);
      FX.skyTickers.delete(godTick); FX.skyTickers.delete(heartTick);
      window.gsap?.killTweensOf(GR); window.gsap?.killTweensOf(HEART.tiles);
      GR.int = 0; HEART.on = false; HEART.tiles.forEach((tl) => { tl.zoom = 1; });
      grRelease();
      $('.scene[data-id="f4"]').classList.remove('heart-on');
      // chòm sao ở lại trên bầu trời cho 2 màn cuối
      SKY.constel = { a: 0, flare: 0 }; tween(SKY.constel, { a: 1, duration: 1.6, delay: 0.6 });
    },
  };

  /* ================= 10. Đếm ngược + thả đèn trời ================= */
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

  // --- Sprite đèn trời (vẽ sẵn 1 lần, không dùng shadowBlur)
  const LS = { on: null, off: null, plain: null, glow: null, named: [] };
  function lanternSprite(lit, label) {
    const K = 2; const c = mkCanvas(64 * K, 84 * K); const g = c.getContext('2d'); g.scale(K, K);
    const body = new Path2D();
    body.moveTo(15, 6); body.lineTo(49, 6); body.quadraticCurveTo(58, 36, 55, 66); body.lineTo(9, 66); body.quadraticCurveTo(6, 36, 15, 6); body.closePath();
    const gr = g.createLinearGradient(0, 6, 0, 66);
    if (lit) { gr.addColorStop(0, '#ffe3a3'); gr.addColorStop(0.45, '#ffab4a'); gr.addColorStop(1, '#e0571f'); } else { gr.addColorStop(0, '#6b3a22'); gr.addColorStop(1, '#3a1d10'); }
    g.fillStyle = gr; g.fill(body);
    if (lit) {
      g.save(); g.clip(body); g.globalCompositeOperation = 'lighter';
      const rg = g.createRadialGradient(32, 56, 0, 32, 56, 22); rg.addColorStop(0, 'rgba(255,250,220,.8)'); rg.addColorStop(1, 'rgba(255,250,220,0)');
      g.fillStyle = rg; g.fillRect(0, 0, 64, 84); g.restore();
    }
    g.strokeStyle = lit ? 'rgba(170,70,20,.3)' : 'rgba(0,0,0,.3)'; g.lineWidth = 1;
    [24, 32, 40].forEach((x) => { g.beginPath(); g.moveTo(x, 7); g.lineTo(x + (x - 32) * 0.25, 65); g.stroke(); });
    g.fillStyle = lit ? '#7a2e12' : '#24120a'; g.fillRect(9, 64, 46, 3); g.fillRect(27, 67, 10, 5);
    if (label) {
      g.font = '800 10px "Be Vietnam Pro", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = lit ? 'rgba(130,35,10,.8)' : 'rgba(255,200,150,.35)'; g.fillText(label, 32, 38);
    }
    return c;
  }
  function lanternSprites() {
    if (LS.on) return;
    LS.on = lanternSprite(true, 'F4'); LS.off = lanternSprite(false, 'F4'); LS.plain = lanternSprite(true, '');
    LS.named = ['Chung', 'Trường', 'Toàn'].map((n) => lanternSprite(true, n));
    const c = mkCanvas(128, 128); const g = c.getContext('2d');
    const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64); rg.addColorStop(0, 'rgba(255,170,80,.55)'); rg.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128); LS.glow = c;
  }

  const LN = { list: [], queue: [], hold: 0, holding: false, paused: false, phase: 'idle', nextBeat: 0, total: 0, done: 0, dash: 1, base: null, advanced: false, lastChime: 0 };
  const lnPos = () => ({ x: LN.base.x, y: LN.base.y + (hasGsap ? Number(gsap.getProperty('#lanternHold', 'y')) || 0 : 0) });
  function lanternStar(L) {
    LN.done++;
    const have = SKY.stars.reduce((n, st) => n + (st.lantern ? 1 : 0), 0);
    if (have < 40) SKY.stars.push({ x: L.x / W, y: L.y / H, z: 0.5, r: 1.8, c: 4, ph: rand(0, 6.28), sp: rand(0.0015, 0.003), flare: Math.random() < 0.35, lantern: true });
    if (sparkRoom(8)) for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; FX.sparks.push({ x: L.x, y: L.y, vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 1.6, life: 0.8, c: '#ffd36b', g: 0, s: 1.3 }); }
    const now = performance.now();
    if (now - LN.lastChime > 140) { LN.lastChime = now; AU.chime(rand(700, 1400), 0.05, 1.4); }
  }
  function lanternFinish() {
    if (LN.advanced) return;
    LN.advanced = true; AU.chime(1568, 0.12, 2.6);
    const my = token; setTimeout(() => { if (my === token) goNext(); }, 1100);
  }
  const lanternTick = (dt, t) => {
    const k = dt / 16.7;
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    if (LN.phase === 'charge' && LN.base) {
      LN.hold = LN.holding ? Math.min(1, LN.hold + dt / 1600) : Math.max(0, LN.hold - dt / (LN.paused ? 4000 : 800));
      const off = 1 - LN.hold;
      if (Math.abs(off - LN.dash) > 0.005) { LN.dash = off; $('#lhFill').style.strokeDashoffset = off.toFixed(3); }
      const p = lnPos(); const h = LN.hold; const fl = 1 + Math.sin(t * 0.03) * 0.1;
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.2 + 0.8 * h;
      const gs = 90 + 70 * h; ctx.drawImage(LS.glow, p.x - gs / 2, p.y - gs / 2, gs, gs);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1 - h; ctx.drawImage(LS.off, p.x - 29, p.y - 40, 58, 76);
      ctx.globalAlpha = h; ctx.drawImage(LS.on, p.x - 29, p.y - 40, 58, 76);
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.45 + 0.55 * h;
      const fw = 16 * fl * (0.6 + 0.6 * h); const fh = 24 * fl * (0.6 + 0.6 * h);
      ctx.drawImage(LS.glow, p.x - fw / 2, p.y + 22 - fh / 2, fw, fh);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      if (LN.holding && t > LN.nextBeat) { AU.thud(0.2 + 0.3 * h); vib(Math.round(15 + 25 * h)); LN.nextBeat = t + 700 - 450 * h; }
      if (LN.hold >= 1) releaseLantern();
    }
    if (LN.phase === 'fly') {
      const now = performance.now();
      while (LN.queue.length && LN.queue[0].at <= now) LN.list.push(LN.queue.shift());
      for (let i = LN.list.length - 1; i >= 0; i--) {
        const L = LN.list[i];
        L.y -= L.vy * dt * 0.06; L.x += Math.sin(t * 0.0008 + L.ph) * 0.4 * k;
        const q = clamp((L.y0 - L.y) / (L.y0 - L.yEnd), 0, 1);
        if (q >= 1) { lanternStar(L); LN.list.splice(i, 1); continue; }
        const sc = L.sc0 * (1 - 0.78 * q);
        const a = (0.85 + 0.15 * Math.sin(t * 0.007 + L.ph)) * Math.min(1, (1 - q) / 0.18);
        ctx.setTransform(DPR * sc, 0, 0, DPR * sc, DPR * L.x, DPR * L.y);
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * 0.8; ctx.drawImage(LS.glow, -64, -64, 128, 128);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a; ctx.drawImage(L.spr, -32, -42, 64, 84);
      }
      // luôn trả lại trạng thái chuẩn cho các hiệu ứng #fx khác
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      if (!LN.advanced && !LN.queue.length && LN.total && LN.done >= LN.total * 0.8) lanternFinish();
    }
  };
  function spawnLanterns(n) {
    const now = performance.now(); const named = [2, 5, 8];
    for (let i = 0; i < n; i++) {
      const ni = named.indexOf(i); const y0 = H + 40 + rand(0, 30);
      LN.queue.push({
        at: now + (i / n) * 2500, x: rand(W * 0.06, W * 0.94), y: y0, y0, yEnd: rand(H * 0.06, H * 0.42), vy: rand(1.5, 2.6), ph: rand(0, 6.28),
        sc0: ni >= 0 ? rand(0.85, 0.95) : rand(0.35, 0.8), spr: ni >= 0 ? LS.named[ni] : LS.plain,
      });
    }
  }
  function releaseLantern() {
    if (LN.phase !== 'charge') return;
    LN.phase = 'fly'; LN.holding = false;
    FX.fade = 1; // #fx xoá sạch mỗi khung → đèn bay không để lại bóng ma
    const p = lnPos();
    LN.list.push({ x: p.x, y: p.y, y0: p.y, yEnd: H * 0.13, vy: 1.9, ph: 0, sc0: 0.9, spr: LS.on });
    const n = Math.round((W < 600 ? 24 : 40) * Q.mul);
    spawnLanterns(n); LN.total = n + 1;
    const lh = $('#lanternHold');
    gsap.to(lh, { opacity: 0, scale: 0.8, duration: 0.4, onComplete: () => { lh.hidden = true; } });
    gsap.to(['.scene[data-id="promise"] .kicker', '#cd', '.trip', '#tripText'], { opacity: 0.15, duration: 0.8 });
    AU.rise(2.5, 0.18); setTimeout(() => AU.chord(523), 600); vib(40);
    const wt = $('#wishText'); wt.textContent = `Mỗi chiếc đèn là một điều ước cho ${cfg.friend} ở Moskva`;
    gsap.fromTo(wt, { clipPath: 'inset(0 100% 0 0)', opacity: 1 }, { clipPath: 'inset(0 0% 0 0)', duration: 1.2, delay: 0.4, ease: 'power2.out' });
    const my = token; setTimeout(() => { if (my === token) lanternFinish(); }, 9000);
  }
  function showLanternHold() {
    lanternSprites();
    const lh = $('#lanternHold'); lh.hidden = false; $('#lhText').textContent = 'Giữ để thắp đèn 🏮';
    LN.phase = 'charge'; LN.hold = 0; LN.dash = 1; $('#lhFill').style.strokeDashoffset = '1';
    gsap.set(lh, { y: 40, opacity: 0, scale: 1 });
    const r = $('#lanternHold svg').getBoundingClientRect();
    LN.base = { x: r.left + r.width / 2, y: r.top + r.height / 2 - 40 };
    gsap.to(lh, { y: 0, opacity: 1, duration: 0.6, ease: 'back.out(2)' });
    FX.tickers.add(lanternTick);
    const my = token; setTimeout(() => { if (my === token && LN.phase === 'charge') releaseLantern(); }, 12000); // không ai giữ → tự thả
  }
  (() => {
    const lh = $('#lanternHold');
    lh.addEventListener('contextmenu', (e) => e.preventDefault());
    lh.addEventListener('pointerdown', (e) => {
      if (LN.phase !== 'charge') return;
      e.preventDefault();
      try { lh.setPointerCapture(e.pointerId); } catch { /* bỏ qua */ }
      LN.holding = true; LN.paused = false; LN.nextBeat = 0; $('#lhText').textContent = 'Giữ thêm chút nữa…';
    });
    lh.addEventListener('pointerup', () => {
      if (LN.phase !== 'charge') return;
      LN.holding = false;
      if (LN.hold > 0.95) releaseLantern(); else $('#lhText').textContent = 'Giữ để thắp đèn 🏮';
    });
    // bị huỷ (Android nhấn giữ…): chỉ tạm dừng, giữ nguyên mức đã nạp
    lh.addEventListener('pointercancel', () => { LN.holding = false; LN.paused = true; });
  })();
  const PROMISE_DIM = ['.scene[data-id="promise"] .kicker', '#cd', '.trip', '#tripText'];
  S.promise = {
    enter() {
      FX.stars.speed = 0.3; tickCd(); cdTimer = setInterval(tickCd, 1000);
      Object.assign(LN, { list: [], queue: [], hold: 0, holding: false, paused: false, phase: 'idle', total: 0, done: 0, advanced: false, dash: 1, base: null });
      FX.tickers.delete(lanternTick);
      $('#lanternHold').hidden = true; $('#lhFill').style.strokeDashoffset = '1';
      const wt = $('#wishText'); wt.textContent = ''; wt.style.clipPath = '';
      $('#btnPinky').style.display = '';
      FX.fade = 0.6; FX.bloom = !reduce; FX.bloomAmt = 1;
      if (hasGsap) {
        gsap.set(['#btnPinky', '#lanternHold', '#wishText', ...PROMISE_DIM], { clearProps: 'opacity,transform' });
        gsap.fromTo('.cd > div', { y: 60, opacity: 0, rotateX: -90 }, { y: 0, opacity: 1, rotateX: 0, duration: 0.9, stagger: 0.12, ease: 'back.out(1.6)' });
        gsap.fromTo('.trip', { scaleX: 0 }, { scaleX: 1, duration: 1, delay: 0.6, ease: 'power3.out' });
        gsap.fromTo('#btnPinky', { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.8, delay: 1.1, ease: 'elastic.out(1, .5)' });
      }
      readyIn(1200);
    },
    leave() {
      clearInterval(cdTimer); FX.tickers.delete(lanternTick);
      LN.list.length = 0; LN.queue.length = 0; LN.phase = 'idle'; LN.holding = false;
      FX.fade = 0.35;
      window.gsap?.killTweensOf(['#lanternHold', '#wishText', '#btnPinky', ...PROMISE_DIM]);
    },
  };
  $('#btnPinky').addEventListener('click', (e) => {
    if (sceneEls[cur]?.dataset.id !== 'promise' || LN.phase !== 'idle') return;
    LN.phase = 'wait';
    burst(e.clientX, e.clientY - 40, '#ff9ad5', 'heart'); confetti(e.clientX, e.clientY, 120); shakeStage(); AU.chord(587); meteorShower(8, 90);
    const my = token;
    if (reduce || !hasGsap) {
      // giảm chuyển động: không thả đèn, chỉ hiện lời ước rồi sang màn cuối
      $('#wishText').textContent = `Mỗi điều ước đều gửi tới ${cfg.friend} ở Moskva`;
      setTimeout(() => { if (my === token) goNext(); }, 2500);
      return;
    }
    gsap.to('#btnPinky', { scale: 0, opacity: 0, duration: 0.4, onComplete: () => { $('#btnPinky').style.display = 'none'; } });
    setTimeout(() => { if (my === token) showLanternHold(); }, 1200); // nghỉ 0.8s giữa hai cử chỉ
  });

  /* ================= 11. Pháo hoa: ảnh nhóm ghép từ hạt sáng → chảy thành "HẸN NGÀY VỀ" ================= */
  let rainTimer;
  function dropPhoto() {
    const box = $('#rain'); if (!photos.length || box.childElementCount > (W < 600 ? 9 : 14)) return;
    const d = document.createElement('figure'); d.className = 'drop';
    const img = new Image(); img.decoding = 'async'; const ph = photos[Math.floor(Math.random() * photos.length)]; img.src = ph.thumb || ph.src; img.alt = '';
    d.appendChild(img);
    d.style.left = `${rand(-4, 92)}%`;
    d.style.setProperty('--dx', `${rand(-80, 80)}px`);
    d.style.setProperty('--rot', `${rand(-220, 220)}deg`);
    d.style.animationDuration = `${rand(6, 10)}s`;
    d.addEventListener('animationend', () => d.remove());
    box.appendChild(d);
  }
  // ảnh màn cuối: window.FINALE_PHOTO (chỉ số) → ảnh có finale:true trong photos.js → ảnh đầu tiên
  function pickFinalePhoto() {
    if (!photos.length) return null;
    let fi = Number.isInteger(window.FINALE_PHOTO) ? window.FINALE_PHOTO : photos.findIndex((p) => p.finale);
    if (fi < 0 || fi >= photos.length) fi = 0;
    return photos[fi];
  }
  const breathTick = (dt, t) => { for (const p of FX.text.parts) if (!p.free && p.by !== undefined) p.ty = p.by + Math.sin(t * 0.002 + p.tx * 0.02) * 1.5; };
  function placeFinalPhoto(ph, rc) {
    const fp = $('#finalPhoto'); fp.src = ph.thumb || ph.src;
    Object.assign(fp.style, { left: `${rc.x0}px`, top: `${rc.y0}px`, width: `${rc.dw}px`, height: `${rc.dh}px`, opacity: '0' });
    fp.hidden = false; return fp;
  }
  function hideFinalPhoto() { const fp = $('#finalPhoto'); window.gsap?.killTweensOf(fp); fp.hidden = true; fp.style.opacity = '0'; fp.removeAttribute('src'); }
  S.finale = {
    async enter(tk) {
      FX.stars.speed = 0.2; FX.autoFw = false; FX.fade = 0.18; AU.setIntensity(1); SKY.meteorRate = reduce ? 1 : 4; if (!reduce) meteorShower(8, 160);
      const small = W < 600;
      const reveal = ['.final-ru', '.final-f4', '.final-sign', '.final-actions'];
      if (hasGsap) gsap.set(reveal, { opacity: 0, y: 20 });
      hideFinalPhoto();
      // sao từ đèn trời ở màn trước: to hơn, lấp lánh, để người xem nhận ra
      SKY.stars.forEach((st, i) => { if (st.lantern) { st.r = 2.4; st.flare = i % 2 === 0; } });
      const lines = small ? ['HẸN', 'NGÀY VỀ'] : ['HẸN NGÀY VỀ'];
      const topt = { y: H * (small ? 0.36 : 0.4), maxH: small ? H * 0.3 : H * 0.26 };
      const ph = pickFinalePhoto();
      let res = null;
      if (ph && ph.thumbOk && !reduce && hasGsap) {
        FX.fade = 1; FX.text.noRepel = true; FX.text.photoPhase = true; // ảnh rõ nét, không vệt mờ, chưa cho ngón tay xô hạt
        res = await formImage(ph, tk).catch(() => null);
        if (tk !== token) return;
      }
      if (res) {
        AU.rise(1.6, 0.25); FX.tickers.add(breathTick);
        await sleep(1600); if (tk !== token) return;
        // hạt đã ghép xong → hiện ảnh thật rõ nét (Ken Burns) để ai cũng nhận ra "là bọn mình"
        const fp = placeFinalPhoto(ph, res.rect); AU.chord(392);
        gsap.fromTo(fp, { opacity: 0, scale: 1 }, { opacity: 1, duration: 0.7, ease: 'power2.out' });
        gsap.to(fp, { scale: 1.06, duration: 3, ease: 'none' });
        await sleep(2300); if (tk !== token) return;
        gsap.to(fp, { opacity: 0, duration: 0.6, ease: 'power2.in', onComplete: () => { fp.hidden = true; } });
        FX.text.noRepel = false;
        await sleep(600); if (tk !== token) return;
        FX.tickers.delete(breathTick); FX.text.photoPhase = false;
        FX.fade = 0.25; FX.bloom = true; FX.bloomAmt = 0.35;
        AU.whoosh(1.4, 0.4);
        await morphToText(lines, topt, tk); if (tk !== token) return;
        await sleep(1400); if (tk !== token) return;
      } else {
        FX.fade = 0.18; FX.text.noRepel = false; FX.text.photoPhase = false;
        if (reduce && ph) {
          // giảm chuyển động: ảnh hiện mờ dần rồi tắt, không có hạt bay
          const fp = placeFinalPhoto(ph, rectFor(ph.w || 4, ph.h || 3)); fp.style.transition = 'opacity 1s';
          requestAnimationFrame(() => { fp.style.opacity = '1'; });
          await sleep(2000); if (tk !== token) return;
          fp.style.opacity = '0';
          await sleep(1000); if (tk !== token) return;
          fp.hidden = true; fp.style.transition = '';
        }
        FX.bloom = true; FX.bloomAmt = 0.35;
        await formText(lines, topt); if (tk !== token) return;
      }
      AU.chord(523); setTimeout(() => AU.chord(659), 600);
      if (hasGsap) gsap.to(reveal, { opacity: 1, y: 0, duration: 0.9, stagger: 0.3, delay: 1, ease: 'power3.out' });
      for (let i = 0; i < 5; i++) setTimeout(() => launch(rand(W * 0.1, W * 0.9), rand(H * 0.08, H * 0.35)), i * 220);
      FX.autoFw = true; FX.bloom = true; tween(FX, { bloomAmt: 1, duration: 2 });
      // chòm sao F4 trên trời: sao vàng loé sáng, sao đèn trời trôi về quây quanh
      if (SKY.constel && hasGsap) gsap.to(SKY.constel, { flare: 1, duration: 0.6, delay: 1.2, yoyo: true, repeat: 3, ease: 'sine.inOut' });
      if (hasGsap && !reduce) {
        const cp = constelPts();
        SKY.stars.forEach((st) => {
          if (!st.lantern) return;
          const tgt = SKY.constel ? cp[Math.floor(Math.random() * 4)] : { x: st.x * W, y: st.y * H * 0.5 };
          gsap.to(st, { x: clamp(tgt.x + rand(-W * 0.16, W * 0.16), 8, W - 8) / W, y: clamp(tgt.y + rand(-30, 50), 30, H) / H, duration: rand(5, 8), ease: 'sine.inOut' });
        });
      }
      if (!reduce) { rainTimer = setInterval(dropPhoto, 900); dropPhoto(); }
      setReady(true);
    },
    leave() {
      FX.autoFw = false; FX.fade = 0.35; AU.setIntensity(0.6);
      FX.tickers.delete(breathTick); FX.text.noRepel = false; FX.text.photoPhase = false;
      if (window.gsap) {
        gsap.killTweensOf(FX.text); gsap.killTweensOf(FX, 'bloomAmt');
        if (SKY.constel) gsap.killTweensOf(SKY.constel);
        SKY.stars.forEach((st) => { if (st.lantern) gsap.killTweensOf(st); });
      }
      explodeText(12); clearInterval(rainTimer); $('#rain').innerHTML = '';
      hideFinalPhoto();
    },
  };
  $('.scene[data-id="finale"]').addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a')) return;
    launch(e.clientX, e.clientY);
    if (FX.text.photoPhase) AU.chime(1200, 0.05, 0.8);
  });
  $('#btnReplay').addEventListener('click', () => go(1));

  /* ================= Vệt lấp lánh theo ngón tay / chuột ================= */
  let lastSp = { x: 0, y: 0 };
  addEventListener('pointermove', (e) => {
    const dx = e.clientX - lastSp.x; const dy = e.clientY - lastSp.y;
    if (dx * dx + dy * dy < 64 || !sparkRoom(2)) return; lastSp = { x: e.clientX, y: e.clientY };
    for (let i = 0; i < 2; i++) FX.sparks.push({ x: e.clientX, y: e.clientY, vx: rand(-0.8, 0.8), vy: rand(-1.2, 0.4), life: 0.8, c: Math.random() < 0.5 ? '#ffd36b' : '#fff', g: 0.03, s: rand(0.8, 1.8), tw: true });
  }, { passive: true });
  addEventListener('pointerdown', (e) => {
    if (e.target.closest('.modal') || !sparkRoom(16)) return;
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; FX.sparks.push({ x: e.clientX, y: e.clientY, vx: Math.cos(a) * 2.6, vy: Math.sin(a) * 2.6, life: 0.7, c: '#ffe7a8', g: 0, s: 1.4 }); }
  }, { passive: true });

  /* ================= Âm thanh: nhạc tự tạo, hoặc music.mp3 nếu có ================= */
  const music = $('#music'); const btnMusic = $('#btnMusic');
  let hasMp3 = false;
  if (music) {
    const markMp3 = () => { hasMp3 = true; };
    music.addEventListener('canplaythrough', markMp3, { once: true });
    music.addEventListener('loadeddata', markMp3, { once: true });
    music.addEventListener('error', () => { hasMp3 = false; }, { once: true });
  }
  const MP3_SCENES = new Set(['flight', 'moscow', 'letter', 'f4', 'promise', 'finale']);
  function mp3SceneOk() { return MP3_SCENES.has(sceneEls[cur]?.dataset.id); }
  function armAudio() { AU.unlock(); }
  /** Bíp + nhạc synth từ đầu hành trình (chưa phát music.mp3) */
  function startStoryAudio() {
    armAudio();
    AU.init();
    AU.music(true);
    if (TOUCH_MOBILE) AU.setIntensity(0.65);
    try { music?.load(); } catch { /* bỏ qua */ }
  }
  function playMp3Track() {
    if (mp3Started || !music || !AU.enabled) return;
    armAudio();
    try { music.muted = false; music.setAttribute('playsinline', ''); if (music.readyState < 1) music.load(); } catch { /* bỏ qua */ }
    const start = () => {
      if (!hasMp3 && music.readyState < 2) return;
      music.volume = 1;
      music.play()
        .then(() => { mp3Started = true; AU.underMp3(true); })
        .catch(() => {
          mp3Started = false;
          AU.music(true);
          AU.setIntensity(0.65);
        });
    };
    if (hasMp3 || music.readyState >= 2) start();
    else music.addEventListener('canplay', start, { once: true });
  }
  function playBgMusic() {
    startStoryAudio();
    if (mp3SceneOk()) playMp3Track();
  }
  addEventListener('touchstart', (e) => {
    if (audioArmed || starting || e.target.closest('#btnMusic, #btnStart, .modal')) return;
    audioArmed = true;
    startStoryAudio();
  }, { passive: true, capture: true });
  // mở thẳng một màn bằng ?man=N: lần chạm đầu tiên sẽ bật âm thanh
  addEventListener('pointerdown', (e) => {
    if (audioArmed || starting || e.target.closest('#btnMusic, #btnStart')) return;
    audioArmed = true;
    startStoryAudio();
  });
  btnMusic.addEventListener('click', (e) => {
    e.stopPropagation(); AU.init();
    const on = AU.toggle();
    if (on) playBgMusic();
    else { music?.pause(); mp3Started = false; AU.underMp3(false); AU.music(false); }
    btnMusic.textContent = on ? '🔊' : '🔇';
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
  loadPhotos().then(() => {
    fillBoardingPhoto(); go(startAt);
    // khởi động trước lúc rảnh (khi màn khởi động đang gõ chữ): shader chuyển màn, sprite đèn trời, sprite ảnh trái tim
    (document.fonts?.ready || Promise.resolve()).then(() => idle(lanternSprites, 3000));
    idle(() => { if (photos.length) buildHeartSprites(); }, 4000);
    Promise.race([THUMBS, sleep(4000)]).then(() => setTimeout(() => { Q.armed = true; }, 1000));
  });
})();
