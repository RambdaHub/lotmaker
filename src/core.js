'use strict';
/* ════ 1. 기본 도구 ════ */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = (p = '') => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const clone = o => structuredClone(o);
const str = v => String(v ?? '').trim();
const fix = n => Math.round(n * 1e6) / 1e6 + 0;          // 0.1+0.2 같은 소수 오차 제거
const num = v => {                                        // 빈칸·숫자가 아닌 값은 0이 아니라 null
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const t = String(v ?? '').normalize('NFKC').replace(/[,\s원]/g, '');
  return /^\d+(\.\d*)?$|^\.\d+$/.test(t) ? +t : null;
};
const nf = (n, d = 4) => new Intl.NumberFormat('ko-KR', { maximumFractionDigits: d }).format(n);
const day = (t = Date.now()) => new Date(t + 9 * 36e5).toISOString().slice(0, 10);   // 항상 Asia/Seoul 기준
const dt = t => t ? new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(t) : '';
const newCode = p => p + '-' + Array.from({ length: 5 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random() * 32 | 0]).join('');

const R_TYPE = ['단일 디자인', '반복 제작', '한정 제작', '주문 제작', '랜덤 구성'];
const R_STAT = ['아이디어', '샘플 제작', '검수 대기', '확정', '제작 가능', '재료 부족', '보류', '종료'];
const RUN_STAT = ['대기', '재료 준비', '제작 중', '일시 중지', '제작 완료', '검수 대기', '검수 완료', '실패', '취소'];
const C_STAT = ['미확인', '예상', '실측', '확정'];
const X_KIND = ['제작용 소모품비', '외주 제작비', '기타 직접 제작비', '간접비'];
const L_KIND = ['파손', '분실', '조립 실패', '접착 실패', '규격 불일치', '디자인 변경', '품질 불량', '재작업'];
const I_RES = ['정상', '재작업 필요', '불량', '폐기', '검수 보류'];
const REVIEW = ['미검토', '검토 중', '검토 완료'], NOTICE = ['미작성', '작성 중', '작성 완료'];
const UNIT0 = ['개', '세트', '쌍', 'g', 'kg', 'mm', 'cm', 'm', 'ml', '장', '롤'];
const PHYS = { g: ['질량', 1], kg: ['질량', 1000], mm: ['길이', 1], cm: ['길이', 10], m: ['길이', 1000], ml: ['부피', 1] };
const DEF = {
  id: 'settings', brand: '', contact: '', brandMemo: '', cats: ['키링', '책갈피', '팔찌', '기타'], units: [], diffs: ['쉬움', '보통', '어려움'],
  checks: ['디자인·색상·규격', '조립 및 연결 링 체결 상태', '부자재 고정 및 접착 상태', '흠집·균열·파손', '날카로운 부분·오염', '기능 이상', '최종 외관'], checksBy: {},
  locs: [], rate: null, round: 1, loss: 0, view: 'card', backupAt: 0
};

/* ════ 2. 저장소 (IndexedDB) ════ */
const STORES = ['materials', 'recipes', 'runs', 'losses', 'lots', 'ledger'];
const D = { materials: [], recipes: [], runs: [], losses: [], lots: [], ledger: [], S: clone(DEF), T: {} };   // T: 완전히 지운 기록의 표시(다른 기기에도 지워졌다고 알리는 용도)
let db, seq = 0, bc = null;
const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const done = tx => new Promise((ok, no) => { tx.oncomplete = () => ok(); tx.onabort = () => no(tx.lmErr || tx.error || Error('저장하지 못했어요.')); tx.onerror = () => {}; });
function openDB() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('lotmaker', 1);
    r.onupgradeneeded = () => { for (const s of [...STORES, 'photos', 'snaps', 'kv']) r.result.createObjectStore(s, { keyPath: 'id' }); };
    r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); ok(r.result); }; r.onerror = () => no(r.error);
  });
}
async function reload() {
  const tx = db.transaction([...STORES, 'kv']), all = await Promise.all([...STORES.map(s => req(tx.objectStore(s).getAll())), req(tx.objectStore('kv').get('settings')), req(tx.objectStore('kv').get('seq')), req(tx.objectStore('kv').get('tombs'))]);
  STORES.forEach((s, i) => D[s] = all[i]); D.S = { ...clone(DEF), ...all[STORES.length] }; seq = all[STORES.length + 1]?.n || 0; D.T = all[STORES.length + 2]?.map || {}; memo.clear();
}
/* 모든 저장은 이 함수 하나로만 함.
   - 여러 기록을 한 번에 저장하고, 하나라도 실패하면 전부 취소
   - 다른 창에서 먼저 바뀌었으면(seq 불일치) 저장하지 않음 → 재고 이중 차감 방지
   - add에 넣은 재고 기록은 같은 id가 이미 있으면 전체가 취소됨 → 같은 제작 건을 두 번 차감할 수 없음 */
async function commit(put = {}, { add = {}, del = {}, settings, clear, kv: extra = [], tombs } = {}) {
  const T = clear ? {} : tombs || { ...D.T }; if (!clear && !tombs) { for (const s in del) for (const id of del[s]) T[s + '|' + id] = Date.now(); for (const g of [put, add]) for (const s in g) for (const d of g[s]) delete T[s + '|' + d.id]; }
  const tx = db.transaction([...STORES, 'kv'], 'readwrite'), fin = done(tx), kv = tx.objectStore('kv'), now = Date.now();
  const cur = kv.get('seq');
  cur.onsuccess = () => {
    if ((cur.result?.n || 0) !== seq) { tx.lmErr = Object.assign(Error('다른 창에서 먼저 바뀐 내용이 있어 저장하지 않았어요. 최신 내용을 불러왔으니 다시 시도해 주세요.'), { stale: true }); return tx.abort(); }
    try {
      if (clear) STORES.forEach(s => tx.objectStore(s).clear());
      for (const s in put) for (const d of put[s]) { if (!clear && s !== 'ledger' && !d._keep) d.updatedAt = now; delete d._keep; tx.objectStore(s).put(d); }
      for (const s in add) for (const d of add[s]) { const r = tx.objectStore(s).add(d); r.onerror = () => { tx.lmErr = Error('이미 반영된 재고 기록이라 두 번 차감하지 않았어요.'); }; }
      for (const s in del) for (const id of del[s]) tx.objectStore(s).delete(id);
      if (settings) { settings.updatedAt = now; kv.put(settings); }
      for (const d of extra) kv.put(d); kv.put({ id: 'tombs', map: T });
      kv.put({ id: 'seq', n: seq + 1 });
    } catch (e) { tx.lmErr = e; tx.abort(); }
  };
  try { await fin; } catch (e) {
    if (e.stale) { await reload(); refresh(); }
    if (e.name === 'QuotaExceededError') throw Error('저장 공간이 부족해요. 백업을 받은 뒤 사진을 정리해 주세요.');
    throw e;
  }
  seq++;
  if (clear) await reload(); else {
    for (const g of [put, add]) for (const s in g) for (const d of g[s]) { const i = D[s].findIndex(x => x.id === d.id); i < 0 ? D[s].push(d) : D[s][i] = d; }
    for (const s in del) D[s] = D[s].filter(x => !del[s].includes(x.id));
    if (settings) D.S = settings; D.T = T;
  }
  memo.clear(); bc?.postMessage(1);
}
const kvPut = d => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(d); return done(tx); };
const kvGet = id => req(db.transaction('kv').objectStore('kv').get(id));
const kvDel = id => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').delete(id); return done(tx); };
const live = s => D[s].filter(x => !x.deletedAt);
const get = (s, id) => D[s].find(x => x.id === id);

/* ════ 3. 단위·원가·재고 계산 (화면과 무관한 순수 계산) ════ */
const memo = new Map();
const once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
const allUnits = () => [...UNIT0, ...D.S.units];
// 같은 물리 단위끼리만 변환. 그 밖(쌍→개, g→ml 등)은 null
const conv = (q, a, b) => a === b ? q : PHYS[a] && PHYS[b] && PHYS[a][0] === PHYS[b][0] ? fix(q * PHYS[a][1] / PHYS[b][1]) : null;
const unitsFor = u => PHYS[u] ? Object.keys(PHYS).filter(k => PHYS[k][0] === PHYS[u][0]) : [u];
const costOk = m => !!m && m.cost !== null && m.cost !== undefined && m.costStatus !== '미확인';
const lossOf = (l, m) => l.loss ?? m?.loss ?? D.S.loss ?? 0;

/* 원가 엔진. lines: {name, q(재료 단위), cost|null, loss%}, extras: {kind,name,amt|null,status}
   cash = 인건비 제외, full = 인건비 포함(시간이나 시급을 모르면 null). 미확인은 0원으로 치지 않고 un에 모음 */
function calc({ lines = [], extras = [], minutes = null, rate = null, lossRows = [] }) {
  const o = { direct: 0, loss: 0, ex: Object.fromEntries(X_KIND.map(k => [k, 0])), un: [] };
  for (const l of lines) { if (l.cost === null || l.q === null) { o.un.push(l.name + (l.q === null ? ' (단위 변환 불가)' : '')); continue; } o.direct += l.q * l.cost; o.loss += l.q * l.cost * (l.loss || 0) / 100; }
  for (const l of lossRows) if (l.cost === null) o.un.push(l.name + ' (손실)'); else o.loss += l.q * l.cost;
  for (const x of extras) if (x.amt === null || x.status === '미확인') o.un.push(x.name || x.kind); else o.ex[x.kind] = (o.ex[x.kind] || 0) + x.amt;
  o.un = [...new Set(o.un)]; o.labor = minutes === null || rate === null ? null : minutes / 60 * rate;
  o.laborWhy = minutes === null ? '제작 시간 없음' : rate === null ? '시간당 인건비 미설정' : '';
  o.cash = fix(o.direct + o.loss + Object.values(o.ex).reduce((a, b) => a + b, 0)); o.full = o.labor === null ? null : fix(o.cash + o.labor); o.direct = fix(o.direct); o.loss = fix(o.loss);
  return o;
}
const matSnap = m => ({ id: m.id, code: m.code, name: m.name, spec: m.spec, unit: m.unit, cost: costOk(m) ? m.cost : null, costStatus: m.costStatus, loss: m.loss });
const lookNow = id => { const m = get('materials', id); return m ? matSnap(m) : null; };
const estimate = (data, qty = 1, look = lookNow) => calc({
  lines: data.lines.map(l => { const m = look(l.matId), q = m && conv(l.qty, l.unit, m.unit); return { name: m?.name || '삭제된 재료', q: q === null || q === undefined ? null : q * qty, cost: m?.cost ?? null, loss: lossOf(l, m) }; }),
  extras: data.extras.map(x => ({ ...x, amt: x.amt === null ? null : x.amt * qty })), minutes: data.minutes === null ? null : data.minutes * qty, rate: D.S.rate
});
// 재료별 총필요량(예상 손실 포함). 낱개로 세는 단위는 올림
function needs(data, qty, look = lookNow) {
  const M = new Map();
  for (const l of data.lines) { const m = look(l.matId); if (!m) continue; const q = conv(l.qty, l.unit, m.unit), g = M.get(m.id) || { m, per: 0, net: 0 }; if (q === null) g.bad = true; else { g.per += q * (1 + lossOf(l, m) / 100); g.net += q; } M.set(m.id, g); }
  return [...M.values()].map(g => { const up = x => PHYS[g.m.unit] ? fix(x) : Math.ceil(fix(x)); return { ...g, req: up(g.per * qty), plan: up(g.net * qty) }; });
}
/* 재고 장부: 수량을 직접 고치지 않고 기록(ledger)의 합으로만 계산.
   랏로그 연결 재료 = 마지막으로 불러온 랏로그 현재고 − 랏메이커에서 쓴 양(랏로그에 이미 반영한 기록은 제외)
   직접 등록 재료 = 마지막 실사 수량 + 그 뒤의 기록. 실사가 한 번도 없으면 null(미확인) */
const ledgerOf = id => once('L' + id, () => D.ledger.filter(e => e.mat === id).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1)));
// 랏로그 반영 완료로 표시했어도, 불러온 랏로그 재고가 출고 CSV를 만든 때보다 옛것이면(sat < outAt) 아직 반영 전으로 봄
const inLot = (e, ll) => !!e.refl && e.refl <= ll.at && !(ll.sat && e.outAt && ll.sat < e.outAt);
// 랏로그에서 한 번도 검수·조정하지 않은 품목은 0개가 아니라 null(미확인). seen이 없는 옛 기록은 현재고와 정상 입고가 모두 0이면 미확인으로 봄
const llNow = ll => ll.now === null || ll.now === undefined || (ll.seen === undefined && !ll.now && !ll.ok) ? null : ll.now;
const onHand = m => once('H' + m.id, () => handOf(m));
const handOf = m => {
  if (m.ll) return llNow(m.ll) === null ? null : fix(ledgerOf(m.id).reduce((v, e) => ['사용', '손실', '정정'].includes(e.k) && !inLot(e, m.ll) ? v + e.q : v, llNow(m.ll) * m.ll.factor));
  let v = null; for (const e of ledgerOf(m.id)) if (e.k === '실사') v = e.set; else if (v !== null) v += e.q; return v === null ? null : fix(v);
};
const isActive = r => !r.close && !r.deletedAt;
const reserved = (id, skip) => fix(D.runs.filter(r => isActive(r) && r.id !== skip).reduce((a, r) => a + (once('N' + r.id, () => needs(r.data, r.target, x => r.mats[x])).find(n => n.m.id === id)?.req || 0), 0));
const avail = (id, skip) => { const m = get('materials', id), h = m ? onHand(m) : null; return h === null ? null : fix(h - reserved(id, skip)); };
function simulate(data, qty) {
  const rows = needs(data, qty).map(n => { const av = avail(n.m.id); return { ...n, av, short: av === null ? null : Math.max(0, fix(n.req - av)), max: av === null || !n.per ? null : Math.max(0, Math.floor(fix(av / n.per))) }; });
  const K = rows.filter(r => r.max !== null);
  return { rows, max: K.length ? Math.min(...K.map(r => r.max)) : null, unknown: rows.filter(r => r.av === null).length, cost: estimate(data, qty), minutes: data.minutes === null ? null : data.minutes * qty };
}
const isShort = r => simulate(r.data, 1).rows.some(x => x.short > 0);

/* 타이머: 화면이 꺼지거나 앱을 닫아도 저장된 시작 시각으로 다시 계산 */
const tmMs = (t, now = Date.now()) => t.acc + (t.on ? Math.max(0, now - t.on) : 0);
const hms = ms => { const s = Math.floor(ms / 1000), p = n => String(n).padStart(2, '0'); return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
const mins = r => { const ms = tmMs(r.timer); return ms > 0 ? Math.round(ms / 6e3) / 10 : null; };
const minT = m => m === null ? '미입력' : m >= 60 ? `${nf(Math.floor(m / 60))}시간${m % 60 >= .05 ? ` ${nf(m % 60, 1)}분` : ''}` : `${nf(m, 1)}분`;

/* 제작 건의 검수 집계와 실제 원가 */
const sumQ = (r, k) => r.insp.filter(i => i.res === k).reduce((a, i) => a + i.qty, 0);
const toInspect = r => r.close ? r.close.good + r.close.rework : 0;
const pending = r => toInspect(r) - sumQ(r, '정상') - sumQ(r, '불량') - sumQ(r, '폐기');
const goodOf = r => !r.close ? 0 : r.status === '검수 완료' ? sumQ(r, '정상') : r.close.good;
const runLosses = r => live('losses').filter(l => l.runId === r.id);
function runCost(r) {
  if (!r.close) return { ...estimate(r.data, r.target, id => r.mats[id]), est: true };
  const c = calc({ lines: r.close.uses.map(u => ({ name: u.name, q: u.qty, cost: u.cost, loss: 0 })), extras: r.close.extras, minutes: mins(r), rate: r.close.rate,
    lossRows: runLosses(r).filter(l => !l.included).map(l => ({ name: l.name, q: l.qty, cost: l.cost })) });   // 사용 수량에 이미 넣은 손실은 다시 더하지 않음
  const g = goodOf(r); c.good = g; c.unitCash = g ? c.cash / g : null; c.unitFull = g && c.full !== null ? c.full / g : null; c.prov = r.status !== '검수 완료'; return c;
}
function lotQ(l) {
  const r = get('runs', l.runId), S = k => l.moves.filter(m => m.k === k).reduce((a, m) => a + m.qty, 0), made = r ? sumQ(r, '정상') : 0;
  const sold = S('판매') + S('예약 판매') - S('반품 입고'), bad = S('불량'), waste = S('폐기'), res = S('예약') - S('예약 해제') - S('예약 판매'), held = made - sold - bad - waste, ok = !!l.approval && !l.hold;
  return { made, sold, bad, waste, res, held, avail: ok ? Math.max(0, held - res) : 0, free: held - res, st: !l.approval ? '승인 대기' : l.hold ? '판매 중지' : held <= 0 ? '품절' : '판매 가능' };
}
function lotWaste(l) { const r = get('runs', l.runId), q = lotQ(l); return { bad: q.bad + (r ? sumQ(r, '불량') + r.close.bad : 0), waste: q.waste + (r ? sumQ(r, '폐기') : 0) }; }
const SAFE0 = { age: false, use: '', texture: '', spec: '', origin: '', maker: '', caution: '', review: '미검토', reviewMemo: '', notice: '미작성', ip: '미검토' };
const safeMissing = s => [[s.age, '판매 대상 연령(만 14세 이상) 확인'], [s.use, '제품 용도'], [s.texture, '소재'], [s.spec, '규격'], [s.origin, '원산지'], [s.maker, '제조·조립 정보'], [s.caution, '주의 사항'], [s.review === '검토 완료', '안전관리 검토'], [s.notice === '작성 완료', '상품정보제공고시'], [s.ip === '검토 완료', '지식재산권 검토']].filter(x => !x[0]).map(x => x[1]);

const rnd = n => { const u = +D.S.round; return u ? Math.round(fix(n / u)) * u : Math.round(n * 100) / 100; };
const won = n => n === null || n === undefined ? '미확인' : nf(rnd(n), 2) + '원';
const wonx = n => n === null || n === undefined ? '미확인' : nf(n, 4) + '원';
