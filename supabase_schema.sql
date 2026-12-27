-- LotMaker · 랏메이커 동기화용 테이블
-- Supabase 대시보드 → SQL Editor에 전체를 붙여 넣고 Run을 한 번 누르세요. 여러 번 실행해도 됩니다.
-- 이름이 lotmaker 로 시작하는 것만 만듭니다. 랏로그의 lotlog_orders 테이블과 thumbnails 버킷은 바꾸지 않습니다.
-- 로그인한 계정끼리 같은 기록을 함께 씁니다(랏로그와 같은 방식). 로그인하지 않은 요청과 익명 로그인은 막습니다.

begin;

create table if not exists public.lotmaker_materials (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.lotmaker_recipes   (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.lotmaker_runs      (id text primary key, data jsonb not null, updated_at timestamptz not null default now()); -- 검수 기록(insp) 포함
create table if not exists public.lotmaker_losses    (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.lotmaker_goods     (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.lotmaker_ledger    (id text primary key, data jsonb not null, updated_at timestamptz not null default now());
create table if not exists public.lotmaker_settings  (id text primary key, data jsonb not null, updated_at timestamptz not null default now());

do $$
declare t text;
begin
  foreach t in array array['materials','recipes','runs','losses','goods','ledger','settings'] loop
    execute format('alter table public.%I enable row level security', 'lotmaker_' || t);
    execute format('revoke all on public.%I from anon, authenticated', 'lotmaker_' || t);
    execute format('grant select, insert, update on public.%I to authenticated', 'lotmaker_' || t); -- 삭제 권한은 주지 않음
    execute format('drop policy if exists "lotmaker select" on public.%I', 'lotmaker_' || t);
    execute format('drop policy if exists "lotmaker insert" on public.%I', 'lotmaker_' || t);
    execute format('drop policy if exists "lotmaker update" on public.%I', 'lotmaker_' || t);
    execute format('create policy "lotmaker select" on public.%I for select to authenticated using ((select (auth.jwt() ->> ''is_anonymous'')::boolean) is not true)', 'lotmaker_' || t);
    execute format('create policy "lotmaker insert" on public.%I for insert to authenticated with check ((select (auth.jwt() ->> ''is_anonymous'')::boolean) is not true)', 'lotmaker_' || t);
    execute format('create policy "lotmaker update" on public.%I for update to authenticated using ((select (auth.jwt() ->> ''is_anonymous'')::boolean) is not true) with check ((select (auth.jwt() ->> ''is_anonymous'')::boolean) is not true)', 'lotmaker_' || t);
  end loop;
end $$;

-- 내려받기: 모든 테이블을 같은 시점의 내용으로 한 번에 읽음
create or replace function public.lotmaker_pull() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'materials', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.lotmaker_materials x),
    'recipes',   (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.lotmaker_recipes x),
    'runs',      (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.lotmaker_runs x),
    'losses',    (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.lotmaker_losses x),
    'goods',     (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.lotmaker_goods x),
    'ledger',    (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.lotmaker_ledger x),
    'settings',  (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.lotmaker_settings x));
$$;

-- 올리기: changes = [{ "t": 테이블, "id": …, "data": …, "seen": 마지막으로 본 updated_at 또는 null }]
-- 하나라도 그사이 바뀌었으면 아무것도 저장하지 않고 충돌 목록만 돌려줌. 제작 건과 재고 기록이 따로 저장되는 일을 막음
create or replace function public.lotmaker_push(changes jsonb) returns jsonb
language plpgsql volatile security invoker set search_path = '' as $$
declare
  c jsonb; cur timestamptz; stamp timestamptz; clash jsonb := '[]'::jsonb;
  ok constant text[] := array['materials','recipes','runs','losses','goods','ledger','settings'];
begin
  if jsonb_typeof(changes) is distinct from 'array' then raise exception 'changes must be an array'; end if;
  perform pg_advisory_xact_lock(7205418803221); -- 두 기기가 동시에 올리면 차례로 처리
  stamp := clock_timestamp();
  for c in select value from jsonb_array_elements(changes) loop
    if not (c ->> 't' = any (ok)) or coalesce(c ->> 'id', '') = '' or jsonb_typeof(c -> 'data') is distinct from 'object' then raise exception 'bad change'; end if;
    cur := null;
    execute format('select updated_at from public.%I where id = $1', 'lotmaker_' || (c ->> 't')) into cur using c ->> 'id';
    if cur is distinct from (c ->> 'seen')::timestamptz then clash := clash || jsonb_build_object('t', c ->> 't', 'id', c ->> 'id'); end if;
  end loop;
  if jsonb_array_length(clash) > 0 then return jsonb_build_object('ok', false, 'conflicts', clash); end if;
  for c in select value from jsonb_array_elements(changes) loop
    execute format('insert into public.%I (id, data, updated_at) values ($1, $2, $3) on conflict (id) do update set data = excluded.data, updated_at = excluded.updated_at', 'lotmaker_' || (c ->> 't')) using c ->> 'id', c -> 'data', stamp;
  end loop;
  return jsonb_build_object('ok', true, 'at', stamp);
end $$;

revoke all on function public.lotmaker_pull() from public, anon;
revoke all on function public.lotmaker_push(jsonb) from public, anon;
grant execute on function public.lotmaker_pull() to authenticated;
grant execute on function public.lotmaker_push(jsonb) to authenticated;

-- 사진: 비공개 버킷. 올린 사진은 바꾸거나 지우지 않으므로 읽기와 추가만 허용
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lotmaker-photos', 'lotmaker-photos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists "lotmaker photos select" on storage.objects;
drop policy if exists "lotmaker photos insert" on storage.objects;
create policy "lotmaker photos select" on storage.objects for select to authenticated using (bucket_id = 'lotmaker-photos' and (select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);
create policy "lotmaker photos insert" on storage.objects for insert to authenticated with check (bucket_id = 'lotmaker-photos' and (select (auth.jwt() ->> 'is_anonymous')::boolean) is not true);

commit;

notify pgrst, 'reload schema';
