-- Phase 3 Community Migration: Reddit-Style Forum Posts (Title, Flair, Long Body) & Nested Comment Trees

alter table public.war_room_posts
  add column if not exists title text,
  add column if not exists flair text not null default 'discussion';

alter table public.war_room_posts
  drop constraint if exists war_room_posts_body_check;

alter table public.war_room_posts
  add constraint war_room_posts_body_check
  check (char_length(trim(body)) between 3 and 3000);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'war_room_posts_title_len'
      and conrelid = 'public.war_room_posts'::regclass
  ) then
    alter table public.war_room_posts
      add constraint war_room_posts_title_len
      check (title is null or char_length(trim(title)) between 2 and 160);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'war_room_posts_flair_chk'
      and conrelid = 'public.war_room_posts'::regclass
  ) then
    alter table public.war_room_posts
      add constraint war_room_posts_flair_chk
      check (flair in ('discussion', 'analysis', 'scenario', 'survival', 'osint', 'question'));
  end if;
end $$;

update public.war_room_posts
set
  title = case
    when char_length(trim(body)) > 68 then left(trim(body), 65) || '...'
    else trim(body)
  end,
  flair = case
    when cited_signal_title is not null then 'osint'
    when attached_scenarios is not null then 'scenario'
    else 'analysis'
  end
where title is null;

drop policy if exists "war_room_posts_insert_public" on public.war_room_posts;
create policy "war_room_posts_insert_public"
  on public.war_room_posts for insert
  to anon, authenticated
  with check (
    seed_upvotes = 0
    and char_length(trim(author_handle)) between 2 and 24
    and char_length(author_tag) between 4 and 8
    and (title is null or char_length(trim(title)) between 2 and 160)
    and flair in ('discussion', 'analysis', 'scenario', 'survival', 'osint', 'question')
    and stance in ('chill', 'spicy', 'cooked')
    and theater in ('GLOBAL', 'ME-HORMUZ', 'EU-EAST', 'EA-STRAIT', 'KR-DMZ', 'CYBER-GRID')
    and char_length(trim(body)) between 3 and 3000
  );

alter table public.war_room_replies
  add column if not exists parent_reply_id bigint references public.war_room_replies(id) on delete cascade;

create index if not exists war_room_replies_parent_idx
  on public.war_room_replies (post_id, parent_reply_id);

alter table public.war_room_replies
  drop constraint if exists war_room_replies_body_check;

alter table public.war_room_replies
  add constraint war_room_replies_body_check
  check (char_length(trim(body)) between 2 and 1200);

drop policy if exists "war_room_replies_insert_public" on public.war_room_replies;
create policy "war_room_replies_insert_public"
  on public.war_room_replies for insert
  to anon, authenticated
  with check (
    char_length(trim(author_handle)) between 2 and 24
    and char_length(author_tag) between 4 and 8
    and stance in ('chill', 'spicy', 'cooked')
    and char_length(trim(body)) between 2 and 1200
  );

create table if not exists public.war_room_reply_upvotes (
  id bigint generated always as identity primary key,
  reply_id bigint not null references public.war_room_replies(id) on delete cascade,
  voter_key text not null check (char_length(voter_key) between 16 and 64),
  created_at timestamptz not null default now(),
  constraint war_room_reply_upvotes_unique unique (reply_id, voter_key)
);

create index if not exists war_room_reply_upvotes_reply_idx
  on public.war_room_reply_upvotes (reply_id);

alter table public.war_room_reply_upvotes enable row level security;

drop policy if exists "war_room_reply_upvotes_select_public" on public.war_room_reply_upvotes;
create policy "war_room_reply_upvotes_select_public"
  on public.war_room_reply_upvotes for select to anon, authenticated using (true);

drop policy if exists "war_room_reply_upvotes_insert_public" on public.war_room_reply_upvotes;
create policy "war_room_reply_upvotes_insert_public"
  on public.war_room_reply_upvotes for insert to anon, authenticated
  with check (char_length(voter_key) between 16 and 64);

drop view if exists public.war_room_feed;
create view public.war_room_feed
with (security_invoker = true) as
select
  p.id,
  p.title,
  p.flair,
  p.author_handle,
  p.author_tag,
  p.stance,
  p.theater,
  p.body,
  p.attached_score,
  p.attached_scenarios,
  p.linked_market_id,
  p.market_position,
  p.cited_signal_title,
  p.cited_signal_url,
  p.cited_signal_source,
  (p.seed_upvotes + (select count(*) from public.war_room_upvotes u where u.post_id = p.id))::int as upvotes,
  (select count(*) from public.war_room_replies r where r.post_id = p.id)::int as reply_count,
  p.created_at
from public.war_room_posts p;

drop view if exists public.war_room_replies_feed;
create view public.war_room_replies_feed
with (security_invoker = true) as
select
  r.id,
  r.post_id,
  r.parent_reply_id,
  r.author_handle,
  r.author_tag,
  r.stance,
  r.body,
  (select count(*) from public.war_room_reply_upvotes ru where ru.reply_id = r.id)::int as upvotes,
  r.created_at
from public.war_room_replies r;

grant select on public.war_room_feed, public.war_room_replies_feed to anon, authenticated;
grant select, insert on public.war_room_reply_upvotes to anon, authenticated;

do $$
begin
  alter publication supabase_realtime add table public.war_room_reply_upvotes;
exception when duplicate_object then null;
end $$;

-- Seed 4 authentic Reddit-style WW3 forum threads + nested replies (idempotent)
do $$
declare
  v_question_post_id bigint;
  v_root_reply_id bigint;
begin
  if not exists (select 1 from public.war_room_posts where flair = 'question') then
    insert into public.war_room_posts (
      title, flair, author_handle, author_tag, stance, theater, body, seed_upvotes
    ) values
    (
      '개인적으로 생각하는 3차 대전 발발의 진짜 시발점 시나리오',
      'scenario',
      'SeoulHawk',
      'a4f2',
      'spicy',
      'GLOBAL',
      '뉴스에서 "내일 전쟁 난다"는 식의 호들갑보다 실제 위험한 패턴은 1) 호르무즈 유조선 피격 + 2) 대만 해협 검문 봉쇄 + 3) 나토 국경 방공 오인 교전이 2주 안에 동시다발로 겹치는 복합 마비 시나리오라고 봅니다. 단일 사건은 외교 핫라인으로 막아도, 3곳에 동시에 불이 붙으면 미군 항모 전단 배치 여력이 분산되면서 오판 확률이 급상승합니다. 여러분은 어느 전선이 가장 먼저 선을 넘을 거라고 보시나요?',
      14
    ),
    (
      'Why ~41% on the new 0-100% Outbreak Scale feels way more honest than cable news panic',
      'discussion',
      'OSINT-Watch',
      '7c91',
      'spicy',
      'GLOBAL',
      'Constant regional proxy fires in Eastern Europe and the Middle East should NOT read 75-80% toward WW3. Having ~60 points of headroom before 100% War Declaration makes it immediately clear where the red line actually lies: direct great-power kinetic engagement or Article 5 invocation. Curious where everyone thinks our true baseline sits in late 2026.',
      19
    ),
    (
      '현실적으로 지금(2단계 41%) 아파트 거주자가 사재기 대신 챙겨둘 3가지',
      'survival',
      'PrepperKR',
      '3e81',
      'chill',
      'KR-DMZ',
      '지금 당장 전투식량 박스째 쌓아둘 단계는 전혀 아닙니다. 다만 사이버·인프라 정전 대비용 20,000mAh 보조배터리, 단수 대비 개인 정수 필터 빨대, 그리고 비상시 쓸 소액 현금 10만 원 정도만 서랍에 두면 심리적으로 훨씬 든든하더군요. 다들 집에 기본 안전망은 어디까지 준비해 두셨나요?',
      11
    );

    insert into public.war_room_posts (
      title, flair, author_handle, author_tag, stance, theater, body, seed_upvotes
    ) values (
      'Which single flashpoint in 2026-2027 carries the highest risk of direct superpower contact?',
      'question',
      'NordicTrack',
      'b108',
      'spicy',
      'EU-EAST',
      'Looking strictly at probability of uniformed forces from two nuclear powers colliding directly (not proxies): do you put your highest weight on the Baltic / NATO air flank, Strait of Hormuz escort incidents, or Taiwan Strait quarantine enforcement? Drop your reasoning below.',
      16
    ) returning id into v_question_post_id;

    insert into public.war_room_replies (
      post_id, parent_reply_id, author_handle, author_tag, stance, body
    ) values (
      v_question_post_id,
      null,
      'BalticRadar',
      '9d14',
      'spicy',
      'EU-EAST airspace and GPS jamming incidents sit closest to accidental direct contact because NATO AWACS and Russian interceptors operate minutes apart with degraded transponder links.'
    ) returning id into v_root_reply_id;

    insert into public.war_room_replies (
      post_id, parent_reply_id, author_handle, author_tag, stance, body
    ) values (
      v_question_post_id,
      v_root_reply_id,
      'StraitAnalyst',
      '55c0',
      'spicy',
      'Agreed on miscalculation speed in Europe, though Hormuz naval escorts carry immediate global oil shock multiplier that forces political leaders to escalate publicly faster.'
    );

    insert into public.war_room_replies (
      post_id, parent_reply_id, author_handle, author_tag, stance, body
    ) values (
      v_question_post_id,
      null,
      'NothingHappens',
      '12ef',
      'chill',
      'Taiwan Strait quarantine moves markets hardest, yet both Washington and Beijing still keep deliberate ambiguity buffers. Until commercial insurers halt hulls there, odds stay contained.'
    );
  end if;
end $$;
