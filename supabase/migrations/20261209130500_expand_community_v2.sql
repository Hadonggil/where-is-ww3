-- Phase 2 Community Migration: Threaded Replies, Signal Citations, User Polls & Analyst Leaderboard

alter table public.prediction_markets
  add column if not exists is_community boolean not null default false,
  add column if not exists proposed_by text,
  add column if not exists proposer_tag text,
  add column if not exists proposer_key text,
  add column if not exists propose_day date default ((now() at time zone 'utc')::date);

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'prediction_markets_proposed_by_len'
      and conrelid = 'public.prediction_markets'::regclass
  ) then
    alter table public.prediction_markets
      add constraint prediction_markets_proposed_by_len
      check (proposed_by is null or char_length(trim(proposed_by)) between 2 and 24);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'prediction_markets_proposer_tag_len'
      and conrelid = 'public.prediction_markets'::regclass
  ) then
    alter table public.prediction_markets
      add constraint prediction_markets_proposer_tag_len
      check (proposer_tag is null or char_length(proposer_tag) between 4 and 8);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'prediction_markets_proposer_key_len'
      and conrelid = 'public.prediction_markets'::regclass
  ) then
    alter table public.prediction_markets
      add constraint prediction_markets_proposer_key_len
      check (proposer_key is null or char_length(proposer_key) between 16 and 64);
  end if;
end $$;

create unique index if not exists prediction_markets_proposer_day_idx
  on public.prediction_markets (proposer_key, propose_day)
  where is_community = true;

drop policy if exists "prediction_markets_insert_community" on public.prediction_markets;
create policy "prediction_markets_insert_community"
  on public.prediction_markets for insert
  to anon, authenticated
  with check (
    is_community = true
    and is_active = true
    and seed_yes = 0
    and seed_no = 0
    and proposer_key is not null
    and char_length(proposer_key) between 16 and 64
    and propose_day = ((now() at time zone 'utc')::date)
    and char_length(trim(question)) between 10 and 180
    and char_length(trim(question_ko)) between 10 and 180
    and closes_at > now()
    and closes_at <= now() + interval '90 days'
  );

alter table public.war_room_posts
  add column if not exists author_tag text not null default '0000',
  add column if not exists linked_market_id bigint references public.prediction_markets(id) on delete set null,
  add column if not exists market_position text,
  add column if not exists cited_signal_title text,
  add column if not exists cited_signal_url text,
  add column if not exists cited_signal_source text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'war_room_posts_author_tag_len'
      and conrelid = 'public.war_room_posts'::regclass
  ) then
    alter table public.war_room_posts
      add constraint war_room_posts_author_tag_len
      check (char_length(author_tag) between 4 and 8);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'war_room_posts_market_position_chk'
      and conrelid = 'public.war_room_posts'::regclass
  ) then
    alter table public.war_room_posts
      add constraint war_room_posts_market_position_chk
      check (market_position is null or market_position in ('yes', 'no'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'war_room_posts_cited_title_len'
      and conrelid = 'public.war_room_posts'::regclass
  ) then
    alter table public.war_room_posts
      add constraint war_room_posts_cited_title_len
      check (cited_signal_title is null or char_length(cited_signal_title) <= 220);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'war_room_posts_cited_url_len'
      and conrelid = 'public.war_room_posts'::regclass
  ) then
    alter table public.war_room_posts
      add constraint war_room_posts_cited_url_len
      check (cited_signal_url is null or char_length(cited_signal_url) <= 500);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'war_room_posts_cited_source_len'
      and conrelid = 'public.war_room_posts'::regclass
  ) then
    alter table public.war_room_posts
      add constraint war_room_posts_cited_source_len
      check (cited_signal_source is null or char_length(cited_signal_source) <= 90);
  end if;
end $$;

create index if not exists war_room_posts_linked_market_id_idx
  on public.war_room_posts (linked_market_id);

create table if not exists public.war_room_replies (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.war_room_posts(id) on delete cascade,
  author_handle text not null check (char_length(trim(author_handle)) between 2 and 24),
  author_tag text not null default '0000' check (char_length(author_tag) between 4 and 8),
  stance text not null default 'spicy' check (stance in ('chill', 'spicy', 'cooked')),
  body text not null check (char_length(trim(body)) between 2 and 360),
  created_at timestamptz not null default now()
);

create index if not exists war_room_replies_post_id_idx
  on public.war_room_replies (post_id, created_at asc);

alter table public.war_room_replies enable row level security;

drop policy if exists "war_room_replies_select_public" on public.war_room_replies;
create policy "war_room_replies_select_public"
  on public.war_room_replies for select to anon, authenticated using (true);

drop policy if exists "war_room_replies_insert_public" on public.war_room_replies;
create policy "war_room_replies_insert_public"
  on public.war_room_replies for insert to anon, authenticated
  with check (
    char_length(trim(author_handle)) between 2 and 24
    and char_length(author_tag) between 4 and 8
    and stance in ('chill', 'spicy', 'cooked')
    and char_length(trim(body)) between 2 and 360
  );

drop view if exists public.prediction_market_totals;
create view public.prediction_market_totals
with (security_invoker = true) as
select
  m.id,
  m.slug,
  m.question,
  m.question_ko,
  m.theater,
  m.closes_at,
  m.is_community,
  m.proposed_by,
  m.proposer_tag,
  (m.seed_yes + (select count(*) from public.prediction_votes v where v.market_id = m.id and v.choice = 'yes'))::int as yes_total,
  (m.seed_no + (select count(*) from public.prediction_votes v where v.market_id = m.id and v.choice = 'no'))::int as no_total,
  (select count(*) from public.war_room_posts p where p.linked_market_id = m.id)::int as comment_count,
  m.created_at
from public.prediction_markets m
where m.is_active = true;

drop view if exists public.war_room_feed;
create view public.war_room_feed
with (security_invoker = true) as
select
  p.id,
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

drop view if exists public.analyst_leaderboard;
create view public.analyst_leaderboard
with (security_invoker = true) as
with post_pts as (
  select
    p.author_handle,
    p.author_tag,
    count(*)::int as post_count,
    sum(p.seed_upvotes + (select count(*) from public.war_room_upvotes u where u.post_id = p.id))::int as upvotes_received
  from public.war_room_posts p
  group by p.author_handle, p.author_tag
),
reply_pts as (
  select
    r.author_handle,
    r.author_tag,
    count(*)::int as reply_count
  from public.war_room_replies r
  group by r.author_handle, r.author_tag
)
select
  coalesce(pp.author_handle, rp.author_handle) as author_handle,
  coalesce(pp.author_tag, rp.author_tag) as author_tag,
  coalesce(pp.post_count, 0) as post_count,
  coalesce(rp.reply_count, 0) as reply_count,
  coalesce(pp.upvotes_received, 0) as upvotes_received,
  (coalesce(pp.post_count, 0) * 3 + coalesce(pp.upvotes_received, 0) * 5 + coalesce(rp.reply_count, 0) * 2)::int as reputation_pts
from post_pts pp
full outer join reply_pts rp
  on pp.author_handle = rp.author_handle and pp.author_tag = rp.author_tag
order by reputation_pts desc, post_count desc
limit 12;

grant select on public.prediction_market_totals, public.war_room_feed, public.analyst_leaderboard to anon, authenticated;
grant select, insert on public.prediction_markets, public.war_room_replies to anon, authenticated;

alter publication supabase_realtime add table public.war_room_replies;
alter publication supabase_realtime add table public.prediction_markets;
