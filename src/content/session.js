/* Elovate — «Сессия дня» (матчи и Elo за сегодня) + сводка после каждого матча */
(() => {
  const FZ = globalThis.FZ;
  const ext = FZ.ext;
  const POLL_MS = 75 * 1000;

  let el = null, meId = null, meNick = '', open = false, hidden = false, busy = false, lastData = null;

  const dayKey = () => new Date().toLocaleDateString('sv-SE');
  const startOfDay = () => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  };
  const signed = (n) => (n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '±0');
  const deltaCls = (n) => (n > 0 ? 'fz-good' : n < 0 ? 'fz-bad' : '');

  function remove() {
    if (el) el.remove();
    el = null;
  }

  // Elo сразу после матча: внутренний API с самой страницы (тот же origin), запасной путь — через фон
  async function liveElo(nick) {
    const url = 'https://www.faceit.com/api/users/v1/nicknames/' + encodeURIComponent(nick);
    try {
      const f = (globalThis.content && globalThis.content.fetch) || fetch;
      const r = await f(url, { credentials: 'omit', headers: { Accept: 'application/json' } });
      const j = r.ok ? await r.json() : null;
      const elo = j && j.payload && j.payload.games && j.payload.games.cs2 && j.payload.games.cs2.faceit_elo;
      if (elo) return { elo };
    } catch (e) { /* пробуем через фон */ }
    return ext.runtime.sendMessage({ type: 'liveElo', nick }).catch(() => null);
  }

  async function poll() {
    const S = FZ.S;
    if (!S || !FZ.hasKey() || !S.myNickname || (!S.sessionWidget && !S.matchRecap)) return remove();
    if (busy) return;
    busy = true;
    try {
      if (!meId || meNick !== S.myNickname) {
        meId = (await FZ.resolveNick(S.myNickname)).player_id;
        meNick = S.myNickname;
      }
      const [prof, st, live] = await Promise.all([
        FZ.api(`/players/${meId}`, true),
        FZ.api(`/players/${meId}/games/cs2/stats?limit=40`, true),
        liveElo(S.myNickname),
      ]);
      const g = (prof.games && prof.games.cs2) || {};
      const elo = (live && live.elo) || g.faceit_elo || null;
      const rows = FZ.parseRecent(st.items);
      const { session } = await ext.storage.local.get('session');
      let ss = session && session.day === dayKey() ? session : null;
      if (!ss) ss = { day: dayKey(), startElo: elo, lastElo: elo, lastMatch: rows[0] ? rows[0].id : null, deltas: {} };

      // новый завершённый матч → сводка
      if (rows[0] && ss.lastMatch && rows[0].id !== ss.lastMatch && elo != null && ss.lastElo != null) {
        const delta = elo - ss.lastElo;
        ss.deltas[rows[0].id] = delta;
        if (S.matchRecap) showRecap(rows[0], delta, ss.lastElo, elo);
      }
      // Elo обновился уже после того, как матч появился в истории — дописываем дельту последнему матчу
      else if (rows[0] && rows[0].id === ss.lastMatch && ss.deltas[rows[0].id] === 0 && elo != null && ss.lastElo != null && elo !== ss.lastElo) {
        ss.deltas[rows[0].id] = elo - ss.lastElo;
      }
      if (rows[0]) ss.lastMatch = rows[0].id;
      if (elo != null) ss.lastElo = elo;
      await ext.storage.local.set({ session: ss });

      const today = rows.filter((r) => r.ts && r.ts >= startOfDay());
      // ±Elo сегодняшних матчей из истории Elo (виджет мог впервые открыться уже после игр — тогда
      // «на начало дня» не знаем, и без истории было бы ±0)
      if (today.length && (ss.histFor !== today[0].id || (today.some((r) => ss.deltas[r.id] == null) && Date.now() - (ss.histAt || 0) > 5 * 60e3))) {
        try {
          const hd = await FZ.eloDeltas(meId, rows.slice(0, 20), elo);
          for (const r of today) if (hd.has(r.id) && ss.deltas[r.id] !== hd.get(r.id)) ss.deltas[r.id] = hd.get(r.id);
          ss.histFor = today[0].id;
          ss.histAt = Date.now();
          await ext.storage.local.set({ session: ss });
        } catch (e) { /* остаётся как было */ }
      }
      lastData = { ss, elo, level: g.skill_level, today };
      render();
    } catch (e) {
      /* без ключа/сети — просто не показываем */
    } finally {
      busy = false;
    }
  }

  function render() {
    const S = FZ.S;
    if (!S.sessionWidget || hidden || !lastData) return remove();
    const { ss, elo, today } = lastData;
    const w = today.filter((r) => r.win).length, l = today.length - w;
    const k = today.reduce((a, r) => a + (r.k || 0), 0), d = today.reduce((a, r) => a + (r.d || 0), 0);
    const kd = d ? k / d : null;
    // все сегодняшние матчи с известной разницей — считаем по ним (точнее, чем «текущий − первый заход за день»)
    const known = today.length && today.every((r) => ss.deltas[r.id] != null);
    const sum = known ? today.reduce((a, r) => a + ss.deltas[r.id], 0) : null;
    const dElo = sum != null ? sum : elo != null && ss.startElo != null ? elo - ss.startElo : null;
    const startShown = sum != null && elo != null ? elo - sum : ss.startElo;
    const html = `<div class="fz-root fz-session ${open ? 'fz-open' : ''}">
      <div class="fz-ss-bar" title="Elovate: сегодня (Elo — с первого захода за день). Перетащи, чтобы сдвинуть">
        <span class="fz-ss-logo">${FZ.brandSvg(22)}</span>
        <span class="fz-ss-lbl">Сегодня</span>
        <b>${today.length}</b><span class="fz-muted">матч.</span>
        ${today.length ? `<span><b class="fz-good">${w}W</b>–<b class="fz-bad">${l}L</b></span>` : ''}
        ${dElo != null ? `<span class="fz-ss-elo ${deltaCls(dElo)}">${signed(dElo)} Elo</span>` : ''}
        ${kd != null ? `<span class="fz-muted">K/D</span><b class="${FZ.kdClass(kd)}">${FZ.num(kd)}</b>` : ''}
        <button class="fz-ss-x" data-act="hide" title="Скрыть до перезагрузки">×</button>
      </div>
      <div class="fz-ss-list">
        ${today.length ? today.map((r) => {
          const de = ss.deltas[r.id];
          return `<a class="fz-ss-row ${r.win ? 'fz-w' : 'fz-l'}" href="${FZ.link('/cs2/room/' + FZ.esc(r.id))}">
            <span class="fz-res">${r.win ? 'W' : 'L'}</span>
            <span>${FZ.esc(FZ.mapName(r.map))}</span><span class="fz-muted">${FZ.esc(r.score)}</span>
            <span>${r.k ?? '-'}/${r.d ?? '-'}/${r.a ?? '-'}</span>
            <span class="${FZ.kdClass(r.kd)}">${FZ.num(r.kd)}</span>
            <span class="${de != null ? deltaCls(de) : 'fz-muted'}">${de != null ? signed(de) : '·'}</span></a>`;
        }).join('') : '<div class="fz-muted fz-ss-empty">Сегодня ещё не играл — удачи!</div>'}
        <div class="fz-ss-foot fz-muted">Elo на начало: ${startShown ?? '—'} → сейчас ${elo ?? '—'}</div>
      </div>
    </div>`;
    const node = FZ.h(html);
    if (el) el.replaceWith(node);
    else document.body.appendChild(node);
    el = node;
    restorePos();
    wire();
  }

  function wire() {
    el.querySelector('[data-act="hide"]').onclick = (e) => {
      e.stopPropagation();
      hidden = true;
      remove();
    };
    const bar = el.querySelector('.fz-ss-bar');
    let drag = null, moved = false;
    bar.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const r = el.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      moved = false;
      bar.setPointerCapture(e.pointerId);
    });
    bar.addEventListener('pointermove', (e) => {
      if (!drag) return;
      moved = true;
      const x = Math.max(4, Math.min(innerWidth - el.offsetWidth - 4, e.clientX - drag.dx)); // целиком на экране
      const y = Math.max(4, Math.min(innerHeight - el.offsetHeight - 4, e.clientY - drag.dy));
      setPos(x / innerWidth, y / innerHeight);
    });
    bar.addEventListener('pointerup', () => {
      if (drag && moved) ext.storage.local.set({ sessionPos: { x: parseFloat(el.dataset.x), y: parseFloat(el.dataset.y) } });
      if (drag && !moved) {
        open = !open;
        el.classList.toggle('fz-open', open);
      }
      drag = null;
    });
  }

  let pos = null;
  function setPos(x, y) {
    el.dataset.x = x;
    el.dataset.y = y;
    el.style.setProperty('left', (x * 100).toFixed(2) + 'vw');
    el.style.setProperty('right', 'auto'); // в стилях right: 76px — вместе с left плашка растягивалась на всю ширину
    el.style.setProperty('top', (y * 100).toFixed(2) + 'vh');
    el.style.setProperty('bottom', 'auto');
    el.style.setProperty('transform', 'none');
  }
  function restorePos() {
    if (pos) setPos(pos.x, pos.y);
  }

  /* Сводка после матча */
  const tone = (v, good, bad) => (v == null ? '' : v >= good ? 'fz-good' : v < bad ? 'fz-bad' : '');
  function showRecap(r, delta, from, to) {
    const lvlFrom = FZ.levelFromElo(from), lvlTo = FZ.levelFromElo(to);
    const lvlMsg = lvlTo > lvlFrom ? `<div class="fz-rc-lvl fz-good">${FZ.lvl(lvlTo, 26)} Новый уровень ${lvlTo}!</div>`
      : lvlTo < lvlFrom ? `<div class="fz-rc-lvl fz-bad">${FZ.lvl(lvlTo, 26)} Уровень понижен до ${lvlTo}</div>` : '';
    const next = FZ.nextLevel(to);
    const card = FZ.h(`<div class="fz-root fz-recap ${r.win ? 'fz-rc-win' : 'fz-rc-loss'}">
      <div class="fz-rc-top"><b>${r.win ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ'}</b><span>${FZ.esc(FZ.mapName(r.map))} · ${FZ.esc(r.score)}</span>
        <span class="fz-rc-elo ${deltaCls(delta)}">${signed(delta)} Elo</span></div>
      <div class="fz-rc-grid">
        <div class="fz-pc-t"><b>${r.k ?? '-'}/${r.d ?? '-'}/${r.a ?? '-'}</b><em>K/D/A</em></div>
        <div class="fz-pc-t ${tone(r.kd, 1.15, 0.9)}"><b>${FZ.num(r.kd)}</b><em>K/D</em></div>
        <div class="fz-pc-t ${tone(r.adr, 85, 68)}"><b>${FZ.num(r.adr, 1)}</b><em>ADR</em></div>
        <div class="fz-pc-t"><b>${FZ.pct(r.hs)}</b><em>HS</em></div>
        <div class="fz-pc-t ${tone(r.rating, 1.1, 0.9)}"><b>${FZ.num(r.rating)}</b><em>Рейтинг~</em></div>
      </div>
      ${lvlMsg}
      <div class="fz-rc-foot fz-muted">${from} → <b>${to}</b>${next ? ` · до ${next.level} lvl: ${next.need}` : ''}</div>
    </div>`);
    document.body.appendChild(card);
    requestAnimationFrame(() => card.classList.add('fz-show'));
    card.onclick = () => card.remove();
    setTimeout(() => {
      card.classList.remove('fz-show');
      setTimeout(() => card.remove(), 400);
    }, 12000);
    if (document.hidden && FZ.S.matchNotify)
      ext.runtime.sendMessage({ type: 'notify', title: `${FZ.t(r.win ? 'Победа' : 'Поражение')} · ${FZ.mapName(r.map)} ${r.score}`, message: `${signed(delta)} Elo (${to}) · K/D ${FZ.num(r.kd)}` });
  }
  FZ.showRecap = showRecap; // для отладки/превью

  FZ.ready.then(async () => {
    pos = (await ext.storage.local.get('sessionPos')).sessionPos || null;
    poll();
    setInterval(() => !document.hidden && poll(), POLL_MS);
    document.addEventListener('visibilitychange', () => !document.hidden && poll());
    FZ.bus.addEventListener('settings', (e) => {
      const { prev, S } = e.detail;
      if (prev.sessionWidget !== S.sessionWidget || prev.myNickname !== S.myNickname || prev.apiKey !== S.apiKey) {
        hidden = false;
        lastData = null;
        poll();
        render();
      } else render();
    });
  });
})();
