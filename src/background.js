/* Elovate — background: запросы к FACEIT Data API v4 с кэшем, очередью и повтором при 429 */
/* Работает и в Firefox (background scripts), и в Chrome/Opera (service worker MV3) */
const ext = globalThis.browser || globalThis.chrome;
const BASE = 'https://open.faceit.com/data/v4';
const MAX_PARALLEL = 4;
const mem = new Map();
const inflight = new Map();
const queue = [];
let active = 0;

function ttlFor(path) {
  if (path.startsWith('/matches/')) return path.endsWith('/stats') ? 60 * 60e3 : 20e3;
  if (/\/history|\/games\/cs2\/stats/.test(path)) return 5 * 60e3;
  if (/\/stats\/cs2/.test(path)) return 10 * 60e3;
  if (path.startsWith('/players')) return 2 * 60e3;
  return 60e3;
}

function schedule(fn) {
  return new Promise((resolve, reject) => {
    queue.push({ fn, resolve, reject });
    pump();
  });
}
function pump() {
  while (active < MAX_PARALLEL && queue.length) {
    const job = queue.shift();
    active++;
    job.fn().then(job.resolve, job.reject).finally(() => {
      active--;
      pump();
    });
  }
}

function httpErr(msg, status) {
  const e = new Error(msg);
  e.status = status;
  return e;
}

async function getKey() {
  const { settings } = await ext.storage.local.get('settings');
  return ((settings && settings.apiKey) || '').trim() || (globalThis.FZ && FZ.BUILTIN_KEY) || '';
}

async function doFetch(path, key, attempt = 0) {
  if (!key) throw httpErr('NO_KEY', 0);
  const r = await fetch(BASE + path, {
    headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' },
  });
  if (r.status === 429) {
    if (attempt < 4) {
      await new Promise((res) => setTimeout(res, 1500 * (attempt + 1)));
      return doFetch(path, key, attempt + 1);
    }
    throw httpErr('RATE_LIMIT', 429);
  }
  if (!r.ok) {
    const code = r.status === 401 || r.status === 403 ? 'BAD_KEY' : r.status === 404 ? 'NOT_FOUND' : 'HTTP_' + r.status;
    throw httpErr(code, r.status);
  }
  return r.json();
}

async function apiGet(path, fresh) {
  const hit = mem.get(path);
  if (!fresh && hit && hit.exp > Date.now()) return hit.data;
  if (inflight.has(path)) return inflight.get(path);
  const p = (async () => {
    const key = await getKey();
    const data = await schedule(() => doFetch(path, key));
    mem.set(path, { data, exp: Date.now() + ttlFor(path) });
    if (mem.size > 1500) {
      const now = Date.now();
      for (const [k, v] of mem) if (v.exp < now) mem.delete(k);
    }
    return data;
  })().finally(() => inflight.delete(path));
  inflight.set(path, p);
  return p;
}

/* Пати в матчах: внутренний API FACEIT отдаёт partyId у каждого игрока (публично, без входа).
   Храним размер пати каждого игрока по матчу — это не меняется, кэш постоянный (storage). */
const PARTY_KEY = 'cache:parties';
let partyCache = null;
async function partyStore() {
  if (!partyCache) {
    const r = await ext.storage.local.get(PARTY_KEY);
    partyCache = (r && r[PARTY_KEY]) || {};
  }
  return partyCache;
}
let partySaveT = 0;
function partySave() {
  clearTimeout(partySaveT);
  partySaveT = setTimeout(() => {
    const ids = Object.keys(partyCache);
    if (ids.length > 4000) for (const id of ids.slice(0, ids.length - 3000)) delete partyCache[id];
    ext.storage.local.set({ [PARTY_KEY]: partyCache });
  }, 1500);
}
async function fetchParty(id) {
  const r = await fetch('https://www.faceit.com/api/match/v2/match/' + encodeURIComponent(id), { credentials: 'omit', headers: { Accept: 'application/json' } });
  if (r.status === 429) throw httpErr('RATE_LIMIT', 429);
  if (!r.ok) throw httpErr('HTTP_' + r.status, r.status);
  const j = await r.json();
  const m = (j && j.payload) || j || {};
  const out = {};
  for (const f of ['faction1', 'faction2']) {
    const ros = (m.teams && m.teams[f] && m.teams[f].roster) || [];
    const cnt = {};
    for (const x of ros) if (x.partyId) cnt[x.partyId] = (cnt[x.partyId] || 0) + 1;
    for (const x of ros) if (x.id) out[x.id] = x.partyId ? cnt[x.partyId] : 1;
    // Elo каждого на начало матча — из него считаем «±Elo» по матчам в профиле
    for (const x of ros) {
      const e = parseInt(x.elo ?? x.faceitElo ?? x.faceit_elo ?? (x.gameElo || ''), 10);
      if (x.id && Number.isFinite(e)) (out._elo || (out._elo = {}))[x.id] = e;
    }
  }
  return out;
}
async function parties(ids) {
  const store = await partyStore();
  const res = {};
  const need = [];
  for (const id of ids || []) {
    if (!id) continue;
    if (store[id]) res[id] = store[id];
    else need.push(id);
  }
  await Promise.all(need.slice(0, 120).map((id) => schedule(() => fetchParty(id)).then((v) => {
    if (v && Object.keys(v).length) { store[id] = v; res[id] = v; }
  }, () => {})));
  if (need.length) partySave();
  return res;
}

/* ---------- Spotify (черновик): PKCE без секрета, токены в storage ---------- */
const spAuth = async () => (await ext.storage.local.get('spotifyAuth')).spotifyAuth || null;
async function spToken(params) {
  const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (params.grant_type === 'refresh_token') await ext.storage.local.remove('spotifyAuth');
    throw new Error(j.error_description || j.error || 'HTTP ' + r.status);
  }
  const prev = (await spAuth()) || {};
  const a = { access: j.access_token, refresh: j.refresh_token || prev.refresh, exp: Date.now() + ((j.expires_in || 3600) - 60) * 1000, cid: params.client_id };
  await ext.storage.local.set({ spotifyAuth: a });
  return a;
}
async function spApi(method, path, body) {
  let a = await spAuth();
  if (!a) return { error: 'NO_AUTH' };
  if (Date.now() > a.exp) a = await spToken({ grant_type: 'refresh_token', refresh_token: a.refresh, client_id: a.cid });
  const r = await fetch('https://api.spotify.com/v1' + path, { method, headers: Object.assign({ Authorization: 'Bearer ' + a.access }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
  if (r.status === 204 || r.status === 202) return { data: null };
  const j = await r.json().catch(() => null);
  if (r.status === 401) { await ext.storage.local.set({ spotifyAuth: Object.assign(a, { exp: 0 }) }); return { error: 'EXPIRED' }; }
  if (!r.ok) return { error: (j && j.error && j.error.message) || 'HTTP ' + r.status, status: r.status };
  return { data: j };
}
const SP_CMD = { play: ['PUT', '/me/player/play'], pause: ['PUT', '/me/player/pause'], next: ['POST', '/me/player/next'], prev: ['POST', '/me/player/previous'] };

// Elo игрока на начало каждого из матчей (кэш общий с пати; старые записи без _elo дозапрашиваем)
async function matchElo(ids, pid) {
  const store = await partyStore();
  const res = {};
  let dirty = false;
  await Promise.all((ids || []).slice(0, 40).map(async (id) => {
    let v = store[id];
    if (!v || !v._elo) {
      v = await schedule(() => fetchParty(id)).catch(() => null);
      if (v && Object.keys(v).length) { store[id] = v; dirty = true; }
    }
    if (v && v._elo && Number.isFinite(v._elo[pid])) res[id] = v._elo[pid];
  }));
  if (dirty) partySave();
  return res;
}

function handle(msg) {
  switch (msg && msg.type) {
    case 'matchElo':
      return matchElo(msg.ids, msg.pid).then((elo) => ({ elo }), (e) => ({ elo: {}, error: String(e.message || e) }));
    case 'api':
      return apiGet(msg.path, !!msg.fresh).then(
        (data) => ({ data }),
        (e) => ({ error: e.message, status: e.status || 0 })
      );
    case 'testKey':
      return doFetch('/games/cs2', (msg.key || '').trim() || (globalThis.FZ && FZ.BUILTIN_KEY) || '').then(
        () => ({ ok: true }),
        (e) => ({ ok: false, error: e.message })
      );
    case 'notify':
      return Promise.resolve(
        ext.notifications.create({
          type: 'basic',
          iconUrl: ext.runtime.getURL('icons/icon-96.png'),
          title: msg.title || 'Elovate',
          message: msg.message || '',
        })
      ).then(() => true, () => false);
    case 'parties':
      return parties(msg.ids).then((data) => ({ data }), (e) => ({ error: String(e && e.message || e) }));
    case 'eloHist': {
      // Elo после каждого матча: внутренний stats API FACEIT (тот же, что у FACEIT Enhancer). Разница = соседние записи.
      const path = '/stats/v1/stats/time/users/' + encodeURIComponent(msg.id || '') + '/games/cs2?page=0&size=' + Math.min(100, msg.size || 40);
      const pick = (j) => (Array.isArray(j) ? j : (j && (j.payload || j.items)) || []);
      const norm = (a) => a.map((x) => ({ id: x.matchId || x.match_id || (x._id && x._id.matchId) || '', elo: parseInt(x.elo, 10), ts: Number(x.date || x.created_at || 0) })).filter((x) => x.id);
      const get = (u) => fetch(u, { credentials: 'include', headers: { Accept: 'application/json' } }).then((r) => (r.ok ? r.json() : Promise.reject(new Error('HTTP ' + r.status))));
      return get('https://api.faceit.com' + path).catch(() => get('https://www.faceit.com/api' + path))
        .then((j) => ({ items: norm(pick(j)) }), (e) => ({ items: [], error: String(e.message || e) }));
    }
    case 'liveElo':
      // Open API отдаёт Elo с задержкой в несколько минут; внутренний API — сразу после матча
      return fetch('https://www.faceit.com/api/users/v1/nicknames/' + encodeURIComponent(msg.nick || ''), { credentials: 'omit', headers: { Accept: 'application/json' } })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => ({ elo: (j && j.payload && j.payload.games && j.payload.games.cs2 && j.payload.games.cs2.faceit_elo) || null }), () => ({ elo: null }));
    case 'clearCache':
      mem.clear();
      return Promise.resolve(true);
    case 'sp:logout':
      return ext.storage.local.remove('spotifyAuth').then(() => ({ ok: true }));
    case 'sp:now':
      return spApi('GET', '/me/player?additional_types=episode').catch((e) => ({ error: String(e.message || e) }));
    case 'sp:cmd': {
      if (msg.cmd === 'seek') return spApi('PUT', '/me/player/seek?position_ms=' + Math.max(0, Math.round(msg.ms || 0))).catch((e) => ({ error: String(e.message || e) }));
      const c = SP_CMD[msg.cmd];
      return c ? spApi(c[0], c[1]).catch((e) => ({ error: String(e.message || e) })) : Promise.resolve({ error: 'bad cmd' });
    }
    case 'openOptions':
      return Promise.resolve(ext.runtime.openOptionsPage()).then(() => true, () => false);
  }
  return null;
}
// sendResponse + return true — единый способ для Firefox и Chrome
ext.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const p = handle(msg);
  if (!p) return false;
  p.then(sendResponse, (e) => sendResponse({ error: String((e && e.message) || e) }));
  return true;
});

/* ПКМ по иконке уровня на FACEIT → запомнить её вид (menus в Firefox, contextMenus в Chrome) */
const menus = ext.menus || ext.contextMenus;
if (menus) {
  Promise.resolve(menus.removeAll()).finally(() => {
    menus.create({
      id: 'fz-mark-level',
      title: 'Elovate: это иконка уровня',
      contexts: ['all'],
      documentUrlPatterns: ['https://www.faceit.com/*'],
    });
  });
  menus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'fz-mark-level' && tab && tab.id != null) {
      ext.tabs.sendMessage(tab.id, { type: 'markLevel', targetElementId: info.targetElementId }, { frameId: info.frameId || 0 });
    }
  });
}
