/* Elovate — страница настроек */
(async () => {
  const FZ = globalThis.FZ;
  const ext = FZ.ext;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  let S = await FZ.getSettings();
  FZ.activeTheme = () => (S.themeEnabled ? S.theme : FZ.PRESET_THEMES.faceit);
  let saveTimer = null;
  let pendingPatch = {};
  let bgBlob = null;

  const PRESETS = [
    { id: 'aurora', name: 'Aurora', css: 'radial-gradient(circle at 20% 20%, #3ee6b5 0, transparent 45%), radial-gradient(circle at 80% 50%, #8b6cff 0, transparent 50%), #070b14' },
    { id: 'sunset', name: 'Sunset flow', css: 'linear-gradient(120deg, #120a10, #ff6a3d, #ff3d8b, #120a10)' },
    { id: 'particles', name: 'Particles', css: 'radial-gradient(circle at 30% 40%, #4da3ff55 0, transparent 30%), radial-gradient(circle at 70% 70%, #7cf0ff44 0, transparent 25%), #060a12' },
    { id: 'synthwave', name: 'Synthwave', css: 'linear-gradient(#0b0618, #1a0b2e 60%, #ff3df2 61%, #0b0618 63%)' },
    { id: 'matrix', name: 'Matrix', css: 'repeating-linear-gradient(90deg, #39ff7a22 0 2px, transparent 2px 14px), #030805' },
  ];
  const COLOR_KEYS = [
    ['accent', 'Акцент'], ['accent2', 'Акцент 2'], ['bg', 'Фон'],
    ['surface', 'Карточки'], ['text', 'Текст'], ['muted', 'Вторичный текст'],
  ];

  /* ---------- сохранение ---------- */
  function flash() {
    const s = $('#saved');
    s.classList.add('show');
    clearTimeout(s._t);
    s._t = setTimeout(() => s.classList.remove('show'), 1200);
  }
  async function save(patch) {
    S = await FZ.saveSettings(patch);
    flash();
    render();
  }
  function status(id, text, kind = '') {
    const el = $(id);
    el.textContent = text;
    el.className = 'status ' + kind;
  }
  const readAsDataURL = (file) =>
    new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsDataURL(file);
    });
  const stripTheme = (t) => {
    const { swatches, ...rest } = t;
    return rest;
  };

  /* ---------- превью темы/фона прямо на странице настроек ---------- */
  function applyVars() {
    const t = S.themeEnabled ? S.theme : FZ.PRESET_THEMES.faceit;
    const root = document.documentElement.style;
    const rgb = (h) => {
      const c = FZ.hexToRgb(h);
      return `${c.r},${c.g},${c.b}`;
    };
    root.setProperty('--fz-accent', t.accent);
    root.setProperty('--fz-accent-rgb', rgb(t.accent));
    root.setProperty('--fz-accent2', t.accent2);
    root.setProperty('--fz-bg', t.bg);
    root.setProperty('--fz-bg-rgb', rgb(t.bg));
    root.setProperty('--fz-surface', t.surface);
    root.setProperty('--fz-surface-rgb', rgb(t.surface));
    root.setProperty('--fz-text', t.text);
    root.setProperty('--fz-muted', t.muted);
    root.setProperty('--fz-surface-op', String(S.surfaceOpacity));
    root.setProperty('--fz-dim', String(S.bgDim));
    root.setProperty('--fz-blur', S.bgBlur + 'px');
  }

  let lastBgKey = '';
  async function renderPreviewBg() {
    const key = [S.bgEnabled, S.bgType, S.bgPreset, S.bgUrl, S.theme.accent, S.theme.accent2, S._mediaStamp].join('|');
    if (key === lastBgKey) return;
    lastBgKey = key;
    const box = $('#fz-bg');
    box.innerHTML = '';
    box.className = '';
    if (!S.bgEnabled) return;
    let media = null;
    if (S.bgType === 'preset') {
      const p = PRESETS.find((x) => x.id === S.bgPreset);
      media = document.createElement('div');
      if (['aurora', 'sunset', 'synthwave'].includes(S.bgPreset)) {
        media.className = 'fz-bg-media fz-preset fz-preset-' + S.bgPreset;
        const n = S.bgPreset === 'aurora' ? 4 : S.bgPreset === 'synthwave' ? 2 : 0;
        for (let i = 0; i < n; i++) {
          const b = document.createElement('i');
          b.className = 'fz-p' + i;
          media.appendChild(b);
        }
      } else {
        media.className = 'fz-bg-media';
        media.style.background = p ? p.css : '';
      }
    } else {
      let src = '', mime = '';
      if (S.bgType === 'upload') {
        const m = await FZ.getMedia('bg');
        if (m) {
          if (bgBlob) URL.revokeObjectURL(bgBlob);
          bgBlob = URL.createObjectURL(await (await fetch(m.data)).blob());
          src = bgBlob;
          mime = m.mime;
        }
      } else {
        src = S.bgUrl;
        mime = /\.(mp4|webm|ogv|mov)(\?|#|$)/i.test(src) ? 'video/*' : 'image/*';
      }
      if (src) {
        if (mime.startsWith('video')) {
          media = document.createElement('video');
          Object.assign(media, { muted: true, loop: true, autoplay: true, src });
        } else {
          media = document.createElement('div');
          media.style.backgroundImage = `url("${src.replace(/"/g, '%22')}")`;
        }
        media.classList.add('fz-bg-media');
      }
    }
    if (media) box.appendChild(media);
    const dim = document.createElement('div');
    dim.className = 'fz-bg-dim';
    box.appendChild(dim);
  }

  /* ---------- общий биндинг полей ---------- */
  function updateOutput(el) {
    const o = $('#o-' + el.dataset.key);
    if (!o) return;
    const v = +el.value;
    o.textContent = ['bgBlur', 'glassBlur'].includes(el.dataset.key) ? v + 'px' : Math.round(v * 100) + '%';
  }
  function fillInputs() {
    for (const el of $$('[data-key]')) {
      const v = S[el.dataset.key];
      if (el.type === 'checkbox') el.checked = !!v;
      else if (document.activeElement !== el) el.value = v ?? '';
      updateOutput(el);
    }
    const sub = $('#cleanSub');
    if (sub) sub.classList.toggle('off', !S.cleanFaceit);
  }
  for (const el of $$('[data-key]')) {
    const k = el.dataset.key;
    const isNum = 'num' in el.dataset;
    el.addEventListener(el.type === 'range' ? 'input' : 'change', () => {
      let v = el.type === 'checkbox' ? el.checked : el.value;
      if (isNum) v = +v;
      if (typeof v === 'string') v = v.trim();
      updateOutput(el);
      if (k === 'cleanFaceit' && $('#cleanSub')) $('#cleanSub').classList.toggle('off', !v);
      if (k === 'extLevels' || k === 'extStep') { S[k] = v; FZ.getMedia('lvl').then((m) => renderExtLevels(m || {})); }
      if (el.type === 'range') {
        S[k] = v;
        applyVars();
        // копим изменения всех ползунков: раньше второй ползунок за 250 мс отменял сохранение первого
        pendingPatch[k] = v;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => { const p = pendingPatch; pendingPatch = {}; save(p); }, 250);
      } else save({ [k]: v });
    });
  }

  window.addEventListener('pagehide', () => {
    if (Object.keys(pendingPatch).length) { clearTimeout(saveTimer); const p = pendingPatch; pendingPatch = {}; FZ.saveSettings(p); }
  });

  /* ---------- составные выпадающие списки (одно поле → несколько настроек) ---------- */
  const COMBOS = {
    statsMode: { get: () => (!S.statsEnabled ? 'off' : S.statsView || 'inline'), set: (v) => (v === 'off' ? { statsEnabled: false } : { statsEnabled: true, statsView: v }) },
    bgMode: { get: () => (!S.bgEnabled ? 'off' : S.bgType || 'upload'), set: (v) => (v === 'off' ? { bgEnabled: false } : { bgEnabled: true, bgType: v }) },
    weMode: { get: () => (S.weFull === false ? 'preview' : S.weQuality || 'balance'), set: (v) => (v === 'preview' ? { weFull: false } : { weFull: true, weQuality: v }) },
    themeSel: { get: () => (!S.themeEnabled ? 'off' : S.themeMode || 'auto'), set: (v) => (v === 'off' ? { themeEnabled: false } : { themeEnabled: true, themeMode: v }) },
    vetoRun: { get: () => (!S.vetoEnabled ? 'off' : S.vetoAction || 'suggest'), set: (v) => (v === 'off' ? { vetoEnabled: false } : { vetoEnabled: true, vetoAction: v }) },
    playPage: { get: () => (S.zeroFaceit ? 'zero' : S.cleanFaceit ? 'clean' : 'off'), set: (v) => ({ zeroFaceit: v === 'zero', cleanFaceit: v === 'clean' }) },
  };
  for (const el of $$('[data-combo]')) {
    el.addEventListener('change', () => { const c = COMBOS[el.dataset.combo]; if (c) save(c.set(el.value)); });
  }
  // data-when="combo=value" или data-when="key" — показывать блок только при условии
  function applyWhen() {
    for (const el of $$('[data-when]')) {
      const [k, v] = el.dataset.when.split('=');
      const cur = COMBOS[k] ? COMBOS[k].get() : S[k];
      el.hidden = v != null ? String(cur) !== v : !cur;
    }
  }

  /* ---------- вкладки ---------- */
  const PAGES = $$('.page').map((p) => p.dataset.page);
  function showTab() {
    const id = PAGES.includes(location.hash.slice(1)) ? location.hash.slice(1) : PAGES[0];
    $$('.page').forEach((p) => (p.hidden = p.dataset.page !== id));
    $$('#tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === id));
    window.scrollTo({ top: 0 });
  }
  window.addEventListener('hashchange', showTab);
  showTab();

  /* ---------- фон ---------- */
  $('#presets').innerHTML = PRESETS.map(
    (p) => `<button type="button" class="preset" data-preset="${p.id}"><span style="background:${p.css}"></span>${p.name}</button>`
  ).join('');
  $('#presets').onclick = (e) => {
    const b = e.target.closest('[data-preset]');
    if (!b) return;
    const id = b.dataset.preset;
    const patch = { bgPreset: id, bgType: 'preset', bgEnabled: true };
    if (S.themeMode === 'auto' && FZ.PRESET_THEMES[id]) {
      patch.theme = { ...FZ.PRESET_THEMES[id] };
      patch.themeSwatches = [];
    }
    save(patch);
  };

  async function autoThemeFrom(src, kind) {
    try {
      const t = await FZ.extractTheme(src, kind);
      return { theme: stripTheme(t), themeSwatches: t.swatches };
    } catch (e) {
      return null;
    }
  }

  async function handleBgFile(file) {
    if (!file) return;
    if (file.size > 150 * 1024 * 1024) return status('#bgStatus', `Файл ${Math.round(file.size / 1048576)} МБ — больше 150 МБ, возьми полегче или сожми видео`, 'err');
    status('#bgStatus', 'Сохраняю файл…');
    const data = await readAsDataURL(file);
    await FZ.setMedia('bg', { data, mime: file.type, name: file.name });
    const patch = { bgType: 'upload', bgEnabled: true, _mediaStamp: Date.now() };
    let themed = false;
    if (S.themeMode === 'auto') {
      const t = await autoThemeFrom(data, file.type.startsWith('video') ? 'video' : 'image');
      if (t) {
        Object.assign(patch, t);
        themed = true;
      }
    }
    await save(patch);
    status('#bgStatus', `✓ Фон «${file.name}» сохранён${themed ? ' · тема подобрана под картинку' : ''}`, 'ok');
  }
  $('#bgFile').onchange = (e) => handleBgFile(e.target.files[0]);

  /* ---------- Wallpaper Engine ----------
     В папке каждой обоины есть project.json: title, type (video / scene / web / application), file, preview.
     Видео и картинки ставим как обычный файл. Веб-обои и сцены сохраняем целиком (все файлы папки) —
     на FACEIT их запускает content/we.js; у «приложений» (.exe) — только превью. */
  let weUrls = [];
  let weItems = [];
  const WE_LIMIT = 200 * 1024 * 1024;
  async function scanWallpaperEngine(files) {
    weUrls.forEach((u) => URL.revokeObjectURL(u));
    weUrls = [];
    const byPath = new Map();
    for (const f of files) byPath.set((f.webkitRelativePath || f.name).replace(/\\/g, '/'), f);
    const lower = new Map([...byPath.keys()].map((p) => [p.toLowerCase(), p]));
    const get = (p) => byPath.get(p) || byPath.get(lower.get(p.toLowerCase()));
    const projects = [...byPath.keys()].filter((p) => /(^|\/)project\.json$/i.test(p));
    const items = [];
    for (const pj of projects) {
      const dir = pj.replace(/project\.json$/i, '');
      let meta = {};
      try { meta = JSON.parse((await get(pj).text()).replace(/^\uFEFF/, '')); } catch (e) { continue; }
      let type = String(meta.type || '').toLowerCase();
      const mainName = String(meta.file || '').replace(/\\/g, '/');
      const main = mainName ? get(dir + mainName) : null;
      const preview = meta.preview ? get(dir + meta.preview) : null;
      const isVideo = !!main && (type === 'video' || /\.(mp4|webm|m4v)$/i.test(main.name));
      const isImage = !!main && /\.(png|jpe?g|gif|webp)$/i.test(main.name);
      if (!type) type = isVideo ? 'video' : /\.html?$/i.test(mainName) ? 'web' : /\.json$/i.test(mainName) ? 'scene' : 'application';
      // все файлы обоины (для web / scene), без project.json и превью
      let pack = null, size = 0;
      if (!isVideo && !isImage && (type === 'web' || type === 'scene')) {
        pack = [];
        for (const [p, f] of byPath) {
          if (!p.startsWith(dir) || p === pj || f === preview) continue;
          const rel = p.slice(dir.length);
          // во вложенных папках других обоин (если выбрали общую папку) — не наше
          if (rel.split('/').length > 1 && byPath.has(dir + rel.split('/')[0] + '/project.json')) continue;
          pack.push([rel, f]);
          size += f.size;
        }
        if (type === 'scene' && !pack.some(([r]) => /(^|\/)scene\.pkg$/i.test(r) || r.toLowerCase() === mainName.toLowerCase())) pack = null;
        if (type === 'web' && !main) pack = null;
      }
      const use = isVideo || isImage ? main : preview;
      if (!use && !pack) continue;
      const props = {};
      const gp = meta.general && meta.general.properties;
      if (gp && typeof gp === 'object') for (const [k, v] of Object.entries(gp)) if (v && typeof v === 'object' && 'value' in v) props[k] = { value: v.value };
      items.push({
        title: meta.title || dir.split('/').filter(Boolean).pop() || 'Обои',
        type: isVideo ? 'video' : isImage ? 'image' : type,
        file: use, preview, pack, size: pack ? size : use.size, entry: mainName || (type === 'web' ? 'index.html' : 'scene.json'), props,
      });
    }
    const order = { video: 0, scene: 1, web: 2, image: 3, application: 4 };
    items.sort((a, b) => (order[a.type] ?? 5) - (order[b.type] ?? 5) || a.title.localeCompare(b.title));
    weItems = items;
    const label = { video: 'Видео', image: 'Картинка', scene: 'Сцена', web: 'Веб', application: 'Прил. · превью' };
    $('#weCount').textContent = items.length ? `Найдено обоев: ${items.length}` : 'В этой папке нет обоев Wallpaper Engine (project.json)';
    $('#weGrid').innerHTML = items.map((it, i) => {
      const src = it.preview ? URL.createObjectURL(it.preview) : '';
      if (src) weUrls.push(src);
      const mb = (it.size / 1048576).toFixed(it.size > 1048576 * 10 ? 0 : 1);
      const full = !!it.pack;
      const note = it.size > WE_LIMIT ? ' · слишком большие' : full ? (it.type === 'scene' ? ' · живая сцена' : ' · живые, с мышью') : it.file === it.preview ? ' · ставится превью' : '';
      return `<button type="button" class="we-item" data-i="${i}" title="${FZ.esc(it.title)}">
        ${src ? `<img src="${src}" alt="" loading="lazy">` : '<img alt="">'}
        <span class="we-tag ${full || it.type === 'video' ? 'video' : ''}">${label[it.type] || 'Превью'}</span>
        <b>${FZ.esc(it.title)}</b><small>${mb} МБ${note}</small></button>`;
    }).join('');
  }
  const mimeOf = (f) => f.type || (/\.webm$/i.test(f.name) ? 'video/webm' : /\.mp4$/i.test(f.name) ? 'video/mp4' : /\.gif$/i.test(f.name) ? 'image/gif' : /\.png$/i.test(f.name) ? 'image/png' : 'image/jpeg');
  async function importWallpaper(it) {
    if (it.size > WE_LIMIT) return status('#bgStatus', `«${it.title}» весит ${Math.round(it.size / 1048576)} МБ — больше 200 МБ, такие не потяну`, 'err');
    status('#bgStatus', `Сохраняю «${it.title}» (${it.pack.length} файлов)…`);
    const files = {};
    for (const [rel, f] of it.pack) files[rel] = await readAsDataURL(f);
    let data = '', pmime = 'image/jpeg';
    if (it.preview) { data = await readAsDataURL(it.preview); pmime = mimeOf(it.preview); }
    else data = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    await FZ.setMedia('bg', { data, mime: pmime, name: `${it.title} (Wallpaper Engine)`, we: { type: it.type, title: it.title, entry: it.entry, props: it.props, files } });
    const patch = { bgType: 'upload', bgEnabled: true, _mediaStamp: Date.now() };
    let themed = false;
    if (S.themeMode === 'auto' && it.preview) {
      const t = await autoThemeFrom(data, pmime.startsWith('video') ? 'video' : 'image');
      if (t) { Object.assign(patch, t); themed = true; }
    }
    await save(patch);
    status('#bgStatus', `✓ «${it.title}» — ${it.type === 'scene' ? 'живая сцена установлена' : 'веб-обои установлены'}${themed ? ' · тема подобрана под превью' : ''}${S.weFull === false ? ' · сейчас включён режим «только превью»' : ''}`, 'ok');
  }
  $('#weDir').onchange = (e) => {
    const files = [...(e.target.files || [])];
    if (!files.length) return;
    $('#weCount').textContent = `Читаю ${files.length} файлов…`;
    scanWallpaperEngine(files).catch((err) => { $('#weCount').textContent = 'Не удалось прочитать папку: ' + err.message; });
    e.target.value = '';
  };
  $('#weGrid').onclick = async (e) => {
    const b = e.target.closest('.we-item');
    if (!b) return;
    const it = weItems[+b.dataset.i];
    if (!it) return;
    b.classList.add('busy');
    try {
      if (it.pack) await importWallpaper(it);
      else {
        // имя файла для статуса — название обоины
        const file = new File([it.file], `${it.title} (Wallpaper Engine)`, { type: mimeOf(it.file) });
        await handleBgFile(file);
      }
    } catch (err) {
      status('#bgStatus', 'Не удалось сохранить обои: ' + err.message, 'err');
    } finally { b.classList.remove('busy'); }
  };
  const drop = $('#drop');
  drop.addEventListener('dragover', (e) => {
    e.preventDefault();
    drop.classList.add('over');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (e) => {
    e.preventDefault();
    drop.classList.remove('over');
    handleBgFile(e.dataTransfer.files[0]);
  });

  $('#applyUrl').onclick = async () => {
    const url = $('#bgUrl').value.trim();
    if (!/^https?:\/\//i.test(url)) return status('#bgStatus', 'Нужна ссылка http(s)://', 'err');
    const patch = { bgUrl: url, bgType: 'url', bgEnabled: true };
    let note = '';
    if (S.themeMode === 'auto') {
      const t = await autoThemeFrom(url, /\.(mp4|webm|ogv|mov)(\?|#|$)/i.test(url) ? 'video' : 'image');
      if (t) Object.assign(patch, t);
      else note = ' · цвета не извлечь (сайт не даёт CORS) — для автотемы загрузи файл';
    }
    await save(patch);
    status('#bgStatus', '✓ Фон по ссылке применён' + note, note ? '' : 'ok');
  };

  async function renderMediaPrev() {
    const m = await FZ.getMedia('bg');
    const box = $('#mediaPrev');
    if (!m) {
      box.innerHTML = '';
      return;
    }
    const isV = (m.mime || '').startsWith('video');
    let bytes = m.data.length * 0.75;
    if (m.we) for (const v of Object.values(m.we.files || {})) bytes += v.length * 0.75;
    // обои, выбранные старой версией (до 3.1), сохранены только превью — подсказываем выбрать заново
    const old = !m.we && !isV && / \(Wallpaper Engine\)$/.test(m.name || '');
    const kind = m.we ? (m.we.type === 'scene' ? 'Wallpaper Engine · сцена' : 'Wallpaper Engine · веб') : old ? 'превью из старой версии — выбери обои заново, чтобы они ожили' : isV ? 'видео' : 'изображение';
    box.innerHTML = `<div class="mp-thumb"></div><div><b></b><small>${kind} · ${(bytes / 1048576).toFixed(1)} МБ</small></div><button type="button" class="ghost" id="delMedia">Удалить</button>`;
    box.querySelector('b').textContent = m.name || 'файл';
    const th = box.querySelector('.mp-thumb');
    if (isV) {
      const v = document.createElement('video');
      Object.assign(v, { muted: true, loop: true, autoplay: true, src: bgBlob || m.data });
      th.appendChild(v);
    } else th.style.backgroundImage = `url("${m.data}")`;
    $('#delMedia').onclick = async () => {
      await FZ.setMedia('bg', null);
      save({ bgType: 'preset', _mediaStamp: Date.now() });
    };
  }

  /* ---------- тема ---------- */
  $('#colors').innerHTML = COLOR_KEYS.map(
    ([k, n]) => `<label class="color"><input type="color" data-color="${k}"><span>${n}</span><code></code></label>`
  ).join('');
  $('#colors').addEventListener('input', (e) => {
    const k = e.target.dataset.color;
    if (!k) return;
    S.theme[k] = e.target.value;
    applyVars();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => save({ theme: { [k]: e.target.value }, themeMode: 'manual' }), 200);
  });
  $('#themePresets').innerHTML = Object.entries(FZ.PRESET_THEMES)
    .map(([id, t]) => `<button type="button" data-theme="${id}" style="--a:${t.accent};--b:${t.accent2};--c:${t.bg}"><i></i>${id}</button>`)
    .join('');
  $('#themePresets').onclick = (e) => {
    const b = e.target.closest('[data-theme]');
    if (b) save({ theme: { ...FZ.PRESET_THEMES[b.dataset.theme] }, themeMode: 'manual' });
  };
  $('#swatches').onclick = (e) => {
    const b = e.target.closest('[data-sw]');
    if (!b) return;
    const hsl = FZ.rgbToHsl(FZ.hexToRgb(b.dataset.sw));
    const c = FZ.hslHex(hsl.h, Math.max(0.55, hsl.s), Math.max(0.5, Math.min(0.66, hsl.l)));
    save({ theme: { [e.shiftKey ? 'accent2' : 'accent']: c }, themeMode: 'manual' });
  };
  // тема по текущему фону: загруженный файл, обои WE (превью или самая крупная картинка из обоев), ссылка, пресет
  $('#themeFromBg').onclick = async () => {
    const st = (t) => { $('#themeFromBgSt').textContent = t; };
    if (!S.bgEnabled) return st('Фон выключен — сначала поставь фон');
    st('Подбираю…');
    let t = null;
    if (S.bgType === 'preset') {
      if (FZ.PRESET_THEMES[S.bgPreset]) t = { theme: { ...FZ.PRESET_THEMES[S.bgPreset] }, themeSwatches: [] };
    } else if (S.bgType === 'url') {
      if (S.bgUrl) t = await autoThemeFrom(S.bgUrl, /\.(mp4|webm|ogv|mov)(\?|#|$)/i.test(S.bgUrl) ? 'video' : 'image');
    } else {
      const m = await FZ.getMedia('bg');
      if (m) {
        const cands = [];
        const tiny = !m.data || m.data.length < 400; // заглушка 1×1 вместо превью
        if (!tiny) cands.push([m.data, String(m.mime || '').startsWith('video') ? 'video' : 'image']);
        if (m.we && m.we.files) {
          // у видео-обоев и обоев без превью берём сам файл/картинки из папки
          const imgs = Object.entries(m.we.files).filter(([k, v]) => /\.(jpe?g|png|webp|gif|mp4|webm)$/i.test(k) && typeof v === 'string').sort((a, b) => b[1].length - a[1].length);
          for (const [k, v] of imgs.slice(0, 2)) cands.push([v, /\.(mp4|webm)$/i.test(k) ? 'video' : 'image']);
        }
        for (const [src, kind] of cands) { t = await autoThemeFrom(src, kind); if (t) break; }
      }
    }
    if (!t) return st('Не получилось достать цвета из фона');
    await save({ ...t, themeEnabled: true });
    st('✓ Тема подобрана по фону');
  };
  $('#themeFile').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const data = await readAsDataURL(f);
    const t = await autoThemeFrom(data, f.type.startsWith('video') ? 'video' : 'image');
    if (t) save({ ...t, themeMode: 'manual' });
  };

  /* ---------- уровни ---------- */
  function renderLevels(custom) {
    $('#lvlStyles').innerHTML = FZ.LEVEL_STYLES.map((st) => {
      const icons = Array.from({ length: 10 }, (_, i) =>
        FZ.levelSvg(i + 1, st.id === 'custom' ? 'ring' : st.id, 30, st.id === 'custom' ? custom : null)
      ).join('');
      return `<button type="button" class="lvl-style ${S.levelStyle === st.id ? 'active' : ''}" data-style="${st.id}"><b>${st.name}${st.theme ? ' <span class="badge">🎨 от темы</span>' : ''}</b><div>${icons}</div></button>`;
    }).join('');
    $('#customLvlPane').style.display = S.levelStyle === 'custom' ? '' : 'none';
    $('#lvlCustom').innerHTML = Array.from({ length: 10 }, (_, i) => {
      const l = i + 1;
      return `<label class="lvl-slot">${FZ.levelSvg(l, 'ring', 40, custom)}<input type="file" accept="image/*" data-lvl="${l}"><span>${l}</span>${custom[l] ? `<button type="button" data-del="${l}">×</button>` : ''}</label>`;
    }).join('');
    const tp = $('#tpLvl');
    if (tp) tp.innerHTML = FZ.levelSvg(8, S.levelStyle, 22, S.levelStyle === 'custom' ? custom : null);
    renderExtLevels(custom);
  }
  /* превью шкалы 10–20 с порогами Elo под выбранный шаг */
  function renderExtLevels(custom) {
    const box = $('#extLvls');
    if (!box) return;
    FZ.S = S; // FZ.band() читает шаг из настроек
    const style = S.levelStyle === 'custom' ? 'ring' : S.levelStyle;
    box.classList.toggle('off', S.extLevels === false);
    box.innerHTML = Array.from({ length: 11 }, (_, i) => {
      const l = 10 + i;
      const [, min, max] = FZ.band(l);
      return `<div>${FZ.levelSvg(l, style, 36, S.levelStyle === 'custom' ? custom : null)}<b>${l}</b><span>${min}${max === Infinity ? '+' : '–' + max}</span></div>`;
    }).join('');
  }
  $('#lvlStyles').onclick = (e) => {
    const b = e.target.closest('[data-style]');
    if (b) save({ levelStyle: b.dataset.style, levelIconsEnabled: true });
  };
  async function shrink(file) {
    if (/gif|svg/.test(file.type) && file.size < 1.5 * 1048576) return readAsDataURL(file);
    const url = await readAsDataURL(file);
    const img = await new Promise((r, j) => {
      const i = new Image();
      i.onload = () => r(i);
      i.onerror = j;
      i.src = url;
    });
    const c = document.createElement('canvas');
    const k = Math.min(1, 128 / Math.max(img.width, img.height));
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }
  $('#lvlCustom').addEventListener('change', async (e) => {
    const l = e.target.dataset.lvl;
    const f = e.target.files && e.target.files[0];
    if (!l || !f) return;
    const custom = (await FZ.getMedia('lvl')) || {};
    custom[l] = await shrink(f);
    await FZ.setMedia('lvl', custom);
    render();
    flash();
  });
  $('#lvlCustom').addEventListener('click', async (e) => {
    const l = e.target.dataset && e.target.dataset.del;
    if (!l) return;
    e.preventDefault();
    const custom = (await FZ.getMedia('lvl')) || {};
    delete custom[l];
    await FZ.setMedia('lvl', Object.keys(custom).length ? custom : null);
    render();
  });

  /* ---------- вето ---------- */
  function vetoOrder() {
    const order = (S.vetoOrder || []).filter((id) => FZ.MAPS.some((m) => m.id === id));
    for (const m of FZ.MAPS) if (!order.includes(m.id)) order.push(m.id);
    return order;
  }
  function renderVeto() {
    $('#vetoList').innerHTML = vetoOrder()
      .map((id, i) => `<li draggable="true" data-id="${id}"><span class="grip">⋮⋮</span><b>${i + 1}.</b> ${FZ.esc(FZ.mapName(id))}
        <span class="arrows"><button type="button" data-mv="-1">▲</button><button type="button" data-mv="1">▼</button></span></li>`)
      .join('');
  }
  $('#vetoList').onclick = (e) => {
    const b = e.target.closest('[data-mv]');
    if (!b) return;
    const order = vetoOrder();
    const id = b.closest('li').dataset.id;
    const i = order.indexOf(id), j = i + +b.dataset.mv;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    save({ vetoOrder: order });
  };
  let dragId = null;
  $('#vetoList').addEventListener('dragstart', (e) => {
    dragId = e.target.closest('li').dataset.id;
    e.dataTransfer.effectAllowed = 'move';
  });
  $('#vetoList').addEventListener('dragover', (e) => e.preventDefault());
  $('#vetoList').addEventListener('drop', (e) => {
    e.preventDefault();
    const li = e.target.closest('li');
    if (!li || !dragId) return;
    const order = vetoOrder().filter((x) => x !== dragId);
    order.splice(order.indexOf(li.dataset.id), 0, dragId);
    dragId = null;
    save({ vetoOrder: order });
  });

  /* ---------- доп. ---------- */
  $('#exportBtn').onclick = () => {
    const blob = new Blob([JSON.stringify({ ...S, apiKey: '' }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'elovate-settings.json';
    a.click();
  };
  $('#importFile').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data.apiKey) delete data.apiKey;
      await save(data);
    } catch (err) {
      alert('Не удалось прочитать файл: ' + err.message);
    }
  };
  $('#clearCache').onclick = async () => {
    await ext.runtime.sendMessage({ type: 'clearCache' });
    flash();
  };
  $('#resetAll').onclick = async () => {
    if (!confirm('Сбросить все настройки, фон и иконки?')) return;
    await ext.storage.local.clear();
    location.reload();
  };

  /* ---------- рендер ---------- */
  async function render() {
    fillInputs();
    for (const el of $$('[data-combo]')) { const c = COMBOS[el.dataset.combo]; if (c && document.activeElement !== el) el.value = c.get(); }
    applyWhen();
    const who = $('#who');
    who.innerHTML = S.myNickname ? `<i></i>${FZ.esc(S.myNickname)}` : '<i class="off"></i>открой faceit.com';
    who.classList.toggle('off', !S.myNickname);
    applyVars();
    document.documentElement.classList.toggle('fz-has-bg', !!S.bgEnabled);
    $$('.pane[data-pane]').forEach((p) => (p.hidden = !(S.bgEnabled && p.dataset.pane === S.bgType)));
    $$('#presets [data-preset]').forEach((b) => b.classList.toggle('active', S.bgType === 'preset' && b.dataset.preset === S.bgPreset));
    if (S.bgUrl && document.activeElement !== $('#bgUrl')) $('#bgUrl').value = S.bgUrl;
    for (const inp of $$('[data-color]')) {
      inp.value = S.theme[inp.dataset.color];
      inp.parentElement.querySelector('code').textContent = S.theme[inp.dataset.color];
    }
    $('#swatches').innerHTML = (S.themeSwatches || []).length
      ? S.themeSwatches.map((c) => `<button type="button" data-sw="${c}" style="background:${c}" title="${c}"></button>`).join('')
      : '<span class="hint">Загрузи фон или картинку — тут появятся её цвета</span>';
    renderLevels((await FZ.getMedia('lvl')) || {});
    renderVeto();
    renderMediaPrev();
    renderPreviewBg();
  }
  render();
})();
