/* Elovate — автобан / подсказка бана карт в матчруме */
(() => {
  const FZ = globalThis.FZ;
  const BAN_RE = /(^|[\s:])(ban|бан|забанить|забанити|заблокировать|veto|drop)([\s!:.]|$)/i;
  const BAN_HINT_RE = /(ban|бан|veto)/i;

  let timer = null, turnKey = '', turnSince = 0, clickedKey = '', cooldown = 0;
  const marks = new Set();

  const visible = (el) => el && el.offsetParent !== null;
  const isDisabled = (b) => b.disabled || b.getAttribute('aria-disabled') === 'true' || /disabled/i.test(b.className || '');

  function countMaps(el) {
    const t = (el.textContent || '').toLowerCase();
    let c = 0;
    for (const m of FZ.MAPS) if (t.includes(m.name.toLowerCase())) c++;
    return c;
  }

  function mapNodes(scope) {
    const res = new Map();
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const t = n.nodeValue.trim();
        return t && t.length <= 14 && FZ.normMap(t) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      },
    });
    while (walker.nextNode()) {
      const n = walker.currentNode;
      const el = n.parentElement;
      if (!el || el.closest('.fz-root') || !visible(el)) continue;
      const id = FZ.normMap(n.nodeValue.trim());
      if (!res.has(id)) res.set(id, []);
      res.get(id).push(el);
    }
    return res;
  }

  /* Ищем кнопку «Ban» в карточке именно этой карты */
  function banButtonFor(el) {
    let node = el;
    for (let i = 0; i < 7 && node && node !== document.body; i++) {
      if (countMaps(node) > 1) break;
      const btns = node.matches('button,[role="button"]') ? [node] : [...node.querySelectorAll('button,[role="button"]')];
      for (const b of btns) {
        if (isDisabled(b) || !visible(b) || b.closest('.fz-root')) continue;
        const t = (b.textContent || '').trim();
        if (BAN_RE.test(t) || BAN_RE.test(b.getAttribute('aria-label') || '') || BAN_RE.test(b.title || '')) {
          return { btn: b, card: node };
        }
      }
      node = node.parentElement;
    }
    return null;
  }

  /* Вето FACEIT: карта — это сама плитка (div tabindex=0, cursor:pointer), без кнопки «Ban».
     Выбывшие карты — grayscale. Ход наш, если над списком написано «Твоя очередь…». */
  const TURN_RE = /твоя очередь|ваша очередь|your turn/i;
  const grey = (n) => [n, ...n.querySelectorAll('img, [class*="Image"]')].some((x) => /grayscale\(1\)|grayscale\(100%\)/.test(getComputedStyle(x).filter));
  function tileOf(el) {
    let node = el, top = null;
    for (let i = 0; i < 7 && node && node !== document.body; i++) {
      if (countMaps(node) > 1) break;
      top = node;
      node = node.parentElement;
    }
    return top;
  }
  function cardFallback(el) {
    const tile = tileOf(el);
    if (!tile || grey(tile)) return null;
    let c = null;
    for (let n = el; n && n !== tile.parentElement; n = n.parentElement) {
      if (n.matches('button,[role="button"],[tabindex="0"]') || getComputedStyle(n).cursor === 'pointer') c = n;
    }
    if (!c || isDisabled(c)) return null;
    let up = tile.parentElement;
    for (let i = 0; i < 10 && up && up !== document.body; i++, up = up.parentElement) {
      if (TURN_RE.test((up.textContent || '').slice(0, 3000))) return { btn: c, card: tile };
    }
    return null;
  }

  /* Опция: выбывшие карты убираем из списка */
  const gone = new Set();
  function hideDropped(on) {
    if (!on) { for (const n of gone) n.classList.remove('fz-veto-gone'); gone.clear(); return; }
    const scope = document.querySelector('main') || document.body;
    for (const [, els] of mapNodes(scope)) {
      for (const el of els) {
        const tile = tileOf(el);
        if (tile && !gone.has(tile) && grey(tile)) { tile.classList.add('fz-veto-gone'); gone.add(tile); }
      }
    }
  }

  function available() {
    const scope = document.querySelector('main') || document.body;
    const out = [];
    for (const [id, els] of mapNodes(scope)) {
      for (const el of els) {
        const r = banButtonFor(el) || cardFallback(el);
        if (r) {
          out.push({ id, ...r });
          break;
        }
      }
    }
    return out;
  }

  function choose(av) {
    const S = FZ.S;
    const ctx = FZ.matchCtx;
    if (S.vetoMode === 'smart' && ctx && ctx.mapScores) {
      return [...av].sort((a, b) => (ctx.mapScores[b.id] ?? -999) - (ctx.mapScores[a.id] ?? -999));
    }
    const order = S.vetoOrder || [];
    const idx = (id) => {
      const i = order.indexOf(id);
      return i < 0 ? 99 : i;
    };
    return [...av].sort((a, b) => idx(a.id) - idx(b.id));
  }

  function clearMarks() {
    for (const m of marks) {
      m.classList.remove('fz-veto-mark');
      const tag = m.querySelector(':scope > .fz-veto-tag');
      if (tag) tag.remove();
    }
    marks.clear();
  }
  function mark(card, id) {
    if (marks.has(card)) return;
    clearMarks();
    card.classList.add('fz-veto-mark');
    const tag = FZ.h(`<span class="fz-root fz-veto-tag">Elovate · бан: ${FZ.esc(FZ.mapName(id))}</span>`);
    if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
    card.appendChild(tag);
    marks.add(card);
  }

  function tick() {
    const S = FZ.S;
    try { hideDropped(!!(S && S.vetoHideDropped)); } catch (e) { /* noop */ }
    if (!S || !S.vetoEnabled) return clearMarks();
    let av;
    try { av = available(); } catch (e) { return; }
    if (av.length < 2) {
      turnKey = '';
      clearMarks();
      return;
    }
    const key = av.map((a) => a.id).sort().join(',');
    if (key !== turnKey) {
      turnKey = key;
      turnSince = Date.now();
    }
    const pick = choose(av)[0];
    mark(pick.card, pick.id);
    FZ.vetoStatus = `Ваш ход: рекомендую бан ${FZ.mapName(pick.id)}`;
    if (S.vetoAction === 'auto' && clickedKey !== key && Date.now() > cooldown && Date.now() - turnSince >= S.vetoDelay * 1000) {
      clickedKey = key;
      cooldown = Date.now() + 2500;
      pick.btn.click();
      FZ.toast(`Автобан: ${FZ.mapName(pick.id)}`);
    }
  }

  FZ.veto = {
    start() {
      this.stop();
      timer = setInterval(tick, 700);
    },
    stop() {
      clearInterval(timer);
      timer = null;
      turnKey = clickedKey = '';
      clearMarks();
      hideDropped(false);
    },
  };
})();
