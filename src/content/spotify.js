/* Elovate (черновик) — мини-плеер Spotify поверх FACEIT */
(() => {
  const FZ = globalThis.FZ;
  if (!FZ || FZ.spLoaded) return;
  FZ.spLoaded = true;
  const ext = FZ.ext;
  const send = (m) => ext.runtime.sendMessage(m).catch(() => ({ error: 'NO_BG' }));
  const fmt = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const ICO = {
    prev: '<svg viewBox="0 0 24 24"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>',
    next: '<svg viewBox="0 0 24 24"><path d="M16 5h2v14h-2zM4 5l11 7-11 7z"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15L19.5 12z"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z"/></svg>',
  };

  let el = null, st = null, at = 0, timer = 0, tick = 0, busy = false, lastId = '';

  function mount() {
    if (el) return;
    el = FZ.h(`<div class="fz-root fz-sp" title="Spotify · перетащи, чтобы сдвинуть">
      <div class="fz-sp-art"></div>
      <div class="fz-sp-mid"><b class="fz-sp-t">—</b><span class="fz-sp-a"></span>
        <div class="fz-sp-bar"><i></i></div><div class="fz-sp-time"><span data-cur>0:00</span><span data-d>0:00</span></div></div>
      <div class="fz-sp-btns"><button type="button" data-c="prev">${ICO.prev}</button><button type="button" data-c="toggle" class="fz-sp-main">${ICO.play}</button><button type="button" data-c="next">${ICO.next}</button></div>
    </div>`);
    document.body.appendChild(el);
    el.addEventListener('click', onClick);
    el.querySelector('.fz-sp-bar').addEventListener('click', (e) => {
      if (!st || !st.item) return;
      const r = e.currentTarget.getBoundingClientRect();
      const ms = ((e.clientX - r.left) / r.width) * st.item.duration_ms;
      st.progress_ms = ms; at = Date.now(); paint();
      cmd('seek', ms);
    });
    drag();
    ext.storage.local.get('spPos').then(({ spPos }) => spPos && place(spPos.x, spPos.y));
  }
  function unmount() { if (el) el.remove(); el = null; }
  function place(x, y) {
    el.style.setProperty('left', Math.max(0, Math.min(97, x)) + 'vw');
    el.style.setProperty('top', Math.max(0, Math.min(95, y)) + 'vh');
    el.style.setProperty('bottom', 'auto');
  }
  function drag() {
    let d = null;
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, .fz-sp-bar')) return;
      const r = el.getBoundingClientRect();
      d = { dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!d) return;
      d.moved = true;
      place(((e.clientX - d.dx) / innerWidth) * 100, ((e.clientY - d.dy) / innerHeight) * 100);
    });
    el.addEventListener('pointerup', () => {
      if (d && d.moved) ext.storage.local.set({ spPos: { x: parseFloat(el.style.left), y: parseFloat(el.style.top) } });
      d = null;
    });
  }

  async function cmd(c, ms) {
    const r = await send({ type: 'sp:cmd', cmd: c, ms });
    if (r && r.error) FZ.toast(r.status === 403 ? 'Spotify: управление только с Premium' : r.error === 'NO_ACTIVE_DEVICE' || /device/i.test(r.error) ? 'Spotify: открой плеер на каком-нибудь устройстве' : 'Spotify: ' + r.error);
    setTimeout(poll, 350);
  }
  function onClick(e) {
    const b = e.target.closest('button[data-c]');
    if (!b) return;
    const c = b.dataset.c;
    if (c === 'toggle') {
      const playing = st && st.is_playing;
      if (st) { st.is_playing = !playing; paint(); }
      cmd(playing ? 'pause' : 'play');
    } else cmd(c);
  }

  function paint() {
    if (!el || !st || !st.item) return;
    const it = st.item;
    const prog = Math.min(it.duration_ms, (st.progress_ms || 0) + (st.is_playing ? Date.now() - at : 0));
    if (it.id !== lastId) {
      lastId = it.id;
      const imgs = (it.album && it.album.images) || it.images || (it.show && it.show.images) || [];
      const img = imgs.length ? imgs[imgs.length > 1 ? imgs.length - 2 : 0].url : '';
      el.querySelector('.fz-sp-art').style.backgroundImage = img ? `url("${img.replace(/"/g, '')}")` : '';
      el.querySelector('.fz-sp-t').textContent = it.name || '—';
      el.querySelector('.fz-sp-a').textContent = (it.artists || []).map((a) => a.name).join(', ') || (it.show && it.show.name) || '';
      el.querySelector('[data-d]').textContent = fmt(it.duration_ms);
    }
    el.querySelector('.fz-sp-bar i').style.width = ((prog / it.duration_ms) * 100).toFixed(2) + '%';
    el.querySelector('[data-cur]').textContent = fmt(prog);
    const main = el.querySelector('.fz-sp-main');
    const want = st.is_playing ? 'pause' : 'play';
    if (main.dataset.s !== want) { main.dataset.s = want; FZ.setHTML(main, ICO[want]); }
    el.classList.toggle('fz-sp-paused', !st.is_playing);
  }

  async function poll() {
    if (busy || document.hidden) return;
    busy = true;
    try {
      const r = await send({ type: 'sp:now' });
      if (r && r.data && r.data.item) {
        st = r.data; at = Date.now();
        mount(); paint();
      } else if (r && (r.error === 'NO_AUTH' || r.error === 'NO_BG')) { st = null; unmount(); }
      else if (r && !r.error && !r.data) { st = null; unmount(); } // ничего не играет — плеер прячем
    } finally { busy = false; }
  }

  function start() {
    stop();
    poll();
    timer = setInterval(poll, 3000);
    tick = setInterval(paint, 500);
  }
  function stop() { clearInterval(timer); clearInterval(tick); timer = tick = 0; unmount(); }

  const apply = () => (FZ.S && FZ.S.spotifyEnabled ? start() : stop());
  FZ.ready.then(apply);
  FZ.bus.addEventListener('settings', apply);
  ext.storage.onChanged.addListener((ch, area) => { if (area === 'local' && ch.spotifyAuth && FZ.S && FZ.S.spotifyEnabled) start(); });
  document.addEventListener('visibilitychange', () => !document.hidden && FZ.S && FZ.S.spotifyEnabled && poll());
})();
