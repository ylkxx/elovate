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

  // карты, для которых у Stratify есть раскидки (id из их maps.ts)
  const STRATIFY_MAPS = ['mirage', 'inferno', 'dust2', 'ancient', 'anubis', 'nuke', 'overpass', 'train', 'cache'];
  const ICON_NADE = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M14.5 4.5h3M16 4.5V7M9.5 8.5h5l1 2.5a6.5 6.5 0 1 1-7 0z"/><circle cx="12" cy="15.5" r="1.6" fill="currentColor"/></svg>';

  const ICON_MAPS = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14"/></svg>';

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
      // шапка матча: без арта карты, сервер и раскидки — работает и без ключа API
      this.headTimer = setInterval(() => { try { this.syncHead(); } catch (e) { console.error('[Elovate]', e); } }, 1500);
      this.syncHead();
      if (!S.statsEnabled) return;
      if (S.statsView === 'panel') this.openDrawer();
      await this.load();
    },

    unmount() {
      this.alive = false;
      FZ.veto.stop();
      clearInterval(this.headTimer);
      document.querySelectorAll('[data-fz-mhead]').forEach((n) => n.removeAttribute('data-fz-mhead'));
      document.querySelectorAll('.fz-mhx').forEach((n) => n.remove());
      this.timers.forEach(clearInterval);
      this.timers = [];
      if (this.drawer) this.drawer.destroy();
      this.drawer = null;
      this.state = null;
      FZ.matchCtx = null;
      document.querySelectorAll('.fz-badge, .fz-pstrip, .fz-tstrip, .fz-mapcard').forEach((b) => b.remove());
      this.clearInline();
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
            const a = (agg[id] = agg[id] || { m: 0, w: 0, kdSum: 0, kdM: 0 });
            a.m += s.m;
            a.w += s.w;
            if (s.kd != null) { a.kdSum += s.kd * s.m; a.kdM += s.m; }
          }
        }
        for (const id in agg) { agg[id].wr = agg[id].m ? (agg[id].w / agg[id].m) * 100 : null; agg[id].kd = agg[id].kdM ? agg[id].kdSum / agg[id].kdM : null; }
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
      this.state = { match, teams, mapAgg, myIdx, shared: null, party: new Map() }; // пати — только точные, из комнаты матча (exactParties)
      if (FZ.S.partyDetect) this.exactParties(teams);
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

    /* Точный состав пати этого матча: partyId в комнате матча FACEIT (тот же источник, что у скобки FACEIT).
       Заменяет догадку по общим матчам, когда ответ пришёл. */
    async exactParties(teams) {
      try {
        const url = 'https://www.faceit.com/api/match/v2/match/' + encodeURIComponent(this.matchId);
        const f = (globalThis.content && globalThis.content.fetch) || fetch;
        const r = await f(url, { credentials: 'omit', headers: { Accept: 'application/json' } });
        if (!r.ok) return;
        const j = await r.json();
        const m = (j && j.payload) || j || {};
        const pid = new Map();
        const melo = new Map(); // Elo на момент матча — его же показывает FACEIT в карточках
        for (const f2 of ['faction1', 'faction2']) for (const x of (m.teams && m.teams[f2] && m.teams[f2].roster) || []) {
          if (x.id && x.partyId) pid.set(x.id, x.partyId);
          if (x.id && Number.isFinite(+x.elo) && +x.elo > 0) melo.set(x.id, +x.elo);
        }
        if (this.state && melo.size) this.state.matchElo = melo;
        if (!pid.size || !this.state || !this.alive) return;
        const out = new Map();
        let letter = 0;
        for (const t of teams) {
          const groups = new Map();
          for (const p of t.players) {
            const g = pid.get(p.id);
            if (!g) continue;
            if (!groups.has(g)) groups.set(g, []);
            groups.get(g).push(p.id);
          }
          for (const ids of groups.values()) {
            if (ids.length < 2) continue;
            const label = 'ABCDEFGH'[letter % 8];
            ids.forEach((id) => out.set(id, { label, idx: letter % 4, size: ids.length }));
            letter++;
          }
        }
        this.state.party = out;
        this.v++;
        if (this.drawer) this.renderPanel();
      } catch (e) { /* без пати */ }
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
    tagsHtml(p, withParty = false) {
      const out = [];
      // на странице пати показывает скобка слева — метка нужна только в боковой панели
      const pt = withParty && this.state.party && this.state.party.get(p.id);
      if (pt) out.push(`<span class="fz-tag fz-party fz-party-${pt.idx}" title="Пати из ${pt.size}">👥 ${pt.label}</span>`);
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

    /* Вид «Карточки»: статистика внутри карточки игрока — плитки 2×4 с подсветкой, слева форма и W–L
       за последние 5, снизу матчи, лучшая/худшая карта и метки. Родную строку FACEIT («Last 30 matches») прячем. */
    pcardHtml(p) {
      const head = `class="fz-root fz-pcard" data-pid="${FZ.esc(p.id)}" data-v="${this.v}"`;
      if (p.error) return `<div ${head}><div class="fz-pc-foot"><span>Elovate · нет данных</span></div></div>`;
      const r = p.recent || {}, lt = p.lifetime || {};
      const tone = (v, good, bad) => (v == null ? '' : v >= good ? 'fz-good' : v < bad ? 'fz-bad' : '');
      const tile = (val, label, cls = '', extra = '') => `<div class="fz-pc-t ${cls}"><b>${val}${extra}</b><em>${label}</em></div>`;
      const trend = r.kd != null && lt.kd ? (r.kd > lt.kd * 1.05 ? '<i class="fz-up">▲</i>' : r.kd < lt.kd * 0.95 ? '<i class="fz-dn">▼</i>' : '') : '';
      const kda = r.k != null ? `${Math.round(r.k)}/${Math.round(r.d)}/${Math.round(r.a)}` : '—';
      const form = (r.form || []).slice(0, 5);
      const w = form.filter(Boolean).length;
      const maps = Object.entries(p.maps || {}).filter(([, m]) => m.m >= 10 && m.wr != null).sort((a, b) => b[1].wr - a[1].wr);
      const best = maps[0], worst = maps.length > 1 ? maps[maps.length - 1] : null;
      const mapTxt = (e, up) => e ? `<span class="fz-pc-map">${up ? '<i class="fz-up">▲</i>' : '<i class="fz-dn">▼</i>'} ${FZ.esc(FZ.mapName(e[0]))} <b class="${FZ.wrClass(e[1].wr)}">${FZ.pct(e[1].wr)}</b></span>` : '';
      return `<div ${head}>
        <div class="fz-pc-side">
          <div class="fz-pc-form">${form.map((x) => `<i class="${x ? 'fz-w' : 'fz-l'}"></i>`).join('')}</div>
          <b>${form.length ? `${w}-${form.length - w}` : '—'}</b>
        </div>
        <div class="fz-pc-grid">
          ${tile(FZ.pct(r.wr), 'Победы', FZ.wrClass(r.wr).replace('fz-mid', ''))}
          ${tile(FZ.num(r.rating), 'Рейтинг~', tone(r.rating, 1.1, 0.9))}
          ${tile(FZ.num(r.kd), 'K/D', tone(r.kd, 1.15, 0.9), trend)}
          ${tile(FZ.num(r.kr), 'K/R', tone(r.kr, 0.8, 0.62))}
          ${tile(r.k != null ? FZ.num(r.k, 1) : '—', 'Убийства', tone(r.k, 18, 13))}
          ${tile(kda, 'K/D/A', 'fz-pc-t-sm')}
          ${tile(FZ.num(r.adr, 1), 'ADR', tone(r.adr, 85, 68))}
          ${tile(FZ.pct(r.hs), 'HS')}
        </div>
        <div class="fz-pc-foot">
          <span class="fz-pc-map">${ICON_MAPS} ${lt.matches != null ? lt.matches.toLocaleString('ru-RU') : '—'} матчей</span>
          ${mapTxt(best, true)}${best && worst && worst[0] !== best[0] ? mapTxt(worst, false) : ''}
          <span class="fz-ps-tags">${this.tagsHtml(p)}</span>
        </div>
      </div>`;
    },
    /* нижняя строка карточки — всегда одна: не влезает — прячем целиком метки слева направо
       (серия, «вместе/против»), потом худшую карту; пик-карта и смурф остаются до последнего */
    fitFoot(blk) {
      const foot = blk && blk.querySelector('.fz-pc-foot');
      if (!foot || !foot.isConnected) return;
      const over = () => foot.scrollWidth > foot.clientWidth + 1;
      for (const t of foot.querySelectorAll('.fz-ps-tags .fz-tag')) { if (!over()) return; t.style.display = 'none'; }
      const maps = foot.querySelectorAll(':scope > .fz-pc-map');
      for (let k = maps.length - 1; k >= 1 && over(); k--) maps[k].style.display = 'none';
    },
    /* родная строка статистики FACEIT в карточке («Last 30 matches …»): элемент или null */
    findNative(el, nick) {
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) {
        const t = w.currentNode.nodeValue.trim();
        if (!/^(last|последние|останні|ostatnie)\s*\d+/i.test(t)) continue;
        let n = w.currentNode.parentElement;
        if (!n || n.closest('.fz-root')) continue;
        while (n.parentElement && n.parentElement !== el && !(n.parentElement.textContent || '').includes(nick)) n = n.parentElement;
        return n !== el && !(n.textContent || '').includes(nick) ? n : null;
      }
      // такую же строку («Last 30 matches … Swing …») добавляют и другие расширения — в shadow DOM
      for (const h of el.querySelectorAll('*')) {
        if (h.shadowRoot && !h.closest('.fz-root') && /^(last|последние|останні|ostatnie)\s*\d+/i.test((h.shadowRoot.textContent || '').trim())) return h;
      }
      return null;
    },
    /* вид «Карточки»: родную строку прячем — наши плитки её заменяют */
    hideNative(el, nick) {
      const n = this.findNative(el, nick);
      if (n) n.setAttribute('data-fz-hide', '');
    },

    teamStripHtml(i) {
      const t = this.state.teams[i];
      const g = this.eloGain(i);
      return `<div class="fz-root fz-tstrip ${i === this.state.myIdx ? 'fz-mine' : ''}" data-team="${i}" data-v="${this.v}">
        ${i === this.state.myIdx ? '<span class="fz-you">ВЫ</span>' : ''}
        <span>ср. Elo <b>${t.avg ? Math.round(t.avg) : '—'}</b></span>
        ${t.avg ? (() => {
          const o = this.state.teams[1 - i], sum = t.players.reduce((a, p) => a + (p.elo || 0), 0), d = o.avg ? Math.round(t.avg - o.avg) : null;
          return `<span title="Сумма Elo команды">Σ <b>${sum.toLocaleString('ru-RU')}</b></span>${d != null ? `<span title="Разница со средним Elo соперников"><b class="${d > 0 ? 'fz-good' : d < 0 ? 'fz-bad' : ''}">${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d)}</b></span>` : ''}`;
        })() : ''}
        ${this.partySummary(i) ? `<span title="Состав по пати">👥 <b>${this.partySummary(i)}</b></span>` : ''}
        ${FZ.S.showEloGain && g ? `<span>победа <b class="fz-good">+${g.win}</b></span><span>поражение <b class="fz-bad">−${g.loss}</b></span><span>шанс <b>${Math.round(g.p * 100)}%</b></span>` : ''}
      </div>`;
    },

    chanceHtml() {
      const g = this.eloGain(0);
      if (!g) return '';
      const a = Math.round(g.p * 100), b = 100 - a, d = Math.abs(a - 50);
      const label = d < 4 ? 'Равный матч' : d < 12 ? 'Небольшой перевес' : 'Явный перевес';
      return `<div class="fz-mc-chance" title="Шанс победы по Elo">
        <div><b>${a}%</b><span>${label}</span><b>${b}%</b></div>
        <i style="--a:${a}%"></i>
      </div>`;
    },
    radarHtml(metric) {
      const { teams, mapAgg } = this.state;
      const pick = this.pick();
      const maps = FZ.MAPS.filter((mp) => (mapAgg[0][mp.id] && mapAgg[0][mp.id].m) || (mapAgg[1][mp.id] && mapAgg[1][mp.id].m));
      if (maps.length < 3) return this.mapsTable();
      const S = 300, c = S / 2, R = 96;
      const norm = metric === 'kd' ? (v) => (v == null ? 0 : Math.max(0, Math.min(1, (v - 0.6) / 0.7))) : (v) => (v == null ? 0 : Math.max(0, Math.min(1, (v - 25) / 50)));
      const val = (t, id) => { const a = mapAgg[t][id]; return a ? (metric === 'kd' ? a.kd : a.wr) : null; };
      const pt = (k, f) => { const ang = -Math.PI / 2 + (k / maps.length) * Math.PI * 2; return [c + Math.cos(ang) * R * f, c + Math.sin(ang) * R * f]; };
      const ring = (f) => maps.map((_, k) => pt(k, f).map((x) => x.toFixed(1)).join(',')).join(' ');
      const poly = (t) => maps.map((mp, k) => pt(k, 0.06 + 0.94 * norm(val(t, mp.id))).map((x) => x.toFixed(1)).join(',')).join(' ');
      const fmt = (v) => (v == null ? '—' : metric === 'kd' ? FZ.num(v) : FZ.pct(v));
      const dots = (t) => maps.map((mp, k) => { const [x, y] = pt(k, 0.06 + 0.94 * norm(val(t, mp.id))); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" class="fz-rd-d${t}"><title>${FZ.esc(teams[t].name)} · ${FZ.esc(mp.name)}: ${fmt(val(t, mp.id))}</title></circle>`; }).join('');
      const labels = maps.map((mp, k) => {
        const [x, y] = pt(k, 1.17);
        const anchor = Math.abs(x - c) < 8 ? 'middle' : x > c ? 'start' : 'end';
        return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${anchor}" class="${pick === mp.id ? 'fz-rd-pick' : ''}">${FZ.esc(mp.name)}<title>${FZ.esc(mp.name)}: ${fmt(val(0, mp.id))} / ${fmt(val(1, mp.id))}</title></text>`;
      }).join('');
      return `<svg class="fz-radar" viewBox="0 0 ${S} ${S}" role="img">
        ${[0.25, 0.5, 0.75, 1].map((f) => `<polygon points="${ring(f)}" class="fz-rd-ring"/>`).join('')}
        ${maps.map((_, k) => { const [x, y] = pt(k, 1); return `<line x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="fz-rd-ax"/>`; }).join('')}
        <polygon points="${poly(1)}" class="fz-rd-p1"/><polygon points="${poly(0)}" class="fz-rd-p0"/>
        ${dots(1)}${dots(0)}${labels}
      </svg>
      <div class="fz-rd-legend"><span><i class="fz-rd-k0"></i>${FZ.esc(teams[0].name)}</span><span><i class="fz-rd-k1"></i>${FZ.esc(teams[1].name)}</span></div>`;
    },
    mapCardHtml() {
      const S = FZ.S;
      if (S.mrStyle === 'cards') {
        const view = this.mcView || 'wr';
        const tab = (v, t) => `<button class="fz-mc-tab ${view === v ? 'on' : ''}" data-act="mcv" data-view="${v}">${t}</button>`;
        return `<div class="fz-root fz-mapcard fz-mapcard-cards" data-v="${this.v}">
          ${this.chanceHtml()}
          <div class="fz-mc-head"><b class="fz-brandline">${FZ.brandSvg(16)} Карты команд</b><span class="fz-mc-tabs">${tab('wr', 'WR')}${tab('kd', 'K/D')}${tab('table', '☰')}</span></div>
          <div class="fz-muted fz-mc-sub">${view === 'table' ? 'WR команд за всё время' : view === 'kd' ? 'средний K/D игроков на карте, за всё время' : 'WR игроков на карте, за всё время'}</div>
          ${view === 'table' ? this.mapsTable() : this.radarHtml(view)}
          ${S.vetoEnabled ? `<div class="fz-veto-status">Автобан: ${S.vetoAction === 'auto' ? 'авто' : 'подсказка'} · ${S.vetoMode === 'smart' ? 'по статистике' : 'по списку'} — <span data-veto>${FZ.esc(FZ.vetoStatus || 'жду вето')}</span></div>` : ''}
          <div class="fz-mc-foot"><button class="fz-mini-btn" data-act="copy">Скопировать составы</button><button class="fz-mini-btn" data-act="panel">Открыть панель</button></div>
        </div>`;
      }
      return `<div class="fz-root fz-mapcard" data-v="${this.v}">
        <div class="fz-mc-head"><b class="fz-brandline">${FZ.brandSvg(16)} Карты</b><span class="fz-muted">WR команд за всё время</span></div>
        ${this.mapsTable()}
        ${S.vetoEnabled ? `<div class="fz-veto-status">Автобан: ${S.vetoAction === 'auto' ? 'авто' : 'подсказка'} · ${S.vetoMode === 'smart' ? 'по статистике' : 'по списку'} — <span data-veto>${FZ.esc(FZ.vetoStatus || 'жду вето')}</span></div>` : ''}
        <div class="fz-mc-foot"><button class="fz-mini-btn" data-act="copy">Скопировать составы</button><button class="fz-mini-btn" data-act="panel">Открыть панель</button></div>
      </div>`;
    },

    /* Шапка матча (крупный баннер с артом карты, командами и счётом): арт убираем, справа рядом с флагом —
       название сервера и кнопка «Раскидки для этой карты» (Stratify). Ищем по флагу сервера, не по классам. */
    syncHead() {
      if (!this.alive) return;
      const S = FZ.S;
      const flag = [...document.querySelectorAll('img[src*="/flags/"]')].find((f) => !f.closest('.fz-root') && f.getBoundingClientRect().top < 420 && f.getClientRects().length);
      if (!flag) return;
      let head = flag.parentElement;
      for (let k = 0; head && k < 8; k++, head = head.parentElement) {
        const r = head.getBoundingClientRect();
        if (r.height >= 150 && r.width >= 500) break;
      }
      if (!head || head === document.body) return;
      if (S.mrCleanHead !== false) {
        if (!head.hasAttribute('data-fz-mhead')) { head.setAttribute('data-fz-mhead', ''); if (FZ.restyle) FZ.restyle(head); }
      }
      else head.removeAttribute('data-fz-mhead');
      // ряд с картой/датой/флагом
      let side = flag;
      while (side.parentElement && side.parentElement !== head && side.parentElement.getBoundingClientRect().height < 40) side = side.parentElement;
      const m = this.state && this.state.match;
      // сервер: из API, а если там нет (в Open API у матчмейкинга локацию не голосуют) — подпись флага
      const loc = (m && m.voting && m.voting.location && m.voting.location.pick && m.voting.location.pick[0]) || (flag.alt || '').trim();
      // карта: из API, иначе по подписи в самой шапке (статистика выключена / ещё грузится)
      let pick = this.state ? this.pick() : null;
      if (!pick) for (const e of side.querySelectorAll('span, div')) { if (!e.children.length && !e.closest('.fz-root')) { const id = FZ.normMap((e.textContent || '').trim()); if (id) { pick = id; break; } } }
      const sid = pick ? String(FZ.normMap(pick) || pick).toLowerCase().replace(/^de_/, '') : null;
      const strat = S.stratifyBtn !== false && sid && STRATIFY_MAPS.includes(sid) ? `https://kri7tallik.github.io/stratify/#/maps/${sid}` : '';
      const key = `${loc || ''}|${strat}|${FZ.getLang ? FZ.getLang() : ''}`;
      let x = side.querySelector(':scope > .fz-mhx');
      if (!loc && !strat) { if (x) x.remove(); return; }
      if (x && x.dataset.k === key) return;
      const n = FZ.h(`<span class="fz-root fz-mhx" data-k="${FZ.esc(key)}">
        ${loc ? `<span class="fz-mhx-srv" title="Сервер">${FZ.esc(loc)}</span>` : ''}
        ${strat ? `<a class="fz-mhx-strat" href="${strat}" target="_blank" rel="noopener" title="Stratify — раскидки гранат">${ICON_NADE}<span>Раскидки для этой карты</span></a>` : ''}
      </span>`);
      if (x) x.replaceWith(n); else side.appendChild(n);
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
      // Колонка команды — предок, где больше всего ников этой команды и ни одного ника соперников.
      // Пати и соло лежат в разных обёртках (пати 4+1: соло-игрок вне блока пати), поэтому берём
      // не первый предок с N-1 никами, а тот, где их максимум.
      const cols = [null, null];
      for (const i of [0, 1]) {
        const need = Math.min(2, this.state.teams[i].players.length);
        const score = new Map();
        for (const o of occ) {
          if (o.i !== i) continue;
          let a = o.el, best = null, bs = 0;
          while (a && a !== document.body) {
            const c = nicksIn(a)(i);
            if (c.other > 0) break;
            if (c.same > bs) { best = a; bs = c.same; }
            a = a.parentElement;
          }
          if (best && bs >= need) score.set(best, Math.max(score.get(best) || 0, bs));
        }
        let best = null, bv = 0;
        for (const [a, v] of score) if (v > bv) { best = a; bv = v; }
        cols[i] = best;
      }
      const players = [];
      for (const i of [0, 1]) {
        const col = cols[i];
        if (!col) continue;
        const mineEls = [];
        for (const p of this.state.teams[i].players) {
          // на вето у капитана бывает скрытый дубль ника — берём видимый
          const mine = occ.filter((q) => q.nick === p.nickname && col.contains(q.el));
          const o = mine.find((q) => q.el.getClientRects().length) || mine[0];
          if (!o) continue;
          // карточка — самый внешний предок, где нет чужих ников
          let c = o.el;
          while (c.parentElement && c.parentElement !== col) {
            const par = c.parentElement;
            const set = new Set(occ.filter((q) => par.contains(q.el)).map((q) => q.nick));
            if (set.size > 1) break;
            c = par;
          }
          players.push({ p, i, el: c });
          mineEls.push(c);
        }
        // ник в Open API бывает устаревшим (переименовался, замена) — тогда карточку не найти по тексту.
        // Оставшихся раздаём по аватаркам колонки вне найденных карточек, в порядке страницы.
        const lost = this.state.teams[i].players.filter((p) => !players.some((x) => x.p === p));
        if (lost.length && mineEls.length) {
          const free = [];
          for (const img of col.querySelectorAll('img')) {
            if (img.closest('.fz-root') || mineEls.some((m) => m.contains(img)) || free.some((f) => f.contains(img))) continue;
            const ir = img.getBoundingClientRect();
            if (ir.width < 24 || ir.height < 24) continue; // флаги, значки
            let c = img;
            while (c.parentElement && c.parentElement !== col && !mineEls.some((m) => c.parentElement.contains(m))) c = c.parentElement;
            const r = c.getBoundingClientRect();
            if (r.height > 40 && (c.textContent || '').length < 160 && !free.includes(c)) free.push(c);
          }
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
      document.querySelectorAll('.fz-pstrip, .fz-tstrip, .fz-mapcard, .fz-br, .fz-pcard').forEach((n) => n.remove());
      document.querySelectorAll('[data-fz-hide], [data-fz-pc]').forEach((n) => { n.removeAttribute('data-fz-hide'); n.removeAttribute('data-fz-pc'); });
      document.querySelectorAll('[data-fz-br]').forEach((n) => n.removeAttribute('data-fz-br'));
      document.querySelectorAll('[data-fz-ord]').forEach((e) => { e.style.order = ''; e.removeAttribute('data-fz-ord'); });
      document.querySelectorAll('[data-fz-flexcol]').forEach((e) => e.removeAttribute('data-fz-flexcol'));
    },

    syncInline() {
      if (!this.alive || !this.state) return;
      if (!this.isOverview()) {
        this.clearInline();
        this.anchored = true; // не открываем запасную панель на других вкладках
        this.syncScoreboard();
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
      const cardsStyle = FZ.S.mrStyle === 'cards';
      for (const { p, el } of L.players) {
        if (!cardsStyle) {
          // наша полоска главнее: чужую строку «Last 30 matches» (FACEIT / другое расширение) прячем
          if (p.nickname) this.hideNative(el, p.nickname);
          place(el, 'after', this.stripHtml(p), `.fz-pstrip[data-pid="${String(p.id).replace(/"/g, '')}"]`);
          continue;
        }
        // вид «Карточки»: блок внутри карточки игрока
        let blk = el.querySelector(':scope > .fz-pcard');
        if (!blk || blk.dataset.v !== v || blk.dataset.pid !== String(p.id)) {
          const n = FZ.h(this.pcardHtml(p));
          if (blk) blk.replaceWith(n); else el.appendChild(n);
          blk = n;
          requestAnimationFrame(() => this.fitFoot(n)); // после перевода и раскладки
        }
        keep.add(blk);
        el.setAttribute('data-fz-pc', '');
        if (p.nickname) this.hideNative(el, p.nickname);
      }
      for (const i of [0, 1]) {
        const first = L.players.find((x) => x.i === i);
        if (!first) continue;
        const col = L.cols[i];
        if (this.sortable(col)) {
          // при сортировке полоска команды живёт прямо в колонке (порядок −1), иначе уехала бы вместе с блоком пати
          let t = col.querySelector(`:scope > .fz-tstrip[data-team="${i}"]`);
          if (!t || t.dataset.v !== v) {
            const n = FZ.h(this.teamStripHtml(i));
            if (t) t.replaceWith(n); else col.insertBefore(n, col.firstElementChild ? col.firstElementChild.nextSibling : null);
            t = n;
          }
          keep.add(t);
        } else place(first.el, 'before', this.teamStripHtml(i), `.fz-tstrip[data-team="${i}"]`);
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
        const vt = FZ.t(FZ.vetoStatus || 'жду вето'); // сразу в языке интерфейса — иначе перевод и эта проверка перетирали бы друг друга
        if (vs && vs.textContent !== vt) vs.textContent = vt;
      }
      document.querySelectorAll('.fz-pstrip, .fz-tstrip, .fz-mapcard, .fz-pcard').forEach((n) => keep.has(n) || n.remove());
      if (!cardsStyle) document.querySelectorAll('[data-fz-pc]').forEach((n) => n.removeAttribute('data-fz-pc'));
      this.applySort(L);
      this.drawBrackets(L);
    },

    /* Вкладка «Статистика»: таблицы команд — по уровню (Elo из колонки «Ранг»), сильнейшие сверху.
       Это настоящие <table>, CSS order там не работает — переставляем строки в tbody.
       Клик по другому заголовку (Рейтинг, Swing, У…) — сортирует FACEIT, мы не мешаем; клик по «Ранг» — снова по уровню. */
    syncScoreboard() {
      if (FZ.S.sortByLevel === false) return;
      for (const table of document.querySelectorAll('table')) {
        if (table.closest('.fz-root')) continue;
        const ths = [...table.querySelectorAll('thead th')];
        const ri = ths.findIndex((th) => /^(ранг|rank|ранґ|ранг)$/i.test((th.textContent || '').trim()));
        if (ri < 0) continue;
        const th = ths[ri];
        if (!th.hasAttribute('data-fz-rank')) {
          th.setAttribute('data-fz-rank', '');
          th.title = FZ.t('Сортировать по уровню');
          th.addEventListener('click', () => { this.sbOff = false; this.syncScoreboard(); });
          ths.forEach((o, k) => k !== ri && o.addEventListener('click', () => { this.sbOff = true; document.querySelectorAll('th[data-fz-rank]').forEach((x) => x.classList.remove('fz-rank-on')); }));
        }
        th.classList.toggle('fz-rank-on', !this.sbOff);
        if (this.sbOff) continue;
        const body = table.tBodies[0];
        if (!body) continue;
        const rows = [...body.rows];
        const elo = (tr) => {
          const td = tr.cells[ri];
          let best = -1;
          if (td) for (const e of td.querySelectorAll('*')) {
            if (e.children.length) continue;
            const v = +((e.textContent || '').replace(/[^\d]/g, ''));
            if (v >= 100 && v < 10000 && v > best) best = v;
          }
          return best;
        };
        const sorted = rows.map((r, i) => ({ r, i, e: elo(r) })).sort((a, b) => b.e - a.e || a.i - b.i).map((x) => x.r);
        if (sorted.some((r, i) => r !== rows[i])) sorted.forEach((r) => body.appendChild(r));
      }
    },

    /* Сортировка по уровню (Elo) — только через CSS order, DOM FACEIT не трогаем. Пати остаются вместе:
       блоки (пати / соло) — по самому сильному в блоке, внутри пати — по Elo. */
    sortable(col) {
      return !!(col && FZ.S.sortByLevel !== false && /flex|grid/.test(getComputedStyle(col).display));
    },
    unsort(col) {
      if (!col) return;
      col.querySelectorAll('[data-fz-ord]').forEach((e) => { e.style.order = ''; e.removeAttribute('data-fz-ord'); });
      col.querySelectorAll('[data-fz-flexcol]').forEach((e) => e.removeAttribute('data-fz-flexcol'));
    },
    applySort(L) {
      const setO = (el, n) => { if (!el) return; if (el.style.order !== String(n)) el.style.order = String(n); el.setAttribute('data-fz-ord', ''); };
      // сортируем по Elo, которое видно в карточке (на момент матча), а не по текущему
      const me = this.state.matchElo;
      const score = (x) => (me && me.get(x.p.id)) || x.p.elo || (x.p.level || 0) * 100;
      for (const i of [0, 1]) {
        const col = L.cols[i];
        if (!col) continue;
        const mine = L.players.filter((x) => x.i === i);
        if (!this.sortable(col) || !mine.length) { this.unsort(col); continue; }
        const blocks = new Map();
        for (const x of mine) {
          let b = x.el;
          while (b.parentElement && b.parentElement !== col) b = b.parentElement;
          if (b.parentElement !== col) continue;
          if (!blocks.has(b)) blocks.set(b, []);
          blocks.get(b).push(x);
        }
        for (const k of col.children) if (!blocks.has(k) && !k.classList.contains('fz-pstrip') && !k.classList.contains('fz-br')) setO(k, k.classList.contains('fz-tstrip') ? -1 : -2);
        const best = (xs) => Math.max(...xs.map(score));
        [...blocks].sort((a, b) => best(b[1]) - best(a[1])).forEach(([b, xs], r) => {
          setO(b, r * 2 + 1);
          if (xs.length === 1 && xs[0].el === b) {
            const st = b.nextElementSibling;
            if (st && st.classList.contains('fz-pstrip')) setO(st, r * 2 + 2);
            return;
          }
          b.setAttribute('data-fz-flexcol', '');
          for (const k of b.children) if (!xs.some((x) => x.el === k) && !k.classList.contains('fz-pstrip')) setO(k, -1);
          xs.slice().sort((a, c) => score(c) - score(a)).forEach((x, j) => {
            setO(x.el, j * 2 + 1);
            const st = x.el.nextElementSibling;
            if (st && st.classList.contains('fz-pstrip')) setO(st, j * 2 + 2);
          });
        });
      }
    },

    /* Своя скобка пати слева от карточек (цвета темы): сплошная линия через карточки и наши полоски,
       короткие засечки к каждому игроку. Родная скобка FACEIT при этом прячется — она рвётся о наши полоски. */
    drawBrackets(L) {
      for (const i of [0, 1]) {
        const col = L.cols[i];
        if (!col) continue;
        const groups = new Map();
        if (FZ.S.partyDetect && this.state.party) {
          for (const x of L.players) {
            if (x.i !== i) continue;
            const pt = this.state.party.get(x.p.id);
            if (!pt) continue;
            if (!groups.has(pt.label)) groups.set(pt.label, { pt, xs: [] });
            groups.get(pt.label).xs.push(x);
          }
        }
        const used = new Set();
        if (groups.size) {
          col.setAttribute('data-fz-br', '');
          const cr = col.getBoundingClientRect();
          for (const [label, g] of groups) {
            if (g.xs.length < 2) continue;
            const rs = g.xs.map((x) => x.el.getBoundingClientRect()).filter((r) => r.height);
            if (rs.length < 2) continue;
            const ys = rs.map((r) => r.top + Math.min(r.height / 2, 34) - cr.top).sort((a, b) => a - b);
            const left = Math.min(...rs.map((r) => r.left)) - cr.left - 11;
            const top = ys[0], h = ys[ys.length - 1] - ys[0];
            const key = `${Math.round(left)}|${Math.round(top)}|${Math.round(h)}|${ys.map(Math.round).join(',')}|${g.pt.idx}`;
            let br = col.querySelector(`:scope > .fz-br[data-p="${label}"]`);
            if (!br) { br = document.createElement('div'); br.className = 'fz-root fz-br'; br.dataset.p = label; col.appendChild(br); }
            used.add(br);
            if (br.dataset.k === key) continue;
            br.dataset.k = key;
            br.className = `fz-root fz-br fz-br-${g.pt.idx}`;
            br.style.cssText = `left:${left}px;top:${top}px;height:${h}px`;
            FZ.setHTML(br, ys.map((y) => `<i style="top:${y - top}px"></i>`).join(''));
          }
        } else col.removeAttribute('data-fz-br');
        col.querySelectorAll(':scope > .fz-br').forEach((b) => used.has(b) || b.remove());
      }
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
            <span class="fz-ps-tags">${this.tagsHtml(p, true)}</span>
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
      if (b.dataset.act === 'mcv') {
        this.mcView = b.dataset.view;
        const card = b.closest('.fz-mapcard');
        if (card) {
          const n = FZ.h(this.mapCardHtml());
          n.addEventListener('click', (ev) => this.onClick(ev));
          card.replaceWith(n);
        }
        return;
      }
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
