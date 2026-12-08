/* Elovate — роутер SPA, панель, загрузка данных игроков, бейджи, авто-принятие */
(() => {
  const FZ = globalThis.FZ;
  const ext = FZ.ext;

  /* ---------- Роутер ---------- */
  const routes = [];
  let cur = null, curKey = '';
  FZ.route = (re, mod) => routes.push({ re, mod });

  async function checkRoute() {
    const path = location.pathname;
    for (const r of routes) {
      const m = path.match(r.re);
      if (m) {
        const key = r.mod.name + ':' + m[1];
        if (key !== curKey) {
          unmount();
          curKey = key;
          cur = r.mod;
          try {
            await r.mod.mount(m);
          } catch (e) {
            console.error('[Elovate]', e);
          }
        }
        return;
      }
    }
    unmount();
  }
  function unmount() {
    if (cur) {
      try { cur.unmount(); } catch (e) { /* noop */ }
    }
    cur = null;
    curKey = '';
  }
  FZ.remount = () => { unmount(); checkRoute(); };

  /* ---------- Утилиты DOM ---------- */
  FZ.link = (path) => {
    const seg = location.pathname.split('/')[1] || '';
    return (/^[a-z]{2}(-[a-z]{2})?$/i.test(seg) ? '/' + seg : '') + path;
  };
  FZ.h = (html) => {
    return FZ.frag(html.trim()).firstElementChild;
  };

  FZ.toast = (text, ms = 2600) => {
    const t = FZ.h(`<div class="fz-root fz-toast">${FZ.esc(text)}</div>`);
    document.body.appendChild(t);
    requestAnimationFrame(() => t.classList.add('fz-show'));
    setTimeout(() => {
      t.classList.remove('fz-show');
      setTimeout(() => t.remove(), 300);
    }, ms);
  };

  /* Выдвижная панель справа */
  FZ.createDrawer = ({ title, sub = '' }) => {
    const root = FZ.h(`
      <aside class="fz-root fz-drawer ${FZ.uiDrawer !== false ? 'fz-open' : ''}">
        <button class="fz-drawer-tab" title="Elovate">${FZ.brandSvg(26)}</button>
        <div class="fz-drawer-in">
          <header class="fz-drawer-head">
            <div>
              <div class="fz-drawer-title">${FZ.esc(title)}</div>
              <div class="fz-drawer-sub">${FZ.esc(sub)}</div>
            </div>
            <div class="fz-head-actions">
              <button class="fz-icon-btn" data-act="refresh" title="Обновить">⟳</button>
              <button class="fz-icon-btn" data-act="settings" title="Настройки">⚙</button>
              <button class="fz-icon-btn" data-act="close" title="Свернуть">›</button>
            </div>
          </header>
          <div class="fz-drawer-body"><div class="fz-loading"><span class="fz-spin"></span>Загружаю статистику…</div></div>
        </div>
      </aside>`);
    const body = root.querySelector('.fz-drawer-body');
    const toggle = (open) => {
      root.classList.toggle('fz-open', open);
      FZ.uiDrawer = open;
      ext.storage.local.set({ uiDrawer: open });
    };
    root.querySelector('.fz-drawer-tab').onclick = () => toggle(!root.classList.contains('fz-open'));
    root.querySelector('[data-act=close]').onclick = () => toggle(false);
    root.querySelector('[data-act=settings]').onclick = () => ext.runtime.sendMessage({ type: 'openOptions' });
    document.body.appendChild(root);
    return {
      root,
      body,
      onRefresh(fn) { root.querySelector('[data-act=refresh]').onclick = fn; },
      setSub(s) { root.querySelector('.fz-drawer-sub').textContent = s; },
      setBody(html) { FZ.setHTML(body, html); },
      destroy() { root.remove(); },
    };
  };

  FZ.hasKey = () => !!((FZ.S && FZ.S.apiKey) || FZ.BUILTIN_KEY);

  /* ---------- Автоопределение своего ника на faceit.com ---------- */
  FZ.detectMyNick = async () => {
    // 1) тот же запрос, которым сайт узнаёт залогиненного пользователя (с cookies страницы)
    const pageFetch = (globalThis.content && content.fetch) ? content.fetch.bind(content) : fetch;
    const findNick = (o, depth = 0) => {
      if (!o || typeof o !== 'object' || depth > 4) return null;
      if (typeof o.nickname === 'string' && o.nickname) return o.nickname;
      for (const k of Object.keys(o)) {
        const r = findNick(o[k], depth + 1);
        if (r) return r;
      }
      return null;
    };
    for (const url of ['https://www.faceit.com/api/users/v1/sessions/me', 'https://www.faceit.com/api/users/v1/users/me']) {
      try {
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 4000);
        const r = await pageFetch(url, { credentials: 'include', signal: ctl.signal });
        clearTimeout(t);
        if (r.ok) {
          const nick = findNick(await r.json());
          if (nick) return nick;
        }
      } catch (e) { /* пробуем дальше */ }
    }
    // 2) ссылка на свой профиль в навигации сайта (вне основного контента)
    const counts = new Map();
    for (const a of document.querySelectorAll('a[href*="/players/"]')) {
      if (a.closest('main, .fz-root')) continue;
      const m = (a.getAttribute('href') || '').match(/\/players\/([^/?#]+)/);
      if (m) counts.set(decodeURIComponent(m[1]), (counts.get(decodeURIComponent(m[1])) || 0) + 1);
    }
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return best ? best[0] : null;
  };

  FZ.errorHtml = (e) => {
    const msg = String((e && e.message) || e);
    if (msg === 'NO_KEY')
      return `<div class="fz-empty"><b>Нужен FACEIT API ключ.</b><br>Создай бесплатный ключ на developers.faceit.com (App Studio → API keys) и вставь его в настройках расширения.<br><button class="fz-btn" data-open-options>Открыть настройки</button></div>`;
    if (msg === 'RATE_LIMIT')
      return `<div class="fz-empty"><b>FACEIT временно ограничил запросы.</b><br>Подожди минуту и обнови.</div>`;
    if (msg === 'BAD_KEY') return `<div class="fz-empty"><b>Ключ API не подходит.</b><br>Проверь его в настройках.<br><button class="fz-btn" data-open-options>Открыть настройки</button></div>`;
    return `<div class="fz-empty">Не удалось загрузить данные: ${FZ.esc(msg)}</div>`;
  };
  document.addEventListener('click', (e) => {
    if (e.target.closest && e.target.closest('[data-open-options]')) ext.runtime.sendMessage({ type: 'openOptions' });
  });

  /* ---------- Данные игроков ---------- */
  const fl = (v) => (v == null || v === '' ? null : parseFloat(String(v).replace(',', '.')));

  /* Приблизительный HLTV Rating 1.0 по одному матчу */
  const hltv1 = (r) => {
    if (!r.rounds || r.k == null || r.d == null) return null;
    const R = r.rounds;
    const k5 = r.pk || 0, k4 = r.qk || 0, k3 = r.tk || 0, k2 = r.dk || 0;
    const k1 = Math.max(0, r.k - 2 * k2 - 3 * k3 - 4 * k4 - 5 * k5);
    const rmk = (k1 + 4 * k2 + 9 * k3 + 16 * k4 + 25 * k5) / R;
    return (r.k / R / 0.679 + (0.7 * (R - r.d)) / R / 0.317 + rmk / 1.277) / 2.7;
  };

  FZ.parseRecent = (items) =>
    (items || []).map((it) => {
      const s = it.stats || it;
      let ts = +s['Match Finished At'] || Date.parse(s['Updated At'] || s['Created At'] || '') || null;
      if (ts && ts < 1e12) ts *= 1000; // секунды → мс
      let score = s['Score'] || '';
      const sc = String(score).match(/(\d+)\D+(\d+)/);
      // FACEIT отдаёт счёт как «команда 1 / команда 2» — ставим свой счёт первым (победа 13 / 6, поражение 6 / 13)
      if (sc) {
        const win = String(s['Result']) === '1', a = +sc[1], b = +sc[2];
        score = (win ? a >= b : a <= b) ? `${a} / ${b}` : `${b} / ${a}`;
      }
      const r = {
        id: s['Match Id'],
        map: FZ.normMap(s['Map']) || s['Map'],
        win: String(s['Result']) === '1',
        k: fl(s['Kills']), d: fl(s['Deaths']), a: fl(s['Assists']),
        kd: fl(s['K/D Ratio']), kr: fl(s['K/R Ratio']),
        adr: fl(s['ADR']), hs: fl(s['Headshots %']),
        dk: fl(s['Double Kills']), tk: fl(s['Triple Kills']), qk: fl(s['Quadro Kills']), pk: fl(s['Penta Kills']),
        rounds: fl(s['Rounds']) || (sc ? +sc[1] + +sc[2] : null),
        score,
        ts,
      };
      r.rating = hltv1(r);
      return r;
    });

  FZ.summarize = (rows) => {
    const n = rows.length;
    if (!n) return null;
    const avg = (k) => {
      const v = rows.map((r) => r[k]).filter((x) => x != null && !isNaN(x));
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    };
    const kills = rows.reduce((a, r) => a + (r.k || 0), 0), deaths = rows.reduce((a, r) => a + (r.d || 0), 0);
    let streak = 0;
    for (const r of rows) {
      if (r.win !== rows[0].win) break;
      streak++;
    }
    return {
      n,
      wr: (rows.filter((r) => r.win).length / n) * 100,
      kd: deaths ? kills / deaths : avg('kd'),
      kr: avg('kr'), adr: avg('adr'), hs: avg('hs'), k: avg('k'), d: avg('d'), a: avg('a'),
      rating: avg('rating'),
      streak: { win: rows[0].win, n: streak },
      form: rows.slice(0, 5).map((r) => r.win),
    };
  };

  FZ.parseMaps = (stats) => {
    const out = {};
    for (const seg of (stats && stats.segments) || []) {
      if (seg.type !== 'Map') continue;
      const id = FZ.normMap(seg.label);
      if (!id) continue;
      const s = seg.stats || {};
      const m = fl(s['Matches']) || 0;
      const w = fl(s['Wins']) != null ? fl(s['Wins']) : Math.round(m * (fl(s['Win Rate %']) || 0) / 100);
      const prev = out[id] || { m: 0, w: 0, kdSum: 0 };
      prev.m += m;
      prev.w += w;
      prev.kdSum += (fl(s['Average K/D Ratio']) || 0) * m;
      out[id] = prev;
    }
    for (const id in out) {
      const o = out[id];
      o.wr = o.m ? (o.w / o.m) * 100 : null;
      o.kd = o.m ? o.kdSum / o.m : null;
    }
    return out;
  };

  const playerCache = new Map();
  FZ.resolveNick = async (nick) => FZ.api(`/players?nickname=${encodeURIComponent(nick)}`);

  /** Полная сводка по игроку (профиль + lifetime + последние N матчей) */
  FZ.loadPlayer = async (playerId, n = FZ.S.recentMatches) => {
    const key = playerId + ':' + n;
    if (playerCache.has(key)) return playerCache.get(key);
    const p = (async () => {
      const [prof, life, recent] = await Promise.allSettled([
        FZ.api(`/players/${playerId}`),
        FZ.api(`/players/${playerId}/stats/cs2`),
        FZ.api(`/players/${playerId}/games/cs2/stats?limit=${Math.min(100, n)}`),
      ]);
      if (prof.status === 'rejected') throw prof.reason;
      const P = prof.value;
      const g = (P.games && (P.games.cs2 || P.games.csgo)) || {};
      const L = life.status === 'fulfilled' ? life.value : null;
      const lt = (L && L.lifetime) || {};
      const rows = recent.status === 'fulfilled' ? FZ.parseRecent(recent.value.items) : [];
      const elo = g.faceit_elo || null;
      return {
        id: playerId,
        nickname: P.nickname,
        avatar: P.avatar,
        country: P.country,
        elo,
        level: g.skill_level || (elo ? FZ.levelFromElo(elo) : null),
        activated: P.activated_at ? Date.parse(P.activated_at) : null,
        steamId: P.steam_id_64,
        lifetime: {
          matches: fl(lt['Matches']),
          wr: fl(lt['Win Rate %']),
          kd: fl(lt['Average K/D Ratio']),
          hs: fl(lt['Average Headshots %']),
          streak: fl(lt['Longest Win Streak']),
        },
        maps: FZ.parseMaps(L),
        rows,
        recent: FZ.summarize(rows),
      };
    })();
    playerCache.set(key, p);
    p.catch(() => playerCache.delete(key));
    setTimeout(() => playerCache.delete(key), 3 * 60e3);
    return p;
  };
  FZ.clearPlayerCache = () => playerCache.clear();
  /* ±Elo по матчам: Map(matchId → разница). 1) stats API — Elo после каждого матча, разница соседних записей;
     2) запасной путь — Elo на начало матча из комнаты: разница = начало следующего − начало этого,
     для самого свежего — текущий Elo − начало. Общий для профиля и виджета «Сегодня». */
  FZ.eloDeltas = async (pid, rowsIn, curElo) => {
    const d = new Map();
    const r = await FZ.ext.runtime.sendMessage({ type: 'eloHist', id: pid, size: 60 }).catch(() => null);
    const a = ((r && r.items) || []).filter((x) => Number.isFinite(x.elo)).sort((x, y) => y.ts - x.ts);
    for (let i = 0; i < a.length - 1; i++) d.set(a[i].id, a[i].elo - a[i + 1].elo);
    const rows = (rowsIn || []).slice().sort((x, y) => (y.ts || 0) - (x.ts || 0));
    if (rows.some((m) => !d.has(m.id))) {
      const me = await FZ.ext.runtime.sendMessage({ type: 'matchElo', ids: rows.slice(0, 40).map((m) => m.id), pid }).catch(() => null);
      const pre = (me && me.elo) || {};
      rows.forEach((m, i) => {
        if (d.has(m.id) || !Number.isFinite(pre[m.id])) return;
        const after = i === 0 ? curElo : pre[rows[i - 1].id];
        if (Number.isFinite(after)) d.set(m.id, after - pre[m.id]);
      });
    }
    return d;
  };
  /* размер пати каждого игрока по матчам: { matchId: { playerId: 1..5 } } (кэш в background) */
  FZ.loadParties = (ids) => FZ.ext.runtime.sendMessage({ type: 'parties', ids }).then((r) => (r && r.data) || {});

  /* шрифты Elovate для панелей на странице (файлы — web_accessible_resources) */
  (function injectFonts() {
    if (document.getElementById('fz-fonts')) return;
    try {
      const u = (f) => FZ.ext.runtime.getURL('fonts/' + f);
      const CYR = 'U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116';
      const LAT = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';
      const ff = (fam, base, w, weight) => ['latin', 'cyrillic'].map((sub) => `@font-face{font-family:'${fam}';font-display:swap;font-weight:${weight};src:url('${u(`${base}-${sub}-${w}-normal.woff2`)}') format('woff2');unicode-range:${sub === 'latin' ? LAT : CYR}}`).join('');
      const st = document.createElement('style');
      st.id = 'fz-fonts';
      st.textContent = ff('Elovate Display', 'unbounded', 'wght', '200 900') + ff('Elovate Sans', 'inter', 'wght', '100 900') + ff('Elovate Mono', 'jetbrains-mono', '500', '500');
      (document.head || document.documentElement).appendChild(st);
    } catch (e) { /* noop */ }
  })();

  /* ---------- Ваша история (для «вместе / против») ---------- */
  let myHist = null;
  FZ.loadMyHistory = (onProgress) => {
    const nick = (FZ.S.myNickname || '').trim();
    if (!nick) return Promise.resolve(null);
    const depth = Math.max(100, Math.min(1000, FZ.S.historyDepth || 300));
    const key = nick.toLowerCase() + ':' + depth;
    if (myHist && myHist.key === key && Date.now() - myHist.t < 5 * 60e3) return myHist.p;
    const p = (async () => {
      const me = await FZ.resolveNick(nick);
      const items = [];
      const stats = new Map();
      for (let off = 0; off < depth; off += 100) {
        const lim = Math.min(100, depth - off);
        const [h, st] = await Promise.all([
          FZ.api(`/players/${me.player_id}/history?game=cs2&offset=${off}&limit=${lim}`),
          FZ.api(`/players/${me.player_id}/games/cs2/stats?offset=${off}&limit=${lim}`).catch(() => ({ items: [] })),
        ]);
        items.push(...(h.items || []));
        FZ.parseRecent(st.items).forEach((r) => stats.set(r.id, r));
        if (onProgress) onProgress(items.length);
        if ((h.items || []).length < lim) break;
      }
      return { me, items, stats };
    })();
    myHist = { key, t: Date.now(), p };
    p.catch(() => (myHist = null));
    return p;
  };

  /** Матчи из вашей истории, где был игрок pid: вместе или против */
  FZ.sharedWith = (hist, pid) => {
    const out = [];
    if (!hist) return out;
    const meId = hist.me.player_id;
    for (const it of hist.items) {
      const t = it.teams || {};
      let mine = null, theirs = null;
      for (const k of ['faction1', 'faction2']) {
        const pl = (t[k] && (t[k].players || t[k].roster)) || [];
        if (pl.some((x) => x.player_id === meId)) mine = k;
        if (pl.some((x) => x.player_id === pid)) theirs = k;
      }
      if (!mine || !theirs) continue;
      const winner = it.results && it.results.winner;
      out.push({
        id: it.match_id,
        ts: (it.finished_at || it.started_at || 0) * 1000,
        together: mine === theirs,
        win: winner ? winner === mine : null,
        my: hist.stats.get(it.match_id) || null,
      });
    }
    return out;
  };

  FZ.smurfFlags = (pl) => {
    if (!FZ.S.smurfDetector || !pl) return [];
    const f = [];
    const m = pl.lifetime.matches || 0;
    const ageDays = pl.activated ? (Date.now() - pl.activated) / 864e5 : null;
    if (m && m < 150 && pl.recent && pl.recent.kd >= 1.35) f.push('мало матчей + высокий K/D');
    if (m && m < 200 && pl.elo >= 2000) f.push('быстрый рост Elo');
    if (ageDays != null && ageDays < 60 && pl.elo >= 1700) f.push('свежий аккаунт');
    return f;
  };

  FZ.kdClass = (kd) => (kd == null ? '' : kd >= 1.2 ? 'fz-good' : kd < 0.9 ? 'fz-bad' : 'fz-mid');
  FZ.wrClass = (wr) => (wr == null ? '' : wr >= 55 ? 'fz-good' : wr < 45 ? 'fz-bad' : 'fz-mid');
  FZ.formHtml = (form) =>
    `<span class="fz-form">${(form || []).map((w) => `<i class="${w ? 'fz-w' : 'fz-l'}">${w ? 'W' : 'L'}</i>`).join('')}</span>`;

  /* Бейджи рядом с никами на странице (best-effort, FACEIT часто меняет вёрстку) */
  FZ.badgeNicknames = (map, scope) => {
    if (!scope) return;
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const t = n.nodeValue.trim();
        return t && t.length <= 32 && map.has(t) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const n of nodes) {
      const host = n.parentElement;
      if (!host || host.closest('.fz-root')) continue;
      const next = host.nextElementSibling;
      if (next && next.classList.contains('fz-badge')) continue;
      const b = FZ.h(map.get(n.nodeValue.trim()));
      host.insertAdjacentElement('afterend', b);
    }
  };

  /* ---------- Найден матч: звук, уведомление, авто-принятие ---------- */
  let acceptSeen = null;
  function beep() {
    try {
      const ac = new AudioContext();
      [0, 0.18, 0.36].forEach((t, i) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine';
        o.frequency.value = [880, 1175, 1568][i];
        g.gain.setValueAtTime(0.0001, ac.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.16);
        o.connect(g).connect(ac.destination);
        o.start(ac.currentTime + t);
        o.stop(ac.currentTime + t + 0.17);
      });
      setTimeout(() => ac.close(), 1000);
    } catch (e) { /* noop */ }
  }
  const ACCEPT_RE = /^(accept|accept match|принять|принять матч|прийняти|aceptar|akzeptieren|accepter)$/i;
  // та же кнопка «Принять» есть у приглашений в пати и заявок в друзья — их не трогаем
  const MATCH_RE = /матч найден|матч готов|найден матч|match found|match ready|ready to play/i;
  const INVITE_RE = /пати|party|приглаш|запрош|invit|групп|group|лобби|lobby|друз|друг|friend|заявк|request/i;
  function isInvite(b) {
    let c = b.parentElement;
    for (let i = 0; i < 8 && c && c !== document.body; i++, c = c.parentElement) {
      const t = (c.textContent || '').slice(0, 400);
      if (MATCH_RE.test(t)) return false; // ближе к кнопке нашли «матч найден» — это матч
      if (INVITE_RE.test(t)) return true;
      if (c.matches('[role="dialog"], [aria-modal="true"]')) break;
    }
    return false;
  }
  function findAccept() {
    for (const b of document.querySelectorAll('button, [role="button"]')) {
      if (b.closest('.fz-root') || b.disabled) continue;
      const t = (b.textContent || '').trim();
      if (t.length < 30 && ACCEPT_RE.test(t) && b.offsetParent !== null && !isInvite(b)) return b;
    }
    return null;
  }
  setInterval(() => {
    const S = FZ.S;
    if (!S || (!S.autoAccept && !S.matchNotify && !S.matchSound)) return;
    const btn = findAccept();
    if (!btn) {
      acceptSeen = null;
      return;
    }
    if (acceptSeen === btn) return;
    acceptSeen = btn;
    if (S.matchSound) beep();
    if (S.matchNotify && document.hidden)
      ext.runtime.sendMessage({ type: 'notify', title: FZ.t('Матч найден!'), message: FZ.t(S.autoAccept ? 'Принимаю автоматически…' : 'Не забудь принять матч') });
    if (S.autoAccept) {
      setTimeout(() => {
        if (btn.isConnected && !btn.disabled) {
          btn.click();
          FZ.toast('Elovate: матч принят');
        }
      }, 700 + Math.random() * 900);
    }
  }, 1000);

  /* ---------- Автоконнект к серверу ---------- */
  const CONNECT_RE = /^(connect|connect to server|join server|подключиться|подключиться к серверу|підключитися|підключитися до сервера|присоединиться|conectar|verbinden|se connecter)$/i;
  function findConnect() {
    for (const a of document.querySelectorAll('a[href^="steam://"]')) {
      if (!a.closest('.fz-root') && a.offsetParent !== null) return a;
    }
    for (const b of document.querySelectorAll('button, a, [role="button"]')) {
      if (b.closest('.fz-root') || b.disabled || b.getAttribute('aria-disabled') === 'true') continue;
      const t = (b.textContent || '').trim();
      if (t.length < 40 && CONNECT_RE.test(t) && b.offsetParent !== null) return b;
    }
    return null;
  }
  let connectTimer = null;
  let connected = null;
  setInterval(async () => {
    const S = FZ.S;
    if (!S || !S.autoConnect || connectTimer) return;
    const m = location.pathname.match(/\/cs2\/room\/([0-9a-z-]{8,})/i);
    if (!m) return;
    const id = m[1];
    if (!connected) connected = (await ext.storage.local.get('fzConnected')).fzConnected || [];
    if (connected.includes(id)) return;
    const btn = findConnect();
    if (!btn) return;
    const delay = Math.max(0, +S.autoConnectDelay || 0);
    FZ.toast(`${FZ.t('Elovate: сервер готов — подключаюсь')}${delay ? ` ${FZ.t('через')} ${delay} ${FZ.t('сек')}` : ''}…${delay === 7 ? ' ✨' : ''}`, Math.max(2000, delay * 1000)); // 7 — на удачу
    if (S.matchNotify && document.hidden) ext.runtime.sendMessage({ type: 'notify', title: FZ.t('Сервер готов'), message: FZ.t('Подключаюсь к матчу…') });
    if (S.matchSound) beep();
    connectTimer = setTimeout(() => {
      connectTimer = null;
      const b = btn.isConnected ? btn : findConnect();
      if (!b || location.pathname.indexOf(id) < 0) return;
      connected = [id, ...connected.filter((x) => x !== id)].slice(0, 30);
      ext.storage.local.set({ fzConnected: connected });
      b.click();
    }, delay * 1000);
  }, 1000);

  /* ---------- Старт ---------- */
  FZ.ready.then(async () => {
    FZ.uiDrawer = (await ext.storage.local.get('uiDrawer')).uiDrawer;
    // ник не указан (или был определён автоматически) — определяем и проверяем через API
    const autoNick = async () => {
      if (FZ.S.myNickname && !FZ.S.nickAuto) return;
      const nick = await FZ.detectMyNick();
      if (!nick || nick === FZ.S.myNickname || !FZ.hasKey()) return;
      try {
        const p = await FZ.resolveNick(nick);
        await FZ.saveSettings({ myNickname: p.nickname, nickAuto: true });
        FZ.toast(`Elovate: узнал тебя — ${p.nickname}`);
      } catch (e) { /* не нашли — оставим поле пустым */ }
    };
    setTimeout(autoNick, 2500);
    let last = '';
    setInterval(() => {
      if (location.pathname !== last) {
        last = location.pathname;
        checkRoute();
      }
    }, 400);
    FZ.bus.addEventListener('settings', (e) => {
      const { prev, S } = e.detail;
      const keys = ['apiKey', 'myNickname', 'statsEnabled', 'statsView', 'showShared', 'recentMatches', 'profileStats', 'historyDepth',
        'levelStyle', 'levelIconsEnabled', 'showEloGain', 'inlineBadges', 'smurfDetector', 'vetoMode', 'hideNativeStats', 'tidyProfile', 'vetoEnabled', 'vetoHideDropped', 'mrStyle', 'partyDetect'];
      if (keys.some((k) => prev[k] !== S[k])) {
        FZ.clearPlayerCache();
        FZ.remount();
      }
    });
  });
})();
