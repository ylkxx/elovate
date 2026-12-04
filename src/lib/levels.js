/* Elovate — иконки уровней и бренд-марка */
(() => {
  const FZ = globalThis.FZ;

  // 11–20 — расширенные уровни Elovate: дальше по спектру от красного 10-го к золоту 20-го
  const EXT_COLORS = ['#ff2d6f', '#ff3db8', '#d946ef', '#a855f7', '#7c5cff', '#3b82f6', '#06b6d4', '#10e0b0', '#ffd23f', '#fff1b8'];
  FZ.levelColor = (l) => (l <= 1 ? '#e6e6e6' : l <= 3 ? '#1ce400' : l <= 7 ? '#ffc800' : l <= 9 ? '#ff6309' : l === 10 ? '#fe1f00' : EXT_COLORS[Math.min(10, l - 10) - 1]);
  // цвет цифры поверх заливки уровнем: тёмный для светлых цветов (1, 20)
  const ink = (c) => (FZ.lum(FZ.hexToRgb(c)) > 0.62 ? '#1b1b1f' : '#fff');
  // theme: true — стиль берёт цвета из текущей темы (меняется вместе с фоном/темой)
  FZ.LEVEL_STYLES = [
    { id: 'ring', name: 'Кольцо прогресса' },
    { id: 'neon', name: 'Неон' },
    { id: 'hex', name: 'Гекс' },
    { id: 'shard', name: 'Кристалл' },
    { id: 'shield', name: 'Щит' },
    { id: 'orbit', name: 'Орбита' },
    { id: 'pixel', name: 'Пиксель 8-bit' },
    { id: 'minimal', name: 'Минимал' },
    { id: 'theme-ring', name: 'Кольцо темы', theme: true },
    { id: 'theme-seg', name: 'Сегменты темы', theme: true },
    { id: 'theme-glass', name: 'Стекло темы', theme: true },
    { id: 'theme-hex', name: 'Гекс темы', theme: true },
    { id: 'custom', name: 'Свои картинки' },
  ];

  let seq = 0;
  const darker = (hex, t) => FZ.rgbToHex(FZ.mix(FZ.hexToRgb(hex), { r: 0, g: 0, b: 0 }, t));
  const lighter = (hex, t) => FZ.rgbToHex(FZ.mix(FZ.hexToRgb(hex), { r: 255, g: 255, b: 255 }, t));
  const theme = () => (FZ.activeTheme && FZ.activeTheme()) || FZ.PRESET_THEMES.faceit;

  /* 8-битные цифры 3×5 */
  const PIX = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
    '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];
  function pixelDigits(str, fill, scale) {
    const w = str.length * 3 * scale + (str.length - 1) * scale;
    let x0 = (32 - w) / 2, out = '';
    const y0 = (32 - 5 * scale) / 2;
    for (const ch of str) {
      const bits = PIX[+ch];
      for (let i = 0; i < 15; i++) {
        if (bits[i] === '1') out += `<rect x="${x0 + (i % 3) * scale}" y="${y0 + Math.floor(i / 3) * scale}" width="${scale}" height="${scale}" fill="${fill}"/>`;
      }
      x0 += 4 * scale;
    }
    return out;
  }

  /* дуга-сегмент кольца от a0 до a1 (градусы, 0 = 12 часов) */
  function arcPath(r, a0, a1) {
    const p = (a) => {
      const rad = ((a - 90) * Math.PI) / 180;
      return `${(16 + r * Math.cos(rad)).toFixed(2)} ${(16 + r * Math.sin(rad)).toFixed(2)}`;
    };
    return `M ${p(a0)} A ${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${p(a1)}`;
  }

  /**
   * @param {number} level 1..20 (11+ — расширенные уровни)
   * @param {string} style
   * @param {number} size px
   * @param {object} custom { [level]: dataURL }
   */
  FZ.levelSvg = (level, style = 'ring', size = 24, custom = null) => {
    level = Math.max(1, Math.min(20, level | 0 || 1));
    if (custom && custom[level]) {
      return `<img class="fz-lvl-img" src="${FZ.esc(custom[level])}" width="${size}" height="${size}" alt="${level}" title="Level ${level}">`;
    }
    const c = FZ.levelColor(level);
    const T = theme();
    const id = 'fzl' + ++seq;
    const fs = level >= 10 ? 11 : 13;
    const text = (fill, extra = '') =>
      `<text x="16" y="16.5" text-anchor="middle" dominant-baseline="central" font-family="Inter,Segoe UI,Arial,sans-serif" font-weight="800" font-size="${fs}" fill="${fill}" ${extra}>${level}</text>`;
    const tgrad = `<linearGradient id="${id}t" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${T.accent}"/><stop offset="1" stop-color="${T.accent2}"/></linearGradient>`;
    let body = '';
    switch (style) {
      case 'neon':
        body = `<defs><filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
          <circle cx="16" cy="16" r="13" fill="#0b0c10"/>
          <circle cx="16" cy="16" r="12" fill="none" stroke="${c}" stroke-width="2" filter="url(#${id})"/>
          ${text(c, `filter="url(#${id})"`)}`;
        break;
      case 'hex':
        body = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${darker(c, 0.45)}"/></linearGradient></defs>
          <polygon points="16,2 28.1,9 28.1,23 16,30 3.9,23 3.9,9" fill="url(#${id})" stroke="rgba(255,255,255,.35)" stroke-width="1"/>
          ${text(ink(c), 'stroke="rgba(0,0,0,.35)" stroke-width=".6"')}`;
        break;
      case 'shard':
        body = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".35" stop-color="${c}"/><stop offset="1" stop-color="${darker(c, 0.55)}"/></linearGradient></defs>
          <polygon points="16,1.5 29.5,16 16,30.5 2.5,16" fill="url(#${id})"/>
          <polygon points="16,1.5 29.5,16 16,16" fill="#fff" opacity=".12"/>
          ${text(ink(c), ink(c) === '#fff' ? 'stroke="rgba(0,0,0,.45)" stroke-width=".7"' : '')}`;
        break;
      case 'shield':
        body = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${lighter(c, 0.15)}"/><stop offset="1" stop-color="${darker(c, 0.5)}"/></linearGradient></defs>
          <path d="M16 1.8 L28 6 V14.6 C28 22.6 22.6 27.8 16 30.2 C9.4 27.8 4 22.6 4 14.6 V6 Z" fill="url(#${id})" stroke="rgba(255,255,255,.4)" stroke-width="1"/>
          <path d="M16 1.8 L28 6 V14.6 C28 15 16 13 4 14.6 V6 Z" fill="#fff" opacity=".13"/>
          ${text(ink(c), 'stroke="rgba(0,0,0,.35)" stroke-width=".6"')}`;
        break;
      case 'orbit': {
        let dots = '';
        for (let i = 0; i < 10; i++) {
          const a = ((i * 36 - 90) * Math.PI) / 180;
          dots += `<circle cx="${(16 + 13 * Math.cos(a)).toFixed(2)}" cy="${(16 + 13 * Math.sin(a)).toFixed(2)}" r="2" fill="${i < level ? c : 'rgba(255,255,255,.16)'}"/>`;
        }
        body = `<circle cx="16" cy="16" r="15.5" fill="#101117"/>${dots}
          <circle cx="16" cy="16" r="8.6" fill="${darker(c, 0.82)}" stroke="${c}" stroke-opacity=".5" stroke-width="1"/>
          ${text(c)}`;
        break;
      }
      case 'pixel':
        body = `<rect x="1" y="1" width="30" height="30" fill="${darker(c, 0.72)}"/>
          <rect x="1" y="1" width="30" height="30" fill="none" stroke="${c}" stroke-width="2"/>
          <rect x="3" y="3" width="4" height="2" fill="#fff" opacity=".35"/>
          ${pixelDigits(String(level), level <= 1 ? '#fff' : c, level >= 10 ? 2.6 : 3)}`;
        return `<svg class="fz-lvl-svg" width="${size}" height="${size}" viewBox="0 0 32 32" shape-rendering="crispEdges" role="img" aria-label="Level ${level}"><title>Level ${level}</title>${body}</svg>`;
      case 'minimal':
        body = `<rect x="2" y="2" width="28" height="28" rx="8" fill="${c}" fill-opacity=".16" stroke="${c}" stroke-width="1.5"/>
          ${text(c)}`;
        break;
      /* ----- стили от темы ----- */
      case 'theme-ring': {
        const r = 12.5, len = 2 * Math.PI * r, part = len * Math.min(1, level / 10);
        body = `<defs>${tgrad}</defs>
          <circle cx="16" cy="16" r="15" fill="${T.surface}"/>
          <circle cx="16" cy="16" r="${r}" fill="none" stroke="rgba(255,255,255,.1)" stroke-width="2.8"/>
          <circle cx="16" cy="16" r="${r}" fill="none" stroke="url(#${id}t)" stroke-width="2.8" stroke-linecap="round"
            stroke-dasharray="${part.toFixed(2)} ${len.toFixed(2)}" transform="rotate(-90 16 16)"/>
          <circle cx="16" cy="16" r="2" fill="${c}" transform="translate(0 9.5)"/>
          ${text(T.text, 'transform="translate(0 -1)"')}`;
        break;
      }
      case 'theme-seg': {
        let segs = '';
        for (let i = 0; i < 10; i++) {
          const col = i < level ? FZ.rgbToHex(FZ.mix(FZ.hexToRgb(T.accent), FZ.hexToRgb(T.accent2), i / 9)) : 'rgba(255,255,255,.13)';
          segs += `<path d="${arcPath(13, i * 36 + 3.5, i * 36 + 32.5)}" fill="none" stroke="${col}" stroke-width="3.2" stroke-linecap="round"/>`;
        }
        body = `<circle cx="16" cy="16" r="15.8" fill="${T.bg}"/>${segs}${text(T.text)}`;
        break;
      }
      case 'theme-glass':
        body = `<defs>
            <radialGradient id="${id}g" cx=".32" cy=".28" r=".95"><stop offset="0" stop-color="${T.accent}" stop-opacity=".75"/><stop offset=".55" stop-color="${T.accent2}" stop-opacity=".35"/><stop offset="1" stop-color="${T.surface}" stop-opacity=".95"/></radialGradient>
          </defs>
          <circle cx="16" cy="16" r="14.6" fill="url(#${id}g)" stroke="${c}" stroke-width="1.6"/>
          <ellipse cx="13" cy="8.5" rx="8" ry="3.6" fill="#fff" opacity=".22"/>
          ${text('#fff', 'stroke="rgba(0,0,0,.3)" stroke-width=".6"')}`;
        break;
      case 'theme-hex':
        body = `<defs>${tgrad}</defs>
          <polygon points="16,2 28.1,9 28.1,23 16,30 3.9,23 3.9,9" fill="url(#${id}t)"/>
          <polygon points="16,4.6 25.9,10.3 25.9,21.7 16,27.4 6.1,21.7 6.1,10.3" fill="${T.bg}" fill-opacity=".55" stroke="${c}" stroke-width="1.2"/>
          ${text('#fff')}`;
        break;
      case 'ring':
      default: {
        const r = 12.5, len = 2 * Math.PI * r, part = len * Math.min(1, level / 10);
        // 11+: кольцо полное, а тонкая внутренняя дуга показывает, сколько пройдено после 10
        const ext = level > 10
          ? `<circle cx="16" cy="16" r="9.6" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="1.4"/>
             <circle cx="16" cy="16" r="9.6" fill="none" stroke="${c}" stroke-opacity=".75" stroke-width="1.4" stroke-linecap="round"
               stroke-dasharray="${(2 * Math.PI * 9.6 * ((level - 10) / 10)).toFixed(2)} ${(2 * Math.PI * 9.6).toFixed(2)}" transform="rotate(-90 16 16)"/>`
          : '';
        body = `<circle cx="16" cy="16" r="15" fill="#121318"/>
          <circle cx="16" cy="16" r="${r}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="2.6"/>
          <circle cx="16" cy="16" r="${r}" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"
            stroke-dasharray="${part.toFixed(2)} ${len.toFixed(2)}" transform="rotate(-90 16 16)"/>
          ${ext}${text(c)}`;
      }
    }
    return `<svg class="fz-lvl-svg" width="${size}" height="${size}" viewBox="0 0 32 32" role="img" aria-label="Level ${level}"><title>Level ${level}</title>${body}</svg>`;
  };

  /* Бренд-марка Elovate: кольцо + шевроны «рост Elo», цвета — из темы, анимация на SMIL */
  FZ.brandSvg = (size = 22, anim = true) => {
    const T = theme();
    const id = 'elv' + ++seq;
    const rot = anim ? '<animateTransform attributeName="transform" type="rotate" from="0 16 16" to="360 16 16" dur="3.2s" repeatCount="indefinite"/>' : '';
    const up = (d, begin) => (anim
      ? `<animateTransform attributeName="transform" type="translate" values="0 4;0 -4" dur="1.6s" begin="${begin}" repeatCount="indefinite"/><animate attributeName="opacity" values="0;1;0" dur="1.6s" begin="${begin}" repeatCount="indefinite"/>`
      : '');
    return `<svg class="fz-brand" width="${size}" height="${size}" viewBox="0 0 32 32" aria-label="Elovate">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${T.accent}"/><stop offset=".55" stop-color="${T.accent2}"/><stop offset="1" stop-color="${T.accent}"/></linearGradient></defs>
      <rect width="32" height="32" rx="8.5" fill="#140c26"/>
      <circle cx="16" cy="16" r="10.6" fill="none" stroke="rgba(255,255,255,.09)" stroke-width="3"/>
      <g><circle cx="16" cy="16" r="10.6" fill="none" stroke="url(#${id})" stroke-width="3" stroke-dasharray="52 15" stroke-linecap="round"/>${rot}</g>
      <g fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
        <g opacity="${anim ? 0 : 1}"><path d="M12 17.4l4-4 4 4"/>${up('', '0s')}</g>
        <g opacity="${anim ? 0 : 0.6}"><path d="M12 21l4-4 4 4"/>${up('', '0.8s')}</g>
      </g></svg>`;
  };
})();
