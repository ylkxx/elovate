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

  const zero = () => !!(S && S.zeroFaceit);
  // Faceit Zero включает в себя чистку шапки, режимов, ладдеров и центровку
  const ZERO_IMPLIES = ['cleanHeader', 'cleanQueues', 'cleanLadders', 'cleanCenter'];
  const on = (k) => !!(S && ((S.cleanFaceit && S[k] !== false) || (zero() && ZERO_IMPLIES.includes(k))));
  const navMini = () => on('cleanNav') && S.navMini !== false;

  function applyClasses() {
    FZ.htmlClass('fz-clean', !!(S && (S.cleanFaceit || S.zeroFaceit)));
    FZ.htmlClass('fz-zero', zero());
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

  /* ---------- Faceit Zero: короткие подписи ----------
     Меняем только текст узлов (nodeValue) — разметку React не трогаем; оригинал помним,
     чтобы вернуть при выключении режима. React перерисует текст — наблюдатель поправит снова. */
  const ZERO_TEXT = [
    [/^Найти матч$/i, 'Играть'], [/^Find match$/i, 'Play'],
    [/^Ожидание лидера$/i, 'Ждём лидера'], [/^Waiting for (?:the )?leader$/i, 'Waiting'],
    [/^Тип матча$/i, 'Режим'], [/^Match type$/i, 'Mode'],
    [/^Новая карта$/i, 'new'], [/^New map$/i, 'new'],
    [/^Только лидер.*настройк.*$/i, 'Настройки меняет лидер'], [/^Only (?:the |your )?(?:party )?leader can .*$/i, 'Leader sets this'],
    [/^Текущие матчи$/i, 'Матчи'], [/^Current matches$/i, 'Matches'],
    [/^Игроки в очереди$/i, 'В очереди'], [/^Players in queue$/i, 'In queue'],
    [/^Поиск группы$/i, 'Поиск'], [/^Только по приглашениям$/i, 'По инвайтам'], [/^Invite only$/i, 'Invites'],
    [/^Сезон (\d+)$/i, 'С$1'], [/^Season (\d+)$/i, 'S$1'],
    [/^Завершится через (\d+)\s*Д\.?$/i, '$1 д'], [/^Завершится через (.+)$/i, '$1'],
    [/^\+(\d+) до уровня (\d+)$/i, '+$1 до $2'],
  ];
  const ZERO_ICONLY = /^(Верифицированный|Verified)$/i; // бейдж оставляем иконкой, подпись — в подсказке
  const retexted = new Set();
  function retext() {
    const root = holder();
    if (!root) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const raw = n.nodeValue;
      const v = raw.trim();
      if (!v || v.length > 80) continue;
      if (ZERO_ICONLY.test(v)) {
        const el = n.parentElement;
        if (el && el.childNodes.length === 1 && !el.classList.contains('fz-zero-iconly')) {
          el.classList.add('fz-zero-iconly');
          // если подпись — единственное в своей обёртке, прячем обёртку целиком и ужимаем бейдж
          let pill = el.parentElement;
          if (pill && pill.children.length === 1 && pill.parentElement) {
            pill.classList.add('fz-zero-iconwrap');
            pill = pill.parentElement;
          }
          if (pill) { pill.classList.add('fz-zero-iconpill'); if (!pill.title) pill.title = v; }
        }
        continue;
      }
      for (const [re, to] of ZERO_TEXT) {
        if (!re.test(v)) continue;
        const nv = v.replace(re, to);
        if (nv !== v) {
          if (n.__fzOrig == null) n.__fzOrig = raw;
          n.nodeValue = nv;
          retexted.add(n);
        }
        break;
      }
    }
  }
  function unretext() {
    for (const n of retexted) if (n.__fzOrig != null) { n.nodeValue = n.__fzOrig; n.__fzOrig = null; }
    retexted.clear();
    for (const c of ['fz-zero-iconly', 'fz-zero-iconwrap', 'fz-zero-iconpill'])
      document.querySelectorAll('.' + c).forEach((el) => el.classList.remove(c));
  }

  /* Faceit Zero: у панели игры остаётся только кнопка — убираем подложку, которую мог
     нарисовать проход темы (у него inline-стили с !important), и помечаем, чтобы не рисовал снова. */
  const SKIN_PROPS = ['background-color', 'background-image', 'background-attachment', 'background-size',
    'background-position', 'background-repeat', 'backdrop-filter'];
  function noskin() {
    const slot = document.querySelector('[class*="Matchmaking__PlayBarContainer"] [class*="PlayButtonSlot"]');
    if (!slot) return;
    const top = slot.closest('[class*="Matchmaking__PlayBarContainer"]');
    for (let el = slot.parentElement; el; el = el.parentElement) {
      if (!el.classList.contains('fz-noskin')) {
        el.classList.add('fz-noskin');
        for (const p of SKIN_PROPS) el.style.removeProperty(p);
      }
      if (el === top) break;
    }
  }
  function unnoskin() {
    const els = document.querySelectorAll('.fz-noskin');
    els.forEach((el) => el.classList.remove('fz-noskin'));
    if (els.length && FZ.refresh) FZ.refresh(); // вернуть подложку теме
  }

  /* ---------- Faceit Zero: выбор режима из кнопки «Играть» ----------
     Панель режимов в Zero скрыта, но остаётся в DOM. Стрелка рядом с «Играть» открывает
     меню; пункт меню нажимает настоящую радиокнопку FACEIT (queue-selection), так что
     вся логика очереди, премиума и лидера группы остаётся родной. */
  const CHECK_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CARET_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6.5 9.5l5.5 5.5 5.5-5.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function queueCards() {
    return [...document.querySelectorAll('[class*="QueueSelectorContainer"] > [class*="styles__Container"]')].map((c) => {
      const input = c.querySelector('input[type="radio"]');
      const label = c.querySelector('[class*="styles__Row"] > label');
      const raw = label ? label.textContent.trim() : '';
      const icon = c.querySelector('[class*="Title__IconWrapper"]');
      const cls = label ? String(label.className) : '';
      return {
        input,
        name: QUEUE_NAMES[raw.toLowerCase()] || raw,
        icon: icon ? icon.innerHTML : '',
        checked: !!(input && input.checked),
        disabled: !input || input.disabled || /disabled|notAllowed/.test(cls),
      };
    }).filter((q) => q.input && q.name);
  }
  // панель режимов есть только на вкладке «Тип матча» — если открыта «Карты», переключаем
  function ensureModeTab() {
    if (document.querySelector('[class*="QueueSelectorContainer"]')) return true;
    const tab = [...document.querySelectorAll('[class*="PlayBarTabNavigationItem__Container"]')]
      .find((t) => /^(тип матча|режим|match type|mode)/i.test(t.textContent.trim()));
    if (tab) tab.click();
    return false;
  }
  function closeModeMenu() {
    const m = document.getElementById('fz-mode-menu');
    if (m) m.remove();
    const b = document.getElementById('fz-mode-btn');
    if (b) b.setAttribute('aria-expanded', 'false');
  }
  function renderModeMenu(btn) {
    let menu = document.getElementById('fz-mode-menu');
    const qs = queueCards();
    if (!menu) {
      menu = document.createElement('div');
      menu.id = 'fz-mode-menu';
      menu.className = 'fz-root';
      menu.setAttribute('role', 'menu');
      document.body.appendChild(menu);
    }
    FZ.setHTML(menu, qs.length
      ? qs.map((q, i) => `<button type="button" class="fz-mode-item" role="menuitemradio" aria-checked="${q.checked}" data-i="${i}" ${q.disabled ? 'disabled title="Сейчас недоступно (лидер группы, премиум или токены)"' : ''}>
          <span class="fz-mode-ic">${q.icon}</span><span>${FZ.esc ? FZ.esc(q.name) : q.name}</span><span class="fz-mode-ck">${CHECK_SVG}</span></button>`).join('')
      : '<div class="fz-mode-empty">Загружаю режимы…</div>');
    menu.onclick = (e) => {
      const it = e.target.closest('.fz-mode-item');
      if (!it || it.disabled) return;
      const q = queueCards()[+it.dataset.i];
      if (q && q.input && !q.input.checked) q.input.click();
      closeModeMenu();
      setTimeout(syncModeBtn, 150);
    };
    const r = btn.getBoundingClientRect();
    const w = Math.max(220, r.width);
    menu.style.minWidth = w + 'px';
    menu.style.top = Math.round(r.bottom + 8) + 'px';
    menu.style.left = Math.round(Math.min(innerWidth - w - 12, Math.max(12, r.right - w))) + 'px';
  }
  function syncModeBtn() {
    const btn = document.getElementById('fz-mode-btn');
    if (!btn) return;
    const cur = queueCards().find((q) => q.checked);
    const t = cur ? `Режим: ${cur.name}` : 'Выбрать режим';
    if (btn.title !== t) { btn.title = t; btn.setAttribute('aria-label', t); }
    const play = document.querySelector('[class*="PlayButtonSlot"] button');
    if (play) {
      const cs = getComputedStyle(play);
      btn.style.backgroundColor = cs.backgroundColor;
      btn.style.color = cs.color;
      btn.classList.toggle('fz-mode-off', play.disabled);
    }
  }
  function modeButton() {
    const slot = document.querySelector('[class*="Matchmaking__PlayBarContainer"] [class*="PlayButtonSlot"]');
    let btn = document.getElementById('fz-mode-btn');
    if (!zero() || !slot) { if (btn) btn.remove(); closeModeMenu(); return; }
    if (!btn || btn.previousElementSibling !== slot) {
      if (btn) btn.remove();
      btn = document.createElement('button');
      btn.id = 'fz-mode-btn';
      btn.type = 'button';
      btn.className = 'fz-root fz-mode-btn';
      btn.setAttribute('aria-haspopup', 'menu');
      btn.setAttribute('aria-expanded', 'false');
      FZ.setHTML(btn, CARET_SVG);
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (document.getElementById('fz-mode-menu')) return closeModeMenu();
        btn.setAttribute('aria-expanded', 'true');
        if (ensureModeTab()) renderModeMenu(btn);
        else { renderModeMenu(btn); setTimeout(() => document.getElementById('fz-mode-menu') && renderModeMenu(btn), 250); }
      });
      slot.after(btn);
    }
    syncModeBtn();
  }
  document.addEventListener('mousedown', (e) => {
    if (!e.target.closest('#fz-mode-menu, #fz-mode-btn')) closeModeMenu();
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModeMenu(); });
  window.addEventListener('resize', closeModeMenu);

  /* подсказки у иконок в свёрнутой панели */
  function navTitles() {
    for (const t of document.querySelectorAll('[class*="styles__MainNavWrapper"] [class*="NavControlText"]')) {
      const host = t.closest('a, button');
      const name = t.textContent.trim();
      if (host && name && host.getAttribute('title') !== name) host.setAttribute('title', name);
    }
    // новая оболочка: подпись пункта — в [*_content] / [*_label]; у кнопок с aria-label FACEIT подсказка уже есть
    for (const host of document.querySelectorAll('[class*="_controls"] > aside :is(a, button)[class*="_item"], [class*="_controls"] > aside [class*="_playLabel"]')) {
      if (host.hasAttribute('aria-label')) continue;
      const t = host.querySelector(':scope > [class*="_content"], :scope > [class*="_label"]') || host;
      const name = (t.textContent || '').trim().replace(/\s+/g, ' ');
      if (name && host.getAttribute('title') !== name) host.setAttribute('title', name);
    }
  }
  // левая панель: старая (styled-components) или новая оболочка (aside в [*_controls])
  const navHost = () => document.querySelector('[class*="styles__MainNavWrapper"]') || document.querySelector('[class*="_controls"]:has(> aside)');

  /* кнопка ‹ › у логотипа */
  function navToggle() {
    const nav = navHost();
    let btn = document.getElementById('fz-nav-toggle');
    if (!on('cleanNav') || !nav) { if (btn) btn.remove(); return; }
    if (btn && btn.parentElement === nav) { syncBtn(btn); return; }
    if (btn) btn.remove();
    btn = document.createElement('button');
    btn.id = 'fz-nav-toggle';
    btn.type = 'button';
    FZ.setHTML(btn, '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>');
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      const mini = !FZ.hasHtmlClass('fz-nav-mini');
      FZ.htmlClass('fz-nav-mini', mini); // сразу, не дожидаясь хранилища
      syncBtn(btn);
      S = await FZ.saveSettings({ navMini: mini });
    });
    btn.classList.toggle('fz-nt-edge', !nav.matches('[class*="styles__MainNavWrapper"]'));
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
    if (!on('cleanCenter') || zero() || !bh) { unfit(); return; } // в Zero блок компактный, без увеличения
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

  // «Поиск матча» — свой вид: радар с пульсацией вместо синей плашки
  // «Поиск матча…», «Ищем суперматч», «Шукаємо матч», «Searching for match» …
  const SEARCH_RE = /^((поиск|ищем|ищу|шукаємо|пошук|searching|finding|looking for)[^\n]{0,24}(матч|match)|in queue)/i;
  /* Точечная сфера (как в референсе): Фибоначчи-сфера, круглая, по центру плашки за текстом;
     «дышит» — сжимается и расширяется, на переходах точки разлетаются шумом. Что выходит за плашку — обрезается канвасом.
     Метки — data-атрибуты: className плашки React перезаписывает при каждом тике таймера. */
  const ORB_N = 420;
  const orbPts = (() => {
    const a = [], ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < ORB_N; i++) {
      const y = 1 - (i / (ORB_N - 1)) * 2, r = Math.sqrt(1 - y * y), th = ga * i;
      a.push([Math.cos(th) * r, y, Math.sin(th) * r, Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 6.28]);
    }
    return a;
  })();
  let orbRaf = 0;
  function orbFrame(cv) {
    const pill = cv.parentElement;
    if (!cv.isConnected || !pill || !pill.hasAttribute('data-fz-mmq')) { orbRaf = 0; cv.remove(); return; }
    const dpr = Math.min(2, devicePixelRatio || 1), r = pill.getBoundingClientRect();
    const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    // канвас позиционируем от его offsetParent ровно по плашке — саму плашку не делаем position: relative
    const op = cv.offsetParent;
    const or = op && op !== document.body ? op.getBoundingClientRect() : { left: -scrollX, top: -scrollY };
    const L = `${r.left - or.left - (op ? op.clientLeft : 0)}px`, T = `${r.top - or.top - (op ? op.clientTop : 0)}px`;
    if (cv.style.left !== L) cv.style.left = L;
    if (cv.style.top !== T) cv.style.top = T;
    if (cv.style.width !== `${r.width}px`) { cv.style.width = `${r.width}px`; cv.style.height = `${r.height}px`; cv.style.borderRadius = getComputedStyle(pill).borderRadius; }
    const x = cv.getContext('2d'), t = performance.now() / 1000;
    const ph = (t % 4.2) / 4.2, breath = 0.5 - 0.5 * Math.cos(ph * Math.PI * 2);
    // круглая сфера (без растяжения по ширине плашки), по центру за текстом
    const k = 0.6 + 0.36 * breath, Rx = (Math.min(W, H) / 2) * k, Ry = Rx; // целиком в высоту плашки
    const chaos = Math.pow(Math.abs(Math.sin(ph * Math.PI * 2)), 2) * 0.3;
    const ry = t * 0.5, rx = 1.35 + Math.sin(t * 0.3) * 0.15; // полюс почти на зрителя — плотный центр
    const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx);
    x.clearRect(0, 0, W, H);
    x.fillStyle = '#fff';
    const dot = 1.1 * dpr;
    for (const p of orbPts) {
      const w = chaos * (0.6 + 0.4 * Math.sin(t * 2.3 + p[6]));
      const px = p[0] + p[3] * w, py = p[1] + p[4] * w, pz = p[2] + p[5] * w;
      let qz = -px * sy + pz * cy;
      const qx = px * cy + pz * sy, qy = py * cx - qz * sx;
      qz = py * sx + qz * cx;
      const depth = (qz + 1.4) / 2.8; // 0 — сзади, 1 — спереди
      x.globalAlpha = Math.max(0.06, Math.min(0.75, depth * 0.85)); // за текстом — не ярче 75%
      const s = dot * (0.7 + 1.1 * depth);
      x.fillRect(W * 0.62 + qx * Rx - s / 2, H / 2 + qy * Ry - s / 2, s, s); // правее текста, ближе к «×»
    }
    x.globalAlpha = 1;
    orbRaf = requestAnimationFrame(() => orbFrame(cv));
  }
  function ensureOrb(pill) {
    let cv = pill.querySelector(':scope > canvas.fz-mmq-orb');
    if (!cv) {
      cv = document.createElement('canvas');
      cv.className = 'fz-root fz-mmq-orb';
      pill.insertBefore(cv, pill.firstChild);
    }
    if (!orbRaf) orbRaf = requestAnimationFrame(() => orbFrame(cv));
  }
  const untag = (el) => { el.removeAttribute('data-fz-mmq'); el.querySelectorAll(':scope > canvas.fz-mmq-orb').forEach((c) => c.remove()); };

  function searchPill() {
    // сферы, оставшиеся без своей плашки (React переиспользовал узел под «Ждём лидера» и т.п.)
    document.querySelectorAll('canvas.fz-mmq-orb').forEach((c) => { if (!c.parentElement || !c.parentElement.hasAttribute('data-fz-mmq')) c.remove(); });
    const old = document.querySelector('[data-fz-mmq]');
    if (old && old.isConnected && S && S.searchFx !== false && SEARCH_RE.test((old.innerText || '').trim())) { ensureOrb(old); return; } // innerText: скрытые подписи состояний не считаются
    if (old) untag(old);
    document.querySelectorAll('[data-fz-mmq-x]').forEach((n) => n.removeAttribute('data-fz-mmq-x'));
    if (!S || S.searchFx === false) return;
    const scope = document.querySelector('#main-layout-content, main') || document.body;
    const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (SEARCH_RE.test(n.nodeValue.trim()) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    while (w.nextNode()) {
      let el = w.currentNode.parentElement;
      if (!el || el.closest('.fz-root') || !el.getClientRects().length) continue;
      for (let i = 0; i < 6 && el && el !== scope; i++, el = el.parentElement) {
        const cs = getComputedStyle(el), r = el.getBoundingClientRect();
        if (r.height > 90 || r.width > 520) break;
        const filled = cs.backgroundImage !== 'none' || !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(cs.backgroundColor);
        if (filled) {
          // фон бывает на нескольких вложенных слоях (синий — у внешнего): берём самый внешний той же высоты
          for (let up = el.parentElement; up && up !== scope; up = up.parentElement) {
            const ur = up.getBoundingClientRect(), ucs = getComputedStyle(up);
            if (ur.height > r.height + 14 || ur.width > 520) break;
            if (ucs.backgroundImage !== 'none' || !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(ucs.backgroundColor)) el = up;
          }
          el.setAttribute('data-fz-mmq', '');
          ensureOrb(el);
          // соседняя кнопка отмены (квадрат справа) — в тот же тёмный стиль
          const sib = el.nextElementSibling, sr = sib && sib.getBoundingClientRect();
          if (sib && sr.width < 90 && Math.abs(sr.height - r.height) < 12) sib.setAttribute('data-fz-mmq-x', '');
          return;
        }
      }
    }
  }

  /* Античит / требования очереди: вместо плашки под карточками («Игроку X необходимо запустить Античит…»,
     «Пожалуйста, запусти античит», «Есть несколько требований, которым вы и X должны соответствовать…»)
     и жёлтых «!» FACEIT — маленький стеклянный кружок со щитком на карточке каждого, кого ждём; плавно пульсирует.
     Кого ждём: карточки с «!» FACEIT + ники из текста плашки («вы/ты» — это ты). Клик: свой кружок при плашке
     античита жмёт «Запустить», при плашке требований любой кружок жмёт «Обновить». */
  const AC_RE = /античит|античіт|anti-?cheat/i;
  // щиток FACEIT Anti-Cheat (как в плашке и на значке «Требуется Античит»)
  const AC_SHIELD = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M14.172 8 12 5.828 9.828 8h-4.21l2.114 7.751L12 18.596l4.267-2.845L18.382 8zM21 6l-3 11-6 4-6-4L3 6h6l3-3 3 3z"/><path fill="currentColor" d="m8.237 10 1.228 4.503L12 16.193l2.535-1.69L15.763 10h-2.42L12 8.657 10.657 10z"/></svg>';
  const REQ_RE = /требовани|вимог|requirement/i;
  const SELF_RE = /(^|[\s,])(вы|ты|ви|ти|you)([\s,]|$)|пожалуйста|будь ласка|please/i;
  const acEsc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const leafTexts = (el) => [...el.querySelectorAll('*')].filter((e) => !e.children.length).map((e) => (e.textContent || '').trim()).filter(Boolean);
  function acPanels() {
    const out = new Set(document.querySelectorAll('[class*="ErrorPanel__Container"]'));
    const scope = document.querySelector('[class*="Matchmaking__PlayHolder"]');
    if (scope) {
      const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) {
        const v = w.currentNode.nodeValue;
        if (!AC_RE.test(v) && !REQ_RE.test(v)) continue;
        let el = w.currentNode.parentElement;
        for (let k = 0; el && k < 5; k++, el = el.parentElement) {
          if (el.closest('.fz-root')) break;
          if (parseFloat(getComputedStyle(el).borderTopWidth) > 0 && el.querySelector('svg')) { out.add(el); break; }
        }
      }
    }
    return [...out].filter((p) => {
      const t = p.textContent || '';
      return (AC_RE.test(t) || REQ_RE.test(t)) && !p.closest('.fz-root') && !p.closest('[class*="Party__StyledPlayerCard"]');
    });
  }
  function acBadges() {
    const want = !!(S && S.acBadge !== false);
    const cards = [...document.querySelectorAll('[class*="Party__StyledPlayerCard"]')];
    const hit = new Map(); // карточка → { panel, text, kind }
    const hidden = new Set(), warns = new Set();
    if (want && cards.length) {
      const me = String((S && S.myNickname) || '').trim().toLowerCase();
      const panels = acPanels();
      const mine = me ? cards.find((c) => leafTexts(c).some((t) => t.toLowerCase() === me)) : null;
      for (const panel of panels) {
        const text = (panel.textContent || '').replace(/\s+/g, ' ').trim();
        const kind = AC_RE.test(text) ? 'ac' : 'req';
        const add = (card) => { if (card && !hit.has(card)) hit.set(card, { panel, text, kind }); };
        let n = hit.size;
        for (const card of cards) if (leafTexts(card).some((t) => t.length <= 32 && new RegExp(`(^|[\\s«"'])${acEsc(t)}($|[\\s»"',.:!])`).test(text))) add(card);
        if (SELF_RE.test(text)) add(mine);
        // жёлтые «!» FACEIT над карточками — тоже «ждём этого игрока»
        for (const card of cards) if (card.querySelector('[class*="WarningIcon"]')) add(card);
        if (hit.size > n || [...hit.values()].some((h) => h.panel === panel)) { panel.setAttribute('data-fz-acx', ''); hidden.add(panel); }
      }
      for (const card of hit.keys()) card.querySelectorAll('[class*="WarningIcon"]').forEach((w) => { w.setAttribute('data-fz-acw', ''); warns.add(w); });
    }
    document.querySelectorAll('[data-fz-acx]').forEach((p) => hidden.has(p) || p.removeAttribute('data-fz-acx'));
    document.querySelectorAll('[data-fz-acw]').forEach((w) => warns.has(w) || w.removeAttribute('data-fz-acw'));
    document.querySelectorAll('.fz-acb').forEach((b) => { const c = b.parentElement; if (!hit.has(c)) { b.remove(); c && c.removeAttribute('data-fz-ach'); } });
    const me = String((S && S.myNickname) || '').trim().toLowerCase();
    for (const [card, h] of hit) {
      let b = card.querySelector(':scope > .fz-acb');
      if (!b) {
        b = document.createElement('span');
        b.className = 'fz-root fz-acb';
        // всегда щиток античита FACEIT (у плашки требований своя иконка — жёлтый «!», он не подходит)
        FZ.setHTML(b, AC_SHIELD);
        b.addEventListener('click', (e) => {
          e.preventDefault(); e.stopPropagation();
          const p = b.__fzPanel;
          const btns = p && p.isConnected ? [...p.querySelectorAll('button, a[href]')] : [];
          if (!btns.length) return;
          if (b.__fzKind === 'req') btns[btns.length - 1].click(); // «Обновить» — перепроверить требования
          else if (b.__fzSelf) btns[btns.length - 1].click(); // «Запустить» античит
        });
        card.setAttribute('data-fz-ach', '');
        card.appendChild(b);
      }
      const self = !!me && leafTexts(card).some((t) => t.toLowerCase() === me);
      b.__fzPanel = h.panel;
      b.__fzKind = h.kind;
      b.__fzSelf = self;
      b.classList.toggle('fz-acb-click', h.kind === 'req' || self);
      const tip = h.kind === 'req' ? `${h.text.replace(/(Обновить|Оновити|Refresh)\s*$/i, '').trim()} — ${FZ.t('клик — проверить снова')}` : h.text;
      if (b.title !== tip) b.title = tip;
    }
  }

  let queued = false;
  let wasZero = false;
  function tick() {
    queued = false;
    if (on('cleanQueues')) renameQueues();
    if (on('cleanNav')) navTitles();
    if (zero()) { retext(); noskin(); wasZero = true; }
    else if (wasZero) { unretext(); unnoskin(); wasZero = false; }
    modeButton();
    navToggle();
    searchPill();
    acBadges();
    if (holder() !== fitHolder || !fitHolder) fit(); // размеры дальше отслеживает ResizeObserver
  }
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(tick); } };

  const mo = new MutationObserver(schedule);
  window.addEventListener('resize', scheduleFit);

  async function load() {
    S = await FZ.getSettings();
    applyClasses();
    fit();
    schedule();
  }

  load().then(() => {
    const start = () => { FZ.observeBody(mo, { childList: true, subtree: true, characterData: true }); schedule(); };
    if (document.body) start();
    else document.addEventListener('DOMContentLoaded', start, { once: true });
  });
  FZ.bus.addEventListener('body', schedule);

  ext.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.settings) load();
  });
})();
