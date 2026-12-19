/* Elovate (черновик) — «чаттерсы»: друзья онлайн, которых можно позвать, бегают по низу страницы.
   Поймал (кликнул) — уходит приглашение. Данные — из родной панели «Общение» (кнопка справа с числом
   друзей онлайн): у каждого друга в сети там есть кнопка «Пригласить в команду». Панель открываем
   незаметно, только когда число онлайн поменялось (и раз в 2 минуты), читаем и закрываем. */
(() => {
  const FZ = globalThis.FZ;
  if (!FZ || FZ.chLoaded) return;
  FZ.chLoaded = true;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  // сезон 10: панель друзей открывает кнопка «Друзья · N онлайн» вверху левой панели (без aria-label)
  const SOC = '[class*="_friendsButton"],[class*="Friends__FriendsButton"],[aria-label="Общение"],[aria-label="Social"],[aria-label="Chat"],[aria-label="Спілкування"]';
  const HOLDER = '[class*="friendsHolder"]';
  const INV_RE = /пригласить|invite|запросити/i;
  const OFF_RE = /не в сети|offline|не в мережі/i;
  const DEMO = ['deeex', 'Smartbro', 'cringe-kid', 'Flipswitchx', 'Toarex'];

  let friends = [], lastScan = 0, lastBadge = -1, busy = false, layer = null, raf = 0, last = 0, firstScan = true;
  const runners = new Map(); // nick → {el, x, vx, y, vy, t}
  const caught = new Map(); // nick → до какого времени не показывать
  const seen = new Set();

  const on = () => !!(FZ.S && FZ.S.chattersEnabled);
  // по умолчанию — только на экране поиска матча (лобби с карточками пати)
  const here = () => (FZ.S && FZ.S.chattersWhere === 'all') || /\/matchmaking(\/|$)/i.test(location.pathname) || !!document.querySelector('[class*="Party__StyledPlayerCard"]');
  const demo = () => !!(FZ.S && FZ.S.chattersDemo);
  const socBtn = () => document.querySelector(SOC);
  const badge = () => { const b = socBtn(); const n = b ? parseInt((b.textContent || '').replace(/\D+/g, ''), 10) : NaN; return Number.isFinite(n) ? n : 0; };
  const typing = () => { const a = document.activeElement; return a && (a.isContentEditable || /^(input|textarea|select)$/i.test(a.tagName)); };

  /* ---------- родная панель «Общение» ---------- */
  async function openPanel() {
    const ready = document.querySelector(HOLDER);
    if (ready) return { h: ready, mine: false }; // пользователь сам открыл — просто читаем
    const b = socBtn();
    if (!b) return null;
    const focus = document.activeElement;
    FZ.htmlClass('fz-chat-scan', true);
    b.click();
    for (let i = 0; i < 30; i++) {
      await sleep(100);
      const h = document.querySelector(HOLDER);
      if (h && h.querySelector('[class*="userContainer"]')) { await sleep(150); return { h, mine: true, focus }; }
    }
    if (document.querySelector(HOLDER)) b.click();
    FZ.htmlClass('fz-chat-scan', false);
    return null;
  }
  async function closePanel(p) {
    if (p.mine) {
      const b = socBtn();
      if (b && document.querySelector(HOLDER)) b.click();
      await sleep(200);
      try { if (p.focus && p.focus.focus) p.focus.focus({ preventScroll: true }); } catch (e) { /* noop */ }
      setTimeout(() => FZ.htmlClass('fz-chat-scan', false), 1000); // новая панель закрывается с анимацией ~0.6 с — не мигаем ею
    }
  }
  function online(h) {
    const off = [...h.querySelectorAll('[class*="amountContainer"]')].find((x) => OFF_RE.test(x.textContent || ''));
    const out = [];
    for (const r of h.querySelectorAll('[class*="userContainer"]')) {
      if (off && !(r.compareDocumentPosition(off) & Node.DOCUMENT_POSITION_FOLLOWING)) continue; // ниже «Не в сети»
      const n = r.querySelector('[class*="nicknameText"]');
      const nick = n && n.textContent.trim();
      if (!nick) continue;
      const inv = [...r.querySelectorAll('button')].find((b) => INV_RE.test(b.getAttribute('aria-label') || b.title || ''));
      const img = r.querySelector('img');
      out.push({ nick, avatar: img ? img.currentSrc || img.src : '', btn: inv && !inv.disabled && inv.getAttribute('aria-disabled') !== 'true' ? inv : null });
    }
    return out;
  }
  async function scan() {
    if (busy || document.hidden || typing()) return;
    busy = true;
    try {
      const p = await openPanel();
      if (!p) return;
      const inParty = [...document.querySelectorAll('[class*="Party__StyledPlayerCard"],[class*="PartyControl__Root"]')].map((e) => e.textContent).join(' '); // уже в пати — не зовём
      friends = online(p.h).filter((f) => f.btn && !inParty.includes(f.nick)).map(({ nick, avatar }) => ({ nick, avatar }));
      lastScan = Date.now();
      await closePanel(p);
      for (const f of friends) {
        if (!seen.has(f.nick) && !firstScan && FZ.S.chattersPrompt !== false) offer(f);
        seen.add(f.nick);
      }
      for (const n of [...seen]) if (!friends.some((f) => f.nick === n)) seen.delete(n);
      firstScan = false;
    } finally { busy = false; }
  }
  async function invite(nick) {
    if (demo() && !friends.some((f) => f.nick === nick)) return FZ.toast(`Демо: поймал ${nick} — тут ушло бы приглашение`);
    if (busy) { await sleep(800); if (busy) return; }
    busy = true;
    try {
      const p = await openPanel();
      if (!p) return FZ.toast('Elovate: не открылась панель «Общение»');
      const f = online(p.h).find((x) => x.nick.toLowerCase() === nick.toLowerCase());
      if (f && f.btn) { f.btn.click(); await sleep(400); FZ.toast(`Приглашение: ${nick}`); }
      else FZ.toast(`Elovate: ${nick} уже нельзя пригласить`);
      await closePanel(p);
    } finally { busy = false; }
  }

  /* ---------- «друг в сети — позвать?» ---------- */
  let offerEl = null;
  function offer(f) {
    if (offerEl) offerEl.remove();
    offerEl = FZ.h(`<div class="fz-root fz-ch-offer"><span class="fz-ch-oa"></span><div><b></b><small>в сети</small></div>
      <button type="button" data-a="inv">Позвать</button><button type="button" data-a="x" aria-label="Закрыть">✕</button></div>`);
    offerEl.querySelector('b').textContent = f.nick;
    const av = offerEl.querySelector('.fz-ch-oa');
    if (f.avatar) av.style.backgroundImage = `url("${f.avatar.replace(/"/g, '')}")`;
    else av.textContent = f.nick[0].toUpperCase();
    const me = offerEl;
    me.addEventListener('click', (e) => {
      const a = e.target.closest('button[data-a]');
      if (!a) return;
      if (a.dataset.a === 'inv') { caught.set(f.nick, Date.now() + 3 * 60e3); invite(f.nick); }
      me.remove();
    });
    document.body.appendChild(me);
    setTimeout(() => me.remove(), 15000);
  }

  /* ---------- бегунки / шарики ---------- */
  const hue = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const aim = () => !!(FZ.S && FZ.S.chattersStyle === 'aim');
  let styleNow = '';
  // аватарка с FACEIT: из панели «Общение», иначе по нику через API (кэш на сессию)
  const avCache = new Map();
  function avatarFor(f) {
    if (f.avatar) return Promise.resolve(f.avatar);
    if (!avCache.has(f.nick)) avCache.set(f.nick, Promise.resolve().then(() => FZ.resolveNick(f.nick)).then((p) => (p && p.avatar) || '').catch(() => ''));
    return avCache.get(f.nick);
  }
  function ensureLayer() {
    if (!layer || !layer.isConnected) {
      layer = FZ.h('<div class="fz-root fz-chatters" aria-hidden="true"></div>');
      document.body.appendChild(layer);
    }
    layer.classList.toggle('fz-ch-aimmode', aim());
    return layer;
  }
  // «аимлабс»: шарики летают вокруг карточек пати, если их нет — по всему экрану
  function region() {
    const cards = [...document.querySelectorAll('[class*="Party__StyledPlayerCard"]')].map((c) => c.getBoundingClientRect()).filter((r) => r.width);
    const pad = 150, W = innerWidth, H = innerHeight;
    if (!cards.length) return { l: 10, t: 70, r: W - 60, b: H - 60 };
    const l = Math.min(...cards.map((r) => r.left)) - pad, t = Math.min(...cards.map((r) => r.top)) - pad;
    const r = Math.max(...cards.map((x) => x.right)) + pad, b = Math.max(...cards.map((x) => x.bottom)) + pad;
    return { l: Math.max(10, l), t: Math.max(60, t), r: Math.min(W - 60, r), b: Math.min(H - 60, b) };
  }
  function spawn(f) {
    const isAim = aim();
    const el = FZ.h(isAim
      ? `<div class="fz-ch fz-ch-ball" style="--h:${hue(f.nick)}" title="Попади — пригласим в пати"><span class="fz-ch-head"></span><span class="fz-ch-name"></span></div>`
      : `<div class="fz-ch" style="--h:${hue(f.nick)}" title="Поймай — пригласим в пати"><span class="fz-ch-name"></span><span class="fz-ch-head"></span><span class="fz-ch-body"><i></i><i></i></span></div>`);
    el.querySelector('.fz-ch-name').textContent = f.nick;
    const head = el.querySelector('.fz-ch-head');
    head.textContent = f.nick[0].toUpperCase();
    avatarFor(f).then((url) => { if (url) { head.textContent = ''; head.style.backgroundImage = `url("${url.replace(/"/g, '')}")`; } });
    el.addEventListener('click', () => {
      const r = runners.get(f.nick);
      if (!r || r.caught) return;
      r.caught = true;
      el.classList.add('fz-ch-caught');
      caught.set(f.nick, Date.now() + 3 * 60e3);
      setTimeout(() => { el.remove(); runners.delete(f.nick); }, 700);
      invite(f.nick);
    });
    ensureLayer().appendChild(el);
    if (isAim) {
      const g = region(), a = Math.random() * Math.PI * 2, sp = 70 + Math.random() * 60;
      runners.set(f.nick, { el, aim: true, x: g.l + Math.random() * (g.r - g.l), y: g.t + Math.random() * (g.b - g.t), vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 2 + Math.random() * 3, ph: Math.random() * 6 });
    } else {
      runners.set(f.nick, { el, x: Math.random() * (innerWidth - 60), vx: (Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 40), y: 0, vy: 0, t: 1 + Math.random() * 4 });
    }
  }
  let reg = null, regAt = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    const w = innerWidth;
    if (!reg || now - regAt > 1000) { reg = region(); regAt = now; }
    for (const r of runners.values()) {
      if (r.caught) continue;
      if (r.aim) {
        r.t -= dt;
        if (r.t <= 0) { // плавно меняем курс, как цели в аим-тренере
          const a = Math.atan2(r.vy, r.vx) + (Math.random() - 0.5) * 1.6, sp = 60 + Math.random() * 90;
          r.vx = Math.cos(a) * sp; r.vy = Math.sin(a) * sp; r.t = 1.5 + Math.random() * 3;
        }
        r.ph += dt * 2.2;
        r.x += r.vx * dt; r.y += r.vy * dt + Math.sin(r.ph) * 0.25;
        if (r.x < reg.l) { r.x = reg.l; r.vx = Math.abs(r.vx); } else if (r.x > reg.r) { r.x = reg.r; r.vx = -Math.abs(r.vx); }
        if (r.y < reg.t) { r.y = reg.t; r.vy = Math.abs(r.vy); } else if (r.y > reg.b) { r.y = reg.b; r.vy = -Math.abs(r.vy); }
        r.el.style.transform = `translate(${r.x.toFixed(1)}px, ${r.y.toFixed(1)}px)`;
        continue;
      }
      r.t -= dt;
      if (r.t <= 0) { // сменить настроение: постоять, развернуться, подпрыгнуть
        const k = Math.random();
        r.vx = k < 0.2 ? 0 : (Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 50);
        if (k > 0.85 && r.y === 0) r.vy = 220;
        r.t = 1 + Math.random() * 4;
      }
      r.x += r.vx * dt;
      if (r.x < 4) { r.x = 4; r.vx = Math.abs(r.vx); }
      if (r.x > w - 56) { r.x = w - 56; r.vx = -Math.abs(r.vx); }
      if (r.y > 0 || r.vy > 0) { r.y += r.vy * dt; r.vy -= 600 * dt; if (r.y <= 0) { r.y = 0; r.vy = 0; } }
      r.el.style.transform = `translate(${r.x.toFixed(1)}px, ${(-r.y).toFixed(1)}px)`;
      r.el.classList.toggle('fz-ch-walk', r.vx !== 0 && r.y === 0);
      r.el.classList.toggle('fz-ch-left', r.vx < 0);
    }
    raf = requestAnimationFrame(frame);
  }
  function sync() {
    const st = aim() ? 'aim' : 'walk';
    if (st !== styleNow) { styleNow = st; for (const r of runners.values()) r.el.remove(); runners.clear(); if (layer) ensureLayer(); }
    const list = friends.length ? friends : demo() ? DEMO.map((nick) => ({ nick })) : [];
    const now = Date.now();
    const want = new Set(list.filter((f) => !(caught.get(f.nick) > now)).map((f) => f.nick));
    for (const [nick, r] of runners) if (!want.has(nick) && !r.caught) { r.el.remove(); runners.delete(nick); }
    for (const f of list) if (want.has(f.nick) && !runners.has(f.nick)) spawn(f);
    if (runners.size && !raf) { last = 0; raf = requestAnimationFrame(frame); }
    if (!runners.size && raf) { cancelAnimationFrame(raf); raf = 0; }
  }

  async function loop() {
    if (!on() || !here()) { for (const r of runners.values()) r.el.remove(); runners.clear(); if (raf) { cancelAnimationFrame(raf); raf = 0; } return; }
    const n = badge();
    if (!n) { friends = []; lastBadge = 0; }
    else if (n !== lastBadge || Date.now() - lastScan > 120e3) { lastBadge = n; await scan(); }
    sync();
  }
  FZ.ready.then(() => { loop(); setInterval(() => loop().catch(() => {}), 2500); });
})();
