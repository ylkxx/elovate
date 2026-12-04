/* Elovate — «Чистый фейсит»: убирает лишнее со страницы «Играть», сворачивает левую панель,
   центрует и масштабирует страницу под экран.
   Сама чистка — CSS в styles.css (классы fz-clean-* на <html>, их держит сторож из theme.js);
   здесь — классы, короткие названия типов матча, подсказки у иконок, кнопка панели и автомасштаб. */
(() => {
  const FZ = globalThis.FZ;
  if (!FZ || FZ.cleanLoaded) return;
  FZ.cleanLoaded = true;
  const ext = FZ.ext;
  let S = null;

  const QUEUE_NAMES = {
    'стандартный матч': 'Стандартный',
    'standard match': 'Стандартный',
    'суперматч': 'Супер матч',
    'supermatch': 'Супер матч',
    'super match': 'Супер матч',
    'premium match': 'Премиум',
    'премиум матч': 'Премиум',
  };

  const on = (k) => !!(S && S.cleanFaceit && S[k] !== false);
  const navMini = () => on('cleanNav') && S.navMini !== false;

  function applyClasses() {
    FZ.htmlClass('fz-clean', !!(S && S.cleanFaceit));
    FZ.htmlClass('fz-clean-header', on('cleanHeader'));
    FZ.htmlClass('fz-clean-queues', on('cleanQueues'));
    FZ.htmlClass('fz-clean-ladders', on('cleanLadders'));
    FZ.htmlClass('fz-clean-center', on('cleanCenter'));
    FZ.htmlClass('fz-clean-nav', on('cleanNav'));
    FZ.htmlClass('fz-nav-mini', navMini());
  }

  /* короткие названия типов матча: текст React не трогаем, подменяем через ::after */
  function renameQueues() {
    for (const l of document.querySelectorAll('[class*="QueueSelectorContainer"] [class*="styles__Row"] > label')) {
      const t = l.textContent.trim();
      const name = QUEUE_NAMES[t.toLowerCase()] || t;
      if (l.dataset.fzName !== name) l.dataset.fzName = name;
    }
  }

  /* подсказки у иконок в свёрнутой панели */
  function navTitles() {
    for (const t of document.querySelectorAll('[class*="styles__MainNavWrapper"] [class*="NavControlText"]')) {
      const host = t.closest('a, button');
      const name = t.textContent.trim();
      if (host && name && host.getAttribute('title') !== name) host.setAttribute('title', name);
    }
  }

  /* кнопка ‹ › у логотипа */
  function navToggle() {
    const nav = document.querySelector('[class*="styles__MainNavWrapper"]');
    let btn = document.getElementById('fz-nav-toggle');
    if (!on('cleanNav') || !nav) { if (btn) btn.remove(); return; }
    if (btn && btn.parentElement === nav) { syncBtn(btn); return; }
    if (btn) btn.remove();
    btn = document.createElement('button');
    btn.id = 'fz-nav-toggle';
    btn.type = 'button';
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const mini = !FZ.hasHtmlClass('fz-nav-mini');
      FZ.htmlClass('fz-nav-mini', mini); // сразу, не дожидаясь хранилища
      syncBtn(btn);
      S = await FZ.saveSettings({ navMini: mini });
    });
    nav.appendChild(btn);
    syncBtn(btn);
  }
  function syncBtn(btn) {
    const label = FZ.hasHtmlClass('fz-nav-mini') ? 'Развернуть панель' : 'Свернуть панель';
    if (btn.title !== label) { btn.title = label; btn.setAttribute('aria-label', label); }
  }

  /* ---------- Автомасштаб страницы «Играть» ----------
     Содержимое центруется по вертикали (CSS), а здесь подбирается zoom, чтобы оно заняло экран:
     не больше ZMAX и с полями по краям. Небольшие колебания игнорируем, чтобы не дёргалось. */
  const ZMAX = 1.4;
  let fitHolder = null;
  const ro = new ResizeObserver(() => scheduleFit());
  function holder() { return document.querySelector('[class*="Matchmaking__BackgroundHolder"]'); }
  function unfit() {
    if (fitHolder) { fitHolder.style.removeProperty('zoom'); ro.disconnect(); fitHolder = null; }
  }
  function fit() {
    const bh = holder();
    if (!on('cleanCenter') || !bh) { unfit(); return; }
    const box = bh.parentElement; // прокручиваемая область FACEIT
    const grid = bh.querySelector(':scope > [class*="LayoutGrid"]');
    const play = bh.querySelector('[class*="Matchmaking__PlayHolder"]');
    if (!box || !grid || !play) return;
    if (fitHolder !== bh) {
      unfit();
      fitHolder = bh;
      ro.observe(box);
      ro.observe(grid);
    }
    const cur = parseFloat(bh.style.zoom) || 1;
    let natH = 0; // высота всего, что в потоке: плашка очереди + сетка
    for (const c of bh.children) {
      const p = getComputedStyle(c).position;
      if (p !== 'absolute' && p !== 'fixed') natH += c.getBoundingClientRect().height;
    }
    natH /= cur;
    const natW = play.getBoundingClientRect().width / cur;
    const W = box.clientWidth, H = box.clientHeight;
    if (!natH || !natW || !W || !H) return;
    let z = Math.min(ZMAX, (H * 0.94) / natH, (W * 0.9) / natW);
    z = Math.max(1, Math.round(z * 100) / 100);
    const overflow = natH * cur > H || natW * cur > W;
    if (Math.abs(z - cur) >= 0.03 || (overflow && z < cur)) {
      if (z === 1) bh.style.removeProperty('zoom');
      else bh.style.setProperty('zoom', String(z));
    }
  }
  let fitQueued = false;
  function scheduleFit() {
    if (fitQueued) return;
    fitQueued = true;
    requestAnimationFrame(() => { fitQueued = false; fit(); });
  }

  let queued = false;
  function tick() {
    queued = false;
    if (S && S.cleanFaceit) {
      if (on('cleanQueues')) renameQueues();
      if (on('cleanNav')) navTitles();
    }
    navToggle();
    fit();
  }
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(tick); } };

  const mo = new MutationObserver(schedule);
  window.addEventListener('resize', scheduleFit);

  async function load() {
    S = await FZ.getSettings();
    applyClasses();
    schedule();
  }

  load().then(() => {
    const start = () => { FZ.observeBody(mo, { childList: true, subtree: true }); schedule(); };
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start, { once: true });
  });
  FZ.bus.addEventListener('body', schedule);

  ext.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.settings) load();
  });
})();
