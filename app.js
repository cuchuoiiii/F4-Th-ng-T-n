/* Trang chia tay – toàn bộ chạy phía trình duyệt, không cần server. */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* bỏ qua */ } },
    del(k) { try { localStorage.removeItem(k); } catch { /* bỏ qua */ } },
  };
  const toast = (msg) => {
    const t = $('#toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2600);
  };
  const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const isoDate = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const fmtDate = (iso) => { if (!iso) return '—'; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
  const rand = (a, b) => a + Math.random() * (b - a);

  /* ================= Cài đặt ================= */
  const today = new Date();
  const inOneYear = new Date(today); inOneYear.setFullYear(today.getFullYear() + 1);
  const params = new URLSearchParams(location.search);
  const cfg = Object.assign(
    { friend: 'Quỳnh Trang', me: 'F4 Thường Tín', depart: isoDate(today), ret: isoDate(inOneYear) },
    store.get('cfg', {}),
  );
  if (params.get('ten')) cfg.friend = params.get('ten');
  if (params.get('tu')) cfg.me = params.get('tu');
  if (params.get('di')) cfg.depart = params.get('di');
  if (params.get('ve')) cfg.ret = params.get('ve');

  function applyCfg() {
    $$('[data-bind="friend"]').forEach((el) => { el.textContent = cfg.friend; });
    $$('[data-bind="me"]').forEach((el) => { el.textContent = cfg.me; });
    $$('[data-bind="departDate"]').forEach((el) => { el.textContent = fmtDate(cfg.depart); });
    $$('[data-bind="returnDate"]').forEach((el) => { el.textContent = fmtDate(cfg.ret); });
    $('#bannerText').textContent = `Hẹn ngày về, ${cfg.friend}!`;
    document.title = `Lên đường bình an, ${cfg.friend}!`;
    renderLetter();
    document.dispatchEvent(new CustomEvent('cfg:update', { detail: cfg }));
  }

  const settings = $('#settings');
  const sForm = $('#settingsForm');
  $('#openSettings').addEventListener('click', () => {
    sForm.friend.value = cfg.friend; sForm.me.value = cfg.me;
    sForm.depart.value = cfg.depart; sForm.ret.value = cfg.ret;
    settings.hidden = false; sForm.friend.focus();
  });
  $('#closeSettings').addEventListener('click', () => { settings.hidden = true; });
  settings.addEventListener('click', (e) => { if (e.target === settings) settings.hidden = true; });
  sForm.addEventListener('submit', (e) => {
    e.preventDefault();
    cfg.friend = sForm.friend.value.trim() || cfg.friend;
    cfg.me = sForm.me.value.trim() || cfg.me;
    cfg.depart = sForm.depart.value || cfg.depart;
    cfg.ret = sForm.ret.value || cfg.ret;
    store.set('cfg', cfg);
    applyCfg(); tickCountdown();
    settings.hidden = true; toast('Đã lưu ✔');
  });

  /* ================= Tuyết rơi ================= */
  const snow = (() => {
    const c = $('#snow'); const ctx = c.getContext('2d');
    let w, h, flakes = [], extra = 0;
    const resize = () => { w = c.width = innerWidth; h = c.height = innerHeight; };
    const make = (top) => ({ x: rand(0, w), y: top ? rand(-h, 0) : rand(0, h), r: rand(.8, 3.2), s: rand(.3, 1.2), d: rand(0, Math.PI * 2) });
    resize(); addEventListener('resize', resize);
    const base = Math.min(140, Math.round(innerWidth / 9));
    for (let i = 0; i < base; i++) flakes.push(make(false));
    (function loop() {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (const f of flakes) {
        f.y += f.s; f.d += .01; f.x += Math.sin(f.d) * .5;
        if (f.y > h + 5) { f.y = -5; f.x = rand(0, w); }
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      }
      if (extra > 0 && flakes.length > base) { flakes.splice(0, 2); extra -= 2; }
      requestAnimationFrame(loop);
    })();
    return {
      burst(n = 200) {
        for (let i = 0; i < n; i++) flakes.push(Object.assign(make(true), { s: rand(1, 2.5) }));
        setTimeout(() => { extra = flakes.length - base; }, 6000);
      },
    };
  })();

  /* ================= Pháo hoa ================= */
  const fireworks = (() => {
    const c = $('#fireworks'); const ctx = c.getContext('2d');
    let parts = [], running = false;
    const resize = () => { c.width = innerWidth; c.height = innerHeight; };
    resize(); addEventListener('resize', resize);
    const colors = ['#f5c96a', '#e0525b', '#ffffff', '#6fb3ff', '#8be3b0', '#ff9ad5'];
    function explode(x, y) {
      const col = colors[Math.floor(Math.random() * colors.length)];
      const n = 70 + Math.floor(Math.random() * 40);
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n; const sp = rand(1.5, 5.5);
        parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, col: Math.random() < .2 ? '#fff' : col });
      }
    }
    function loop() {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.globalCompositeOperation = 'lighter';
      parts = parts.filter((p) => p.life > 0);
      for (const p of parts) {
        p.vx *= .985; p.vy = p.vy * .985 + .05; p.x += p.vx; p.y += p.vy; p.life -= .012;
        ctx.globalAlpha = Math.max(p.life, 0); ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (parts.length) requestAnimationFrame(loop);
      else { running = false; ctx.clearRect(0, 0, c.width, c.height); }
    }
    return {
      show(count = 10) {
        for (let i = 0; i < count; i++) {
          setTimeout(() => {
            explode(rand(innerWidth * .15, innerWidth * .85), rand(innerHeight * .15, innerHeight * .5));
            if (!running) { running = true; requestAnimationFrame(loop); }
          }, i * 350);
        }
      },
    };
  })();
  $('#btnFireworks').addEventListener('click', () => { fireworks.show(14); toast(`Tiễn ${cfg.friend} lên đường! 🎆`); });

  /* ================= Lưu ảnh (IndexedDB) ================= */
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
        const t = d.transaction('photos', mode); const s = t.objectStore('photos');
        const req = fn(s); t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error);
      });
    };
    return {
      all: () => tx('readonly', (s) => s.getAll()),
      add: (rec) => tx('readwrite', (s) => s.add(rec)),
      put: (rec) => tx('readwrite', (s) => s.put(rec)),
      del: (id) => tx('readwrite', (s) => s.delete(id)),
    };
  })();

  // Thu nhỏ ảnh cho nhẹ trước khi lưu
  function shrink(file, max = 1600) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file); const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        cv.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/jpeg', .88);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('decode')); };
      img.src = url;
    });
  }

  /* ================= Thư viện ảnh ================= */
  let photos = []; // { id?, src, caption, preset }
  const presetCaps = store.get('presetCaps', {});

  async function loadPhotos() {
    const preset = (window.PRESET_PHOTOS || []).map((p) => {
      const o = typeof p === 'string' ? { src: p, caption: '' } : p;
      return { src: o.src, caption: presetCaps[o.src] ?? o.caption ?? '', preset: true };
    });
    let saved = [];
    try {
      saved = (await db.all()).map((r) => ({ id: r.id, src: URL.createObjectURL(r.blob), caption: r.caption || '', blob: r.blob }));
    } catch (e) { console.warn('IndexedDB lỗi', e); }
    photos = [...preset, ...saved];
    renderGallery(); updateHero();
  }

  function renderGallery() {
    const wrap = $('#polaroids'); wrap.innerHTML = '';
    $('#emptyNote').hidden = photos.length > 0;
    photos.forEach((p, i) => wrap.appendChild(polaroidEl(p, i)));
  }

  function polaroidEl(p, i) {
    const el = document.createElement('figure');
    el.className = 'polaroid';
    el.style.setProperty('--rot', `${rand(-6, 6).toFixed(1)}deg`);
    el.style.setProperty('--tape', `${rand(-8, 8).toFixed(1)}deg`);
    el.style.animationDelay = `${Math.min(i * 60, 900)}ms`;
    el.innerHTML = `<span class="pin-tape"></span><img loading="lazy" alt=""><figcaption class="cap" contenteditable="true" spellcheck="false"></figcaption>${p.preset ? '' : '<button class="del" title="Xoá ảnh">✕</button>'}`;
    const img = $('img', el); img.src = p.src; img.alt = p.caption || 'Ảnh kỷ niệm';
    const cap = $('.cap', el); cap.textContent = p.caption;
    img.addEventListener('click', () => openLightbox(photos.indexOf(p)));
    cap.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); cap.blur(); } });
    cap.addEventListener('blur', async () => {
      p.caption = cap.textContent.trim();
      if (p.preset) { presetCaps[p.src] = p.caption; store.set('presetCaps', presetCaps); }
      else await db.put({ id: p.id, blob: p.blob, caption: p.caption });
    });
    const del = $('.del', el);
    if (del) del.addEventListener('click', async () => {
      if (!confirm('Xoá tấm ảnh này?')) return;
      el.classList.add('flying');
      await db.del(p.id);
      setTimeout(() => {
        URL.revokeObjectURL(p.src);
        photos = photos.filter((x) => x !== p); renderGallery(); updateHero();
      }, 900);
    });
    return el;
  }

  async function addFiles(files) {
    const list = [...files].filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    toast(`Đang thêm ${list.length} ảnh…`);
    let ok = 0;
    for (const f of list) {
      try {
        const blob = await shrink(f);
        const caption = f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 60);
        const id = await db.add({ blob, caption });
        photos.push({ id, src: URL.createObjectURL(blob), caption, blob });
        ok++;
      } catch (e) { console.warn('Không đọc được', f.name, e); }
    }
    renderGallery(); updateHero();
    toast(ok === list.length ? `Đã thêm ${ok} ảnh 📸` : `Đã thêm ${ok}/${list.length} ảnh (một số ảnh không đọc được, thử JPG/PNG)`);
  }

  const dz = $('#dropzone');
  $('#fileInput').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; });
  ['dragenter', 'dragover'].forEach((t) => document.addEventListener(t, (e) => { e.preventDefault(); dz.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((t) => document.addEventListener(t, (e) => { e.preventDefault(); if (t === 'drop' || !e.relatedTarget) dz.classList.remove('over'); }));
  document.addEventListener('drop', (e) => { if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files); });

  // Báo cho landing.js (vé máy bay, ảnh trôi trên mây) biết danh sách ảnh mới
  function updateHero() {
    document.dispatchEvent(new CustomEvent('photos:update', { detail: photos }));
  }

  /* ================= Lightbox ================= */
  const lb = $('#lightbox'); let lbIdx = 0;
  function openLightbox(i) { if (i < 0) return; lbIdx = i; showLb(); lb.hidden = false; document.body.classList.add('locked'); }
  function showLb() { const p = photos[lbIdx]; $('#lbImg').src = p.src; $('#lbCap').textContent = p.caption; }
  function closeLb() { lb.hidden = true; document.body.classList.remove('locked'); }
  const step = (d) => { lbIdx = (lbIdx + d + photos.length) % photos.length; showLb(); };
  $('#lbClose').addEventListener('click', closeLb);
  $('#lbPrev').addEventListener('click', () => step(-1));
  $('#lbNext').addEventListener('click', () => step(1));
  lb.addEventListener('click', (e) => { if (e.target === lb) closeLb(); });
  addEventListener('keydown', (e) => {
    if (!lb.hidden) {
      if (e.key === 'Escape') closeLb();
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    } else if (!settings.hidden && e.key === 'Escape') settings.hidden = true;
  });

  /* ================= Chuyến bay ================= */
  const svg = $('#map');
  const route = $('#route'); const done = $('#routeDone');
  const plane = $('#plane'); const banner = $('#banner'); const rope = $('#rope');
  let L = 1;
  const TOTAL_KM = 6700;

  // Bố cục bản đồ: ngang trên máy tính, dọc trên điện thoại (Moskva ở trên, Hà Nội ở dưới)
  const MAP_LAYOUTS = {
    wide: {
      viewBox: '0 0 1000 520', msk: 'translate(150 215)', han: 'translate(840 400)',
      route: 'M840 448 C 760 200, 560 80, 150 249', moon: '', mountains: '', grid: '',
    },
    tall: {
      viewBox: '0 0 600 820', msk: 'translate(170 190)', han: 'translate(430 640)',
      route: 'M430 688 C 580 470, 430 300, 170 224', moon: 'translate(-370 -10)',
      mountains: 'translate(-280 250)', grid: 'scale(.6 1.6)',
    },
  };
  let mapMode = '';
  let lastT = 0;
  function layoutMap() {
    const mode = innerWidth < 640 ? 'tall' : 'wide';
    if (mode === mapMode) return;
    mapMode = mode;
    const c = MAP_LAYOUTS[mode];
    svg.setAttribute('viewBox', c.viewBox);
    $('#cityMSK').setAttribute('transform', c.msk);
    $('#cityHAN').setAttribute('transform', c.han);
    route.setAttribute('d', c.route); done.setAttribute('d', c.route);
    $('#moon').setAttribute('transform', c.moon);
    $('#mountainsG').setAttribute('transform', c.mountains);
    $('.grid', svg).setAttribute('transform', c.grid);
    L = route.getTotalLength();
    done.style.strokeDasharray = `${L} ${L}`;
    placePlane(lastT, 1);
  }

  // Sao trên trời
  const starsG = $('#stars');
  for (let i = 0; i < 70; i++) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    s.setAttribute('cx', rand(0, 1000).toFixed(0)); s.setAttribute('cy', rand(0, 330).toFixed(0));
    s.setAttribute('r', rand(.5, 1.8).toFixed(1));
    s.style.animationDelay = `${rand(0, 3).toFixed(2)}s`;
    starsG.appendChild(s);
  }

  // t: 0 = Hà Nội, 1 = Moskva; dir: 1 = đi, -1 = về
  function placePlane(t, dir) {
    lastT = t;
    const l = t * L;
    const p = route.getPointAtLength(l);
    const q = route.getPointAtLength(Math.min(L, Math.max(0, l + dir * 2)));
    let ang = Math.atan2(q.y - p.y, q.x - p.x) * 180 / Math.PI;
    if (l + dir * 2 > L || l + dir * 2 < 0) ang = placePlane._ang ?? ang;
    placePlane._ang = ang;
    const scale = 1 + Math.sin(t * Math.PI) * .45; // to dần khi bay cao
    plane.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${ang}) scale(${scale})`);

    // băng rôn kéo phía sau
    const tailL = Math.min(L, Math.max(0, l - dir * 130));
    const b = route.getPointAtLength(tailL);
    let bAng = ang; if (bAng > 90) bAng -= 180; if (bAng < -90) bAng += 180;
    banner.setAttribute('transform', `translate(${b.x} ${b.y + 26}) rotate(${bAng * .6})`);
    rope.setAttribute('x1', p.x); rope.setAttribute('y1', p.y);
    rope.setAttribute('x2', b.x); rope.setAttribute('y2', b.y + 26);

    done.style.strokeDashoffset = `${L - l}`;
    $('#kmNow').textContent = Math.round(t * TOTAL_KM).toLocaleString('vi-VN');
    return p;
  }
  layoutMap();
  addEventListener('resize', () => { if (!flying) layoutMap(); });

  // Toạ độ SVG -> toạ độ trong khung bản đồ
  function svgToBox(pt) {
    const sp = svg.createSVGPoint(); sp.x = pt.x; sp.y = pt.y;
    const s = sp.matrixTransform(svg.getScreenCTM());
    const r = $('#mapWrap').getBoundingClientRect();
    return { x: s.x - r.left, y: s.y - r.top };
  }

  // Ảnh kỷ niệm & trái tim rơi ra theo máy bay
  let memI = 0;
  function dropMemory(pt) {
    const layer = $('#trailLayer');
    const pos = svgToBox(pt);
    const el = document.createElement('div');
    const usePhoto = photos.length && memI % 2 === 0;
    if (usePhoto) {
      el.className = 'memory';
      el.innerHTML = '<img alt="">';
      el.firstChild.src = photos[(memI / 2) % photos.length | 0].src;
    } else {
      el.className = 'memory heart';
      el.textContent = ['❤️', '💛', '⭐', '❄️', '🇻🇳'][memI % 5];
    }
    memI++;
    el.style.left = `${pos.x}px`; el.style.top = `${pos.y}px`;
    el.style.setProperty('--dx', `${rand(-60, 60)}px`);
    el.style.setProperty('--dy', `${rand(40, 110)}px`);
    el.style.setProperty('--r', `${rand(-30, 30)}deg`);
    layer.appendChild(el);
    setTimeout(() => el.remove(), 2700);
  }

  const btnGo = $('#btnGo'); const btnBack = $('#btnBack');
  const status = $('#flightStatus'); const msg = $('#flightMsg');
  let flying = false;

  function fly(dir) {
    if (flying) return;
    flying = true; btnGo.disabled = btnBack.disabled = true;
    svg.classList.add('flying-now');
    const dur = 9000; const t0 = performance.now(); let lastDrop = 0;
    status.textContent = dir > 0 ? 'Cất cánh từ Nội Bài' : 'Rời Sheremetyevo';
    msg.innerHTML = dir > 0
      ? `Đi đường bình an nhé, <b>${escapeHtml(cfg.friend)}</b>! Счастливого пути! ✈️`
      : 'Chuyến bay trở về đang trên đường… 🏠';
    const phases = dir > 0
      ? [[.15, 'Bay qua bầu trời Trung Quốc'], [.45, 'Băng qua thảo nguyên Kazakhstan'], [.75, 'Đã vào không phận Nga'], [.92, 'Chuẩn bị hạ cánh']]
      : [[.15, 'Tạm biệt Moskva'], [.45, 'Đang bay qua Trung Á'], [.75, 'Sắp về tới Việt Nam'], [.92, 'Chuẩn bị hạ cánh Nội Bài']];
    let ph = 0;

    function frame(now) {
      const k = Math.min(1, (now - t0) / dur);
      const e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // ease-in-out
      const t = dir > 0 ? e : 1 - e;
      const p = placePlane(t, dir);
      if (ph < phases.length && k >= phases[ph][0]) status.textContent = phases[ph++][1];
      if (now - lastDrop > 450 && k > .04 && k < .96) { dropMemory(p); lastDrop = now; }
      if (k < 1) return requestAnimationFrame(frame);

      flying = false; svg.classList.remove('flying-now');
      if (dir > 0) {
        status.textContent = 'Đã hạ cánh tại Moskva ❄️';
        msg.innerHTML = `<span class="script">Đã tới nơi an toàn!</span><br>Bên đó lạnh lắm, nhớ mặc ấm nhé. Береги себя! 🧣`;
        snow.burst(260);
        btnBack.disabled = false;
      } else {
        status.textContent = 'Đã về tới Hà Nội 🎉';
        msg.innerHTML = `<span class="script">Chào mừng trở về, ${escapeHtml(cfg.friend)}!</span><br>F4 Thường Tín lại đủ bộ rồi! Ra quán quen thôi 🍻`;
        fireworks.show(12);
        btnGo.disabled = false;
      }
    }
    requestAnimationFrame(frame);
  }
  btnGo.addEventListener('click', () => fly(1));
  btnBack.addEventListener('click', () => fly(-1));

  /* ================= Lá thư ================= */
  const letterBody = $('#letterBody');
  const defaultLetter = () => [
    `Gửi ${cfg.friend},`,
    'Cấp ba học cùng nhau mà nhạt nhẽo như người dưng, chẳng ngờ lên đại học tự nhiên hợp cạ, dính nhau thành hội bốn đứa đi đâu cũng có mặt. Nghĩ lại mấy năm qua toàn những trò tào lao mà vui: từ cái kèo thịt xiên nướng vỉa hè đều như vắt chanh mỗi tuần, những buổi tự nhiên nổi hứng lượn lờ đón gió thu Hà Nội, cho tới màn "phổ cập" chửi bậy chẳng cần giữ kẽ — nghe thì bỗ bã nhưng lại là thứ gắn kết cả lũ nhất.',
    'Mai mày xách balo sang tận nước Nga xa xôi để rèn luyện rồi. Bên đó chỉ có tuyết trắng với hàng bạch dương, thiếu hẳn mấy quán thịt xiên nghi ngút khói và ba đứa ở nhà luôn sẵn sàng tấu hài. Nhớ giữ vững tác phong "bộ đội chính quy, tinh nhuệ, đúng giờ" nhé, đừng có sang bển lại quen thói giờ cao su ở nhà kẻo ăn kỷ luật ngập mặt đấy!',
    'Trời Nga lạnh buốt, sang đó nhớ mặc thật ấm, giữ gìn sức khỏe. Bên đó có vấn đề gì cứ gọi cho bọn tao, tuy không giúp được nhiều nhưng chắc chắn hóng được! Cứ vững vàng rèn luyện cho thật rực rỡ, ở đây lúc nào cũng có ba đứa bạn thân chờ ngày đồng chí hoàn thành nhiệm vụ trở về, để lại kéo nhau ra làm vài chục xiên thịt nướng cho bõ những ngày xa cách. Thượng lộ bình an!',
    `— ${cfg.me} (Đức Chung · Từ Trường · Từ Toàn)`,
  ];
  function renderLetter() {
    if (letterBody.isContentEditable) return;
    const custom = store.get('letter', null);
    const paras = custom ?? defaultLetter();
    letterBody.innerHTML = paras.map((t, i) => `<p class="line" style="transition-delay:${i * 450}ms">${escapeHtml(t)}</p>`).join('');
    $('#resetLetter').hidden = custom === null;
  }
  $('#editLetter').addEventListener('click', (e) => {
    const editing = letterBody.isContentEditable;
    if (!editing) {
      letterBody.contentEditable = 'true'; letterBody.focus();
      $$('.line', letterBody).forEach((p) => { p.style.transitionDelay = '0ms'; });
      e.currentTarget.textContent = '💾 Lưu thư';
    } else {
      const paras = $$('p', letterBody).map((p) => p.innerText.trim()).filter(Boolean);
      const fallback = letterBody.innerText.split(/\n+/).map((s) => s.trim()).filter(Boolean);
      store.set('letter', paras.length ? paras : fallback);
      letterBody.contentEditable = 'false';
      e.currentTarget.textContent = '✏️ Sửa thư';
      renderLetter(); letterBody.classList.add('typed'); toast('Đã lưu lá thư ✉️');
    }
  });
  $('#resetLetter').addEventListener('click', () => {
    if (!confirm('Khôi phục lá thư mẫu ban đầu?')) return;
    store.del('letter'); renderLetter(); letterBody.classList.add('typed');
  });

  /* ================= Đếm ngược ================= */
  const pad = (n) => String(n).padStart(2, '0');
  function tickCountdown() {
    const now = Date.now();
    const dep = new Date(`${cfg.depart}T00:00:00`).getTime();
    const ret = new Date(`${cfg.ret}T00:00:00`).getTime();
    let diff = Math.max(0, ret - now);
    const d = Math.floor(diff / 864e5); diff -= d * 864e5;
    const h = Math.floor(diff / 36e5); diff -= h * 36e5;
    const m = Math.floor(diff / 6e4); diff -= m * 6e4;
    const s = Math.floor(diff / 1e3);
    $('#cdDays').textContent = d; $('#cdHours').textContent = pad(h);
    $('#cdMins').textContent = pad(m); $('#cdSecs').textContent = pad(s);

    const span = ret - dep;
    const pct = span > 0 ? Math.min(100, Math.max(0, ((now - dep) / span) * 100)) : 0;
    $('#awayBar').style.width = `${pct}%`;
    $('#awayPlane').style.left = `${pct}%`;
    const away = Math.floor((now - dep) / 864e5);
    $('#awayText').textContent = now >= ret
      ? `Đến ngày về rồi! Chào mừng ${cfg.friend} về nhà 🎉`
      : away >= 0
        ? `Đã xa nhau ${away} ngày · còn ${d} ngày nữa là gặp lại (${pct.toFixed(1)}% chặng đường)`
        : `Còn ${Math.ceil(-away)} ngày nữa là ${cfg.friend} lên đường. Tranh thủ gặp nhau nhiều vào!`;
  }
  setInterval(tickCountdown, 1000);

  /* ================= Tường lời chúc ================= */
  const noteColors = ['#fff3a8', '#ffd3d8', '#cdeffd', '#d8f5c9', '#ffe0b8', '#e6dcff'];
  let wishes = store.get('wishes', null) ?? [
    { name: 'F4 Thường Tín', text: 'Đi mạnh giỏi, về khoẻ mạnh! F4 thiếu một là không đủ bộ đâu đấy!' },
    { name: 'Cả xóm', text: 'Mặc ấm vào, bên đó âm 20 độ đấy 🥶' },
    { name: 'Hội bạn cũ', text: 'Về nhớ mang quà, búp bê Matryoshka nhé 🪆' },
  ];
  function renderWall() {
    const wall = $('#wall'); wall.innerHTML = '';
    wishes.forEach((w, i) => {
      const n = document.createElement('div');
      n.className = 'note';
      n.style.background = noteColors[i % noteColors.length];
      n.style.setProperty('--rot', `${((i * 37) % 9) - 4}deg`);
      n.innerHTML = `<p>${escapeHtml(w.text)}</p><span class="who">— ${escapeHtml(w.name)}</span><button class="del" title="Gỡ">✕</button>`;
      $('.del', n).addEventListener('click', () => { wishes.splice(i, 1); store.set('wishes', wishes); renderWall(); });
      wall.appendChild(n);
    });
  }
  $('#wishForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $('#wishName').value.trim(); const text = $('#wishText').value.trim();
    if (!name || !text) return;
    wishes.unshift({ name, text }); store.set('wishes', wishes); renderWall();
    $('#wishText').value = ''; toast('Đã dán lời chúc 📌');
  });

  /* ================= Hiệu ứng xuất hiện khi cuộn ================= */
  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      en.target.classList.add('in');
      if (en.target.id === 'letter') letterBody.classList.add('typed');
      io.unobserve(en.target);
    });
  }, { threshold: .15 });
  $$('main .section, .footer').forEach((s) => { s.classList.add('reveal'); io.observe(s); });

  /* ================= Mở phong thư ================= */
  const intro = $('#intro'); const env = $('#envelope');
  document.body.classList.add('locked');
  function openIntro() {
    if (env.classList.contains('open')) return;
    env.classList.add('open');
    setTimeout(() => {
      intro.classList.add('gone'); document.body.classList.remove('locked'); fireworks.show(4);
      document.dispatchEvent(new Event('intro:opened'));
    }, 1500);
  }
  env.addEventListener('click', openIntro);
  env.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openIntro(); } });
  intro.addEventListener('click', openIntro);

  /* ================= Khởi động ================= */
  applyCfg(); tickCountdown(); renderWall(); loadPhotos();
})();
