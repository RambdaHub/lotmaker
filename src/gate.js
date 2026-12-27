/* ════ 로그인 게이트 (Supabase Auth) ════
   랏로그와 같은 방식: 로그인이 확인되기 전에는 화면을 그리지도, 이 기기의 기록을 읽지도 않음.
   - 세션은 supabase-js 기본 위치(localStorage의 sb-…-auth-token)에 저장. 같은 주소의 랏로그·랏메이커·랏프라이스가 함께 씀
   - 앱은 Gate.start({ cfg, open }) 한 번만 부르고, 서버 요청에 쓸 토큰은 Gate.token()으로만 받음. 로그인 없이 나가는 요청은 없음 */
const Gate = (() => {
  const URL0 = 'https://jxliemfbdzmpehuoyyjn.supabase.co';
  const KEY0 = ''; // 비워 두면 기기마다 처음 한 번 입력. 랏로그의 publishable(anon) 키를 넣으면 입력칸이 나오지 않음. service_role 키는 절대 넣지 말 것
  const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/dist/umd/supabase.js', LIB_SRI = 'sha256-TsO36HseQcOxHmL/OloGa7jzXMGKnwbql+A+1YlSt4I='; // 랏로그와 같은 버전
  const STORE = 'sb-jxliemfbdzmpehuoyyjn-auth-token', CFGS = ['lotmaker:supabase', 'lotprice:v1:lotlog'], WAIT = 8000;
  const ENDED = '로그아웃됐거나 로그인이 만료됐어요. 다시 로그인해 주세요. 저장된 기록은 이 기기에 남아 있어요.';
  const el = id => document.getElementById(id), err = (kind, m) => Object.assign(Error(m), { kind }), later = ms => new Promise(ok => setTimeout(ok, ms));
  const get = k => { try { const o = JSON.parse(localStorage.getItem(k)); return o && typeof o === 'object' ? o : null; } catch { return null; } };
  const stored = () => { const s = get(STORE); return s?.access_token && s.refresh_token ? s : null; };
  const isNet = e => !!e && (navigator.onLine === false || e.kind === 'net' || e.name === 'AuthRetryableFetchError' || e.status === 0 || e.status >= 500 || /fetch|network|load failed|abort|timed? ?out/i.test(e.message || ''));
  const isKey = e => /api key/i.test(e?.message || '');
  const secret = k => { if (/^sb_secret_/.test(k)) return true; try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'service_role'; } catch { return false; } };
  let opt, key = '', sb = null, lib = null, sess = null, opened = false, sure = false, leaving = false;

  const note = v => { try { if (v !== undefined) return sessionStorage.setItem(opt.cfg + ':note', v); const x = sessionStorage.getItem(opt.cfg + ':note'); sessionStorage.removeItem(opt.cfg + ':note'); return x; } catch { return null; } };
  const savedKey = () => { for (const k of [opt.cfg, ...CFGS]) { const o = get(k); if (typeof o?.key === 'string' && o.key && !secret(o.key) && (!o.url || o.url.replace(/\/+$/, '') === URL0)) return o.key; } return ''; };
  const saveKey = () => { try { localStorage.setItem(opt.cfg, JSON.stringify({ url: URL0, key })); } catch {} };
  function slowFetch(u, o = {}) { const c = new AbortController(), t = setTimeout(() => c.abort(), 25000); o.signal?.addEventListener('abort', () => c.abort()); return fetch(u, { ...o, signal: c.signal }).finally(() => clearTimeout(t)); }

  async function connect(k = key) {
    if (!window.supabase) await (lib ||= new Promise((ok, no) => { const t = Object.assign(document.createElement('script'), { src: LIB, integrity: LIB_SRI, crossOrigin: 'anonymous', onload: ok, onerror: () => { t.remove(); lib = null; no(err('net', '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.')); } }); document.head.append(t); }));
    if (sb && k === key) return sb;
    const c = window.supabase.createClient(URL0, k, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }, global: { fetch: slowFetch } }); sb = c; key = k;
    // 콜백 안에서 바로 auth 함수를 부르면 멈출 수 있어 한 박자 뒤에 처리
    c.auth.onAuthStateChange((ev, s) => setTimeout(() => { if (c !== sb || leaving) return; if (ev === 'SIGNED_OUT') { if (opened) lock(ENDED); } else if (s) enter(s, true); }));
    return c;
  }
  function enter(s, ok) {
    if (leaving) return; sess = s; sure ||= ok; if (opened) return; opened = true;
    el('lgPw').value = ''; document.body.classList.remove('locked'); opt.open();
  }
  // 새로고침해서 메모리에 있던 기록·세션·열린 창을 한 번에 비움. 다시 열리면 로그인 화면부터 시작
  function lock(msg) { if (leaving) return; leaving = true; sess = null; note(msg); document.body.classList.add('locked'); location.reload(); }
  function forget() { try { localStorage.removeItem(STORE); } catch {} }

  function ask(msg) { el('lgMsg').textContent = msg || note() || '랏로그와 같은 계정으로 로그인해 주세요.'; el('lgForm').hidden = false; el('lgRetry').hidden = true; el('lgKeyBox').hidden = !!key; }
  function fail(msg, retry = true) { el('lgMsg').textContent = msg; el('lgForm').hidden = true; el('lgRetry').hidden = !retry; }
  /* 전에 로그인한 기기가 오프라인일 때만: 저장된 세션으로 이 기기 기록만 열고, 연결되는 대로 다시 확인해 거절되면 잠금 */
  async function verify() {
    if (!opened || sure || leaving || navigator.onLine === false) return;
    try { const { data, error } = await (await connect()).auth.getSession(); if (data?.session) enter(data.session, true); else if (!isNet(error)) lock(ENDED); } catch {}
  }
  async function boot() {
    fail('불러오는 중…', false);
    if (window.claude?.use) return fail('claude.ai 안에서 연 화면에서는 로그인할 수 없어요. GitHub Pages에 올린 앱에서 이용해 주세요.', false);
    const old = stored(); key ||= KEY0 || savedKey(); if (!key) return ask();
    if (navigator.onLine === false) return old ? enter(old, false) : fail('오프라인이에요. 처음 로그인할 때는 인터넷 연결이 필요해요.');
    const got = connect().then(c => c.auth.getSession()); let r; try { r = await Promise.race([got, later(WAIT)]); } catch (e) { r = { error: e }; }
    if (opened || leaving) return; if (r?.data?.session) return enter(r.data.session, true);
    if (!r || isNet(r.error)) { if (!old) return fail('로그인 화면을 준비하지 못했어요. 인터넷 연결을 확인해 주세요.'); enter(old, false); got.then(verify, () => {}); return; }
    ask(old ? ENDED : '');
  }
  async function submit(e) {
    e.preventDefault(); const b = el('lgGo'), E = el('lgErr'), say = m => { E.textContent = m; E.hidden = !m; }; if (b.disabled) return; say('');
    const mail = el('lgMail').value.trim(), pw = el('lgPw').value, k = el('lgKeyBox').hidden ? key : el('lgKey').value.trim();
    if (!mail || !pw) return say('이메일과 비밀번호를 입력해 주세요.'); if (!k) return say('연결 키를 입력해 주세요.');
    if (secret(k)) { el('lgKey').value = ''; return say('이 키는 비밀 키(service_role)라 쓸 수 없어요. Publishable 또는 anon 키를 넣어 주세요.'); }
    if (!/^[\x21-\x7e]+$/.test(k)) return say('연결 키에 띄어쓰기나 다른 글자가 섞여 있어요. 다시 복사해 주세요.');
    b.disabled = true; b.textContent = '로그인하는 중…'; let r; try { r = await (await connect(k)).auth.signInWithPassword({ email: mail, password: pw }); } catch (x) { r = { error: x }; }
    b.disabled = false; b.textContent = '로그인'; const x = r.error; if (!x && r.data?.session) { saveKey(); return enter(r.data.session, true); }
    if (isKey(x)) { el('lgKeyBox').hidden = false; el('lgKey').value = k; return say('연결 키가 맞지 않아요. 랏로그와 같은 Publishable(anon) 키인지 확인해 주세요.'); }
    say(x?.code === 'invalid_credentials' || /invalid login/i.test(x?.message) ? '이메일 또는 비밀번호가 맞지 않아요.' : x?.code === 'email_not_confirmed' ? '아직 확인되지 않은 계정이에요. 관리자에게 문의해 주세요.' : x?.code === 'user_banned' ? '사용이 중지된 계정이에요.' : x?.status === 429 ? '시도가 너무 많았어요. 잠시 뒤 다시 해 주세요.' : isNet(x) ? '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.' : '로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요.'); el('lgPw').select();
  }
  return {
    url: URL0, get key() { return key; }, get email() { return sess?.user?.email || ''; }, get on() { return opened && !leaving; },
    start(o) {
      opt = o; const c = get(opt.cfg); if (c && 'session' in c) try { localStorage.setItem(opt.cfg, JSON.stringify({ url: c.url, key: c.key })); } catch {} // 예전 방식으로 저장한 토큰 정리
      el('lgForm').onsubmit = submit; el('lgRetry').onclick = boot; addEventListener('online', verify); document.addEventListener('visibilitychange', () => { if (!document.hidden) verify(); });
      addEventListener('storage', e => { if (e.key === STORE && !e.newValue && opened) lock(ENDED); }); addEventListener('pageshow', e => { if (e.persisted && opened && !stored()) lock(ENDED); });
      boot();
    },
    // 유효한 토큰만 돌려줌. 만료됐으면 연장하고, 연장이 거절되면 로그인 화면으로 돌아감
    async token(force) {
      if (!opened || leaving) throw err('login', '로그인이 필요해요.'); if (navigator.onLine === false) throw err('net', '오프라인이에요. 이 기기에 저장된 기록은 그대로 쓸 수 있어요.');
      const c = await connect(), { data, error } = force ? await c.auth.refreshSession() : await c.auth.getSession();
      if (data?.session) { enter(data.session, true); return data.session.access_token; }
      if (isKey(error)) throw err('key', '연결 키가 맞지 않아요. 로그아웃한 뒤 키를 다시 입력해 주세요.'); if (isNet(error)) throw err('net', '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.');
      forget(); lock(ENDED); throw err('login', ENDED);
    },
    expired() { forget(); lock(ENDED); },
    // 이 기기만 로그아웃(랏로그와 같은 scope: 'local'). 오프라인이라 서버에 알리지 못해도 저장된 세션은 지움
    async out() {
      if (leaving) return; leaving = true; fail('로그아웃하는 중…', false); document.body.classList.add('locked');
      try { if (navigator.onLine !== false) await Promise.race([connect().then(c => c.auth.signOut({ scope: 'local' })), later(5000)]); } catch {}
      forget(); sess = null; note('로그아웃했어요. 저장된 기록은 이 기기에 남아 있어요.'); location.reload();
    }
  };
})();
