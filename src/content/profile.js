/* Elovate — профиль игрока: статистика + матчи, сыгранные вами с ним / против него */
(() => {
  const FZ = globalThis.FZ;

  function sparkline(rows) {
    const pts = rows.filter((r) => r.kd != null).slice().reverse();
    if (pts.length < 3) return '';
    const W = 400, H = 70, max = Math.max(2, ...pts.map((r) => r.kd)), step = W / (pts.length - 1);
    const y = (v) => H - (v / max) * (H - 6) - 3;
    const line = pts.map((r, i) => `${(i * step).toFixed(1)},${y(r.kd).toFixed(1)}`).join(' ');
    const dots = pts
      .map((r, i) => `<circle cx="${(i * step).toFixed(1)}" cy="${y(r.kd).toFixed(1)}" r="2.2" class="${r.win ? 'fz-dw' : 'fz-dl'}"><title>${FZ.esc(FZ.mapName(r.map))} ${FZ.esc(r.score)} · K/D ${FZ.num(r.kd)}</title></circle>`)
      .join('');
    return `<svg class="fz-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
      <line x1="0" x2="${W}" y1="${y(1)}" y2="${y(1)}" class="fz-one"/>
      <polyline points="${line}" class="fz-line"/>${dots}</svg>`;
  }

  const P = {
    name: 'profile',
    alive: false,
    drawer: null,
    player: null,
    me: null,

    async mount(m) {
      if (!FZ.S.profileStats) return;
      this.alive = true;
      this.nick = decodeURIComponent(m[1]);
      this.player = null;
      if (FZ.S.statsView === 'panel') this.openDrawer();
      else this.startInline();
      await this.load();
    },

    unmount() {
      this.alive = false;
      this.timers && this.timers.forEach(clearInterval);
      this.timers = [];
      if (this.drawer) this.drawer.destroy();
      if (this.block) this.block.remove();
      document.querySelectorAll('.fz-elo-chip').forEach((c) => c.remove());
      this.drawer = this.block = null;
      this.player = this.me = null;
    },

    openDrawer() {
      if (this.drawer) return;
      this.drawer = FZ.createDrawer({ title: this.nick, sub: 'Профиль игрока' });
      this.drawer.onRefresh(() => this.refresh());
      this.drawer.body.addEventListener('click', (e) => this.onClick(e));
      if (this.player) this.render();
    },

    refresh() {
      FZ.clearPlayerCache();
      this.load();
    },

    root() {
      if (this.drawer && !(this.block && this.block.isConnected)) return this.drawer.body;
      return this.block ? this.block.querySelector('.fz-pb-body') : this.drawer ? this.drawer.body : null;
    },
    setContent(html) {
      if (this.drawer) this.drawer.setBody(html);
      if (this.block) this.block.querySelector('.fz-pb-body').innerHTML = html;
    },

    async load() {
      this.setContent(`<div class="fz-loading"><span class="fz-spin"></span>Загружаю статистику…</div>`);
      let p;
      try {
        const base = await FZ.resolveNick(this.nick);
        p = await FZ.loadPlayer(base.player_id);
      } catch (e) {
        if (!this.alive) return;
        if (!this.drawer && !(this.block && this.block.isConnected)) this.openDrawer();
        this.setContent(FZ.errorHtml(e));
        return;
      }
      if (!this.alive) return;
      this.player = p;
      this.render();
      this.loadShared(p);
    },

    render() {
      const p = this.player;
      const shared = `<section class="fz-card fz-shared"><div class="fz-loading"><span class="fz-spin"></span><span>Ищу ваши общие матчи…</span></div></section>`;
      if (this.drawer) this.drawer.setBody(this.summaryHtml(p, false) + shared);
      if (this.block) {
        this.block.querySelector('[data-sub]').textContent = `последние ${p.recent ? p.recent.n : 0} матчей · ${p.nickname}`;
        this.block.querySelector('.fz-pb-body').innerHTML = `<div class="fz-pb-grid">${this.summaryHtml(p, true)}${shared}</div>`;
      }
    },

    /* ---------- встраивание в страницу профиля ---------- */
    findAnchor() {
      const scope = document.body;
      const card = (el) => {
        let c = el;
        for (let i = 0; i < 9 && c.parentElement && c.parentElement !== document.body; i++) {
          const p = c.parentElement;
          const rc = c.getBoundingClientRect(), rp = p.getBoundingClientRect();
          if (rc.width >= 300 && rc.height >= 70 && rp.height > rc.height + 30) return c;
          c = p;
        }
        return null;
      };
      const texts = (re) => {
        const out = [];
        const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
          acceptNode: (n) => (re.test(n.nodeValue.trim()) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
        });
        while (w.nextNode()) {
          const el = w.currentNode.parentElement;
          if (el && !el.closest('.fz-root')) out.push(el);
        }
        return out;
      };
      // профиль может быть открыт поверх страницы (модалка): берём карточку из самого верхнего слоя
      const layer = (c) => {
        if (c.closest('[role="dialog"],[aria-modal="true"]')) return 2;
        for (let p = c; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).position === 'fixed') return 2;
        return 1;
      };
      const visibleTop = (c) => {
        const r = c.getBoundingClientRect();
        if (!r.width || !document.elementFromPoint) return true;
        const x = r.left + r.width / 2, y = Math.max(r.top + 20, 1);
        if (y > innerHeight || r.bottom < 0) return true; // вне экрана — не проверить, не отбрасываем
        const hit = document.elementFromPoint(x, y);
        return !hit || c.contains(hit) || !!hit.closest('.fz-root');
      };
      const pick = (list) => list.filter(Boolean).filter(visibleTop).sort((a, b) => layer(b) - layer(a))[0] || null;
      // 1) карточка «Season N»
      const seasons = pick(texts(/^(season|сезон)\s*\d+$/i).map(card));
      if (seasons) return seasons;
      // 2) крупный заголовок с ником
      const nickRe = new RegExp('^' + this.nick.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');
      return pick(texts(nickRe).filter((el) => parseFloat(getComputedStyle(el).fontSize) >= 18).map(card));
    },

    placeEloChip(anchor) {
      const p = this.player;
      if (!p || !p.elo) return;
      const variants = [String(p.elo), p.elo.toLocaleString('en-US'), p.elo.toLocaleString('ru-RU'), p.elo.toLocaleString('de-DE')]
        .map((v) => v.replace(/\s/g, ' '));
      const w = document.createTreeWalker(anchor, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => (variants.includes(n.nodeValue.trim().replace(/\s/g, ' ')) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
      });
      const n = w.nextNode();
      if (!n) return;
      const host = n.parentElement;
      if (host.nextElementSibling && host.nextElementSibling.classList.contains('fz-elo-chip')) return;
      const next = FZ.nextLevel(p.elo), prev = FZ.prevLevel(p.elo);
      const lvl = FZ.levelFromElo(p.elo);
      const band = FZ.band(lvl);
      const prog = band[2] !== Infinity ? Math.round(((p.elo - band[1]) / (band[2] - band[1])) * 100) : 100;
      const chip = FZ.h(`<span class="fz-root fz-elo-chip" title="Elovate">
        ${next ? `<b class="fz-good">+${next.need}</b> до ${next.level} lvl` : '<b>MAX</b>'}
        ${prev ? `<span class="fz-muted">· запас ${prev.buffer}</span>` : ''}
        <i class="fz-elo-chip-bar"><i style="width:${Math.max(4, prog)}%"></i></i></span>`);
      host.insertAdjacentElement('afterend', chip);
    },

    startInline() {
      this.timers = [];
      this.block = FZ.h(`<section class="fz-root fz-pblock">
        <header class="fz-pb-head">
          <span class="fz-pb-logo">${FZ.brandSvg(26)}</span><b>Статистика игрока</b><span class="fz-muted" data-sub></span>
          <span class="fz-pb-act"><button class="fz-icon-btn" data-act="refresh" title="Обновить">⟳</button><button class="fz-icon-btn" data-act="settings" title="Настройки">⚙</button></span>
        </header>
        <div class="fz-pb-body"><div class="fz-loading"><span class="fz-spin"></span>Загружаю статистику…</div></div>
      </section>`);
      this.block.addEventListener('click', (e) => this.onClick(e));
      const started = Date.now();
      const sync = () => {
        if (!this.alive) return;
        const a = this.findAnchor();
        if (a) {
          if (a.nextElementSibling !== this.block) a.insertAdjacentElement('afterend', this.block);
          this.placeEloChip(a);
        } else if (!this.block.isConnected && !this.drawer && Date.now() - started > 9000) {
          this.openDrawer();
          FZ.toast('Elovate: не нашёл место на странице профиля — статистика в панели справа');
        }
      };
      sync();
      this.timers.push(setInterval(sync, 1200));
    },

    summaryHtml(p, inline) {
      const r = p.recent || {};
      const lvl = p.elo ? FZ.dispLevel(p.level || 1, p.elo) : p.level || 1;
      const band = FZ.band(lvl);
      const prog = p.elo && band[2] !== Infinity ? ((p.elo - band[1]) / (band[2] - band[1])) * 100 : 100;
      const next = p.elo ? FZ.nextLevel(p.elo) : null;
      const prev = p.elo ? FZ.prevLevel(p.elo) : null;
      const age = p.activated ? Math.floor((Date.now() - p.activated) / 864e5) : null;
      const flags = FZ.smurfFlags(p);
      const maps = Object.entries(p.maps || {}).sort((a, b) => b[1].m - a[1].m);
      return `${inline ? '' : `
      <section class="fz-card fz-hero">
        <img class="fz-ava-lg" src="${FZ.esc(p.avatar || '')}" alt="">
        <div class="fz-hero-main">
          <div class="fz-hero-nick">${FZ.esc(p.nickname)} ${p.country ? `<span class="fz-chip">${FZ.esc(p.country.toUpperCase())}</span>` : ''}</div>
          <div class="fz-hero-elo">${FZ.lvl(lvl, 34)}<b>${p.elo || '—'}</b><span>Elo</span></div>
          <div class="fz-lvlbar"><i style="width:${Math.max(3, Math.min(100, prog))}%"></i></div>
          <div class="fz-sub">${next ? `+${next.need} до ${next.level} lvl` : 'Максимальный уровень'}${prev ? ` · запас ${prev.buffer} до ${prev.level} lvl` : ''}</div>
          ${flags.length ? `<div class="fz-flag">⚠ ${FZ.esc(flags.join(', '))}</div>` : ''}
        </div>
      </section>`}
      <section class="fz-card">
        <h4>Последние ${r.n || 0} матчей ${FZ.formHtml(r.form)}</h4>
        <div class="fz-grid">
          <div class="${FZ.kdClass(r.kd)}"><em>K/D</em><b>${FZ.num(r.kd)}</b></div>
          <div><em>ADR</em><b>${FZ.num(r.adr, 1)}</b></div>
          <div><em>HS%</em><b>${FZ.pct(r.hs)}</b></div>
          <div class="${FZ.wrClass(r.wr)}"><em>WR</em><b>${FZ.pct(r.wr)}</b></div>
          <div class="${r.rating == null ? '' : r.rating >= 1.1 ? 'fz-good' : r.rating < 0.9 ? 'fz-bad' : ''}"><em>Rating~</em><b>${FZ.num(r.rating)}</b></div>
          <div><em>K/R</em><b>${FZ.num(r.kr)}</b></div>
        </div>
        ${sparkline(p.rows || [])}
        <h4 class="fz-mt">За всё время</h4>
        <div class="fz-grid">
          <div><em>Матчи</em><b>${p.lifetime.matches ?? '—'}</b></div>
          <div class="${FZ.wrClass(p.lifetime.wr)}"><em>WR</em><b>${FZ.pct(p.lifetime.wr)}</b></div>
          <div class="${FZ.kdClass(p.lifetime.kd)}"><em>K/D</em><b>${FZ.num(p.lifetime.kd)}</b></div>
          <div><em>HS%</em><b>${FZ.pct(p.lifetime.hs)}</b></div>
          <div><em>Лучшая серия</em><b>${p.lifetime.streak ?? '—'}</b></div>
          <div><em>Аккаунт</em><b>${age != null ? age + ' дн' : '—'}</b></div>
        </div>
      </section>
      <section class="fz-card">
        <h4>Карты</h4>
        <table class="fz-maps fz-maps-p"><thead><tr><th>Карта</th><th>Матчи</th><th>WR</th><th>K/D</th></tr></thead><tbody>
        ${maps.map(([id, s]) => `<tr><td>${FZ.esc(FZ.mapName(id))}</td><td>${s.m}</td><td class="${FZ.wrClass(s.wr)}">${FZ.pct(s.wr)}<span class="fz-bar"><i style="width:${s.wr || 0}%"></i></span></td><td class="${FZ.kdClass(s.kd)}">${FZ.num(s.kd)}</td></tr>`).join('') || '<tr><td colspan="4" class="fz-muted">нет данных</td></tr>'}
        </tbody></table>
      </section>
      <section class="fz-card">
        <h4>Последние матчи</h4>
        <div class="fz-mlist">${(p.rows || []).slice(0, 10).map((m) => `
          <a class="fz-mrow ${m.win ? 'fz-w' : 'fz-l'}" href="${FZ.link('/cs2/room/' + FZ.esc(m.id))}" target="_blank">
            <span class="fz-res">${m.win ? 'W' : 'L'}</span>
            <span>${FZ.esc(FZ.mapName(m.map))}</span>
            <span>${FZ.esc(m.score)}</span>
            <span>${m.k ?? '-'}/${m.d ?? '-'}/${m.a ?? '-'}</span>
            <span class="${FZ.kdClass(m.kd)}">${FZ.num(m.kd)}</span>
            <span class="fz-muted">${FZ.ago(m.ts)}</span>
          </a>`).join('')}</div>
      </section>`;
    },

    async loadShared(p) {
      const slot = () => this.root() && this.root().querySelector('.fz-shared');
      const set = (html) => {
        const s = slot();
        if (s) s.innerHTML = html;
      };
      const myNick = (FZ.S.myNickname || '').trim();
      if (!myNick) {
        set(`<h4>Вы и ${FZ.esc(p.nickname)}</h4><div class="fz-empty">Укажи свой ник FACEIT в настройках, чтобы видеть матчи, сыгранные с этим игроком и против него.<br><button class="fz-btn" data-open-options>Открыть настройки</button></div>`);
        return;
      }
      if (myNick.toLowerCase() === (p.nickname || '').toLowerCase()) {
        try {
          const hist = await FZ.loadMyHistory((n) => {
            const l = slot() && slot().querySelector('.fz-loading span:last-child');
            if (l) l.textContent = `Просмотрено ваших матчей: ${n}…`;
          });
          if (this.alive) set(this.matesHtml(hist));
        } catch (e) {
          set(`<h4>Ваши тиммейты</h4>${FZ.errorHtml(e)}`);
        }
        return;
      }
      try {
        const hist = await FZ.loadMyHistory((n) => {
          const l = slot() && slot().querySelector('.fz-loading span:last-child');
          if (l) l.textContent = `Просмотрено ваших матчей: ${n}…`;
        });
        this.me = hist.me;
        const shared = FZ.sharedWith(hist, p.id);
        if (!this.alive) return;
        set(this.sharedHtml(p, shared, hist.items.length, hist));
      } catch (e) {
        set(`<h4>Вы и ${FZ.esc(p.nickname)}</h4>${FZ.errorHtml(e)}`);
      }
    },

    /* Свой профиль: с кем чаще всего играешь и против кого */
    matesHtml(hist) {
      const meId = hist.me.player_id;
      const agg = new Map();
      for (const it of hist.items) {
        const t = it.teams || {};
        let mine = null;
        for (const k of ['faction1', 'faction2']) {
          const pl = (t[k] && (t[k].players || t[k].roster)) || [];
          if (pl.some((x) => x.player_id === meId)) mine = k;
        }
        if (!mine) continue;
        const win = it.results && it.results.winner === mine;
        for (const k of ['faction1', 'faction2']) {
          for (const x of (t[k] && (t[k].players || t[k].roster)) || []) {
            if (x.player_id === meId) continue;
            const a = agg.get(x.player_id) || { nick: x.nickname, lvl: x.skill_level || x.game_skill_level, w: 0, wW: 0, v: 0, vW: 0 };
            if (k === mine) { a.w++; if (win) a.wW++; } else { a.v++; if (win) a.vW++; }
            agg.set(x.player_id, a);
          }
        }
      }
      const row = (a, n, w, label) => `<a class="fz-mate" href="${FZ.link('/players/' + encodeURIComponent(a.nick))}">
          ${a.lvl ? FZ.lvl(a.lvl, 20) : ''}<b>${FZ.esc(a.nick)}</b>
          <span class="fz-muted">${n} ${label}</span>
          <span class="${FZ.wrClass((w / n) * 100)}">${w}W–${n - w}L · ${FZ.pct((w / n) * 100)}</span></a>`;
      const all = [...agg.values()];
      const mates = all.filter((a) => a.w >= 2).sort((a, b) => b.w - a.w).slice(0, 8);
      const foes = all.filter((a) => a.v >= 2).sort((a, b) => b.v - a.v).slice(0, 5);
      return `<h4>Частые тиммейты <span class="fz-muted">(${hist.items.length} ваших последних матчей)</span></h4>
        <div class="fz-mates">${mates.map((a) => row(a, a.w, a.wW, 'вместе')).join('') || '<div class="fz-empty">Нет повторяющихся тиммейтов</div>'}</div>
        ${foes.length ? `<h4 class="fz-mt">Частые соперники</h4><div class="fz-mates">${foes.map((a) => row(a, a.v, a.vW, 'против')).join('')}</div>` : ''}`;
    },

    sharedHtml(p, shared, scanned, hist) {
      const grp = (arr) => {
        const w = arr.filter((x) => x.win === true).length, l = arr.filter((x) => x.win === false).length;
        const kds = arr.map((x) => x.my && x.my.kd).filter((x) => x != null);
        return { n: arr.length, w, l, wr: w + l ? (w / (w + l)) * 100 : null, kd: kds.length ? kds.reduce((a, b) => a + b, 0) / kds.length : null };
      };
      const tg = grp(shared.filter((s) => s.together)), ag = grp(shared.filter((s) => !s.together)), all = grp(shared);
      // твой обычный K/D по всей просмотренной истории — для сравнения «с ним / без него»
      const allKd = hist ? [...hist.stats.values()].map((r) => r.kd).filter((x) => x != null) : [];
      const usual = allKd.length ? allKd.reduce((a, b) => a + b, 0) / allKd.length : null;
      const diff = all.kd != null && usual != null ? all.kd - usual : null;
      const box = (title, g, cls) => `<div class="fz-sbox ${cls}">
          <em>${title}</em><b>${g.n}</b>
          <div>${g.w}W – ${g.l}L ${g.wr != null ? `· <span class="${FZ.wrClass(g.wr)}">${FZ.pct(g.wr)}</span>` : ''}</div>
          <div class="fz-muted">твой K/D: ${FZ.num(g.kd)}</div></div>`;
      // карты, на которых вы чаще всего пересекались
      const maps = {};
      for (const s of shared) {
        if (!s.my || !s.my.map) continue;
        const m = (maps[s.my.map] = maps[s.my.map] || { n: 0, w: 0 });
        m.n++;
        if (s.win) m.w++;
      }
      const mapChips = Object.entries(maps).sort((a, b) => b[1].n - a[1].n).slice(0, 6)
        .map(([id, m]) => `<span class="fz-chip"><b>${FZ.esc(FZ.mapName(id))}</b> ${m.w}W–${m.n - m.w}L</span>`).join('');
      return `<h4>Вы и ${FZ.esc(p.nickname)} <span class="fz-muted">· ${scanned} ваших последних матчей</span></h4>
        ${shared.length ? `
        <div class="fz-sboxes fz-sboxes-3">
          ${box('Вместе', tg, 'fz-with')}${box('Против', ag, 'fz-vs-box')}
          <div class="fz-sbox">
            <em>Твой K/D в общих матчах</em><b class="${FZ.kdClass(all.kd)}">${FZ.num(all.kd)}</b>
            <div>обычно ${FZ.num(usual)} ${diff != null ? `<span class="${diff >= 0 ? 'fz-good' : 'fz-bad'}">(${diff >= 0 ? '+' : ''}${diff.toFixed(2)})</span>` : ''}</div>
            <div class="fz-muted">последний общий матч: ${FZ.ago(shared[0].ts)}</div>
          </div>
        </div>
        ${mapChips ? `<div class="fz-shared-maps">${mapChips}</div>` : ''}
        <div class="fz-mlist fz-shared-list">
          <div class="fz-mrow fz-mhead"><span></span><span></span><span>Карта</span><span>Счёт</span><span class="fz-c-kda">Твои K/D/A</span><span>K/D</span><span class="fz-c-ago">Когда</span><span></span><span></span></div>
          ${shared.slice(0, 40).map((s) => `
          <div class="fz-mrow ${s.win ? 'fz-w' : s.win === false ? 'fz-l' : ''}" data-mid="${FZ.esc(s.id)}">
            <span class="fz-res">${s.win ? 'W' : s.win === false ? 'L' : '?'}</span>
            <span class="fz-chip ${s.together ? 'fz-chip-acc' : 'fz-chip-bad'}">${s.together ? 'вместе' : 'против'}</span>
            <span>${FZ.esc(s.my ? FZ.mapName(s.my.map) : '—')}</span>
            <span>${FZ.esc(s.my ? s.my.score : '')}</span>
            <span class="fz-c-kda">${s.my ? `${s.my.k ?? '-'}/${s.my.d ?? '-'}/${s.my.a ?? '-'}` : '—'}</span>
            <span class="${FZ.kdClass(s.my && s.my.kd)}">${FZ.num(s.my && s.my.kd)}</span>
            <span class="fz-muted fz-c-ago">${FZ.ago(s.ts)}</span>
            <button class="fz-mini-btn" data-act="detail" title="K/D обоих в этом матче">K/D</button>
            <a class="fz-mini-btn" href="${FZ.link('/cs2/room/' + FZ.esc(s.id))}" target="_blank" title="Открыть матч">↗</a>
          </div>`).join('')}</div>`
        : `<div class="fz-empty">Общих матчей не найдено. Можно увеличить глубину поиска в настройках.</div>`}`;
    },

    async onClick(e) {
      const act = e.target.closest('[data-act]');
      if (act && act.dataset.act === 'refresh') return this.refresh();
      if (act && act.dataset.act === 'settings') return FZ.ext.runtime.sendMessage({ type: 'openOptions' });
      const b = e.target.closest('[data-act="detail"]');
      if (!b) return;
      const row = b.closest('[data-mid]');
      const id = row.dataset.mid;
      const old = row.nextElementSibling;
      if (old && old.classList.contains('fz-mdetail')) return old.remove();
      const det = FZ.h(`<div class="fz-mdetail"><span class="fz-spin"></span></div>`);
      row.after(det);
      try {
        const st = await FZ.api(`/matches/${id}/stats`);
        const round = st.rounds && st.rounds[0];
        const all = round ? round.teams.flatMap((t) => t.players) : [];
        const line = (pid, label) => {
          const x = all.find((pp) => pp.player_id === pid);
          if (!x) return '';
          const s = x.player_stats || {};
          return `<span><b>${FZ.esc(label)}</b> ${s.Kills}/${s.Deaths}/${s.Assists} · K/D <span class="${FZ.kdClass(+s['K/D Ratio'])}">${FZ.esc(s['K/D Ratio'])}</span> · ADR ${FZ.esc(s.ADR || '—')} · HS ${FZ.esc(s['Headshots %'] || '—')}%</span>`;
        };
        det.innerHTML = `${line(this.me && this.me.player_id, 'Вы')}${line(this.player.id, this.player.nickname)}
          ${round ? `<span class="fz-muted">${FZ.esc(FZ.mapName(FZ.normMap(round.round_stats && round.round_stats.Map)))} · ${FZ.esc(round.round_stats && round.round_stats.Score)}</span>` : ''}`;
      } catch (err) {
        det.textContent = 'Нет данных по матчу';
      }
    },
  };

  FZ.route(/\/players\/([^/?#]+)/i, P);
})();
