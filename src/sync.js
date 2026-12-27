/* ════ 7-2. Supabase 연결 ════
   주소·키·로그인 정보는 이 브라우저의 localStorage에만 둠. 비밀번호는 저장하지 않음 */
const K_SB = 'lotmaker:supabase', BKT_P = 'lotmaker-photos', LL_TBL = 'lotlog_orders', LL_BKT = 'thumbnails';
const sbErr = (kind, m) => Object.assign(Error(m), { kind });
const readSB = () => { try { const o = JSON.parse(localStorage.getItem(K_SB)); return { url: '', key: '', session: null, ...(o && typeof o === 'object' ? o : {}) }; } catch { return { url: '', key: '', session: null }; } };
let SB = readSB(), sbState = { ok: false, err: '', noTable: false }, refreshing = null;
const saveSB = () => { try { localStorage.setItem(K_SB, JSON.stringify(SB)); } catch { throw Error('이 브라우저에 연결 정보를 저장할 수 없어요. 개인정보 보호 모드를 확인해 주세요.'); } };
const sbStatus = () => !SB.url || !SB.key ? ['연결 안 됨', ''] : !SB.session ? ['로그인 필요', 'y'] : navigator.onLine === false ? ['연결 안 됨', ''] : sbState.err ? ['오류', 'r'] : sbState.ok ? ['연결됨', 'g'] : ['연결 안 됨', ''];
function cleanUrl(v) {
  let u; try { u = new URL(/^[a-z]+:\/\//i.test(str(v)) ? str(v) : 'https://' + str(v)); } catch { throw Error('Project URL 형식이 맞지 않아요. 예: https://프로젝트.supabase.co'); }
  if (u.hostname.endsWith('supabase.com')) throw Error('대시보드 주소가 아니라 ‘.supabase.co’로 끝나는 Project URL을 넣어 주세요.');
  if (u.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(u.hostname)) throw Error('https로 시작하는 주소를 넣어 주세요.'); return u.origin;
}
function isSecret(k) { if (/^sb_secret_/.test(k)) return true; try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'; } catch { return false; } }
/* 모든 서버 요청은 여기로만 나감. 읽기(GET)가 아닌 요청은 아래 주소만 허용하므로 랏로그 테이블·사진에는 쓸 수 없음 */
const WRITE_OK = /^\/(auth\/v1\/(token|logout)\?|rest\/v1\/rpc\/lotmaker_(pull|push)$|storage\/v1\/object\/lotmaker-photos\/ph_[a-z0-9]+(-t)?\.jpg$)/;
async function sbSend(method, path, { body, token, headers, blob, ms = 20000 } = {}) {
  if (method !== 'GET' && !WRITE_OK.test(path)) throw Error('랏로그 데이터는 읽기만 할 수 있어요.');
  if (window.claude?.use) throw sbErr('net', 'claude.ai 안에서 연 화면에서는 Supabase에 연결할 수 없어요. GitHub Pages에 올린 앱에서 이용해 주세요.');
  if (!SB.url || !SB.key) throw sbErr('set', '설정의 Supabase 연동에서 주소와 키를 먼저 입력해 주세요.');
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(SB.url + path, { method, signal: c.signal, cache: 'no-store', headers: { apikey: SB.key, ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body !== undefined && !blob ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body === undefined ? undefined : blob ? body : JSON.stringify(body) });
    if (r.ok && blob === 'get') return { ok: true, status: r.status, data: await r.blob() };
    const x = await r.text(); let j = null; try { j = x ? JSON.parse(x) : null; } catch {} return { ok: r.ok, status: r.status, data: j };
  } catch { throw sbErr('net', navigator.onLine === false ? '오프라인이에요. 이 기기에 저장된 기록은 그대로 쓸 수 있어요.' : '서버에 연결하지 못했어요. 인터넷 연결과 Project URL을 확인해 주세요.'); } finally { clearTimeout(t); }
}
const badKey = r => /api key/i.test(JSON.stringify(r.data || ''));
const E_KEY = () => sbErr('key', '키가 맞지 않아요. Publishable(또는 anon) 키를 다시 확인해 주세요.'), E_LOGIN = () => sbErr('login', '로그인이 만료됐어요. 다시 로그인해 주세요.');
const toSess = (b, mail) => ({ access: b.access_token, refresh: b.refresh_token, exp: Date.now() + (+b.expires_in || 3600) * 1000, email: b.user?.email || mail || '' });
async function sbLogin(email, password) {
  const r = await sbSend('POST', '/auth/v1/token?grant_type=password', { body: { email, password } });
  if (r.ok && r.data?.access_token) { SB.session = toSess(r.data, email); sbState = { ok: true, err: '', noTable: false }; return saveSB(); }
  const code = r.data?.error_code || r.data?.code || r.data?.error || '';
  if (badKey(r)) throw E_KEY(); if (code === 'email_not_confirmed') throw sbErr('auth', '아직 인증되지 않은 이메일이에요.'); if (r.status === 429) throw sbErr('auth', '시도가 너무 많았어요. 잠시 뒤 다시 로그인해 주세요.');
  if ([400, 401, 422].includes(r.status)) throw sbErr('auth', '이메일 또는 비밀번호가 맞지 않아요.'); throw sbErr('srv', `로그인하지 못했어요. Project URL을 확인해 주세요. (오류 ${r.status})`);
}
async function sbToken(force) {
  const s = SB.session; if (!s) throw sbErr('login', 'Supabase에 로그인해 주세요.'); if (!force && s.exp - Date.now() > 60000) return s.access;
  return refreshing ||= (async () => {
    const o = readSB().session; if (o && o.refresh !== s.refresh && o.exp - Date.now() > 60000) { SB.session = o; return o.access; } // 다른 창이 먼저 연장한 경우
    const r = await sbSend('POST', '/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: s.refresh } });
    if (r.ok && r.data?.access_token) { if (SB.session !== s) throw E_LOGIN(); SB.session = toSess(r.data, s.email); saveSB(); return SB.session.access; }
    if (badKey(r)) throw E_KEY(); if (r.status >= 400 && r.status < 500 && r.status !== 429) { if (SB.session === s) { SB.session = null; saveSB(); } throw E_LOGIN(); } throw sbErr('srv', `로그인을 연장하지 못했어요. (오류 ${r.status})`);
  })().finally(() => { refreshing = null; });
}
async function sbCall(method, path, o = {}) {
  try {
    let r = await sbSend(method, path, { ...o, token: await sbToken() });
    if (r.status === 401 && !badKey(r)) { r = await sbSend(method, path, { ...o, token: await sbToken(true) }); if (r.status === 401 && !badKey(r)) { SB.session = null; saveSB(); throw E_LOGIN(); } }
    if (badKey(r)) throw E_KEY(); return r;
  } catch (e) { if (e.kind) sbState = { ...sbState, ok: false, err: ['login', 'set', 'net'].includes(e.kind) ? '' : e.message, msg: e.message }; throw e; }
}
async function sbLogout() { const s = SB.session; SB.session = null; sbState = { ok: false, err: '', noTable: false }; saveSB(); if (s) sbSend('POST', '/auth/v1/logout?scope=local', { token: s.access }).catch(() => {}); }
async function sbTest() { // 랏로그 읽기 권한과 동기화 테이블 준비 여부를 함께 확인
  const r = await sbCall('GET', `/rest/v1/${LL_TBL}?select=id&limit=1`), bad = !r.ok ? (r.status === 404 ? '이 프로젝트에 랏로그 테이블(lotlog_orders)이 없어요. Project URL을 확인해 주세요.' : r.status === 403 ? '이 계정은 랏로그를 볼 권한이 없어요.' : `랏로그를 읽지 못했어요. (오류 ${r.status})`) : '';
  const t = await sbCall('GET', '/rest/v1/lotmaker_settings?select=id&limit=1'); sbState = { ok: !bad, err: bad, noTable: !t.ok }; if (bad) throw sbErr('srv', bad);
  return { lotlog: Array.isArray(r.data) && r.data.length > 0, tables: t.ok };
}

/* ── 랏로그 바로 읽기 (GET만 사용) ── */
async function lotlogFromCloud() {
  const at = Date.now(), rows = []; let last = null;
  for (;;) {
    const r = await sbCall('GET', `/rest/v1/${LL_TBL}?select=id,data,updated_at&order=id&limit=500${last === null ? '' : '&id=gt.' + encodeURIComponent(last)}`);
    if (!r.ok) throw sbErr('srv', r.status === 404 ? '랏로그 테이블을 찾지 못했어요. Project URL을 확인해 주세요.' : r.status === 403 ? '이 계정은 랏로그를 볼 권한이 없어요.' : `랏로그를 읽지 못했어요. (오류 ${r.status})`);
    if (!Array.isArray(r.data)) throw sbErr('srv', '서버 응답을 읽지 못했어요.'); if (!r.data.length) break; rows.push(...r.data); last = r.data[r.data.length - 1].id; if (r.data.length < 500) break;
  }
  if (!rows.length) throw sbErr('srv', '읽을 수 있는 랏로그 기록이 없어요. 기록이 없거나, 이 계정에 볼 권한이 없을 수 있어요.'); // 권한이 없으면 오류 대신 빈 목록이 옴
  sbState = { ...sbState, ok: true, err: '' }; const orders = [], items = []; let stock = null, loc = null, sat = 0;
  for (const x of rows) {
    const d = plain(x.data) ? x.data : {}, id = String(x.id);
    if (id === 'stock') { stock = d; sat = Date.parse(x.updated_at) || 0; } else if (id === 'loc') loc = d; else if (id.startsWith('item:')) items.push({ ...d, id: id.slice(5), orderId: '', src: '' });
    else if (Array.isArray(d.items)) { orders.push({ ...d, id }); for (const i of Array.isArray(d.inspection) ? d.inspection : []) if (plain(i)) items.push({ ...i, orderId: id }); }
  }
  return { ...readLotlog({ orders, items, stock, loc }, at), sat, cloud: true };
}
async function cloudPhoto(bkt, path) { const r = await sbCall('GET', `/storage/v1/object/authenticated/${bkt}/${path.split('/').map(encodeURIComponent).join('/')}`, { blob: 'get', ms: 40000 }); if (!r.ok) throw Error('사진을 받지 못했어요.'); return r.data; }
const pool = async (list, n, fn) => { const q = [...list]; await Promise.all(Array.from({ length: Math.min(n, q.length) }, async () => { while (q.length) await fn(q.shift()); })); };

/* ════ 7-3. 랏메이커 수동 동기화 ════
   base = 마지막으로 맞춘 내용의 지문(h)과 서버 updated_at(at).
   이 기기만 바뀜 → 올리기 / 서버만 바뀜 → 내려받기 / 둘 다 바뀜 → 충돌로 보여 주고 사용자가 고름 */
const TB = { materials: 'materials', recipes: 'recipes', runs: 'runs', losses: 'losses', lots: 'goods', ledger: 'ledger', settings: 'settings' };
const NAMES = { materials: '재료', recipes: '레시피', runs: '제작 건', losses: '손실', lots: '완성품', ledger: '재고 기록', settings: '설정' };
let base = { id: 'sync', url: '', rows: {}, photos: [], last: 0 };
const loadBase = async () => { const b = await kvGet('sync'); base = b && b.url === SB.url ? b : { id: 'sync', url: SB.url, rows: {}, photos: [], last: 0 }; };
const stableS = v => Array.isArray(v) ? '[' + v.map(x => stableS(x ?? null)).join() + ']' : plain(v) ? '{' + Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + stableS(v[k])).join() + '}' : JSON.stringify(v) ?? 'null';
const wire = (s, d) => { const { updatedAt, _keep, ...o } = d; if (s === 'settings') { delete o.backupAt; delete o.view; } return o; };
const hashC = new WeakMap(), docHash = (s, d) => { let h = hashC.get(d); if (!h) hashC.set(d, h = llHash(stableS(wire(s, d)))); return h; };
const localDocs = s => s === 'settings' ? [D.S] : [...D[s], ...Object.entries(D.T).filter(([k]) => k.startsWith(s + '|')).map(([k, t]) => ({ id: k.slice(s.length + 1), gone: true, updatedAt: t }))];
const dirtyN = () => once('dirty', () => Object.keys(TB).reduce((a, s) => a + localDocs(s).filter(d => { const b = base.rows[s + '|' + d.id]; return !(b ? b.h === docHash(s, d) : d.gone || (s === 'settings' && docHash(s, d) === docHash(s, DEF))); }).length, 0));
const runOf = (s, d) => !d ? '' : s === 'runs' ? d.id : s === 'ledger' ? d.run || '' : s === 'losses' || s === 'lots' ? d.runId || '' : '';
function autoMerge(s, l, r) { // 내용이 부딪히지 않는 두 경우만 자동으로 합침
  if (l.gone || r.gone) return null;
  if (s === 'ledger') { const { refl: a, outAt: x, ...L } = l, { refl: b, outAt: y, ...R } = r; return stableS(wire(s, L)) === stableS(wire(s, R)) ? { ...r, ...(a || b ? { refl: Math.max(a || 0, b || 0) } : {}), ...(x || y ? { outAt: Math.max(x || 0, y || 0) } : {}) } : null; }
  if (s === 'materials' && l.ll && r.ll && l.llCode === r.llCode) { const cut = d => { const { ll, updatedAt, llName, llOpt, ...o } = d; if (d.costSrc === 'lotlog') { delete o.cost; delete o.costStatus; } if (!base.rows['materials|' + d.id]) { delete o.code; delete o.photos; delete o.createdAt; } return stableS(o); }; if (l.ll.factor === r.ll.factor && cut(l) === cut(r)) return l.ll.at > r.ll.at ? { ...r, ll: l.ll, cost: l.cost, costStatus: l.costStatus, photos: r.photos.length ? r.photos : l.photos } : r; }
  return null;
}
function cloudPlan(R0) {
  const list = [];
  for (const s in TB) {
    const R = new Map((Array.isArray(R0[TB[s]]) ? R0[TB[s]] : []).filter(x => x && typeof x.id === 'string' && plain(x.data)).map(x => [x.id, x])), L = new Map(localDocs(s).map(d => [d.id, d]));
    for (const id of new Set([...L.keys(), ...R.keys()])) {
      const l = L.get(id), rr = R.get(id), r = rr && { ...rr.data, id }, k = s + '|' + id, b = base.rows[k], x = { s, id, k, l, r, at: rr?.updated_at || null, st: 'same' }; list.push(x);
      if (!r) { if (!l.gone && !(s === 'settings' && docHash(s, l) === docHash(s, DEF))) x.st = 'push'; continue; }
      if (!l) { if (!r.gone) x.st = 'pull'; continue; }
      if (docHash(s, l) === docHash(s, r)) continue;
      const ld = !b || b.h !== docHash(s, l), rd = !b || b.at !== x.at;
      if (!ld) { if (rd) x.st = 'pull'; } else if (!rd) x.st = 'push'; else if (s === 'settings' && docHash(s, l) === docHash(s, DEF)) x.st = 'pull'; else { const m = autoMerge(s, l, r); if (m) { x.st = 'pull'; x.doc = m; } else x.st = 'clash'; }
    }
  }
  // 제작 건이 부딪히면 그 건의 재고 기록·손실·완성품도 한 묶음으로 처리해야 재고가 맞음
  const G = new Set(list.filter(x => x.st === 'clash').map(x => runOf(x.s, x.l) || runOf(x.s, x.r)).filter(Boolean));
  for (const x of list) if (x.st !== 'same' && G.has(runOf(x.s, x.l) || runOf(x.s, x.r))) { x.st = 'clash'; x.grp = true; }
  const of = st => list.filter(x => x.st === st); return { list, push: of('push'), pull: of('pull'), clash: of('clash') };
}
async function rpc(name, body) {
  const r = await sbCall('POST', '/rest/v1/rpc/' + name, { body, ms: 60000 }); if (r.ok) { sbState = { ok: true, err: '', noTable: false }; return r.data; }
  if (r.status === 404) { sbState.noTable = true; throw sbErr('tbl', '동기화용 테이블이 아직 없어요. 함께 받은 supabase_schema.sql을 Supabase SQL Editor에서 한 번 실행해 주세요.'); }
  if (r.status === 403) throw sbErr('srv', '이 계정은 동기화 권한이 없어요. supabase_schema.sql을 다시 실행해 주세요.'); throw sbErr('srv', `동기화하지 못했어요. (오류 ${r.status})`);
}
const nameOf = x => { const d = [x.l, x.r].find(d => d && !d.gone) || {}; return x.s === 'settings' ? '설정' : x.s === 'ledger' ? `재고 기록 · ${get('materials', d.mat)?.name || '재료'}` : x.s === 'lots' ? `완성품 ${d.code || ''}` : `${NAMES[x.s]} · ${d.data?.name || d.name || x.id}`; };
async function getPlan() { if (base.url !== SB.url) await loadBase(); const r = await rpc('lotmaker_pull', {}); if (!plain(r)) throw sbErr('srv', '서버 응답을 읽지 못했어요.'); const p = cloudPlan(r); p.seq = seq; return p; }
const photoIds = () => [...new Set(JSON.stringify(STORES.map(s => D[s])).match(PH) || [])];
async function cloudPush(p, force) {
  if (p.seq !== seq) throw Error('그사이 이 기기의 내용이 바뀌었어요. 창을 닫고 다시 눌러 주세요.');
  const L = [...p.push, ...(force ? p.clash : [])], up = new Set(base.photos), todo = photoIds().filter(id => !up.has(id)); let bad = 0;
  await pool(todo, 4, async id => { const ph = await getPhoto(id); if (!ph) return; for (const [n, b] of [['', ph.full], ['-t', ph.thumb]]) { const r = await sbCall('POST', `/storage/v1/object/${BKT_P}/${id}${n}.jpg`, { body: new Blob([b], { type: ph.type }), blob: 'put', headers: { 'Content-Type': ph.type }, ms: 60000 }); if (!r.ok && r.status !== 409 && !/duplicate|already exists/i.test(JSON.stringify(r.data))) { bad++; return; } } up.add(id); });
  const ch = L.map(x => ({ t: TB[x.s], id: x.id, data: x.l ? { ...wire(x.s, x.l), ...(x.l.updatedAt ? { updatedAt: x.l.updatedAt } : {}) } : { id: x.id, gone: true }, seen: x.at })), res = ch.length ? await rpc('lotmaker_push', { changes: ch }) : { ok: true, at: null };
  if (!res?.ok) throw sbErr('race', '방금 다른 기기에서 같은 기록을 바꿔서 아무것도 올리지 않았어요. 창을 닫고 다시 눌러 확인해 주세요.');
  const rows = { ...base.rows }; for (const x of p.list) if (x.st === 'same' && x.l && x.at) rows[x.k] = { h: docHash(x.s, x.l), at: x.at }; for (const x of L) rows[x.k] = { h: docHash(x.s, x.l || { id: x.id, gone: true }), at: res.at };
  base = { ...base, rows, photos: [...up], last: Date.now() }; await kvPut(base); memo.clear(); bc?.postMessage(1); return { n: L.length, photos: todo.length - bad, bad };
}
async function cloudPull(p, force) {
  if (p.seq !== seq) throw Error('그사이 이 기기의 내용이 바뀌었어요. 창을 닫고 다시 눌러 주세요.');
  const L = [...p.pull, ...(force ? p.clash : [])], put = {}, del = {}, rows = { ...base.rows }; let settings;
  for (const x of p.list) if (x.st === 'same' && x.l && x.at) rows[x.k] = { h: docHash(x.s, x.l), at: x.at };
  for (const x of L) {
    if (!x.r) { (del[x.s] ||= []).push(x.id); delete rows[x.k]; continue; }
    if (x.r.gone) { (del[x.s] ||= []).push(x.id); rows[x.k] = { h: docHash(x.s, { id: x.id, gone: true }), at: x.at }; continue; }
    if (x.s === 'settings') { settings = { ...cleanSet(x.r), backupAt: D.S.backupAt, view: D.S.view }; rows[x.k] = { h: docHash('settings', settings), at: x.at }; continue; }
    const r = CLEAN[x.s](x.r), d = x.doc ? CLEAN[x.s](x.doc) : r; rows[x.k] = { h: docHash(x.s, r), at: x.at }; (put[x.s] ||= []).push({ ...d, _keep: 1 });
  }
  const nb = { ...base, rows, last: Date.now() };
  if (L.length) { await snapNow('클라우드에서 내려받기 전'); const T = { ...D.T }; for (const x of L) if (x.r && !x.r.gone) delete T[x.k]; await commit(put, { del, settings, kv: [nb], tombs: T }); } else await kvPut(nb);
  base = nb; memo.clear(); const ph = await pullPhotos(); return { n: L.length, ...ph };
}
async function pullPhotos() {
  const have = new Set(await req(db.transaction('photos').objectStore('photos').getAllKeys())), todo = photoIds().filter(id => !have.has(id)), got = []; let bad = 0;
  await pool(todo, 4, async id => { try { const f = await cloudPhoto(BKT_P, id + '.jpg'), t = await cloudPhoto(BKT_P, id + '-t.jpg'), full = await f.arrayBuffer(), thumb = await t.arrayBuffer(), tx = db.transaction('photos', 'readwrite'); tx.objectStore('photos').put({ id, at: Date.now(), type: f.type || 'image/jpeg', full, thumb }); await done(tx); urlC.delete(id); got.push(id); } catch (e) { bad++; if (e.kind === 'net' || e.kind === 'login') throw e; } }).catch(() => { bad = Math.max(1, todo.length - got.length); });
  if (got.length) { base = { ...base, photos: [...new Set([...base.photos, ...got])] }; await kvPut(base); } return { photos: got.length, bad };
}
const ymdhm = t => t ? new Date(t + 9 * 36e5).toISOString().slice(0, 16).replace('T', ' ') : '';
