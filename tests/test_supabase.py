# 실행: python3 tests/test_supabase.py  (playwright, PostgreSQL 16 필요. LOTS 폴더에 랏로그 저장소가 있어야 함)
import json, os, sys, threading, http.server, pathlib, re, struct, zlib
from playwright.sync_api import sync_playwright
sys.path.insert(0,str(pathlib.Path(__file__).parent)); from fake_supabase import DB, Fake, KEY, ROOT, q
from fake_auth import lib, STORE, REAL
LOTS=pathlib.Path(os.environ.get('LOTS','/home/claude/rambdahub')); SHOT=os.environ.get('SHOT'); R=[]
def ok(n,c,x=''): R.append(bool(c)); print(('통과 ' if c else '실패 ')+n+('' if c else f'  → {x}'),flush=True)
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(s,p):
        p=p.split('?')[0]
        for k,d in (('/lotmaker',ROOT),('/lotlog',LOTS/'lotlog')):
            if p.startswith(k): r=p[len(k):].lstrip('/'); return str(d/(r or 'index.html'))
        return '/x'
    def log_message(*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start(); B=f'http://127.0.0.1:{srv.server_port}'
db=DB(); fk=Fake(db); errs=[]
def deny(sql,role='authenticated',cl=None):
    try: r=db.sql(sql,role,cl); return r in ('','0'),r
    except RuntimeError as e: return True,str(e)
try:
  with sync_playwright() as pw:
    br=pw.chromium.launch()
    def dev(w=390,h=844):
        c=br.new_context(viewport={'width':w,'height':h},device_scale_factor=2,locale='ko-KR',has_touch=w<500); c.set_default_timeout(6000); lib(c,fk.url); p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e))); p.goto(B+'/lotmaker/'); p.wait_for_selector('#lgForm:visible'); return c,p
    def login(p,pw='pw1234',key=KEY,w=700):
        p.locator('#lgMail').fill('a@shop.kr'); p.locator('#lgPw').fill(pw); (p.locator('#lgKey').fill(key) if p.locator('#lgKeyBox').is_visible() else None); p.locator('#lgGo').click(); p.wait_for_timeout(w); return p.locator('#lgErr').inner_text() if p.locator('#lgErr').is_visible() else ''
    def shot(p,n): p.screenshot(path=f'{SHOT}/{n}.png') if SHOT else None
    a=lambda p,n,x='':p.locator(f'[data-a="{n}"]{x}:visible').last.click()
    def save(p,w=350): p.locator('#fS').click(); p.wait_for_timeout(w); return p.locator('#fE').inner_text() if p.locator('#dForm').is_visible() and p.locator('#fE').is_visible() else ''
    tst=lambda p:p.locator('#toast').inner_text()
    def pres(p,n,w=700): a(p,n); p.wait_for_timeout(w)
    # 랏로그 앱의 함수로 서버에 저장되는 행을 그대로 만듦
    lc=br.new_context(locale='ko-KR'); l=lc.new_page(); l.route(re.compile('supabase|jsdelivr'),lambda r:r.abort()); l.goto(B+'/lotlog/'); l.wait_for_timeout(600)
    W=l.evaluate("""()=>{demoOrders();orders.forEach(o=>{if(o.currency==='CNY')o.fxRate=195});startInsp(orders[0]);startInsp(orders[2]);items.forEach((i,n)=>{i.ok=i.totalOrdered-n*3;i.bad=n*3});items.push(norm({name:'낱개 참',option:'',totalOrdered:9,ok:9}));addOp(items[0],'adj',-7,'t');
      const c=codeOf(items[0]);loc.locations.AAAAAAAA={name:'비즈함',type:'bead',place:'작업실',zone:'선반 1',color:'#59646A',rows:0,cols:0,memo:''};loc.stockLocations.BBBBBBBBBBB={c,n:'x',box:'AAAAAAAA',cell:'',st:'ok',q:5,unit:'개'};loc=normLoc(loc);
      orders[0].items[0].thumbPath='orders/abc.png';save();saveO();
      return {rows:allIds().map(id=>({id,data:wireOf(id)})),inv:[...inventory().values()].map(g=>[g.code,g.now,Math.round(unitOf(g)*1e4)/1e4])}}""")
    def putll(rows,at='now()'):
        for r in rows: db.sql(f"insert into public.lotlog_orders values({q(r['id'])},{q(json.dumps(r['data'],ensure_ascii=False))}::jsonb,{at}) on conflict(id) do update set data=excluded.data,updated_at=excluded.updated_at")
    putll(W['rows'],"now()-interval '1 hour'"); llsum=lambda:db.sql("select md5(string_agg(id||data::text||updated_at::text,'|' order by id)) from public.lotlog_orders"); L0=llsum()
    raw=b''.join(b'\0'+bytes([90,150,200]*50) for _ in range(50)); ch=lambda t,d: struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d)); fk.files['orders/abc.png']=b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',50,50,8,2,0,0,0))+ch(b'IDAT',zlib.compress(raw))+ch(b'IEND',b'')
    # 연결 정보
    src=(ROOT/'index.html').read_text(); ok('소스에 비밀 키 없음', not re.search(r'sb_secret_[A-Za-z0-9]{4}|eyJ[A-Za-z0-9_-]{20}',src))
    c,p=dev(); ev=p.evaluate; m=login(p,key='wrong'); ok('잘못된 키 안내', '키가 맞지 않아요' in m,m); m=login(p,'bad'); ok('비밀번호 오류 안내','비밀번호가 맞지' in m,m); login(p); p.wait_for_selector('body[data-ready]'); a(p,'cloud'); p.wait_for_timeout(500); ok('로그인하면 연결됨', ev("sbStatus()[0]")=='연결됨', ev("[sbStatus(),sbState]"))
    ok('비밀번호를 저장하지 않음','pw1234' not in ev("JSON.stringify(localStorage)")); pres(p,'sbTest'); ok('연결 테스트: 동기화 테이블 없음 안내','동기화 테이블 없음' in tst(p),tst(p)); pres(p,'push'); ok('SQL 실행 전에는 올리기 대신 안내','supabase_schema.sql' in tst(p),tst(p)); shot(p,'s1-cloud')
    # 랏로그 불러오기
    a(p,'lotlog'); pres(p,'llCloud',900); t=p.locator('#fB').inner_text(); ok('미리보기: 새 재료 6개','새 재료 6' in t,t[:200]); shot(p,'s2-preview')
    got=ev("llSrc.list.map(x=>[x.code,x.now??0,x.cost===null?0:Math.round(x.cost*1e4)/1e4])"); ok('서버에서 읽은 재고·원가가 랏로그 계산과 일치', sorted(got)==sorted(W['inv']),(got,W['inv'])); ok('확인 전에는 재료를 바꾸지 않음', ev("D.materials.length")==0)
    save(p,900); ok('선택 항목 반영', ev("D.materials.length")==6); h="D.materials.find(x=>x.name.startsWith('하트'))"; ok('사진과 보관 위치도 가져옴', ev(f"{h}.photos.length===1&&{h}.loc==='작업실 → 선반 1 → 비즈함'"), ev(f"[{h}.photos,{h}.loc]"))
    a(p,'lotlog'); pres(p,'llCloud'); t=p.locator('#fB').inner_text(); ok('다시 불러오면 모두 변동 없음','새 재료 0 · 바뀜 0 · 그대로 6' in t,t[:150]); m=save(p); ok('바뀐 게 없으면 기본 선택 없음','골라' in m,m); a(p,'llAll'); save(p,600); ok('다시 반영해도 중복 없음', ev("D.materials.length")==6)
    ok('매입처·매입일도 가져옴', ev(f"{h}.supplier==='1688'&&/^\\d{{4}}-\\d\\d-\\d\\d$/.test({h}.ll.date)")); cnt=ev("[D.materials.filter(m=>onHand(m)===null).length,D.materials.filter(m=>onHand(m)>0).length,D.materials.filter(m=>onHand(m)===0).length]"); ok('검수 전 재료는 0개가 아니라 미확인, 검수한 재료는 실제 수량', cnt==[2,4,0],cnt)
    ev("()=>{$('#dMain').open&&$('#dMain').close();tab='recipe';sub.recipe='mats';render()}"); t=p.locator('#list').inner_text(); ok('목록에 재고 미확인 배지, 재고 없음 배지 없음', t.count('재고 미확인')==2 and '재고 없음' not in t and '검수 전 12개' in t,t); ok('재고 있는 재료가 먼저 보임', ev("LISTS.mats.rows(V0()).sort(SF.upd).map(r=>r.stock>0)")==[True]*4+[False]*2); shot(p,'s7-mats')
    ok('이전 버전에서 0개로 들어온 재료도 미확인으로 표시', ev("handOf({id:'x',ll:{now:0,ok:0,factor:1,at:1}})===null&&handOf({id:'x',ll:{now:0,ok:30,factor:1,at:1}})===0&&handOf({id:'x',ll:{now:0,ok:0,seen:true,factor:1,at:1}})===0"))
    r=ev("(()=>{const o={id:'o',currency:'KRW',status:'검수완료',items:[{id:'a',name:'전량 불량',totalOrdered:5,bundleCount:5,price:1}]},i={id:'i',orderId:'o',src:'a',name:'전량 불량',ok:0,bad:5};return [readLotlog({orders:[o],items:[i]},1).list[0].now,readLotlog({orders:[o],items:[{...i,ok:null}]},1).list[0].now,readLotlog({orders:[o],items:[]},1).list[0].now]})()"); ok('검수 결과가 0개면 0개, 입력 전이면 미확인', r==[0,None,None],r); a(p,'cloud'); p.wait_for_timeout(300)
    # 과거 원가 유지: 레시피·마감 뒤 랏로그 원가 변경
    ev(f"""async()=>{{const m={h},id='r_t';const d=cleanData({{name:'연동 키링',lines:[{{id:'a',matId:m.id,qty:2,unit:'개',loss:null}}]}});await commit({{recipes:[CLEAN.recipes({{id,code:'R-T',data:d,createdAt:1}})]}});
      const mk=(id,close)=>CLEAN.runs({{id,code:'P-'+id,recipeId:'r_t',ver:1,data:clone(d),mats:{{[m.id]:matSnap(m)}},status:close?'제작 완료':'대기',startDay:day(),endDay:close?day():'',createdAt:Date.now(),target:5,close:close?{{at:Date.now(),uses:[useDoc(m.id,10,{{mats:{{}}}})],extras:[],rate:null,good:5,bad:0,fail:0,rework:0}}:null}});
      await commit({{runs:[mk('p1',true),mk('p2',false)]}},{{add:{{ledger:[{{id:'use:p1:'+m.id,t:Date.now(),mat:m.id,k:'사용',q:-10,run:'p1',memo:''}}]}}}})}}""")
    c0=ev("runCost(get('runs','p1')).cash"); v0=ev(f"onHand({h})"); o=next(r for r in W['rows'] if r['data'].get('supplier')=='1688'); o2=json.loads(json.dumps(o)); o2['data']['items'][0]['price']=30; o2['data']['inspection'][0]['ok']-=20; putll([o2])
    a(p,'lotlog'); pres(p,'llCloud'); t=p.locator('#fB').inner_text(); ok('미리보기에 원가·재고 변화 표시','바뀜 2' in t or '바뀜 1' in t,t[:150]); ok('재고는 랏로그 변화에 제작 사용분까지 반영', f'→ {v0-20:,.0f}개' in t,(v0,t[:500])); shot(p,'s3-diff'); u0=ev(f"{h}.cost"); save(p,600)
    ok('재료 원가만 바뀌고 마감한 제작 원가는 그대로', ev(f"{h}.cost")!=u0 and ev("runCost(get('runs','p1')).cash")==c0 and ev(f"get('runs','p2').mats[{h}.id].cost")==u0); ok('제작 사용분이 재고에서 유지됨', ev(f"onHand({h})")==v0-20)
    # 출고 CSV 반영 시점
    ev("lotlogOutForm()"); p.locator('#fB [data-b=ok]').check(); save(p); a(p,'lotlog'); pres(p,'llCloud'); t=p.locator('#fB').inner_text(); ok('랏로그 서버에 아직 없는 출고는 반영 전으로 계산','아직 랏로그 서버에' in t and ev(f"handOf(llNext(llSrc.list.find(x=>x.code==={h}.llCode),llSrc,false)[1])")==v0-20,t[:200]); a(p,'closeForm'); p.wait_for_timeout(100); (p.locator('#aY').click() if p.locator('#dAsk').is_visible() else None)
    s2=json.loads(db.sql("select data from public.lotlog_orders where id='stock'")); k=ev(f"{h}.llCode"); s2['list'][k]['adj']-=10; putll([{'id':'stock','data':s2}],"now()+interval '1 second'"); a(p,'lotlog'); pres(p,'llCloud'); save(p,600) if ev("Object.values(ed.sel).some(Boolean)") else (a(p,'llAll'),save(p,600)); ok('랏로그에 반영된 뒤에는 이중 차감 없음', ev(f"onHand({h})")==v0-20, (ev(f"onHand({h})"),v0))
    L1=llsum(); ll=[x for x in fk.log if 'lotlog_orders' in x[1] or 'thumbnails' in x[1]]; ok('랏로그에는 GET 요청만 보냄', ll and all(x[0]=='GET' for x in ll),ll)
    r=ev("""async()=>{const o=[];for(const [m,u] of [['PATCH','/rest/v1/lotlog_orders?id=eq.stock'],['POST','/rest/v1/lotlog_orders'],['DELETE','/rest/v1/lotlog_orders?id=neq.x'],['POST','/storage/v1/object/thumbnails/a.png'],['POST','/rest/v1/rpc/other']])try{await sbSend(m,u,{body:{}});o.push('보냄')}catch(e){o.push(e.message)}return o}"""); ok('코드에서 랏로그 쓰기를 시도해도 전송 전에 차단', all('읽기만' in x for x in r) and not any(x[0] in('PATCH','DELETE') for x in fk.log),r)
    # 세션 만료·오프라인
    ev("()=>{$('#dMain').open&&$('#dMain').close()}"); fk.valid.clear(); a(p,'lotlog'); pres(p,'llCloud'); ok('만료된 로그인은 자동 연장', '그대로' in p.locator('#fB').inner_text()); a(p,'closeForm'); p.wait_for_timeout(150); (p.locator('#aY').click() if p.locator('#dAsk').is_visible() else None)
    fk.valid.clear(); fk.refresh_ok=False; a(p,'cloud'); p.wait_for_selector('#lgForm:visible'); ok('연장까지 실패하면 로그인 화면으로', '만료' in p.locator('#lgMsg').inner_text() and ev('D.materials.length===0&&!db') and ev(f"localStorage.getItem('{STORE}')") is None); fk.refresh_ok=True; login(p); p.wait_for_selector('body[data-ready]'); a(p,'cloud'); p.wait_for_timeout(500)
    c.set_offline(True); p.wait_for_timeout(150); pres(p,'pull'); ok('오프라인 안내','오프라인' in tst(p),tst(p)); ev("async()=>{const m=clone(D.materials[0]);m.memo='오프라인 수정';await commit({materials:[m]})}"); ok('오프라인에서도 저장', ev("D.materials[0].memo")=='오프라인 수정' and ev("sbStatus()[0]")=='연결 안 됨'); c.set_offline(False); p.wait_for_timeout(150)
    # SQL·RLS
    db.schema(); db.schema(); ok('SQL을 두 번 실행해도 오류 없음, 랏로그 내용 그대로', llsum()==L1); T=['materials','recipes','runs','losses','goods','ledger','settings']
    ok('로그인하지 않으면 모든 테이블·함수 차단', all(deny(f'select count(*) from public.lotmaker_{t}','anon')[0] for t in T) and 'denied' in deny('select public.lotmaker_pull()','anon')[1] and 'denied' in deny("select public.lotmaker_push('[]')",'anon')[1])
    db.sql("insert into public.lotmaker_losses values('zz','{}')"); an={'is_anonymous':True}; ok('익명 로그인도 차단', db.sql('select count(*) from public.lotmaker_losses','authenticated',an)=='0' and 'row-level' in deny("""select public.lotmaker_push('[{"t":"runs","id":"x","data":{},"seen":null}]')""",'authenticated',an)[1]); ok('로그인해도 삭제 권한 없음','denied' in deny('delete from public.lotmaker_losses')[1]); ok('올리기 함수로 다른 테이블을 쓸 수 없음','bad change' in deny("""select public.lotmaker_push('[{"t":"../lotlog_orders","id":"x","data":{},"seen":null}]')""")[1]); db.sql("delete from public.lotmaker_losses")
    # 올리기 → 다른 기기에서 내려받기
    ev("$('#dMain').open||A.cloud()"); p.wait_for_timeout(400); n=ev("dirtyN()"); pres(p,'push'); shot(p,'s4-push'); save(p,1200); ok('올리기', f'올렸어요: 기록 {n}개, 사진 1장' in tst(p),(n,tst(p))); ok('올린 뒤 남은 변경 0개', ev("dirtyN()")==0,ev("dirtyN()"))
    CAN="(()=>JSON.stringify(STORES.map(s=>D[s].map(d=>stableS(wire(s,d))).sort())))()"
    c2,w=dev(1366,860); wv=w.evaluate; login(w); w.wait_for_selector('body[data-ready]'); a(w,'cloud'); w.wait_for_timeout(400); pres(w,'pull'); m=save(w,1200); ok('PC에서 내려받은 내용이 아이폰 화면 앱과 같음', wv(CAN)==ev(CAN),(m,tst(w))); ok('사진도 내려받음', wv("(async()=>!!(await getPhoto(photoIds()[0])))()")); ok('마지막 동기화 시각 표시', re.search(r'\d{4}-\d\d-\d\d \d\d:\d\d',w.locator('#mB').inner_text()))
    pres(w,'pull'); ok('다시 내려받으면 같다고 안내','이미 클라우드와 같아요' in tst(w),tst(w)); shot(w,'s5-pc')
    # 한쪽만 변경
    ed=lambda P,nm:P.evaluate("async n=>{const r=clone(get('recipes','r_t'));r.data.memo=n;await commit({recipes:[r]});refresh()}",nm); ed(w,'PC 메모'); ok('바꾸면 올리지 않은 변경 1개', wv("dirtyN()")==1 and wv("$('#syncB').classList.contains('dot')")); pres(w,'push'); save(w,600); pres(p,'pull'); save(p,600); ok('한쪽만 바꾼 내용은 충돌 없이 전달', ev("get('recipes','r_t').data.memo")=='PC 메모')
    # 충돌
    ed(p,'폰 수정'); p.wait_for_timeout(30); ed(w,'PC 최신'); pres(w,'push'); save(w,600); pres(p,'push'); t=p.locator('#fB').inner_text(); ok('충돌과 더 최신인 쪽을 경고','양쪽에서 모두 바뀐' in t and '1개는 클라우드 쪽이 더 최신' in t,t); shot(p,'s6-conflict'); m=save(p); ok('기본값은 덮어쓰지 않음','덮어쓸지 골라' in m and 'PC 최신' in db.sql("select data from public.lotmaker_recipes"),m)
    p.locator('#fB [data-b=m]').select_option('over'); save(p); ok('덮어쓰기 전 한 번 더 확인', p.locator('#dAsk').is_visible() and '더 최신' in p.locator('#dAsk').inner_text()); p.locator('#aN').click(); p.wait_for_timeout(200); ok('취소하면 클라우드 그대로','PC 최신' in db.sql("select data from public.lotmaker_recipes")); a(p,'closeForm'); p.wait_for_timeout(100); (p.locator('#aY').click() if p.locator('#dAsk').is_visible() else None); p.wait_for_timeout(100)
    pres(p,'pull'); p.locator('#fB [data-b=m]').select_option('over'); save(p); p.locator('#aY').click(); p.wait_for_timeout(700); ok('클라우드 내용 선택하면 이 기기에 반영', ev("get('recipes','r_t').data.memo")=='PC 최신')
    r=ev("async()=>{const k=(await req(db.transaction('snaps').objectStore('snaps').getAll())).pop();return k.data.recipes[0].data.memo}"); ok('내려받기 전 상태를 보관', r=='폰 수정',r)
    # 비교와 저장 사이에 끼어든 변경
    ed(p,'폰 2'); pres(p,'push'); ed(w,'PC 끼어듦'); wv("async()=>{const p=await getPlan();await cloudPush(p)}"); m=save(p,700); ok('확인하는 사이 바뀌면 아무것도 올리지 않음','방금 다른 기기' in m and 'PC 끼어듦' in db.sql("select data from public.lotmaker_recipes"),m); a(p,'closeForm'); p.wait_for_timeout(100); (p.locator('#aY').click() if p.locator('#dAsk').is_visible() else None); ev("async()=>{const p=await getPlan();await cloudPull(p,true)}")
    # 같은 제작 건을 두 기기에서 마감
    fin="""async u=>{const r=clone(get('runs','p2')),m=D.materials.filter(m=>m.ll);r.status='제작 완료';r.endDay=day();r.close={at:Date.now(),uses:u.map(([i,q])=>useDoc(m[i].id,q,r)),extras:[],rate:null,good:5,bad:0,fail:0,rework:0};await commit({runs:[r]},{add:{ledger:u.map(([i,q])=>({id:'use:p2:'+m[i].id,t:Date.now(),mat:m[i].id,k:'사용',q:-q,run:'p2',memo:''}))}})}"""
    base=ev("D.materials.map(onHand)"); wv(fin,[[0,3],[1,4]]); wv("async()=>cloudPush(await getPlan())"); ev(fin,[[0,5],[2,6]]); pl=ev("async()=>{const p=await getPlan();return [p.push.length,p.pull.length,p.clash.map(x=>x.s).sort()]}"); ok('같은 제작 건을 양쪽에서 마감하면 재고 기록까지 한 묶음 충돌', pl==[0,0,['ledger','ledger','ledger','runs']],pl)
    ev("async()=>cloudPull(await getPlan(),true)"); ok('클라우드 쪽을 고르면 사용 재료와 재고가 정확히 맞음', ev("get('runs','p2').close.uses.map(u=>u.qty)")==[3,4] and ev(CAN)==wv(CAN) and ev("D.materials.map(onHand)")==wv("D.materials.map(onHand)"))
    # 반대로 이 기기 내용으로 덮어쓰기
    e2="async u=>{const r=clone(get('runs','p2'));r.memo=u;await commit({runs:[r]},{add:{ledger:[{id:'fix'+u,t:Date.now(),mat:D.materials[0].id,k:'정정',q:-1,run:'p2',memo:u}]}})}"; wv(e2,'w'); wv("async()=>cloudPush(await getPlan())"); ev(e2,'p'); ev("async()=>cloudPush(await getPlan(),true)"); wv("async()=>cloudPull(await getPlan(),true)"); ok('이 기기 내용으로 덮어쓰면 상대 쪽 재고 기록도 정리', ev(CAN)==wv(CAN) and wv("D.ledger.some(e=>e.id==='fixp')&&!D.ledger.some(e=>e.id==='fixw')"))
    # 두 기기에서 각자 랏로그 불러오기, 완전 삭제
    im="async()=>{const s=await lotlogFromCloud();await applyLotlog(s,new Set(s.list.map(x=>x.code)),{cost:true})}"; ev(im); wv(im); ev("async()=>cloudPush(await getPlan())"); pl=wv("async()=>{const p=await getPlan();return [p.clash.length,p.pull.length]}"); ok('두 기기가 각자 랏로그를 불러와도 충돌로 보지 않음', pl[0]==0,pl); wv("async()=>cloudPull(await getPlan())"); ok('재료가 겹치지 않음', wv("D.materials.length")==6)
    ev("async()=>{await commit({recipes:[CLEAN.recipes({id:'del',code:'D',data:{name:'지울 것'}})]});await cloudPush(await getPlan())}"); wv("async()=>cloudPull(await getPlan())"); ev("async()=>{await commit({},{del:{recipes:['del']}});await cloudPush(await getPlan())}"); wv("async()=>cloudPull(await getPlan())"); ok('완전 삭제도 다른 기기에 전달', wv("!get('recipes','del')")); wv("async()=>cloudPush(await getPlan())"); ok('지운 기록이 되살아나지 않음', ev("async()=>{await cloudPull(await getPlan());return !get('recipes','del')}"))
    ok('랏로그 데이터 전체가 처음부터 끝까지 그대로', llsum()==L1); ev("()=>{$('#dMain').open&&$('#dMain').close()}"); a(p,'settings'); ok('설정에 로그인한 이메일 표시', p.locator('#acct').inner_text()=='a@shop.kr'); shot(p,'s8-settings'); a(p,'sbOut'); p.locator('#aY').click(); p.wait_for_selector('#lgForm:visible'); ok('로그아웃하면 로그인 화면, 메모리 비움', ev('D.materials.length===0&&!db') and ev(f"localStorage.getItem('{STORE}')") is None); login(p); p.wait_for_selector('body[data-ready]'); ok('다시 로그인하면 기기 기록 그대로', ev('D.materials.length')==6); a(p,'cloud'); p.wait_for_timeout(400)
    bad=[]
    for wd in (360,390,1366):
        p.set_viewport_size({'width':wd,'height':844})
        if ev("()=>{const b=$('#mB');return b.scrollWidth>b.clientWidth+1||document.documentElement.scrollWidth>innerWidth}"): bad.append(wd)
    ok('360·390·1366px에서 가로 넘침 없음', not bad,bad); ok('실행 중 오류 없음', not errs,errs); br.close()
finally: db.stop()
print(f'\n{len(R)}개 중 {sum(R)}개 통과'); sys.exit(not all(R))
