/* Elovate — фон, тема, перекраска и замена иконок уровней (document_start) */
(() => {
  const FZ = globalThis.FZ;
  const ext = FZ.ext;
  FZ.bus = new EventTarget();

  /* ---------- Сторож <html> ----------
     FACEIT при загрузке (особенно в Zen) иногда перезаписывает class/style у <html>, выкидывает
     наш слой фона или подменяет <body>. Всё, что Elovate вешает на <html>, идёт через
     FZ.htmlClass / FZ.htmlVar — сторож возвращает это сразу после любой чужой правки. */
  const root = () => document.documentElement;
  const keepCls = new Map();
  const keepVars = new Map();
  let keptRoot = null, rootMo = null, lastBody = null;
  FZ.htmlClass = (c, on) => {
    on = !!on;
    keepCls.set(c, on);
    const h = root();
    if (h && h.classList.contains(c) !== on) h.classList.toggle(c, on);
  };
  FZ.hasHtmlClass = (c) => !!keepCls.get(c);
  FZ.htmlVar = (k, v) => {
    const h = root();
    if (v == null) { keepVars.delete(k); if (h) h.style.removeProperty(k); return; }
    v = String(v);
    keepVars.set(k, v);
    if (h && h.style.getPropertyValue(k) !== v) h.style.setProperty(k, v);
  };
  function enforce() {
    const h = root();
    if (!h) return;
    if (h !== keptRoot) watchRoot(h);
    for (const [c, on] of keepCls) if (h.classList.contains(c) !== on) h.classList.toggle(c, on);
    for (const [k, v] of keepVars) if (h.style.getPropertyValue(k) !== v) h.style.setProperty(k, v);
    if (FZ.bgLayer && !FZ.bgLayer.isConnected) h.appendChild(FZ.bgLayer);
    if (document.body && document.body !== lastBody) {
      const first = !lastBody;
      lastBody = document.body;
      if (!first) FZ.bus.dispatchEvent(new Event('body')); // <body> подменили — наблюдатели переподключаются
    }
  }
  function watchRoot(h) {
    keptRoot = h;
    if (rootMo) rootMo.disconnect();
    rootMo = new MutationObserver(enforce);
    rootMo.observe(h, { attributes: true, attributeFilter: ['class', 'style'], childList: true });
  }
  new MutationObserver(enforce).observe(document, { childList: true });
  enforce();
  setInterval(enforce, 1500); // страховка, если наблюдатель что-то пропустил
  /* Наблюдать за <body> так, чтобы это пережило его подмену */
  FZ.observeBody = (mo, cfg) => {
    const attach = () => { if (document.body) { mo.disconnect(); mo.observe(document.body, cfg); } };
    attach();
    FZ.bus.addEventListener('body', attach);
    return attach;
  };

  // сразу делаем страницу непрозрачной (до загрузки настроек), чтобы прозрачность Zen не мигала
  FZ.htmlClass('fz-opaque', true);

  let S = null;
  let lvlMedia = {};
  let gen = 1;
  const touched = new Set();
  const swaps = [];
  let pending = [];
  let scheduled = false;
  let stopAnim = null;
  let blobUrl = null;

  async function load() {
    S = await FZ.getSettings();
    lvlMedia = (await FZ.getMedia('lvl')) || {};
    FZ.S = S;
    FZ.lvlMedia = lvlMedia;
  }

  FZ.activeTheme = () => (S && S.themeEnabled ? S.theme : FZ.PRESET_THEMES.faceit);
  FZ.lvl = (level, size = 22, elo = 0) => {
    if (elo) level = FZ.dispLevel(level, elo); // 2001+ Elo → расширенный уровень 10–20
    const style = S && S.levelIconsEnabled ? S.levelStyle : 'ring';
    return FZ.levelSvg(level, style, size, style === 'custom' ? lvlMedia : null);
  };

  /* ---------- CSS-переменные (через CSSOM, чтобы не упираться в CSP) ---------- */
  function applyVars() {
    const t = FZ.activeTheme();
    const rgb = (h) => {
      const c = FZ.hexToRgb(h);
      return `${c.r},${c.g},${c.b}`;
    };
    const vars = {
      '--fz-accent': t.accent,
      '--fz-accent-rgb': rgb(t.accent),
      '--fz-accent2': t.accent2,
      '--fz-bg': t.bg,
      '--fz-bg-solid': t.bg,
      '--fz-bg-rgb': rgb(t.bg),
      '--fz-surface': t.surface,
      '--fz-surface-rgb': rgb(t.surface),
      '--fz-text': t.text,
      '--fz-muted': t.muted,
      '--fz-surface-op': String(S.surfaceOpacity),
      '--fz-blur': (S.bgBlur || 0) + 'px',
      '--fz-dim': String(S.bgDim),
    };
    for (const [k, v] of Object.entries(vars)) FZ.htmlVar(k, v);
    FZ.htmlClass('fz-themed', !!S.themeEnabled);
    FZ.htmlClass('fz-has-bg', !!S.bgEnabled);
    FZ.htmlClass('fz-opaque', S.opaquePage !== false);
    FZ.htmlClass('fz-no-topfade', !!S.bgEnabled && !S.topFade);
  }

  /* ---------- Пауза анимированного фона ----------
     Вкладка скрыта — всегда; плюс по настройкам: в матчруме и когда окно браузера не в фокусе
     (ты в игре). Видео, пресеты и обои Wallpaper Engine слушают событие 'bgpause'. */
  let bgPaused = false;
  function wantPause() {
    if (document.hidden) return true;
    if (!S) return false;
    if (S.bgPauseBlur !== false && !document.hasFocus()) return true;
    if (S.bgPauseRoom !== false && /\/room\//.test(location.pathname)) return true;
    return false;
  }
  function checkPause() {
    const p = wantPause();
    if (p === bgPaused) return;
    bgPaused = p;
    FZ.htmlClass('fz-bg-paused', p);
    FZ.bus.dispatchEvent(new CustomEvent('bgpause', { detail: p }));
  }
  FZ.bgPaused = () => bgPaused;
  document.addEventListener('visibilitychange', checkPause);
  window.addEventListener('focus', checkPause);
  window.addEventListener('blur', checkPause);
  setInterval(checkPause, 1000); // смена страницы в SPA (матчрум) событий не даёт

  /* ---------- Фон ---------- */
  function stopBg() {
    if (stopAnim) stopAnim();
    stopAnim = null;
    FZ.bgLayer = null;
    const old = document.getElementById('fz-bg');
    if (old) old.remove();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
    blobUrl = null;
  }

  async function toBlobUrl(dataUrl) {
    try {
      const b = await (await fetch(dataUrl)).blob();
      blobUrl = URL.createObjectURL(b);
      return blobUrl;
    } catch (e) {
      return dataUrl;
    }
  }

  function videoEl(src) {
    const v = document.createElement('video');
    v.className = 'fz-bg-media';
    v.muted = true;
    v.loop = true;
    v.autoplay = true;
    v.playsInline = true;
    v.src = src;
    if (!bgPaused) v.play().catch(() => {});
    const onPause = () => (bgPaused ? v.pause() : v.play().catch(() => {}));
    FZ.bus.addEventListener('bgpause', onPause);
    stopAnim = () => FZ.bus.removeEventListener('bgpause', onPause);
    return v;
  }
  /* Обои Wallpaper Engine: пока грузятся — видно превью (оно же идёт в «стекло»), потом плавно появляются живые */
  function weEl(we, previewSrc) {
    const holder = imgEl(previewSrc);
    holder.classList.add('fz-we');
    let inst = null;
    try {
      const Q = { max: [60, 1], balance: [30, 1], eco: [24, 0.75], min: [15, 0.5] }[S.weQuality] || [30, 1];
      // свои значения свойств обоев (часы, дата…) и «чистый вид» — поверх родных
      const mine = (S.weUser && S.weUser[we.title]) || {};
      const props = Object.assign({}, we.props || {});
      for (const [k, v] of Object.entries(mine)) if (k !== '__clean') props[k] = Object.assign({}, props[k], { value: v });
      we = Object.assign({}, we, { props, clean: !!mine.__clean });
      inst = FZ.weMount(we, {
        fps: Q[0], scale: Q[1],
        ready: () => holder.classList.add('fz-we-on'),
        fail: (e) => {
          console.warn('[Elovate] обои Wallpaper Engine не запустились — оставляю превью:', e && e.message);
          if (inst) inst.destroy();
          inst = null;
        },
      });
    } catch (e) {
      console.warn('[Elovate] обои Wallpaper Engine:', e && e.message);
      return holder;
    }
    holder.appendChild(inst.el);
    inst.setPaused(bgPaused);
    const onPause = () => inst && inst.setPaused(bgPaused);
    FZ.bus.addEventListener('bgpause', onPause);
    // мышь: обои лежат под страницей и событий не получают — пересылаем координаты сами
    const offs = [];
    if (S.weMouse !== false) {
      let mx = 0, my = 0, queued = false, lx = 0, ly = 0;
      // координаты относительно слоя обоев (он чуть больше окна, если включено размытие)
      const send = (m) => {
        if (!inst) return;
        const r = holder.getBoundingClientRect();
        m.x -= r.left; m.y -= r.top; m.w = r.width; m.h = r.height;
        inst.mouse(m);
      };
      const flush = () => { queued = false; send({ k: 'move', x: mx, y: my, mx: mx - lx, my: my - ly }); lx = mx; ly = my; };
      const on = (target, type, fn, opt) => { target.addEventListener(type, fn, opt); offs.push(() => target.removeEventListener(type, fn, opt)); };
      const opt = { passive: true, capture: true };
      on(window, 'mousemove', (e) => { mx = e.clientX; my = e.clientY; if (!queued) { queued = true; requestAnimationFrame(flush); } }, opt);
      on(window, 'mousedown', (e) => send({ k: 'down', x: e.clientX, y: e.clientY, btn: e.button, b: e.buttons }), opt);
      on(window, 'mouseup', (e) => send({ k: 'up', x: e.clientX, y: e.clientY, btn: e.button, b: e.buttons }), opt);
      on(window, 'wheel', (e) => send({ k: 'wheel', x: e.clientX, y: e.clientY, dx: e.deltaX, dy: e.deltaY }), opt);
      on(document, 'mouseleave', () => send({ k: 'leave', x: mx, y: my }), opt);
    }
    stopAnim = () => {
      FZ.bus.removeEventListener('bgpause', onPause);
      offs.forEach((f) => f());
      if (inst) inst.destroy();
      inst = null;
    };
    return holder;
  }

  function imgEl(src) {
    const d = document.createElement('div');
    d.className = 'fz-bg-media';
    d.style.setProperty('background-image', `url("${src.replace(/"/g, '%22')}")`);
    return d;
  }

  function canvasPreset(kind) {
    const c = document.createElement('canvas');
    c.className = 'fz-bg-media';
    const ctx = c.getContext('2d');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    let w = 0, h = 0, raf = 0, last = 0;
    const resize = () => {
      w = c.width = Math.floor(innerWidth * dpr);
      h = c.height = Math.floor(innerHeight * dpr);
    };
    resize();
    window.addEventListener('resize', resize);
    const t = FZ.activeTheme();
    const A = FZ.hexToRgb(t.accent), B = FZ.hexToRgb(t.accent2);
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    let step, fps = 60;

    if (kind === 'particles') {
      const P = Array.from({ length: 90 }, () => ({
        x: Math.random(), y: Math.random(),
        vx: (Math.random() - 0.5) * 0.0005, vy: (Math.random() - 0.5) * 0.0005,
        r: Math.random() * 1.6 + 0.5, k: Math.random(),
      }));
      step = () => {
        ctx.clearRect(0, 0, w, h);
        for (const p of P) {
          p.x = (p.x + p.vx + 1) % 1;
          p.y = (p.y + p.vy + 1) % 1;
        }
        const lim = 130 * dpr;
        for (let i = 0; i < P.length; i++) {
          const a = P[i], ax = a.x * w, ay = a.y * h;
          for (let j = i + 1; j < P.length; j++) {
            const b = P[j], dx = ax - b.x * w, dy = ay - b.y * h, d = Math.hypot(dx, dy);
            if (d < lim) {
              ctx.strokeStyle = `rgba(${A.r},${A.g},${A.b},${(1 - d / lim) * 0.25})`;
              ctx.lineWidth = dpr * 0.7;
              ctx.beginPath();
              ctx.moveTo(ax, ay);
              ctx.lineTo(b.x * w, b.y * h);
              ctx.stroke();
            }
          }
          const col = a.k > 0.5 ? A : B;
          ctx.fillStyle = `rgba(${col.r},${col.g},${col.b},.85)`;
          ctx.beginPath();
          ctx.arc(ax, ay, a.r * dpr, 0, Math.PI * 2);
          ctx.fill();
        }
      };
    } else {
      // matrix rain
      fps = 18;
      const fs = 16 * dpr;
      let drops = [];
      const chars = 'アイウエオカキクケコサシスセソ0123456789ABCDEF<>/*+-';
      step = () => {
        const cols = Math.ceil(w / fs);
        if (drops.length !== cols) drops = Array.from({ length: cols }, () => Math.random() * -50);
        ctx.fillStyle = 'rgba(0,0,0,.12)';
        ctx.fillRect(0, 0, w, h);
        ctx.font = `${fs}px monospace`;
        for (let i = 0; i < cols; i++) {
          const ch = chars[(Math.random() * chars.length) | 0];
          const y = drops[i] * fs;
          ctx.fillStyle = Math.random() > 0.97 ? '#fff' : `rgba(${A.r},${A.g},${A.b},.9)`;
          ctx.fillText(ch, i * fs, y);
          if (y > h && Math.random() > 0.975) drops[i] = 0;
          drops[i] += 1;
        }
      };
    }

    const loop = (ts) => {
      raf = requestAnimationFrame(loop);
      if (bgPaused || ts - last < 1000 / fps) return;
      last = ts;
      step();
    };
    if (reduce) step();
    else raf = requestAnimationFrame(loop);
    stopAnim = () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
    return c;
  }

  function cssPreset(kind) {
    const d = document.createElement('div');
    d.className = 'fz-bg-media fz-preset fz-preset-' + kind;
    const n = kind === 'aurora' ? 4 : kind === 'synthwave' ? 2 : 0;
    for (let i = 0; i < n; i++) {
      const b = document.createElement('i');
      b.className = 'fz-p' + i;
      d.appendChild(b);
    }
    return d;
  }

  /* ---------- Стекло без backdrop-filter ----------
     В Firefox backdrop-filter часто не видит фон через скролл-контейнер FACEIT (contain: paint).
     Поэтому один раз рисуем размытую и притемнённую копию фона (под размер окна) и кладём её
     в CSS-переменную --fz-glass-img: карточки показывают её как фиксированный фон = эффект стекла. */
  let glassToken = 0;
  async function buildGlass() {
    const token = ++glassToken;
    FZ.htmlVar('--fz-glass-img', null);
    FZ.htmlClass('fz-glass', false);
    if (!S.bgEnabled || !(S.glassBlur > 0)) return false;
    const media = document.querySelector('#fz-bg .fz-bg-media');
    if (!media) return false;
    let src = null, sw = 0, sh = 0;
    try {
      if (media.tagName === 'VIDEO') {
        if (media.readyState < 2) await new Promise((r) => media.addEventListener('loadeddata', r, { once: true }));
        src = media; sw = media.videoWidth; sh = media.videoHeight;
      } else if (media.tagName === 'CANVAS') {
        src = media; sw = media.width; sh = media.height;
      } else {
        const m = (media.style.backgroundImage || '').match(/url\("?(.*?)"?\)\s*$/);
        if (!m) return false; // CSS-пресеты (aurora и т.п.) — без картинки, остаётся backdrop-filter
        const img = new Image();
        if (!/^(data:|blob:)/.test(m[1])) img.crossOrigin = 'anonymous';
        img.src = m[1];
        await img.decode();
        src = img; sw = img.naturalWidth; sh = img.naturalHeight;
      }
      if (!sw || !sh || token !== glassToken) return false;
      const W = Math.min(1600, innerWidth), H = Math.max(1, Math.round((W * innerHeight) / innerWidth));
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      const pad = S.glassBlur * 2;
      const k = Math.max((W + pad * 2) / sw, (H + pad * 2) / sh);
      const dw = sw * k, dh = sh * k;
      ctx.filter = `blur(${S.glassBlur}px)`;
      ctx.drawImage(src, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.filter = 'none';
      const b = FZ.hexToRgb(FZ.activeTheme().bg);
      ctx.fillStyle = `rgba(${b.r},${b.g},${b.b},${S.bgDim})`;
      ctx.fillRect(0, 0, W, H);
      const url = c.toDataURL('image/jpeg', 0.82); // бросит, если картинка чужая без CORS
      if (token !== glassToken) return false;
      FZ.htmlVar('--fz-glass-img', `url("${url}")`);
      FZ.htmlClass('fz-glass', true);
      return true;
    } catch (e) {
      return false;
    }
  }
  let glassResize = null;
  window.addEventListener('resize', () => {
    clearTimeout(glassResize);
    glassResize = setTimeout(() => S && S.bgEnabled && buildGlass(), 500);
  });

  async function applyBackground() {
    stopBg();
    FZ.htmlClass('fz-has-bg', !!S.bgEnabled);
    if (!S.bgEnabled) return;
    const layer = document.createElement('div');
    layer.id = 'fz-bg';
    layer.className = 'fz-root';
    let media = null;
    if (S.bgType === 'preset') {
      media = ['particles', 'matrix'].includes(S.bgPreset) ? canvasPreset(S.bgPreset) : cssPreset(S.bgPreset);
    } else {
      let src = '', mime = '';
      if (S.bgType === 'upload') {
        const m = await FZ.getMedia('bg');
        if (m && m.data) {
          mime = m.mime || '';
          src = await toBlobUrl(m.data);
          if (m.we && S.weFull !== false && FZ.weMount) media = weEl(m.we, src);
        }
      } else if (S.bgUrl) {
        src = S.bgUrl;
        mime = /\.(mp4|webm|ogv|mov)(\?|#|$)/i.test(src) ? 'video/*' : 'image/*';
      }
      if (src && !media) media = mime.startsWith('video') ? videoEl(src) : imgEl(src);
    }
    if (media) layer.appendChild(media);
    const dim = document.createElement('div');
    dim.className = 'fz-bg-dim';
    layer.appendChild(dim);
    FZ.bgLayer = layer;
    root().appendChild(layer);
  }

  /* ---------- Проход по DOM: поверхности, оранжевый акцент, иконки уровней ---------- */
  const anyActive = () =>
    S && ((S.themeEnabled && (S.recolorSurfaces || S.recolorAccent)) || S.bgEnabled || S.levelIconsEnabled);

  function setP(el, prop, val) {
    if (!el.__fzOrig) el.__fzOrig = {};
    if (!(prop in el.__fzOrig)) el.__fzOrig[prop] = [el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)];
    el.style.setProperty(prop, val, 'important');
    touched.add(el);
  }

  /* Элемент получил «стекло», пока был маленьким (страница ещё не разложилась), а потом
     вырос на весь экран — тогда стекло мутит всё. Снимаем и перекрашиваем заново. */
  setInterval(() => {
    for (const el of touched) {
      if (!el.__fzGlass) continue;
      if (!el.isConnected) { touched.delete(el); continue; }
      const r = el.getBoundingClientRect();
      if (r.width * r.height <= innerWidth * innerHeight * 0.4) continue;
      const o = el.__fzOrig || {};
      for (const p of Object.keys(o)) {
        if (o[p][0]) el.style.setProperty(p, o[p][0], o[p][1]);
        else el.style.removeProperty(p);
      }
      el.__fzOrig = null; el.__fzGlass = false; el.__fzGen = -1;
      touched.delete(el);
      queue([el]);
    }
  }, 1500);

  function revertAll() {
    for (const el of touched) {
      const o = el.__fzOrig || {};
      for (const p of Object.keys(o)) {
        if (o[p][0]) el.style.setProperty(p, o[p][0], o[p][1]);
        else el.style.removeProperty(p);
      }
      el.__fzOrig = null;
    }
    touched.clear();
    swaps.splice(0).forEach(unswap);
    gen++;
  }

  const isOrange = (c) => {
    const h = FZ.rgbToHsl(c);
    return h.h >= 8 && h.h <= 32 && h.s > 0.75 && h.l > 0.4 && h.l < 0.64;
  };
  const isNeutralDark = (c) => {
    const h = FZ.rgbToHsl(c);
    return h.s < 0.3 && FZ.lum(c) < 0.17;
  };

  /* Всплывающие слои (модалки профиля, меню, опросы, тултипы): их нельзя делать прозрачными —
     иначе сквозь них видно страницу под ними и всё смешивается. */
  const OVERLAY_SEL = '[role="dialog"],[aria-modal="true"],[role="menu"],[role="listbox"],[role="tooltip"],[role="alertdialog"],[data-radix-popper-content-wrapper],[data-floating-ui-portal]';
  const solidSurface = (L, alpha) => {
    const t = FZ.activeTheme();
    const base = L < 0.05 ? FZ.hexToRgb(t.bg) : FZ.hexToRgb(t.surface);
    const c = FZ.mix(base, { r: 255, g: 255, b: 255 }, Math.max(0, L - 0.075) * 1.1);
    return `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${alpha})`;
  };

  function surfaceFor(L, big) {
    const t = FZ.activeTheme();
    const op = S.bgEnabled ? S.surfaceOpacity : 1;
    if (big) {
      if (S.bgEnabled) return 'transparent';
      const b = FZ.hexToRgb(t.bg);
      return `rgb(${b.r | 0},${b.g | 0},${b.b | 0})`;
    }
    const base = L < 0.05 ? FZ.hexToRgb(t.bg) : FZ.hexToRgb(t.surface);
    const c = FZ.mix(base, { r: 255, g: 255, b: 255 }, Math.max(0, L - 0.075) * 1.1);
    return `rgba(${c.r | 0},${c.g | 0},${c.b | 0},${op})`;
  }

  const LVL_SRC = /skill[_-]?level[_-]?(\d{1,2})|faceit[_-]?level[_-]?(\d{1,2})|skill-icons\/[^"]*?(\d{1,2})/i;

  /* ---------- Распознавание иконок уровня FACEIT ----------
     1) <img src=".../skill_level_7..."> (старые места)
     2) SVG-кольцо + цифра 1..10 рядом (новый UI: профиль, матчрум, лобби) — проверяем цвет кольца */
  const LVL_RGB = { gray: [238, 238, 238], green: [28, 228, 0], yellow: [255, 200, 0], orange: [255, 99, 9], red: [254, 31, 0] };
  const lvlGroup = (l) => (l <= 1 ? 'gray' : l <= 3 ? 'green' : l <= 7 ? 'yellow' : l <= 9 ? 'orange' : 'red');
  const near = (c, ref, tol) => Math.abs(c.r - ref[0]) + Math.abs(c.g - ref[1]) + Math.abs(c.b - ref[2]) <= tol;
  const isLevelColor = (c) => c && Object.values(LVL_RGB).some((ref) => near(c, ref, 12));

  function svgColors(svg) {
    const out = [];
    const nodes = [svg, ...svg.querySelectorAll('path,circle,rect,ellipse,polygon,stop')].slice(0, 16);
    for (const n of nodes) {
      for (const a of ['stroke', 'fill', 'stop-color']) {
        const v = n.getAttribute(a);
        if (v && v[0] === '#') out.push(FZ.hexToRgb(v));
        else if (v && v.startsWith('rgb')) out.push(FZ.parseRgb(v));
      }
      try {
        const cs = getComputedStyle(n);
        out.push(FZ.parseRgb(cs.stroke), FZ.parseRgb(cs.fill), FZ.parseRgb(cs.color));
      } catch (e) { /* noop */ }
    }
    return out.filter(Boolean);
  }

  const LVL_TEXT = /^(10|[1-9])$/;
  const LVL_WORDS = /(?:skill\s*level|level|lvl|уровень(?:\s*скилла)?|рівень(?:\s*скіла)?|nivel|niveau|stufe|seviye|poziom|livello)\s*:?\s*(\d{1,2})/i;
  const LVL_CLASS = /skill.?level|skill.?icon|level.?(icon|badge|indicator|gauge|ring|circle|holder|wrapper)|SkillLevel|LevelIcon/i;
  const clsOf = (el) => (typeof el.className === 'string' ? el.className : (el.className && el.className.baseVal) || '');

  /* Текст блока без подписи-тултипа («Уровень скилла 6») → число 1..10 или 0 */
  function textOf(el) {
    let t = '';
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement && n.parentElement.closest('.fz-root') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    while (w.nextNode()) t += w.currentNode.nodeValue;
    return t;
  }
  function levelText(el) {
    const t = textOf(el).replace(new RegExp(LVL_WORDS.source, 'gi'), '').replace(/\s+/g, '');
    return LVL_TEXT.test(t) ? +t : 0;
  }
  function levelAttr(el) {
    for (const a of ['aria-label', 'title', 'data-tooltip', 'data-tip', 'data-tooltip-content', 'alt', 'data-testid']) {
      const v = el.getAttribute && el.getAttribute(a);
      const m = v && v.match(LVL_WORDS);
      if (m && +m[1] >= 1 && +m[1] <= 10) return +m[1];
    }
    return 0;
  }
  const smallBox = (el) => {
    const r = el.getBoundingClientRect();
    if (!r.width) return true; // ещё не отрисован — не отбрасываем
    return r.width <= 110 && r.height <= 110 && Math.abs(r.width - r.height) <= Math.max(10, r.width * 0.4);
  };
  function boxColors(box) {
    const out = [];
    const nodes = [box, ...box.querySelectorAll('*')].slice(0, 24);
    for (const n of nodes) {
      if (n.tagName && n.tagName.toLowerCase() === 'svg') out.push(...svgColors(n));
      try {
        const cs = getComputedStyle(n);
        out.push(FZ.parseRgb(cs.color), FZ.parseRgb(cs.borderTopColor), FZ.parseRgb(cs.backgroundColor));
        const g = (cs.backgroundImage || '').match(/rgba?\([^)]+\)/g);
        if (g) g.forEach((x) => out.push(FZ.parseRgb(x)));
      } catch (e) { /* noop */ }
    }
    return out.filter((c) => c && c.a !== 0);
  }

  /* Выученные через ПКМ «это иконка уровня» сигнатуры (наборы классов) */
  const learned = () => (S && S.levelSignatures) || [];
  const matchesLearned = (el) => {
    if (!el.classList || !el.classList.length) return false;
    return learned().some((sig) => sig.length && sig.every((c) => el.classList.contains(c)));
  };

  /* Главный детектор: вернёт { el, lvl } или null */
  function detectLevel(el, tag) {
    // 0) FACEIT: <svg role="img" data-level="6"> — самый надёжный признак
    const dl = el.getAttribute && el.getAttribute('data-level');
    if (dl && /^(10|[1-9])$/.test(dl) && (tag === 'svg' || el.getAttribute('role') === 'img')) return { el, lvl: +dl };
    if (tag === 'img') {
      const m = (el.currentSrc || el.src || '').match(LVL_SRC);
      if (m) return { el, lvl: +(m[1] || m[2] || m[3]) };
      const a = levelAttr(el);
      return a ? { el, lvl: a } : null;
    }
    // 1) выученная сигнатура
    if (matchesLearned(el)) {
      const lvl = levelText(el) || levelAttr(el);
      if (lvl) return { el, lvl };
    }
    // 2) класс styled-components со словом level/skill
    if (LVL_CLASS.test(clsOf(el)) && smallBox(el)) {
      const lvl = levelText(el) || levelAttr(el);
      if (lvl) return { el, lvl };
    }
    // 3) aria-label/title «Skill level 6» / «Уровень скилла 6»
    const attr = levelAttr(el);
    if (attr && smallBox(el)) return { el, lvl: attr };
    // 4) элемент с цифрой 1..10 → ищем вокруг кольцо (svg/canvas/conic-gradient) цвета уровня
    let own = '';
    for (const n of el.childNodes) if (n.nodeType === 3) own += n.nodeValue;
    own = own.trim();
    if (!LVL_TEXT.test(own) || el.children.length > 1) return null;
    const lvl = +own;
    const ref = LVL_RGB[lvlGroup(lvl)];
    let box = el, best = null;
    for (let i = 0; i < 5 && box && box !== document.body; i++, box = box.parentElement) {
      if (box.closest('.fz-root')) return null;
      if (levelText(box) !== lvl || !smallBox(box)) break;
      const shape = box.querySelector('svg, canvas') ||
        /conic-gradient|radial-gradient/.test(getComputedStyle(box).backgroundImage || '');
      const words = LVL_CLASS.test(clsOf(box)) || levelAttr(box) === lvl;
      if ((shape && boxColors(box).some((c) => near(c, ref, 70))) || words) best = box;
    }
    return best ? { el: best, lvl } : null;
  }

  function eloNear(svg) {
    let box = svg.parentElement;
    for (let i = 0; i < 3 && box; i++, box = box.parentElement) {
      if (box.closest('.fz-root')) return 0;
      if (box.getBoundingClientRect().width > 260) break;
      const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        if (svg.contains(n) || (n.parentElement && n.parentElement.closest('.fz-root'))) continue;
        const d = n.nodeValue.replace(/[\s\u00a0\u202f\u2009,.]/g, '');
        if (/^\d{3,5}$/.test(d) && +d >= 100) return +d;
      }
    }
    return 0;
  }
  // совместимость со старым вызовом
  function levelFromSvg(svg) {
    if (svg.classList.contains('fz-lvl-svg')) return null;
    const dl = svg.getAttribute('data-level');
    if (dl && /^(10|[1-9])$/.test(dl)) return { el: svg, lvl: +dl };
    // история матчей и др.: SkillIcon без data-level, цифра нарисована путями — уровень по Elo рядом
    if (/SkillIcon/.test(svg.getAttribute('class') || '')) {
      const e = eloNear(svg);
      if (e) return { el: svg, lvl: Math.min(10, FZ.levelFromElo(e)) };
    }
    const r = svg.getBoundingClientRect();
    if (r.width > 110 || r.height > 110) return null;
    const t = svg.querySelector(':scope > title');
    const m = (svg.getAttribute('aria-label') || (t && t.textContent) || '').match(LVL_WORDS);
    return m ? { el: svg, lvl: +m[1] } : null;
  }

  /* ПКМ → «Elovate: это иконка уровня» */
  FZ.learnLevelIcon = async (target) => {
    let el = target, box = null;
    for (let i = 0; i < 6 && el && el !== document.body; i++, el = el.parentElement) {
      if (el.closest('.fz-root')) break;
      const lvl = levelText(el) || levelAttr(el);
      if (lvl && smallBox(el)) box = el;
      else if (box) break;
    }
    if (!box) {
      FZ.toast && FZ.toast('Elovate: не вижу здесь цифру уровня 1–10 — кликни прямо по иконке');
      return;
    }
    const sig = [...box.classList].filter((c) => c.length >= 3 && !c.startsWith('fz-')).slice(0, 4);
    if (!sig.length) {
      FZ.toast && FZ.toast('Elovate: у этого элемента нет классов, запомнить не получится');
      return;
    }
    const list = learned().filter((x) => x.join(' ') !== sig.join(' '));
    list.unshift(sig);
    await FZ.saveSettings({ levelSignatures: list.slice(0, 12), levelIconsEnabled: true });
    FZ.toast && FZ.toast('Elovate: запомнил иконку уровня — теперь заменяю такие везде');
  };
  // в Chrome нет menus.getTargetElement — запоминаем, по чему кликнули правой кнопкой
  let lastCtxTarget = null;
  document.addEventListener('contextmenu', (e) => { lastCtxTarget = e.target; }, true);
  if (FZ.ext.runtime.onMessage) FZ.ext.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'markLevel') {
      let t = null;
      try { if (FZ.ext.menus && FZ.ext.menus.getTargetElement) t = FZ.ext.menus.getTargetElement(msg.targetElementId); } catch (e) { /* noop */ }
      t = t || lastCtxTarget;
      if (t) FZ.learnLevelIcon(t);
    }
    return false;
  });

  /* Подмена делается ВНУТРИ исходного элемента, чтобы не ломать вёрстку FACEIT:
     - <img>   → меняем src на нашу иконку;
     - <svg>   → подменяем содержимое svg;
     - блок    → прячем детей и кладём нашу иконку поверх (position:absolute), размер блока не меняется. */
  const svgDataUrl = (html) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(html.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
  function iconSrc(lvl, size) {
    const html = FZ.lvl(lvl, size);
    const m = html.match(/^<img[^>]*src="([^"]+)"/);
    return m ? m[1].replace(/&amp;/g, '&') : svgDataUrl(html);
  }

  function applySwap(rec) {
    const { el, mode } = rec;
    if (mode === 'img') {
      rec.ours = iconSrc(rec.lvl, rec.size);
      if (el.srcset) el.removeAttribute('srcset');
      el.src = rec.ours;
    } else if (mode === 'svg') {
      // одна картинка внутри svg FACEIT: их CSS-классы (fill/stroke) её не перекрашивают
      el.setAttribute('viewBox', '0 0 32 32');
      FZ.setHTML(el, `<image data-fz-lvl="${rec.lvl}" href="${iconSrc(rec.lvl, 64).replace(/"/g, '&quot;')}" x="0" y="0" width="32" height="32"/>`);
    } else {
      el.classList.add('fz-lvl-host');
      FZ.setHTML(rec.span, FZ.lvl(rec.lvl, rec.size));
      if (rec.span.parentElement !== el) el.appendChild(rec.span);
    }
  }

  function swapLevel(el, lvl) {
    if (el.__fzSwap && el.__fzSwap.gen === gen) return;
    if (swaps.some((s) => s.el !== el && s.el.contains(el))) return;
    const r = el.getBoundingClientRect();
    const size = Math.round(Math.max(r.width, r.height)) || 24;
    const tag = el.tagName.toLowerCase();
    const mode = tag === 'img' ? 'img' : tag === 'svg' ? 'svg' : 'box';
    const rec = { el, lvl, size, gen, mode };
    if (mode === 'img') rec.orig = { src: el.getAttribute('src'), srcset: el.getAttribute('srcset') };
    else if (mode === 'svg') rec.orig = { html: el.innerHTML, viewBox: el.getAttribute('viewBox') };
    else {
      rec.span = document.createElement('span');
      rec.span.className = 'fz-lvl-swap fz-lvl-overlay fz-root';
      if (getComputedStyle(el).position === 'static') setP(el, 'position', 'relative');
    }
    el.__fzSwap = rec;
    swaps.push(rec);
    applySwap(rec);
  }

  function unswap(rec) {
    const { el, mode, orig } = rec;
    if (mode === 'img') {
      if (el.getAttribute('src') === rec.ours) {
        if (orig.src != null) el.setAttribute('src', orig.src);
        if (orig.srcset) el.setAttribute('srcset', orig.srcset);
      }
    } else if (mode === 'svg') {
      if (el.querySelector(':scope > image[data-fz-lvl]')) {
        FZ.setHTML(el, orig.html);
        if (orig.viewBox) el.setAttribute('viewBox', orig.viewBox);
        else el.removeAttribute('viewBox');
      }
    } else {
      el.classList.remove('fz-lvl-host');
      rec.span.remove();
    }
    el.__fzSwap = null;
  }

  /* React перерисовывает узлы — поддерживаем подмену и обновляем уровень */
  // страховка: иконки, которые проход пропустил (Elo дорисовался позже, ленивые строки истории)
  setInterval(() => {
    if (!S || !S.levelIconsEnabled || document.hidden) return;
    for (const svg of document.querySelectorAll('svg[data-level], svg[class*="SkillIcon"]')) {
      if (svg.__fzSwap || svg.classList.contains('fz-lvl-svg') || svg.classList.contains('fz-xl-hide') || svg.closest('.fz-root')) continue;
      if ((svg.__fzTry = (svg.__fzTry || 0) + 1) > 8) continue; // ~12 с попыток, дальше Elo рядом уже не появится
      const hit = levelFromSvg(svg);
      if (hit && hit.lvl >= 1 && hit.lvl <= 10) swapLevel(svg, hit.lvl);
    }
  }, 1500);
  setInterval(() => {
    if (!swaps.length) return;
    for (let i = swaps.length - 1; i >= 0; i--) {
      const s = swaps[i];
      if (!s.el.isConnected) {
        if (s.span) s.span.remove();
        swaps.splice(i, 1);
        continue;
      }
      if (s.mode === 'img') {
        const cur = s.el.getAttribute('src');
        if (cur !== s.ours) {
          const m = (cur || '').match(LVL_SRC);
          if (m) s.lvl = +(m[1] || m[2] || m[3]);
          s.orig = { src: cur, srcset: s.el.getAttribute('srcset') };
          applySwap(s);
        }
      } else if (s.mode === 'svg') {
        if (!s.el.querySelector(':scope > image[data-fz-lvl]')) {
          const hit = levelFromSvg(s.el);
          if (hit) s.lvl = hit.lvl;
          else if (/^(10|[1-9])$/.test(s.el.getAttribute('data-level') || '')) s.lvl = +s.el.getAttribute('data-level');
          s.orig = { html: s.el.innerHTML, viewBox: s.el.getAttribute('viewBox') };
          applySwap(s);
        }
      } else {
        const nl = levelText(s.el) || levelAttr(s.el);
        if (nl && nl !== s.lvl) {
          s.lvl = nl;
          applySwap(s);
        } else if (!s.el.classList.contains('fz-lvl-host') || s.span.parentElement !== s.el) applySwap(s);
      }
    }
  }, 1000);

  function recolorAccent(el, cs) {
    const t = FZ.activeTheme();
    const a = FZ.hexToRgb(t.accent);
    const props = ['color', 'background-color', 'fill', 'stroke',
      'border-top-color', 'border-bottom-color', 'border-left-color', 'border-right-color'];
    let bgHit = false, textHit = false;
    for (const p of props) {
      const c = FZ.parseRgb(cs.getPropertyValue(p));
      if (c && c.a > 0.25 && isOrange(c) && !isLevelColor(c)) {
        setP(el, p, `rgba(${a.r},${a.g},${a.b},${c.a})`);
        if (p === 'background-color' && c.a > 0.6) bgHit = true;
        if (p === 'color') textHit = true;
      }
    }
    // кнопка залита светлым акцентом (бирюза, лайм, жёлтый) — белый текст на ней не читается: делаем тёмный
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const L = 0.2126 * lin(a.r) + 0.7152 * lin(a.g) + 0.0722 * lin(a.b);
    if (bgHit && (L + 0.05) / 0.05 > 1.05 / (L + 0.05)) { // чёрный текст контрастнее белого (WCAG)
      const r = el.getBoundingClientRect();
      if (r.width < 700 && r.height < 90) { // кнопки и плашки, не целые блоки
        for (const x of [el, ...el.querySelectorAll('*')]) {
          const tc = FZ.parseRgb(getComputedStyle(x).color);
          if (tc && FZ.lum(tc) > 0.6) setP(x, 'color', '#0c0e10');
        }
      }
    }
    // текст цвета акента поверх яркого фона/обоев теряется — лёгкая тёмная обводка
    if (textHit && !bgHit) setP(el, 'text-shadow', '0 1px 2px rgba(0,0,0,.65), 0 0 1px rgba(0,0,0,.5)');
  }

  function inPartyRoom(el) {
    const sh = el.closest('[class*="_shell"]');
    return !!(sh && sh.querySelector(':scope > [class*="_partyPane"]'));
  }
  function processEl(el) {
    if (el.__fzGen === gen) return;
    el.__fzGen = gen;
    if (el.closest('.fz-root')) return;
    if (el.classList.contains('fz-noskin')) return; // Faceit Zero: подложку панели игры не красим
    const tag = el.tagName.toLowerCase();

    if (S.levelIconsEnabled) {
      let hit = null;
      try {
        hit = tag === 'svg' ? levelFromSvg(el) || detectLevel(el, tag) : detectLevel(el, tag);
      } catch (e) { /* noop */ }
      if (hit && hit.lvl >= 1 && hit.lvl <= 10 && !hit.el.closest('.fz-root')) {
        swapLevel(hit.el, hit.lvl);
        return;
      }
    }
    if (tag === 'img' || tag === 'video' || tag === 'canvas' || tag === 'iframe') return;

    const surf = S.bgEnabled || (S.themeEnabled && S.recolorSurfaces);
    const acc = S.themeEnabled && S.recolorAccent && S.theme.accent.toLowerCase() !== '#ff5500';
    if (!surf && !acc) return;
    const cs = getComputedStyle(el);

    // комнату чата группы оформляет styles.css целиком (стекло и плитки) — инлайн-подложки темы там только мешают
    if (surf && inPartyRoom(el)) return void (acc && recolorAccent(el, cs));
    if (surf && !/url\(/.test(cs.backgroundImage)) {
      const bg = FZ.parseRgb(cs.backgroundColor);
      if (bg && bg.a > 0.85 && isNeutralDark(bg)) {
        const r = el.getBoundingClientRect();
        const big = r.width * r.height > innerWidth * innerHeight * 0.4;
        // Корень всплывающего слоя: модалка профиля, меню, опрос, тултип, «липкая» шапка
        const isRoot = S.bgEnabled && (cs.position === 'fixed' || cs.position === 'sticky' || el.matches(OVERLAY_SEL));
        if (isRoot) {
          const glassOn = FZ.hasHtmlClass('fz-glass');
          if (big && glassOn) {
            // большая модалка: плотное стекло — страница под ней не просвечивает, фон остаётся
            const col = solidSurface(FZ.lum(bg), 0.82);
            setP(el, 'background-color', solidSurface(FZ.lum(bg), 1));
            setP(el, 'background-image', `linear-gradient(${col}, ${col}), var(--fz-glass-img)`);
            setP(el, 'background-attachment', 'scroll, fixed');
            setP(el, 'background-size', 'auto, 100% 100%');
            setP(el, 'background-repeat', 'no-repeat, no-repeat');
          } else {
            // меню/опрос/карточка друга/шапка — сплошной фон, чтобы читалось
            setP(el, 'background-color', solidSurface(FZ.lum(bg), 0.97));
            if (cs.backgroundImage !== 'none') setP(el, 'background-image', 'none');
          }
          return void (acc && recolorAccent(el, cs));
        }
        setP(el, 'background-color', surfaceFor(FZ.lum(bg), big));
        // мелочь (пустые аватарки и т.п.) и всё внутри модалок без «стекла»: в окне принятия матча предки
        // анимируются transform'ом, фон с attachment: fixed превращается в крошечную копию обоев
        const tiny = r.width < 140 || r.height < 90 || !!el.closest('[role="dialog"],[aria-modal="true"]');
        if (S.bgEnabled && !big && !tiny && S.glassBlur > 0) {
          el.__fzGlass = true;
          if (FZ.hasHtmlClass('fz-glass')) {
            const col = surfaceFor(FZ.lum(bg), false);
            setP(el, 'background-image', `linear-gradient(${col}, ${col}), var(--fz-glass-img)`);
            setP(el, 'background-attachment', 'scroll, fixed');
            setP(el, 'background-size', 'auto, 100% 100%');
            setP(el, 'background-position', '0 0, 0 0');
            setP(el, 'background-repeat', 'no-repeat, no-repeat');
          } else {
            setP(el, 'backdrop-filter', `blur(${S.glassBlur}px) saturate(1.15)`);
          }
        } else if (cs.backgroundImage !== 'none') {
          setP(el, 'background-image', 'none');
        }
      }
    }
    if (acc) recolorAccent(el, cs);
    if (S.bgEnabled) outlineButton(el, tag, cs);
  }

  /* Кнопки FACEIT «контуром» (прозрачный фон + тонкая серая рамка: «Друзья», вкладки, фильтры) на обоях
     теряются — даём тёмную полупрозрачную подложку и рамку поярче. Заливные кнопки не трогаем. */
  function outlineButton(el, tag, cs) {
    if (tag !== 'button' && tag !== 'a' && el.getAttribute('role') !== 'button' && el.getAttribute('role') !== 'tab') return;
    if (parseFloat(cs.borderTopWidth) < 0.5 || cs.borderTopStyle === 'none') return; // при масштабе FACEIT рамка бывает 0.9px
    const bg = FZ.parseRgb(cs.backgroundColor);
    if (bg && bg.a > 0.35) return;
    const r = el.getBoundingClientRect();
    if (r.height < 22 || r.height > 64 || r.width > 520 || !(el.textContent || '').trim()) return;
    setP(el, 'background-color', 'rgba(var(--fz-bg-rgb), .72)');
    const bc = FZ.parseRgb(cs.borderTopColor);
    // серую рамку — светлее; прозрачную (неактивные вкладки) — едва заметной; акцентную и белую (выбранная вкладка) не трогаем
    if (bc && bc.a < 0.1) setP(el, 'border-color', 'rgba(255,255,255,.12)');
    else if (bc && !isOrange(bc) && FZ.lum(bc) < 0.55) setP(el, 'border-color', 'rgba(255,255,255,.28)');
    setP(el, 'backdrop-filter', 'blur(8px)');
  }

  function runPass() {
    scheduled = false;
    const roots = pending;
    pending = [];
    if (!anyActive()) return;
    const list = [];
    for (const r of roots) {
      if (!r || r.nodeType !== 1 || !r.isConnected) continue;
      if (r.closest('.fz-root')) continue;
      list.push(r);
      const all = r.getElementsByTagName('*');
      for (let i = 0; i < all.length; i++) list.push(all[i]);
    }
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 16));
    const chunk = (i) => {
      const end = Math.min(list.length, i + 500);
      for (; i < end; i++) {
        try { processEl(list[i]); } catch (e) { /* noop */ }
      }
      if (i < list.length) idle(() => chunk(i));
    };
    chunk(0);
  }

  function queue(nodes) {
    for (const n of nodes) pending.push(n);
    if (!scheduled) {
      scheduled = true;
      setTimeout(runPass, 150);
    }
  }
  FZ.rescan = () => queue([document.body]);
  /* перекрасить один элемент заново (например, шапке матча убрали арт — теперь ей положено стекло) */
  FZ.restyle = (el) => { if (el && el.nodeType === 1) { el.__fzGen = -1; queue([el]); } };
  /* Полная перепроверка: элементы, которые обработали слишком рано (стили FACEIT ещё не
     догрузились), иначе так и остались бы непрозрачными до ручной смены настроек. Уже
     перекрашенные элементы проход не трогает — их фон больше не «тёмный непрозрачный». */
  FZ.refresh = () => { gen++; FZ.rescan(); };

  function startObserver() {
    const mo = new MutationObserver((muts) => {
      if (!anyActive()) return;
      const add = [];
      for (const m of muts) {
        if (m.type === 'attributes' && m.attributeName === 'class') {
          const t = m.target;
          // React сменил класс (состояние кнопки, догрузка стилей) — перепроверяем этот узел
          if (t.nodeType === 1 && !t.__fzSwap && !(t.classList && (t.classList.contains('fz-lvl-host') || t.classList.contains('fz-root')))) {
            t.__fzGen = 0;
            add.push(t);
          }
          continue;
        }
        if (m.type === 'attributes' && m.target.__fzSwap) {
          const nl = +m.target.getAttribute('data-level');
          if (nl >= 1 && nl <= 10 && nl !== m.target.__fzSwap.lvl) {
            m.target.__fzSwap.lvl = nl;
            applySwap(m.target.__fzSwap);
          }
          continue;
        }
        for (const n of m.addedNodes) {
          if (n.nodeType === 1 && !(n.classList && n.classList.contains('fz-root'))) add.push(n);
          else if (n.nodeType === 3 && S.levelIconsEnabled && n.parentElement && LVL_TEXT.test(n.nodeValue.trim())) {
            // цифра уровня дорисовалась позже кольца — перепроверяем SVG рядом
            let b = n.parentElement, top = b;
            for (let i = 0; i < 3 && b; i++, b = b.parentElement) {
              b.__fzGen = 0;
              b.querySelectorAll('svg').forEach((x) => (x.__fzGen = 0));
              top = b;
            }
            add.push(top);
          }
        }
      }
      if (add.length) queue(add);
    });
    FZ.observeBody(mo, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-level', 'class'] });
    FZ.bus.addEventListener('body', () => { revertAll(); FZ.rescan(); });
  }

  function whenBody(fn) {
    if (document.body) fn();
    else document.addEventListener('DOMContentLoaded', fn, { once: true });
  }

  /* Zen Internet (sameerasw) вставляет <style id="zeninternet-styles"> с прозрачностью.
     При «непрозрачной странице» выключаем этот лист на FACEIT (media="not all"), не удаляя его. */
  function zenInternetGuard() {
    const el = document.getElementById('zeninternet-styles');
    if (!el || !S) return;
    const off = S.opaquePage !== false;
    if (off && el.media !== 'not all') el.media = 'not all';
    else if (!off && el.media === 'not all') el.media = '';
  }
  setInterval(zenInternetGuard, 800);
  document.addEventListener('DOMContentLoaded', zenInternetGuard);

  FZ.ready = (async () => {
    await load();
    // язык: переводим только то, что рисует Elovate (.fz-root), страницу FACEIT не трогаем
    if (FZ.setLang) { FZ.setLang(S.lang); whenBody(() => FZ.i18nWatch(document.body, '.fz-root')); }
    checkPause();
    zenInternetGuard();
    applyVars();
    await applyBackground();
    buildGlass().then((ok) => { if (ok && document.body) { revertAll(); FZ.rescan(); } });
    whenBody(() => {
      startObserver();
      FZ.rescan();
      // догоняем ленивую отрисовку SPA и поздно догруженные стили FACEIT
      for (const ms of [800, 2000, 4500, 9000]) setTimeout(FZ.refresh, ms);
      window.addEventListener('load', () => setTimeout(FZ.refresh, 300), { once: true });
    });
  })();

  ext.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'local') return;
    if (!changes.settings && !changes['media:bg'] && !changes['media:lvl']) return;
    const prev = S;
    await load();
    applyVars();
    const bgKeys = ['bgEnabled', 'bgType', 'bgPreset', 'bgUrl', 'weFull', 'weMouse', 'weQuality'];
    const weUserChanged = JSON.stringify(prev.weUser || {}) !== JSON.stringify(S.weUser || {});
    checkPause();
    const themeChanged = JSON.stringify(prev.theme) !== JSON.stringify(S.theme) || prev.themeEnabled !== S.themeEnabled;
    if (changes['media:bg'] || weUserChanged || bgKeys.some((k) => prev[k] !== S[k]) || (themeChanged && S.bgType === 'preset')) {
      await applyBackground();
    }
    await buildGlass();
    revertAll();
    FZ.rescan();
    FZ.bus.dispatchEvent(new CustomEvent('settings', { detail: { prev, S } }));
  });
})();
