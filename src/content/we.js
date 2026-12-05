/* Elovate — обои Wallpaper Engine на FACEIT.
   • web  — HTML/JS-обои целиком: запускаются в изолированном iframe (sandbox без доступа к FACEIT),
            файлы подаются через blob-ссылки, мышь и пауза пробрасываются сообщениями.
   • scene — scene.pkg: свой упрощённый рендер на WebGL — слои-картинки, параллакс за мышкой,
            простые эффекты (покачивание, волны, прокрутка, пульс), частицы и анимированные текстуры.
   API: FZ.weMount(we, { ready, fail }) → { el, setPaused(bool), mouse(msg), destroy() } */
(() => {
  const FZ = globalThis.FZ;
  if (!FZ || FZ.weLoaded) return;
  FZ.weLoaded = true;

  const TAG = '__elovateWE';
  const MIME = {
    html: 'text/html', htm: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css',
    json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
    gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', ico: 'image/x-icon', mp4: 'video/mp4', webm: 'video/webm',
    ogv: 'video/ogg', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', woff: 'font/woff',
    woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', wasm: 'application/wasm', txt: 'text/plain',
    glsl: 'text/plain', frag: 'text/plain', vert: 'text/plain', fs: 'text/plain', vs: 'text/plain',
    gltf: 'model/gltf+json', glb: 'model/gltf-binary', bin: 'application/octet-stream', xml: 'application/xml',
  };

  /* ====================================================================================
     WEB-ОБОИ
     ==================================================================================== */

  /* Работает ВНУТРИ sandbox-iframe (функция превращается в текст). Ничего снаружи не видит. */
  function BOOT(TAG, TOKEN) {
    const _st = window.setTimeout.bind(window);
    const send = (m) => parent.postMessage(Object.assign({ [TAG]: TOKEN }, m), '*');
    addEventListener('message', function onLoad(e) {
      if (e.source !== parent || !e.data || e.data[TAG] !== TOKEN || e.data.t !== 'load') return;
      removeEventListener('message', onLoad);
      try { start(e.data); } catch (err) { send({ t: 'fail', msg: String(err && err.message || err) }); }
    });
    send({ t: 'ready' });

    function start(d) {
      const BASE = 'https://we.invalid/';
      const MIME = d.mime || {};
      const files = {};
      for (const p in d.files) files[p.toLowerCase()] = { p, d: d.files[p] };
      const urls = {}, texts = {}, busy = {};
      const ext = (p) => ((p.match(/\.([a-z0-9]+)$/i) || [])[1] || '').toLowerCase();
      const norm = (p) => { const o = []; for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..') o.pop(); else o.push(s); } return o.join('/'); };
      const dir = (p) => p.replace(/[^/]*$/, '');
      const dec = (s) => { try { return decodeURIComponent(s); } catch (e) { return s; } };
      const bytes = (k) => {
        const s = files[k].d, i = s.indexOf(',');
        const b = atob(s.slice(i + 1)), u = new Uint8Array(b.length);
        for (let j = 0; j < b.length; j++) u[j] = b.charCodeAt(j);
        return u;
      };
      const text = (k) => (k in texts ? texts[k] : (texts[k] = new TextDecoder().decode(bytes(k))));
      /* относительная ссылка → ключ файла обоины (или null, если это не наш файл) */
      function key(u, from) {
        if (u == null) return null;
        u = String(u).trim();
        if (!u || /^(data:|blob:|javascript:|about:|mailto:|#)/i.test(u)) return null;
        if (u.indexOf(BASE) === 0) { u = u.slice(BASE.length); from = ''; }
        else if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(u)) return null;
        if (u[0] === '/') from = '';
        const k = norm(dir(from || '') + dec(u.split(/[?#]/)[0])).toLowerCase();
        return files[k] ? k : null;
      }
      function url(k) {
        if (urls[k]) return urls[k];
        const e = ext(k), type = MIME[e] || 'application/octet-stream';
        let body;
        if (e === 'css') body = css(text(k), k);
        else if ((e === 'js' || e === 'mjs') && !busy[k] && /\b(import|export)\b/.test(text(k))) { busy[k] = 1; body = imports(text(k), k); }
        else body = bytes(k);
        return (urls[k] = URL.createObjectURL(new Blob([body], { type })));
      }
      const res = (u, from) => { const k = key(u, from); return k ? url(k) : u; };
      function css(s, from) {
        return String(s)
          .replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, (m, q, u) => { const k = key(u, from); return k ? `url("${url(k)}")` : m; })
          .replace(/@import\s+(['"])([^'"]+)\1/g, (m, q, u) => { const k = key(u, from); return k ? `@import "${url(k)}"` : m; });
      }
      function imports(s, from) {
        return s.replace(/(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{0,2}\/[^'"]+)\2/g, (m, a, q, u) => { const k = key(u, from); return k ? a + q + url(k) + q : m; });
      }

      const entry = d.entry.toLowerCase();
      if (!files[entry]) throw new Error('нет ' + d.entry);
      const R = (u) => res(u, entry);
      const C = (s) => css(s, entry);

      /* ---- перехват загрузок: относительные пути → blob ---- */
      const _fetch = window.fetch;
      window.fetch = function (i, o) {
        if (typeof i === 'string' || i instanceof URL) i = R(String(i));
        else if (i && i.url) { const r = R(i.url); if (r !== i.url) i = new Request(r, i); }
        return _fetch.call(this, i, o);
      };
      const _open = XMLHttpRequest.prototype.open;
      XMLHttpRequest.prototype.open = function (m, u, ...a) { return _open.call(this, m, R(u), ...a); };
      const hook = (Cls, prop, fn) => {
        const ds = Cls && Object.getOwnPropertyDescriptor(Cls.prototype, prop);
        if (ds && ds.set) Object.defineProperty(Cls.prototype, prop, Object.assign({}, ds, { set(v) { ds.set.call(this, fn(v)); } }));
      };
      [[window.HTMLImageElement, 'src'], [window.HTMLScriptElement, 'src'], [window.HTMLMediaElement, 'src'],
        [window.HTMLSourceElement, 'src'], [window.HTMLLinkElement, 'href'], [window.HTMLIFrameElement, 'src'],
        [window.HTMLVideoElement, 'poster'], [window.HTMLEmbedElement, 'src'], [window.HTMLObjectElement, 'data'],
        [window.HTMLInputElement, 'src']].forEach(([c, p]) => hook(c, p, R));
      const _setAttr = Element.prototype.setAttribute;
      Element.prototype.setAttribute = function (n, v) {
        const l = String(n).toLowerCase();
        if (l === 'src' || l === 'href' || l === 'poster' || l === 'xlink:href' || l === 'data') v = R(v);
        else if (l === 'style') v = C(v);
        return _setAttr.call(this, n, v);
      };
      const SP = CSSStyleDeclaration.prototype, _sp = SP.setProperty;
      SP.setProperty = function (p, v, pr) { return _sp.call(this, p, typeof v === 'string' ? C(v) : v, pr); };
      let proto = Object.getPrototypeOf(document.documentElement.style);
      for (const prop of ['background', 'backgroundImage', 'borderImage', 'borderImageSource', 'maskImage', 'webkitMaskImage', 'listStyleImage', 'content', 'cursor', 'cssText']) {
        let pr = proto, ds = null;
        while (pr && !(ds = Object.getOwnPropertyDescriptor(pr, prop))) pr = Object.getPrototypeOf(pr);
        if (ds && ds.set) Object.defineProperty(pr, prop, Object.assign({}, ds, { set(v) { ds.set.call(this, typeof v === 'string' ? C(v) : v); } }));
      }
      for (const W of ['Worker', 'SharedWorker']) {
        const O = window[W];
        if (!O) continue;
        const F = function (u, o) { return new O(R(u), o); };
        F.prototype = O.prototype;
        window[W] = F;
      }
      const _Audio = window.Audio;
      if (_Audio) { const A = function (u) { const a = new _Audio(); if (u !== undefined) a.src = u; return a; }; A.prototype = _Audio.prototype; window.Audio = A; }
      // звук обоев на FACEIT не нужен
      const _play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () { this.muted = true; return _play.call(this); };
      // в sandbox нет хранилищ — подсовываем память, иначе многие обои падают на первой строке
      const mem = () => { const m = new Map(); return { getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null), setItem: (k, v) => m.set(String(k), String(v)), removeItem: (k) => m.delete(String(k)), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
      for (const s of ['localStorage', 'sessionStorage']) { try { const v = mem(); Object.defineProperty(window, s, { configurable: true, get: () => v }); } catch (e) { /* noop */ } }
      try { let ck = ''; Object.defineProperty(document, 'cookie', { configurable: true, get: () => ck, set: (v) => { ck = String(v).split(';')[0]; } }); } catch (e) { /* noop */ }

      /* ---- API Wallpaper Engine ---- */
      let audioCb = null;
      window.wallpaperRegisterAudioListener = (cb) => { audioCb = typeof cb === 'function' ? cb : null; };
      for (const n of ['wallpaperRegisterMediaStatusListener', 'wallpaperRegisterMediaPropertiesListener',
        'wallpaperRegisterMediaThumbnailListener', 'wallpaperRegisterMediaPlaybackListener',
        'wallpaperRegisterMediaTimelineListener', 'wallpaperRequestRandomFileForProperty']) window[n] = () => {};

      /* ---- пауза ---- */
      let paused = false, rid = 0, playing = [], waiters = [];
      const rq = new Map();
      const _raf = window.requestAnimationFrame.bind(window), _caf = window.cancelAnimationFrame.bind(window);
      window.requestAnimationFrame = (cb) => { if (!paused) return _raf(cb); const id = -(++rid); rq.set(id, cb); return id; };
      window.cancelAnimationFrame = (id) => { if (id < 0) rq.delete(id); else _caf(id); };
      const _si = window.setInterval;
      window.setInterval = function (fn, ms, ...a) {
        if (typeof fn !== 'function') return _si.call(window, fn, ms, ...a);
        return _si.call(window, () => { if (!paused) fn(...a); }, ms);
      };
      window.setTimeout = function (fn, ms, ...a) {
        if (typeof fn !== 'function') return _st(fn, ms, ...a);
        const run = () => { if (paused) waiters.push(run); else fn(...a); };
        return _st(run, ms);
      };
      let pauseStyle = null;
      function setPaused(p) {
        if (p === paused) return;
        paused = p;
        const L = window.wallpaperPropertyListener;
        try { if (L && L.setPaused) L.setPaused(p); } catch (e) { /* noop */ }
        if (p) {
          playing = [...document.querySelectorAll('video,audio')].filter((m) => !m.paused);
          playing.forEach((m) => m.pause());
          pauseStyle = document.createElement('style');
          pauseStyle.textContent = '*,*::before,*::after{animation-play-state:paused!important}';
          (document.head || document.documentElement).appendChild(pauseStyle);
        } else {
          if (pauseStyle) pauseStyle.remove();
          playing.forEach((m) => m.play().catch(() => {}));
          playing = [];
          const cbs = [...rq.values()];
          rq.clear();
          cbs.forEach((cb) => _raf(cb));
          const w = waiters;
          waiters = [];
          w.forEach((f) => f());
        }
      }

      /* ---- мышь из FACEIT ---- */
      function mouse(m) {
        const x = +m.x || 0, y = +m.y || 0;
        const t = document.elementFromPoint(x, y) || document.body || document.documentElement;
        if (!t) return;
        const base = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, screenX: x, screenY: y, buttons: m.b | 0, button: m.btn | 0, view: window, movementX: m.mx || 0, movementY: m.my || 0 };
        const P = { pointerId: 1, pointerType: 'mouse', isPrimary: true };
        const fire = (Cls, type, extra) => { try { t.dispatchEvent(new Cls(type, Object.assign({}, base, extra))); } catch (e) { /* noop */ } };
        const PE = window.PointerEvent || MouseEvent;
        if (m.k === 'move') { fire(PE, 'pointermove', P); fire(MouseEvent, 'mousemove'); }
        else if (m.k === 'down') { fire(PE, 'pointerdown', P); fire(MouseEvent, 'mousedown'); }
        else if (m.k === 'up') { fire(PE, 'pointerup', P); fire(MouseEvent, 'mouseup'); fire(MouseEvent, 'click'); }
        else if (m.k === 'wheel') fire(WheelEvent, 'wheel', { deltaX: m.dx || 0, deltaY: m.dy || 0 });
        else if (m.k === 'leave') { fire(MouseEvent, 'mouseout'); fire(MouseEvent, 'mouseleave'); }
      }

      /* ---- собираем страницу обоины ---- */
      const doc = new DOMParser().parseFromString(text(entry), 'text/html');
      for (const el of doc.querySelectorAll('[src],[href],[poster],object[data]')) {
        for (const a of ['src', 'href', 'poster', 'data']) {
          if (!el.hasAttribute(a)) continue;
          const k = key(el.getAttribute(a), entry);
          if (k) el.setAttribute(a, url(k));
        }
        if (el.hasAttribute('srcset')) el.removeAttribute('srcset');
      }
      for (const el of doc.querySelectorAll('style')) el.textContent = C(el.textContent);
      for (const el of doc.querySelectorAll('[style]')) el.setAttribute('style', C(el.getAttribute('style')));
      for (const el of doc.querySelectorAll('script[type="module"]:not([src])')) el.textContent = imports(el.textContent, entry);
      for (const el of doc.querySelectorAll('video,audio')) { el.muted = true; el.setAttribute('muted', ''); }
      doc.querySelectorAll('base').forEach((b) => b.remove());
      const head = doc.head || doc.documentElement;
      const b = doc.createElement('base');
      b.href = BASE + dir(d.entry);
      head.insertBefore(b, head.firstChild);
      const html = '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;

      document.open();
      document.write(html);
      document.close();

      // document.open() сбросил слушателей — вешаем заново
      addEventListener('message', (e) => {
        if (e.source !== parent || !e.data || e.data[TAG] !== TOKEN) return;
        if (e.data.t === 'pause') setPaused(!!e.data.v);
        else if (e.data.t === 'm') mouse(e.data);
      });
      // то, что страница вставит позже через innerHTML, тоже переводим на blob
      const fixOne = (el) => {
        for (const a of ['src', 'href', 'poster']) {
          const v = el.getAttribute && el.getAttribute(a);
          if (v && !/^(blob:|data:)/.test(v)) { const r = R(v); if (r !== v) _setAttr.call(el, a, r); }
        }
        if (el.tagName === 'STYLE' && /url\(|@import/.test(el.textContent)) { const t = C(el.textContent); if (t !== el.textContent) el.textContent = t; }
      };
      new MutationObserver((ms) => {
        for (const m of ms) for (const n of m.addedNodes) {
          if (n.nodeType !== 1) continue;
          fixOne(n);
          if (n.querySelectorAll) n.querySelectorAll('[src],[href],[poster],style').forEach(fixOne);
        }
      }).observe(document, { childList: true, subtree: true });

      let applied = false;
      const applyProps = () => {
        if (applied) return;
        applied = true;
        const L = window.wallpaperPropertyListener;
        if (!L) return;
        try { if (L.applyGeneralProperties) L.applyGeneralProperties({ fps: 60 }); } catch (e) { /* noop */ }
        try { if (L.applyUserProperties) L.applyUserProperties(d.props || {}); } catch (e) { /* noop */ }
      };
      addEventListener('load', () => _st(applyProps, 50));
      _st(applyProps, 3000);
      // визуализаторы рисуют только по аудио-кадрам — кормим тишиной
      const silence = new Array(128).fill(0);
      _si.call(window, () => { if (audioCb && !paused) { try { audioCb(silence); } catch (e) { /* noop */ } } }, 33);
      send({ t: 'started' });
    }
  }

  function webWallpaper(we, ctl) {
    const token = Math.random().toString(36).slice(2);
    const f = document.createElement('iframe');
    f.className = 'fz-we-frame';
    f.setAttribute('sandbox', 'allow-scripts');
    f.setAttribute('scrolling', 'no');
    f.setAttribute('tabindex', '-1');
    f.setAttribute('aria-hidden', 'true');
    f.setAttribute('title', 'Elovate wallpaper');
    const S = 'scr' + 'ipt';
    f.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent;overflow:hidden}</style></head><body><${S}>(${BOOT.toString()})(${JSON.stringify(TAG)},${JSON.stringify(token)})</${S}></body></html>`;
    let started = false, paused = false, dead = false;
    const post = (m) => { try { if (f.contentWindow) f.contentWindow.postMessage(Object.assign({ [TAG]: token }, m), '*'); } catch (e) { /* noop */ } };
    const onMsg = (e) => {
      const d = e.data;
      if (dead || !d || d[TAG] !== token) return;
      if (d.t === 'ready') post({ t: 'load', files: we.files, entry: we.entry, props: we.props || {}, mime: MIME });
      else if (d.t === 'started') { started = true; if (paused) post({ t: 'pause', v: true }); ctl.ready && ctl.ready(); }
      else if (d.t === 'fail') ctl.fail && ctl.fail(new Error(d.msg));
    };
    window.addEventListener('message', onMsg);
    const guard = setTimeout(() => { if (!started && !dead) ctl.fail && ctl.fail(new Error('обои не запустились')); }, 20000);
    return {
      el: f,
      setPaused(p) { paused = !!p; if (started) post({ t: 'pause', v: paused }); },
      mouse(m) { if (started && !paused) post(Object.assign({ t: 'm' }, m)); },
      destroy() { dead = true; clearTimeout(guard); window.removeEventListener('message', onMsg); try { f.srcdoc = ''; } catch (e) { /* noop */ } f.remove(); },
    };
  }

  /* ====================================================================================
     SCENE: распаковка scene.pkg и текстур .tex
     ==================================================================================== */

  const td = new TextDecoder();
  function dataToBytes(s) {
    const i = s.indexOf(',');
    const b = atob(s.slice(i + 1)), u = new Uint8Array(b.length);
    for (let j = 0; j < b.length; j++) u[j] = b.charCodeAt(j);
    return u;
  }

  function parsePkg(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let o = 0;
    const i32 = () => { const v = dv.getInt32(o, true); o += 4; return v; };
    const str = () => { const n = i32(); if (n < 0 || n > 4096) throw new Error('pkg: битое имя'); const s = td.decode(u8.subarray(o, o + n)); o += n; return s; };
    const magic = str();
    if (!/^PKGV/.test(magic)) throw new Error('это не scene.pkg');
    const n = i32();
    if (n < 0 || n > 100000) throw new Error('pkg: битый заголовок');
    const list = [];
    for (let k = 0; k < n; k++) { const name = str(); list.push([name, i32(), i32()]); }
    const start = o, out = {};
    for (const [name, off, len] of list) out[name.replace(/\\/g, '/').toLowerCase()] = u8.subarray(start + off, start + off + len);
    return out;
  }

  function lz4(src, size) {
    const dst = new Uint8Array(size);
    let s = 0, d = 0;
    while (s < src.length && d < size) {
      const tok = src[s++];
      let lit = tok >> 4;
      if (lit === 15) { let b; do { b = src[s++]; lit += b; } while (b === 255 && s < src.length); }
      dst.set(src.subarray(s, s + lit), d);
      s += lit; d += lit;
      if (s >= src.length) break;
      const off = src[s] | (src[s + 1] << 8);
      s += 2;
      let ml = tok & 15;
      if (ml === 15) { let b; do { b = src[s++]; ml += b; } while (b === 255 && s < src.length); }
      ml += 4;
      let p = d - off;
      if (p < 0) break;
      for (let k = 0; k < ml && d < size; k++) dst[d++] = dst[p++];
    }
    return dst;
  }

  /* DXT1 (7) / DXT3 (6) / DXT5 (4) → RGBA */
  function dxt(src, w, h, fmt) {
    const out = new Uint8Array(w * h * 4);
    const bw = Math.max(1, (w + 3) >> 2), bh = Math.max(1, (h + 3) >> 2);
    const bs = fmt === 7 ? 8 : 16;
    const A = new Uint8Array(16), pa = new Uint8Array(8), pc = new Uint8Array(16);
    let o = 0;
    for (let by = 0; by < bh; by++) {
      for (let bx = 0; bx < bw; bx++, o += bs) {
        if (o + bs > src.length) return out;
        let co = o;
        if (fmt === 6) {
          for (let k = 0; k < 8; k++) { const b = src[o + k]; A[k * 2] = (b & 15) * 17; A[k * 2 + 1] = (b >> 4) * 17; }
          co = o + 8;
        } else if (fmt === 4) {
          const a0 = src[o], a1 = src[o + 1];
          pa[0] = a0; pa[1] = a1;
          if (a0 > a1) for (let k = 1; k < 7; k++) pa[k + 1] = ((7 - k) * a0 + k * a1) / 7;
          else { for (let k = 1; k < 5; k++) pa[k + 1] = ((5 - k) * a0 + k * a1) / 5; pa[6] = 0; pa[7] = 255; }
          let bits = 0, nb = 0, p = o + 2;
          for (let k = 0; k < 16; k++) {
            if (nb < 3) { bits |= src[p++] << nb; nb += 8; }
            A[k] = pa[bits & 7];
            bits >>>= 3; nb -= 3;
          }
          co = o + 8;
        }
        const c0 = src[co] | (src[co + 1] << 8), c1 = src[co + 2] | (src[co + 3] << 8);
        const r0 = ((c0 >> 11) & 31) * 255 / 31, g0 = ((c0 >> 5) & 63) * 255 / 63, b0 = (c0 & 31) * 255 / 31;
        const r1 = ((c1 >> 11) & 31) * 255 / 31, g1 = ((c1 >> 5) & 63) * 255 / 63, b1 = (c1 & 31) * 255 / 31;
        pc.set([r0, g0, b0, 255, r1, g1, b1, 255]);
        if (c0 > c1 || fmt !== 7) {
          pc.set([(2 * r0 + r1) / 3, (2 * g0 + g1) / 3, (2 * b0 + b1) / 3, 255, (r0 + 2 * r1) / 3, (g0 + 2 * g1) / 3, (b0 + 2 * b1) / 3, 255], 8);
        } else {
          pc.set([(r0 + r1) / 2, (g0 + g1) / 2, (b0 + b1) / 2, 255, 0, 0, 0, 0], 8);
        }
        for (let py = 0; py < 4; py++) {
          const row = src[co + 4 + py], y = by * 4 + py;
          if (y >= h) break;
          for (let px = 0; px < 4; px++) {
            const x = bx * 4 + px;
            if (x >= w) break;
            const q = ((row >> (px * 2)) & 3) * 4, i = (y * w + x) * 4;
            out[i] = pc[q]; out[i + 1] = pc[q + 1]; out[i + 2] = pc[q + 2];
            out[i + 3] = fmt === 7 ? pc[q + 3] : A[py * 4 + px];
          }
        }
      }
    }
    return out;
  }

  function sniff(b) {
    if (b.length < 12) return null;
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
    if (b[0] === 0xff && b[1] === 0xd8) return 'image/jpeg';
    if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
    if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return 'image/webp';
    if (b[0] === 0x42 && b[1] === 0x4d) return 'image/bmp';
    if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'video/mp4';
    return null;
  }

  function parseTex(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let o = 0;
    const i32 = () => { const v = dv.getInt32(o, true); o += 4; return v; };
    const f32 = () => { const v = dv.getFloat32(o, true); o += 4; return v; };
    const nstr = () => { let s = ''; while (o < u8.length && u8[o] !== 0 && s.length < 4096) s += String.fromCharCode(u8[o++]); o++; return s; };
    const m1 = nstr(), m2 = nstr();
    if (m1 !== 'TEXV0005' || m2 !== 'TEXI0001') throw new Error('tex: ' + m1);
    const t = { format: i32(), flags: i32(), texW: i32(), texH: i32(), imgW: i32(), imgH: i32() };
    i32();
    const cm = nstr(), count = i32();
    let ver = +cm.slice(4) || 1, fif = -1;
    if (ver === 3) fif = i32();
    else if (ver === 4) { fif = i32(); const mp4 = i32() === 1; if (fif === -1 && mp4) fif = 35; if (fif !== 35) ver = 3; }
    t.fif = fif;
    t.images = [];
    for (let k = 0; k < count; k++) {
      const mips = i32();
      let first = null;
      for (let m = 0; m < mips; m++) {
        if (ver === 4) { i32(); i32(); nstr(); i32(); }
        const w = i32(), h = i32();
        let lz = false, dsz = 0;
        if (ver >= 2) { lz = i32() === 1; dsz = i32(); }
        const n = i32();
        if (n < 0 || o + n > u8.length) throw new Error('tex: битые данные');
        if (!first) {
          let b = u8.subarray(o, o + n);
          if (lz) b = lz4(b, dsz);
          first = { w, h, b };
        }
        o += n;
      }
      if (first) t.images.push(first);
    }
    if (t.flags & 4) {
      try {
        const fm = nstr(), fc = i32();
        if (fm === 'TEXS0003') { t.gifW = i32(); t.gifH = i32(); }
        t.frames = [];
        for (let k = 0; k < fc && k < 4096; k++) {
          const id = i32(), ft = f32();
          const v = fm === 'TEXS0001' ? [i32(), i32(), i32(), i32(), i32(), i32()] : [f32(), f32(), f32(), f32(), f32(), f32()];
          t.frames.push({ id, ft: ft > 0 ? ft : 0.1, x: v[0], y: v[1], w: v[2], h: v[5] });
        }
        if (!t.frames.length) t.frames = null;
      } catch (e) { t.frames = null; }
    }
    return t;
  }

  /* ====================================================================================
     SCENE: рендер
     ==================================================================================== */

  const VS = `attribute vec2 p;
uniform mat3 m;
varying vec2 q;
void main(){ q = p + 0.5; vec3 c = m * vec3(p, 1.0); gl_Position = vec4(c.xy, 0.0, 1.0); }`;
  const FS = `precision mediump float;
varying vec2 q;
uniform sampler2D tx; uniform sampler2D mk;
uniform vec4 uvr; uniform vec4 mkr; uniform float hasMk;
uniform float time; uniform vec4 col; uniform float bright;
uniform vec4 shake; uniform vec4 wave; uniform vec4 sway; uniform vec2 scroll; uniform vec2 pulse; uniform float spin;
vec2 T(vec2 a, vec4 r){ return vec2(mix(r.x, r.z, a.x), mix(r.w, r.y, a.y)); }
void main(){
  vec2 a = q;
  float m0 = hasMk > 0.5 ? texture2D(mk, T(q, mkr)).r : 1.0;
  if (spin != 0.0) { float s = sin(spin * time), c = cos(spin * time); vec2 d = a - 0.5; a = vec2(c*d.x - s*d.y, s*d.x + c*d.y) + 0.5; }
  if (shake.x > 0.0) a += vec2(sin(time * shake.y * 2.1 + q.y * 3.0), cos(time * shake.y * 1.7 + q.x * 3.0)) * shake.x * 0.02 * m0;
  if (wave.x > 0.0) { vec2 d = vec2(cos(wave.w), sin(wave.w)); float ph = dot(q, d) * wave.z + time * wave.y; a += vec2(-d.y, d.x) * sin(ph) * wave.x * 0.01 * m0; }
  if (sway.x > 0.0) a.x += sin(time * sway.y + q.x * sway.z) * sway.x * 0.015 * m0 * q.y;
  if (scroll.x != 0.0 || scroll.y != 0.0) a = fract(a + scroll * time);
  vec4 c = texture2D(tx, T(clamp(a, 0.0, 1.0), uvr));
  c.rgb *= col.rgb * bright;
  c.a *= col.a;
  if (pulse.x > 0.0) c.a *= 1.0 - pulse.x * (0.5 + 0.5 * sin(time * pulse.y)) * m0;
  gl_FragColor = c;
}`;
  const PVS = `attribute vec2 p; attribute vec2 uv; attribute vec4 c;
varying vec2 vuv; varying vec4 vc;
void main(){ vuv = uv; vc = c; gl_Position = vec4(p, 0.0, 1.0); }`;
  const PFS = `precision mediump float;
varying vec2 vuv; varying vec4 vc; uniform sampler2D tx;
void main(){ vec4 t = texture2D(tx, vuv); gl_FragColor = vec4(t.rgb * vc.rgb, t.a * vc.a); }`;

  function sceneWallpaper(we, ctl) {
    const canvas = document.createElement('canvas');
    canvas.className = 'fz-we-scene';
    let gl = null, raf = 0, dead = false, paused = false, ready = false;
    const mouse = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
    const videos = [];
    let draw = null;

    const api = {
      el: canvas,
      setPaused(p) {
        paused = !!p;
        videos.forEach((v) => (paused ? v.pause() : v.play().catch(() => {})));
        if (!paused && ready && !raf && !dead) { last = 0; raf = requestAnimationFrame(loop); }
      },
      mouse(m) { if (m.k === 'move') { mouse.tx = Math.max(0, Math.min(1, m.x / Math.max(1, m.w || innerWidth))); mouse.ty = 1 - Math.max(0, Math.min(1, m.y / Math.max(1, m.h || innerHeight))); } else if (m.k === 'leave') { mouse.tx = 0.5; mouse.ty = 0.5; } },
      destroy() {
        dead = true;
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', resize);
        videos.forEach((v) => { v.pause(); v.removeAttribute('src'); try { v.load(); } catch (e) { /* noop */ } });
        try { const ext = gl && gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch (e) { /* noop */ }
        canvas.remove();
      },
    };

    let last = 0, t0 = performance.now();
    function loop(ts) {
      raf = 0;
      if (dead || paused) return;
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      const dt = last ? Math.min(0.1, (ts - last) / 1000) : 1 / 60;
      last = ts;
      try { draw((ts - t0) / 1000, dt); } catch (e) { console.warn('[Elovate WE]', e); cancelAnimationFrame(raf); raf = 0; }
    }
    function resize() {
      const k = Math.min(1.25, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(innerWidth * k));
      canvas.height = Math.max(1, Math.round(innerHeight * k));
    }

    (async () => {
      // ---------- файлы ----------
      const files = {};
      for (const p in we.files || {}) {
        const k = p.replace(/\\/g, '/').toLowerCase();
        if (/\.pkg$/.test(k)) Object.assign(files, parsePkg(dataToBytes(we.files[p])));
        else files[k] = we.files[p];
      }
      const bytes = (k) => { const v = files[k]; if (v == null) return null; if (typeof v === 'string') return (files[k] = dataToBytes(v)); return v; };
      const json = (k) => { const b = k && bytes(k.replace(/\\/g, '/').toLowerCase()); if (!b) return null; try { return JSON.parse(td.decode(b).replace(/^﻿/, '')); } catch (e) { return null; } };
      const scene = json(String(we.entry || 'scene.json')) || json('scene.json');
      if (!scene || !Array.isArray(scene.objects)) throw new Error('нет scene.json');

      // ---------- значения ----------
      const P = we.props || {};
      const val = (v, def) => {
        if (v == null) return def;
        if (typeof v === 'object' && !Array.isArray(v)) {
          if (v.user) {
            const name = typeof v.user === 'string' ? v.user : v.user.name;
            const up = P[name];
            if (up && up.value !== undefined) {
              if (typeof v.user === 'object' && v.user.condition !== undefined) return String(up.value) === String(v.user.condition);
              return up.value;
            }
          }
          return 'value' in v ? v.value : def;
        }
        return v;
      };
      const num = (v, def) => { const x = parseFloat(val(v)); return Number.isFinite(x) ? x : def; };
      const vec = (v, n, def) => {
        v = val(v);
        if (v == null || v === '') return def;
        let a;
        if (typeof v === 'number') a = [v];
        else if (Array.isArray(v)) a = v.map(Number);
        else a = String(v).trim().split(/[\s,]+/).map(Number);
        if (!a.length || a.some((x) => !Number.isFinite(x))) return def;
        while (a.length < n) a.push(a.length === 1 ? a[0] : 0);
        return a.slice(0, n);
      };
      const bool = (v, def) => { v = val(v, def); return v === true || v === 1 || v === '1' || v === 'true' || (v !== false && v !== 0 && v !== '0' && v !== 'false' && def); };

      // ---------- WebGL ----------
      gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
      if (!gl) throw new Error('нет WebGL');
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
      const prog = (vs, fs) => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
      const LP = prog(VS, FS), PP = prog(PVS, PFS);
      const U = {};
      for (const n of ['m', 'tx', 'mk', 'uvr', 'mkr', 'hasMk', 'time', 'col', 'bright', 'shake', 'wave', 'sway', 'scroll', 'pulse', 'spin']) U[n] = gl.getUniformLocation(LP, n);
      const quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
      const aP = gl.getAttribLocation(LP, 'p');
      const pBuf = gl.createBuffer();
      const pa = { p: gl.getAttribLocation(PP, 'p'), uv: gl.getAttribLocation(PP, 'uv'), c: gl.getAttribLocation(PP, 'c') };
      const pTx = gl.getUniformLocation(PP, 'tx');

      const mkTex = (src, w, h, nearest) => {
        const t = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        if (src instanceof Uint8Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
        else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
        const f = nearest ? gl.NEAREST : gl.LINEAR;
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return t;
      };
      const WHITE = { tex: mkTex(new Uint8Array([255, 255, 255, 255]), 1, 1), uvr: [0, 0, 1, 1], w: 1, h: 1 };
      // мягкая точка — для частиц, чьи текстуры лежат во встроенных ассетах Wallpaper Engine (их нет в pkg)
      const DOT = (() => {
        const n = 64, d = new Uint8Array(n * n * 4);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
          const r = Math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2);
          const a = Math.max(0, 1 - r);
          const i = (y * n + x) * 4;
          d[i] = d[i + 1] = d[i + 2] = 255;
          d[i + 3] = Math.round(a * a * 255);
        }
        return { tex: mkTex(d, n, n), uvr: [0, 0, 1, 1], w: n, h: n };
      })();

      // ---------- текстуры ----------
      const texCache = new Map();
      async function loadTex(name) {
        if (!name || typeof name !== 'string') return null;
        name = name.replace(/\\/g, '/').toLowerCase().replace(/\.tex$/, '');
        if (texCache.has(name)) return texCache.get(name);
        const p = (async () => {
          const cand = [name + '.tex', 'materials/' + name + '.tex', name];
          let k = cand.find((c) => files[c] != null);
          if (!k) {
            const img = ['png', 'jpg', 'jpeg', 'gif', 'webp'].map((e) => name + '.' + e).concat(['png', 'jpg', 'jpeg'].map((e) => 'materials/' + name + '.' + e)).find((c) => files[c] != null);
            if (!img) return null;
            const bmp = await createImageBitmap(new Blob([bytes(img)]));
            return { tex: mkTex(bmp, bmp.width, bmp.height), uvr: [0, 0, 1, 1], w: bmp.width, h: bmp.height, imgW: bmp.width, imgH: bmp.height };
          }
          const t = parseTex(bytes(k));
          const im = t.images[0];
          if (!im) return null;
          const nearest = !!(t.flags & 1);
          const kind = sniff(im.b);
          let tex, w = im.w, h = im.h, video = null;
          if (kind && kind.startsWith('video')) {
            video = document.createElement('video');
            Object.assign(video, { muted: true, loop: true, playsInline: true, autoplay: true });
            video.src = URL.createObjectURL(new Blob([im.b], { type: kind }));
            await new Promise((r) => { video.addEventListener('loadeddata', r, { once: true }); video.addEventListener('error', r, { once: true }); setTimeout(r, 8000); });
            if (!video.videoWidth) return null;
            w = video.videoWidth; h = video.videoHeight;
            tex = mkTex(new Uint8Array([0, 0, 0, 255]), 1, 1);
            videos.push(video);
            if (!paused) video.play().catch(() => {});
          } else if (kind) {
            const bmp = await createImageBitmap(new Blob([im.b], { type: kind }));
            w = bmp.width; h = bmp.height;
            tex = mkTex(bmp, w, h, nearest);
          } else {
            let rgba = null;
            if (t.format === 0 && im.b.length >= w * h * 4) rgba = im.b.subarray(0, w * h * 4);
            else if (t.format === 4 || t.format === 6 || t.format === 7) rgba = dxt(im.b, w, h, t.format);
            else if (t.format === 8 && im.b.length >= w * h * 2) {
              rgba = new Uint8Array(w * h * 4);
              for (let i = 0, j = 0; i < w * h; i++, j += 2) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = im.b[j + 1]; rgba[i * 4 + 3] = im.b[j]; }
            } else if (t.format === 9 && im.b.length >= w * h) {
              rgba = new Uint8Array(w * h * 4);
              for (let i = 0; i < w * h; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = im.b[i]; rgba[i * 4 + 3] = 255; }
            }
            if (!rgba) return null;
            tex = mkTex(rgba, w, h, nearest);
          }
          const imgW = t.imgW > 0 ? Math.min(t.imgW, w) : w, imgH = t.imgH > 0 ? Math.min(t.imgH, h) : h;
          // кадры анимированных текстур (спрайт-листы) в пикселях полной текстуры
          let frames = null;
          if (t.frames) {
            frames = t.frames.map((f) => ({ ft: f.ft, uvr: [f.x / w, f.y / h, (f.x + f.w) / w, (f.y + f.h) / h] }));
          }
          return { tex, w, h, imgW, imgH, uvr: [0, 0, imgW / w, imgH / h], frames, video, frameW: t.gifW || (t.frames && t.frames[0] && t.frames[0].w) || imgW, frameH: t.gifH || (t.frames && t.frames[0] && t.frames[0].h) || imgH };
        })().catch((e) => { console.warn('[Elovate WE] текстура', name, e); return null; });
        texCache.set(name, p);
        return p;
      }

      // ---------- сцена ----------
      const g = scene.general || {};
      const proj = g.orthogonalprojection || {};
      let W = num(proj.width, 0), H = num(proj.height, 0);
      const clear = vec(g.clearcolor, 3, [0, 0, 0]);
      const par = {
        on: bool(g.cameraparallax, false),
        amount: num(g.cameraparallaxamount, 1),
        delay: num(g.cameraparallaxdelay, 0.1),
        infl: num(g.cameraparallaxmouseinfluence, 1),
      };
      const shakeCam = { on: bool(g.camerashake, false), amp: num(g.camerashakeamplitude, 0), speed: num(g.camerashakespeed, 0), rough: num(g.camerashakeroughness, 0) };

      const byId = new Map();
      for (const o of scene.objects) if (o && o.id != null) byId.set(o.id, o);
      const worldCache = new Map();
      function world(o, depth = 0) {
        if (worldCache.has(o)) return worldCache.get(o);
        const local = { o: vec(o.origin, 3, [0, 0, 0]), s: vec(o.scale, 3, [1, 1, 1]), a: vec(o.angles, 3, [0, 0, 0])[2] };
        let r = local;
        const parent = o.parent != null ? byId.get(o.parent) : null;
        if (parent && parent !== o && depth < 16) {
          const pw = world(parent, depth + 1);
          const cx = local.o[0] * pw.s[0], cy = local.o[1] * pw.s[1];
          const c = Math.cos(pw.a), s = Math.sin(pw.a);
          r = { o: [pw.o[0] + c * cx - s * cy, pw.o[1] + s * cx + c * cy, 0], s: [local.s[0] * pw.s[0], local.s[1] * pw.s[1], 1], a: local.a + pw.a };
        }
        worldCache.set(o, r);
        return r;
      }

      async function effectsOf(o) {
        const fx = { shake: [0, 0, 0, 0], wave: [0, 0, 0, 0], sway: [0, 0, 0, 0], scroll: [0, 0], pulse: [0, 0], spin: 0, alpha: 1, tint: [1, 1, 1], mask: null };
        for (const e of Array.isArray(o.effects) ? o.effects : []) {
          if (!e || !bool(e.visible, true)) continue;
          const name = (String(e.file || '').toLowerCase().match(/effects\/([^/]+)\//) || [])[1] || '';
          const ps = (Array.isArray(e.passes) && e.passes[0]) || {};
          const cv = ps.constantshadervalues || {};
          const c = (k, d) => num(cv[k], d);
          let usesMask = false;
          if (name === 'shake') { fx.shake = [Math.min(2, c('strength', 0.1) * 2), c('speed', 1), 0, 0]; usesMask = true; }
          else if (name === 'waterwaves' || name === 'waterripple' || name === 'waterflow' || name === 'cloudmotion') {
            const dirv = cv.direction != null ? vec(cv.direction, 2, null) : null;
            const ang = dirv ? Math.atan2(dirv[1], dirv[0]) : c('angle', c('direction', 0));
            fx.wave = [Math.min(4, c('strength', 0.1) * 6 + 0.3), c('speed', 2), Math.max(2, Math.min(80, c('scale', 30) / 5)), ang];
            usesMask = true;
          } else if (name === 'foliagesway' || name === 'sway' || name === 'wind') { fx.sway = [Math.min(3, c('strength', 0.1) * 6 + 0.3), c('speed', 1) * 1.5, c('scale', 3), 0]; usesMask = true; }
          else if (name === 'scroll') { const s = cv.speed != null ? vec(cv.speed, 2, [c('speedx', 0), c('speedy', 0)]) : [c('speedx', 0.05), c('speedy', 0)]; fx.scroll = [s[0] * 0.1, s[1] * 0.1]; }
          else if (name === 'pulse') { fx.pulse = [Math.min(1, c('amount', c('strength', 0.5))), c('speed', 2)]; usesMask = true; }
          else if (name === 'spin') fx.spin = c('speed', 0.5);
          else if (name === 'opacity') fx.alpha *= c('alpha', c('opacity', 1));
          else if (name === 'tint') { const tc = vec(cv.color, 3, null); if (tc) fx.tint = tc.map((x) => (x > 1 ? x / 255 : x)); }
          if (usesMask && !fx.mask && Array.isArray(ps.textures)) {
            const mn = ps.textures.find((x, i) => i > 0 && typeof x === 'string');
            if (mn) fx.mask = await loadTex(mn);
          }
        }
        return fx;
      }

      const items = [];
      let maxDepth = 0;
      for (const o of scene.objects) {
        if (!o || !bool(o.visible, true)) continue;
        try {
          if (o.image) {
            const imgPath = String(o.image).toLowerCase();
            const model = json(imgPath);
            let t = null, blend = 'translucent', solid = false;
            if (/solidlayer/.test(imgPath)) solid = true;
            else if (!model) continue;
            else {
              if (model.passthrough || model.fullscreen && !model.material) continue;
              const mat = json(model.material);
              const pass = mat && Array.isArray(mat.passes) && mat.passes[0];
              if (!pass) continue;
              blend = String(pass.blending || 'translucent').toLowerCase();
              const tn = Array.isArray(pass.textures) ? pass.textures[0] : null;
              t = await loadTex(tn);
              if (!t) continue;
            }
            const wd = world(o);
            let size = vec(o.size, 2, null);
            if (!size || !size[0] || !size[1]) {
              if (model && model.width && model.height) size = [model.width, model.height];
              else if (t) size = t.frames ? [t.frameW, t.frameH] : [t.imgW, t.imgH];
              else size = [W || 1920, H || 1080];
            }
            if (model && model.fullscreen) size = [W || size[0], H || size[1]];
            const depth = vec(o.parallaxDepth, 2, [0, 0]);
            maxDepth = Math.max(maxDepth, Math.abs(depth[0]), Math.abs(depth[1]));
            const color = vec(o.color, 3, [1, 1, 1]).map((x) => (x > 1 ? x / 255 : x));
            const fx = await effectsOf(o);
            items.push({
              kind: 'image', t: solid ? WHITE : t, blend, origin: model && model.fullscreen ? [W / 2, H / 2] : wd.o, scale: model && model.fullscreen ? [1, 1] : wd.s, angle: wd.a,
              size, depth, alpha: num(o.alpha, 1) * fx.alpha, color: color.map((x, i) => x * fx.tint[i]), bright: num(o.brightness, 1), fx,
              alignment: String(o.alignment || 'center'),
            });
          } else if (o.particle) {
            const def = json(String(o.particle).toLowerCase());
            if (!def) continue;
            const sys = await particleSystem(def, o);
            if (sys) items.push(sys);
          }
        } catch (e) { console.warn('[Elovate WE] объект', o.name || o.id, e); }
      }
      if (!items.length) throw new Error('в сцене нечего рисовать');
      if (!W || !H) {
        let mx = 0, my = 0;
        for (const it of items) if (it.kind === 'image') { mx = Math.max(mx, Math.abs(it.origin[0]) + it.size[0] / 2); my = Math.max(my, Math.abs(it.origin[1]) + it.size[1] / 2); }
        W = mx || 1920; H = my || 1080;
      }
      const overscan = par.on ? Math.min(0.25, maxDepth * par.amount * par.infl * 0.1 + 0.01) : 0;

      // ---------- частицы ----------
      async function particleSystem(def, o) {
        const io = o.instanceoverride && bool(o.instanceoverride.enabled, true) ? o.instanceoverride : {};
        const ov = (k, d = 1) => num(io[k], d);
        const ovColor = vec(io.colorn, 3, null) || (io.color != null ? vec(io.color, 3, [1, 1, 1]).map((x) => (x > 1 ? x / 255 : x)) : [1, 1, 1]);
        const mat = json(def.material);
        const pass = mat && Array.isArray(mat.passes) && mat.passes[0];
        let t = pass && Array.isArray(pass.textures) ? await loadTex(pass.textures[0]) : null;
        if (!t || t.video) t = DOT;
        const blend = String((pass && pass.blending) || 'additive').toLowerCase();
        const maxCount = Math.min(3000, Math.max(1, Math.round(num(def.maxcount, 100) * ov('count'))));
        const emitters = (Array.isArray(def.emitter) ? def.emitter : []).map((e) => ({
          name: String(e.name || 'boxrandom'),
          rate: num(e.rate, 10) * ov('rate'),
          min: vec(e.distancemin, 3, [0, 0, 0]), max: vec(e.distancemax, 3, [256, 256, 0]),
          dir: vec(e.directions, 3, [1, 1, 0]), origin: vec(e.origin, 3, [0, 0, 0]),
          smin: num(e.speedmin, 0), smax: num(e.speedmax, 0), inst: num(e.instantaneous, 0), acc: 0, done: false,
        }));
        if (!emitters.length) return null;
        const ini = {}, ops = {};
        for (const x of Array.isArray(def.initializer) ? def.initializer : []) if (x && x.name) ini[x.name] = x;
        for (const x of Array.isArray(def.operator) ? def.operator : []) if (x && x.name) ops[x.name] = x;
        const R = (a, b) => a + Math.random() * (b - a);
        const RV = (a, b) => a.map((v, i) => R(v, b[i]));
        const life = ini.lifetimerandom ? [num(ini.lifetimerandom.min, 0), num(ini.lifetimerandom.max, 1)] : [1, 1];
        const sizeR = ini.sizerandom ? [num(ini.sizerandom.min, 0), num(ini.sizerandom.max, 20)] : [20, 20];
        const velR = ini.velocityrandom ? [vec(ini.velocityrandom.min, 3, [-32, -32, 0]), vec(ini.velocityrandom.max, 3, [32, 32, 0])] : null;
        const colR = ini.colorrandom ? [vec(ini.colorrandom.min, 3, [0, 0, 0]), vec(ini.colorrandom.max, 3, [255, 255, 255])] : null;
        const alphaR = ini.alpharandom ? [num(ini.alpharandom.min, 0.05), num(ini.alpharandom.max, 1)] : [1, 1];
        const rotR = ini.rotationrandom ? [vec(ini.rotationrandom.min, 3, [0, 0, 0])[2], vec(ini.rotationrandom.max, 3, [0, 0, 6.283])[2]] : [0, 0];
        const avR = ini.angularvelocityrandom ? [vec(ini.angularvelocityrandom.min, 3, [0, 0, -5])[2], vec(ini.angularvelocityrandom.max, 3, [0, 0, 5])[2]] : [0, 0];
        const turbR = ini.turbulentvelocityrandom ? [num(ini.turbulentvelocityrandom.speedmin, 100), num(ini.turbulentvelocityrandom.speedmax, 250)] : null;
        const mv = ops.movement ? { g: vec(ops.movement.gravity, 3, [0, 0, 0]), drag: num(ops.movement.drag, 0) } : null;
        const am = ops.angularmovement ? { f: vec(ops.angularmovement.force, 3, [0, 0, 0])[2], drag: num(ops.angularmovement.drag, 0) } : null;
        const fade = ops.alphafade ? [num(ops.alphafade.fadeintime, 0.5), num(ops.alphafade.fadeouttime, 0.5)] : null;
        const chg = (x, d0, d1) => (x ? { s: num(x.starttime, 0), e: num(x.endtime, 1), a: num(x.startvalue, d0), b: num(x.endvalue, d1) } : null);
        const sizeC = chg(ops.sizechange, 1, 0), alphaC = chg(ops.alphachange, 1, 0);
        const colC = ops.colorchange ? { s: num(ops.colorchange.starttime, 0), e: num(ops.colorchange.endtime, 1), a: vec(ops.colorchange.startvalue, 3, [1, 1, 1]), b: vec(ops.colorchange.endvalue, 3, [1, 1, 1]) } : null;
        const osc = ops.oscillateposition ? { f: [num(ops.oscillateposition.frequencymin, 0), num(ops.oscillateposition.frequencymax, 5)], s: [num(ops.oscillateposition.scalemin, 0), num(ops.oscillateposition.scalemax, 10)], m: vec(ops.oscillateposition.mask, 3, [1, 1, 0]) } : null;
        const turb = ops.turbulence ? { s: [num(ops.turbulence.speedmin, 500), num(ops.turbulence.speedmax, 1000)], sc: num(ops.turbulence.scale, 0.005), m: vec(ops.turbulence.mask, 3, [1, 1, 0]) } : null;
        const ramp = (c, f) => (c ? c.a + (c.b - c.a) * Math.max(0, Math.min(1, (f - c.s) / Math.max(1e-4, c.e - c.s))) : 1);
        const wd = world(o);
        const depth = vec(o.parallaxDepth, 2, [0, 0]);
        maxDepth = Math.max(maxDepth, Math.abs(depth[0]), Math.abs(depth[1]));
        const ps = [];
        const spawn = (e) => {
          if (ps.length >= maxCount) return;
          let off;
          if (/sphere/.test(e.name)) {
            const a = Math.random() * Math.PI * 2, r = R(e.min[0], e.max[0]);
            off = [Math.cos(a) * r * e.dir[0], Math.sin(a) * r * e.dir[1]];
          } else off = [R(-e.max[0], e.max[0]) * e.dir[0], R(-e.max[1], e.max[1]) * e.dir[1]];
          const v = velR ? RV(velR[0], velR[1]).slice(0, 2) : [0, 0];
          if (e.smax > 0) { const a = Math.atan2(off[1], off[0]) || Math.random() * 6.283, s = R(e.smin, e.smax); v[0] += Math.cos(a) * s; v[1] += Math.sin(a) * s; }
          if (turbR) { const a = Math.random() * 6.283, s = R(turbR[0], turbR[1]) * 0.2; v[0] += Math.cos(a) * s; v[1] += Math.sin(a) * s; }
          const sp = ov('speed');
          const c = colR ? RV(colR[0], colR[1]).map((x) => (x > 1 ? x / 255 : x)) : [1, 1, 1];
          ps.push({
            x: e.origin[0] + off[0], y: e.origin[1] + off[1], vx: v[0] * sp, vy: v[1] * sp,
            life: Math.max(0.05, R(life[0], life[1]) * ov('lifetime')), age: 0, size: R(sizeR[0], sizeR[1]) * ov('size'),
            r: c[0] * ovColor[0], g: c[1] * ovColor[1], b: c[2] * ovColor[2], a: R(alphaR[0], alphaR[1]) * ov('alpha'),
            rot: R(rotR[0], rotR[1]), av: R(avR[0], avR[1]),
            of: osc ? R(osc.f[0], osc.f[1]) : 0, os: osc ? R(osc.s[0], osc.s[1]) : 0, op: Math.random() * 6.283,
            ts: turb ? R(turb.s[0], turb.s[1]) : 0, seed: Math.random() * 100,
          });
        };
        let T = 0;
        const update = (dt) => {
          T += dt;
          for (const e of emitters) {
            if (e.inst > 0) { if (!e.done) { for (let k = 0; k < e.inst; k++) spawn(e); e.done = true; } continue; }
            e.acc += e.rate * dt;
            while (e.acc >= 1) { e.acc -= 1; spawn(e); }
          }
          for (let i = ps.length - 1; i >= 0; i--) {
            const p = ps[i];
            p.age += dt;
            if (p.age >= p.life) { ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
            if (mv) { p.vx += mv.g[0] * dt; p.vy += mv.g[1] * dt; if (mv.drag) { const k = Math.max(0, 1 - mv.drag * dt); p.vx *= k; p.vy *= k; } }
            if (turb) { const n = Math.sin(p.x * turb.sc * 7 + T * 0.7 + p.seed) + Math.cos(p.y * turb.sc * 5 - T * 0.5); p.vx += Math.cos(n * 3) * p.ts * dt * 0.1 * turb.m[0]; p.vy += Math.sin(n * 3) * p.ts * dt * 0.1 * turb.m[1]; }
            if (am) { p.av += am.f * dt; if (am.drag) p.av *= Math.max(0, 1 - am.drag * dt); }
            p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.av * dt;
          }
        };
        // прогрев: частицы уже летят, а не появляются из точки
        const warm = Math.min(6, Math.max(num(def.starttime, 0), life[1] * ov('lifetime')));
        for (let s = 0; s < warm; s += 1 / 20) update(1 / 20);
        return {
          kind: 'particles', t, blend, depth, wd, update,
          fill(arr, M, time) {
            let n = 0;
            const fr = t.frames;
            for (const p of ps) {
              const f = p.age / p.life;
              let a = p.a * ramp(alphaC, f);
              if (fade) a *= Math.min(1, fade[0] > 0 ? f / fade[0] : 1, fade[1] < 1 ? (1 - f) / (1 - fade[1]) : 1);
              if (a <= 0.003) continue;
              const sz = p.size * ramp(sizeC, f) * 0.5;
              let cr = p.r, cg = p.g, cb = p.b;
              if (colC) { const k = Math.max(0, Math.min(1, (f - colC.s) / Math.max(1e-4, colC.e - colC.s))); cr *= colC.a[0] + (colC.b[0] - colC.a[0]) * k; cg *= colC.a[1] + (colC.b[1] - colC.a[1]) * k; cb *= colC.a[2] + (colC.b[2] - colC.a[2]) * k; }
              let px = p.x, py = p.y;
              if (osc) { const s = Math.sin(time * p.of + p.op) * p.os; px += s * osc.m[0]; py += s * osc.m[1]; }
              const uv = fr ? fr[Math.min(fr.length - 1, Math.floor(f * fr.length))].uvr : t.uvr;
              const c = Math.cos(p.rot) * sz, s = Math.sin(p.rot) * sz;
              const cx = M[0] * px + M[2] * py + M[4], cy = M[1] * px + M[3] * py + M[5];
              const ax = M[0] * c + M[2] * s, ay = M[1] * c + M[3] * s; // локальная ось X
              const bx = -M[0] * s + M[2] * c, by = -M[1] * s + M[3] * c; // локальная ось Y
              const corners = [[-1, -1, uv[0], uv[3]], [1, -1, uv[2], uv[3]], [-1, 1, uv[0], uv[1]], [1, -1, uv[2], uv[3]], [1, 1, uv[2], uv[1]], [-1, 1, uv[0], uv[1]]];
              for (const [ux, uy, tu, tv] of corners) {
                arr.push(cx + ax * ux + bx * uy, cy + ay * ux + by * uy, tu, tv, cr, cg, cb, a);
              }
              n++;
            }
            return n;
          },
        };
      }

      // ---------- кадр ----------
      const disp = [0, 0];
      const pArr = [];
      draw = (time, dt) => {
        if (canvas.width !== Math.round(innerWidth * Math.min(1.25, window.devicePixelRatio || 1))) resize();
        const cw = canvas.width, ch = canvas.height;
        gl.viewport(0, 0, cw, ch);
        gl.clearColor(clear[0] > 1 ? clear[0] / 255 : clear[0], clear[1] > 1 ? clear[1] / 255 : clear[1], clear[2] > 1 ? clear[2] / 255 : clear[2], 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        // мышь и параллакс
        mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 12);
        mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 12);
        if (par.on) {
          const k = 1 - Math.exp(-dt / (0.08 + Math.max(0, par.delay) * 0.6));
          disp[0] += ((mouse.x - 0.5) * par.amount * par.infl - disp[0]) * k;
          disp[1] += ((mouse.y - 0.5) * par.amount * par.infl - disp[1]) * k;
        }
        // окно камеры: заполняем экран (cover) + запас под параллакс
        const A = cw / ch, a = W / H;
        let vw, vh;
        if (A > a) { vw = W; vh = W / A; } else { vh = H; vw = H * A; }
        vw /= 1 + overscan; vh /= 1 + overscan;
        let cx = W / 2, cy = H / 2;
        if (shakeCam.on && shakeCam.amp > 0) {
          const s = shakeCam.speed || 1, r = 1 + shakeCam.rough;
          cx += (Math.sin(time * s * 1.3) + Math.sin(time * s * 2.9 * r) * 0.4) * shakeCam.amp * 8;
          cy += (Math.cos(time * s * 1.1) + Math.cos(time * s * 3.3 * r) * 0.4) * shakeCam.amp * 8;
        }
        const kx = 2 / vw, ky = 2 / vh;
        for (const it of items) {
          const ox = par.on ? -it.depth[0] * disp[0] * W * 0.1 : 0;
          const oy = par.on ? -it.depth[1] * disp[1] * W * 0.1 : 0;
          if (it.blend === 'additive') gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
          else if (it.blend === 'disabled' || it.blend === 'opaque') gl.blendFunc(gl.ONE, gl.ZERO);
          else gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
          gl.enable(gl.BLEND);
          if (it.kind === 'image') {
            const t = it.t;
            if (t.video && t.video.readyState >= 2) { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, t.video); }
            let uvr = t.uvr;
            if (t.frames) {
              const total = t.frames.reduce((s, f) => s + f.ft, 0) || 1;
              let tt = time % total, fi = 0;
              while (fi < t.frames.length - 1 && tt > t.frames[fi].ft) { tt -= t.frames[fi].ft; fi++; }
              uvr = t.frames[fi].uvr;
            }
            const sx = it.size[0] * it.scale[0], sy = it.size[1] * it.scale[1];
            let ox2 = it.origin[0] + ox, oy2 = it.origin[1] + oy;
            if (/left/.test(it.alignment)) ox2 += sx / 2; else if (/right/.test(it.alignment)) ox2 -= sx / 2;
            if (/top/.test(it.alignment)) oy2 -= sy / 2; else if (/bottom/.test(it.alignment)) oy2 += sy / 2;
            const c = Math.cos(it.angle), s = Math.sin(it.angle);
            gl.useProgram(LP);
            gl.uniformMatrix3fv(U.m, false, [c * sx * kx, s * sx * ky, 0, -s * sy * kx, c * sy * ky, 0, (ox2 - cx) * kx, (oy2 - cy) * ky, 1]);
            gl.uniform4fv(U.uvr, uvr);
            gl.uniform1f(U.time, time);
            gl.uniform4f(U.col, it.color[0], it.color[1], it.color[2], it.alpha);
            gl.uniform1f(U.bright, it.bright);
            gl.uniform4fv(U.shake, it.fx.shake); gl.uniform4fv(U.wave, it.fx.wave); gl.uniform4fv(U.sway, it.fx.sway);
            gl.uniform2fv(U.scroll, it.fx.scroll); gl.uniform2fv(U.pulse, it.fx.pulse); gl.uniform1f(U.spin, it.fx.spin);
            gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.uniform1i(U.tx, 0);
            const mk = it.fx.mask || WHITE;
            gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, mk.tex); gl.uniform1i(U.mk, 1);
            gl.uniform4fv(U.mkr, mk.uvr); gl.uniform1f(U.hasMk, it.fx.mask ? 1 : 0);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindBuffer(gl.ARRAY_BUFFER, quad);
            gl.enableVertexAttribArray(aP);
            gl.vertexAttribPointer(aP, 2, gl.FLOAT, false, 0, 0);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            gl.disableVertexAttribArray(aP);
          } else {
            it.update(dt);
            const wd = it.wd, c = Math.cos(wd.a), s = Math.sin(wd.a);
            // частица (x,y) в системе объекта → clip
            const M = [c * wd.s[0] * kx, s * wd.s[0] * ky, -s * wd.s[1] * kx, c * wd.s[1] * ky, (wd.o[0] + ox - cx) * kx, (wd.o[1] + oy - cy) * ky];
            pArr.length = 0;
            const n = it.fill(pArr, M, time);
            if (!n) continue;
            if (it.blend === 'additive') gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
            gl.useProgram(PP);
            gl.bindBuffer(gl.ARRAY_BUFFER, pBuf);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pArr), gl.STREAM_DRAW);
            gl.enableVertexAttribArray(pa.p); gl.enableVertexAttribArray(pa.uv); gl.enableVertexAttribArray(pa.c);
            gl.vertexAttribPointer(pa.p, 2, gl.FLOAT, false, 32, 0);
            gl.vertexAttribPointer(pa.uv, 2, gl.FLOAT, false, 32, 8);
            gl.vertexAttribPointer(pa.c, 4, gl.FLOAT, false, 32, 16);
            gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, it.t.tex); gl.uniform1i(pTx, 0);
            gl.drawArrays(gl.TRIANGLES, 0, n * 6);
            gl.disableVertexAttribArray(pa.p); gl.disableVertexAttribArray(pa.uv); gl.disableVertexAttribArray(pa.c);
          }
        }
      };

      resize();
      window.addEventListener('resize', resize);
      if (dead) return;
      ready = true;
      draw(0, 1 / 60);
      ctl.ready && ctl.ready();
      if (!paused) raf = requestAnimationFrame(loop);
    })().catch((e) => { if (!dead) { console.warn('[Elovate WE] сцена не запустилась:', e); ctl.fail && ctl.fail(e); } });

    return api;
  }

  /* ====================================================================================
     Точка входа
     ==================================================================================== */
  FZ.weMount = (we, ctl = {}) => {
    const type = String(we && we.type || '').toLowerCase();
    if (type === 'web') return webWallpaper(we, ctl);
    if (type === 'scene') return sceneWallpaper(we, ctl);
    throw new Error('тип обоев не поддерживается: ' + type);
  };
  // для тестов
  FZ.weInternals = { parsePkg, parseTex, lz4, dxt, sniff };
})();
