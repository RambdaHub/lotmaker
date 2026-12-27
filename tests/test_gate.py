# 실행: python3 tests/test_gate.py — 로그인 게이트를 랏메이커와 랏프라이스(LOTS 폴더에 있으면)에서 검사
import http.server, json, os, pathlib, re, sys, threading, time, urllib.parse
from playwright.sync_api import sync_playwright
sys.path.insert(0,str(pathlib.Path(__file__).parent)); from fake_auth import lib, session, STORE, REAL, KEY
ROOT=pathlib.Path(__file__).resolve().parent.parent; LOTS=pathlib.Path(os.environ.get('LOTS','/home/claude/rambdahub')); SHOT=os.environ.get('SHOT'); R=[]; errs=[]; LOG=[]; ST={'refresh':True,'n':1}
def ok(n,c,x=''): R.append(bool(c)); print(('통과 ' if c else '실패 ')+n+('' if c else f'  → {x}'),flush=True)
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(s,p):
        p=p.split('?')[0]
        for k,d in (('/lotmaker',ROOT),('/lotprice',LOTS/'lotprice')):
            if p.startswith(k+'/'): return str(d/(p[len(k)+1:] or 'index.html'))
        return '/x'
    def log_message(*a): pass
    def out(s,c,b): b=json.dumps(b).encode(); s.send_response(c); s.send_header('Content-Type','application/json'); s.send_header('Content-Length',str(len(b))); s.end_headers(); s.wfile.write(b)
    def api(s):
        u=urllib.parse.urlparse(s.path); body=s.rfile.read(int(s.headers.get('Content-Length') or 0)); LOG.append((s.command,s.path,s.headers.get('Authorization')))
        if s.headers.get('apikey')!=KEY: return s.out(401,{'message':'Invalid API key'})
        if 'logout' in u.path: s.send_response(204); return s.end_headers()
        if u.path.endswith('/token'):
            j=json.loads(body)
            if 'password' in u.query and j['password']!='pw1234': return s.out(400,{'error_code':'invalid_credentials','msg':'Invalid login credentials'})
            if 'refresh' in u.query and not ST['refresh']: return s.out(400,{'error_code':'refresh_token_not_found','msg':'Invalid Refresh Token'})
            ST['n']+=1; return s.out(200,{'access_token':f"t{ST['n']}",'refresh_token':f"r{ST['n']}",'expires_in':3600,'user':{'email':'a@shop.kr'}})
        return s.out(200,[{'id':'o1','updated_at':'2026-12-01T00:00:00Z','data':{'supplier':'1688','currency':'CNY','date':'2026-12-01','items':[{'id':'i1','name':'하트','price':3,'totalOrdered':5,'bundleCount':5,'unitPerBundle':1}]}}])
    def do_GET(s): s.api() if s.path.startswith('/api/') else super().do_GET()
    def do_POST(s): s.api()
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start(); B=f'http://127.0.0.1:{srv.server_port}'; API=B+'/api'
APPS={'lotmaker':{'cfg':'lotmaker:supabase','main':'#page','set':'[data-a=settings]','mail':'#acct','out':'[data-a=sbOut]'}}
if (LOTS/'lotprice/index.html').exists(): APPS['lotprice']={'cfg':'lotprice:v1:lotlog','main':'#v-calc','set':'#openSettings','mail':'#llMail','out':'#llBye'}
locked=lambda p:p.evaluate("document.body.classList.contains('locked')&&[...document.body.children].every(e=>e.id==='login'||e.className==='cover'||getComputedStyle(e).display==='none')")
def fill(p,pw='pw1234',key=KEY):
    p.locator('#lgMail').fill('a@shop.kr'); p.locator('#lgPw').fill(pw)
    if p.locator('#lgKeyBox').is_visible(): p.locator('#lgKey').fill(key)
    p.locator('#lgGo').click(); p.wait_for_timeout(500); return p.locator('#lgErr').inner_text() if p.locator('#lgErr').is_visible() else ''
with sync_playwright() as pw:
    br=pw.chromium.launch()
    def dev(w=390,h=844,ls={},**k):
        c=br.new_context(viewport={'width':w,'height':h},device_scale_factor=2,locale='ko-KR',service_workers='block'); c.set_default_timeout(15000); lib(c,API,**k)
        if ls: c.add_init_script("if(location.protocol.startsWith('http')&&!sessionStorage.__s){sessionStorage.__s=1;for(const [k,v] of Object.entries(%s))localStorage.setItem(k,typeof v==='string'?v:JSON.stringify(v))}"%json.dumps(ls))
        return c
    def page(c,app): p=c.new_page(); p.on('pageerror',lambda e:errs.append(str(e))); p.on('dialog',lambda d:d.accept()); p.goto(f'{B}/{app}/'); return p
    opened=lambda p,A:(p.wait_for_selector('body:not(.locked)'),p.wait_for_timeout(300),p.locator(A['main']).is_visible())[2]
    form=lambda p:p.wait_for_selector('#lgForm:visible')
    for app,A in APPS.items():
        T=lambda s:f'[{app}] {s}'; good={'url':REAL,'key':KEY}
        c=dev(ls={'lotprice:v1:settings':{'rate':'222','presets':[]},'lotprice:v1:items':[{'id':'old','name':'기존 품목','buy':'100','price':'500','createdAt':1,'updatedAt':1}]}); LOG.clear(); p=page(c,app); form(p); ok(T('로그인 전에는 로그인 화면만 보임'), locked(p)); 
        dbs=p.evaluate("async()=>(await indexedDB.databases()).map(d=>d.name)"); ok(T('로그인 전에는 IndexedDB를 열지 않고 서버 요청도 없음'), dbs==[] and not LOG,(dbs,LOG))
        keep=p.evaluate("[localStorage['lotprice:v1:settings'],localStorage['lotprice:v1:items']]"); p.reload(); form(p); ok(T('잠긴 채로 닫았다 열어도 저장된 설정·품목을 덮어쓰지 않음'), p.evaluate("[localStorage['lotprice:v1:settings'],localStorage['lotprice:v1:items']]")==keep)
        if SHOT:
            p.screenshot(path=f'{SHOT}/{app}-gate.png')
        ok(T('키가 없으면 키 입력칸 표시'), p.locator('#lgKeyBox').is_visible())
        p.locator('#lgGo').click(); ok(T('빈칸 안내'),'입력해 주세요' in p.locator('#lgErr').inner_text())
        m=fill(p,key='sb_secret_abcdef'); ok(T('service_role 키 거부, 요청도 안 보냄'),'비밀 키' in m and not LOG,(m,LOG)); m=fill(p,key='wrongkey'); ok(T('잘못된 키 안내, 저장하지 않음'),'연결 키가 맞지' in m and 'wrongkey' not in p.evaluate("JSON.stringify(localStorage)"),m)
        m=fill(p,'bad'); ok(T('비밀번호 오류 안내'),'이메일 또는 비밀번호가 맞지' in m and locked(p),m); (p.screenshot(path=f'{SHOT}/{app}-err.png') if SHOT else None)
        c.set_offline(True); m=fill(p); ok(T('연결 오류 안내'),'인터넷 연결' in m,m); c.set_offline(False)
        fill(p); ok(T('로그인하면 바로 앱 화면'), opened(p,A) and not p.locator('#login').is_visible()); s=p.evaluate(f"localStorage.getItem('{STORE}')"); ok(T('세션은 Supabase 기본 위치에, 비밀번호는 어디에도 저장 안 함'), s and 'pw1234' not in p.evaluate("JSON.stringify(localStorage)+JSON.stringify(sessionStorage)") and p.locator('#lgPw').input_value()=='')
        p.reload(); ok(T('새로고침해도 로그인 유지'), opened(p,A)); (p.screenshot(path=f'{SHOT}/{app}-app.png') if SHOT else None)
        if app=='lotprice': ok(T('기존 품목·설정 유지'), p.evaluate("JSON.parse(localStorage['lotprice:v1:items'])[0].name")=='기존 품목' and p.evaluate("JSON.parse(localStorage['lotprice:v1:settings']).rate") in ('222',222)); p.locator('#openLog').click(); p.wait_for_timeout(500); ok(T('LotLog 주문을 GET으로만 불러옴'),'1688' in p.locator('#orders').inner_text() and all(x[0]=='GET' and x[2].startswith('Bearer t') for x in LOG if '/auth/' not in x[1]),LOG); p.keyboard.press('Escape')
        other=[k for k in APPS if k!=app]
        if other: q=page(c,other[0]); ok(T('같은 주소의 다른 앱은 다시 묻지 않고 열림'), opened(q,APPS[other[0]]))
        p.locator(A['set']).first.click(); p.wait_for_timeout(300); ok(T('설정에 이메일 표시'), p.locator(A['mail']).inner_text()=='a@shop.kr'); p.locator(A['out']).scroll_into_view_if_needed(); (p.screenshot(path=f'{SHOT}/{app}-set.png') if SHOT else None)
        p.locator(A['out']).click(); (p.locator('#aY').click() if app=='lotmaker' else None); form(p); ok(T('로그아웃하면 로그인 화면과 안내'), locked(p) and '로그아웃했어요' in p.locator('#lgMsg').inner_text() and p.evaluate(f"localStorage.getItem('{STORE}')") is None, p.locator('#lgMsg').inner_text()); ok(T('다음 로그인은 키를 다시 묻지 않음'), not p.locator('#lgKeyBox').is_visible())
        if other: form(q); ok(T('열려 있던 다른 앱도 로그인 화면으로'), locked(q)); 
        fill(p); opened(p,A); 
        if other: ok(T('한쪽에서 로그인하면 다른 탭도 열림'), opened(q,APPS[other[0]])); q.close()
        # 오프라인 로그아웃
        c.set_offline(True); p.locator(A['set']).first.click(); p.locator(A['out']).click(); (p.locator('#aY').click() if app=='lotmaker' else None); p.wait_for_timeout(500); c.set_offline(False); p.goto(f'{B}/{app}/'); form(p); ok(T('오프라인에서 로그아웃한 뒤 다시 열면 잠겨 있음'), locked(p)); c.close()
        # 만료
        seed={A['cfg']:good,STORE:session(left=-10)}
        c=dev(ls=seed); p=page(c,app); ok(T('만료된 토큰은 자동 연장 후 열림'), opened(p,A) and '"r1"' not in p.evaluate(f"localStorage.getItem('{STORE}')")); c.close()
        ST['refresh']=False; c=dev(ls=seed); p=page(c,app); form(p); ok(T('연장이 거절되면 로그인 화면'), locked(p) and '만료' in p.locator('#lgMsg').inner_text(),p.locator('#lgMsg').inner_text()); c.close()
        # 오프라인 시작: 페이지는 저장본처럼 열리고 네트워크만 끊긴 상태
        off="Object.defineProperty(navigator,'onLine',{get:()=>!window.__off});window.__off=!sessionStorage.__on"
        c=dev(ls=seed,nolib=True); c.add_init_script(off); c.route('**/*jsdelivr*/**',lambda r:r.abort()); p=page(c,app); ok(T('전에 로그인한 기기는 오프라인에서도 이 기기 기록으로 열림'), opened(p,A)); LOG.clear()
        p.evaluate("(()=>{sessionStorage.__on=1;window.__off=false;})()"); c2=c; lib(c2,API); p.reload(); form(p); ok(T('다시 연결됐을 때 세션이 거절되면 잠금'), locked(p)); c.close()
        c=dev(ls={A['cfg']:good},nolib=True); c.add_init_script(off); p=page(c,app); p.wait_for_selector('#lgRetry:visible'); ok(T('로그인한 적 없는 기기는 오프라인에서 열리지 않음'), locked(p) and '오프라인' in p.locator('#lgMsg').inner_text()); c.close(); ST['refresh']=True
        c=dev(ls={A['cfg']:good},nolib=True); c.route('**/*jsdelivr*/**',lambda r:r.abort()); p=page(c,app); p.wait_for_selector('#lgRetry:visible'); ok(T('로그인 라이브러리를 못 받으면 다시 시도 버튼'), locked(p)); c.close()
        # 앱을 켜 둔 채 다시 연결
        c=dev(ls=seed); c.add_init_script("Object.defineProperty(navigator,'onLine',{get:()=>!!window.__on})"); p=page(c,app); ok(T('오프라인으로 열린 동안 서버 요청 없음'), opened(p,A) and p.evaluate("__req.length")==0,p.evaluate("__req"))
        ST['refresh']=False; p.evaluate("()=>{window.__on=true;dispatchEvent(new Event('online'))}"); p.wait_for_selector('#lgRetry:visible, #lgForm:visible'); ok(T('켜 둔 채 연결되면 세션을 다시 확인하고, 거절되면 바로 잠금'), locked(p) and p.evaluate(f"localStorage.getItem('{STORE}')") is None); ST['refresh']=True; c.close()
        # 예전 방식 세션 정리
        c=dev(ls={A['cfg']:{'url':REAL,'key':KEY,'session':{'refresh':'OLDTOKEN','access':'x'}}}); p=page(c,app); form(p); ok(T('예전에 저장한 키는 그대로 쓰고 예전 토큰은 지움'), not p.locator('#lgKeyBox').is_visible() and 'OLDTOKEN' not in p.evaluate("JSON.stringify(localStorage)")); c.close()
        for w,h in ((320,568),(390,844),(1366,768)):
            c=dev(w,h); p=page(c,app); form(p); ok(T(f'{w}×{h}: 로그인 화면이 한 화면에 들어감'), p.evaluate("document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight"),p.evaluate("[document.documentElement.scrollHeight,innerHeight]")); (p.screenshot(path=f'{SHOT}/{app}-{w}.png') if SHOT and w>1000 else None); c.close()
    ok('실행 중 오류 없음', not errs,errs); br.close()
print(f'\n{len(R)}개 중 {sum(R)}개 통과'); sys.exit(not all(R))
