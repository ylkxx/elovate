/* Elovate — профиль игрока: статистика + матчи, сыгранные вами с ним / против него */
(() => {
  const FZ = globalThis.FZ;

  const ICO = {
    refresh: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg>',
    gear: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  };

  // K/D по матчам: столбики (зелёный — победа, красный — поражение), пунктир — K/D 1.0
  function formChart(rows) {
    const pts = rows.filter((r) => r.kd != null).slice(0, 30).reverse();
    if (pts.length < 2) return '<div class="fz-ps-empty">мало матчей</div>';
    const W = 300, H = 84, max = Math.max(2, ...pts.map((r) => Math.min(3, r.kd))), bw = W / pts.length;
    const y = (v) => H - (Math.min(v, max) / max) * (H - 4);
    const bars = pts.map((r, i) => {
      const top = y(r.kd);
      return `<rect x="${(i * bw + bw * 0.18).toFixed(1)}" y="${top.toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${(H - top).toFixed(1)}" rx="1.5" class="${r.win ? 'fz-ps-w' : 'fz-ps-l'}"><title>${FZ.esc(FZ.mapName(r.map))} ${FZ.esc(r.score)} · K/D ${FZ.num(r.kd)}</title></rect>`;
    }).join('');
    return `<svg class="fz-ps-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${bars}<line x1="0" x2="${W}" y1="${y(1).toFixed(1)}" y2="${y(1).toFixed(1)}" class="fz-ps-one"/></svg>`;
  }

  function mapsOf(rows) {
    const agg = {};
    for (const r of rows) {
      if (!r.map) continue;
      const a = (agg[r.map] = agg[r.map] || { m: 0, w: 0, k: 0, d: 0 });
      a.m++; if (r.win) a.w++; a.k += r.k || 0; a.d += r.d || 0;
    }
    return Object.entries(agg).map(([id, a]) => ({ id, m: a.m, wr: (a.w / a.m) * 100, kd: a.d ? a.k / a.d : null })).sort((a, b) => b.m - a.m);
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
      this.party = null;
      this.filter = 'all';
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
      document.querySelectorAll('.fz-native-hidden').forEach((c) => c.classList.remove('fz-native-hidden'));
      document.querySelectorAll('.fz-side').forEach((c) => c.remove());
      this.hidden = null;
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
      return this.block ? this.block.querySelector('.fz-ps-body') : this.drawer ? this.drawer.body : null;
    },
    setContent(html) {
      if (this.drawer) this.drawer.setBody(html);
      if (this.block) FZ.setHTML(this.block.querySelector('.fz-ps-body'), html);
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
      this.party = null;
      this.render();
      this.loadParties(p);
      this.loadShared(p);
      this.loadElo(p);
    },
    // разница Elo по матчам: Elo после матча минус Elo после предыдущего
    async loadElo(p) {
      try {
        const d = new Map();
        // 1) stats API (Elo после каждого матча)
        const r = await FZ.ext.runtime.sendMessage({ type: 'eloHist', id: p.id, size: 60 }).catch(() => null);
        const a = ((r && r.items) || []).filter((x) => Number.isFinite(x.elo)).sort((x, y) => y.ts - x.ts);
        for (let i = 0; i < a.length - 1; i++) d.set(a[i].id, a[i].elo - a[i + 1].elo);
        // 2) запасной путь: Elo на начало матча из комнаты матча; разница = начало следующего − начало этого,
        //    для самого свежего — текущий Elo − начало
        const rows = (p.rows || []).slice().sort((x, y) => (y.ts || 0) - (x.ts || 0));
        const miss = rows.filter((m) => !d.has(m.id)).map((m) => m.id);
        if (miss.length) {
          const me = await FZ.ext.runtime.sendMessage({ type: 'matchElo', ids: rows.slice(0, 40).map((m) => m.id), pid: p.id }).catch(() => null);
          const pre = (me && me.elo) || {};
          rows.forEach((m, i) => {
            if (d.has(m.id) || !Number.isFinite(pre[m.id])) return;
            const after = i === 0 ? p.elo : pre[rows[i - 1].id];
            if (Number.isFinite(after)) d.set(m.id, after - pre[m.id]);
          });
        }
        if (!this.alive || this.player !== p || !d.size) return;
        p.eloDelta = d;
        this.rerenderMain();
      } catch (e) { /* без истории Elo колонка просто пустая */ }
    },


    render() {
      const p = this.player;
      const shared = `<section class="fz-ps-box fz-shared"><div class="fz-loading"><span class="fz-spin"></span><span>Ищу ваши общие матчи…</span></div></section>`;
      if (this.drawer) this.drawer.setBody(`<div class="fz-ps fz-ps-drawer">${this.heroHtml(p)}<div class="fz-ps-seg" data-seg>${this.segHtml()}</div>${this.statsHtml(p)}${shared}</div>`);
      if (this.block) {
        this.block.querySelector('[data-sub]').textContent = this.subText(p);
        FZ.setHTML(this.block.querySelector('[data-seg]'), this.segHtml());
        FZ.setHTML(this.block.querySelector('.fz-ps-body'), this.statsHtml(p) + shared);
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
      // 2) крупный заголовок с ником — только если карточка сезона так и не появилась (узкая левая колонка)
      if (Date.now() - (this.anchorSince || 0) < 6000) return null;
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

    // родной блок FACEIT «Недавние результаты» дублирует нашу панель — прячем (настройка)
    hideNative() {
      if (FZ.S.hideNativeStats === false) return;
      // уже спрятали оба блока и React их не пересоздал — не обходим страницу каждые 1.2 с
      if (this.hidden && this.hidden.length >= 2 && this.hidden.every((c) => c.isConnected && c.classList.contains('fz-native-hidden'))) return;
      this.hidden = [];
      const w = document.createTreeWalker(document.querySelector('[class*="styles__MainContent"]') || document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => (/^(Недавние результаты|Recent results|Недавние матчи|Recent matches)$/i.test(n.nodeValue.trim()) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
      });
      let n;
      while ((n = w.nextNode())) {
        let c = n.parentElement;
        if (!c || c.closest('.fz-root')) continue;
        // поднимаемся до карточки: блок, у которого есть и график, и плитки
        for (let i = 0; i < 6 && c.parentElement; i++) {
          if (c.querySelector('svg, canvas') && c.getBoundingClientRect().height > 200) break;
          c = c.parentElement;
        }
        if (c && c !== document.body && !c.contains(this.block)) { c.classList.add('fz-native-hidden'); this.hidden.push(c); }
      }
    },

    /* левая колонка профиля: вместо «о себе», истории игр, тепловой карты и гостевой книги — одна компактная карточка */
    tidySide() {
      if (FZ.S.tidyProfile === false) return;
      const oc = document.querySelector('aside[class*="SecondaryContent"] [class*="OtherContent"]');
      if (!oc) return;
      const kids = [...oc.children].filter((c) => !c.classList.contains('fz-side'));
      // текстовые узлы по порядку, без подписей внутри svg — не зависит от того, спрятан ли блок
      // (у скрытого элемента innerText в Firefox склеивает строки в одну)
      const texts = (el) => {
        const out = [];
        if (!el) return out;
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) { const t = n.nodeValue.trim(); if (t && !(n.parentElement && n.parentElement.closest('svg'))) out.push(t); }
        return out;
      };
      const byText = (re) => kids.find((c) => re.test(texts(c)[0] || ''));
      const about = byText(/^(Участник с|Member since)/i);
      const hist = byText(/^(История игр|Game history)/i);
      const act = byText(/^(Недавняя активность|Recent activity)/i) || kids.find((c) => c.querySelector('[data-testid="activity-cell"]'));
      const guest = byText(/^(Гостевая книга|Guestbook)/i);
      if (!about && !hist && !act) return;
      const sig = [about, hist, act].map((x) => texts(x).join('|').length).join(':');
      let card = oc.querySelector(':scope > .fz-side');
      if (!card || card.dataset.sig !== sig) {
        const al = texts(about);
        // «Участник с» и дата — часто отдельные текстовые узлы
        const si = al.findIndex((t) => /^(Участник с|Member since)/i.test(t));
        let since = si >= 0 ? al[si].replace(/^(Участник с|Member since)\s*/i, '') : '';
        if (si >= 0 && !since && al[si + 1]) since = al[si + 1];
        const flag = about && about.querySelector('[data-testid^="flag-icon"]');
        const country = flag ? texts(flag.closest('span, div').parentElement).join(' ') : '';
        const steam = about && about.querySelector('a[href*="steamcommunity"]');
        const hl = texts(hist), games = [];
        for (let i = 1; i < hl.length; i++) {
          // «109 матчей» одним узлом или «109» + «матчей»
          const one = hl[i].match(/^(\d[\d\s]*)\s*(матч|match)/i);
          const two = /^\d[\d\s]*$/.test(hl[i]) && /^(матч|match)/i.test(hl[i + 1] || '') ? hl[i] : null;
          const n = one ? one[1] : two;
          if (n) games.push(`${FZ.esc(hl[i - 1])} <i>${FZ.esc(n.trim())}</i>`);
        }
        let days = null, total = 0, played = null;
        if (act) {
          const cells = [...act.querySelectorAll('[data-testid="activity-cell"]')];
          total = cells.length;
          if (total) {
            const bg = cells.map((c) => getComputedStyle(c).backgroundColor);
            const cnt = {};
            bg.forEach((b) => (cnt[b] = (cnt[b] || 0) + 1));
            const idle = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0]; // самый частый цвет — пустые дни
            days = bg.filter((b) => b !== idle && !/rgba\(\d+, \d+, \d+, 0\)/.test(b)).length;
          }
          const m = texts(act).join(' ').match(/(\d[\d\s]*)\s*(Сыгранн|matches played|played)/i);
          if (m) played = +m[1].replace(/\s/g, '');
        }
        const word = (n, a, b, c) => { const k = n % 100, j = n % 10; return k > 10 && k < 20 ? c : j === 1 ? a : j > 1 && j < 5 ? b : c; };
        const html = `
          ${country || steam ? `<div class="fz-side-top">${flag ? `<span class="fz-side-flag">${flag.innerHTML}</span>` : ''}<span class="fz-side-country">${FZ.esc(country)}</span>${steam ? `<a class="fz-side-steam" href="${FZ.esc(steam.href)}" target="_blank" rel="noopener noreferrer" title="Профиль Steam">${steam.querySelector('svg') ? steam.querySelector('svg').outerHTML : 'Steam'}</a>` : ''}</div>` : ''}
          ${since ? `<div class="fz-side-kv"><span>На FACEIT</span><b>с ${FZ.esc(since)}</b></div>` : ''}
          ${games.length ? `<div class="fz-side-kv"><span>Игры</span><b>${games.join('<em>·</em>')}</b></div>` : ''}
          ${days != null ? `<div class="fz-side-act"><div class="fz-side-kv"><span>Активность</span><b>${days} ${word(days, 'день', 'дня', 'дней')} из ${total}${played != null ? `<em>·</em>${played} ${word(played, 'матч', 'матча', 'матчей')}` : ''}</b></div><i class="fz-side-bar"><i style="width:${Math.round((days / Math.max(1, total)) * 100)}%"></i></i></div>` : ''}`;
        if (!card) { card = document.createElement('div'); card.className = 'fz-root fz-side'; }
        card.dataset.sig = sig;
        FZ.setHTML(card, html);
        if (card.parentElement !== oc) oc.insertBefore(card, oc.firstChild);
      }
      for (const c of [about, hist, act, guest]) if (c) c.classList.add('fz-native-hidden');
      // разделители FACEIT между спрятанными блоками
      for (const c of kids) if (/Divider/.test(c.className) || (!texts(c).length && !c.querySelector('img, svg'))) c.classList.add('fz-native-hidden');
    },

    startInline() {
      this.timers = [];
      this.block = FZ.h(`<section class="fz-root fz-ps">
        <header class="fz-ps-head">
          <div class="fz-ps-title"><span class="fz-ps-logo">${FZ.brandSvg(22)}</span><div><b>Статистика</b><span data-sub></span></div></div>
          <div class="fz-ps-seg" data-seg></div>
          <div class="fz-ps-act"><button type="button" data-act="refresh" title="Обновить">${ICO.refresh}</button><button type="button" data-act="settings" title="Настройки Elovate">${ICO.gear}</button></div>
        </header>
        <div class="fz-ps-body"><div class="fz-loading"><span class="fz-spin"></span>Загружаю статистику…</div></div>
      </section>`);
      this.block.addEventListener('click', (e) => this.onClick(e));
      const started = Date.now();
      this.anchorSince = started;
      const sync = () => {
        if (!this.alive) return;
        const a = this.findAnchor();
        if (a) {
          if (a.nextElementSibling !== this.block) a.insertAdjacentElement('afterend', this.block);
          this.block.classList.toggle('fz-ps-narrow', a.getBoundingClientRect().width < 600);
          this.placeEloChip(a);
          this.hideNative();
          this.tidySide();
        } else if (!this.block.isConnected && !this.drawer && Date.now() - started > 9000) {
          this.openDrawer();
          FZ.toast('Elovate: не нашёл место на странице профиля — статистика в панели справа');
        }
      };
      sync();
      this.timers.push(setInterval(sync, 1200));
    },

    /* ---------- новая панель: фильтр «все / соло / пати», 6 показателей, форма, карты, матчи ---------- */
    rowsFor(f) {
      const rows = (this.player && this.player.rows) || [];
      if (f === 'all' || !this.party) return rows;
      return rows.filter((r) => (f === 'solo' ? this.party[r.id] === 1 : this.party[r.id] > 1));
    },
    segHtml() {
      const all = ((this.player && this.player.rows) || []).length;
      const cnt = (f) => (this.party ? this.rowsFor(f).length : '…');
      const b = (f, t, n) => `<button type="button" data-f="${f}" class="${this.filter === f ? 'on' : ''}" ${f !== 'all' && !this.party ? 'disabled' : ''}>${t}<i>${n}</i></button>`;
      return b('all', 'Все', all) + b('solo', 'Соло', cnt('solo')) + b('party', 'Пати', cnt('party'));
    },
    subText(p) {
      const age = p.activated ? Math.floor((Date.now() - p.activated) / 864e5) : null;
      const bits = [];
      if (p.lifetime.matches != null) bits.push(`${p.lifetime.matches} матчей всего`);
      if (p.lifetime.wr != null) bits.push(`WR ${FZ.pct(p.lifetime.wr)}`);
      if (age != null) bits.push(age >= 365 ? `аккаунту ${(age / 365).toFixed(1).replace('.0', '')} г.` : `аккаунту ${age} дн`);
      return bits.join(' · ');
    },
    statsHtml(p) {
      const rows = this.rowsFor(this.filter);
      const r = FZ.summarize(rows) || {};
      const w = rows.filter((x) => x.win).length, l = rows.length - w;
      const rc = r.rating == null ? '' : r.rating >= 1.1 ? 'fz-good' : r.rating < 0.9 ? 'fz-bad' : '';
      const kpi = (label, val, cls = '', extra = '') => `<div class="fz-ps-kpi ${cls}"><span>${label}</span><b>${val}</b>${extra}</div>`;
      const flags = FZ.smurfFlags(p);
      const maps = mapsOf(rows).slice(0, 6);
      const sum = (k) => rows.reduce((a, x) => a + (x[k] || 0), 0);
      const multi = { n2: sum('dk'), n3: sum('tk') + sum('qk') + sum('pk') };
      const de = (id) => {
        const v = p.eloDelta && p.eloDelta.get(id);
        return `<span class="fz-ps-de ${v > 0 ? 'up' : v < 0 ? 'dn' : ''}">${v == null ? '<i>—</i>' : (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v)}</span>`;
      };
      const tag = (id) => {
        if (!this.party || !this.party[id]) return '<span></span>';
        const n = this.party[id];
        return n > 1 ? `<span class="fz-ps-tag fz-ps-tag-p">пати ${n}</span>` : '<span class="fz-ps-tag">соло</span>';
      };
      if (!rows.length) return `<div class="fz-ps-main"><div class="fz-ps-empty">${this.filter === 'solo' ? 'Соло-матчей среди последних нет' : this.filter === 'party' ? 'Матчей в пати среди последних нет' : 'Нет матчей'}</div></div>`;
      return `<div class="fz-ps-main">
        ${flags.length ? `<div class="fz-ps-flag">⚠ ${FZ.esc(flags.join(', '))}</div>` : ''}
        <div class="fz-ps-kpis">
          ${kpi('K/D', FZ.num(r.kd), FZ.kdClass(r.kd))}
          ${kpi('ADR', FZ.num(r.adr, 1))}
          ${kpi('HS', FZ.pct(r.hs))}
          ${kpi('Винрейт', FZ.pct(r.wr), FZ.wrClass(r.wr))}
          ${kpi('Рейтинг', FZ.num(r.rating), rc)}
          ${kpi('W – L', `${w}<em>–</em>${l}`, '', `<div class="fz-ps-form">${(r.form || []).map((x) => `<i class="${x ? 'w' : 'l'}"></i>`).join('')}</div>`)}
        </div>
        <div class="fz-ps-kpis fz-ps-avg">
          ${kpi('Убийства', FZ.num(r.k, 1), '', '<i>за матч</i>')}
          ${kpi('Смерти', FZ.num(r.d, 1), '', '<i>за матч</i>')}
          ${kpi('Ассисты', FZ.num(r.a, 1), '', '<i>за матч</i>')}
          ${kpi('K/R', FZ.num(r.kr))}
          ${kpi('Мультикиллы', multi.n3, '', `<i>3k+ · ${multi.n2} 2k</i>`)}
          ${kpi('Серия', r.streak ? `${r.streak.n}<em>${r.streak.win ? 'W' : 'L'}</em>` : '—', r.streak ? (r.streak.win ? 'fz-good' : 'fz-bad') : '')}
        </div>
        <div class="fz-ps-row">
          <div class="fz-ps-box">
            <div class="fz-ps-lbl"><span>Форма</span><span>K/D · ${Math.min(30, rows.length)} матчей</span></div>
            ${formChart(rows)}
          </div>
          <div class="fz-ps-box">
            <div class="fz-ps-lbl"><span>Карты</span><span>матчи · WR · K/D</span></div>
            <div class="fz-ps-maps">${maps.map((m) => `<div class="fz-ps-map"><b>${FZ.esc(FZ.mapName(m.id))}</b><span>${m.m}</span><span class="fz-ps-bar ${FZ.wrClass(m.wr)}"><i style="width:${Math.round(m.wr)}%"></i><em>${FZ.pct(m.wr)}</em></span><span class="${FZ.kdClass(m.kd)}">${FZ.num(m.kd)}</span></div>`).join('')}</div>
          </div>
        </div>
        <div class="fz-ps-box">
          <div class="fz-ps-lbl"><span>Последние матчи</span><span>K / D / A · K/D · Elo · ADR</span></div>
          <div class="fz-ps-list">${rows.slice(0, 8).map((m) => `
            <a class="fz-ps-m ${m.win ? 'w' : 'l'}" href="${FZ.link('/cs2/room/' + FZ.esc(m.id))}" target="_blank">
              <span class="fz-ps-res">${m.win ? 'W' : 'L'}</span>
              <span class="fz-ps-mn">${FZ.esc(FZ.mapName(m.map))}</span>
              <span class="fz-ps-sc">${FZ.esc(m.score)}</span>
              <span>${m.k ?? '-'} / ${m.d ?? '-'} / ${m.a ?? '-'}</span>
              <span class="${FZ.kdClass(m.kd)}">${FZ.num(m.kd)}</span>
              ${de(m.id)}
              <span>${FZ.num(m.adr, 0)}</span>
              ${tag(m.id)}
              <span class="fz-ps-ago">${FZ.ago(m.ts)}</span>
            </a>`).join('')}</div>
        </div>
      </div>`;
    },
    heroHtml(p) {
      const lvl = p.elo ? FZ.dispLevel(p.level || 1, p.elo) : p.level || 1;
      const next = p.elo ? FZ.nextLevel(p.elo) : null;
      return `<div class="fz-ps-hero"><img src="${FZ.esc(p.avatar || '')}" alt=""><div><b>${FZ.esc(p.nickname)}</b><span>${FZ.lvl(lvl, 20)} ${p.elo || '—'} Elo${next ? ` · +${next.need} до ${next.level}` : ''}</span></div></div>`;
    },
    rerenderMain() {
      const root = this.root();
      if (!root || !this.player) return;
      const main = root.querySelector('.fz-ps-main');
      if (main) main.replaceWith(FZ.h(this.statsHtml(this.player)));
      for (const seg of document.querySelectorAll('.fz-ps-seg[data-seg]')) FZ.setHTML(seg, this.segHtml());
    },
    async loadParties(p) {
      const ids = (p.rows || []).map((r) => r.id).filter(Boolean);
      if (!ids.length) return;
      try {
        const res = await FZ.loadParties(ids);
        if (!this.alive || this.player !== p) return;
        const map = {};
        for (const id of ids) if (res[id] && res[id][p.id]) map[id] = res[id][p.id];
        this.party = map;
        this.rerenderMain();
      } catch (e) { /* без данных о пати остаётся только «Все» */ }
    },

    async loadShared(p) {
      const slot = () => this.root() && this.root().querySelector('.fz-shared');
      const set = (html) => {
        const s = slot();
        if (s) FZ.setHTML(s, html);
      };
      const myNick = (FZ.S.myNickname || '').trim();
      if (!myNick) {
        set(`<h4>Вы и ${FZ.esc(p.nickname)}</h4><div class="fz-empty">Войди в свой аккаунт на faceit.com — Elovate сам узнает твой ник и покажет матчи, сыгранные с этим игроком и против него.</div>`);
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
      const fb = e.target.closest('[data-f]');
      if (fb && !fb.disabled) { this.filter = fb.dataset.f; this.rerenderMain(); return; }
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
        FZ.setHTML(det, `${line(this.me && this.me.player_id, 'Вы')}${line(this.player.id, this.player.nickname)}
          ${round ? `<span class="fz-muted">${FZ.esc(FZ.mapName(FZ.normMap(round.round_stats && round.round_stats.Map)))} · ${FZ.esc(round.round_stats && round.round_stats.Score)}</span>` : ''}`);
      } catch (err) {
        det.textContent = 'Нет данных по матчу';
      }
    },
  };

  // только обзор профиля (на вкладках «История», «Статистика» и т.п. панель не нужна)
  FZ.route(/\/players\/([^/?#]+)(?:\/(?:cs2|csgo))?\/?$/i, P);
})();
