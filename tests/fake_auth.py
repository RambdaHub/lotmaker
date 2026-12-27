# supabase-js(2.x)의 auth 동작을 흉내 낸 대역. 실제 라이브러리·실제 Supabase에는 접속하지 않음
import json, time
REF='jxliemfbdzmpehuoyyjn'; STORE=f'sb-{REF}-auth-token'; REAL=f'https://{REF}.supabase.co'; KEY='sb_publishable_test'
LIB="""(()=>{ if(location.pathname.startsWith('/lotlog'))return;
 const real=%(real)s, to=%(to)s, F=window.fetch.bind(window), ST=%(store)s; window.__req=[];
 window.fetch=(u,o)=>{u=String(u);if(u.startsWith(real)){window.__req.push([(o&&o.method)||'GET',u.slice(real.length),new Headers(o&&o.headers).get('authorization')]);if(!to)return Promise.reject(new TypeError('Failed to fetch'));u=to+u.slice(real.length)}return F(u,o)};
 if(%(nolib)s)return;
 window.supabase={createClient(url,key,opt){
  const L=[],bc=new BroadcastChannel(ST),f=opt.global.fetch,emit=(e,s,own=true)=>{L.forEach(l=>l(e,s));if(own)bc.postMessage([e,s])}; bc.onmessage=m=>emit(m.data[0],m.data[1],false);
  const rd=()=>JSON.parse(localStorage.getItem(ST)||'null'), wr=s=>localStorage.setItem(ST,JSON.stringify(s)), rm=()=>{localStorage.removeItem(ST);emit('SIGNED_OUT',null)};
  const net=()=>Object.assign(Error('Failed to fetch'),{name:'AuthRetryableFetchError',status:0});
  const call=async(p,b,t)=>{let r;try{r=await f(url+'/auth/v1/'+p,{method:'POST',headers:{apikey:key,...(t?{Authorization:'Bearer '+t}:{})},body:JSON.stringify(b||{})})}catch{return {error:net()}} const j=r.status===204?{}:await r.json(); return r.ok?{j}:{error:Object.assign(Error(j.message||j.msg||'Invalid login credentials'),{name:'AuthApiError',status:r.status,code:j.error_code})}};
  const mk=j=>({access_token:j.access_token,refresh_token:j.refresh_token,expires_in:j.expires_in,expires_at:Math.floor(Date.now()/1000)+j.expires_in,user:j.user});
  const ref=async()=>{const s=rd();if(!s)return {data:{session:null},error:Error('Auth session missing!')};let x;for(let i=0;i<3;i++){x=await call('token?grant_type=refresh_token',{refresh_token:s.refresh_token});if(x.error?.name!=='AuthRetryableFetchError')break;await new Promise(r=>setTimeout(r,300))}
   if(x.error){if(x.error.name!=='AuthRetryableFetchError')rm();return {data:{session:null},error:x.error}}const n=mk(x.j);wr(n);emit('TOKEN_REFRESHED',n);return {data:{session:n},error:null}};
  const auth={onAuthStateChange(l){L.push(l);setTimeout(async()=>l('INITIAL_SESSION',(await auth.getSession()).data.session),0);return {data:{subscription:{unsubscribe(){}}}}},
   async getSession(){const s=rd();if(!s)return {data:{session:null},error:null};return s.expires_at*1000-Date.now()<90000?ref():{data:{session:s},error:null}}, refreshSession:ref,
   async signInWithPassword(b){const x=await call('token?grant_type=password',b);if(x.error)return {data:{session:null},error:x.error};const s=mk(x.j);wr(s);emit('SIGNED_IN',s);return {data:{session:s},error:null}},
   async signOut(o){window.__scope=o?.scope;const s=rd();if(s){const x=await call('logout?scope='+(o?.scope||'global'),{},s.access_token);if(x.error&&![401,403,404].includes(x.error.status))return {error:x.error}}rm();return {error:null}}};
  return {auth}}};
})();"""
def lib(cx,to='',nolib=False): cx.add_init_script(LIB%{'real':json.dumps(REAL),'to':json.dumps(to),'store':json.dumps(STORE),'nolib':'true' if nolib else 'false'}); return cx
def session(mail='a@shop.kr',left=3600): return {'access_token':'t1','refresh_token':'r1','expires_in':3600,'expires_at':int(time.time())+left,'user':{'email':mail}}
def signed(cx): # 이미 로그인한 기기
    lib(cx); cx.add_init_script("if(!location.pathname.startsWith('/lotlog')){localStorage.setItem(%s,%s);for(const k of ['lotmaker:supabase','lotprice:v1:lotlog'])localStorage.setItem(k,%s)}"%(json.dumps(STORE),json.dumps(json.dumps(session())),json.dumps(json.dumps({'url':REAL,'key':KEY})))); return cx
