/* ════ 10. 화면 공통 ════ */
const IC = { r: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7"/>', p: '<path d="M14.5 5.5a4 4 0 0 0 5 5L10 20a2.5 2.5 0 0 1-4-4z"/>', i: '<circle cx="11" cy="11" r="7"/><path d="M16.5 16.5L21 21M8 11l2.2 2.2L14 9.5"/>', g: '<path d="M4 8l8-4 8 4v9l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v9"/>', s: '<path d="M5 20V11M12 20V4M19 20v-6"/>' };
const TABS = [['recipe', '레시피', 'r'], ['make', '제작', 'p'], ['insp', '검수', 'i'], ['goods', '완성품', 'g'], ['stats', '통계', 's']];
const V0 = () => ({ q: '', sort: 'upd', cat: '', prod: '', st: '', from: '', to: '', type: '', x: '' });
let tab = 'recipe', sub = { recipe: 'recipes', make: 'runs' }, vs = {}, stack = [], month = day().slice(0, 7);
const vkey = () => sub[tab] || tab, vw = () => vs[vkey()] ||= V0();
const svg = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const ph = (id, k = 'r') => `<div class="ph">${id ? `<img data-ph="${esc(id)}" alt="">` : svg(IC[k])}</div>`;
const bd = (t, c = '') => `<span class="bd ${c}">${esc(t)}</span>`;
const opt = (list, v, first) => (first !== undefined ? `<option value="">${esc(first)}</option>` : '') + list.map(o => { const [a, b] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(a)}"${String(a) === String(v ?? '') ? ' selected' : ''}>${esc(b)}</option>`; }).join('');
let toastT;
function toast(m, err) { const t = $('#toast'); t.textContent = m; t.className = 'toast' + (err ? ' e' : ''); t.hidden = false; if (t.showPopover) { try { t.hidePopover(); } catch {} t.style.cssText = 'margin:0 auto;inset:auto auto calc(76px + env(safe-area-inset-bottom)) 50%;border:0'; t.showPopover(); } clearTimeout(toastT); toastT = setTimeout(() => { try { t.hidePopover?.(); } catch {} t.hidden = true; }, err ? 6500 : 3600); }
let askR;
function ask(title, body, yes = '확인', danger, no = '취소') { $('#aT').textContent = title; $('#aB').innerHTML = body; $('#aY').textContent = yes; $('#aN').textContent = no; $('#aY').className = 'btn ' + (danger ? 'k' : 'p'); $('#dAsk').showModal(); return new Promise(r => askR = r); }
$('#dAsk').onclose = () => { askR?.(false); askR = null; };
$('#dAsk').addEventListener('click', e => { const b = e.target.closest('[data-ask]'); if (b) { const r = askR; askR = null; $('#dAsk').close(); r?.(b.dataset.ask === '1'); } });

const matName = m => m ? m.name + (m.spec ? ` · ${m.spec}` : '') : '삭제된 재료';
const sBd = s => bd(s, { '제작 가능': 'g', 확정: 'g', '재료 부족': 'r', '샘플 제작': 'u', 보류: 'y', '제작 중': 'u', '일시 중지': 'y', '재료 준비': 'u', '제작 완료': 'y', '검수 대기': 'y', '검수 완료': 'g', 실패: 'r', '판매 가능': 'g', '승인 대기': 'y', '판매 중지': 'r' }[s]);
const cBd = s => bd(s, { 미확인: 'r', 예상: 'y', 실측: 'u', 확정: 'g' }[s]);
const stT = (m, h = onHand(m)) => h === null ? '재고 미확인' : `${nf(h)}${m.unit}`;

/* ── 목록 ── */
const inP = (t, v) => (!v.from || day(t) >= v.from) && (!v.to || day(t) <= v.to);
const hit = (q, ...a) => { const s = nk(a.flat().filter(Boolean).join(' ')); return nk(q).split(' ').every(w => s.includes(w)); };
const goodsHeld = rid => live('lots').filter(l => get('runs', l.runId)?.recipeId === rid).reduce((a, l) => a + lotQ(l).held, 0);
const matText = d => d.lines.flatMap(l => { const m = get('materials', l.matId); return m ? [m.name, m.spec, m.code] : []; });
const recipeOpts = () => live('recipes').map(r => [r.id, `${r.data.name} (${r.code})`]);
const runBase = (r, v) => (!v.cat || r.data.category === v.cat) && (!v.prod || r.recipeId === v.prod) && (!v.st || r.status === v.st || (v.st === '진행' && isActive(r))) && inP(r.createdAt, v) && hit(v.q, r.data.name, r.code, r.data.tags, r.memo, matText(r.data));
const runRow = r => ({ id: r.id, act: 'run', pic: r.photos[0] || r.data.photos[0], ic: 'p', t: r.data.name, s: `${r.code} · v${r.ver}`, b: sBd(r.status) + (r.timer.on ? bd('타이머 작동 중', 'u') : ''), a: r.close ? `정상 ${nf(goodOf(r))} / 목표 ${nf(r.target)}` : `목표 ${nf(r.target)}개`, z: minT(mins(r)), upd: r.updatedAt, reg: r.createdAt, cost: runCost(r).cash, time: mins(r) ?? -1, stock: goodOf(r) });
const LISTS = {
  recipes: { ic: 'r', empty: ['아직 레시피가 없어요', '상품 1개를 만들 때 쓰는 재료와 시간을 적어 두면 원가와 필요한 재료를 자동으로 계산해요.', '<button class="btn p" data-a="newRecipe">레시피 만들기</button><button class="btn" data-a="lotlog">랏로그에서 재료 불러오기</button>'],
    st: () => R_STAT, rows: v => live('recipes').filter(r => (!v.cat || r.data.category === v.cat) && (!v.type || r.data.type === v.type) && (!v.st || r.status === v.st) && (!v.x || (v.x === 'short') === isShort(r)) && inP(r.createdAt, v) && hit(v.q, r.data.name, r.code, r.data.tags, r.data.memo, r.data.concept, matText(r.data))).map(r => { const c = estimate(r.data), h = goodsHeld(r.id); return { id: r.id, act: 'recipe', pic: r.data.photos[0], ic: 'r', t: r.data.name, s: `${r.code} · v${r.ver}`, b: sBd(r.status) + (r.status !== '재료 부족' && isShort(r) ? bd('재료 부족', 'r') : ''), a: `${c.un.length ? '확인된 원가 ' : ''}${won(c.cash)}`, z: `완성품 ${nf(h)}개`, upd: r.updatedAt, reg: r.createdAt, cost: c.cash, time: r.data.minutes ?? -1, stock: h }; }) },
  mats: { ic: 'g', empty: ['아직 재료가 없어요', '랏로그에 있는 재료를 불러오거나 직접 등록하세요.', '<button class="btn p" data-a="lotlog">랏로그에서 불러오기</button><button class="btn" data-a="newMat">직접 등록</button>'],
    st: () => C_STAT, rows: v => live('materials').filter(m => { const h = onHand(m), av = avail(m.id); return (!v.st || (costOk(m) ? m.costStatus : '미확인') === v.st) && (!v.x || (v.x === 'none' ? h === null : v.x === 'zero' ? h !== null && av <= 0 : h > 0)) && inP(m.createdAt, v) && hit(v.q, m.name, m.spec, m.code, m.llCode, m.color, m.supplier, m.memo); }).map(m => { const h = onHand(m), av = avail(m.id); return { id: m.id, act: 'mat', pic: m.photos[0], ic: 'g', t: m.name, s: [m.spec, m.supplier].filter(Boolean).join(' · ') || m.code, b: (h === null ? bd('재고 미확인', 'y') : av < 0 ? bd('부족', 'r') : h === 0 ? bd('재고 없음', 'r') : '') + cBd(costOk(m) ? m.costStatus : '미확인') + (m.ll ? bd('랏로그', 'u') : ''), a: costOk(m) ? `${wonx(m.cost)}/${esc(m.unit)}` : '원가 미확인', z: h === null ? (m.ll?.coming ? `검수 전 ${nf(m.ll.coming)}개` : '미확인') : stT(m, h), upd: m.updatedAt, reg: m.createdAt, cost: m.cost ?? -1, time: 0, stock: h ?? -1 }; }) },
  runs: { ic: 'p', empty: ['제작 건이 없어요', '레시피를 골라 목표 수량을 정하면 필요한 재료를 미리 잡아 둬요. 재고는 실제 사용 수량을 확정할 때만 줄어요.', '<button class="btn p" data-a="newRun">제작 등록</button>'], st: () => [['진행', '진행 중 전체'], ...RUN_STAT], rows: v => live('runs').filter(r => runBase(r, v)).map(runRow) },
  losses: { ic: 'p', empty: ['손실 기록이 없어요', '파손, 분실, 접착 실패처럼 못 쓰게 된 재료를 남기면 재고와 원가에 한 번만 반영해요.', '<button class="btn p" data-a="newLoss">손실 기록</button>'],
    st: () => L_KIND, rows: v => live('losses').filter(l => { const r = get('runs', l.runId); return (!v.st || l.kind === v.st) && (!v.prod || r?.recipeId === v.prod) && inP(l.at, v) && hit(v.q, l.name, l.why, l.memo, r?.code, r?.data.name); }).map(l => ({ id: l.id, act: 'loss', pic: l.photos?.[0], ic: 'p', t: l.name, s: `${dt(l.at)} · ${get('runs', l.runId)?.code || '제작 건 없음'}`, b: bd(l.kind, 'r') + (l.included ? bd('사용 수량에 포함') : ''), a: `${nf(l.qty)}${esc(l.unit)}`, z: l.cost === null ? '원가 미확인' : won(l.qty * l.cost), upd: l.updatedAt, reg: l.at, cost: l.cost === null ? -1 : l.qty * l.cost, time: 0, stock: l.qty })) },
  insp: { ic: 'i', empty: ['검수할 제작 건이 없어요', '제작을 마치고 검수를 요청하면 여기에 나타나요.', ''], st: () => ['제작 완료', '검수 대기', '검수 완료', ...I_RES.map(k => ['res:' + k, `검수 결과: ${k}`])],
    rows: v => live('runs').filter(r => ['제작 완료', '검수 대기', '검수 완료'].includes(r.status) && runBase(r, v.st.startsWith('res:') ? { ...v, st: '' } : v) && (!v.st.startsWith('res:') || r.insp.some(i => i.res === v.st.slice(4)))).sort((a, b) => (a.status === '검수 완료') - (b.status === '검수 완료')).map(r => ({ ...runRow(r), a: `검수 대상 ${nf(toInspect(r))}개`, z: pending(r) > 0 ? `남음 ${nf(pending(r))}개` : `정상 ${nf(sumQ(r, '정상'))}개` })) },
  goods: { ic: 'g', empty: ['완성품이 없어요', '검수에서 정상으로 기록한 수량이 제작 건별로 쌓여요. 판매하려면 판매 승인을 따로 해야 해요.', ''], st: () => ['승인 대기', '판매 가능', '판매 중지', '품절'],
    rows: v => live('lots').map(l => ({ l, r: get('runs', l.runId), q: lotQ(l) })).filter(({ l, r, q }) => r && (!v.cat || r.data.category === v.cat) && (!v.prod || r.recipeId === v.prod) && (!v.st || q.st === v.st) && inP(l.createdAt, v) && hit(v.q, r.data.name, l.code, r.code, r.data.tags, l.memo, l.loc, matText(r.data))).map(({ l, r, q }) => { const c = runCost(r); return { id: l.id, act: 'lot', pic: r.photos[0] || r.data.photos[0], ic: 'g', t: r.data.name, s: `${l.code} · ${r.endDay || ''} 제작`, b: sBd(q.st) + (q.res ? bd(`예약 ${nf(q.res)}`, 'u') : ''), a: `보유 ${nf(q.held)}개`, z: c.unitCash === null ? '' : `개당 ${won(c.unitCash)}`, upd: l.updatedAt, reg: l.createdAt, cost: c.unitCash ?? -1, time: mins(r) ?? -1, stock: q.held }; }) }
};
const SORT = [['upd', '최근 수정순'], ['reg', '최근 등록순'], ['name', '이름순'], ['cost', '원가 높은 순'], ['costA', '원가 낮은 순'], ['time', '제작 시간 긴 순'], ['stock', '재고 많은 순'], ['stockA', '재고 적은 순']];
const SF = { reg: (a, b) => b.reg - a.reg, upd: (a, b) => b.upd - a.upd || b.stock - a.stock, name: (a, b) => a.t.localeCompare(b.t, 'ko'), cost: (a, b) => b.cost - a.cost, costA: (a, b) => a.cost - b.cost, time: (a, b) => b.time - a.time, stock: (a, b) => b.stock - a.stock, stockA: (a, b) => a.stock - b.stock };
const nFil = v => ['cat', 'prod', 'st', 'type', 'x'].filter(k => v[k]).length + (v.from || v.to ? 1 : 0);
function listHTML() {
  const k = vkey(), L = LISTS[k], v = vw(), rows = L.rows(v); if (!(k === 'insp' && v.sort === 'upd')) rows.sort(SF[v.sort]);
  if (!rows.length) return v.q || nFil(v) ? `<div class="empty"><h2>조건에 맞는 기록이 없어요</h2><p class="sub">검색어나 필터를 바꿔 보세요.</p><div class="btns"><button class="btn" data-a="clearF">검색·필터 지우기</button></div></div>` : `<div class="empty"><h2>${L.empty[0]}</h2><p class="sub">${L.empty[1]}</p>${L.empty[2] ? `<div class="btns">${L.empty[2]}</div>` : ''}</div>`;
  const cap = v.max || 120, cut = rows.slice(0, cap), at = r => `data-a="open" data-v="${r.act}" data-id="${esc(r.id)}"`;
  return `<p class="sub sm n" style="margin:0 2px 8px">${nf(rows.length)}건</p>` + (D.S.view === 'card'
    ? `<div class="grid">${cut.map(r => `<button class="card" ${at(r)}>${ph(r.pic, r.ic)}<span class="cb"><b>${esc(r.t)}</b><span class="sub sm">${esc(r.s)}</span><span class="bds">${r.b}</span><span class="kv n sm"><span class="b">${r.a}</span><span class="sub rt">${r.z}</span></span></span></button>`).join('')}</div>`
    : `<div class="list">${cut.map(r => `<button class="li" ${at(r)}>${ph(r.pic, r.ic)}<div><b>${esc(r.t)}</b><div class="sub sm">${esc(r.s)}</div><div class="bds" style="margin-top:3px">${r.b}</div></div><div class="rt n sm"><div class="b">${r.a}</div><div class="sub">${r.z}</div></div></button>`).join('')}</div>`)
    + (rows.length > cap ? `<div class="btns f" style="margin-top:12px"><button class="btn" data-a="more">더 보기 (${nf(rows.length - cap)}건 남음)</button></div>` : '');
}
/* ── 첫 화면 숫자 ── */
function dashHTML() {
  const R = live('runs'), M = day().slice(0, 7), mo = R.filter(r => r.close && r.endDay.startsWith(M)), c = mo.map(runCost), un = c.some(x => x.un.length), n = (...s) => R.filter(r => s.includes(r.status)).length, sh = live('recipes').filter(r => !['아이디어', '보류', '종료'].includes(r.status) && (r.status === '재료 부족' || isShort(r))).length;
  const A = [['전체 레시피', nf(live('recipes').length), 'recipes', ''], ['제작 대기', nf(n('대기', '재료 준비')), 'runs', '대기'], ['제작 중', nf(n('제작 중', '일시 중지')), 'runs', '제작 중'], ['검수 대기', nf(n('제작 완료', '검수 대기')), 'insp', '검수 대기'], ['정상 완성품', nf(live('lots').reduce((a, l) => a + lotQ(l).held, 0)), 'goods', ''], ['재료 부족', nf(sh), 'recipes', 'short', sh], ['월간 제작 수량', nf(mo.reduce((a, r) => a + goodOf(r), 0)), 'stats', ''], [un ? '월 원가(확인분)' : '월간 제작 원가', won(c.reduce((a, x) => a + x.cash, 0)), 'stats', '']];
  return `<div class="dash">${A.map(a => `<button data-a="dash" data-k="${a[2]}" data-s="${a[3]}"${a[4] ? ' class="al"' : ''}><small>${a[0]}</small><b class="n${a[1].length > 8 ? ' lg' : ''}">${a[1]}</b></button>`).join('')}</div>`;
}
function render() {
  { const n = SB.session ? dirtyN() : 0, b = $('#syncB'); b.classList.toggle('dot', n > 0); b.setAttribute('aria-label', n ? `수동 동기화, 올리지 않은 변경 ${n}개` : '수동 동기화'); }
  $('#nav').innerHTML = TABS.map(t => `<button data-a="tab" data-t="${t[0]}"${t[0] === tab ? ' aria-current="page"' : ''}>${svg(IC[t[2]])}${t[1]}</button>`).join('');
  const has = STORES.some(s => D[s].length), old = has && Date.now() - (D.S.backupAt || 0) > 14 * 864e5 && D.recipes.length + D.runs.length > 2;
  const warn = old ? `<div class="note warn" style="margin-bottom:10px;display:flex;gap:8px;align-items:center;justify-content:space-between"><span>${D.S.backupAt ? '마지막 백업 후 2주가 지났어요.' : '아직 백업한 적이 없어요.'} 기록은 이 브라우저에만 있어요.</span><button class="btn" data-a="backup">백업</button></div>` : '';
  if (tab === 'stats') { $('#page').innerHTML = warn + dashHTML() + statsHTML(); return; }
  const v = vw(), k = vkey(), seg = { recipe: [['recipes', '레시피'], ['mats', '재료']], make: [['runs', '제작 건'], ['losses', '손실']] }[tab], add = { recipes: ['newRecipe', '레시피 만들기'], mats: ['newMat', '재료 등록'], runs: ['newRun', '제작 등록'], losses: ['newLoss', '손실 기록'] }[k];
  $('#page').innerHTML = `${warn}${dashHTML()}<div class="bar">${seg ? `<div class="tabs">${seg.map(s => `<button data-a="sub" data-k="${s[0]}" aria-pressed="${s[0] === k}">${s[1]}</button>`).join('')}</div>` : ''}${add ? `<button class="btn p" data-a="${add[0]}" style="margin-left:auto">${add[1]}</button>` : ''}</div>
  <div class="bar"><input class="search" id="q" type="search" value="${esc(v.q)}" placeholder="이름, 재료, 식별값, 태그, 메모" aria-label="검색"><button class="btn" data-a="filter">필터${nFil(v) ? ` ${nFil(v)}` : ''}</button><button class="btn" data-a="view">${D.S.view === 'card' ? '목록 보기' : '사진형 보기'}</button></div>
  ${k === 'mats' && live('materials').length ? '<div class="bar"><button class="btn" data-a="lotlog">랏로그에서 불러오기</button><button class="btn" data-a="lotlogOut">랏로그 출고 CSV</button></div>' : ''}<div id="list">${listHTML()}</div>`;
  hydrate($('#page'));
}
function refresh() { const y = scrollY; render(); scrollTo(0, y); if ($('#dMain').open) paintMain(true); }
function open(v, id) { if ($('#dMain').open) stack.push({ v, id }); else { stack = [{ v, id }]; $('#dMain').showModal(); } paintMain(); }
function paintMain(keep) {
  const t = stack[stack.length - 1]; if (!t) return; const b = $('#mB'), y = b.scrollTop, r = VIEWS[t.v](t.id);
  if (!r) { stack.pop(); return stack.length ? paintMain() : $('#dMain').close(); }
  $('#mBack').hidden = stack.length < 2; $('#mT').textContent = r[0]; b.innerHTML = r[1]; b.scrollTop = keep ? y : 0; hydrate(b); tick();
}
$('#dMain').onclose = () => { stack = []; };

/* ════ 11. 입력 창 ════  값은 모두 ed(문자열 상태)에 두고, 저장할 때 검사·변환 */
let F = null, ed = null, ed0 = '', drT;
const gp = (o, p) => p.split('.').reduce((a, k) => a?.[k], o), sp = (o, p, v) => { const k = p.split('.'), l = k.pop(); gp({ o }, ['o', ...k].join('.'))[l] = v; };
const L_ = (l, i, w) => `<label class="${w || ''}"><span class="lab">${l}</span>${i}</label>`;
const f = {
  t: (l, p, o = {}) => L_(l, `<input class="in" data-b="${p}" value="${esc(gp(ed, p))}" placeholder="${esc(o.ph || '')}"${o.list ? ` list="${o.list}"` : ''} maxlength="${o.max || 200}">`, o.w),
  n: (l, p, o = {}) => L_(l, `<input class="in r" data-b="${p}" inputmode="decimal" value="${esc(gp(ed, p))}" placeholder="${esc(o.ph || '')}">`, o.w),
  a: (l, p, o = {}) => L_(l, `<textarea class="in" data-b="${p}" placeholder="${esc(o.ph || '')}" rows="${o.rows || 3}">${esc(gp(ed, p))}</textarea>`, 'w'),
  s: (l, p, list, first, o = {}) => L_(l, `<select class="in" data-b="${p}"${o.re ? ' data-re' : ''}>${opt(list, gp(ed, p), first)}</select>`, o.w),
  d: (l, p) => L_(l, `<input class="in" type="date" data-b="${p}" value="${esc(gp(ed, p))}">`),
  c: (l, p, o = {}) => `<label class="ck w"><input type="checkbox" data-b="${p}"${o.re ? ' data-re' : ''}${gp(ed, p) ? ' checked' : ''}><span>${l}</span></label>`,
  p: (l, p) => `<div class="w"><span class="lab">${l}</span><div class="pics">${gp(ed, p).map((id, i) => `<div class="pic"><button type="button" class="ph" data-a="zoom" data-id="${id}" aria-label="사진 크게 보기"><img data-ph="${id}" alt=""></button><button type="button" class="rm" data-a="rmPic" data-p="${p}" data-i="${i}" aria-label="사진 빼기"><span>×</span></button></div>`).join('')}<label class="addp">사진 추가<input type="file" accept="image/*" multiple data-pic="${p}" class="sr"></label></div></div>`
};
function form(o) { F = o; ed = o.ed; ed0 = JSON.stringify(ed); $('#fT').textContent = o.title; $('#fS').textContent = o.yes || '저장'; $('#fE').hidden = true; paintForm(); $('#dForm').showModal(); $('#dForm .db').scrollTop = 0; }
function paintForm() { const a = document.activeElement?.dataset?.b; $('#fB').innerHTML = F.html(ed); hydrate($('#fB')); F.live?.(); if (a) document.querySelector(`#fB [data-b="${a}"]`)?.focus({ preventScroll: true }); }
const fErr = m => { $('#fE').textContent = m; $('#fE').hidden = !m; if (m) $('#fE').scrollIntoView({ block: 'nearest' }); };
$('#fB').onsubmit = e => e.preventDefault();
function onEd(e) {
  const t = e.target, p = t.dataset.b; if (!p || !F) return; sp(ed, p, t.type === 'checkbox' ? t.checked : t.value);
  if (F.draft) { clearTimeout(drT); drT = setTimeout(() => F?.draft && kvPut({ id: F.draft, ed, key: F.key }).catch(() => {}), 400); }
  F.on?.(p, t); if ('re' in t.dataset && e.type === 'change') paintForm(); else F.live?.();
}
$('#fB').addEventListener('input', onEd); $('#fB').addEventListener('change', async e => {
  const p = e.target.dataset.pic; if (!p) return onEd(e); const L = [...e.target.files]; e.target.value = '';
  for (const x of L) try { gp(ed, p).push(await addPhoto(x)); } catch (er) { toast(er.message, true); } paintForm();
});
async function closeForm(force) {
  if (!force && F && JSON.stringify(ed) !== ed0 && !await ask('저장하지 않고 닫을까요?', '<p>입력한 내용이 사라져요.</p>', '닫기', true, '계속 입력')) return;
  clearTimeout(drT); if (F?.draft) kvDel(F.draft).catch(() => {}); F = null; $('#dForm').close();
}
$('#dForm').addEventListener('cancel', e => { e.preventDefault(); closeForm(); });
const need = (v, l) => { if (!str(v)) throw Error(`‘${l}’ 칸을 입력해 주세요.`); return str(v); };
const nz = (v, l, { min = 0, int, req: rq } = {}) => { if (!str(v)) { if (rq) throw Error(`‘${l}’ 칸을 입력해 주세요.`); return null; } const n = num(v); if (n === null) throw Error(`‘${l}’ 칸에는 0 이상의 숫자를 입력해 주세요.`); if (n < min) throw Error(`‘${l}’ 칸에는 ${min} 이상을 입력해 주세요.`); if (int && !Number.isInteger(n)) throw Error(`‘${l}’ 칸에는 정수를 입력해 주세요.`); return n; };
const s_ = v => v === null || v === undefined ? '' : String(v);
const dupCode = (s, code, id) => { if (D[s].some(x => x.id !== id && !x.deletedAt && x.code.toLowerCase() === code.toLowerCase())) throw Error(`이미 쓰고 있는 식별값이에요: ${code}`); };

/* ── 재료 고르기 ── */
let pickR = null, pkEd = null;
function pick(cb) { pickR = cb; pkEd = null; $('#pQ').value = ''; paintPick(); $('#dPick').showModal(); }
function paintPick() {
  const q = $('#pQ').value, L = live('materials').filter(m => hit(q, m.name, m.spec, m.code, m.llCode, m.supplier)).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  $('#pNew').innerHTML = pkEd ? `<div class="row" style="margin-top:10px"><div class="fg"><label class="w"><span class="lab">재료명</span><input class="in" id="pkN" value="${esc(q)}"></label><label><span class="lab">단위</span><select class="in" id="pkU">${opt(allUnits(), '개')}</select></label><label><span class="lab">단위당 원가(원)</span><input class="in r" id="pkC" inputmode="decimal" placeholder="모르면 비워 두기"></label></div><div class="btns f" style="margin-top:10px"><button class="btn" data-a="pkNo">취소</button><button class="btn p" data-a="pkSave">등록하고 넣기</button></div></div>` : `<button class="lk" data-a="pkNew">${q ? `‘${esc(q)}’ 새 재료로 등록` : '새 재료 등록'}</button>`;
  $('#pL').innerHTML = L.slice(0, 80).map(m => `<button class="li" data-a="pkOne" data-id="${m.id}">${ph(m.photos[0], 'g')}<div><b>${esc(m.name)}</b><div class="sub sm">${esc([m.spec, m.supplier].filter(Boolean).join(' · '))}</div></div><div class="rt sm n"><div class="b">${stT(m)}</div><div class="sub">${costOk(m) ? wonx(m.cost) : '원가 미확인'}</div></div></button>`).join('') + (L.length > 80 ? `<p class="sub sm">검색하면 나머지 ${nf(L.length - 80)}개도 찾을 수 있어요.</p>` : ''); hydrate($('#pL'));
}
$('#pQ').oninput = paintPick;

/* ── 원가 표 ── */
function costHTML(c, o = {}) {
  const R = [['직접 재료비', c.direct], [c.est || !o.run ? '예상 손실 비용' : '손실 비용', c.loss], ...X_KIND.map(k => [k, c.ex[k]]).filter(x => x[1])], uq = o.per || 0;
  return `<table class="tb"><thead><tr><th>항목</th>${uq > 1 ? `<th>${nf(uq)}개 전체</th><th>개당</th>` : '<th>금액</th>'}</tr></thead><tbody>${R.map(x => `<tr><td>${x[0]}</td><td>${won(x[1])}</td>${uq > 1 ? `<td>${won(x[1] / uq)}</td>` : ''}</tr>`).join('')}
  <tr class="t"><td>${c.un.length ? '확인된 원가 소계' : '총제작원가'}<div class="sub sm" style="font-weight:400">인건비 제외 · 실제 지출</div></td><td>${won(c.cash)}</td>${uq > 1 ? `<td>${won(c.cash / uq)}</td>` : ''}</tr>
  <tr><td>제작 인건비</td><td>${c.labor === null ? '미확인' : won(c.labor)}</td>${uq > 1 ? `<td>${c.labor === null ? '' : won(c.labor / uq)}</td>` : ''}</tr>
  <tr class="t"><td>${c.un.length ? '확인된 원가 소계' : '총제작원가'}<div class="sub sm" style="font-weight:400">인건비 포함 · 내부 분석용</div></td><td>${won(c.full)}</td>${uq > 1 ? `<td>${c.full === null ? '' : won(c.full / uq)}</td>` : ''}</tr></tbody></table>
  ${c.un.length ? `<div class="note warn" style="margin-top:8px"><b>원가 미확인 ${c.un.length}개</b> · 0원으로 넣지 않고 합계에서 뺐어요.<br>${esc(c.un.join(', '))}</div>` : ''}${c.labor === null ? `<p class="sub sm" style="margin-top:6px">인건비를 계산하지 못했어요: ${c.laborWhy}</p>` : ''}<p class="sub sm" style="margin-top:6px">포장비, 판매 수수료, 배송비는 넣지 않았어요. 랏프라이스에서 계산하세요.</p>`;
}
const dl = o => `<dl class="dl">${o.filter(x => str(x[1])).map(x => `<dt>${x[0]}</dt><dd>${esc(x[1])}</dd>`).join('')}</dl>`;
const picsHTML = L => L.length ? `<div class="pics" style="margin-bottom:12px">${L.map(id => `<button class="ph" style="width:104px;height:104px;border-radius:10px;border:0;padding:0" data-a="zoom" data-id="${id}" aria-label="사진 크게 보기"><img data-ph="${id}" alt=""></button>`).join('')}</div>` : '';
const histHTML = L => `<ul class="hist">${[...L].reverse().map(x => `<li><time class="n">${dt(x.at)}</time><span>${esc(x.text)}</span></li>`).join('')}</ul>`;
