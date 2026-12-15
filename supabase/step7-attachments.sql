-- ==========================================================
-- RF-01 / STEP 7-A — Research logs 첨부 (글 로그 · 메모)
-- Supabase → SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 안전함.
-- 기존 posts 표와 글은 건드리지 않음.
--
-- 구조
--   public.attachments        첨부 본문 (주인만 직접 읽기·쓰기)
--   private.attachment_lock   첨부마다의 비밀번호 해시 (API로 못 읽음)
--   attachment_stubs(code)    방문자용 목록: 본문 없이 제목·잠금·힌트만
--   open_attachment(id, pass, code)  첨부 열기 (잠긴 첨부는 그 첨부의 비밀번호만 통함)
--   set_attachment_lock(id, pass)    주인만: 비밀번호 설정 / null이면 잠금 해제
--
-- 규칙
--   - 첨부의 비밀번호는 첨부마다 다름. 사이트 공통 열람 코드로는 열리지 않음
--   - 기록(logs 글)이 classified면, 그 기록의 첨부는 공통 열람 코드가 있어야 목록에 보임
--   - 주인(로그인)은 비밀번호 없이 모두 열림
-- ==========================================================
begin;

-- 1) 첨부 표
create table if not exists public.attachments (
  id           bigint generated always as identity primary key,
  log_id       bigint not null references public.posts (id) on delete cascade,
  kind         text not null check (kind in ('note', 'memo')),   -- note = 글 로그, memo = 메모
  title        text not null default '',
  body         text not null default '',                          -- HTML
  images       text[] not null default '{}',
  subjects     text[] not null default '{}'
               check (subjects <@ array['yeon', 'evie']::text[]),
  sort         int not null default 0,                            -- 같은 기록 안에서의 순서
  title_hidden boolean not null default false,                    -- 목록에서 제목을 검은 줄로
  hint         text not null default '',                          -- 비밀번호 힌트 (비우면 안 보임)
  locked       boolean not null default false,                    -- set_attachment_lock이 맞춰 줌
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists attachments_log_idx on public.attachments (log_id, kind, sort, id);

drop trigger if exists attachments_touch_updated_at on public.attachments;
create trigger attachments_touch_updated_at
  before update on public.attachments
  for each row execute function public.touch_updated_at();

-- 방문자는 표를 직접 못 읽음 (본문은 open_attachment로만)
alter table public.attachments enable row level security;
revoke all on public.attachments from anon;
grant select, insert, update, delete on public.attachments to authenticated;

drop policy if exists "attachments_owner_all" on public.attachments;
create policy "attachments_owner_all"
  on public.attachments for all to authenticated
  using ((select public.is_owner()))
  with check ((select public.is_owner()));

-- 첨부는 logs 글에만 붙음
create or replace function public.attachments_check_parent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.posts p where p.id = new.log_id and p.section = 'logs') then
    raise exception 'attachments can only belong to a logs entry';
  end if;
  return new;
end $$;
drop trigger if exists attachments_parent_is_log on public.attachments;
create trigger attachments_parent_is_log
  before insert or update of log_id on public.attachments
  for each row execute function public.attachments_check_parent();

-- 2) 비밀번호 보관함
create schema if not exists private;
create table if not exists private.attachment_lock (
  attachment_id bigint primary key references public.attachments (id) on delete cascade,
  hash          text not null,
  updated_at    timestamptz not null default now()
);
revoke all on private.attachment_lock from public, anon, authenticated;

-- 공통 열람 코드가 맞는지 (틀려도 기다리지 않음: 목록용)
create or replace function private.common_code_ok(code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select extensions.crypt(code, a.hash) = a.hash from private.access_code a where a.id = 1),
    false
  ) and code is not null
$$;
revoke all on function private.common_code_ok(text) from public, anon, authenticated;

-- 3) 방문자용 목록 (본문 없음)
drop function if exists public.attachment_stubs(text);
create or replace function public.attachment_stubs(code text default null)
returns table (
  id bigint, log_id bigint, kind text, sort int,
  title text, title_hidden boolean, hint text, locked boolean,
  subjects text[], image_count int, created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner boolean := (select public.is_owner());
  -- 코드 확인은 한 번만 (bcrypt는 느려서 줄마다 하면 안 됨)
  wide boolean := owner or private.common_code_ok(code);
begin
  -- 틀린 코드엔 unlock_* 처럼 0.8초 대기 (대입 속도 늦추기)
  if code is not null and not wide then
    perform pg_sleep(0.8);
  end if;
  return query
    select a.id, a.log_id, a.kind, a.sort,
           case when a.title_hidden and not owner then ''::text else a.title end,
           a.title_hidden,
           case when a.locked then a.hint else ''::text end,
           a.locked,
           case when a.locked and not owner then '{}'::text[] else a.subjects end,
           case when a.locked and not owner then 0 else coalesce(array_length(a.images, 1), 0) end,
           a.created_at
    from public.attachments a
    join public.posts p on p.id = a.log_id
    where p.access = 'public' or wide
    order by a.log_id, a.kind, a.sort, a.id;
end $$;

-- 4) 첨부 열기
drop function if exists public.open_attachment(bigint, text, text);
create or replace function public.open_attachment(aid bigint, pass text default null, code text default null)
returns setof public.attachments
language plpgsql
security definer
set search_path = ''
as $$
declare
  a public.attachments;
  parent_access text;
  h text;
begin
  select * into a from public.attachments where id = aid;
  if a.id is null then
    raise exception 'NOT FOUND' using errcode = 'P0002';
  end if;

  if not (select public.is_owner()) then
    -- 기록이 classified면 공통 열람 코드가 먼저 필요
    select p.access into parent_access from public.posts p where p.id = a.log_id;
    if parent_access <> 'public' and not private.common_code_ok(code) then
      perform pg_sleep(0.8);
      raise exception 'ACCESS DENIED' using errcode = '28000';
    end if;
    -- 잠긴 첨부: 그 첨부의 비밀번호만 통함 (공통 코드는 안 통함)
    if a.locked then
      select l.hash into h from private.attachment_lock l where l.attachment_id = aid;
      if h is null or pass is null or extensions.crypt(pass, h) <> h then
        perform pg_sleep(0.8);
        raise exception 'ACCESS DENIED' using errcode = '28000';
      end if;
    end if;
  end if;

  return next a;
end $$;

-- 5) 주인만: 비밀번호 설정 / 해제
drop function if exists public.set_attachment_lock(bigint, text);
create or replace function public.set_attachment_lock(aid bigint, pass text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_owner()) then
    raise exception 'OWNER ONLY' using errcode = '42501';
  end if;
  if pass is null or length(pass) = 0 then
    delete from private.attachment_lock where attachment_id = aid;
    update public.attachments set locked = false where id = aid;
  else
    insert into private.attachment_lock (attachment_id, hash)
    values (aid, extensions.crypt(pass, extensions.gen_salt('bf')))
    on conflict (attachment_id) do update
      set hash = excluded.hash, updated_at = now();
    update public.attachments set locked = true where id = aid;
  end if;
end $$;

revoke all on function public.attachment_stubs(text) from public;
revoke all on function public.open_attachment(bigint, text, text) from public;
revoke all on function public.set_attachment_lock(bigint, text) from public;
grant execute on function public.attachment_stubs(text) to anon, authenticated;
grant execute on function public.open_attachment(bigint, text, text) to anon, authenticated;
grant execute on function public.set_attachment_lock(bigint, text) to authenticated;

commit;
