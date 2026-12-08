/* Elovate — автобан / подсказка бана карт в матчруме */
(() => {
  const FZ = globalThis.FZ;
  const BAN_RE = /(^|[\s:])(ban|бан|забанить|забанити|заблокировать|veto|drop)([\s!:.]|$)/i;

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
  const TURN_RE = /твоя очередь|ваша очередь|твоя черга|ваша черга|your turn/i;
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
    return myTurn(tile) ? { btn: c, card: tile } : null;
  }
  // наш ход — только если над списком карт написано «Твоя/Ваша очередь…» (иначе метку не ставим и не жмём)
  // Текст FACEIT без наших блоков: наша же подсказка «Your turn: …» (EN) раньше сама подтверждала «наш ход»,
  // и метка/статус не пропадали, когда очередь уходила сопернику. Чат тоже не считаем.
  function ownText(root) {
    let out = '';
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.parentElement && n.parentElement.closest('.fz-root, textarea, [contenteditable="true"]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    while (out.length < 3000 && w.nextNode()) out += w.currentNode.nodeValue + ' ';
    return out;
  }
  function myTurn(node) {
    let up = node.parentElement;
    for (let i = 0; i < 10 && up && up !== document.body; i++, up = up.parentElement) {
      if (up.querySelector('textarea, [contenteditable="true"]')) break; // дошли до уровня с чатом — дальше чужой текст
      if (TURN_RE.test(ownText(up))) return true;
    }
    return false;
  }

  /* Опция: выбывшие карты убираем из списка */
  const gone = new Set();
  let over = false;
  function hideDropped(on) {
    if (!on) { for (const n of gone) n.removeAttribute('data-fz-gone'); gone.clear(); over = false; return; }
    const scope = document.querySelector('main') || document.body;
    let alive = 0;
    for (const [, els] of mapNodes(scope)) {
      for (const el of els) {
        const tile = tileOf(el);
        if (!tile) continue;
        if (grey(tile)) { if (!over && !gone.has(tile)) { tile.setAttribute('data-fz-gone', ''); gone.add(tile); } }
        else alive++;
      }
    }
    // вето закончилось и FACEIT посерил всё, включая выбранную карту — показываем список обратно и больше не прячем
    if (alive >= 2) over = false;
    else if (!alive && gone.size) { over = true; for (const n of gone) n.removeAttribute('data-fz-gone'); gone.clear(); }
  }

  function available() {
    const scope = document.querySelector('main') || document.body;
    const out = [];
    for (const [id, els] of mapNodes(scope)) {
      for (const el of els) {
        let r = banButtonFor(el);
        if (r && (grey(r.card) || !myTurn(r.card))) r = null;
        r = r || cardFallback(el);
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

  // Статус в карточке карты обновляем сразу: sync матчрума срабатывает на изменения DOM FACEIT,
  // а тик вето может сменить статус уже после него — тогда в карточке висела старая подсказка.
  function setStatus(txt) {
    FZ.vetoStatus = txt;
    const vt = FZ.t(txt || 'жду вето');
    for (const vs of document.querySelectorAll('.fz-mapcard [data-veto]')) if (vs.textContent !== vt) vs.textContent = vt;
  }
  function clearMarks() {
    document.querySelectorAll('.fz-veto-tag').forEach((t) => { if (!marks.has(t.parentElement)) t.remove(); }); // сироты после перерисовки React
    for (const m of marks) {
      m.removeAttribute('data-fz-mark');
      const tag = m.querySelector(':scope > .fz-veto-tag');
      if (tag) tag.remove();
    }
    marks.clear();
  }
  function mark(card, id) {
    if (marks.has(card)) return;
    clearMarks();
    card.setAttribute('data-fz-mark', ''); // атрибут, а не класс: className React перезаписывает
    const tag = FZ.h(`<span class="fz-root fz-veto-tag">Elovate · бан: ${FZ.esc(FZ.mapName(id))}</span>`);
    if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
    card.appendChild(tag);
    marks.add(card);
  }

  function tick() {
    const S = FZ.S;
    try { hideDropped(!!(S && S.vetoHideDropped)); } catch (e) { /* noop */ }
    if (!S || !S.vetoEnabled) { clearMarks(); setStatus(''); return; }
    let av;
    try { av = available(); } catch (e) { return; }
    if (av.length < 2) {
      turnKey = '';
      clearMarks();
      setStatus(''); // ход прошёл — не держим старую подсказку «Ваш ход: …»
      return;
    }
    const key = av.map((a) => a.id).sort().join(',');
    if (key !== turnKey) {
      turnKey = key;
      turnSince = Date.now();
    }
    const pick = choose(av)[0];
    mark(pick.card, pick.id);
    setStatus(`Ваш ход: рекомендую бан ${FZ.mapName(pick.id)}`);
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
      setStatus('');
      hideDropped(false);
    },
  };
})();
