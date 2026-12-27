# 실행: python3 tests/test_pwa.py — 크로미움의 설치 조건 검사(DevTools Manifest 화면과 같은 기준)를 그대로 부름
import http.server, json, os, pathlib, sys, tempfile, threading
from playwright.sync_api import sync_playwright
sys.path.insert(0,str(pathlib.Path(__file__).parent)); from fake_auth import signed
ROOT=pathlib.Path(__file__).resolve().parent.parent; LOTS=pathlib.Path(os.environ.get('LOTS','/home/claude/rambdahub')); R=[]; GOT=[]
def ok(n,c,x=''): R.append(bool(c)); print(('통과 ' if c else '실패 ')+n+('' if c else f'  → {x}'),flush=True)
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(s,p):
        p=p.split('?')[0]
        for k,d in (('/lotmaker',ROOT),('/lotlog',LOTS/'lotlog'),('/lotprice',LOTS/'lotprice')):
            if p.startswith(k+'/'): return str(d/(p[len(k)+1:] or 'index.html'))
        return '/nonexistent'
    def send_response(s,c,*a): GOT.append((c,s.path)); super().send_response(c,*a)
    def log_message(*a): pass
H.extensions_map={**H.extensions_map,'.webmanifest':'application/manifest+json'}
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=srv.serve_forever,daemon=True).start(); B=f'http://localhost:{srv.server_port}'
with sync_playwright() as pw:
    cx=pw.chromium.launch_persistent_context(tempfile.mkdtemp(),viewport={'width':1366,'height':860},locale='ko-KR'); signed(cx); ids={}
    for a in ('lotmaker','lotlog','lotprice'):
        if a!='lotmaker' and not (LOTS/a/'index.html').exists(): continue
        p=cx.new_page(); p.goto(f'{B}/{a}/'); p.wait_for_timeout(1500); c=cx.new_cdp_session(p); ids[a]=c.send('Page.getAppManifest').get('manifest',{}).get('id')
        if a!='lotmaker': p.close(); continue
        m=c.send('Page.getAppManifest'); ok('manifest를 오류 없이 읽음', m['url'] and not m['errors'],m['errors']); j=json.loads(m['data']); ok('name·short_name·standalone·start_url·scope', j['name'] and j['short_name'] and j['display']=='standalone' and j['start_url']=='./' and j['scope']=='./')
        for i in j['icons']:
            w,h,t=p.evaluate("async u=>{const r=await fetch(u),b=await createImageBitmap(await r.blob());return [b.width,b.height,r.headers.get('content-type')]}",i['src']); ok(f"아이콘 {i['sizes']} 실제 크기와 형식", f'{w}x{h}'==i['sizes'] and t=='image/png' and i['purpose']=='any maskable',(w,h,t))
        e=c.send('Page.getInstallabilityErrors')['installabilityErrors']; ok('크로미움 설치 조건 오류 0개 (Installable)', e==[],e)
        s=p.evaluate("async()=>{const r=await Promise.race([navigator.serviceWorker.ready,new Promise(x=>setTimeout(x,4000,null))]);return r&&[r.active.state,new URL(r.scope).pathname,new URL(r.active.scriptURL).pathname]}"); ok('서비스 워커가 올바른 경로로 활성화됨', s and s[0] in('activated','activating') and s[1:]==['/lotmaker/','/lotmaker/sw.js'],s)
        p.reload(); p.wait_for_selector('body[data-ready]'); cx.set_offline(True); p.reload(); p.wait_for_timeout(700); ok('오프라인에서도 앱이 열림', p.locator('body[data-ready]').count()==1); cx.set_offline(False); p.close()
    print('앱 id:',{k:(v or '').replace(B,'') for k,v in ids.items()}); ok('다른 앱과 앱 id가 겹치지 않음', len(set(ids.values()))==len(ids),ids); bad=[g for g in GOT if g[0]>=400 and '/lotmaker/' in g[1]]; ok('없는 파일 요청 없음', not bad,bad); cx.close()
print(f'\n{len(R)}개 중 {sum(R)}개 통과'); sys.exit(not all(R))
