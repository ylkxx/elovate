/* Elovate — уровни выше 10 на страницах FACEIT.
   1) В шапке «Играть» у 10+ уровня FACEIT не рисует полоску — рисуем свою: от начала
      текущего (расширенного) уровня до следующего, с подписью «+N до 11».
   2) Иконки уровня рядом с Elo ≥ начала 11-го уровня заменяем на иконки 11–20
      (оригинал прячем, рядом ставим свою — разметку React не ломаем). */
(() => {
  const FZ = globalThis.FZ;
  if (!FZ || FZ.xlevelsLoaded) return;
  FZ.xlevelsLoaded = true;
  const ext = FZ.ext;
  let S = null;

  const fmt = (n) => (n === Infinity ? '∞' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '));
  const parseElo = (t) => {
    const d = String(t || '').replace(/[\s   ,.]/g, '');
    return /^\d{3,5}$/.test(d) ? +d : 0;
  };
  const on = () => !!(S && S.extLevels !== false);

  /* ---------- 1. Полоска в шапке ---------- */
  function headerBar() {
    const widget = document.querySelector('[class*="Header__ComponentContainer"] [class*="widgetContainer"]');
    let bar = document.querySelector('.fz-xp');
    if (!widget) { if (bar) bar.remove(); return; }
    const eloEl = widget.querySelector('[class*="eloValueRow"] [class*="_elo"]');
    const elo = eloEl ? parseElo(eloEl.textContent) : 0;
    const native = widget.querySelector('[class*="progressSection"]');
    if (!on() || elo <= 2000 || (native && !native.closest('.fz-root'))) { if (bar) bar.remove(); return; }
    const host = widget.querySelector('[class*="rightContainer"]') || widget;
    const lvl = FZ.levelFromElo(elo);
    const band = FZ.band(lvl);
    const next = FZ.nextLevel(elo);
    const pct = band[2] === Infinity ? 100 : Math.max(2, Math.min(100, ((elo - band[1]) / (band[2] - band[1] + 1)) * 100));
    const c1 = FZ.levelColor(lvl), c2 = FZ.levelColor(next ? next.level : lvl);
    const key = `${elo}|${lvl}|${FZ.extStep()}`;
    if (bar && bar.parentElement === host && bar.dataset.key === key) return;
    if (!bar) {
      bar = document.createElement('div');
      bar.className = 'fz-root fz-xp';
    }
    bar.dataset.key = key;
    FZ.setHTML(bar, `<div class="fz-xp-track"><i style="width:${pct.toFixed(1)}%;background:linear-gradient(90deg, ${c1}, ${c2})"></i></div>
      <div class="fz-xp-labels"><span>${fmt(band[1])}</span><span class="fz-xp-mid">${next ? `+${fmt(next.need)} до ${next.level}` : 'Максимальный уровень'}</span><span>${fmt(band[2])}</span></div>`);
    if (bar.parentElement !== host) host.appendChild(bar);
  }

  /* ---------- 2. Иконки 11–20 ---------- */
  const ICON_SEL = 'svg[data-level], svg[class*="SkillIcon"]';
  // ширина блока без наших вставок (чип «+N до 15» в профиле расширяет блок — иначе иконка мигала и откатывалась на 10)
  function ownWidth(box) {
    let w = box.getBoundingClientRect().width;
    for (const c of box.children) if (c.classList.contains('fz-root')) w -= c.getBoundingClientRect().width;
    return w;
  }
  function iconElo(svg) {
    // шапка «Играть»: Elo в соседней строке виджета
    const widget = svg.closest('[class*="widgetContainer"]');
    if (widget) {
      const e = widget.querySelector('[class*="eloValueRow"] [class*="_elo"]');
      return e ? parseElo(e.textContent) : 0;
    }
    // плашка «иконка + Elo» (карточка сезона в профиле, группы, лобби, матчрум): ищем число рядом, в маленьком блоке
    let box = svg.parentElement;
    for (let i = 0; i < 3 && box; i++, box = box.parentElement) {
      if (box.closest('.fz-root')) return 0;
      if (ownWidth(box) > 240) break;
      const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = w.nextNode())) {
        if (svg.contains(n) || (n.parentElement && n.parentElement.closest('.fz-root'))) continue;
        const v = parseElo(n.nodeValue.trim());
        if (v > 100) return v;
      }
    }
    return 0;
  }
  // уровень, который FACEIT сам показывает на иконке (data-level или цифра внутри)
  function nativeLevel(svg) {
    const dl = svg.getAttribute('data-level');
    if (dl) return +dl || 0;
    const t = svg.querySelector('text');
    return t ? +t.textContent.trim() || 0 : 0;
  }
  function unswap(svg) {
    svg.classList.remove('fz-xl-hide');
    const s = svg.previousElementSibling;
    if (s && s.classList.contains('fz-xl')) s.remove();
  }
  function swapIcons() {
    for (const svg of document.querySelectorAll(ICON_SEL)) {
      if (svg.closest('.fz-root')) continue;
      let elo = on() ? iconElo(svg) : 0;
      // Elo на время пропал из вёрстки (перерисовка, сдвиг блока), а иконка всё та же «10» — держим прошлый уровень
      if (!elo && on() && svg.__fzElo && nativeLevel(svg) === 10) elo = svg.__fzElo;
      svg.__fzElo = elo > 2000 ? elo : 0;
      const lvl = elo > 2000 ? FZ.levelFromElo(elo) : 0;
      if (lvl <= 10) { if (svg.classList.contains('fz-xl-hide')) unswap(svg); continue; }
      let span = svg.previousElementSibling;
      if (!span || !span.classList.contains('fz-xl')) {
        const r = svg.getBoundingClientRect();
        const size = Math.round(r.width) || +svg.getAttribute('width') || 24;
        span = document.createElement('span');
        span.className = 'fz-root fz-xl';
        span.dataset.size = size;
        // в сетке шапки иконка стоит в своей области — новая должна встать туда же
        const area = getComputedStyle(svg).gridArea;
        if (area && area !== 'auto' && area !== 'auto / auto / auto / auto') span.style.gridArea = area;
        svg.parentElement.insertBefore(span, svg);
      }
      if (span.dataset.lvl !== String(lvl)) {
        const size = +span.dataset.size || 24;
        span.dataset.lvl = lvl;
        // в шапке размер задаёт CSS (он меняется с режимом Zero), в остальных местах — как у оригинала
        if (!span.parentElement.matches('[class*="widgetContainer"], [class*="widgetContainer"] > [class*="_iconHolder"]')) span.style.width = span.style.height = size + 'px';
        FZ.setHTML(span, FZ.lvl(lvl, size));
        span.title = `Уровень ${lvl} (Elovate) · ${elo} Elo`;
      }
      svg.classList.add('fz-xl-hide');
    }
    // если FACEIT убрал оригинал — убираем и нашу копию
    for (const span of document.querySelectorAll('.fz-xl')) {
      const n = span.nextElementSibling;
      if (!n || !n.matches(ICON_SEL)) span.remove();
    }
  }

  let queued = false;
  function tick() {
    queued = false;
    try { headerBar(); } catch (e) { /* noop */ }
    try { swapIcons(); } catch (e) { /* noop */ }
  }
  const schedule = () => { if (!queued) { queued = true; setTimeout(() => requestAnimationFrame(tick), 120); } };
  const mo = new MutationObserver((muts) => {
    // свои вставки не считаем
    for (const m of muts) {
      const t = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (t && !t.closest('.fz-root')) return schedule();
    }
  });

  async function load() {
    S = await FZ.getSettings();
    if (!FZ.S) FZ.S = S; // extOn()/extStep() читают FZ.S
    schedule();
  }
  load().then(() => {
    const start = () => { FZ.observeBody(mo, { childList: true, subtree: true, characterData: true }); schedule(); };
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start, { once: true });
  });
  ext.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.settings) load().then(() => {
      // перерисовать все наши иконки под новый шаг/стиль
      document.querySelectorAll('.fz-xl').forEach((s) => (s.dataset.lvl = ''));
      document.querySelectorAll('.fz-xp').forEach((b) => (b.dataset.key = ''));
      schedule();
    });
  });
})();
