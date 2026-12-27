/* ════ 4. 사진 ════ */
const urlC = new Map();
const PH = /ph_[a-z0-9]+/g;
async function addPhoto(src) { // 파일 또는 data: 주소 → 1280px 원본과 320px 미리보기를 함께 저장
  const own = typeof src !== 'string', u = own ? URL.createObjectURL(src) : src, im = new Image();
  try { im.src = u; await im.decode(); } catch { throw Error('열 수 없는 사진이에요. JPG나 PNG로 바꿔서 다시 골라 주세요.'); }
  const cut = async (max, q) => { const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return (await new Promise(r => c.toBlob(r, 'image/jpeg', q))).arrayBuffer(); };
  const p = { id: uid('ph_'), at: Date.now(), type: 'image/jpeg', full: await cut(1280, .82), thumb: await cut(320, .75) };
  if (own) URL.revokeObjectURL(u);
  const tx = db.transaction('photos', 'readwrite'); tx.objectStore('photos').put(p); await done(tx); return p.id;
}
const getPhoto = id => req(db.transaction('photos').objectStore('photos').get(id));
async function hydrate(root = document) {
  for (const im of root.querySelectorAll('img[data-ph]:not([src])')) { const id = im.dataset.ph; if (!urlC.has(id)) { const p = await getPhoto(id); urlC.set(id, p ? URL.createObjectURL(new Blob([p.thumb], { type: p.type })) : ''); } if (urlC.get(id)) im.src = urlC.get(id); }
}
async function sweepPhotos() { // 어디에서도 쓰지 않는 하루 지난 사진 정리
  const tx = db.transaction(['snaps', 'kv', 'photos']), [sn, kv, keys] = await Promise.all([req(tx.objectStore('snaps').getAll()), req(tx.objectStore('kv').getAll()), req(tx.objectStore('photos').getAllKeys())]);
  const used = new Set((JSON.stringify([sn, kv.filter(x => x.id !== 'sync'), STORES.map(s => D[s])]).match(PH)) || []), old = keys.filter(k => !used.has(k) && parseInt(k.slice(3, 11), 36) < Date.now() - 864e5);
  if (old.length) { const w = db.transaction('photos', 'readwrite'); old.forEach(k => w.objectStore('photos').delete(k)); await done(w); }
}

/* ════ 5. 파일 저장 ════ */
let dlApi; // claude.ai 안에서 열었을 때만 쓰는 저장 기능
const dlReady = window.claude?.use ? Promise.race([window.claude.use('downloads').catch(() => null), new Promise(r => setTimeout(r, 4000, null))]).then(d => dlApi = d) : null;
async function saveFile(name, type, parts) {
  const blob = new Blob(parts, { type }); if (dlReady) await dlReady;
  if (dlApi) { try { await dlApi.save({ filename: name, data: blob }); return true; } catch { return false; } }
  if (window.claude?.use) throw Error('이 화면에서는 파일을 저장할 수 없어요. 내 주소에 올린 앱에서 이용해 주세요.');
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios && navigator.canShare) { // 홈 화면 앱은 내려받기가 불안정해 공유 시트의 '파일에 저장'을 씀
    const f = new File([blob], name, { type: type.split(';')[0] });
    if (navigator.canShare({ files: [f] })) for (let i = 0; i < 2; i++) try { await navigator.share({ files: [f] }); return true; } catch (e) {
      if (e.name === 'AbortError') return false; if (i || !await ask('파일이 준비됐어요', `<p>${esc(name)}</p>`, '저장·공유하기')) break;
    }
  }
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2e4); return true;
}
const csv = rows => '\uFEFF' + rows.map(r => r.map(v => { if (typeof v === 'number') return String(v); let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(',')).join('\r\n');
const saveCsv = (name, rows) => saveFile(name, 'text/csv;charset=utf-8', [csv(rows)]);
const safeName = s => str(s).replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 24) || '이름없음';

/* ════ 6. 백업·복원·공유 ════
   { app:'lotmaker', version:1, type:'full'|'recipe'|'run', exportedAt, data:{ materials, recipes, runs, losses, lots, ledger, settings }, photos:[{id,type,full,thumb}] } */
const VER = 1;
const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;
async function packParts(type, data) {
  const ids = [...new Set(JSON.stringify(data).match(PH) || [])], head = JSON.stringify({ app: 'lotmaker', version: VER, type, exportedAt: Date.now(), data }), parts = [head.slice(0, -1) + ',"photos":[']; let n = 0;
  for (const id of ids) { const p = await getPhoto(id); if (p) parts.push((n++ ? ',' : '') + JSON.stringify({ id, type: p.type, full: b64(p.full), thumb: b64(p.thumb) })); }
  parts.push(']}'); return parts;
}
const fullData = () => ({ ...Object.fromEntries(STORES.map(s => [s, D[s]])), settings: D.S });
async function backup() {
  if (!await saveFile(`lotmaker-backup-${day()}.json`, 'application/json', await packParts('full', fullData()))) return;
  await commit({}, { settings: { ...D.S, backupAt: Date.now() } }); refresh(); toast('전체 백업 파일을 저장했어요.');
}
async function shareRecipe(id) {
  const r = clone(get('recipes', id)), M = new Set([r.data, ...r.hist.map(h => h.data)].flatMap(d => d.lines.map(l => l.matId)));
  const mats = D.materials.filter(m => M.has(m.id)).map(m => ({ ...m, ll: null }));
  if (await saveFile(`lotmaker-recipe-${safeName(r.data.name)}.json`, 'application/json', await packParts('recipe', { recipes: [r], materials: mats }))) toast('레시피 파일을 만들었어요. 재고 수량은 넣지 않았어요.');
}
async function shareRun(id) {
  const r = get('runs', id), rc = get('recipes', r.recipeId), ls = runLosses(r), M = new Set([...Object.keys(r.mats), ...ls.map(l => l.matId), ...(r.close?.uses || []).map(u => u.matId), ...(rc ? rc.data.lines.map(l => l.matId) : [])]);
  if (await saveFile(`lotmaker-run-${r.code}.json`, 'application/json', await packParts('run', { runs: [r], recipes: rc ? [rc] : [], losses: ls, lots: live('lots').filter(l => l.runId === id), materials: D.materials.filter(m => M.has(m.id)).map(m => ({ ...m, ll: null })) }))) toast('제작 건 파일을 만들었어요.');
}
const plain = v => v && typeof v === 'object' && !Array.isArray(v);
const cleanData = d => ({ name: '', category: '', concept: '', colors: '', size: '', weight: '', diff: '', type: R_TYPE[0], limit: null, desc: '', caution: '', memo: '', tags: [], minutes: null, photos: [], ...(plain(d) ? d : {}), lines: (Array.isArray(d?.lines) ? d.lines : []).filter(plain).map(l => ({ ...l, qty: num(l.qty) ?? 0 })), extras: (Array.isArray(d?.extras) ? d.extras : []).filter(plain).map(x => ({ ...x, amt: num(x.amt) })) });
const CLEAN = {
  materials: m => ({ name: '', spec: '', color: '', texture: '', supplier: '', unit: '개', cost: null, costStatus: '미확인', loss: null, alt: '', loc: '', memo: '', photos: [], ll: null, ...m, ...(m.ll && !plain(m.ll) ? { ll: null } : {}) }),
  recipes: r => ({ ver: 1, status: R_STAT[0], code: '', ...r, safety: { ...SAFE0, ...r.safety }, data: cleanData(r.data), hist: (Array.isArray(r.hist) ? r.hist : []).filter(plain).map(h => ({ ...h, data: cleanData(h.data) })) }),
  runs: r => ({ memo: '', video: '', photos: [], hist: [], insp: [], close: null, target: 1, ...r, data: cleanData(r.data), mats: plain(r.mats) ? r.mats : {}, timer: { acc: 0, on: null, ended: false, log: [], ...r.timer } }),
  losses: l => ({ name: '', qty: 0, cost: null, ...l }), lots: l => ({ loc: '', memo: '', hold: false, approval: null, moves: [], ...l }), ledger: e => e
};
function readPack(text) {
  let j; try { j = JSON.parse(text.replace(/^\ufeff/, '')); } catch { throw Error('JSON 파일이 아니거나 내용이 깨졌어요. 파일을 다시 받아 주세요.'); }
  if (plain(j) && j.app === 'lotlog') throw Error('랏로그 백업 파일이에요. 설정의 ‘랏로그에서 재료 불러오기’를 이용해 주세요.');
  if (!plain(j) || j.app !== 'lotmaker' || !plain(j.data)) throw Error('랏메이커에서 만든 파일이 아니에요.');
  if (!(j.version <= VER)) throw Error('더 새로운 버전에서 만든 파일이에요. 앱을 새로고침한 뒤 다시 시도해 주세요.');
  const data = {}; let bad = 0;
  for (const s of STORES) { const seen = new Set(), a = Array.isArray(j.data[s]) ? j.data[s] : []; data[s] = a.filter(x => plain(x) && typeof x.id === 'string' && x.id && !seen.has(x.id) && seen.add(x.id)).map(CLEAN[s]); bad += a.length - data[s].length; }
  if (!STORES.some(s => data[s].length)) throw Error('파일에 담긴 기록이 없어요.');
  return { type: j.type === 'full' ? 'full' : 'part', at: +j.exportedAt || 0, data, settings: plain(j.data.settings) ? j.data.settings : null, bad, photos: (Array.isArray(j.photos) ? j.photos : []).filter(p => plain(p) && /^ph_[a-z0-9]+$/.test(p.id) && typeof p.full === 'string' && /^image\/(jpeg|png|webp)$/.test(p.type)) };
}
function mergePlan(pk) { // 같은 id: 최근에 고친 쪽을 남김. 재고 기록과 완성품 이동 기록은 id 기준으로 합침
  const put = {}, add = {}, n = { add: 0, upd: 0, skip: 0 };
  for (const s of STORES) for (const x of pk.data[s]) {
    const c = get(s, x.id), P = (put[s] ||= []);
    if (s === 'ledger') { if (!c) (add.ledger ||= []).push(x); else if (x.refl && !c.refl) P.push({ ...c, refl: x.refl }); continue; }
    if (!c) { P.push({ ...x, _keep: 1 }); n.add++; continue; }
    if (s === 'lots') { const ids = new Set(c.moves.map(m => m.id)), more = x.moves.filter(m => !ids.has(m.id)), top = (x.updatedAt || 0) > (c.updatedAt || 0) ? x : c; if (more.length || top === x) { P.push({ ...top, moves: [...c.moves, ...more].sort((a, b) => a.at - b.at), _keep: 1 }); n.upd++; } else n.skip++; continue; }
    if ((x.updatedAt || 0) > (c.updatedAt || 0)) { P.push({ ...x, ...(s === 'materials' && c.ll && !(x.ll?.at >= c.ll.at) ? { ll: c.ll } : {}), _keep: 1 }); n.upd++; } else n.skip++;
  }
  return { put, add, n };
}
const cleanSet = o => { const s = { ...clone(DEF), ...o, id: 'settings' }; for (const k of ['cats', 'units', 'diffs', 'checks', 'locs']) s[k] = Array.isArray(s[k]) ? s[k].map(str).filter(Boolean) : clone(DEF[k]); if (!plain(s.checksBy)) s.checksBy = {}; s.rate = num(s.rate); s.loss = num(s.loss) ?? 0; return s; };
async function snapNow(why) { // 복원 직전 상태를 최근 3개까지 보관
  const tx = db.transaction('snaps', 'readwrite'), s = tx.objectStore('snaps'); s.put({ id: 'snap' + Date.now(), at: Date.now(), why, data: clone(fullData()) });
  s.getAllKeys().onsuccess = e => e.target.result.sort().slice(0, -3).forEach(k => s.delete(k)); await done(tx);
}
async function putPhotos(list) { for (let i = 0; i < list.length; i += 20) { const L = list.slice(i, i + 20).map(p => ({ id: p.id, at: Date.now(), type: p.type, full: unb64(p.full), thumb: unb64(p.thumb || p.full) })), tx = db.transaction('photos', 'readwrite'); L.forEach(p => tx.objectStore('photos').put(p)); await done(tx); } }
async function applyPack(pk, replace) {
  await snapNow(replace ? '전체 교체 전' : '합치기 전'); await putPhotos(pk.photos);
  if (replace) await commit(Object.fromEntries(STORES.map(s => [s, pk.data[s]])), { clear: true, settings: cleanSet(pk.settings) });
  else { const p = mergePlan(pk); await commit(p.put, { add: p.add }); return p.n; }
}
async function applySnap(id) {
  const s = await req(db.transaction('snaps').objectStore('snaps').get(id)); if (!s) throw Error('보관된 상태를 찾지 못했어요.');
  await snapNow('되돌리기 전'); const { settings, ...data } = s.data; await commit(data, { clear: true, settings });
}

/* ════ 7. 랏로그 연동 (읽기 전용) ════
   RambdaHub/lotlog index.html의 norm·normO·codeOf·inventory·costOf·unitOf와 같은 규칙으로 계산. 랏로그 데이터에는 쓰지 않음 */
const LL = { items: 'lotlog:items', orders: 'lotlog:orders', stock: 'lotlog:stock', loc: 'lotlog:loc' };
const llInt = v => { if (typeof v === 'number') return Number.isFinite(v) ? Math.max(0, Math.round(v)) : null; const m = String(v ?? '').normalize('NFKC').replace(/,/g, '').match(/\d+(\.\d+)?/); return m ? Math.round(+m[0]) : null; };
const llDec = v => { const m = String(v ?? '').normalize('NFKC').replace(/,/g, '').match(/\d+(\.\d+)?/); return m ? Math.round(+m[0] * 100) / 100 : 0; };
const nk = s => str(s).normalize('NFKC').replace(/\s+/g, ' ').toLowerCase();
function llHash(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909); b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909); return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).toUpperCase().padStart(11, '0'); }
const llCode = x => nk(x.name) ? llHash(nk(x.name) + '\n' + nk(x.option)) : '';
function readLotlog(j, at) {
  const orders = (Array.isArray(j.orders) ? j.orders : []).filter(o => plain(o) && Array.isArray(o.items)), items = (Array.isArray(j.items) ? j.items : []).filter(plain), st = plain(j.stock) ? j.stock : {}, list = plain(st.list) ? st.list : {};
  const lo = plain(j.loc) ? j.loc : {}, boxes = plain(lo.locations) ? lo.locations : {}, spots = new Map(); // 랏로그 보관함 이름
  for (const p of Object.values(plain(lo.stockLocations) ? lo.stockLocations : {})) { const b = plain(p) && boxes[p.box]; if (!plain(b)) continue; const t = [b.place, b.zone, b.name].map(str).filter(Boolean).join(' → '); if (t) spots.set(p.c, new Set([...(spots.get(p.c) || []), t])); }
  const M = new Map(), g = x => { const code = llCode(x); if (!code) return null; if (!M.has(code)) M.set(code, { code, name: str(x.name), option: str(x.option), ok: 0, seen: false, bought: 0, coming: 0, date: '', supplier: '', thumb: '', path: '', sum: 0, okC: 0, guess: null }); return M.get(code); };
  const pth = x => typeof x.thumbPath === 'string' && /^[\w-]+(\/[\w-]+)*\.(webp|jpe?g|png)$/.test(x.thumbPath) ? x.thumbPath : '';
  const total = x => llInt(x.totalOrdered) ?? (llInt(x.bundleCount) ?? 1) * (llInt(x.unitPerBundle) ?? 1), pay = x => Math.round((llDec(x.price) * (llInt(x.bundleCount) ?? 1) + llDec(x.shippingFee)) * 100) / 100;
  const pic = x => typeof x.thumbUrl === 'string' && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(x.thumbUrl) ? x.thumbUrl : '';
  for (const i of items) { const m = g(i); if (!m) continue; if (i.ok != null && i.ok !== '') { m.ok += llInt(i.ok) || 0; m.seen = true; } m.thumb ||= pic(i); m.path ||= pth(i); }
  for (const o of [...orders].sort((a, b) => str(b.date).localeCompare(str(a.date)))) {
    const fx = /KRW|원|₩/i.test(o.currency) ? 1 : llDec(o.fxRate) || llDec(st.fx) || 0, T = o.items.reduce((a, x) => a + pay(x), 0), P = o.items.reduce((a, x) => a + total(x), 0);
    for (const x of o.items) {
      const m = g(x); if (!m) continue; const n = total(x), ok = items.filter(i => str(i.orderId) === str(o.id) && str(i.src) === str(x.id)).reduce((a, i) => a + (llInt(i.ok) || 0), 0);
      if (!str(o.splitOf)) m.bought += n; if (o.status !== '발주대기' && !items.some(i => str(i.orderId) === str(o.id) && str(i.src) === str(x.id) && i.ok != null && i.ok !== '')) m.coming += n; if (!m.date) { m.date = str(o.date); m.supplier = str(o.supplier); } m.thumb ||= pic(x); m.path ||= pth(x);
      if (fx && ok) { m.sum += pay(x) * fx + llDec(o.extraCost) * (T ? pay(x) / T : P ? n / P : 0); m.okC += ok; }
      if (fx && n && !str(o.splitOf) && m.guess === null) m.guess = pay(x) * fx / n;
    }
  }
  for (const [code, e] of Object.entries(list)) if (!M.has(code) && plain(e) && e.adj && str(e.name)) M.set(code, { code, name: str(e.name), option: str(e.option), ok: 0, seen: true, bought: 0, date: '', supplier: '', thumb: '', sum: 0, okC: 0, guess: null });
  return { at, list: [...M.values()].map(m => { const e = plain(list[m.code]) ? list[m.code] : {}; return { code: m.code, name: m.name, option: m.option, now: m.seen || Math.round(+e.adj) ? m.ok + (Math.round(+e.adj) || 0) : null, ok: m.seen ? m.ok : null, coming: m.coming, bought: m.bought, date: m.date, supplier: m.supplier, loc: str(e.loc) || [...(spots.get(m.code) || [])].join(', '), thumb: m.thumb, path: m.path || '',
    cost: m.okC && m.sum ? fix(m.sum / m.okC) : m.guess ? fix(m.guess) : null, costStatus: m.okC && m.sum ? '실측' : m.guess ? '예상' : '미확인' }; }).sort((a, b) => a.name.localeCompare(b.name, 'ko')) };
}
function lotlogFromFile(text) {
  let j; try { j = JSON.parse(text.replace(/^\ufeff/, '')); } catch { throw Error('JSON 파일이 아니거나 내용이 깨졌어요.'); }
  if (!plain(j) || j.app !== 'lotlog') throw Error('랏로그에서 내보낸 파일이 아니에요. 랏로그 설정의 ‘데이터·출력’에서 전체 내보내기를 해 주세요.');
  if (Number(j.version) > 1) throw Error('이 앱이 아직 모르는 랏로그 버전의 파일이에요.');
  if (j.type === 'single') throw Error('주문 1건만 담긴 파일이라 재고를 계산할 수 없어요. 랏로그에서 전체 내보내기를 해 주세요.');
  return readLotlog(j, Date.parse(j.exportedAt) || Date.now());
}
function lotlogFromHere() {
  const rd = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, orders = rd(LL.orders), items = rd(LL.items);
  if (!Array.isArray(orders) && !Array.isArray(items)) throw Error('이 브라우저에는 랏로그 데이터가 없어요. 랏로그와 같은 주소·같은 브라우저에서 열었을 때만 바로 읽을 수 있어요. 랏로그의 전체 내보내기 파일로 불러와 주세요.');
  return readLotlog({ orders, items, stock: rd(LL.stock), loc: rd(LL.loc) }, Date.now());
}
const llMat = code => D.materials.find(m => m.llCode === code && !m.deletedAt) || D.materials.find(m => m.llCode === code);
/* 불러오기 전 비교: 지금 재료와 랏로그 값을 맞춰 보고 새 재료·바뀜·그대로로 나눔 */
function llNext(x, src, cost) {
  const c = llMat(x.code), f = c?.ll?.factor || 1, unit = x.cost === null ? null : fix(x.cost / f), id = 'm_ll_' + x.code;
  const m = c ? clone(c) : { id: get('materials', id) ? uid('m_') : id, code: newCode('M'), llCode: x.code, name: x.name, spec: x.option, color: '', texture: '', supplier: x.supplier, unit: '개', cost: unit, costStatus: x.costStatus, costSrc: 'lotlog', loss: null, alt: '', loc: x.loc, memo: '', photos: [], createdAt: Date.now() };
  m.llName = x.name; m.llOpt = x.option; m.ll = { now: x.now, factor: f, at: src.at, seen: x.now !== null, ok: x.ok, coming: x.coming, bought: x.bought, date: x.date, ...(src.sat ? { sat: src.sat } : {}) };
  if (c && cost && c.costSrc === 'lotlog' && unit !== null && c.costStatus !== '확정') { m.cost = unit; m.costStatus = x.costStatus; }
  if (c && !m.loc && x.loc) m.loc = x.loc; delete m.deletedAt; return [c, m];
}
function llDiff(src, cost) {
  return src.list.map(x => { const [c, m] = llNext(x, src, cost), was = c ? handOf(c) : null, now = handOf(m), dq = !!c && was !== now, dc = !!c && (c.cost === null ? m.cost !== null : Math.abs(c.cost - (m.cost ?? 0)) > 1e-4) || !!c && c.costStatus !== m.costStatus;
    return { x, c, m, was, now, dq, dc, kind: !c || c.deletedAt ? 'new' : dq || dc ? 'chg' : 'same', twin: !c && live('materials').some(y => nk(y.name) === nk(x.name) && nk(y.spec) === nk(x.option)) }; });
}
async function applyLotlog(src, codes, { cost, pics }) {
  const put = [], n = { add: 0, upd: 0, bad: 0 }, L = src.list.filter(x => codes.has(x.code)).map(x => [x, ...llNext(x, src, cost)]);
  if (pics) await pool(L.filter(([x, , m]) => !m.photos.length && (x.thumb || (src.cloud && x.path))), 4, async ([x, , m]) => { try { m.photos = [await addPhoto(x.thumb || await cloudPhoto(LL_BKT, x.path))]; } catch { n.bad++; } });
  for (const [, c, m] of L) { put.push(m); c ? n.upd++ : n.add++; }
  await commit({ materials: put }); return n;
}
/* 랏로그의 '출고 CSV 차감'이 읽는 열 이름(품목명·옵션·수량)으로, 아직 반영하지 않은 사용·손실만 내보냄 */
function lotlogOut() {
  const rows = [], skip = [], ids = [];
  for (const m of D.materials.filter(m => m.ll)) {
    const L = ledgerOf(m.id).filter(e => ['사용', '손실', '정정'].includes(e.k) && !e.refl), q = fix(-L.reduce((a, e) => a + e.q, 0) / m.ll.factor); if (!L.length || !q) continue;
    if (q < 0 || Math.abs(q - Math.round(q)) > 1e-6) { skip.push(m.name); continue; }
    rows.push([m.llName ?? m.name, m.llOpt ?? m.spec, Math.round(q)]); ids.push(...L.map(e => e.id));
  }
  return { rows, skip, ids };
}

/* ════ 8. 랏프라이스(원가계산기) 연동 ════
   RambdaHub/lotprice의 백업 형식(app:'lotprice', version:1)과 fixDraft 필드에 맞춤.
   - 매입 원가 칸에만 개당 제작 원가를 넣고 판매가·마진은 비워 둠
   - updatedAt을 제작 마감 시각으로 고정 → 랏프라이스에서 나중에 고친 품목은 다시 가져와도 덮어쓰지 않음 */
const priceRuns = () => live('runs').filter(r => r.close && goodOf(r) > 0);
function lotpricePack(ids, labor) {
  let s = {}; try { s = JSON.parse(localStorage.getItem('lotprice:v1:settings')) || {}; } catch {}
  const n = v => v === undefined || v === null ? '' : v, items = [], skip = [];
  for (const r of ids.map(id => get('runs', id))) {
    const c = runCost(r), u = labor ? c.unitFull : c.unitCash; if (u === null) { skip.push(r.data.name); continue; }
    items.push({ id: 'lm-' + r.id, name: `${r.data.name} · ${r.code}${c.un.length ? ' (미확인 원가 있음)' : ''}`.slice(0, 80), unit: '1개', mode: 'price', cur: 'KRW', rate: 1, buy: Math.round(u * 1e4) / 1e4, qty: 1, per: 1, inland: '', fwd: '', price: '', lossRate: 0,
      pack: n(s.pack), fee: n(s.fee), ...(s.vat ? { vat: s.vat } : {}), ...(s.round ? { round: s.round } : {}), how: s.how || 'ceil', ...(s.target !== undefined ? { target: s.target } : {}), createdAt: r.close.at, updatedAt: r.close.at });
  }
  return { pack: { app: 'lotprice', version: 1, exportedAt: new Date().toISOString(), settings: {}, items }, skip, linked: Object.keys(s).length > 0 };
}
const costRows = ids => [['상품명', '상품 식별값', '제작 건 식별값', '레시피 버전', '제작 완료일', '정상 완성 수량', '개당 재료비(원)', '개당 제작 원가·인건비 제외(원)', '개당 제작 원가·인건비 포함(원)', '총 인건비(원)', '제작 시간(분)', '원가 확정 상태', '미확인 항목'],
  ...ids.map(id => { const r = get('runs', id), c = runCost(r), g = c.good, v = x => x === null ? '미확인' : fix(Math.round(x * 100) / 100); return [r.data.name, get('recipes', r.recipeId)?.code || '', r.code, r.ver, r.endDay, g, v((c.direct + c.loss) / g), v(c.unitCash), v(c.unitFull), v(c.labor), mins(r) ?? '미확인', costState(r, c), c.un.join(' / ')]; })];
const costState = (r, c = runCost(r)) => c.un.length ? '미확인 포함' : c.prov ? '검수 전' : r.close.uses.every(u => u.costStatus === '확정') ? '확정' : r.close.uses.some(u => u.costStatus === '예상') ? '예상 포함' : '실측';

/* ════ 9. 표 내보내기 ════ */
const na = v => v === null || v === undefined ? '미확인' : v;
const TABLES = {
  레시피: () => [['식별값', '상품명', '버전', '카테고리', '제작 방식', '상태', '예상 제작 시간(분)', '확인된 원가·인건비 제외(원)', '원가·인건비 포함(원)', '미확인 항목', '태그', '등록일', '수정일'], ...live('recipes').map(r => { const c = estimate(r.data); return [r.code, r.data.name, r.ver, r.data.category, r.data.type, r.status, na(r.data.minutes), c.cash, na(c.full), c.un.join(' / '), r.data.tags.join(' '), day(r.createdAt), day(r.updatedAt)]; })],
  재료: () => [['식별값', '랏로그 식별값', '재료명', '규격', '색상', '소재', '매입처', '단위', '단위당 원가(원)', '원가 상태', '손실률(%)', '현재 재고', '제작 예정', '사용 가능', '보관 위치', '메모'], ...live('materials').map(m => [m.code, m.llCode || '', m.name, m.spec, m.color, m.texture, m.supplier, m.unit, na(m.cost), m.costStatus, m.loss ?? '', na(onHand(m)), reserved(m.id), na(avail(m.id)), m.loc, m.memo])],
  제작: () => [['제작 건', '상품명', '레시피 버전', '상태', '목표', '정상', '불량', '실패', '재작업', '시작일', '완료일', '제작 시간(분)', '총제작원가·인건비 제외(원)', '총제작원가·인건비 포함(원)', '개당 원가·인건비 제외(원)', '미확인 항목', '메모'], ...live('runs').map(r => { const c = runCost(r), k = r.close || {}; return [r.code, r.data.name, r.ver, r.status, r.target, k.good ?? '', k.bad ?? '', k.fail ?? '', k.rework ?? '', r.startDay, r.endDay, na(mins(r)), c.est ? '' : c.cash, c.est ? '' : na(c.full), c.unitCash ?? '', c.est ? '' : c.un.join(' / '), r.memo]; })],
  손실: () => [['일시', '제작 건', '재료', '수량', '단위', '단위당 원가(원)', '원인', '사용 수량에 포함', '사유', '메모'], ...live('losses').map(l => [dt(l.at), get('runs', l.runId)?.code || '', l.name, l.qty, l.unit, na(l.cost), l.kind, l.included ? '예' : '아니요', l.why, l.memo])],
  완성품: () => [['식별값', '상품명', '제작 건', '레시피 버전', '제작일', '검수일', '정상 완성', '현재 보유', '판매 가능', '예약', '판매 완료', '불량', '폐기', '개당 원가·인건비 제외(원)', '개당 원가·인건비 포함(원)', '보관 위치', '판매 상태', '메모'], ...live('lots').map(l => { const r = get('runs', l.runId), q = lotQ(l), c = runCost(r), w = lotWaste(l); return [l.code, r.data.name, r.code, r.ver, r.endDay, l.inspDay, q.made, q.held, q.avail, q.res, q.sold, w.bad, w.waste, na(c.unitCash), na(c.unitFull), l.loc, q.st, l.memo]; })]
};
