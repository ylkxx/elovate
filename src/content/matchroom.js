/* Elovate — статистика матчрума: встраивается прямо в карточки игроков FACEIT (как Repeek)
   или выводится в боковой панели (режим «panel» / запасной вариант) */
(() => {
  const FZ = globalThis.FZ;
  const STATUS = {
    VOTING: 'Вето карт', CONFIGURING: 'Настройка сервера', READY: 'Готов', ONGOING: 'Идёт матч',
    FINISHED: 'Завершён', CANCELLED: 'Отменён', CHECK_IN: 'Чек-ин', SUBSTITUTION: 'Замены', CAPTAIN_PICK: 'Пик игроков',
  };
  const ICON_WITH = '<svg viewBox="0 0 24 24" width="13" height="13"><path fill="currentColor" d="M11 6 8.5 3.5 2 10l2.5 2.5 1-1 5 5a1.5 1.5 0 0 0 2.1-2.1l.4.4a1.5 1.5 0 0 0 2.1-2.1l.4.4a1.5 1.5 0 0 0 2.1-2.1L22 7l-3.5-3.5L14 8l-1.5-1.5L11 6Z"/></svg>';
  const ICON_VS = '<svg viewBox="0 0 24 24" width="13" height="13"><path fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" d="M4 4l10 10M20 4 10 14M6 18l3-3M18 18l-3-3M4 20l2-2M20 20l-2-2"/></svg>';

  const M = {
    name: 'matchroom',
    alive: false,
    drawer: null,
    timers: [],
    state: null,
    v: 0,
    anchored: false,

    async mount(m) {
      const S = FZ.S;
      this.alive = true;
      this.anchored = false;
      this.matchId = m[1];
      if (S.vetoEnabled || S.vetoHideDropped) FZ.veto.start();
      if (!S.statsEnabled) return;
      if (S.statsView === 'panel') this.openDrawer();
      await this.load();
    },

    unmount() {
      this.alive = false;
      FZ.veto.stop();
      this.timers.forEach(clearInterval);
      this.timers = [];
      if (this.drawer) this.drawer.destroy();
      this.drawer = null;
      this.state = null;
      FZ.matchCtx = null;
      document.querySelectorAll('.fz-badge, .fz-pstrip, .fz-tstrip, .fz-mapcard').forEach((b) => b.remove());
    },

    openDrawer() {
      if (this.drawer) return;
      const id = this.matchId;
      this.drawer = FZ.createDrawer({ title: 'Матчрум', sub: id.length > 18 ? id.slice(0, 18) + '…' : id });
      this.drawer.onRefresh(() => {
        FZ.clearPlayerCache();
        this.load();
      });
      this.drawer.body.addEventListener('click', (e) => this.onClick(e));
      if (this.state) this.renderPanel();
    },

    setLoading(text) {
      if (this.drawer) this.drawer.setBody(`<div class="fz-loading"><span class="fz-spin"></span><span>${FZ.esc(text)}</span></div>`);
    },

    showError(e) {
      if (!this.drawer) this.openDrawer();
      this.drawer.root.classList.add('fz-open');
      this.drawer.setBody(FZ.errorHtml(e));
    },

    /* ---------- загрузка данных ---------- */
    async load() {
      this.timers.forEach(clearInterval);
      this.timers = [];
      this.setLoading('Загружаю матч…');
      let match;
      try {
        match = await FZ.api(`/matches/${this.matchId}`);
      } catch (e) {
        if (this.alive) this.showError(e);
        return;
      }
      const facs = ['faction1', 'faction2'].map((k) => (match.teams && match.teams[k]) || {});
      const rosters = facs.map((f) => f.roster || f.players || []);
      const all = rosters.flat();
      let done = 0;
      this.setLoading(`Загружаю игроков… 0/${all.length}`);
      const res = await Promise.all(
        all.map((p) =>
          FZ.loadPlayer(p.player_id)
            .catch((e) => ({ id: p.player_id, nickname: p.nickname, level: p.game_skill_level, avatar: p.avatar, error: String(e.message || e), lifetime: {}, maps: {}, rows: [] }))
            .finally(() => {
              done++;
              const sp = this.drawer && this.drawer.body.querySelector('.fz-loading span:last-child');
              if (sp) sp.textContent = `Загружаю игроков… ${done}/${all.length}`;
            })
        )
      );
      if (!this.alive) return;
      if (res.length && res.every((r) => r.error) && /KEY/.test(res[0].error)) {
        this.showError(new Error(res[0].error));
        return;
      }
      const byId = new Map(res.map((r) => [r.id, r]));
      const myNick = (FZ.S.myNickname || '').trim().toLowerCase();
      const teams = facs.map((f, i) => {
        const players = rosters[i].map((p) => byId.get(p.player_id)).filter(Boolean);
        const elos = players.map((p) => p.elo).filter(Boolean);
        return {
          key: 'faction' + (i + 1),
          name: f.name || `Команда ${i + 1}`,
          players,
          avg: elos.length ? elos.reduce((a, b) => a + b, 0) / elos.length : null,
          mine: !!myNick && players.some((p) => (p.nickname || '').toLowerCase() === myNick),
        };
      });
      const mapAgg = teams.map((t) => {
        const agg = {};
        for (const p of t.players) {
          for (const [id, s] of Object.entries(p.maps || {})) {
            const a = (agg[id] = agg[id] || { m: 0, w: 0 });
            a.m += s.m;
            a.w += s.w;
          }
        }
        for (const id in agg) agg[id].wr = agg[id].m ? (agg[id].w / agg[id].m) * 100 : null;
        return agg;
      });
      const myIdx = teams.findIndex((t) => t.mine);
      let mapScores = null;
      if (myIdx >= 0) {
        mapScores = {};
        const us = mapAgg[myIdx], them = mapAgg[1 - myIdx];
        for (const mp of FZ.MAPS) {
          const u = us[mp.id], t = them[mp.id];
          const uwr = u && u.m >= 5 ? u.wr : 42;
          const twr = t && t.m >= 5 ? t.wr : 50;
          const exp = u ? Math.min(1, u.m / 150) : 0;
          mapScores[mp.id] = twr - uwr - exp * 6;
        }
      }
      this.state = { match, teams, mapAgg, myIdx, shared: null, party: FZ.S.partyDetect ? this.findParties(teams) : new Map() };
      FZ.matchCtx = { match, teams, mapAgg, myIdx, mapScores };
      this.v++;
      if (this.drawer) this.renderPanel();
      if (FZ.S.statsView === 'inline') this.startInline();
      else this.startBadges();
      this.loadShared();
      if (!['FINISHED', 'CANCELLED'].includes(match.status)) {
        this.timers.push(
          setInterval(async () => {
            try {
              const mm = await FZ.api(`/matches/${this.matchId}`);
              if (!this.alive || !this.state) return;
              const oldPick = this.pick();
              this.state.match = mm;
              if (this.pick() !== oldPick) this.v++;
              if (this.drawer) {
                const head = this.drawer.body.querySelector('.fz-match-head');
                if (head) head.replaceWith(FZ.h(this.headHtml()));
              }
            } catch (e) { /* noop */ }
          }, 25000)
        );
      }
    },

    async loadShared() {
      if (!FZ.S.showShared || !FZ.S.myNickname) return;
      try {
        const hist = await FZ.loadMyHistory();
        if (!this.alive || !this.state || !hist) return;
        const map = new Map();
        for (const t of this.state.teams) {
          for (const p of t.players) {
            if (p.id === hist.me.player_id) continue;
            const sh = FZ.sharedWith(hist, p.id);
            const tg = sh.filter((x) => x.together), ag = sh.filter((x) => !x.together);
            map.set(p.id, {
              with: tg.length, withW: tg.filter((x) => x.win).length,
              vs: ag.length, vsW: ag.filter((x) => x.win).length,
              scanned: hist.items.length,
            });
          }
        }
        this.state.shared = map;
        this.v++;
        if (this.drawer) this.renderPanel();
      } catch (e) { /* без истории просто не показываем */ }
    },

    /* Пати: тиммейты, у которых ≥3 общих недавних матча с одинаковым результатом (играли в одной команде) */
    findParties(teams) {
      const out = new Map();
      let letter = 0;
      teams.forEach((t) => {
        const ps = t.players.filter((p) => p.rows && p.rows.length);
        const parent = new Map(ps.map((p) => [p.id, p.id]));
        const find = (x) => (parent.get(x) === x ? x : find(parent.get(x)));
        for (let i = 0; i < ps.length; i++) {
          const mi = new Map(ps[i].rows.map((r) => [r.id, r.win]));
          for (let j = i + 1; j < ps.length; j++) {
            let same = 0;
            for (const r of ps[j].rows) if (mi.has(r.id) && mi.get(r.id) === r.win) same++;
            if (same >= 3) parent.set(find(ps[i].id), find(ps[j].id));
          }
        }
        const groups = new Map();
        for (const p of ps) {
          const g = find(p.id);
          if (!groups.has(g)) groups.set(g, []);
          groups.get(g).push(p.id);
        }
        for (const ids of groups.values()) {
          if (ids.length < 2) continue;
          const label = 'ABCDEFGH'[letter % 8];
          ids.forEach((id) => out.set(id, { label, idx: letter % 4, size: ids.length }));
          letter++;
        }
      });
      return out;
    },
    partySummary(i) {
      const seen = new Map();
      for (const p of this.state.teams[i].players) {
        const pt = this.state.party.get(p.id);
        if (pt) seen.set(pt.label, pt.size);
      }
      const solo = this.state.teams[i].players.length - [...seen.values()].reduce((a, b) => a + b, 0);
      if (!seen.size) return '';
      return [...seen.values()].sort((a, b) => b - a).join('+') + (solo > 0 ? '+' + Array(solo).fill(1).join('+') : '');
    },

    pick() {
      const mv = this.state && this.state.match.voting;
      return (mv && mv.map && mv.map.pick && mv.map.pick[0]) || null;
    },
    eloGain(i) {
      const [A, B] = this.state.teams;
      if (!A.avg || !B.avg) return null;
      const ch = FZ.eloChange(A.avg, B.avg);
      return i === 0 ? { win: ch.win, loss: ch.loss, p: ch.p } : { win: ch.loss, loss: ch.win, p: 1 - ch.p };
    },

    /* ---------- общие кусочки разметки ---------- */
    tagsHtml(p) {
      const out = [];
      const pt = this.state.party && this.state.party.get(p.id);
      if (pt) out.push(`<span class="fz-tag fz-party fz-party-${pt.idx}" title="Вероятно, играют вместе (пати из ${pt.size}) — по общим недавним матчам">👥 ${pt.label}</span>`);
      const sh = this.state.shared && this.state.shared.get(p.id);
      if (sh && sh.with) out.push(`<span class="fz-tag fz-tag-with" title="Вы играли вместе: ${sh.withW}W–${sh.with - sh.withW}L (из ${sh.scanned} ваших последних матчей)">${ICON_WITH}${sh.with}</span>`);
      if (sh && sh.vs) out.push(`<span class="fz-tag fz-tag-vs" title="Вы играли против: ${sh.vsW}W–${sh.vs - sh.vsW}L (из ${sh.scanned} ваших последних матчей)">${ICON_VS}${sh.vs}</span>`);
      const r = p.recent;
      if (r && r.streak && r.streak.n >= 2)
        out.push(`<span class="fz-tag ${r.streak.win ? 'fz-good' : 'fz-bad'}" title="Текущая серия">${r.streak.win ? '↗' : '↘'}${r.streak.n}</span>`);
      const pick = this.pick();
      if (pick && p.maps && p.maps[pick])
        out.push(`<span class="fz-tag ${FZ.wrClass(p.maps[pick].wr)}" title="WR на ${FZ.esc(FZ.mapName(pick))} за всё время">${FZ.esc(FZ.mapName(pick))} ${FZ.pct(p.maps[pick].wr)} · ${p.maps[pick].m}</span>`);
      const flags = FZ.smurfFlags(p);
      if (flags.length) out.push(`<span class="fz-tag fz-mid" title="${FZ.esc(flags.join(', '))}">⚠ smurf?</span>`);
      return out.join('');
    },

    /* ---------- ВСТРАИВАНИЕ В СТРАНИЦУ ---------- */
    stripHtml(p) {
      if (p.error) return `<div class="fz-root fz-pstrip" data-pid="${FZ.esc(p.id)}" data-v="${this.v}"><div class="fz-ps-top"><span>Elovate · нет данных</span></div></div>`;
      const r = p.recent || {};
      const cell = (val, label, cls = '') => `<div class="${cls}"><b>${val}</b><em>${label}</em></div>`;
      const kda = r.k != null ? `${Math.round(r.k)}/${Math.round(r.d)}/${Math.round(r.a)}` : '—';
      return `<div class="fz-root fz-pstrip" data-pid="${FZ.esc(p.id)}" data-v="${this.v}">
        <div class="fz-ps-top"><span>Последние ${r.n || 0} матчей ${FZ.formHtml(r.form)}</span><span class="fz-ps-tags">${this.tagsHtml(p)}</span></div>
        <div class="fz-ps-grid">
          ${cell(p.lifetime.matches != null ? p.lifetime.matches.toLocaleString('ru-RU') : '—', 'Матчи')}
          ${cell(FZ.pct(r.wr), 'WR', FZ.wrClass(r.wr))}
          ${cell(FZ.num(r.rating), 'Rating~', r.rating == null ? '' : r.rating >= 1.1 ? 'fz-good' : r.rating < 0.9 ? 'fz-bad' : '')}
          ${cell(kda, 'K/D/A')}
          ${cell(FZ.num(r.kd), 'K/D', FZ.kdClass(r.kd))}
          ${cell(FZ.num(r.kr), 'K/R')}
          ${cell(FZ.num(r.adr, 1), 'ADR')}
          ${cell(FZ.pct(r.hs), 'HS')}
        </div>
      </div>`;
    },

    teamStripHtml(i) {
      const t = this.state.teams[i];
      const g = this.eloGain(i);
      return `<div class="fz-root fz-tstrip ${i === this.state.myIdx ? 'fz-mine' : ''}" data-team="${i}" data-v="${this.v}">
        ${i === this.state.myIdx ? '<span class="fz-you">ВЫ</span>' : ''}
        <span>ср. Elo <b>${t.avg ? Math.round(t.avg) : '—'}</b></span>
        ${this.partySummary(i) ? `<span title="Состав по пати">👥 <b>${this.partySummary(i)}</b></span>` : ''}
        ${FZ.S.showEloGain && g ? `<span>победа <b class="fz-good">+${g.win}</b></span><span>поражение <b class="fz-bad">−${g.loss}</b></span><span>шанс <b>${Math.round(g.p * 100)}%</b></span>` : ''}
      </div>`;
    },

    mapCardHtml() {
      const S = FZ.S;
      return `<div class="fz-root fz-mapcard" data-v="${this.v}">
        <div class="fz-mc-head"><b class="fz-brandline">${FZ.brandSvg(16)} Карты</b><span class="fz-muted">WR команд за всё время</span></div>
        ${this.mapsTable()}
        ${S.vetoEnabled ? `<div class="fz-veto-status">Автобан: ${S.vetoAction === 'auto' ? 'авто' : 'подсказка'} · ${S.vetoMode === 'smart' ? 'по статистике' : 'по списку'} — <span data-veto>${FZ.esc(FZ.vetoStatus || 'жду вето')}</span></div>` : ''}
        <div class="fz-mc-foot"><button class="fz-mini-btn" data-act="copy">Скопировать составы</button><button class="fz-mini-btn" data-act="panel">Открыть панель</button></div>
      </div>`;
    },

    /* Находим колонки команд и карточки игроков по никам (без привязки к классам FACEIT) */
    findLayout() {
      const scope = document.querySelector('main') || document.body;
      const nickInfo = new Map();
      this.state.teams.forEach((t, i) => t.players.forEach((p) => p.nickname && nickInfo.set(p.nickname, { i, p })));
      const occ = [];
      const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
        acceptNode(n) {
          const t = n.nodeValue.trim();
          return t && t.length <= 32 && nickInfo.has(t) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        },
      });
      while (walker.nextNode()) {
        const n = walker.currentNode;
        const el = n.parentElement;
        if (!el || el.closest('.fz-root, .fz-drawer')) continue;
        const nick = n.nodeValue.trim();
        occ.push({ el, nick, i: nickInfo.get(nick).i });
      }
      if (!occ.length) return null;
      const nicksIn = (a) => {
        const same = new Set(), other = new Set();
        return (i) => {
          for (const q of occ) if (a.contains(q.el)) (q.i === i ? same : other).add(q.nick);
          return { same: same.size, other: other.size };
        };
      };
      const cols = [null, null];
      for (const i of [0, 1]) {
        const need = Math.max(2, this.state.teams[i].players.length - 1);
        const votes = new Map();
        for (const o of occ) {
          if (o.i !== i) continue;
          let a = o.el;
          while (a && a !== document.body) {
            const c = nicksIn(a)(i);
            if (c.other > 0) break;
            if (c.same >= need) {
              votes.set(a, (votes.get(a) || 0) + 1);
              break;
            }
            a = a.parentElement;
          }
        }
        let best = null, bv = 0;
        for (const [a, v] of votes) if (v > bv) { best = a; bv = v; }
        cols[i] = best;
      }
      const players = [];
      for (const i of [0, 1]) {
        const col = cols[i];
        if (!col) continue;
        for (const p of this.state.teams[i].players) {
          // на вето у капитана бывает скрытый дубль ника — берём видимый
          const mine = occ.filter((q) => q.nick === p.nickname && col.contains(q.el));
          const o = mine.find((q) => q.el.getClientRects().length) || mine[0];
          if (!o) continue;
          let c = o.el;
          while (c.parentElement && c.parentElement !== col) {
            const par = c.parentElement;
            const set = new Set(occ.filter((q) => par.contains(q.el)).map((q) => q.nick));
            if (set.size > 1) break;
            c = par;
          }
          players.push({ p, i, el: c });
        }
        // ник в Open API бывает устаревшим (переименовался, замена) — тогда карточку не найти по тексту.
        // Оставшихся игроков раздаём по оставшимся карточкам колонки (с аватаркой) в порядке страницы.
        const lost = this.state.teams[i].players.filter((p) => !players.some((x) => x.p === p));
        if (lost.length) {
          const used = new Set(players.filter((x) => x.i === i).map((x) => x.el));
          const free = [...col.children].filter((k) => !used.has(k) && !k.classList.contains('fz-root') && k.querySelector('img') && (k.textContent || '').length < 120 && k.getBoundingClientRect().height > 40);
          lost.forEach((p, k) => free[k] && players.push({ p, i, el: free[k] }));
        }
      }
      // порядок как на странице, а не как в API: полоска команды встаёт перед верхней карточкой
      players.sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
      let center = null;
      if (cols[0] && cols[1]) {
        let lca = cols[0].parentElement;
        while (lca && !lca.contains(cols[1])) lca = lca.parentElement;
        if (lca) {
          const kids = [...lca.children];
          const i0 = kids.findIndex((k) => k.contains(cols[0])), i1 = kids.findIndex((k) => k.contains(cols[1]));
          const between = kids.slice(Math.min(i0, i1) + 1, Math.max(i0, i1)).filter((k) => !k.classList.contains('fz-root'));
          center = between[0] || null;
        }
      }
      // игроки стоят в ряд (вкладка «Статистика», карусель) — полоски туда не вставляем
      for (const i of [0, 1]) {
        const rs = players.filter((x) => x.i === i).map((x) => x.el.getBoundingClientRect()).filter((r) => r.width);
        const horizontal = rs.some((a, k) => rs.some((b, j) => j > k && Math.abs(a.top - b.top) < 12 && Math.abs(a.left - b.left) > 30));
        if (horizontal) {
          for (let k = players.length - 1; k >= 0; k--) if (players[k].i === i) players.splice(k, 1);
          cols[i] = null;
        }
      }
      if (!cols[0] || !cols[1]) center = null;
      return { cols, players, center };
    },

    isOverview() {
      // встраиваемся только во вкладку «Обзор»; на «Статистике» (/scoreboard) и др. — не трогаем вёрстку
      return !/\/(scoreboard|stats|statistics|duels|equipment|matches-distribution)(\/|$)/i.test(location.pathname);
    },

    clearInline() {
      document.querySelectorAll('.fz-pstrip, .fz-tstrip, .fz-mapcard').forEach((n) => n.remove());
    },

    syncInline() {
      if (!this.alive || !this.state) return;
      if (!this.isOverview()) {
        this.clearInline();
        this.anchored = true; // не открываем запасную панель на других вкладках
        return;
      }
      const L = this.findLayout();
      if (!L || !L.players.length) {
        if (L) this.clearInline();
        return;
      }
      this.anchored = true;
      const v = String(this.v);
      const keep = new Set();
      const place = (anchor, where, html, selector) => {
        const sib = where === 'after' ? anchor.nextElementSibling : anchor.previousElementSibling;
        if (sib && sib.matches(selector)) {
          keep.add(sib);
          if (sib.dataset.v === v) return sib;
          const n = FZ.h(html);
          sib.replaceWith(n);
          keep.add(n);
          return n;
        }
        const n = FZ.h(html);
        anchor.insertAdjacentElement(where === 'after' ? 'afterend' : 'beforebegin', n);
        keep.add(n);
        return n;
      };
      for (const { p, el } of L.players) place(el, 'after', this.stripHtml(p), `.fz-pstrip[data-pid="${String(p.id).replace(/"/g, '')}"]`);
      for (const i of [0, 1]) {
        const first = L.players.find((x) => x.i === i);
        if (first) place(first.el, 'before', this.teamStripHtml(i), `.fz-tstrip[data-team="${i}"]`);
      }
      if (L.center) {
        let card = L.center.querySelector(':scope > .fz-mapcard');
        if (!card || card.dataset.v !== v) {
          if (card) card.remove();
          card = FZ.h(this.mapCardHtml());
          card.addEventListener('click', (e) => this.onClick(e));
          L.center.appendChild(card);
        }
        keep.add(card);
        const vs = card.querySelector('[data-veto]');
        if (vs && FZ.vetoStatus && vs.textContent !== FZ.vetoStatus) vs.textContent = FZ.vetoStatus;
      }
      document.querySelectorAll('.fz-pstrip, .fz-tstrip, .fz-mapcard').forEach((n) => keep.has(n) || n.remove());
    },

    startInline() {
      this.syncInline();
      const started = Date.now();
      this.timers.push(
        setInterval(() => {
          try { this.syncInline(); } catch (e) { console.error('[Elovate]', e); }
          // вёрстка не распознана — показываем панель, чтобы статистика не пропала
          if (!this.anchored && !this.drawer && Date.now() - started > 10000) {
            this.openDrawer();
            FZ.toast('Elovate: не нашёл карточки игроков — статистика в панели справа');
          }
        }, 1200)
      );
    },

    /* ---------- РЕЖИМ ПАНЕЛИ ---------- */
    headHtml() {
      const { match, teams, myIdx } = this.state;
      const pick = this.pick();
      const loc = match.voting && match.voting.location && match.voting.location.pick && match.voting.location.pick[0];
      const score = match.results && match.results.score;
      const teamBlock = (t, i) => {
        const g = this.eloGain(i);
        const lvl = t.avg ? FZ.levelFromElo(Math.round(t.avg)) : null;
        return `<div class="fz-team-h ${i === myIdx ? 'fz-mine' : ''}">
          <div class="fz-team-name">${i === myIdx ? '<span class="fz-you">ВЫ</span>' : ''}${FZ.esc(t.name)}</div>
          <div class="fz-team-elo">${lvl ? FZ.lvl(lvl, 20) : ''}<b>${t.avg ? Math.round(t.avg) : '—'}</b><small>ср. Elo</small></div>
          ${FZ.S.showEloGain && g ? `<div class="fz-gain"><span class="fz-good">+${g.win}</span><span class="fz-bad">−${g.loss}</span></div>` : ''}
          ${score ? `<div class="fz-score">${FZ.esc(score[t.key] ?? '')}</div>` : ''}
        </div>`;
      };
      const g0 = this.eloGain(0);
      const pA = g0 ? Math.round(g0.p * 100) : 50;
      return `<section class="fz-card fz-match-head">
        <div class="fz-vs">${teamBlock(teams[0], 0)}<div class="fz-vs-mid">VS</div>${teamBlock(teams[1], 1)}</div>
        ${g0 ? `<div class="fz-prob" title="Шанс победы по Elo"><i style="width:${pA}%"></i></div>
        <div class="fz-prob-l"><span>${pA}%</span><span>шанс по Elo</span><span>${100 - pA}%</span></div>` : ''}
        <div class="fz-meta">
          <span class="fz-chip">${FZ.esc(STATUS[match.status] || match.status || '')}</span>
          ${pick ? `<span class="fz-chip fz-chip-acc">🗺 ${FZ.esc(FZ.mapName(pick))}</span>` : ''}
          ${loc ? `<span class="fz-chip">📍 ${FZ.esc(loc)}</span>` : ''}
          ${match.competition_name ? `<span class="fz-chip">${FZ.esc(match.competition_name)}</span>` : ''}
        </div>
      </section>`;
    },

    playerHtml(p) {
      if (p.error) {
        return `<div class="fz-prow"><div class="fz-prow-top">${p.level ? FZ.lvl(p.level, 22, p.elo) : ''}<span class="fz-nick">${FZ.esc(p.nickname)}</span><span class="fz-muted">нет данных</span></div></div>`;
      }
      const r = p.recent || {};
      const next = p.elo ? FZ.nextLevel(p.elo) : null;
      const mine = (FZ.S.myNickname || '').toLowerCase() === (p.nickname || '').toLowerCase();
      const maps = Object.entries(p.maps || {}).sort((a, b) => b[1].m - a[1].m);
      return `<details class="fz-prow ${mine ? 'fz-me' : ''}">
        <summary>
          <div class="fz-prow-top">
            <img class="fz-ava" src="${FZ.esc(p.avatar || '')}" alt="" loading="lazy">
            ${FZ.lvl(p.level || 1, 22, p.elo)}
            <a class="fz-nick" href="${FZ.link('/players/' + encodeURIComponent(p.nickname))}" target="_blank">${FZ.esc(p.nickname)}</a>
            <span class="fz-ps-tags">${this.tagsHtml(p)}</span>
            <span class="fz-elo">${p.elo || '—'}${next ? `<small>+${next.need} до ${next.level}</small>` : ''}</span>
          </div>
          <div class="fz-stats">
            <span class="${FZ.kdClass(r.kd)}"><em>K/D</em>${FZ.num(r.kd)}</span>
            <span><em>Rating~</em>${FZ.num(r.rating)}</span>
            <span><em>ADR</em>${FZ.num(r.adr, 0)}</span>
            <span><em>HS</em>${FZ.pct(r.hs)}</span>
            <span class="${FZ.wrClass(r.wr)}"><em>WR</em>${FZ.pct(r.wr)}</span>
            <span><em>Матчи</em>${p.lifetime.matches ?? '—'}</span>
            ${FZ.formHtml(r.form)}
          </div>
        </summary>
        <div class="fz-pdetail">
          <div class="fz-sub">За всё время: K/D ${FZ.num(p.lifetime.kd)} · WR ${FZ.pct(p.lifetime.wr)} · HS ${FZ.pct(p.lifetime.hs)}</div>
          <div class="fz-mini-maps">${maps.length ? maps.map(([id, s]) => `<span class="${FZ.wrClass(s.wr)}"><b>${FZ.esc(FZ.mapName(id))}</b>${s.m} · ${FZ.pct(s.wr)}</span>`).join('') : '<span class="fz-muted">нет данных по картам</span>'}</div>
          <div class="fz-last">${(p.rows || []).slice(0, 6).map((m) => `<a href="${FZ.link('/cs2/room/' + FZ.esc(m.id))}" target="_blank" class="${m.win ? 'fz-w' : 'fz-l'}">${FZ.esc(FZ.mapName(m.map))} ${FZ.esc(m.score)} · ${m.k ?? '-'}/${m.d ?? '-'}</a>`).join('')}</div>
        </div>
      </details>`;
    },

    mapsTable() {
      const { teams, mapAgg } = this.state;
      const pick = this.pick();
      const ctx = FZ.matchCtx;
      const ban = ctx && ctx.mapScores ? Object.entries(ctx.mapScores).sort((a, b) => b[1] - a[1])[0][0] : null;
      const rows = FZ.MAPS.filter((mp) => mapAgg[0][mp.id] || mapAgg[1][mp.id]).map((mp) => {
        const a = mapAgg[0][mp.id] || { m: 0, wr: null }, b = mapAgg[1][mp.id] || { m: 0, wr: null };
        const diff = a.wr != null && b.wr != null ? a.wr - b.wr : null;
        return `<tr class="${pick === mp.id ? 'fz-picked' : ''}">
          <td>${FZ.esc(mp.name)}${pick === mp.id ? ' <span class="fz-chip fz-chip-acc">пик</span>' : ''}${ban === mp.id && !pick ? ' <span class="fz-chip fz-chip-bad">бан?</span>' : ''}</td>
          <td class="${FZ.wrClass(a.wr)}">${FZ.pct(a.wr)}<small>${a.m}</small></td>
          <td class="fz-diff">${diff == null ? '' : `<i class="${diff >= 0 ? 'fz-pos' : 'fz-neg'}" style="--w:${Math.min(50, Math.abs(diff))}%"></i>`}</td>
          <td class="${FZ.wrClass(b.wr)}">${FZ.pct(b.wr)}<small>${b.m}</small></td>
        </tr>`;
      });
      return `<table class="fz-maps"><thead><tr><th>Карта</th><th>${FZ.esc(teams[0].name)}</th><th></th><th>${FZ.esc(teams[1].name)}</th></tr></thead>
        <tbody>${rows.join('') || '<tr><td colspan="4" class="fz-muted">нет данных</td></tr>'}</tbody></table>
        ${this.state.myIdx < 0 ? '<div class="fz-note">Войди в аккаунт на faceit.com — тогда будет подсказка, что банить.</div>' : ''}`;
    },

    renderPanel() {
      if (!this.drawer || !this.state) return;
      const { teams, myIdx } = this.state;
      const order = myIdx === 1 ? [1, 0] : [0, 1];
      const teamHtml = (i) => `<section class="fz-card">
          <h4>${i === myIdx ? '<span class="fz-you">ВЫ</span>' : ''}${FZ.esc(teams[i].name)} <span class="fz-muted">ср. Elo ${teams[i].avg ? Math.round(teams[i].avg) : '—'}</span></h4>
          ${teams[i].players.map((p) => this.playerHtml(p)).join('')}
        </section>`;
      this.drawer.setBody(`
        ${this.headHtml()}
        ${order.map(teamHtml).join('')}
        <section class="fz-card"><h4>Карты <span class="fz-muted">— WR команд (сумма матчей)</span></h4>${this.mapsTable()}</section>
        <div class="fz-actions">
          <button class="fz-btn" data-act="copy">Скопировать составы</button>
          <span class="fz-muted">Статистика: последние ${FZ.S.recentMatches} матчей</span>
        </div>`);
    },

    onClick(e) {
      const b = e.target.closest('[data-act]');
      if (!b || !this.state) return;
      if (b.dataset.act === 'panel') {
        this.openDrawer();
        this.drawer.root.classList.add('fz-open');
        return;
      }
      if (b.dataset.act !== 'copy') return;
      const txt = this.state.teams
        .map((t) => `${t.name} (ср. ${t.avg ? Math.round(t.avg) : '—'}): ` + t.players.map((p) => `${p.nickname} ${p.elo || ''}`).join(', '))
        .join('\n');
      navigator.clipboard.writeText(txt).then(() => FZ.toast('Составы скопированы'));
    },

    /* Режим панели: маленькие бейджи у ников на странице */
    startBadges() {
      if (!FZ.S.inlineBadges) return;
      const map = new Map();
      for (const t of this.state.teams) {
        for (const p of t.players) {
          if (!p.nickname || p.error) continue;
          const kd = p.recent && p.recent.kd;
          map.set(p.nickname, `<span class="fz-root fz-badge" title="Elovate: Elo / K/D / WR">${p.elo || ''}<i class="${FZ.kdClass(kd)}">${FZ.num(kd)}</i><i class="${FZ.wrClass(p.recent && p.recent.wr)}">${FZ.pct(p.recent && p.recent.wr)}</i></span>`);
        }
      }
      const run = () => FZ.badgeNicknames(map, document.querySelector('main') || document.body);
      run();
      this.timers.push(setInterval(run, 2500));
    },
  };

  FZ.route(/\/cs2\/room\/([0-9a-z-]{8,})/i, M);
})();
