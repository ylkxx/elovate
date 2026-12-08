/* Elovate — общие утилиты (background, content, options, popup) */
(() => {
  const FZ = (globalThis.FZ = globalThis.FZ || {});
  const ext = globalThis.browser || globalThis.chrome;
  FZ.ext = ext;

  /* ---------- Карты ---------- */
  FZ.MAPS = [
    { id: 'de_mirage', name: 'Mirage' },
    { id: 'de_inferno', name: 'Inferno' },
    { id: 'de_nuke', name: 'Nuke' },
    { id: 'de_ancient', name: 'Ancient' },
    { id: 'de_anubis', name: 'Anubis' },
    { id: 'de_dust2', name: 'Dust2', alt: ['dust ii', 'dust 2', 'dust2'] },
    { id: 'de_train', name: 'Train' },
    { id: 'de_overpass', name: 'Overpass' },
    { id: 'de_vertigo', name: 'Vertigo' },
  ];
  FZ.mapName = (id) => (FZ.MAPS.find((m) => m.id === id) || {}).name || String(id || '').replace(/^de_/, '');
  FZ.normMap = (s) => {
    const t = String(s || '').toLowerCase().trim().replace(/^de_/, '');
    if (!t) return null;
    for (const m of FZ.MAPS) {
      const n = m.name.toLowerCase();
      if (t === n || t === m.id || (m.alt && m.alt.includes(t))) return m.id;
    }
    return null;
  };

  /* ---------- Уровни (CS2, актуальная сетка FACEIT) ---------- */
  FZ.LEVELS = [
    [1, 100, 500], [2, 501, 750], [3, 751, 900], [4, 901, 1050], [5, 1051, 1200],
    [6, 1201, 1350], [7, 1351, 1530], [8, 1531, 1750], [9, 1751, 2000], [10, 2001, Infinity],
  ];
  /* ---------- Уровни выше 10 ----------
     FACEIT заканчивается на 10 (2001+). Elovate по желанию продолжает шкалу: 10 — первые
     extStep Elo после 2001, дальше 11, 12 … до 20 (по умолчанию шаг 200 → 20 уровень с 4001 Elo). */
  FZ.EXT_MAX = 20;
  FZ.extOn = () => (FZ.S ? FZ.S.extLevels !== false : true);
  FZ.extStep = () => Math.max(50, +(FZ.S && FZ.S.extStep) || 200);
  FZ.maxLevel = () => (FZ.extOn() ? FZ.EXT_MAX : 10);
  /* [уровень, от, до] для любого уровня с учётом настройки */
  FZ.band = (l) => {
    l = Math.max(1, l | 0);
    if (l < 10) return FZ.LEVELS[l - 1];
    if (!FZ.extOn()) return FZ.LEVELS[9];
    const st = FZ.extStep();
    const min = 2001 + (Math.min(l, FZ.EXT_MAX) - 10) * st;
    return [l, min, l >= FZ.EXT_MAX ? Infinity : min + st - 1];
  };
  FZ.levelFromElo = (elo) => {
    for (const [l, , max] of FZ.LEVELS) {
      if (l === 10) break;
      if (elo <= max) return l;
    }
    if (!FZ.extOn()) return 10;
    return Math.min(FZ.EXT_MAX, 10 + Math.floor((elo - 2001) / FZ.extStep()));
  };
  /* уровень для показа: родной уровень FACEIT, а для 2001+ Elo — расширенный */
  FZ.dispLevel = (level, elo) => (elo > 2000 ? FZ.levelFromElo(elo) : level);
  FZ.nextLevel = (elo) => {
    const l = FZ.levelFromElo(elo);
    if (l >= FZ.maxLevel()) return null;
    return { level: l + 1, need: FZ.band(l + 1)[1] - elo };
  };
  FZ.prevLevel = (elo) => {
    const l = FZ.levelFromElo(elo);
    if (l <= 1) return null;
    return { level: l - 1, buffer: elo - FZ.band(l)[1] + 1 };
  };

  /* Приближённая формула Elo FACEIT: K≈50, при равном среднем Elo ±25 */
  FZ.eloChange = (avgA, avgB) => {
    const p = 1 / (1 + Math.pow(10, (avgB - avgA) / 400));
    return {
      win: Math.min(49, Math.max(1, Math.round(50 * (1 - p)))),
      loss: Math.min(49, Math.max(1, Math.round(50 * p))),
      p,
    };
  };

  /* ---------- Настройки ---------- */
  FZ.PRESET_THEMES = {
    faceit:    { accent: '#ff5500', accent2: '#ffae5c', bg: '#0e0f12', surface: '#17191e', text: '#f2f3f5', muted: '#9aa1ad' },
    aurora:    { accent: '#3ee6b5', accent2: '#8b6cff', bg: '#070b14', surface: '#101827', text: '#eef6ff', muted: '#8fa3bd' },
    sunset:    { accent: '#ff6a3d', accent2: '#ff3d8b', bg: '#120a10', surface: '#1e1219', text: '#fff1ec', muted: '#c39aa3' },
    particles: { accent: '#4da3ff', accent2: '#7cf0ff', bg: '#060a12', surface: '#0f1622', text: '#eaf2ff', muted: '#8a9bb5' },
    synthwave: { accent: '#ff3df2', accent2: '#2de2ff', bg: '#0b0618', surface: '#160d29', text: '#f8ecff', muted: '#a690c4' },
    matrix:    { accent: '#39ff7a', accent2: '#b6ff3d', bg: '#030805', surface: '#0b140e', text: '#e6ffee', muted: '#7fa58b' },
  };

  FZ.DEFAULTS = {
    apiKey: '',
    myNickname: '',
    nickAuto: false, // ник определён автоматически
    // статистика
    statsEnabled: true,
    statsView: 'inline', // inline (на странице FACEIT) | panel (боковая панель)
    showShared: true,
    recentMatches: 30,
    inlineBadges: true,
    showEloGain: true,
    mrStyle: 'cards', // вид статистики в матчруме: cards — плитки в карточке (по умолчанию), strips — полоски под карточками
    _cardsDefault: 0, // разовый переход на «Карточки» для тех, у кого сохранились «Полоски» по умолчанию
    sortByLevel: true, // матчрум: игроки по уровню, сильнейшие сверху (пати вместе)
    mrCleanHead: true, // шапка матчрума без арта карты
    stratifyBtn: true, // кнопка «Раскидки для этой карты» (Stratify)
    acBadge: true, // античит: кружок со щитком на карточке вместо плашки
    smurfDetector: true,
    drawerOpen: true,
    // профиль
    profileStats: true,
    hideNativeStats: true, // прятать родные «Недавние результаты» и «Недавние матчи» под нашей панелью
    tidyProfile: true, // компактная левая колонка профиля (страна, Steam, игры, активность) без «о себе» и гостевой книги
    historyDepth: 300,
    // фон
    bgEnabled: false,
    bgType: 'preset', // preset | upload | url
    bgPreset: 'aurora',
    bgUrl: '',
    bgDim: 0.45,
    bgBlur: 0,
    surfaceOpacity: 0.84,
    glassBlur: 14, // размытие фона под карточками (стекло) — фокус и контраст
    bgPauseRoom: true, // пауза анимации фона в матчруме
    bgPauseBlur: true, // пауза, когда окно браузера не в фокусе (например, ты в игре)
    weFull: true, // обои Wallpaper Engine (сцены и веб) запускать целиком, а не превью
    weMouse: true, // обои реагируют на мышь (параллакс, интерактив)
    weQuality: 'balance',
    lang: 'auto', // язык интерфейса: auto | ru | uk | en
    weUser: {}, // свои значения свойств обоев WE: { 'название': { ключ: значение, __clean: true } } // нагрузка сцен WE: max / balance / eco / min
    topFade: false, // родной баннер с затемнением сверху на «Играть» (перекрывает свой фон)
    // тема
    opaquePage: true, // непрозрачный фон страницы (против прозрачности Zen)
    themeEnabled: true,
    themeMode: 'auto', // auto (из фона) | manual
    theme: { ...FZ.PRESET_THEMES.faceit },
    themeSwatches: [],
    recolorAccent: true,
    recolorSurfaces: true,
    // иконки уровней
    levelIconsEnabled: false,
    levelStyle: 'ring', // ring | neon | hex | minimal | shard | custom
    levelSignatures: [], // выученные через ПКМ классы иконок уровня
    // автобан
    vetoEnabled: false,
    vetoMode: 'list', // list | smart
    vetoAction: 'suggest', // suggest | auto
    vetoDelay: 3,
    vetoHideDropped: false,
    spotifyEnabled: false,
    spotifyClientId: '47738dd37fd04207802cf96311422108',
    chattersEnabled: true,
    chattersDemo: false,
    chattersPrompt: true,
    chattersStyle: 'walk',
    chattersWhere: 'lobby',
    vetoOrder: ['de_vertigo', 'de_overpass', 'de_train', 'de_anubis', 'de_ancient', 'de_nuke', 'de_inferno', 'de_dust2', 'de_mirage'],
    // доп.
    autoAccept: false,
    autoConnect: false,
    autoConnectDelay: 2,
    partyDetect: true,
    sessionWidget: true,
    matchRecap: true,
    matchNotify: true,
    matchSound: true,
    // «Чистый фейсит»
    cleanFaceit: false,
    cleanHeader: true, // без миссий и сезонной медали, шкала уровня на всю ширину
    cleanQueues: true, // типы матча — короткие кнопки без описаний
    cleanLadders: true, // убрать раздел «Ладдеры»
    cleanCenter: true, // центровать и масштабировать страницу «Играть» под экран
    cleanNav: true, // сворачиваемая левая панель
    searchFx: true, // свой вид «Поиск матча»
    navMini: true, // панель сейчас свёрнута
    zeroFaceit: false, // Faceit Zero: компактная минималистичная страница «Играть»
    // уровни выше 10
    extLevels: true, // продолжать шкалу после 10 уровня (11–20) и показывать полоску Elo у 10+
    extStep: 200, // сколько Elo в одном расширенном уровне
  };

  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  FZ.merge = (base, over) => {
    const out = Array.isArray(base) ? [...base] : { ...base };
    for (const k of Object.keys(over || {})) {
      out[k] = isObj(base[k]) && isObj(over[k]) ? FZ.merge(base[k], over[k]) : over[k];
    }
    return out;
  };
  /* Мастер-выключатель (попап): ключ fzOff лежит отдельно от настроек, сами настройки не трогаем.
     На странице FACEIT при выключенном расширении getSettings не отвечает никогда — ни один модуль
     не стартует. Переключили — вкладка перезагружается и встаёт в нужное состояние. */
  const inPage = /^https?:$/.test(location.protocol);
  FZ.getSettings = async () => {
    const { settings, fzOff } = await ext.storage.local.get(['settings', 'fzOff']);
    if (fzOff && inPage) {
      if (FZ.htmlClass) FZ.htmlClass('fz-opaque', false);
      return new Promise(() => {});
    }
    const s = FZ.merge(FZ.DEFAULTS, settings || {});
    if (!s._cardsDefault) { s.mrStyle = 'cards'; s._cardsDefault = 1; } // единый вид «Карточки» — один раз, дальше как выберешь
    return s;
  };
  if (inPage && ext.storage && ext.storage.onChanged) {
    ext.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.fzOff) location.reload(); });
  }
  FZ.saveSettings = async (patch) => {
    const cur = await FZ.getSettings();
    const next = FZ.merge(cur, patch);
    await ext.storage.local.set({ settings: next });
    return next;
  };
  /* Разметка без innerHTML (так советует AMO): парсим в отдельный документ и переносим узлы.
     <template> не теряет <option>/<tr>; в SVG парсим внутри <svg>, иначе <image> станет <img>. */
  const parser = typeof DOMParser === 'function' ? new DOMParser() : null;
  FZ.frag = (html, svg) => {
    const doc = parser.parseFromString(svg ? `<svg xmlns="http://www.w3.org/2000/svg">${html}</svg>` : `<template>${html}</template>`, 'text/html');
    const src = svg ? doc.body.firstElementChild : doc.querySelector('template').content;
    const f = document.createDocumentFragment();
    while (src.firstChild) f.appendChild(src.firstChild);
    return f;
  };
  FZ.setHTML = (el, html) => {
    if (el) el.replaceChildren(FZ.frag(html == null ? '' : String(html), el.namespaceURI === 'http://www.w3.org/2000/svg'));
  };
  FZ.getMedia = async (key) => (await ext.storage.local.get('media:' + key))['media:' + key] || null;
  FZ.setMedia = (key, val) =>
    val ? ext.storage.local.set({ ['media:' + key]: val }) : ext.storage.local.remove('media:' + key);

  /* ---------- API (через background) ---------- */
  FZ.api = (path, fresh = false) =>
    ext.runtime.sendMessage({ type: 'api', path, fresh }).then((r) => {
      if (!r) throw new Error('NO_RESPONSE');
      if (r.error) {
        const e = new Error(r.error);
        e.status = r.status;
        throw e;
      }
      return r.data;
    });

  /* ---------- Цвета ---------- */
  FZ.hexToRgb = (hex) => {
    let h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  };
  FZ.rgbToHex = ({ r, g, b }) =>
    '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  FZ.parseRgb = (s) => {
    const m = String(s || '').match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+%?))?/);
    if (!m) return null;
    let a = m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
    return { r: +m[1], g: +m[2], b: +m[3], a };
  };
  FZ.rgbToHsl = ({ r, g, b }) => {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h, s, l };
  };
  FZ.hslToRgb = ({ h, s, l }) => {
    h = ((h % 360) + 360) % 360 / 360;
    if (s === 0) return { r: l * 255, g: l * 255, b: l * 255 };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const f = (t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    return { r: f(h + 1 / 3) * 255, g: f(h) * 255, b: f(h - 1 / 3) * 255 };
  };
  FZ.hslHex = (h, s, l) => FZ.rgbToHex(FZ.hslToRgb({ h, s, l }));
  FZ.lum = ({ r, g, b }) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  FZ.mix = (a, b, t) => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t });

  /* ---------- Мелочи ---------- */
  FZ.esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  FZ.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  FZ.num = (v, d = 2) => (v == null || isNaN(v) ? '—' : (+v).toFixed(d));
  FZ.pct = (v) => (v == null || isNaN(v) ? '—' : Math.round(v) + '%');
  FZ.ago = (ts) => {
    if (!ts) return '';
    const d = (Date.now() - ts) / 1000;
    if (d < 3600) return Math.max(1, Math.round(d / 60)) + ' мин назад';
    if (d < 86400) return Math.round(d / 3600) + ' ч назад';
    if (d < 86400 * 30) return Math.round(d / 86400) + ' дн назад';
    return new Date(ts).toLocaleDateString(FZ.getLang ? { en: 'en-GB', uk: 'uk-UA' }[FZ.getLang()] || 'ru-RU' : 'ru-RU');
  };
})();
