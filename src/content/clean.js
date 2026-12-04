/* Elovate — «Чистый фейсит»: убирает лишнее со страницы «Играть» и сворачивает левую панель.
   Сама чистка — CSS в styles.css (классы fz-clean-* на <html>); здесь только классы,
   короткие названия типов матча, подсказки у иконок и кнопка сворачивания панели. */
(() => {
  const FZ = globalThis.FZ;
  if (!FZ || FZ.cleanLoaded) return;
  FZ.cleanLoaded = true;
  const ext = FZ.ext;
  const html = document.documentElement;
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

  const on = (k) => S && S.cleanFaceit && S[k] !== false;

  function applyClasses() {
    html.classList.toggle('fz-clean', !!(S && S.cleanFaceit));
    html.classList.toggle('fz-clean-header', on('cleanHeader'));
    html.classList.toggle('fz-clean-queues', on('cleanQueues'));
    html.classList.toggle('fz-clean-ladders', on('cleanLadders'));
    html.classList.toggle('fz-clean-nav', on('cleanNav'));
    html.classList.toggle('fz-nav-mini', on('cleanNav') && S.navMini !== false);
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
      const mini = !html.classList.contains('fz-nav-mini');
      html.classList.toggle('fz-nav-mini', mini); // сразу, не дожидаясь хранилища
      syncBtn(btn);
      S = await FZ.saveSettings({ navMini: mini });
    });
    nav.appendChild(btn);
    syncBtn(btn);
  }
  function syncBtn(btn) {
    const mini = html.classList.contains('fz-nav-mini');
    const label = mini ? 'Развернуть панель' : 'Свернуть панель';
    if (btn.title !== label) { btn.title = label; btn.setAttribute('aria-label', label); }
  }

  let queued = false;
  function tick() {
    queued = false;
    if (!S || !S.cleanFaceit) { navToggle(); return; }
    if (on('cleanQueues')) renameQueues();
    if (on('cleanNav')) navTitles();
    navToggle();
  }
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(tick); } };

  let mo = null;
  function startObserver() {
    if (mo || !document.body) return;
    mo = new MutationObserver(schedule);
    mo.observe(document.body, { childList: true, subtree: true });
  }

  async function load() {
    S = await FZ.getSettings();
    applyClasses();
    schedule();
  }

  load().then(() => {
    if (document.body) startObserver();
    else document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  });

  ext.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.settings) load();
  });
})();
