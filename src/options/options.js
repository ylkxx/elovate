/* Elovate — страница настроек */
(async () => {
  const FZ = globalThis.FZ;
  const ext = FZ.ext;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  let S = await FZ.getSettings();
  // язык: переводим готовую страницу и всё, что дорисуется потом
  if (FZ.setLang) { FZ.setLang(S.lang); document.title = FZ.t(document.title); FZ.i18nWatch(document.body); }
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
    FZ.setHTML(box, '');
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
  }
  for (const el of $$('[data-key]')) {
    const k = el.dataset.key;
    const isNum = 'num' in el.dataset;
    el.addEventListener(el.type === 'range' ? 'input' : 'change', () => {
      let v = el.type === 'checkbox' ? el.checked : el.value;
      if (isNum) v = +v;
      if (typeof v === 'string') v = v.trim();
      updateOutput(el);
      if (k === 'extLevels' || k === 'extStep') { S[k] = v; FZ.getMedia('lvl').then((m) => renderExtLevels(m || {})); }
      if (el.type === 'range') {
        S[k] = v;
        applyVars();
        // копим изменения всех ползунков: раньше второй ползунок за 250 мс отменял сохранение первого
        pendingPatch[k] = v;
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => { const p = pendingPatch; pendingPatch = {}; save(p); }, 250);
      } else save({ [k]: v }).then(() => { if (k === 'lang') location.reload(); });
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
  FZ.setHTML($('#presets'), PRESETS.map(
    (p) => `<button type="button" class="preset" data-preset="${p.id}"><span style="background:${p.css}"></span>${p.name}</button>`
  ).join(''));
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
      // всё, что нужно для своих переключателей: тип, подпись, порядок, диапазон, варианты, условие показа
      if (gp && typeof gp === 'object') for (const [k, v] of Object.entries(gp)) if (v && typeof v === 'object' && 'value' in v) {
        props[k] = { value: v.value, type: v.type, text: v.text, order: v.order, min: v.min, max: v.max, step: v.step, precision: v.precision, options: v.options, condition: v.condition };
      }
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
    FZ.setHTML($('#weGrid'), items.map((it, i) => {
      const src = it.preview ? URL.createObjectURL(it.preview) : '';
      if (src) weUrls.push(src);
      const mb = (it.size / 1048576).toFixed(it.size > 1048576 * 10 ? 0 : 1);
      const full = !!it.pack;
      const note = it.size > WE_LIMIT ? ' · слишком большие' : full ? (it.type === 'scene' ? ' · живая сцена' : ' · живые, с мышью') : it.file === it.preview ? ' · ставится превью' : '';
      return `<button type="button" class="we-item" data-i="${i}" title="${FZ.esc(it.title)}">
        ${src ? `<img src="${src}" alt="" loading="lazy">` : '<img alt="">'}
        <span class="we-tag ${full || it.type === 'video' ? 'video' : ''}">${label[it.type] || 'Превью'}</span>
        <b>${FZ.esc(it.title)}</b><small>${mb} МБ${note}</small></button>`;
    }).join(''));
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
      FZ.setHTML(box, '');
      return;
    }
    const isV = (m.mime || '').startsWith('video');
    let bytes = m.data.length * 0.75;
    if (m.we) for (const v of Object.values(m.we.files || {})) bytes += v.length * 0.75;
    // обои, выбранные старой версией (до 3.1), сохранены только превью — подсказываем выбрать заново
    const old = !m.we && !isV && / \(Wallpaper Engine\)$/.test(m.name || '');
    const kind = m.we ? (m.we.type === 'scene' ? 'Wallpaper Engine · сцена' : 'Wallpaper Engine · веб') : old ? 'превью из старой версии — выбери обои заново, чтобы они ожили' : isV ? 'видео' : 'изображение';
    FZ.setHTML(box, `<div class="mp-thumb"></div><div><b></b><small>${kind} · ${(bytes / 1048576).toFixed(1)} МБ</small></div><button type="button" class="ghost" id="delMedia">Удалить</button>`);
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
  FZ.setHTML($('#colors'), COLOR_KEYS.map(
    ([k, n]) => `<label class="color"><input type="color" data-color="${k}"><span>${n}</span><code></code></label>`
  ).join(''));
  $('#colors').addEventListener('input', (e) => {
    const k = e.target.dataset.color;
    if (!k) return;
    S.theme[k] = e.target.value;
    applyVars();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => save({ theme: { [k]: e.target.value }, themeMode: 'manual' }), 200);
  });
  FZ.setHTML($('#themePresets'), Object.entries(FZ.PRESET_THEMES)
    .map(([id, t]) => `<button type="button" data-theme="${id}" style="--a:${t.accent};--b:${t.accent2};--c:${t.bg}"><i></i>${id}</button>`)
    .join(''));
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
    FZ.setHTML($('#lvlStyles'), FZ.LEVEL_STYLES.map((st) => {
      const icons = Array.from({ length: 10 }, (_, i) =>
        FZ.levelSvg(i + 1, st.id === 'custom' ? 'ring' : st.id, 30, st.id === 'custom' ? custom : null)
      ).join('');
      return `<button type="button" class="lvl-style ${S.levelStyle === st.id ? 'active' : ''}" data-style="${st.id}"><b>${st.name}${st.theme ? ' <span class="badge">🎨 от темы</span>' : ''}</b><div>${icons}</div></button>`;
    }).join(''));
    $('#customLvlPane').style.display = S.levelStyle === 'custom' ? '' : 'none';
    FZ.setHTML($('#lvlCustom'), Array.from({ length: 10 }, (_, i) => {
      const l = i + 1;
      return `<label class="lvl-slot">${FZ.levelSvg(l, 'ring', 40, custom)}<input type="file" accept="image/*" data-lvl="${l}"><span>${l}</span>${custom[l] ? `<button type="button" data-del="${l}">×</button>` : ''}</label>`;
    }).join(''));
    const tp = $('#tpLvl');
    if (tp) FZ.setHTML(tp, FZ.levelSvg(8, S.levelStyle, 22, S.levelStyle === 'custom' ? custom : null));
    renderExtLevels(custom);
  }
  /* превью шкалы 10–20 с порогами Elo под выбранный шаг */
  function renderExtLevels(custom) {
    const box = $('#extLvls');
    if (!box) return;
    FZ.S = S; // FZ.band() читает шаг из настроек
    const style = S.levelStyle === 'custom' ? 'ring' : S.levelStyle;
    box.classList.toggle('off', S.extLevels === false);
    FZ.setHTML(box, Array.from({ length: 11 }, (_, i) => {
      const l = 10 + i;
      const [, min, max] = FZ.band(l);
      return `<div>${FZ.levelSvg(l, style, 36, S.levelStyle === 'custom' ? custom : null)}<b>${l}</b><span>${min}${max === Infinity ? '+' : '–' + max}</span></div>`;
    }).join(''));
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
    FZ.setHTML($('#vetoList'), vetoOrder()
      .map((id, i) => `<li draggable="true" data-id="${id}"><span class="grip">⋮⋮</span><b>${i + 1}.</b> ${FZ.esc(FZ.mapName(id))}
        <span class="arrows"><button type="button" data-mv="-1">▲</button><button type="button" data-mv="1">▼</button></span></li>`)
      .join(''));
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
    FZ.setHTML(who, S.myNickname ? `<i></i>${FZ.esc(S.myNickname)}` : '<i class="off"></i>открой faceit.com');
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
    FZ.setHTML($('#swatches'), (S.themeSwatches || []).length
      ? S.themeSwatches.map((c) => `<button type="button" data-sw="${c}" style="background:${c}" title="${c}"></button>`).join('')
      : '<span class="hint">Загрузи фон или картинку — тут появятся её цвета</span>');
    renderLevels((await FZ.getMedia('lvl')) || {});
    renderVeto();
    renderMediaPrev();
    renderPreviewBg();
  }
  render();
})();

/* ---------- черновик: Spotify ----------
   Один redirect для всех браузеров и людей: http://127.0.0.1:43821/elovate (Spotify разрешает loopback).
   Вход идёт в обычной вкладке; как только она уходит на этот адрес — забираем code и закрываем её.
   Работает и в Opera, где нет identity API. */
(() => {
  const FZ = globalThis.FZ, ext = FZ.ext;
  const REDIRECT = 'http://127.0.0.1:43821/elovate';
  const SCOPES = 'user-read-playback-state user-modify-playback-state user-read-currently-playing';
  const $ = (s) => document.querySelector(s);
  const login = $('#spLogin'), logout = $('#spLogout'), status = $('#spStatus');
  if (!login) return;
  const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  $('#spRedirect').textContent = REDIRECT;
  const why = (e) => /not registered|user may not be registered/i.test(e) ? 'Spotify не пускает этот аккаунт — добавь его email в Dashboard → User Management'
    : /redirect/i.test(e) ? 'в Dashboard нет Redirect URI ' + REDIRECT : e;
  const refresh = async () => {
    const { spotifyAuth } = await ext.storage.local.get('spotifyAuth');
    login.hidden = !!spotifyAuth; logout.hidden = !spotifyAuth;
    if (!spotifyAuth) { status.textContent = 'не подключён'; return; }
    status.textContent = 'подключён, проверяю доступ…';
    const r = await ext.runtime.sendMessage({ type: 'sp:now' }).catch((e) => ({ error: String(e) }));
    status.textContent = r && r.error ? 'подключён, но: ' + why(r.error) : r && r.data && r.data.item ? 'подключён · сейчас: ' + r.data.item.name : 'подключён · сейчас ничего не играет';
  };
  function waitRedirect(tabId) {
    return new Promise((res, rej) => {
      const done = () => { ext.tabs.onUpdated.removeListener(upd); ext.tabs.onRemoved.removeListener(rem); clearTimeout(t); };
      const upd = (id, info, tab) => {
        const u = info.url || (tab && tab.url) || '';
        if (id === tabId && u.startsWith(REDIRECT)) { done(); ext.tabs.remove(id).catch(() => {}); res(u); }
      };
      const rem = (id) => { if (id === tabId) { done(); rej(new Error('окно входа закрыто')); } };
      const t = setTimeout(() => { done(); rej(new Error('не дождался входа')); }, 10 * 60e3);
      ext.tabs.onUpdated.addListener(upd);
      ext.tabs.onRemoved.addListener(rem);
    });
  }
  login.onclick = async () => {
    login.disabled = true; status.textContent = 'жду вход в Spotify (вкладка откроется рядом)…';
    try {
      const S = await FZ.getSettings();
      const cid = (S.spotifyClientId || '').trim();
      if (!cid) throw new Error('нет Client ID');
      const verifier = b64url(crypto.getRandomValues(new Uint8Array(64)));
      const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
      const url = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: cid, response_type: 'code', redirect_uri: REDIRECT, code_challenge_method: 'S256', code_challenge: challenge, scope: SCOPES, show_dialog: 'true' });
      const tab = await ext.tabs.create({ url, active: true });
      const back = new URL(await waitRedirect(tab.id));
      const code = back.searchParams.get('code');
      if (!code) throw new Error(back.searchParams.get('error') || 'вход отменён');
      const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, client_id: cid, code_verifier: verifier }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error_description || j.error || 'HTTP ' + r.status);
      await ext.storage.local.set({ spotifyAuth: { access: j.access_token, refresh: j.refresh_token, exp: Date.now() + ((j.expires_in || 3600) - 60) * 1000, cid } });
      refresh();
    } catch (e) {
      status.textContent = 'ошибка: ' + why(String((e && e.message) || e));
    } finally { login.disabled = false; }
  };
  logout.onclick = () => ext.runtime.sendMessage({ type: 'sp:logout' }).then(refresh);
  refresh();
})();

/* ---------- Свойства текущих обоев Wallpaper Engine (часы, дата, слайдеры…) ----------
   Значения храним в настройках weUser[название обоев] — сами обои (большие файлы) не перезаписываем. */
(() => {
  const FZ = globalThis.FZ;
  const box = document.getElementById('weProps');
  if (!box) return;
  const body = document.getElementById('wePropsBody'), hint = document.getElementById('wePropsHint'), clean = document.getElementById('weClean');
  const SKIP = /^(schemecolor|scheme_color)$/i; // цвет схемы WE для его меню — к картинке отношения не имеет
  // подпись в WE — это HTML: цвета, <br>, а часто просто картинка-заголовок с диска автора (file:///C:/…).
  // Картинку показать не можем — тогда «Без подписи», а не мусор из ключа (WE лепит его из того же HTML)
  const label = (k, p) => {
    const raw = String((p && p.text) || '');
    let t = raw.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[●◉•○◎]/g, '').replace(/\s+/g, ' ').trim();
    if (/^ui_browse_properties/i.test(t)) t = '';
    if (!t) t = /<img/i.test(raw) || k.length > 24 ? '' : k.replace(/[_-]+/g, ' ');
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
  };
  const kind = (p) => {
    const t = String(p.type || '').toLowerCase();
    if (t) return t;
    if (p.text !== undefined && (p.value === '' || p.value == null)) return 'label'; // текст автора («поставь лайк», картинки) — не настройка
    if (typeof p.value === 'boolean' || /^(true|false)$/i.test(String(p.value))) return 'bool';
    if (typeof p.value === 'number') return 'slider';
    if (typeof p.value === 'string' && /^\s*[\d.]+\s+[\d.]+\s+[\d.]+\s*$/.test(p.value)) return 'color';
    return 'textinput';
  };
  const isOn = (v) => v === true || v === 1 || /^(true|1)$/i.test(String(v));
  /* Условия показа из WE: «newproperty3.value», «hidemarketingwords.value==false», «a.value && b.value == 2».
     Свой маленький разборщик — eval на странице расширения запрещён, да и не нужен. */
  function cond(expr, get) {
    const src = String(expr || '').trim();
    if (!src) return true;
    const toks = src.match(/\s*(===|!==|==|!=|<=|>=|&&|\|\||[!<>()]|'[^']*'|"[^"]*"|-?\d+(?:\.\d+)?|[A-Za-z_]\w*(?:\.value)?)/g);
    if (!toks || toks.join('').replace(/\s+/g, '') !== src.replace(/\s+/g, '')) return true; // не разобрали — лучше показать
    let i = 0;
    const peek = () => (toks[i] || '').trim(), next = () => (toks[i++] || '').trim();
    const atom = () => {
      const t = next();
      if (t === '(') { const v = or(); next(); return v; }
      if (t === '!') return !truthy(atom());
      if (/^['"]/.test(t)) return t.slice(1, -1);
      if (/^-?\d/.test(t)) return +t;
      if (t === 'true') return true;
      if (t === 'false') return false;
      const v = get(t.replace(/\.value$/, ''));
      return /^(true|false)$/i.test(String(v)) ? /^true$/i.test(String(v)) : v;
    };
    const truthy = (v) => (typeof v === 'string' ? v !== '' && v !== '0' : !!v);
    const eq = (a, b) => (typeof a === 'boolean' || typeof b === 'boolean' ? truthy(a) === truthy(b) : String(a) === String(b));
    const cmp = () => {
      let a = atom();
      while (/^(===|!==|==|!=|<=|>=|<|>)$/.test(peek())) {
        const op = next(), b = atom();
        a = op === '==' || op === '===' ? eq(a, b) : op === '!=' || op === '!==' ? !eq(a, b) : op === '<' ? +a < +b : op === '>' ? +a > +b : op === '<=' ? +a <= +b : +a >= +b;
      }
      return a;
    };
    const and = () => { let a = cmp(); while (peek() === '&&') { next(); const b = cmp(); a = truthy(a) && truthy(b); } return a; };
    const or = () => { let a = and(); while (peek() === '||') { next(); const b = and(); a = truthy(a) || truthy(b); } return a; };
    try { return truthy(or()); } catch (e) { return true; }
  }
  const toHex = (v) => '#' + String(v).trim().split(/\s+/).slice(0, 3).map((x) => Math.round(Math.max(0, Math.min(1, +x > 1 ? +x / 255 : +x)) * 255).toString(16).padStart(2, '0')).join('');
  const fromHex = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(4)).join(' ');
  let title = '', props = null;

  async function save(patch) {
    const S = await FZ.getSettings();
    const all = Object.assign({}, S.weUser || {});
    all[title] = Object.assign({}, all[title] || {}, patch);
    await FZ.saveSettings({ weUser: all });
  }
  async function render() {
    const m = await FZ.getMedia('bg').catch(() => null);
    const we = m && m.we;
    if (!we || we.type !== 'scene') { box.hidden = true; return; }
    const S = await FZ.getSettings();
    title = we.title || 'Обои';
    props = we.props || {};
    const mine = (S.weUser && S.weUser[title]) || {};
    box.hidden = false;
    document.getElementById('wePropsTitle').textContent = `Настройки обоев · ${title}`;
    clean.checked = !!mine.__clean;
    const ord = (k) => { const o = Number(props[k].order); return Number.isFinite(o) ? o : 999; };
    const keys = Object.keys(props).filter((k) => !SKIP.test(k)).sort((a, b) => ord(a) - ord(b));
    const cur = (k) => (k in mine ? mine[k] : props[k] ? props[k].value : undefined);
    const rows = [];
    let blank = 0, group = null;
    for (const k of keys) {
      const p = props[k], t = kind(p), v = cur(k), id = 'wp-' + k.replace(/\W/g, '_');
      if (!cond(p.condition, cur)) continue; // WE прячет пункт по условию — и мы тоже
      if (t === 'label') continue;
      if (t === 'group' || t === 'text') { group = label(k, p) ? `<div class="we-props-h">${FZ.esc(label(k, p))}</div>` : null; continue; }
      if (group) { rows.push(group); group = null; } // заголовок — только если под ним что-то есть
      if (!label(k, p)) p.text = `Без подписи ${++blank}`;
      if (t === 'bool') rows.push(`<label class="set"><div><b>${FZ.esc(label(k, p))}</b></div><input type="checkbox" class="tg" data-wp="${FZ.esc(k)}" id="${id}" ${isOn(v) ? 'checked' : ''}></label>`);
      else if (t === 'slider') {
        const min = +(p.min ?? 0), max = +(p.max ?? (Math.abs(+p.value) > 1 ? Math.max(100, +p.value * 2) : 1)), step = +(p.step ?? (max - min > 10 ? 1 : 0.01));
        rows.push(`<div class="set"><div><b>${FZ.esc(label(k, p))}</b><small><output id="${id}-o">${v}</output></small></div><input type="range" data-wp="${FZ.esc(k)}" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}" style="width:240px"></div>`);
      } else if (t === 'combo' && Array.isArray(p.options)) {
        rows.push(`<div class="set"><div><b>${FZ.esc(label(k, p))}</b></div><select data-wp="${FZ.esc(k)}" id="${id}">${p.options.map((o) => `<option value="${FZ.esc(String(o.value))}" ${String(o.value) === String(v) ? 'selected' : ''}>${FZ.esc(String(o.label ?? o.value).replace(/<[^>]*>/g, ''))}</option>`).join('')}</select></div>`);
      } else if (t === 'color') rows.push(`<div class="set"><div><b>${FZ.esc(label(k, p))}</b></div><input type="color" data-wp="${FZ.esc(k)}" id="${id}" value="${toHex(v)}"></div>`);
      else if (t === 'textinput' && label(k, p) && !/^Без подписи/.test(label(k, p))) rows.push(`<div class="set"><div><b>${FZ.esc(label(k, p))}</b></div><input type="text" data-wp="${FZ.esc(k)}" id="${id}" value="${FZ.esc(String(v ?? ''))}" style="width:220px"></div>`);
    }
    FZ.setHTML(body, rows.join(''));
    const old = Object.values(props).some((p) => p.type === undefined && p.text === undefined);
    hint.textContent = !keys.length ? 'У этих обоев нет своих настроек — остаётся «Чистый вид».'
      : old ? 'Подписи неполные: обои импортированы старой версией. Выбери их в списке ещё раз — появятся родные названия.' : 'Меняется сразу на открытых вкладках FACEIT.';
  }
  body.addEventListener('change', (e) => {
    const el = e.target.closest('[data-wp]');
    if (!el) return;
    const k = el.dataset.wp, t = kind(props[k]);
    const v = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.type === 'color' ? fromHex(el.value) : el.value;
    save({ [k]: t === 'combo' && typeof props[k].value === 'number' ? +v : v }).then(render); // условия других пунктов могли поменяться
  });
  body.addEventListener('input', (e) => { if (e.target.type === 'range') { const o = document.getElementById(e.target.id + '-o'); if (o) o.textContent = e.target.value; } });
  clean.addEventListener('change', () => save({ __clean: clean.checked }));
  FZ.ext.storage.onChanged.addListener((ch, area) => { if (area === 'local' && Object.keys(ch).some((k) => k.startsWith('media'))) render(); });
  render();
})();
