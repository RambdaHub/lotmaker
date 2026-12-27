# Supabase와 같은 역할·RLS를 가진 로컬 PostgreSQL 위에서 앱이 쓰는 API만 흉내 냄 (실제 서버에는 접속하지 않음)
import http.server, json, os, pathlib, re, subprocess, tempfile, threading, urllib.parse
BIN='/usr/lib/postgresql/16/bin/'; ROOT=pathlib.Path(__file__).resolve().parent.parent
class DB:
    def __init__(s):
        s.d=tempfile.mkdtemp(prefix='lmpg'); s.pre=[]
        if os.getuid()==0: subprocess.run(['chown','postgres',s.d],check=True); s.pre=['runuser','-u','postgres','--']
        s.run(BIN+'initdb','-D',s.d+'/db','-U','postgres','-A','trust','-E','UTF8','--locale=C.UTF-8'); s.run(BIN+'pg_ctl','-D',s.d+'/db','-o',f"-k {s.d} -c listen_addresses='' -c timezone=UTC -c fsync=off",'-l',s.d+'/log','-w','start')
        s.sql("""create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; create schema auth; create schema storage; grant usage on schema auth, storage, public to anon, authenticated;
        create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
        create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); create table storage.objects(bucket_id text,name text,primary key(bucket_id,name)); alter table storage.objects enable row level security; grant all on storage.objects to anon, authenticated;
        alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
        create table public.lotlog_orders(id text primary key,data jsonb not null,updated_at timestamptz default now()); alter table public.lotlog_orders enable row level security; create policy p on public.lotlog_orders for all to authenticated using(true) with check(true);""")
    def run(s,*a): subprocess.run(s.pre+list(a),check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,cwd='/')
    def sql(s,q,role=None,claims=None):
        if role: q="begin;\nset local role %s;\nselect set_config('request.jwt.claims',$c$%s$c$,true) \\g /dev/null\n%s;\ncommit;"%(role,json.dumps(claims or {}),q)
        r=subprocess.run(s.pre+[BIN+'psql','-h',s.d,'-U','postgres','-qAtX','-v','ON_ERROR_STOP=1','-f','-'],input=q,text=True,capture_output=True,cwd='/')
        if r.returncode: raise RuntimeError(r.stderr)
        return r.stdout.strip()
    def schema(s): s.sql((ROOT/'supabase_schema.sql').read_text())
    def stop(s): s.run(BIN+'pg_ctl','-D',s.d+'/db','-m','immediate','stop')
KEY='sb_publishable_test'; q=lambda v:"$q$"+v+"$q$"
class Fake:
    def __init__(f,db):
        f.db=db; f.log=[]; f.files={}; f.valid={'t1'}; f.refresh_ok=True; f.n=1
        class H(http.server.BaseHTTPRequestHandler):
            def log_message(*a): pass
            def out(s,c,b,t='application/json'):
                b=b if isinstance(b,bytes) else (b if isinstance(b,str) else json.dumps(b)).encode(); s.send_response(c)
                for k,v in (('Access-Control-Allow-Origin','*'),('Access-Control-Allow-Headers','*, authorization, apikey, content-type'),('Access-Control-Allow-Methods','*'),('Content-Type',t),('Content-Length',str(len(b)))): s.send_header(k,v)
                s.end_headers(); s.wfile.write(b)
            def do_OPTIONS(s): s.out(200,'')
            def go(s):
                m=s.command; u=urllib.parse.urlparse(s.path); a=dict(urllib.parse.parse_qsl(u.query)); body=s.rfile.read(int(s.headers.get('Content-Length') or 0)); f.log.append((m,s.path)); p=u.path
                if s.headers.get('apikey')!=KEY: return s.out(401,{'message':'Invalid API key'})
                if p=='/auth/v1/token':
                    j=json.loads(body)
                    if a['grant_type']=='password' and (j['email'],j['password'])!=('a@shop.kr','pw1234'): return s.out(400,{'error_code':'invalid_credentials'})
                    if a['grant_type']=='refresh_token' and not f.refresh_ok: return s.out(400,{'error_code':'refresh_token_not_found'})
                    f.n+=1; t=f't{f.n}'; f.valid.add(t); return s.out(200,{'access_token':t,'refresh_token':'r'+t,'expires_in':3600,'user':{'email':'a@shop.kr'}})
                if p=='/auth/v1/logout': return s.out(204,'')
                tok=(s.headers.get('Authorization') or '')[7:]
                if tok not in f.valid: return s.out(401,{'message':'JWT expired'})
                run=lambda x:f.db.sql(x,'authenticated',{'role':'authenticated'})
                try:
                    if p.startswith('/rest/v1/rpc/'):
                        fn=p[13:]; return s.out(200,run(f"select public.{fn}({q(json.dumps(json.loads(body)['changes'],ensure_ascii=False))+'::jsonb' if fn=='lotmaker_push' else ''})"))
                    if p.startswith('/rest/v1/') and m=='GET':
                        w=f" where id > {q(a['id'][3:])}" if a.get('id','').startswith('gt.') else ''; return s.out(200,run(f"select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select {a['select']} from public.{p[9:]}{w} order by id limit {a['limit']}) x"))
                    if p.startswith('/storage/v1/object/lotmaker-photos/') and m=='POST':
                        n=p.split('lotmaker-photos/')[1]
                        if n in f.files: return s.out(400,{'statusCode':'409','error':'Duplicate','message':'The resource already exists'})
                        run(f"insert into storage.objects values('lotmaker-photos',{q(n)})"); f.files[n]=body; return s.out(200,{})
                    if p.startswith('/storage/v1/object/authenticated/'):
                        b=f.files.get(p.split('/',6)[6]); return s.out(200,b,'image/jpeg') if b else s.out(400,{'message':'Object not found'})
                except RuntimeError as e:
                    x=str(e); return s.out(404 if 'does not exist' in x else 403 if 'permission denied' in x or 'row-level' in x else 400,{'message':x})
                s.out(405,{'message':'no'})
            do_GET=do_POST=do_PATCH=do_PUT=do_DELETE=go
        f.s=http.server.ThreadingHTTPServer(('127.0.0.1',0),H); threading.Thread(target=f.s.serve_forever,daemon=True).start(); f.url=f'http://127.0.0.1:{f.s.server_port}'
