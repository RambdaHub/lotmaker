# 실행: python3 tests/test.py  (playwright 필요, 랏로그·랏프라이스 저장소를 LOTS 경로에 두면 연동까지 검사)
import json, os, re, sys, threading, http.server, functools, pathlib, struct, zlib
from playwright.sync_api import sync_playwright
sys.path.insert(0,str(pathlib.Path(__file__).parent)); from fake_auth import signed
ROOT=pathlib.Path(__file__).resolve().parent.parent; LOTS=pathlib.Path(os.environ.get('LOTS','/home/claude/rambdahub')); OUT=pathlib.Path('/tmp/lm'); OUT.mkdir(exist_ok=True); SHOT=os.environ.get('SHOT')
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(s,p):
        p=p.split('?')[0]
        for k,d in (('/lotmaker',ROOT),('/lotlog',LOTS/'lotlog'),('/lotprice',LOTS/'lotprice')):
            if p.startswith(k): r=p[len(k):].lstrip('/'); return str(d/(r or 'index.html'))
        return '/nonexistent'
    def log_message(*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start(); B=f'http://127.0.0.1:{srv.server_port}'
R=[]
CAN="(()=>{const o=v=>Array.isArray(v)?v.map(o):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,o(v[k])])):v;return JSON.stringify(STORES.map(s=>o([...D[s]].sort((a,b)=>a.id<b.id?-1:1))))})()"
def ok(n,c,x=''):
    R.append((n,bool(c))); print(('통과 ' if c else '실패 ')+n+('' if c else f'  → {x}'),flush=True)
def png():
    raw=b''.join(b'\0'+bytes([200,90,120]*60) for _ in range(40)); ch=lambda t,d: struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))
    return b'\x89PNG\r\n\x1a\n'+ch(b'IHDR',struct.pack('>IIBBBBB',60,40,8,2,0,0,0))+ch(b'IDAT',zlib.compress(raw))+ch(b'IEND',b'')
(OUT/'p.png').write_bytes(png())
with sync_playwright() as pw:
    br=pw.chromium.launch(); _n=br.new_context; br.new_context=lambda **k: signed(_n(**k)); cx=br.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True,locale='ko-KR',timezone_id='America/New_York',accept_downloads=True); cx.set_default_timeout(5000)
    errs=[]
    def page(c=cx):
        p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e))); p.goto(B+'/lotmaker/'); p.wait_for_selector('body[data-ready]'); return p
    p=page(); ev=p.evaluate
    shot=lambda n,q=None:(q or p).screenshot(path=f'{SHOT}/{n}.png') if SHOT else None
    a=lambda n,x='':p.locator(f'[data-a="{n}"]{x}:visible').last.click()
    fl=lambda b,v:p.locator(f'#fB [data-b="{b}"]').fill(str(v)); se=lambda b,v:p.locator(f'#fB [data-b="{b}"]').select_option(v)
    def save(bad=False):
        a('saveForm'); p.wait_for_timeout(120)
        if bad: return p.locator('#fE').inner_text() if p.locator('#fE').is_visible() else ''
        assert not p.locator('#dForm').is_visible(), p.locator('#fE').inner_text()
    yes=lambda:(p.locator('#aY').click(),p.wait_for_timeout(150))
    home=lambda t:(p.locator('#dMain [data-a=closeMain]').click() if p.locator('#dMain').is_visible() else None,p.locator(f'#nav [data-t={t}]').click())
    hand=lambda n:ev("n=>onHand(D.materials.find(m=>m.name===n))",n)
    # 1 빈 상태, 단위 변환
    ok('첫 실행 시 가짜 기록 없음', ev("STORES.every(s=>D[s].length===0)")); shot('01-empty')
    ok('단위 변환: 같은 종류만', ev("[conv(1.5,'m','cm'),conv(250,'g','kg'),conv(3,'mm','cm'),conv(1,'g','ml'),conv(1,'쌍','개'),conv(2,'개','개')]")==[150,0.25,0.3,None,None,2])
    # 2 설정
    a('settings'); a('editSet'); fl('rate','12000'); fl('units','봉'); save(); ok('설정 저장: 시급·사용자 단위', ev("D.S.rate===12000&&allUnits().includes('봉')")); p.locator('#dMain [data-a=closeMain]').click()
    # 3 재료
    a('sub','[data-k=mats]')
    def mat(n,u,c,st,i):
        p.locator('.bar [data-a=newMat], .empty [data-a=newMat]').first.click(); fl('name',n); se('unit',u); fl('cost',c); 
        if c!='': se('costStatus',st)
        fl('init',i); save()
    mat('유리 비즈','개','100','실측','100'); mat('체인','cm','10','확정','200'); mat('개인 보유 참','개','','미확인','')
    ok('원가를 비우면 0원이 아니라 미확인', ev("(m=>m.cost===null&&m.costStatus==='미확인')(D.materials[2])")); ok('재고 미입력은 미확인', hand('개인 보유 참') is None); shot('02-mats')
    # 4 레시피
    a('tab','[data-t=recipe]'); a('sub','[data-k=recipes]'); a('newRecipe'); fl('name','바다 키링'); se('category','키링'); se('status','제작 가능'); fl('tags','여름 바다'); fl('minutes','15')
    p.locator('#fB [data-pic=photos]').set_input_files(str(OUT/'p.png')); p.wait_for_selector('#fB .pic')
    a('addLine')
    for n in ('유리 비즈','체인','개인 보유 참'): p.locator('#pL .li',has_text=n).click(); p.wait_for_timeout(60)
    a('closePick'); fl('lines.0.qty','5'); fl('lines.0.loss','10'); se('lines.1.unit','m'); fl('lines.1.qty','0.1')
    a('addX'); fl('extras.0.name','접착제'); fl('extras.0.amt','50'); shot('03-recipe-form'); save(); p.wait_for_selector('#dMain[open]'); p.wait_for_timeout(200); shot('04-recipe')
    e=ev("estimate(D.recipes[0].data)")
    ok('원가: 직접 재료비 5×100 + 10cm×10', e['direct']==600,e); ok('원가: 예상 손실 500×10%', e['loss']==50,e); ok('원가: 인건비 15분÷60×12,000', e['labor']==3000,e)
    ok('원가: 인건비 제외 700 / 포함 3,700', (e['cash'],e['full'])==(700,3700),e); ok('미확인 재료를 따로 표시', e['un']==['개인 보유 참'] and '원가 미확인 1개' in p.locator('#mB').inner_text(),e)
    ok('레시피만 만들면 재고 그대로', hand('유리 비즈')==100)
    s=ev("(s=>({max:s.max,un:s.unknown,rows:s.rows.map(r=>[r.m.name,r.req,r.short]),cash:s.cost.cash}))(simulate(D.recipes[0].data,30))")
    ok('시뮬레이션: 필요량·부족·최대 수량', s['max']==18 and s['rows'][0]==['유리 비즈',165,65] and s['rows'][1]==['체인',300,100] and s['rows'][2][2] is None and s['cash']==21000,s)
    # 5 제작 등록, 예약
    p.locator('#mB [data-a=newRun]').first.click(); fl('target','10'); save(); p.wait_for_timeout(200)
    ok('제작 등록은 예약만, 재고 차감 없음', hand('유리 비즈')==100 and ev("[reserved(D.materials[0].id),avail(D.materials[0].id)]")==[55,45])
    # 6 버전
    ev("()=>{$('#dMain').close();recipeForm(D.recipes[0])}"); fl('lines.0.qty','6'); fl('extras.0.amt','80'); save()
    ok('제작 이력이 있으면 새 버전, 제작 건은 이전 내용 유지', ev("[D.recipes[0].ver,D.recipes[0].hist.length,D.runs[0].ver,D.runs[0].data.lines[0].qty,D.runs[0].data.extras[0].amt]")==[2,1,1,5,50]); 
    ev("open('recipe',D.recipes[0].id)"); a('dupRecipe'); p.wait_for_timeout(200); ok('복제하면 별도 레시피·새 식별값', ev("D.recipes.length===2&&D.recipes[0].code!==D.recipes[1].code&&D.recipes[1].ver===1"))
    a('del'); yes(); ok('삭제는 휴지통으로', ev("live('recipes').length===1&&D.recipes.length===2")); 
    ev("()=>{if($('#dMain').open)$('#dMain').close()}"); a('settings'); p.locator('#mB [data-a=restore]').click(); p.wait_for_timeout(200); ok('휴지통에서 복원', ev("live('recipes').length===2")); ev("()=>{A.del({s:'recipes',id:D.recipes[1].id})}"); yes(); p.locator('#dMain [data-a=closeMain]').click()
    # 7 타이머
    p.locator('#nav [data-t=make]').click(); p.locator('#list button').first.click(); a('tm','[data-k=start]'); p.wait_for_timeout(1300)
    ok('타이머 시작하면 제작 중', ev("D.runs[0].status==='제작 중'&&D.runs[0].timer.on>0"))
    ev("async()=>{const r=clone(D.runs[0]);r.timer.on-=20*60000;await commit({runs:[r]})}"); p.close(); p=page(); ev=p.evaluate
    ok('앱을 닫았다 열어도 시간 복원', 1200<=ev("tmMs(D.runs[0].timer)")/1000<1215, ev("tmMs(D.runs[0].timer)"))
    p.locator('#nav [data-t=make]').click(); p.locator('#list button').first.click(); a('tm','[data-k=stop]'); p.wait_for_timeout(150); t1=ev("tmMs(D.runs[0].timer)"); p.wait_for_timeout(1100); ok('정지하면 시간이 멈춤', ev("tmMs(D.runs[0].timer)")==t1 and ev("D.runs[0].status")=='일시 중지')
    a('tm','[data-k=start]'); p.wait_for_timeout(200); a('tm','[data-k=end]'); p.wait_for_timeout(150); ok('재개·종료', ev("D.runs[0].timer.ended&&!D.runs[0].timer.on"))
    a('tmEdit'); fl('m','120'); fl('why','작업 합산'); save(); ok('직접 입력과 수정 이력', ev("mins(D.runs[0])===120&&D.runs[0].hist.some(h=>h.text.includes('작업 합산'))")); shot('05-run')
    # 8 손실
    a('newLoss'); a('lossMat'); p.locator('#pL .li',has_text='유리 비즈').click(); fl('qty','3'); fl('why','떨어뜨림'); save(); ok('손실은 재고에서 한 번 차감', hand('유리 비즈')==97)
    # 9 마감
    a('close','[data-k=완료]'); fl('uses.0.qty','500'); m=save(True); ok('재고보다 많이 쓰면 차단', '재고보다 많이' in m and hand('유리 비즈')==97,m)
    fl('uses.0.qty','52'); fl('uses.1.qty','100'); fl('uses.2.qty','10'); fl('good','8'); fl('bad','1'); fl('rework','1'); shot('06-close'); 
    ev("()=>{const b=$('#fS');b.click();b.click()}"); p.wait_for_timeout(300)
    ok('두 번 눌러도 한 번만 차감', hand('유리 비즈')==45 and hand('체인')==100 and ev("D.ledger.filter(e=>e.k==='사용').length")==3, [hand('유리 비즈'),hand('체인')])
    r=ev("async()=>{try{const e=D.ledger.find(e=>e.k==='사용');await commit({}, {add:{ledger:[{...e}]}});return 'x'}catch(e){return e.message}}"); ok('같은 차감 기록은 저장소에서 거부', '두 번' in r and hand('유리 비즈')==45,r)
    c=ev("runCost(D.runs[0])"); ok('실제 원가: 사용 5,200+1,000, 손실 300, 추가 500', (c['direct'],c['loss'],c['cash'])==(6200,300,7000),c); ok('실제 인건비 120분=24,000', c['labor']==24000)
    ok('마감하면 예약 해제', ev("reserved(D.materials[0].id)")==0)
    a('fixUse'); fl('uses.0.qty','50'); fl('why','다시 셈'); save(); ok('정정은 차이만 재고에 반영', hand('유리 비즈')==47 and ev("runCost(D.runs[0]).direct")==6000)
    # 포함된 손실
    a('newLoss'); a('lossMat'); p.locator('#pL .li',has_text='유리 비즈').click(); fl('qty','2'); p.locator('#fB [data-b=included]').check(); save(); ok('사용 수량에 포함된 손실은 재고·원가 중복 없음', hand('유리 비즈')==47 and ev("runCost(D.runs[0]).loss")==300)
    # 10 검수
    a('insp'); m=save(True); ok('항목을 확인하지 않으면 정상 저장 불가', '통과' in m,m); a('chkAll'); fl('qty','99'); ok('남은 수량 초과 차단','남은 수량' in save(True)); fl('qty','8'); shot('07-insp'); save()
    ok('정상 8개가 완성품에 들어감', ev("lotQ(D.lots[0]).held")==8); ok('검수 통과만으로 판매 가능해지지 않음', ev("lotQ(D.lots[0]).avail===0&&lotQ(D.lots[0]).st==='승인 대기'"))
    a('insp'); a('setRes','[data-v="재작업 필요"]'); fl('why','링 벌어짐'); save(); ok('재작업은 남은 수량으로 유지', ev("pending(D.runs[0])")==1 and ev("D.runs[0].status")=='검수 대기')
    a('insp'); a('setRes','[data-v=폐기]'); fl('why','수선 실패'); save(); ok('남은 수량이 0이면 검수 완료', ev("D.runs[0].status")=='검수 완료')
    ok('개당 원가 = 총원가 ÷ 정상 8개', abs(ev("runCost(D.runs[0]).unitCash")-6800/8)<1e-6, ev("runCost(D.runs[0])"))
    # 11 승인
    ev("()=>{$('#dMain').close()}"); p.locator('#nav [data-t=goods]').click(); p.locator('#list button').first.click(); r=ev("async()=>{try{await A.approve({id:D.lots[0].id});return ''}catch(e){return e.message}}"); ok('준비 항목이 남으면 승인 불가','남아' in r,r)
    a('safety'); ok('원산지 자동 입력 안 함', p.locator('#fB [data-b=origin]').input_value()==''); p.locator('#fB [data-b=age]').check()
    for k in ('use','texture','spec','origin','maker','caution'): fl(k,'확인')
    se('review','검토 완료'); se('notice','작성 완료'); se('ip','검토 완료'); save(); a('approve'); yes(); ok('직접 승인하면 판매 가능 8개', ev("lotQ(D.lots[0]).avail")==8)
    def mv(k,q,bad=False): a('move'); se('k',k); fl('qty',q); return save(bad)
    mv('예약',3); mv('판매',4); m=mv('판매',5,True); ok('판매 가능 수량보다 많이 판매 불가','최대 1개' in m,m); a('closeForm'); yes(); mv('예약 판매',2); mv('폐기',1)
    ok('예약·판매·폐기 집계', ev("(q=>[q.held,q.res,q.sold,q.waste,q.avail])(lotQ(D.lots[0]))")==[1,1,6,1,0], ev("lotQ(D.lots[0])")); shot('08-lot')
    # 12 실패·취소
    home('make'); 
    def run(n): p.locator('.bar [data-a=newRun]').click(); se('rid',ev("D.recipes[0].id")); fl('target',n); save(); p.wait_for_timeout(200)
    run(2); a('close','[data-k=실패]'); save(); c=ev("(r=>({s:r.status,...runCost(r)}))(D.runs[1])"); ok('실패: 개당 원가 없이 제작 실패 비용으로 남김', c['s']=='실패' and c['unitCash'] is None and c['cash']>0 and '제작 실패 비용' in p.locator('#mB').inner_text(),c)
    ok('실패한 제작도 재고 차감 유지', hand('유리 비즈')==35, hand('유리 비즈')); home('make')
    run(1); before=hand('유리 비즈'); a('close','[data-k=취소]'); fl('uses.0.qty','2'); save(); ok('취소: 쓴 재료만 차감하고 예약 해제', hand('유리 비즈')==before-2 and ev("reserved(D.materials[0].id)")==0)
    # 13 다른 창
    p2=page(); ev("()=>{bc.onmessage=null}"); p2.evaluate("async()=>{const m=clone(D.materials[0]);m.memo='다른 창';await commit({materials:[m]})}"); r=ev("async()=>{try{const m=clone(D.materials[0]);m.memo='여기';await commit({materials:[m]});return ''}catch(e){return e.message}}"); ok('다른 창에서 먼저 바뀌면 저장 거부 후 새로 읽음','다른 창' in r and ev("D.materials[0].memo")=='다른 창',r); p2.close()
    # 14 검색·필터·정렬·보기
    ev("()=>{$('#dMain').open&&$('#dMain').close()}"); p.locator('#nav [data-t=recipe]').click(); p.fill('#q','체인'); ok('재료명으로 레시피 검색', p.locator('#list button').count()==1); p.fill('#q','없는말'); ok('검색 결과 없음 안내', '조건에 맞는' in p.locator('#list').inner_text()); p.fill('#q','')
    a('filter'); se('st','종료'); save(); ok('상태 필터', p.locator('#list .card').count()==0); a('clearF'); a('view'); p.wait_for_timeout(150); ok('목록 보기 전환', p.locator('#list .li').count()==1); a('view'); p.wait_for_timeout(100)
    for k in ('stats',): p.locator('#nav [data-t=stats]').click(); shot('09-stats'); ok('통계: 이 달 정상 8개', '8개' in p.locator('.panel').first.inner_text())
    # 15 CSV·백업·복원
    def dl(f):
        with p.expect_download() as d: f()
        x=OUT/d.value.suggested_filename; d.value.save_as(x); return x
    a('settings'); n=0
    for k in ('레시피','재료','제작','손실','완성품'): t=dl(lambda:a('csv',f'[data-k={k}]')).read_bytes(); n+=t.startswith(b'\xef\xbb\xbf') and t.count(b'\r\n')>=1
    ok('CSV 5종 내보내기', n==5); bk=dl(lambda:a('backup')); J=json.loads(bk.read_text()); ok('백업에 사진 포함', J['version']==1 and len(J['photos'])==1 and len(J['photos'][0]['full'])>100)
    st=ev(CAN); pc=br.new_context(viewport={'width':1366,'height':860},locale='ko-KR'); q=page(pc)
    def imp(pg,fn): pg.locator('#fileJ').set_input_files(str(fn)); pg.wait_for_selector('#dForm[open]')
    imp(q,bk); q.locator('#fB [data-b=mode]').select_option('replace'); q.locator('#fS').click(); q.locator('#aY').click(); q.wait_for_timeout(500)
    ok('다른 기기(PC)에서 전체 복원 결과가 원본과 같음', q.evaluate(CAN)==st); q.wait_for_timeout(300); ok('복원 뒤 사진 표시', q.evaluate("[...document.querySelectorAll('.card img')].every(i=>i.naturalWidth>0)&&document.querySelectorAll('.card img').length===1")); shot('10-pc',q)
    imp(q,bk); q.locator('#fS').click(); q.wait_for_timeout(300); ok('같은 백업을 다시 합쳐도 중복·재차감 없음', q.evaluate(CAN)==st)
    q.evaluate("async()=>{const m=clone(D.materials[0]);m.name='바뀜';await commit({materials:[m]})}"); q.evaluate("async()=>{const k=(await req(db.transaction('snaps').objectStore('snaps').getAll())).pop();await applySnap(k.id)}"); ok('복원 전 상태로 되돌리기', q.evaluate("D.materials[0].name")=='유리 비즈')
    q.reload(); q.wait_for_selector('body[data-ready]'); ok('새로고침 뒤에도 유지', q.evaluate("D.runs.length")==3)
    (OUT/'bad.json').write_text('{"app":"other"}'); q.locator('#fileJ').set_input_files(str(OUT/'bad.json')); q.wait_for_timeout(200); ok('다른 파일은 거부하고 기록 유지', '만든 파일이 아니' in q.locator('#toast').inner_text() and q.evaluate("D.runs.length")==3)
    p.locator('#dMain [data-a=closeMain]').click(); p.locator('#nav [data-t=recipe]').click(); p.locator('#list button').first.click(); rf=dl(lambda:a('shareRecipe')); fr=br.new_context(locale='ko-KR'); w=page(fr); imp(w,rf); w.locator('#fS').click(); w.wait_for_timeout(300)
    ok('레시피 공유 파일: 재료·사진 포함, 재고 미포함', w.evaluate("D.recipes.length===1&&D.materials.length===3&&D.ledger.length===0")); 
    # 16 작성 중 초안
    w.evaluate("()=>recipeForm(null)"); w.locator('#fB [data-b=name]').fill('쓰던 것'); w.wait_for_timeout(700); w.reload(); w.wait_for_selector('#dAsk[open]'); w.locator('#aY').click(); w.wait_for_selector('#dForm[open]'); ok('작성 중이던 레시피 복구', w.locator('#fB [data-b=name]').input_value()=='쓰던 것'); fr.close()
    # 악성 문자열
    ev("()=>{$('#dMain').close()}"); ev("async()=>{const r=clone(D.recipes[0]);r.data.name='<img src=x onerror=window.XX=1>';await commit({recipes:[r]});refresh()}"); p.wait_for_timeout(200); ok('입력한 글자가 코드로 실행되지 않음', ev("window.XX===undefined")); ev("async()=>{const r=clone(D.recipes[0]);r.data.name='바다 키링';await commit({recipes:[r]});refresh()}")
    # 화면 넘침·터치 크기
    bad=[]
    for wd in (360,390,768,1366):
        p.set_viewport_size({'width':wd,'height':844})
        for t in ('recipe','make','insp','goods','stats'):
            p.locator(f'#nav [data-t={t}]').click()
            if ev("document.documentElement.scrollWidth>innerWidth"): bad.append((wd,t))
        for v,i in (('recipe','D.recipes[0].id'),('run','D.runs[0].id'),('lot','D.lots[0].id'),('mat','D.materials[0].id'),('settings',"''")):
            if ev(f"()=>{{open('{v}',{i});const b=$('#mB'),x=b.scrollWidth>b.clientWidth+1;$('#dMain').close();return x}}"): bad.append((wd,v))
        if ev("()=>{recipeForm(D.recipes[0]);const b=$('#dForm .db'),x=b.scrollWidth>b.clientWidth+1;F=null;$('#dForm').close();return x}"): bad.append((wd,'form'))
    ok('360·390·768·1366px에서 가로 넘침 없음', not bad,bad); p.set_viewport_size({'width':390,'height':844})
    # 상단 고정: 아이폰 노치(59px)를 흉내 내어 스크롤 뒤에도 본문이 비치지 않는지 픽셀로 확인
    ev("()=>{$('#dMain').open&&$('#dMain').close()}"); p.locator('#nav [data-t=recipe]').click(); cdp=cx.new_cdp_session(p); cdp.send('Emulation.setSafeAreaInsetsOverride',{'insets':{'top':59,'bottom':34}}); ev("()=>{const d=document.createElement('div');d.id='tall';d.style.cssText='height:3000px;background:#f0f';$('#page').prepend(d);scrollTo(0,900)}"); p.wait_for_timeout(300)
    hb=ev("(()=>{const r=$('.top').getBoundingClientRect();return [r.top,r.left,r.width,r.height]})()"); from PIL import Image; import io as _io
    im=Image.open(_io.BytesIO(p.screenshot())).convert('RGB'); W=im.width; top=[im.getpixel((x,y)) for y in range(0,int(hb[3]*2)-1,3) for x in list(range(0,24,4))+list(range(W//2-10,W//2+10,5))+list(range(W-20,W,4))]
    ok('스크롤해도 헤더와 상태 표시줄 영역이 완전히 불투명', hb[0]==0 and hb[1]==0 and hb[2]==390 and hb[3]>=59+60 and not any(c==(255,0,255) for c in top) and im.getpixel((10,10))==(237,240,240) and im.getpixel((200,int(hb[3]*2)+6))==(255,0,255),(hb,set(top)))
    ok('theme-color가 배경색과 같고 블러 없음', ev("document.querySelector('meta[name=theme-color]').content")=='#EDF0F0' and ev("getComputedStyle(document.body).backgroundColor")=='rgb(237, 240, 240)' and ev("[...document.querySelectorAll('body *')].every(e=>{const s=getComputedStyle(e);return s.backdropFilter==='none'&&s.filter==='none'})")); ev("()=>{$('#tall').remove()}"); shot('11-top'); cdp.send('Emulation.setSafeAreaInsetsOverride',{'insets':{}})
    # 17 랏로그: 랏로그 앱 자신의 함수가 만든 데이터와 비교
    if (LOTS/'lotlog/index.html').exists():
        lc=br.new_context(locale='ko-KR'); l=lc.new_page(); l.route(re.compile('supabase|jsdelivr'),lambda r:r.abort()); l.goto(B+'/lotlog/'); l.wait_for_timeout(600)
        want=l.evaluate("""async()=>{demoOrders();const L=[...orders];L.forEach(o=>{if(o.currency==='CNY')o.fxRate=195});L[0].extraCost=5000;startInsp(L[0]);startInsp(L[2]);items.forEach((i,n)=>{i.ok=i.totalOrdered-n*3;i.bad=n*3});save();saveO();
          const x=items[0];addOp(x,'adj',-7,'테스트');saveStk();
          const pack=JSON.stringify({app:'lotlog',version:1,type:'full',exportedAt:new Date().toISOString(),orders,items,rounds:cfg.rounds,stock});
          return {pack,inv:[...inventory().values()].map(g=>[g.code,g.now,Math.round(unitOf(g)*1e4)/1e4])}}""")
        (OUT/'ll.json').write_text(want['pack']); m=lc.new_page(); m.on('pageerror',lambda e:errs.append(str(e))); m.goto(B+'/lotmaker/'); m.wait_for_selector('body[data-ready]')
        got=m.evaluate("t=>lotlogFromFile(t).list.map(x=>[x.code,x.now??0,x.cost===null?0:Math.round(x.cost*1e4)/1e4])",want['pack']); ok('랏로그 앱 계산과 현재고·원가 일치', sorted(got)==sorted(want['inv']) and len(got)==5,(got,want['inv']))
        m.evaluate("lotlogForm()"); m.locator('[data-a=llHere]').click(); m.wait_for_timeout(200); ok('같은 주소에서 랏로그 바로 읽기', '재료 5개' in m.locator('#fB').inner_text()); m.locator('#fS').click(); m.wait_for_timeout(300); ok('랏로그 재료 5개 등록', m.evaluate("D.materials.length===5&&D.materials.every(x=>x.ll)"))
        n0=m.evaluate("onHand(D.materials.find(x=>x.name.startsWith('하트')))"); ls0=m.evaluate("JSON.stringify(Object.entries(localStorage).filter(e=>e[0].startsWith('lotlog:')))")
        m.evaluate("async()=>{const x=D.materials.find(x=>x.name.startsWith('하트'));await commit({}, {add:{ledger:[{id:'use:t:1',t:Date.now(),mat:x.id,k:'사용',q:-20,run:'t',memo:''}]}})}"); m.evaluate("t=>applyLotlog(lotlogFromFile(t),new Set(lotlogFromFile(t).list.map(x=>x.code)),{cost:true})",want['pack']); ok('다시 불러와도 제작 사용분 유지, 중복 재료 없음', m.evaluate("onHand(D.materials.find(x=>x.name.startsWith('하트')))")==n0-20 and m.evaluate("D.materials.length")==5)
        ok('랏로그 데이터는 건드리지 않음', m.evaluate("JSON.stringify(Object.entries(localStorage).filter(e=>e[0].startsWith('lotlog:')))")==ls0)
        m.evaluate("lotlogOutForm()")
        with m.expect_download() as d: m.locator('[data-a=outCsv]').click()
        d.value.save_as(OUT/'out.csv'); (l.evaluate("setView('stock')")); l.evaluate("async t=>{await readOut(new File([t],'out.csv'));$('#ouGo').click()}",(OUT/'out.csv').read_text(encoding='utf-8')); 
        ok('출고 CSV를 랏로그가 그대로 읽어 20개 차감', l.evaluate("[...inventory().values()].find(g=>g.name.startsWith('하트')).now")==n0-20); m.locator('#fB [data-b=ok]').check(); m.locator('#fS').click(); m.wait_for_timeout(200); m.wait_for_timeout(50); m.evaluate("async()=>{const s=lotlogFromHere();await applyLotlog(s,new Set(s.list.map(x=>x.code)),{})}")
        ok('반영 완료 뒤 다시 불러오면 이중 차감 없음', m.evaluate("onHand(D.materials.find(x=>x.name.startsWith('하트')))")==n0-20, m.evaluate("onHand(D.materials.find(x=>x.name.startsWith('하트')))")); lc.close()
    # 18 랏프라이스
    if (LOTS/'lotprice/index.html').exists():
        ev("lotpriceForm()"); ok('원가 상세 CSV', '개당 제작 원가' in dl(lambda:a('priceCsv')).read_text()); f1=dl(lambda:a('saveForm'))
        u=ev("runCost(D.runs[0]).unitCash"); l=pc.new_page(); l.goto(B+'/lotprice/'); l.evaluate("()=>localStorage.setItem('lotprice:v1:items',JSON.stringify([{id:'old',name:'기존 품목',buy:'100',price:'500',createdAt:1,updatedAt:1}]))"); l.reload()
        inp=l.locator('input[type=file][accept*=json]').first; inp.set_input_files(str(f1)); l.wait_for_selector('#dRes[open]'); l.locator('#resMerge').click(); l.wait_for_timeout(300); L=l.evaluate("JSON.parse(localStorage.getItem('lotprice:v1:items'))"); it=[x for x in L if x['id'].startswith('lm-')]
        ok('랏프라이스에서 합치기: 기존 품목 유지, 개당 원가 전달', len(L)==2 and len(it)==1 and float(it[0]['buy'])==u and it[0]['price']=='',L)
        l.evaluate("()=>{const a=JSON.parse(localStorage.getItem('lotprice:v1:items'));const x=a.find(x=>x.id.startsWith('lm-'));x.price='4900';x.updatedAt=Date.now();localStorage.setItem('lotprice:v1:items',JSON.stringify(a))}"); l.reload(); l.locator('input[type=file][accept*=json]').first.set_input_files(str(f1)); l.wait_for_selector('#dRes[open]'); l.locator('#resMerge').click(); l.wait_for_timeout(300)
        ok('랏프라이스에서 정한 판매가는 다시 가져와도 유지', [x for x in l.evaluate("JSON.parse(localStorage.getItem('lotprice:v1:items'))") if x['id'].startswith('lm-')][0]['price']=='4900')
    miss=ev("""()=>{const s=document.documentElement.outerHTML+[...document.scripts].map(x=>x.textContent).join('');return [...new Set([...s.matchAll(/data-a="([a-zA-Z]+)"/g)].map(m=>m[1]))].filter(k=>!A[k])}"""); ok('모든 버튼에 동작 연결됨', not miss,miss)
    ok('실행 중 오류 없음', not errs,errs); br.close()
f=[n for n,c in R if not c]; print(f'\n{len(R)}개 중 {len(R)-len(f)}개 통과'); sys.exit(bool(f))
