/* ════ 14. 입력 양식 ════ */
const ymd = v => { if (!/^\d{4}-\d\d-\d\d$/.test(v)) throw Error('날짜를 골라 주세요.'); return v; };
const words = s => [...new Set(str(s).split(/[\s,#]+/).filter(Boolean))].slice(0, 30);
const linesOf = s => [...new Set(str(s).split('\n').map(str).filter(Boolean))];
const X0 = () => ({ kind: X_KIND[0], name: '', amt: '', status: '확정' });
const xRows = (tot) => ed.extras.map((x, i) => `<div class="row"><div class="hd"><b class="sm">추가 비용 ${i + 1}</b><button type="button" class="del" data-a="rmRow" data-p="extras" data-i="${i}" aria-label="빼기">×</button></div><div class="fg">${f.s('종류', `extras.${i}.kind`, X_KIND)}${f.t('이름', `extras.${i}.name`, { ph: '예: 접착제' })}${f.n(tot ? '전체 금액(원)' : '1개당 금액(원)', `extras.${i}.amt`, { ph: '모르면 비워 두기' })}${f.s('확인 상태', `extras.${i}.status`, C_STAT)}</div></div>`).join('') + '<button type="button" class="btn" data-a="addX">추가 비용 넣기</button>';
const xSave = () => ed.extras.filter(x => str(x.name) || str(x.amt)).map(x => { const amt = nz(x.amt, '추가 비용'); return { kind: x.kind, name: str(x.name), amt, status: amt === null ? '미확인' : x.status }; });
const edX = (L, k = 1) => L.map(x => ({ kind: x.kind, name: x.name, amt: x.amt === null ? '' : String(fix(x.amt * k)), status: x.status }));

function recipeForm(r, draft) {
  const d = r?.data || cleanData({}), id = r?.id || null;
  form({ title: r ? '레시피 수정' : '레시피 만들기', draft: 'draft:recipe', key: id,
    ed: { ...clone(d), code: r?.code || newCode('R'), status: r?.status || R_STAT[0], limit: s_(d.limit), minutes: s_(d.minutes), tags: d.tags.join(' '), lines: d.lines.map(l => ({ ...l, qty: s_(l.qty), loss: s_(l.loss) })), extras: edX(d.extras), nv: false, ...draft },
    html: () => `<div class="fg">${f.p('사진 (첫 사진이 대표)', 'photos')}${f.t('상품명', 'name', { w: 'w' })}${f.t('고유 식별값', 'code')}${f.s('카테고리', 'category', [...new Set([...D.S.cats, ed.category].filter(Boolean))], '선택 안 함')}${f.s('제작 방식', 'type', R_TYPE, undefined, { re: 1 })}${f.s('레시피 상태', 'status', R_STAT)}${ed.type === '한정 제작' ? f.n('한정 수량', 'limit') : ''}</div>
    <section class="sec"><h3>재료 구성 <span class="sub sm" style="font-weight:400">상품 1개 기준</span></h3>${ed.lines.map((l, i) => { const m = get('materials', l.matId); return `<div class="row"><div class="hd"><b>${esc(matName(m))}</b><button type="button" class="del" data-a="rmRow" data-p="lines" data-i="${i}" aria-label="재료 빼기">×</button></div><div class="sub sm" style="margin-bottom:6px">${m && costOk(m) ? `${wonx(m.cost)}/${esc(m.unit)} · ${m.costStatus}` : '원가 미확인'} · ${m ? stT(m) : ''}</div><div class="fg t">${f.n('사용 수량', `lines.${i}.qty`)}${f.s('단위', `lines.${i}.unit`, [...new Set([...(m ? unitsFor(m.unit) : []), l.unit])])}${f.n('예상 손실률(%)', `lines.${i}.loss`, { ph: `기본 ${nf(m?.loss ?? D.S.loss)}` })}${f.t('대체 재료', `lines.${i}.alt`)}${f.t('메모', `lines.${i}.memo`)}</div></div>`; }).join('')}<button type="button" class="btn k" data-a="addLine">재료 추가</button></section>
    <section class="sec"><h3>제작 시간과 추가 비용</h3><div class="fg" style="margin-bottom:10px">${f.n('1개당 예상 제작 시간(분)', 'minutes')}${f.s('제작 난이도', 'diff', [...new Set([...D.S.diffs, ed.diff].filter(Boolean))], '선택 안 함')}</div>${xRows()}<p class="note n" id="fCost" style="margin-top:10px"></p></section>
    <section class="sec"><h3>상세 정보</h3><div class="fg">${f.t('디자인 콘셉트', 'concept', { w: 'w' })}${f.t('색상', 'colors')}${f.t('크기', 'size', { ph: '예: 45×60mm' })}${f.t('중량', 'weight', { ph: '예: 약 18g' })}${f.t('태그', 'tags', { ph: '띄어쓰기로 구분' })}${f.a('제작 설명', 'desc', { rows: 5 })}${f.a('주의 사항', 'caution')}${f.a('메모', 'memo')}</div></section>
    ${r ? `<section class="sec">${D.runs.some(x => x.recipeId === id && x.ver === r.ver) ? `<p class="note">버전 ${r.ver}으로 만든 제작 건이 있어서, 내용을 바꾸면 자동으로 버전 ${r.ver + 1}이 돼요. 이전 기록과 원가는 바뀌지 않아요.</p>` : f.c('이전 내용을 남기고 새 버전으로 저장', 'nv')}</section>` : ''}`,
    live: () => { const el = $('#fCost'); if (!el) return; const c = estimate({ lines: ed.lines.map(l => ({ ...l, qty: num(l.qty) ?? 0, loss: num(l.loss) })), extras: ed.extras.filter(x => x.name || x.amt).map(x => ({ ...x, amt: num(x.amt) })), minutes: num(ed.minutes) }); el.innerHTML = `${c.un.length ? '확인된 원가 소계' : '개당 예상 원가'} <b>${won(c.cash)}</b> · 인건비 포함 <b>${won(c.full)}</b>${c.un.length ? `<br>미확인: ${esc(c.un.join(', '))}` : ''}`; },
    async save() {
      const cur = id && get('recipes', id), name = need(ed.name, '상품명'), code = need(ed.code, '고유 식별값'); dupCode('recipes', code, id);
      const data = cleanData({ name, category: ed.category, concept: str(ed.concept), colors: str(ed.colors), size: str(ed.size), weight: str(ed.weight), diff: ed.diff, type: ed.type, limit: ed.type === '한정 제작' ? nz(ed.limit, '한정 수량', { min: 1, int: true }) : null, desc: str(ed.desc), caution: str(ed.caution), memo: str(ed.memo), tags: words(ed.tags), minutes: nz(ed.minutes, '예상 제작 시간'), photos: ed.photos,
        lines: ed.lines.map(l => { const q = nz(l.qty, `${get('materials', l.matId)?.name || '재료'}의 사용 수량`, { req: true }); if (!q) throw Error(`${get('materials', l.matId)?.name || '재료'}의 사용 수량은 0보다 커야 해요.`); return { id: l.id, matId: l.matId, qty: q, unit: l.unit, loss: nz(l.loss, '예상 손실률'), alt: str(l.alt), memo: str(l.memo) }; }), extras: xSave() });
      let n;
      if (!cur) n = { id: uid('r_'), code, status: ed.status, ver: 1, data, hist: [], safety: clone(SAFE0), createdAt: Date.now() };
      else { n = clone(cur); n.code = code; n.status = ed.status; if (JSON.stringify(cleanData(cur.data)) !== JSON.stringify(data)) { if (ed.nv || D.runs.some(x => x.recipeId === id && x.ver === cur.ver)) archive(n); n.data = data; } }
      await commit({ recipes: [n] }); toast(!cur ? '레시피를 만들었어요.' : n.ver > cur.ver ? `버전 ${n.ver}으로 저장했어요.` : '저장했어요.'); if (!cur) setTimeout(() => open('recipe', n.id));
    } });
}
function archive(n) { n.hist.push({ ver: n.ver, at: Date.now(), data: clone(n.data), cash: estimate(n.data).cash, mats: Object.fromEntries(n.data.lines.map(l => [l.matId, lookNow(l.matId)]).filter(x => x[1])) }); n.ver = Math.max(n.ver, ...n.hist.map(h => h.ver)) + 1; }

function matForm(m) {
  const id = m?.id || null, o = m || CLEAN.materials({ code: newCode('M') });
  form({ title: m ? '재료 수정' : '재료 등록', ed: { ...clone(o), cost: s_(o.cost), loss: s_(o.loss), factor: s_(o.ll?.factor ?? 1), init: '' },
    html: () => `<div class="fg">${f.p('사진', 'photos')}${f.t('재료명', 'name', { w: 'w' })}${f.t('고유 식별값', 'code')}${f.t('규격', 'spec', { ph: '예: 골드 12mm' })}${f.t('색상', 'color')}${f.t('소재', 'texture')}${f.t('매입처', 'supplier')}${f.t('보관 위치', 'loc', { list: 'locL' })}<datalist id="locL">${opt(D.S.locs)}</datalist></div>
    <section class="sec"><h3>단위와 원가</h3><div class="fg">${f.s('재고 단위', 'unit', [...new Set([...allUnits(), ed.unit])], undefined, { re: 1 })}${m?.ll ? f.n(`랏로그 1개에 든 양(${esc(ed.unit)})`, 'factor') : ''}${f.n(`${esc(ed.unit)}당 원가(원)`, 'cost', { ph: '모르면 비워 두기' })}${f.s('원가 확인 상태', 'costStatus', C_STAT)}${f.n('예상 손실률(%)', 'loss', { ph: `기본 ${nf(D.S.loss)}` })}${m ? '' : f.n('현재 재고', 'init', { ph: '모르면 비워 두기' })}</div>${m?.ll ? '<p class="sub sm" style="margin-top:6px">예: 체인 1개가 1m면 단위를 cm, 든 양을 100으로 넣으세요. 원가도 바꾼 단위 기준으로 적어 주세요.</p>' : ''}<p class="sub sm" style="margin-top:6px">원가를 비우면 0원이 아니라 ‘미확인’으로 따로 보여 드려요.</p></section>
    <section class="sec"><div class="fg">${f.t('대체 재료', 'alt', { w: 'w' })}${f.a('메모', 'memo')}</div></section>`,
    on: p => { if (p === 'cost' && str(ed.cost) && ed.costStatus === '미확인') { ed.costStatus = '예상'; $('[data-b=costStatus]').value = '예상'; } },
    async save() {
      const cur = id && get('materials', id), name = need(ed.name, '재료명'), code = need(ed.code, '고유 식별값'), cost = nz(ed.cost, '단위당 원가'); dupCode('materials', code, id);
      const n = { ...(cur ? clone(cur) : { id: uid('m_'), createdAt: Date.now(), ll: null }), name, code, photos: ed.photos, unit: ed.unit, cost, costStatus: cost === null ? '미확인' : ed.costStatus, loss: nz(ed.loss, '예상 손실률'), ...Object.fromEntries(['spec', 'color', 'texture', 'supplier', 'loc', 'alt', 'memo'].map(k => [k, str(ed[k])])) };
      if (cur?.ll) { n.ll.factor = nz(ed.factor, '랏로그 1개에 든 양', { req: true }); if (!n.ll.factor) throw Error('랏로그 1개에 든 양은 0보다 커야 해요.'); if (cost !== cur.cost) n.costSrc = 'manual'; }
      if (cur && (cur.unit !== n.unit || cur.ll?.factor !== n.ll?.factor)) {
        if (ledgerOf(id).length) throw Error('이미 재고 기록이 있어 단위를 바꿀 수 없어요. 새 재료로 등록해 주세요.');
        if (D.runs.some(r => isActive(r) && r.mats[id])) throw Error('진행 중인 제작 건이 쓰고 있어 단위를 바꿀 수 없어요.');
        const bad = live('recipes').find(r => r.data.lines.some(l => l.matId === id && conv(1, l.unit, n.unit) === null)); if (bad) throw Error(`‘${bad.data.name}’ 레시피가 다른 종류의 단위를 쓰고 있어요. 레시피에서 이 재료를 뺀 뒤 바꿔 주세요.`);
      }
      const init = cur ? null : nz(ed.init, '현재 재고'); await commit({ materials: [n] }, init === null ? {} : { add: { ledger: [{ id: uid('e_'), t: Date.now(), mat: n.id, k: '실사', q: init, set: init, memo: '처음 등록' }] } }); toast('저장했어요.');
    } });
}
function stockForm(id) {
  const m = get('materials', id), h = onHand(m);
  form({ title: '입고·실사', ed: { k: h === null ? '실사' : '입고', q: '', cost: '', memo: '' }, html: () => `<p class="note" style="margin-bottom:12px"><b>${esc(matName(m))}</b><br>현재 재고 ${stT(m, h)}</p><div class="fg">${h === null ? '' : f.s('종류', 'k', [['입고', '입고 (더하기)'], ['실사', '실사 (센 수량으로 맞추기)']], undefined, { re: 1, w: 'w' })}${f.n(ed.k === '실사' ? `지금 있는 수량(${esc(m.unit)})` : `들어온 수량(${esc(m.unit)})`, 'q')}${f.n(`${esc(m.unit)}당 원가(원)`, 'cost', { ph: '바뀐 경우만' })}${f.t('메모', 'memo', { w: 'w' })}</div>`,
    async save() { const q = nz(ed.q, '수량', { req: true }), c = nz(ed.cost, '원가'), n = clone(get('materials', id)); if (c !== null) { n.cost = c; n.costStatus = '실측'; } if (ed.k === '입고' && !q) throw Error('들어온 수량은 0보다 커야 해요.'); await commit({ materials: [n] }, { add: { ledger: [{ id: uid('e_'), t: Date.now(), mat: id, k: ed.k, q, ...(ed.k === '실사' ? { set: q } : {}), memo: str(ed.memo) }] } }); toast('재고를 반영했어요.'); } });
}
function runForm(r, rid) {
  const L = live('recipes'); if (!r && !L.length) return toast('레시피를 먼저 만들어 주세요.', true);
  const id = r?.id;
  form({ title: r ? '제작 건 수정' : '제작 등록', ed: r ? { rid: r.recipeId, ver: String(r.ver), target: String(r.target), startDay: r.startDay, memo: r.memo, video: r.video, photos: clone(r.photos) } : { rid: rid || '', ver: '', target: '', startDay: day(), memo: '', video: '', photos: [] },
    html: () => { const c = get('recipes', ed.rid); if (c && !r && ![c.ver, ...c.hist.map(h => h.ver)].includes(+ed.ver)) ed.ver = String(c.ver); return `<div class="fg">${r ? `<p class="note w"><b>${esc(r.data.name)}</b> · 레시피 버전 ${r.ver}</p>` : f.s('레시피', 'rid', recipeOpts(), '골라 주세요', { re: 1, w: 'w' }) + (c ? f.s('레시피 버전', 'ver', [[c.ver, `버전 ${c.ver} (지금)`], ...[...c.hist].reverse().map(h => [h.ver, `버전 ${h.ver}`])]) : '')}${f.n('목표 제작 수량', 'target')}${f.d('제작 시작일', 'startDay')}${f.a('작업 메모', 'memo')}${f.t('영상 참조', 'video', { w: 'w', ph: '영상 주소나 파일 이름' })}${f.p('작업 사진', 'photos')}</div><div id="rNeed" style="margin-top:12px"></div>`; },
    live: () => { const c = get('recipes', ed.rid), q = num(ed.target), el = $('#rNeed'); if (!el) return; const data = r ? r.data : c && (+ed.ver === c.ver ? c.data : c.hist.find(h => h.ver === +ed.ver)?.data); if (!data || !q) return el.innerHTML = ''; const N = needs(data, q).map(n => ({ ...n, a: avail(n.m.id, id) })), sh = N.filter(n => n.a !== null && n.a < n.req), un = N.filter(n => n.a === null); el.innerHTML = (sh.length ? `<div class="note warn"><b>부족한 재료</b><ul>${sh.map(n => `<li>${esc(n.m.name)} ${nf(fix(n.req - Math.max(0, n.a)))}${esc(n.m.unit)}</li>`).join('')}</ul></div>` : '') + (un.length ? `<p class="note warn">재고 미확인: ${esc(un.map(n => n.m.name).join(', '))}</p>` : '') + (!sh.length && !un.length && N.length ? '<p class="note">재료가 충분해요.</p>' : ''); },
    async save() {
      const target = nz(ed.target, '목표 제작 수량', { min: 1, int: true, req: true }), base = { target, startDay: ed.startDay ? ymd(ed.startDay) : '', memo: str(ed.memo), video: str(ed.video), photos: ed.photos };
      if (r) { const cur = get('runs', id); if (!isActive(cur)) throw Error('이미 마감한 제작 건이에요.'); const n = { ...clone(cur), ...base }; if (cur.target !== target) n.hist.push({ at: Date.now(), text: `목표 수량 ${cur.target} → ${target}` }); await commit({ runs: [n] }); return toast('저장했어요.'); }
      const c = get('recipes', ed.rid); if (!c) throw Error('레시피를 골라 주세요.'); const v = +ed.ver, data = clone(v === c.ver ? c.data : c.hist.find(h => h.ver === v).data);
      if (data.limit) { const used = live('runs').filter(x => x.recipeId === c.id && x.status !== '취소').reduce((a, x) => a + (x.close ? goodOf(x) : x.target), 0); if (used + target > data.limit) throw Error(`한정 수량 ${data.limit}개를 넘어요. 지금 ${Math.max(0, data.limit - used)}개까지 등록할 수 있어요.`); }
      const n = CLEAN.runs({ id: uid('p_'), code: `P-${day().slice(2).replace(/-/g, '')}-${newCode('').slice(1, 5)}`, recipeId: c.id, ver: v, data, mats: Object.fromEntries(data.lines.map(l => [l.matId, lookNow(l.matId)]).filter(x => x[1])), status: '대기', endDay: '', ...base, hist: [{ at: Date.now(), text: '제작 등록' }], createdAt: Date.now() });
      await commit({ runs: [n] }); toast('제작 건을 등록했어요. 재고는 아직 줄지 않았어요.'); setTimeout(() => open('run', n.id));
    } });
}
/* 마감: 실제 사용 수량을 확정하고 재고를 한 번만 차감 */
function stockCheck(U) { // U: [재료id, 추가로 쓰는 양]
  const bad = U.map(([id, q]) => { const m = get('materials', id), h = m && onHand(m); return m && q > 0 && h !== null && h - q < -1e-9 ? `${m.name} (재고 ${nf(h)}${m.unit}, 사용 ${nf(q)}${m.unit})` : ''; }).filter(Boolean);
  if (bad.length) throw Error(`재고보다 많이 쓸 수 없어요: ${bad.join(', ')}. 사용 수량이 맞다면 재료의 재고를 먼저 맞춰 주세요.`);
}
const useRows = () => ed.uses.map((u, i) => { const m = get('materials', u.matId), h = m ? onHand(m) : null; return `<div class="row"><div class="hd"><b>${esc(u.name)}</b><button type="button" class="del" data-a="rmRow" data-p="uses" data-i="${i}" aria-label="빼기">×</button></div>${f.n(`실제 사용 수량(${esc(u.unit)}) · 예정 ${nf(u.plan)} · ${h === null ? '재고 미확인' : `재고 ${nf(h)}`}`, `uses.${i}.qty`)}</div>`; }).join('') + '<button type="button" class="btn" data-a="addUse">다른 재료 추가</button>';
const readUses = () => { const M = new Map(); for (const u of ed.uses) { const q = nz(u.qty, `${u.name}의 사용 수량`) || 0; if (q) M.set(u.matId, fix((M.get(u.matId) || 0) + q)); } return M; };
const useDoc = (id, q, r) => { const m = get('materials', id) || r.mats[id]; return { matId: id, name: matName(m), unit: m.unit, qty: q, cost: costOk(m) ? m.cost : null, costStatus: costOk(m) ? m.costStatus : '미확인' }; };
function closeRun(id, k) {
  const r = get('runs', id), N = needs(r.data, r.target, x => r.mats[x]), canc = k === '취소';
  form({ title: { 완료: '제작 완료하기', 실패: '실패 처리', 취소: '취소 처리' }[k], yes: canc ? '취소 처리하고 재고 반영' : '확정하고 재고 차감',
    ed: { endDay: day(), good: k === '완료' ? String(r.target) : '0', bad: '0', fail: k === '실패' ? String(r.target) : '0', rework: '0', minutes: s_(mins(r)), uses: N.filter(n => !n.bad).map(n => ({ matId: n.m.id, name: matName(n.m), unit: n.m.unit, plan: n.plan, qty: canc ? '0' : String(n.plan) })), extras: canc ? [] : edX(r.data.extras, r.target), go: true },
    html: () => `${canc ? '<p class="note" style="margin-bottom:12px">아직 쓰지 않은 예정 재료는 바로 풀려요. 이미 썼거나 버린 재료가 있으면 아래에 적어 주세요. 이 수량은 되돌아오지 않아요.</p>' : `<div class="fg t">${f.n('정상', 'good')}${f.n('불량', 'bad')}${f.n('실패', 'fail')}${f.n('재작업 필요', 'rework')}${f.d('제작 완료일', 'endDay')}${f.n('총 제작 시간(분)', 'minutes', { ph: '모르면 비워 두기' })}</div>`}
    <section class="sec"><h3>실제 사용한 재료</h3>${runLosses(r).length ? `<p class="note warn" style="margin-bottom:8px">손실로 따로 기록한 수량(${esc(runLosses(r).filter(l => !l.included).map(l => `${l.name} ${nf(l.qty)}${l.unit}`).join(', ') || '없음')})은 이미 차감했어요. 여기에는 빼고 적어 주세요.</p>` : ''}${useRows()}</section>
    ${canc ? '' : `<section class="sec"><h3>추가 비용 <span class="sub sm" style="font-weight:400">이 제작 건 전체 금액</span></h3>${xRows(true)}</section>${k === '완료' ? f.c('바로 검수 요청하기', 'go') : ''}`}`,
    async save() {
      const cur = clone(get('runs', id)); if (!isActive(cur)) throw Error('이미 마감한 제작 건이라 다시 차감하지 않았어요.');
      const q = Object.fromEntries([['good', '정상'], ['bad', '불량'], ['fail', '실패'], ['rework', '재작업']].map(([x, l]) => [x, nz(ed[x], `${l} 수량`, { int: true }) || 0])), sum = q.good + q.bad + q.fail + q.rework;
      if (!canc && !sum) throw Error('만든 수량을 하나 이상 입력해 주세요.'); if (k === '실패' && q.good + q.rework) throw Error('정상이나 재작업 수량이 있으면 ‘제작 완료하기’로 마감해 주세요.');
      const U = readUses(); stockCheck([...U]); const mn = nz(ed.minutes, '총 제작 시간'), now = Date.now(), n = cur, t = n.timer;
      if (t.on) { t.acc = tmMs(t, now); t.on = null; } t.ended = true;
      if (!canc && s_(mins(r)) !== str(ed.minutes) && mn !== mins(n)) { n.hist.push({ at: now, text: `작업 시간 직접 수정: ${minT(mins(n))} → ${minT(mn)}` }); t.acc = (mn || 0) * 6e4; }
      n.endDay = ymd(ed.endDay); n.startDay ||= n.endDay; n.close = { at: now, uses: [...U].map(([i, x]) => useDoc(i, x, r)), extras: xSave(), rate: D.S.rate, ...q };
      n.status = canc ? '취소' : q.good + q.rework === 0 ? '실패' : ed.go ? '검수 대기' : '제작 완료';
      n.hist.push({ at: now, text: canc ? '취소 처리' : `${n.status === '실패' ? '실패 처리' : '제작 완료'} · 정상 ${q.good}, 불량 ${q.bad}, 실패 ${q.fail}, 재작업 ${q.rework}` });
      await commit({ runs: [n] }, { add: { ledger: [...U].map(([i, x]) => ({ id: `use:${id}:${i}`, t: now, mat: i, k: '사용', q: -x, run: id, memo: `${n.code} ${n.data.name}` })) } }); toast(U.size ? '사용 수량을 확정하고 재고를 차감했어요.' : '처리했어요. 차감한 재료는 없어요.');
    } });
}
function fixUse(id) {
  const r = get('runs', id), k = r.close, qOk = ['제작 완료', '검수 대기'].includes(r.status) && !r.insp.length, old = new Map(k.uses.map(u => [u.matId, u]));
  form({ title: '사용 재료·비용 정정', yes: '정정하기', ed: { ...Object.fromEntries(['good', 'bad', 'fail', 'rework'].map(x => [x, String(k[x])])), uses: k.uses.map(u => ({ matId: u.matId, name: u.name, unit: u.unit, plan: u.qty, qty: String(u.qty) })), extras: edX(k.extras), why: '' },
    html: () => `<p class="note" style="margin-bottom:12px">잘못 입력한 경우에만 쓰세요. 달라진 만큼만 재고에 더하거나 빼고, 정정 기록이 남아요.</p>${qOk ? `<div class="fg t">${f.n('정상', 'good')}${f.n('불량', 'bad')}${f.n('실패', 'fail')}${f.n('재작업 필요', 'rework')}</div>` : ''}<section class="sec"><h3>실제 사용한 재료</h3>${useRows()}</section><section class="sec"><h3>추가 비용 (전체 금액)</h3>${xRows(true)}</section><section class="sec">${f.t('정정 사유', 'why')}</section>`,
    async save() {
      const n = clone(get('runs', id)), U = readUses(), why = need(ed.why, '정정 사유'), ids = new Set([...U.keys(), ...old.keys()]), dq = [...ids].map(i => [i, fix((U.get(i) || 0) - (old.get(i)?.qty || 0))]).filter(x => x[1]);
      if (JSON.stringify(n.close) !== JSON.stringify(k)) throw Error('그사이 내용이 바뀌었어요. 창을 닫고 다시 열어 주세요.');
      stockCheck(dq); n.close.uses = [...U].map(([i, x]) => old.has(i) ? { ...old.get(i), qty: x } : useDoc(i, x, r)); n.close.extras = xSave();
      if (qOk) { for (const x of ['good', 'bad', 'fail', 'rework']) n.close[x] = nz(ed[x], '수량', { int: true }) || 0; if (!(n.close.good + n.close.rework)) throw Error('정상과 재작업이 모두 0이면 검수할 수량이 없어요. 하나 이상 입력해 주세요.'); }
      n.hist.push({ at: Date.now(), text: `사용 재료·비용 정정: ${why}${dq.length ? ` (${dq.map(([i, q]) => `${old.get(i)?.name || get('materials', i)?.name} ${q > 0 ? '+' : ''}${nf(q)}`).join(', ')})` : ''}` });
      await commit({ runs: [n] }, { add: { ledger: dq.map(([i, q]) => ({ id: uid('e_'), t: Date.now(), mat: i, k: '정정', q: -q, run: id, memo: `${n.code} 정정: ${why}` })) } }); toast('정정했어요.');
    } });
}
function lossForm(rid) {
  form({ title: '손실 기록', yes: '손실 확정', ed: { rid: rid || '', matId: '', qty: '', kind: L_KIND[0], included: false, why: '', memo: '', photos: [] },
    html: () => { const m = get('materials', ed.matId), r = get('runs', ed.rid); return `<div class="fg">${f.s('제작 건', 'rid', live('runs').sort((a, b) => b.createdAt - a.createdAt).map(x => [x.id, `${x.data.name} (${x.code})`]), '제작 건 없음 (보관 중 손실)', { re: 1, w: 'w' })}<div class="w"><span class="lab">재료</span><button type="button" class="btn" style="width:100%;justify-content:space-between" data-a="lossMat">${m ? esc(matName(m)) : '재료 고르기'}<span class="sub sm">${m ? stT(m) : ''}</span></button></div>${f.n(`손실 수량${m ? `(${esc(m.unit)})` : ''}`, 'qty')}${f.s('원인', 'kind', L_KIND)}${r?.close ? f.c('마감할 때 적은 실제 사용 수량에 이미 들어 있어요 (재고·원가에서 다시 빼지 않음)', 'included') : ''}${f.t('사유', 'why', { w: 'w' })}${f.a('메모', 'memo')}${f.p('사진', 'photos')}</div>`; },
    async save() {
      const m = get('materials', ed.matId); if (!m) throw Error('재료를 골라 주세요.'); const q = nz(ed.qty, '손실 수량', { req: true }); if (!q) throw Error('손실 수량은 0보다 커야 해요.'); const r = get('runs', ed.rid), inc = !!(r?.close && ed.included), now = Date.now();
      if (!inc) stockCheck([[m.id, q]]); const l = { id: uid('l_'), runId: r?.id || '', matId: m.id, name: matName(m), unit: m.unit, qty: q, cost: costOk(m) ? m.cost : null, kind: ed.kind, included: inc, why: str(ed.why), memo: str(ed.memo), photos: ed.photos, at: now };
      const n = r && clone(r); n?.hist.push({ at: now, text: `손실 기록: ${l.name} ${nf(q)}${l.unit} (${l.kind})` });
      await commit({ losses: [l], ...(n ? { runs: [n] } : {}) }, inc ? {} : { add: { ledger: [{ id: 'loss:' + l.id, t: now, mat: m.id, k: '손실', q: -q, run: l.runId, memo: `${l.kind}${l.why ? ': ' + l.why : ''}` }] } }); toast(inc ? '손실을 기록했어요. 재고는 다시 빼지 않았어요.' : '손실을 기록하고 재고를 한 번 차감했어요.');
    } });
}
function inspForm(id) {
  const r = get('runs', id), C = D.S.checksBy[r.data.category] || D.S.checks;
  form({ title: '검수 기록', yes: '검수 결과 저장', ed: { res: '정상', qty: String(pending(r)), why: '', photos: [], ch: C.map(() => '') },
    html: () => `<p class="note" style="margin-bottom:12px"><b>${esc(r.data.name)}</b> · ${esc(r.code)}<br>검수 대상 ${nf(toInspect(r))}개 중 ${nf(pending(r))}개 남음</p><h3 class="sm">검수 항목</h3>${C.map((c, i) => `<div class="ci"><span>${esc(c)}</span><div class="seg"><button type="button" data-a="chk" data-i="${i}" data-v="pass" aria-pressed="${ed.ch[i] === 'pass'}">통과</button><button type="button" data-a="chk" data-i="${i}" data-v="bad" aria-pressed="${ed.ch[i] === 'bad'}">문제</button></div></div>`).join('')}<button type="button" class="lk" data-a="chkAll">모두 통과</button>
    <section class="sec"><span class="lab">검수 결과</span><div class="seg" style="margin-bottom:12px">${I_RES.map(x => `<button type="button" data-a="setRes" data-v="${x}" aria-pressed="${ed.res === x}">${x}</button>`).join('')}</div><div class="fg">${f.n('수량', 'qty')}${f.t(ed.res === '정상' ? '메모' : '사유', 'why')}${f.p('사진', 'photos')}</div>${['재작업 필요', '검수 보류'].includes(ed.res) ? '<p class="sub sm" style="margin-top:8px">이 수량은 ‘남음’으로 두고, 다시 검수해서 정상·불량·폐기로 정해요.</p>' : ''}</section>`,
    async save() {
      const n = clone(get('runs', id)); if (n.status !== '검수 대기') throw Error('검수 대기 상태가 아니에요.'); const q = nz(ed.qty, '수량', { min: 1, int: true, req: true }); if (q > pending(n)) throw Error(`남은 수량은 ${pending(n)}개예요.`);
      if (ed.res === '정상' && ed.ch.some(x => x !== 'pass')) throw Error('정상으로 저장하려면 모든 검수 항목이 통과여야 해요.'); if (ed.res !== '정상') need(ed.why, '사유');
      const now = Date.now(); n.insp.push({ id: uid('i_'), at: now, res: ed.res, qty: q, why: str(ed.why), photos: ed.photos, checks: Object.fromEntries(C.map((c, i) => [c, ed.ch[i]])) }); n.hist.push({ at: now, text: `검수: ${ed.res} ${q}개` });
      if (pending(n) === 0) { n.status = '검수 완료'; n.hist.push({ at: now, text: '검수 완료' }); } const put = { runs: [n] }; let re = false;
      if (ed.res === '정상') { const L = live('lots').find(l => l.runId === id), l = L ? clone(L) : { id: 'lot:' + id, runId: id, code: newCode('G'), loc: '', memo: '', hold: false, approval: null, moves: [], createdAt: now }; if (l.approval) { l.approval = null; re = true; } l.inspDay = day(); put.lots = [l]; }
      await commit(put); toast(ed.res !== '정상' ? '검수 결과를 저장했어요.' : re ? '정상 수량이 늘어나서 판매 승인을 다시 받아야 해요.' : '완성품에 넣었어요. 판매하려면 따로 승인해 주세요.');
    } });
}
function safetyForm(id) {
  const r = get('recipes', id);
  form({ title: '상품 안전·판매 준비', ed: { ...clone(SAFE0), ...clone(r.safety) }, html: () => `<p class="note" style="margin-bottom:10px">KC 인증 대상인지와 원산지 표기는 앱이 판단하지 않아요. 연령을 만 14세 이상으로 정했다고 인증이 면제되거나, 국내에서 조립했다고 원산지가 대한민국이 되는 것은 아니니 직접 확인해서 적어 주세요.</p><div class="fg">${f.c('판매 대상 연령은 <b>만 14세 이상</b>이에요 (어린이제품이 아님)', 'age')}${f.t('제품 용도', 'use')}${f.t('소재', 'texture')}${f.t('규격', 'spec')}${f.t('원산지', 'origin', { ph: '확인한 내용만 입력' })}${f.t('제조·조립 정보', 'maker', { w: 'w' })}${f.a('주의 사항', 'caution')}${f.s('안전관리 검토', 'review', REVIEW)}${f.s('상품정보제공고시', 'notice', NOTICE)}${f.s('지식재산권 검토', 'ip', REVIEW)}${f.a('검토 메모', 'reviewMemo', { ph: '확인한 기관, 날짜, 인증 번호 등' })}</div>`,
    async save() { const n = clone(get('recipes', id)); n.safety = Object.fromEntries(Object.keys(SAFE0).map(k => [k, typeof ed[k] === 'string' ? str(ed[k]) : ed[k]])); await commit({ recipes: [n] }); toast('저장했어요.'); } });
}
function moveForm(id) {
  const l = get('lots', id), q = lotQ(l), K = l.approval ? ['판매', '예약', '예약 해제', '예약 판매', '반품 입고', '불량', '폐기'] : ['불량', '폐기'];
  form({ title: '수량 이동 기록', ed: { k: K[0], qty: '', memo: '' }, html: () => `<p class="note" style="margin-bottom:12px">보유 ${nf(q.held)}개 · 판매 가능 ${nf(q.avail)}개 · 예약 ${nf(q.res)}개</p><div class="fg">${f.s('종류', 'k', K)}${f.n('수량', 'qty')}${f.t('메모', 'memo', { w: 'w' })}</div>`,
    async save() {
      const n = clone(get('lots', id)), z = lotQ(n), x = nz(ed.qty, '수량', { min: 1, int: true, req: true }), cap = { 판매: z.avail, 예약: z.avail, '예약 해제': z.res, '예약 판매': n.hold ? 0 : z.res, '반품 입고': z.sold, 불량: z.free, 폐기: z.free }[ed.k];
      if (x > cap) throw Error(`‘${ed.k}’로 기록할 수 있는 수량은 최대 ${cap}개예요.`); n.moves.push({ id: uid('v_'), at: Date.now(), k: ed.k, qty: x, memo: str(ed.memo) }); await commit({ lots: [n] }); toast('기록했어요.');
    } });
}
function setForm() {
  const S = D.S;
  form({ title: '기본값 수정', ed: { brand: S.brand, contact: S.contact, brandMemo: S.brandMemo, rate: s_(S.rate), loss: s_(S.loss), round: String(S.round), view: S.view, cats: S.cats.join('\n'), units: S.units.join('\n'), diffs: S.diffs.join('\n'), locs: S.locs.join('\n') },
    html: () => `<div class="fg">${f.t('브랜드 이름', 'brand')}${f.t('연락처', 'contact')}${f.t('브랜드 메모', 'brandMemo', { w: 'w' })}${f.n('시간당 인건비(원)', 'rate', { ph: '비우면 미설정' })}${f.n('기본 손실률(%)', 'loss')}${f.s('원가 반올림 기준', 'round', [['1', '1원 단위'], ['10', '10원 단위'], ['100', '100원 단위'], ['0', '반올림 안 함 (소수 2자리)']])}${f.s('화면 표시 방식', 'view', [['card', '사진형 카드'], ['list', '목록']])}${f.a('카테고리 (한 줄에 하나)', 'cats', { rows: 5 })}${f.a('사용자 정의 단위 (한 줄에 하나)', 'units')}${f.a('제작 난이도 (한 줄에 하나)', 'diffs')}${f.a('보관 위치 (한 줄에 하나)', 'locs')}</div><p class="sub sm" style="margin-top:8px">시간당 인건비를 바꿔도 이미 마감한 제작 건의 원가는 그대로예요. 반올림은 화면 표시에만 적용하고 계산은 원래 값으로 해요.</p>`,
    async save() { const cats = linesOf(ed.cats); if (!cats.length) throw Error('카테고리를 하나 이상 남겨 주세요.'); await commit({}, { settings: { ...clone(D.S), brand: str(ed.brand), contact: str(ed.contact), brandMemo: str(ed.brandMemo), rate: nz(ed.rate, '시간당 인건비'), loss: nz(ed.loss, '기본 손실률') ?? 0, round: +ed.round, view: ed.view, cats, units: linesOf(ed.units).filter(u => !UNIT0.includes(u)), diffs: linesOf(ed.diffs), locs: linesOf(ed.locs) } }); toast('저장했어요.'); } });
}
function filterForm() {
  const k = vkey(), v = vw();
  form({ title: '정렬과 필터', yes: '적용', ed: { ...v }, html: () => `<div class="fg">${f.s('정렬', 'sort', SORT, undefined, { w: 'w' })}${k !== 'mats' && k !== 'losses' ? f.s('카테고리', 'cat', [...new Set([...D.S.cats, ...live('recipes').map(r => r.data.category)].filter(Boolean))], '전체') : ''}${!['recipes', 'mats'].includes(k) ? f.s('상품·레시피', 'prod', recipeOpts(), '전체') : ''}${f.s({ recipes: '레시피 상태', mats: '원가 확인 상태', runs: '제작 상태', losses: '손실 원인', insp: '검수 상태·결과', goods: '판매 상태' }[k], 'st', LISTS[k].st(), '전체')}${k === 'recipes' ? f.s('제작 방식', 'type', R_TYPE, '전체') + f.s('재료 재고', 'x', [['short', '부족'], ['ok', '부족하지 않음']], '전체') : ''}${k === 'mats' ? f.s('재고', 'x', [['some', '있음'], ['zero', '없음·부족'], ['none', '미확인']], '전체') : ''}${f.d(`${k === 'losses' ? '기록일' : '등록일'} 시작`, 'from')}${f.d('끝', 'to')}</div><button type="button" class="lk" data-a="resetF">모두 지우기</button>`,
    async save() { if (ed.from && ed.to && ed.from > ed.to) throw Error('시작일이 끝나는 날보다 늦어요.'); vs[k] = { ...ed, max: 0 }; } });
}
let llSrc = null;
function lotlogForm() {
  llSrc = null;
  form({ title: '랏로그에서 불러오기', yes: '선택 항목 반영', ed: { sel: {}, cost: true, pics: true },
    html: () => { if (!llSrc) { const st = sbStatus(); return `<p>랏로그의 현재고, 개당 원가, 매입처, 보관 위치, 사진을 가져와요. 랏로그 데이터는 읽기만 하고 바꾸지 않아요.</p>
      <section class="sec"><h3>서버에서 바로 ${bd(...st)}</h3>${SB.session ? '<button type="button" class="btn p" style="width:100%" data-a="llCloud">랏로그에서 바로 불러오기</button>' : `<p class="sub sm" style="margin-bottom:8px">랏로그 계정으로 로그인하면 파일 없이 바로 불러올 수 있어요.</p><button type="button" class="btn p" style="width:100%" data-a="goCloud">Supabase 연동하기</button>`}</section>
      <section class="sec"><h3>다른 방법</h3><div class="btns f"><label class="btn">내보내기 파일 고르기<input type="file" class="sr" accept=".json,application/json" id="llF"></label><button type="button" class="btn" data-a="llHere">이 브라우저에서 읽기</button></div><p class="sub sm" style="margin-top:8px">파일은 랏로그 설정의 ‘데이터·출력’에서 전체 내보내기로 만들어요. 브라우저 읽기는 랏로그와 같은 주소, 같은 브라우저일 때만 돼요.</p></section>`; }
      $('#fT').textContent = '불러오기 미리보기'; const L = llDiff(llSrc, ed.cost), G = k => L.filter(d => d.kind === k), q = (v, m) => v === null ? '미확인' : nf(v) + esc(m.unit), arr = (on, a, z) => on ? `<span class="sub">${a}</span> → <b>${z}</b>` : z, lag = D.ledger.some(e => e.refl && e.outAt && llSrc.sat && llSrc.sat < e.outAt);
      const row = d => `<label class="ck" style="border-bottom:1px solid #E4E9E9;padding:7px 0;align-items:flex-start"><input type="checkbox" data-b="sel.${d.x.code}"${ed.sel[d.x.code] ? ' checked' : ''}><span style="flex:1"><b>${esc(d.c?.name || d.x.name)}</b> <span class="sub sm">${esc(d.c?.spec ?? d.x.option)}</span><span class="n sm" style="display:block">재고 ${arr(d.dq, q(d.was, d.m), q(d.now, d.m))}${d.now === null && d.x.coming ? ` <span class="sub">(검수 전 주문 ${nf(d.x.coming)}개)</span>` : ''}</span><span class="n sm" style="display:block">원가 ${arr(d.dc, d.c && costOk(d.c) ? wonx(Math.round(d.c.cost * 100) / 100) : '미확인', costOk(d.m) ? wonx(Math.round(d.m.cost * 100) / 100) : '미확인')} ${d.m.costStatus !== '미확인' ? `<span class="sub">(${d.m.costStatus})</span>` : ''}</span>${d.c?.deletedAt ? '<span class="sm" style="display:block;color:var(--warn)">휴지통에 있는 재료예요. 반영하면 복원돼요.</span>' : ''}${d.twin ? '<span class="sm" style="display:block;color:var(--warn)">직접 등록한 같은 이름의 재료가 있어요. 반영하면 따로 하나 더 생겨요.</span>' : ''}${d.now < 0 ? '<span class="sm" style="display:block;color:var(--bad)">재고가 음수가 돼요.</span>' : ''}</span></label>`;
      const sec = (k, t) => { const g = G(k); return g.length ? `<section class="sec"><h3>${t} ${nf(g.length)}개 <button type="button" class="lk" data-a="llAll" data-k="${k}">${g.every(d => ed.sel[d.x.code]) ? '모두 해제' : '모두 선택'}</button></h3>${k === 'same' ? `<details><summary class="sub" style="min-height:44px;line-height:44px;cursor:pointer">목록 보기</summary>${g.map(row).join('')}</details>` : g.map(row).join('')}</section>` : ''; };
      return `<p class="note n"><b>재료 ${nf(L.length)}개</b> · ${dt(llSrc.at)} 기준<br>새 재료 ${nf(G('new').length)} · 바뀜 ${nf(G('chg').length)} · 그대로 ${nf(G('same').length)}<br>재고 확인 ${nf(L.filter(d => d.x.now !== null).length)} · 재고 미확인 ${nf(L.filter(d => d.x.now === null).length)}</p>${L.some(d => d.x.now === null) ? `<p class="note${L.every(d => d.x.now === null) ? ' warn' : ''}">${L.every(d => d.x.now === null) ? '검수 기록이 하나도 없어 재고를 알 수 없어요. 이 브라우저에서 읽었다면 랏로그를 한 번 열어 동기화하거나, 서버에서 바로 불러와 주세요.' : '미확인은 랏로그에서 아직 정상 수량을 입력하지 않은 재료예요. 0개로 처리하지 않아요.'}</p>` : ''}${lag ? '<p class="note warn">반영 완료로 표시한 출고 CSV가 아직 랏로그 서버에 올라가지 않은 것 같아요. 그 수량은 아직 반영 전으로 계산했어요. 랏로그를 열어 동기화한 뒤 다시 불러와 주세요.</p>' : ''}${f.c('이미 연결된 재료의 원가도 바꾸기 (직접 고친 원가와 ‘확정’은 유지)', 'cost', { re: 1 })}${f.c('사진이 없는 재료에 랏로그 사진 넣기', 'pics')}${sec('new', '새 재료')}${sec('chg', '바뀐 재료')}${sec('same', '변동 없음')}<p class="sub sm" style="margin-top:10px">재고는 랏로그 현재고에서 랏메이커 사용분을 뺀 수량이에요. 원가가 바뀌어도 이전 레시피 버전과 이미 마감한 제작 건의 원가는 그대로예요.</p>`; },
    async save() { if (!llSrc) throw Error('불러올 방법을 먼저 골라 주세요.'); const S = new Set(Object.keys(ed.sel).filter(k => ed.sel[k])); if (!S.size) throw Error('반영할 재료를 골라 주세요.'); const n = await applyLotlog(llSrc, S, ed); toast(`새 재료 ${n.add}개, 갱신 ${n.upd}개를 반영했어요.${n.bad ? ` 사진 ${n.bad}장은 받지 못했어요.` : ''}`); tab = 'recipe'; sub.recipe = 'mats'; } });
}
const llSet = s => { if (!s.list.length) throw Error('랏로그 데이터에 재료가 없어요.'); llSrc = s; ed.sel = Object.fromEntries(llDiff(s, ed.cost).filter(d => d.kind !== 'same').map(d => [d.x.code, true])); fErr(''); paintForm(); $('#dForm .db').scrollTop = 0; };
/* ── Supabase 연동 ── */
function sbForm() {
  form({ title: 'Supabase 연결 정보', ed: { url: SB.url, key: SB.key }, html: () => `<div class="fg">${f.t('Supabase Project URL', 'url', { w: 'w', ph: 'https://프로젝트.supabase.co' })}<label class="w"><span class="lab">Publishable / Anon Key</span><span style="display:flex;gap:8px"><input class="in" id="sbK" type="password" data-b="key" value="${esc(ed.key)}" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" class="btn" data-a="showKey">보기</button></span></label></div><p class="sub sm" style="margin-top:10px">Supabase 대시보드의 Project Settings → API Keys에서 복사해요. 이 브라우저에만 저장하고 백업 파일에는 넣지 않아요. secret·service_role 키는 넣지 마세요.</p>`,
    async save() { const url = cleanUrl(need(ed.url, 'Supabase Project URL')), key = need(ed.key, 'Publishable / Anon Key'); if (isSecret(key)) throw Error('secret(service_role) 키는 모든 데이터를 바꿀 수 있어 넣으면 안 돼요. Publishable 또는 anon 키를 넣어 주세요.'); if (/\s|[^\x21-\x7e]/.test(key)) throw Error('키에 띄어쓰기나 다른 글자가 섞여 있어요. 다시 복사해 주세요.'); const same = url === SB.url && key === SB.key; SB = { url, key, session: same ? SB.session : null }; saveSB(); sbState = { ok: false, err: '', noTable: false }; await loadBase(); memo.clear(); toast(SB.session ? '저장했어요.' : '저장했어요. 이제 로그인해 주세요.'); } });
}
function loginForm() {
  if (!SB.url || !SB.key) return sbForm(); let mail = SB.email || '';
  form({ title: 'Supabase 로그인', yes: '로그인', ed: { mail, pw: '' }, html: () => `<p class="sub" style="margin-bottom:12px">랏로그에서 쓰는 이메일과 비밀번호로 로그인하세요.</p><label><span class="lab">이메일</span><input class="in" type="email" data-b="mail" value="${esc(ed.mail)}" autocomplete="username" autocapitalize="off"></label><label style="display:block;margin-top:10px"><span class="lab">비밀번호</span><input class="in" type="password" data-b="pw" autocomplete="current-password"></label><p class="sub sm" style="margin-top:10px">비밀번호는 저장하지 않아요.</p>`,
    async save() { const m = need(ed.mail, '이메일'); if (!ed.pw) throw Error('비밀번호를 입력해 주세요.'); SB.email = m; await sbLogin(m, ed.pw); ed.pw = ''; await loadBase(); memo.clear(); toast('로그인했어요.'); sbTest().catch(() => {}).then(() => refresh()); } });
}
/* 올리기·내려받기 확인 창. 충돌은 기본으로 건너뛰고, 덮어쓰기는 직접 고르게 함 */
async function syncForm(up) {
  toast(up ? '클라우드와 비교하는 중이에요…' : '클라우드에서 확인하는 중이에요…'); const p = await getPlan(), mine = up ? p.push : p.pull, other = up ? p.pull : p.push, C = p.clash;
  const cnt = L => Object.keys(TB).map(s => [NAMES[s], L.filter(x => x.s === s).length]).filter(x => x[1]).map(x => `${x[0]} ${nf(x[1])}`).join(' · '), T = d => d?.updatedAt || d?.t || 0, newer = x => T(up ? x.r : x.l) > T(up ? x.l : x.r), nw = C.filter(newer).length;
  const have = new Set(base.photos), ph = up ? photoIds().filter(i => !have.has(i)).length : 0;
  if (!mine.length && !C.length && !ph) { if (up) { await cloudPush(p); } else { const r = await cloudPull(p); if (r.photos || r.bad) { refresh(); return toast(`사진 ${r.photos}장을 받았어요.${r.bad ? ` ${r.bad}장은 받지 못했어요.` : ''}`, r.bad > 0); } } refresh(); return toast(up ? (other.length ? `올릴 내용이 없어요. 클라우드에 새 내용 ${other.length}개가 있으니 내려받아 주세요.` : '이미 클라우드와 같아요.') : (other.length ? `내려받을 내용이 없어요. 이 기기에 아직 올리지 않은 변경 ${other.length}개가 있어요.` : '이미 클라우드와 같아요.')); }
  form({ title: up ? '클라우드에 올리기' : '클라우드에서 내려받기', yes: up ? '올리기' : '내려받기', ed: { m: 'skip' },
    html: () => `<div class="st"><div><small>${up ? '올릴 기록' : '내려받을 기록'}</small><b class="n">${nf(mine.length)}</b></div><div><small>충돌</small><b class="n"${C.length ? ' style="color:var(--bad)"' : ''}>${nf(C.length)}</b></div>${up ? `<div><small>올릴 사진</small><b class="n">${nf(ph)}</b></div>` : ''}</div>${mine.length ? `<p class="sub sm" style="margin-top:8px">${cnt(mine)}</p>` : ''}${other.length ? `<p class="note" style="margin-top:10px">${up ? `클라우드에 아직 받지 않은 내용 ${nf(other.length)}개가 있어요. 올린 뒤 내려받아 주세요.` : `이 기기에 아직 올리지 않은 변경 ${nf(other.length)}개는 그대로 남아요.`}</p>` : ''}
    ${C.length ? `<section class="sec"><h3>양쪽에서 모두 바뀐 기록</h3><p class="note warn">두 기기에서 같은 기록을 바꿨어요. 덮어쓰면 ${up ? '클라우드에 있는' : '이 기기에 있는'} 내용이 사라져요.${nw ? `<br><b>${nw}개는 ${up ? '클라우드' : '이 기기'} 쪽이 더 최신이에요.</b>` : ''}</p><div style="margin:10px 0">${f.s('충돌한 기록', 'm', [['skip', '건너뛰기 (양쪽 모두 그대로)'], ['over', up ? '이 기기 내용으로 클라우드 덮어쓰기' : '클라우드 내용으로 이 기기 덮어쓰기']], undefined, { re: 1 })}</div>${C.slice(0, 40).map(x => `<div style="padding:7px 0;border-bottom:1px solid #E4E9E9"><b>${esc(nameOf(x))}</b><div class="sub sm n">이 기기 ${x.l ? (x.l.gone ? '삭제됨 ' : '') + ymdhm(T(x.l)) : '없음'} · 클라우드 ${x.r ? (x.r.gone ? '삭제됨 ' : '') + ymdhm(T(x.r)) : '없음'}</div></div>`).join('')}${C.length > 40 ? `<p class="sub sm">외 ${nf(C.length - 40)}개</p>` : ''}${C.some(x => x.grp) ? '<p class="sub sm" style="margin-top:8px">제작 건이 충돌하면 재고가 어긋나지 않도록 그 건의 재고 기록, 손실, 완성품도 함께 처리해요.</p>' : ''}</section>` : ''}${up ? '' : '<p class="sub sm" style="margin-top:12px">내려받기 전에 지금 상태를 보관해요. 설정의 ‘복원 전 상태 보관’에서 되돌릴 수 있어요.</p>'}`,
    async save() {
      const o = ed.m === 'over'; if (!mine.length && !o && !ph) throw Error('반영할 내용이 없어요. 충돌한 기록을 덮어쓸지 골라 주세요.');
      if (o && !await ask(nw ? '더 최신 내용을 덮어쓸까요?' : '덮어쓸까요?', `<p>${up ? '클라우드' : '이 기기'}의 기록 ${nf(C.length)}개를 바꿔요.${nw ? ` 그중 <b>${nw}개는 덮어쓸 쪽보다 더 최근에 고친 기록</b>이에요.` : ''}${up ? ' 다른 기기에서 내려받으면 거기에도 반영돼요.' : ''}</p>`, '덮어쓰기', true)) throw Error('덮어쓰지 않았어요.');
      const r = up ? await cloudPush(p, o) : await cloudPull(p, o), neg = up ? 0 : live('materials').filter(m => onHand(m) < 0).length, cd = live('materials').map(m => m.llCode).filter(Boolean), dup = up ? 0 : cd.length - new Set(cd).size;
      toast(`${up ? '올렸어요' : '내려받았어요'}: 기록 ${r.n}개${r.photos ? `, 사진 ${r.photos}장` : ''}.${r.bad ? ` 사진 ${r.bad}장은 실패했으니 다시 눌러 주세요.` : ''}${C.length && !o ? ` 충돌 ${C.length}개는 건너뛰었어요.` : ''}${neg ? ` 재고가 음수인 재료 ${neg}개를 확인해 주세요.` : ''}${dup ? ` 같은 랏로그 재료가 ${dup}개 겹쳐 있어요.` : ''}`, !!(r.bad || neg || dup));
    } });
}
function lotlogOutForm() {
  const o = lotlogOut(), t0 = Date.now(); if (!o.rows.length) return toast(o.skip.length ? `랏로그 수량으로 나누어떨어지지 않는 재료만 있어요: ${o.skip.join(', ')}` : '랏로그에 아직 반영하지 않은 사용·손실이 없어요.', true);
  form({ title: '랏로그 출고 CSV', yes: '랏로그에 반영 완료로 표시', ed: { ok: false }, html: () => `<ol style="padding-left:20px;margin:0 0 12px"><li>아래 CSV를 저장해요.</li><li>랏로그 재고 탭의 ‘출고 CSV 차감’에서 이 파일을 올려 반영해요.</li><li>여기로 돌아와 반영 완료로 표시하고, 랏로그에서 재료를 다시 불러와요.</li></ol><button type="button" class="btn k" data-a="outCsv">CSV 저장</button><table class="tb" style="margin-top:10px"><thead><tr><th>품목명</th><th>옵션</th><th>수량</th></tr></thead><tbody>${o.rows.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${nf(r[2])}</td></tr>`).join('')}</tbody></table>${o.skip.length ? `<p class="note warn" style="margin-top:8px">1개 단위로 나누어떨어지지 않아 뺀 재료: ${esc(o.skip.join(', '))}</p>` : ''}${f.c('랏로그에서 이 CSV를 반영했어요', 'ok')}`, out: o,
    async save() { if (!ed.ok) throw Error('랏로그에서 반영한 뒤 체크해 주세요. 표시만 하면 재고가 맞지 않게 돼요.'); const S = new Set(o.ids), now = Date.now(); await commit({ ledger: D.ledger.filter(e => S.has(e.id) && !e.refl).map(e => ({ ...e, refl: now, outAt: t0 })) }); toast('표시했어요. 이제 랏로그에서 재료를 다시 불러오세요.'); } });
}
function lotpriceForm() {
  const L = priceRuns().sort((a, b) => b.close.at - a.close.at); if (!L.length) return toast('정상 완성 수량이 있는 제작 건이 아직 없어요.', true);
  form({ title: '랏프라이스로 원가 보내기', yes: '랏프라이스용 JSON 저장', ed: { sel: Object.fromEntries(L.map(r => [r.id, r.status === '검수 완료'])), labor: '' },
    html: () => `<div class="fg">${f.s('매입 원가 칸에 넣을 값', 'labor', [['', '인건비 제외 (실제 지출)'], ['1', '인건비 포함']], undefined, { w: 'w' })}</div>${L.map(r => { const c = runCost(r); return `<label class="ck" style="border-bottom:1px solid #E4E9E9;padding:6px 0"><input type="checkbox" data-b="sel.${r.id}"${ed.sel[r.id] ? ' checked' : ''}><span style="flex:1"><b>${esc(r.data.name)}</b><br><span class="sub sm n">${esc(r.code)} · 정상 ${nf(c.good)}개</span></span><span class="rt sm n"><b>${won(c.unitCash)}</b><br>${costState(r, c)}</span></label>`; }).join('')}<div class="btns" style="margin-top:12px"><button type="button" class="btn" data-a="priceCsv">상세 CSV 저장</button></div>
    <div class="note" style="margin-top:12px">랏프라이스의 백업 복원에서 이 파일을 고르고 반드시 <b>‘지금 목록에 합치기’</b>를 누르세요. ‘교체’를 누르면 랏프라이스의 기존 품목이 사라져요.<br>개당 원가만 넣고 판매가와 목표는 비워 둬요. 수수료·포장재·부가세는 랏프라이스에서 확인해 주세요.</div>`,
    async save() { const p = lotpricePack(Object.keys(ed.sel).filter(k => ed.sel[k]), !!ed.labor); if (!p.pack.items.length) throw Error(p.skip.length ? '인건비를 계산할 수 없는 제작 건이에요. 인건비 제외로 보내거나 시간을 입력해 주세요.' : '보낼 제작 건을 골라 주세요.'); if (!await saveFile(`lotmaker-lotprice-${day()}.json`, 'application/json', [JSON.stringify(p.pack)])) throw Error('파일을 저장하지 않았어요.'); toast(`${p.pack.items.length}건을 저장했어요.${p.skip.length ? ` 인건비 미확인 ${p.skip.length}건은 뺐어요.` : ''}`); } });
}
function importForm(pk, name) {
  const n = mergePlan(pk).n, d = pk.data;
  form({ title: '가져오기 미리보기', yes: '가져오기', ed: { mode: 'merge' }, html: () => `<p class="note"><b>${pk.type === 'full' ? '전체 백업' : '레시피·제작 건 공유 파일'}</b><br>${esc(name)}${pk.at ? ` · ${dt(pk.at)}에 만든 파일` : ''}</p><table class="tb" style="margin:10px 0"><thead><tr><th>기록</th><th>파일</th><th>지금</th></tr></thead><tbody>${[['레시피', 'recipes'], ['재료', 'materials'], ['제작 건', 'runs'], ['손실', 'losses'], ['완성품', 'lots'], ['재고 기록', 'ledger']].map(([l, s]) => `<tr><td>${l}</td><td>${nf(d[s].length)}</td><td>${nf(D[s].length)}</td></tr>`).join('')}<tr><td>사진</td><td>${nf(pk.photos.length)}</td><td></td></tr></tbody></table>${pk.bad ? `<p class="note warn">형식이 맞지 않거나 중복된 기록 ${pk.bad}개는 뺐어요.</p>` : ''}
    ${pk.type === 'full' ? f.s('가져오는 방법', 'mode', [['merge', '지금 기록에 합치기'], ['replace', '지금 기록을 모두 지우고 파일로 교체']], undefined, { re: 1 }) : ''}<p class="note${ed.mode === 'replace' ? ' err' : ''}" style="margin-top:10px">${ed.mode === 'replace' ? '지금 있는 기록과 설정이 모두 파일 내용으로 바뀌어요.' : `새로 추가 ${nf(n.add)}개, 더 최근 내용으로 바꿈 ${nf(n.upd)}개, 이미 있어서 건너뜀 ${nf(n.skip)}개. 설정은 그대로예요.`}<br>시작하기 전에 지금 상태를 자동으로 보관하고, 설정에서 되돌릴 수 있어요.</p>${pk.type !== 'full' ? '<p class="note" style="margin-top:8px">공유 파일은 재고를 차감하지 않아요.</p>' : ''}`,
    async save() { const rep = ed.mode === 'replace'; if (rep && !await ask('모두 교체할까요?', `<p>지금 있는 레시피 ${nf(D.recipes.length)}개와 제작 건 ${nf(D.runs.length)}개가 파일 내용으로 바뀌어요.</p>`, '교체하기', true)) throw Error('교체하지 않았어요.'); const r = await applyPack(pk, rep); const neg = live('materials').filter(m => onHand(m) < 0).length; toast((rep ? '파일 내용으로 교체했어요.' : `${r.add}개 추가, ${r.upd}개 갱신했어요.`) + (neg ? ` 재고가 음수인 재료 ${neg}개를 확인해 주세요.` : '')); } });
}

/* ════ 15. 버튼 동작 ════ */
const syncGo = async up => { try { await syncForm(up); } catch (e) { refresh(); if (e.kind === 'login' && await ask('다시 로그인해 주세요', `<p>${esc(e.message)}</p>`, '로그인')) return loginForm(); throw e; } };
const upd = async (s, id, fn, o) => { const n = clone(get(s, id)); const m = fn(n); await commit({ [s]: [n] }, o); refresh(); if (typeof m === 'string') toast(m); };
const A = {
  tab: d => { tab = d.t; render(); scrollTo(0, 0); }, sub: d => { sub[tab] = d.k; render(); }, more: () => { vw().max = (vw().max || 120) + 120; refresh(); },
  dash: d => { const k = d.k; if (k === 'stats') { tab = 'stats'; month = day().slice(0, 7); } else { tab = { recipes: 'recipe', runs: 'make' }[k] || k; if (sub[tab]) sub[tab] = k; vs[k] = { ...V0(), ...(d.s === 'short' ? { x: 'short' } : { st: d.s }) }; } render(); scrollTo(0, 0); },
  view: async () => { await commit({}, { settings: { ...D.S, view: D.S.view === 'card' ? 'list' : 'card' } }); refresh(); }, clearF: () => { vs[vkey()] = V0(); render(); }, filter: filterForm, resetF: () => { ed = { ...V0(), q: ed.q }; paintForm(); },
  open: d => open(d.v, d.id), back: () => { stack.pop(); paintMain(); }, closeMain: () => $('#dMain').close(), closeForm: () => closeForm(), closePick: () => $('#dPick').close(), closeView: () => $('#view').close(),
  settings: () => { open('settings', ''); return paintSnaps(); },
  zoom: async d => { const p = await getPhoto(d.id); if (!p) throw Error('사진을 찾지 못했어요.'); const u = URL.createObjectURL(new Blob([p.full], { type: p.type })); $('#vB').innerHTML = `<img src="${u}" alt="">`; $('#view').showModal(); $('#view').onclose = () => URL.revokeObjectURL(u); },
  saveForm: async () => { fErr(''); const b = $('#fS'); b.disabled = true; const me = F; try { await F.save(); clearTimeout(drT); if (me.draft) await kvDel(me.draft); F = null; $('#dForm').close(); navigator.storage?.persist?.().catch(() => {}); refresh(); if ($('#snaps')) paintSnaps(); } catch (e) { fErr(e.message || '저장하지 못했어요.'); } finally { b.disabled = false; } },
  rmPic: d => { gp(ed, d.p).splice(+d.i, 1); paintForm(); }, rmRow: d => { ed[d.p].splice(+d.i, 1); paintForm(); }, addX: () => { ed.extras.push(X0()); paintForm(); },
  addLine: () => pick(m => { ed.lines.push({ id: uid(), matId: m.id, qty: '1', unit: m.unit, loss: '', alt: m.alt || '', memo: '' }); paintForm(); toast(`재료를 넣었어요: ${m.name}`); }),
  addUse: () => pick(m => { if (ed.uses.some(u => u.matId === m.id)) return toast('이미 목록에 있어요.', true); ed.uses.push({ matId: m.id, name: matName(m), unit: m.unit, plan: 0, qty: '' }); paintForm(); $('#dPick').close(); }),
  lossMat: () => pick(m => { ed.matId = m.id; paintForm(); $('#dPick').close(); }),
  pkOne: d => pickR(get('materials', d.id)), pkNew: () => { pkEd = 1; paintPick(); }, pkNo: () => { pkEd = null; paintPick(); },
  pkSave: async () => { const name = need($('#pkN').value, '재료명'), cost = nz($('#pkC').value, '단위당 원가'), m = CLEAN.materials({ id: uid('m_'), code: newCode('M'), name, unit: $('#pkU').value, cost, costStatus: cost === null ? '미확인' : '예상', createdAt: Date.now() }); await commit({ materials: [m] }); pkEd = null; $('#pQ').value = ''; paintPick(); pickR(m); },
  newRecipe: () => recipeForm(null), editRecipe: d => recipeForm(get('recipes', d.id)), newMat: () => matForm(null), editMat: d => matForm(get('materials', d.id)), newRun: d => runForm(null, d.id), editRun: d => runForm(get('runs', d.id)), newLoss: d => lossForm(d.id), safety: d => safetyForm(d.id), move: d => moveForm(d.id), insp: d => inspForm(d.id), close: d => closeRun(d.id, d.k), fixUse: d => fixUse(d.id), editSet: setForm,
  dupRecipe: async d => { const r = get('recipes', d.id), n = { id: uid('r_'), code: newCode('R'), status: R_STAT[0], ver: 1, data: { ...clone(r.data), name: r.data.name + ' 사본' }, hist: [], safety: clone(SAFE0), createdAt: Date.now() }; await commit({ recipes: [n] }); refresh(); open('recipe', n.id); toast('복제했어요. 안전·판매 준비 항목은 비워 뒀어요.'); },
  revert: async d => { if (!await ask('새 버전으로 만들까요?', `<p>버전 ${esc(d.n)}의 내용으로 새 버전을 만들고, 지금 버전은 이력에 남겨요.</p>`, '만들기')) return; await upd('recipes', d.id, n => { const h = clone(n.hist.find(x => x.ver === +d.n)); archive(n); n.data = h.data; return `버전 ${n.ver}을 만들었어요.`; }); stack.pop(); paintMain(); },
  shareRecipe: d => shareRecipe(d.id), shareRun: d => shareRun(d.id),
  stock: d => { const m = get('materials', d.id); return m.ll ? ask('재고는 랏로그가 기준이에요', '<p>입고와 실사는 랏로그에서 한 뒤 다시 불러와 주세요. 랏메이커에서 쓴 수량은 불러온 재고에서 자동으로 빼고 보여 드려요.</p>', '다시 불러오기').then(y => y && lotlogForm()) : stockForm(d.id); },
  unlink: async d => { const m = get('materials', d.id), h = onHand(m); if (h !== null && h < 0) throw Error('재고가 음수라 연결을 해제할 수 없어요. 먼저 랏로그 재고를 맞춰 주세요.'); if (!await ask('랏로그 연결을 해제할까요?', `<p>지금 재고 ${stT(m)}에서 시작해 랏메이커에서 직접 관리해요. 다음에 랏로그에서 불러오면 새 재료로 들어와요.</p>`, '해제')) return; await upd('materials', d.id, n => { n.ll = null; n.llCode = ''; n.costSrc = 'manual'; return '연결을 해제했어요.'; }, { add: h === null ? {} : { ledger: [{ id: uid('e_'), t: Date.now(), mat: m.id, k: '실사', q: h, set: h, memo: '랏로그 연결 해제 시점의 재고' }] } }); },
  tm: d => upd('runs', d.id, n => { const t = n.timer, now = Date.now(); if (!isActive(n)) throw Error('이미 마감한 제작 건이에요.');
    if (d.k === 'start') { if (t.on) return '이미 작동 중이에요.'; t.on = now; t.ended = false; n.status = '제작 중'; n.startDay ||= day(); n.hist.push({ at: now, text: t.acc ? '작업 재개' : '작업 시작' }); }
    else { const was = t.on; t.acc = tmMs(t, now); t.on = null; if (d.k === 'end') t.ended = true; if (n.status === '제작 중') n.status = '일시 중지'; if (was || d.k === 'end') n.hist.push({ at: now, text: `${d.k === 'end' ? '작업 시간 종료' : '작업 정지'} · 누적 ${hms(t.acc)}` }); } }),
  tmEdit: d => { const r = get('runs', d.id); form({ title: '작업 시간 직접 입력', ed: { m: s_(mins(r)), why: '' }, html: () => `<div class="fg">${f.n('누적 작업 시간(분)', 'm')}${f.t('사유', 'why')}</div>${r.timer.on ? '<p class="note warn" style="margin-top:10px">저장하면 입력한 시간부터 타이머가 이어서 움직여요.</p>' : ''}<p class="sub sm" style="margin-top:8px">바꾼 내용은 제작 건 기록에 남아요.</p>`,
    save: async () => { const m = nz(ed.m, '작업 시간', { req: true }), n = clone(get('runs', d.id)), now = Date.now(); n.hist.push({ at: now, text: `작업 시간 직접 수정: ${minT(mins(n))} → ${minT(m)}${str(ed.why) ? ` (${str(ed.why)})` : ''}` }); n.timer.acc = Math.round(m * 6e4); if (n.timer.on) n.timer.on = now; await commit({ runs: [n] }); toast('작업 시간을 바꿨어요.'); } }); },
  askInsp: d => upd('runs', d.id, n => { n.status = '검수 대기'; n.hist.push({ at: Date.now(), text: '검수 요청' }); return '검수 대기로 바꿨어요.'; }),
  memoRun: d => { const r = get('runs', d.id); form({ title: '사진·메모 수정', ed: { memo: r.memo, video: r.video, photos: clone(r.photos) }, html: () => `<div class="fg">${f.p('작업 사진', 'photos')}${f.a('작업 메모', 'memo')}${f.t('영상 참조', 'video', { w: 'w' })}</div>`, save: async () => { await commit({ runs: [{ ...clone(get('runs', d.id)), memo: str(ed.memo), video: str(ed.video), photos: ed.photos }] }); toast('저장했어요.'); } }); },
  fillCost: d => upd('runs', d.id, n => { let k = 0; for (const u of n.close.uses) { const m = get('materials', u.matId); if (u.cost === null && costOk(m)) { u.cost = m.cost; u.costStatus = m.costStatus; k++; } } if (!k) throw Error('재료의 원가가 아직 미확인이에요. 재료에서 원가를 먼저 입력해 주세요.'); n.hist.push({ at: Date.now(), text: `미확인 단가 ${k}개 입력` }); return `미확인 단가 ${k}개를 채웠어요.`; }),
  chk: d => { ed.ch[+d.i] = ed.ch[+d.i] === d.v ? '' : d.v; paintForm(); }, chkAll: () => { ed.ch = ed.ch.map(() => 'pass'); paintForm(); }, setRes: d => { ed.res = d.v; paintForm(); },
  undoInsp: async d => { if (!await ask('마지막 검수 기록을 취소할까요?', '<p>정상으로 넣은 수량이면 완성품에서도 빠져요.</p>', '기록 취소', true, '닫기')) return; const n = clone(get('runs', d.id)), x = n.insp.pop(), l = live('lots').find(l => l.runId === n.id); if (x.res === '정상' && lotQ(l).free < x.qty) throw Error('이미 판매·예약·폐기한 수량이 있어 취소할 수 없어요.'); n.status = '검수 대기'; n.hist.push({ at: Date.now(), text: `검수 기록 취소: ${x.res} ${x.qty}개` }); const gone = l && !sumQ(n, '정상'); if (gone && l.moves.length) throw Error('완성품 이동 기록이 있어 취소할 수 없어요.'); await commit({ runs: [n] }, gone ? { del: { lots: [l.id] } } : {}); refresh(); toast('취소했어요.'); },
  approve: async d => { const l = get('lots', d.id), r = get('runs', l.runId), rc = get('recipes', r.recipeId), ms = safeMissing(rc?.safety || SAFE0); if (ms.length) throw Error('준비 항목이 남아 있어요: ' + ms.join(', ')); if (!await ask('판매를 승인할까요?', `<p><b>${esc(r.data.name)}</b> ${nf(lotQ(l).held)}개를 판매 가능으로 바꿔요. 안전관리, 원산지, 지식재산권 내용을 직접 확인했는지 다시 봐 주세요.</p>`, '승인하기')) return; await upd('lots', d.id, n => { n.approval = { at: Date.now(), safety: clone(rc.safety) }; return '판매를 승인했어요.'; }); },
  unapprove: async d => { if (lotQ(get('lots', d.id)).res) throw Error('예약 수량이 있어요. 예약을 먼저 해제해 주세요.'); if (await ask('승인을 취소할까요?', '<p>판매 가능 수량이 0이 돼요.</p>', '승인 취소', true, '닫기')) await upd('lots', d.id, n => { n.approval = null; return '승인을 취소했어요.'; }); },
  hold: d => upd('lots', d.id, n => { n.hold = !n.hold; return n.hold ? '판매를 중지했어요.' : '판매를 다시 시작했어요.'; }),
  undoMove: async d => { if (await ask('마지막 이동 기록을 취소할까요?', '', '기록 취소', true, '닫기')) await upd('lots', d.id, n => { n.moves.pop(); const q = lotQ(n); if (q.held < 0 || q.res < 0 || q.free < 0 || q.sold < 0) throw Error('취소하면 수량이 맞지 않아요.'); return '취소했어요.'; }); },
  editLot: d => { const l = get('lots', d.id); form({ title: '완성품 정보', ed: { loc: l.loc, memo: l.memo, code: l.code }, html: () => `<div class="fg">${f.t('고유 식별값', 'code')}${f.t('보관 위치', 'loc', { list: 'locL' })}<datalist id="locL">${opt(D.S.locs)}</datalist>${f.a('메모', 'memo')}</div>`, save: async () => { const c = need(ed.code, '고유 식별값'); dupCode('lots', c, d.id); await commit({ lots: [{ ...clone(get('lots', d.id)), code: c, loc: str(ed.loc), memo: str(ed.memo) }] }); toast('저장했어요.'); } }); },
  delLoss: async d => { const l = get('losses', d.id); if (!await ask('손실 기록을 취소할까요?', `<p>${l.included ? '기록만 지워요.' : `차감했던 ${esc(l.name)} ${nf(l.qty)}${esc(l.unit)}를 재고에 되돌려요. 실제로 손실이 없었을 때만 취소하세요.`}</p>`, '기록 취소', true, '닫기')) return; await commit({ losses: [{ ...clone(l), deletedAt: Date.now(), voided: true }] }, l.included ? {} : { add: { ledger: [{ id: 'void:' + l.id, t: Date.now(), mat: l.matId, k: '정정', q: l.qty, run: l.runId, memo: '잘못된 손실 기록 취소' }] } }); refresh(); toast('취소했어요.'); },
  del: async d => {
    const x = get(d.s, d.id); if (d.s === 'recipes' && D.runs.some(r => r.recipeId === d.id && isActive(r))) throw Error('진행 중인 제작 건이 있어 삭제할 수 없어요.');
    if (d.s === 'materials') { const r = live('recipes').find(r => r.data.lines.some(l => l.matId === d.id)); if (r) throw Error(`‘${r.data.name}’ 레시피에서 쓰고 있어 삭제할 수 없어요.`); if (D.runs.some(r => isActive(r) && r.mats[d.id])) throw Error('진행 중인 제작 건에서 쓰고 있어 삭제할 수 없어요.'); }
    if (d.s === 'runs' && live('lots').some(l => l.runId === d.id)) throw Error('완성품 재고와 연결된 제작 건이라 삭제할 수 없어요.');
    if (!await ask('삭제할까요?', `<p><b>${esc(x.data?.name || x.name)}</b> 기록을 휴지통으로 옮겨요. 설정에서 복원할 수 있어요.${d.s === 'runs' && x.close?.uses.length ? ' 이미 차감한 재료 재고는 되돌아오지 않아요.' : ''}</p>`, '삭제', true)) return;
    await upd(d.s, d.id, n => { n.deletedAt = Date.now(); return '휴지통으로 옮겼어요.'; });
  },
  restore: async d => { const s = STORES.find(s => s !== 'ledger' && get(s, d.id)), x = get(s, d.id); if (s === 'losses') { if (x.voided && !x.included) throw Error('재고에 이미 되돌린 손실이라 복원할 수 없어요. 새로 기록해 주세요.'); } await upd(s, d.id, n => { delete n.deletedAt; return '복원했어요.'; }); paintSnaps(); },
  purge: async d => { const s = STORES.find(s => s !== 'ledger' && get(s, d.id)); if (s === 'materials' && (D.recipes.some(r => [r.data, ...r.hist.map(h => h.data)].some(x => x.lines.some(l => l.matId === d.id))) || ledgerOf(d.id).length)) throw Error('레시피나 재고 기록에 남아 있는 재료라 완전히 지울 수 없어요.'); if (!await ask('완전히 삭제할까요?', '<p>되돌릴 수 없어요.</p>', '완전 삭제', true)) return; await commit({}, { del: { [s]: [d.id] } }); refresh(); paintSnaps(); },
  editChecks: d => { const k = d.k; form({ title: `검수 항목 · ${k || '기본'}`, ed: { t: (D.S.checksBy[k] || D.S.checks).join('\n') }, html: () => `${f.a('한 줄에 하나씩', 't', { rows: 10 })}${k ? '<p class="sub sm" style="margin-top:6px">모두 지우면 기본 항목을 써요.</p>' : ''}`, save: async () => { const L = linesOf(ed.t), S = clone(D.S); if (!k) { if (!L.length) throw Error('기본 검수 항목을 하나 이상 남겨 주세요.'); S.checks = L; } else if (L.length) S.checksBy[k] = L; else delete S.checksBy[k]; await commit({}, { settings: S }); toast('저장했어요.'); } }); },
  backup, import: () => $('#fileJ').click(), csv: d => { const T = TABLES[d.k](); if (T.length < 2) throw Error('내보낼 기록이 없어요.'); return saveCsv(`lotmaker-${d.k}-${day()}.csv`, T); },
  snap: async d => { if (!await ask('이 상태로 되돌릴까요?', '<p>지금 상태도 자동으로 보관하니 다시 돌아올 수 있어요.</p>', '되돌리기')) return; await applySnap(d.id); refresh(); await paintSnaps(); toast('되돌렸어요.'); },
  month: d => { month = d.k; refresh(); },
  lotlog: lotlogForm, llHere: () => { try { llSet(lotlogFromHere()); } catch (e) { fErr(e.message); } }, llAll: d => { const L = llDiff(llSrc, ed.cost).filter(x => x.kind === d.k), on = !L.every(x => ed.sel[x.x.code]); L.forEach(x => { ed.sel[x.x.code] = on; }); paintForm(); },
  llCloud: async (d, b) => { fErr(''); b.disabled = true; b.textContent = '불러오는 중…'; try { const s = await lotlogFromCloud(); if (F) llSet(s); } catch (e) { if (F) { paintForm(); fErr(e.message); } if (e.kind === 'login' && await ask('다시 로그인해 주세요', '<p>로그인이 만료됐거나 아직 로그인하지 않았어요.</p>', '로그인')) { await closeForm(true); loginForm(); } } },
  goCloud: async () => { await closeForm(true); open('cloud', ''); SB.url && SB.key ? loginForm() : sbForm(); },
  cloud: () => { open('cloud', ''); if (SB.session && navigator.onLine !== false) sbTest().catch(() => {}).then(() => { if ($('#dMain').open && stack.at(-1)?.v === 'cloud') paintMain(true); }); },
  sbEdit: sbForm, sbIn: loginForm, showKey: (d, b) => { const i = $('#sbK'), on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = on ? '숨기기' : '보기'; },
  sbOut: async () => { if (await ask('로그아웃할까요?', '<p>이 기기에 저장된 기록은 그대로 남아요.</p>', '로그아웃')) { await sbLogout(); refresh(); toast('로그아웃했어요.'); } },
  sbTest: async () => { try { const r = await sbTest(); refresh(); toast(`연결됐어요. 랏로그 읽기 ${r.lotlog ? '정상' : '가능(보이는 기록 없음)'}, 동기화 테이블 ${r.tables ? '준비됨' : '없음'}.`, !r.tables || !r.lotlog); } catch (e) { refresh(); if (e.kind === 'login' && await ask('다시 로그인해 주세요', `<p>${esc(e.message)}</p>`, '로그인')) return loginForm(); throw e; } },
  push: () => syncGo(true), pull: () => syncGo(false), lotlogOut: lotlogOutForm, outCsv: () => saveCsv(`lotlog-출고-${day()}.csv`, [['품목명', '옵션', '수량'], ...F.out.rows]),
  lotprice: lotpriceForm, priceCsv: () => { const L = Object.keys(ed.sel).filter(k => ed.sel[k]); if (!L.length) throw Error('제작 건을 골라 주세요.'); return saveCsv(`lotmaker-원가-${day()}.csv`, costRows(L)); }
};
let busy = false;
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const fn = A[b.dataset.a]; if (!fn) return; if (b.type !== 'file') e.preventDefault(); if (busy) return; busy = true; // 두 번 눌러도 한 번만 처리
  try { const p = fn(b.dataset, b); if (['ask'].includes(b.dataset.a)) busy = false; await p; } catch (er) { if (er) toast(er.message || '처리하지 못했어요.', true); console.warn(er); } finally { busy = false; }
});
document.addEventListener('input', e => { const t = e.target; if (t.id === 'q') { vw().q = t.value; vw().max = 0; $('#list').innerHTML = listHTML(); hydrate($('#list')); } else if (t.id === 'simQ') { const r = get('recipes', t.dataset.id); simQ[r.id] = t.value; $('#sim').innerHTML = simHTML(r); } });
document.addEventListener('change', async e => {
  const t = e.target;
  try {
    if (t.id === 'runSt') await upd('runs', t.dataset.id, n => { const was = n.status, now = Date.now(); if (n.timer.on && t.value !== '제작 중') { n.timer.acc = tmMs(n.timer, now); n.timer.on = null; } n.status = t.value; n.hist.push({ at: now, text: `상태 변경: ${was} → ${t.value}` }); return '상태를 바꿨어요.'; });
    if (t.id === 'llF') { const x = t.files[0]; t.value = ''; if (x) try { llSet(lotlogFromFile(await x.text())); } catch (er) { fErr(er.message); } }
    if (t.id === 'fileJ') { const x = t.files[0]; t.value = ''; if (x) importForm(readPack(await x.text()), x.name); }
  } catch (er) { toast(er.message, true); }
});
function tick() { document.querySelectorAll('[data-tm]').forEach(el => { const r = get('runs', el.dataset.tm); if (r) el.textContent = hms(tmMs(r.timer)); }); }
setInterval(tick, 1000); for (const k of ['online', 'offline']) addEventListener(k, () => { if (db) refresh(); });
addEventListener('storage', e => { if (e.key === K_SB) { SB = readSB(); if (db) loadBase().then(() => { memo.clear(); refresh(); }); } }); document.addEventListener('visibilitychange', tick);

/* ════ 16. 시작 ════ */
(async () => {
  try { db = await openDB(); await reload(); await loadBase(); } catch (e) { console.warn(e); $('#page').innerHTML = '<div class="empty"><h2>저장 공간을 열 수 없어요</h2><p class="sub">개인정보 보호 모드를 끄거나 다른 브라우저에서 열어 주세요. 저장할 수 없는 상태라 입력을 막아 두었어요.</p></div>'; return; }
  try { bc = new BroadcastChannel('lotmaker'); bc.onmessage = async () => { await reload(); await loadBase(); refresh(); }; } catch {}
  render(); document.body.dataset.ready = 1;
  sweepPhotos().catch(() => {});
  if ('serviceWorker' in navigator && isSecureContext && !window.claude) navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).catch(() => {});
  const d = await kvGet('draft:recipe'); if (d) { if (await ask('작성하던 레시피가 있어요', `<p><b>${esc(d.ed.name || '이름 없는 레시피')}</b><br>이어서 쓸까요?</p>`, '이어서 쓰기', false, '버리기')) recipeForm(d.key ? get('recipes', d.key) || null : null, d.ed); else await kvDel('draft:recipe'); }
})();
</script>
</body>
</html>
