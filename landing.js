/* Landing: địa cầu 3D, bảng điện lật chữ, bay xuyên mây theo cuộn trang, vé máy bay. */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const rand = (a, b) => a + Math.random() * (b - a);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HAN = { lat: 21.0285, lng: 105.8542, name: 'Hà Nội', code: 'HAN' };
  const SVO = { lat: 55.7558, lng: 37.6173, name: 'Moskva', code: 'SVO' };

  let cfg = { friend: 'Quỳnh Trang', depart: '' };
  let photos = [];
  let introOpened = false;

  /* ================= Bảng điện lật chữ (split-flap) ================= */
  const CHARSET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZĐ0123456789';
  function flapTo(el, text, { step = 55, spin = 8, stagger = 2 } = {}) {
    const target = [...text.toLocaleUpperCase('vi')];
    el.innerHTML = '';
    el.setAttribute('aria-label', text);
    // mỗi từ nằm trong một nhóm riêng để khi xuống dòng không bị cắt giữa chữ
    const newWord = () => { const w = document.createElement('span'); w.className = 'fw'; el.appendChild(w); return w; };
    let word = newWord();
    target.forEach((ch, i) => {
      if (ch === ' ') { word = newWord(); return; }
      const tile = document.createElement('span');
      tile.className = 'ch';
      tile.setAttribute('aria-hidden', 'true');
      tile.textContent = CHARSET[Math.floor(Math.random() * CHARSET.length)];
      word.appendChild(tile);
      if (reduce) { tile.textContent = ch; return; }
      let n = spin + i * stagger;
      const tick = () => {
        tile.classList.remove('flip'); void tile.offsetWidth; tile.classList.add('flip');
        tile.textContent = n <= 0 ? ch : CHARSET[Math.floor(Math.random() * CHARSET.length)];
        if (n-- > 0) setTimeout(tick, step);
      };
      setTimeout(tick, i * 40);
    });
  }

  function runFlaps() {
    flapTo($('#flapName'), cfg.friend, { step: 60, spin: 10, stagger: 2 });
    $('#boardDate').dataset.flap = fmtShort(cfg.depart);
    $$('.flapline').forEach((el, i) => setTimeout(() => flapTo(el, el.dataset.flap, { step: 45, spin: 5, stagger: 1 }), 500 + i * 250));
  }
  const fmtShort = (iso) => { if (!iso) return '--/--'; const [y, m, d] = iso.split('-'); return `${d}/${m}`; };

  /* ================= Địa cầu 3D ================= */
  let globe;
  function initGlobe() {
    const el = $('#globe');
    if (!window.Globe) { el.classList.add('fallback'); return; }
    try {
      const IMG = 'https://cdn.jsdelivr.net/npm/three-globe@2.41.1/example/img/';
      const cityEl = (d) => {
        const w = document.createElement('div');
        w.className = 'g-city';
        w.innerHTML = `<i></i><span>${d.name}<small>${d.code}</small></span>`;
        return w;
      };
      globe = Globe({ animateIn: true })(el)
        .width(el.clientWidth).height(el.clientHeight)
        .backgroundColor('rgba(0,0,0,0)')
        .globeImageUrl(IMG + 'earth-night.jpg')
        .bumpImageUrl(IMG + 'earth-topology.png')
        .showAtmosphere(true).atmosphereColor('#8fb8ff').atmosphereAltitude(0.22)
        .arcsData([
          { startLat: HAN.lat, startLng: HAN.lng, endLat: SVO.lat, endLng: SVO.lng, faint: true },
          { startLat: HAN.lat, startLng: HAN.lng, endLat: SVO.lat, endLng: SVO.lng },
        ])
        .arcColor((d) => (d.faint ? ['rgba(255,211,107,.3)', 'rgba(255,90,106,.3)'] : ['#ffd36b', '#ff5a6a']))
        .arcStroke((d) => (d.faint ? 0.5 : 1.2)).arcAltitude(0.32)
        .arcDashLength((d) => (d.faint ? 1 : 0.4)).arcDashGap((d) => (d.faint ? 0 : 0.6))
        .arcDashInitialGap((d) => (d.faint ? 0 : 1)).arcDashAnimateTime((d) => (d.faint ? 0 : 2600))
        .ringsData([HAN, SVO])
        .ringColor(() => (t) => `rgba(255, 211, 107, ${1 - t})`)
        .ringMaxRadius(5).ringPropagationSpeed(2.5).ringRepeatPeriod(1100)
        .htmlElementsData([HAN, SVO]).htmlElement(cityEl).htmlAltitude(0.01);

      const ctl = globe.controls();
      ctl.enableZoom = false; ctl.autoRotate = !reduce; ctl.autoRotateSpeed = 0.35;
      globe.pointOfView({ lat: 18, lng: 108, altitude: 2.6 }, 0);

      // Máy quay bay theo hành trình: Hà Nội -> Moskva -> nhìn toàn cảnh, lặp lại
      const tour = [
        [{ lat: 22, lng: 104, altitude: 1.7 }, 3500],
        [{ lat: 52, lng: 45, altitude: 1.6 }, 6000],
        [{ lat: 38, lng: 72, altitude: 2.2 }, 4000],
      ];
      let k = 0;
      const next = () => {
        if (reduce) return;
        const [pov, ms] = tour[k++ % tour.length];
        globe.pointOfView(pov, ms);
        setTimeout(next, ms + 2500);
      };
      setTimeout(next, 1200);

      addEventListener('resize', () => globe.width(el.clientWidth).height(el.clientHeight));
      // Tạm dừng render khi cuộn khỏi hero cho đỡ nặng máy
      new IntersectionObserver(([en]) => {
        if (en.isIntersecting) globe.resumeAnimation(); else globe.pauseAnimation();
      }).observe(el);
    } catch (e) {
      console.warn('Không khởi tạo được địa cầu', e);
      el.classList.add('fallback');
    }
  }

  /* ================= Mây (vẽ bằng canvas) ================= */
  function cloudSprite(seed) {
    const W = 640, H = 300;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d');
    const puffs = 26 + (seed % 3) * 6;
    for (let i = 0; i < puffs; i++) {
      const t = i / puffs;
      const x = W * (0.15 + 0.7 * t) + rand(-40, 40);
      const y = H * 0.62 - Math.sin(t * Math.PI) * rand(40, 95) + rand(-15, 15);
      const r = rand(45, 95) * (0.6 + Math.sin(t * Math.PI) * 0.6);
      const grd = g.createRadialGradient(x, y - r * 0.25, r * 0.1, x, y, r);
      grd.addColorStop(0, 'rgba(255,255,255,0.95)');
      grd.addColorStop(0.55, 'rgba(248,246,255,0.65)');
      grd.addColorStop(1, 'rgba(230,232,255,0)');
      g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // bóng dưới đáy mây
    g.globalCompositeOperation = 'source-atop';
    const sh = g.createLinearGradient(0, H * 0.45, 0, H);
    sh.addColorStop(0, 'rgba(120,110,170,0)'); sh.addColorStop(1, 'rgba(120,110,170,0.45)');
    g.fillStyle = sh; g.fillRect(0, 0, W, H);
    return c.toDataURL('image/png');
  }

  function fillClouds() {
    const sprites = [0, 1, 2, 3].map(cloudSprite);
    const layers = [
      ['#cloudsBack', 14, [180, 320], [5, 45], 0.75],
      ['#cloudsMid', 10, [300, 520], [30, 75], 0.9],
      ['#cloudsFront', 7, [520, 900], [55, 95], 1],
    ];
    layers.forEach(([sel, n, [wMin, wMax], [yMin, yMax], op]) => {
      const layer = $(sel);
      for (let i = 0; i < n; i++) {
        const img = new Image();
        img.src = sprites[i % sprites.length]; img.alt = '';
        img.className = 'cloud';
        const k = Math.min(1, Math.max(0.45, innerWidth / 1100)); // mây nhỏ lại trên điện thoại
        img.style.width = `${rand(wMin, wMax) * k}px`;
        img.style.left = `${(i / n) * 100 + rand(-3, 3)}%`;
        img.style.top = `${rand(yMin, yMax)}%`;
        img.style.opacity = op;
        img.style.animationDelay = `${rand(-20, 0)}s`;
        layer.appendChild(img);
      }
    });
  }

  /* ================= Ảnh trôi giữa mây ================= */
  function fillMemories() {
    const layer = $('#memLayer');
    layer.innerHTML = '';
    const list = photos.slice(0, 12);
    const n = Math.max(list.length, 5);
    for (let i = 0; i < n; i++) {
      const p = list[i];
      const card = document.createElement('figure');
      card.className = 'mem-card';
      const depth = rand(0.65, 1.15);
      card.style.left = `${6 + (i / n) * 88}%`;
      card.style.top = `${rand(8, 58)}%`;
      card.style.setProperty('--s', depth.toFixed(2));
      card.style.setProperty('--r', `${rand(-12, 12).toFixed(1)}deg`);
      card.style.animationDelay = `${rand(-6, 0).toFixed(2)}s`;
      if (p) {
        const img = new Image(); img.src = p.src; img.alt = p.caption || 'Kỷ niệm';
        card.appendChild(img);
        if (p.caption) { const fc = document.createElement('figcaption'); fc.textContent = p.caption; card.appendChild(fc); }
      } else {
        card.classList.add('empty');
        card.innerHTML = '<span>📸</span><figcaption>Ảnh của hai đứa</figcaption>';
      }
      layer.appendChild(card);
    }
  }

  /* ================= Cuộn để bay ================= */
  function initSky() {
    // cửa sổ máy bay
    const win = $('#bpWindows');
    for (let x = 150; x <= 528; x += 17) {
      if (x > 312 && x < 440) continue; // chừa chỗ ghi tên
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('x', x); r.setAttribute('y', 88); r.setAttribute('width', 8); r.setAttribute('height', 11); r.setAttribute('rx', 4);
      win.appendChild(r);
    }

    if (!window.gsap || !window.ScrollTrigger) { $('#sky').classList.add('static'); return; }
    gsap.registerPlugin(ScrollTrigger);

    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: { trigger: '#sky', start: 'top top', end: 'bottom bottom', scrub: 1 },
    });
    tl.to('#skyStage', { '--n': 1, duration: 1 }, 0)
      .to('#skySun', { yPercent: 160, opacity: 0, duration: 0.7 }, 0)
      .to('#cloudsBack', { xPercent: -45, duration: 1 }, 0)
      .to('#memLayer', { xPercent: -70, duration: 1 }, 0)
      .to('#cloudsMid', { xPercent: -95, duration: 1 }, 0)
      .to('#cloudsFront', { xPercent: -150, duration: 1 }, 0)
      .fromTo('#bigPlane', { xPercent: -160, yPercent: 40, rotate: -8, scale: 0.8 },
        { xPercent: 0, yPercent: 0, rotate: -3, scale: 1, duration: 0.18, ease: 'power2.out' }, 0)
      .to('#bigPlane', { yPercent: -18, rotate: -1, duration: 0.6, ease: 'sine.inOut' }, 0.18)
      .to('#bigPlane', { xPercent: 170, yPercent: -140, rotate: -14, scale: 0.35, duration: 0.22, ease: 'power2.in' }, 0.78);

    const caps = $$('.sky-cap');
    const slots = [[0.06, 0.26], [0.28, 0.48], [0.5, 0.7], [0.74, 0.98]];
    caps.forEach((cap, i) => {
      const [a, b] = slots[i];
      tl.fromTo(cap, { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.05 }, a);
      if (i < caps.length - 1) tl.to(cap, { autoAlpha: 0, y: -40, duration: 0.05 }, b - 0.05);
      const num = $('.num', cap);
      if (num) {
        const obj = { v: 0 };
        tl.to(obj, {
          v: +num.dataset.to, duration: b - a - 0.08, ease: 'power1.out',
          onUpdate: () => { num.textContent = Math.round(obj.v).toLocaleString('vi-VN'); },
        }, a);
      }
    });

    // Hero chữ mờ dần khi cuộn đi
    gsap.to('.hero2-text', {
      yPercent: -20, opacity: 0, ease: 'none',
      scrollTrigger: { trigger: '.hero2', start: 'top top', end: 'bottom top', scrub: true },
    });
  }

  /* ================= Vé máy bay ================= */
  let ticketTimer, ticketIdx = 0;
  function updateTicket() {
    $('#tName').textContent = cfg.friend.toLocaleUpperCase('vi');
    const box = $('#tPhoto');
    clearInterval(ticketTimer);
    if (!photos.length) { box.innerHTML = '<span>📷</span>'; return; }
    box.innerHTML = '<img alt="">';
    const img = $('img', box);
    const show = () => { const p = photos[ticketIdx++ % photos.length]; img.src = p.src; img.alt = p.caption || ''; };
    show();
    if (photos.length > 1) ticketTimer = setInterval(show, 3000);
  }

  function initTicket() {
    const bc = $('#tBarcode');
    for (let i = 0; i < 70; i++) {
      const b = document.createElement('i');
      b.style.width = `${[1, 1, 2, 3, 1, 4][Math.floor(Math.random() * 6)]}px`;
      bc.appendChild(b);
    }
    const stub = $('#tStub'); const ticket = $('#ticket');
    const tear = () => {
      if (ticket.classList.contains('torn')) { ticket.classList.remove('torn'); return; }
      ticket.classList.add('torn');
    };
    stub.addEventListener('click', tear);
    stub.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tear(); } });
    $('#tReturn').addEventListener('click', tear);

    // nghiêng vé theo chuột
    if (!reduce && matchMedia('(hover: hover)').matches) {
      ticket.addEventListener('pointermove', (e) => {
        const r = ticket.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5; const y = (e.clientY - r.top) / r.height - 0.5;
        ticket.style.transform = `perspective(1000px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg)`;
        ticket.style.setProperty('--gx', `${(x + 0.5) * 100}%`);
      });
      ticket.addEventListener('pointerleave', () => { ticket.style.transform = ''; });
    }
  }

  /* ================= Sự kiện từ app.js ================= */
  document.addEventListener('cfg:update', (e) => {
    cfg = e.detail;
    updateTicket();
    $('#bpName').textContent = cfg.friend.toLocaleUpperCase('vi').slice(0, 14);
    if (introOpened) runFlaps();
    else $('#flapName').textContent = cfg.friend.toLocaleUpperCase('vi');
  });
  document.addEventListener('photos:update', (e) => { photos = e.detail; updateTicket(); fillMemories(); });
  document.addEventListener('intro:opened', () => { introOpened = true; runFlaps(); });

  initGlobe();
  fillClouds();
  fillMemories();
  initSky();
  initTicket();
})();
