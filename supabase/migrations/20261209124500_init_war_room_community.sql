-- Reproducible Supabase Postgres migration for WHERE IS WW3? War Room & Prediction Arena

create table if not exists public.panic_votes (
  id bigint generated always as identity primary key,
  vote_score smallint not null check (vote_score in (28, 66, 92)),
  voter_key text not null check (char_length(voter_key) between 16 and 64),
  vote_day date not null default ((now() at time zone 'utc')::date),
  created_at timestamptz not null default now(),
  constraint panic_votes_voter_day_unique unique (voter_key, vote_day)
);

create index if not exists panic_votes_created_at_idx on public.panic_votes (created_at desc);
alter table public.panic_votes enable row level security;

create policy "panic_votes_select_public"
  on public.panic_votes for select to anon, authenticated using (true);

create policy "panic_votes_insert_public"
  on public.panic_votes for insert to anon, authenticated
  with check (
    vote_score in (28, 66, 92)
    and char_length(voter_key) between 16 and 64
    and vote_day = ((now() at time zone 'utc')::date)
  );

create table if not exists public.prediction_markets (
  id bigint generated always as identity primary key,
  slug text not null unique,
  question text not null,
  question_ko text not null,
  theater text not null check (theater in ('GLOBAL', 'ME-HORMUZ', 'EU-EAST', 'EA-STRAIT', 'KR-DMZ', 'CYBER-GRID')),
  closes_at timestamptz not null,
  seed_yes integer not null default 0 check (seed_yes >= 0),
  seed_no integer not null default 0 check (seed_no >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.prediction_markets enable row level security;

create policy "prediction_markets_select_active"
  on public.prediction_markets for select to anon, authenticated using (is_active = true);

create table if not exists public.prediction_votes (
  id bigint generated always as identity primary key,
  market_id bigint not null references public.prediction_markets(id) on delete cascade,
  choice text not null check (choice in ('yes', 'no')),
  voter_key text not null check (char_length(voter_key) between 16 and 64),
  created_at timestamptz not null default now(),
  constraint prediction_votes_market_voter_unique unique (market_id, voter_key)
);

create index if not exists prediction_votes_market_id_idx on public.prediction_votes (market_id);
alter table public.prediction_votes enable row level security;

create policy "prediction_votes_select_public"
  on public.prediction_votes for select to anon, authenticated using (true);

create policy "prediction_votes_insert_public"
  on public.prediction_votes for insert to anon, authenticated
  with check (choice in ('yes', 'no') and char_length(voter_key) between 16 and 64);

create table if not exists public.war_room_posts (
  id bigint generated always as identity primary key,
  author_handle text not null check (char_length(trim(author_handle)) between 2 and 24),
  stance text not null check (stance in ('chill', 'spicy', 'cooked')),
  theater text not null check (theater in ('GLOBAL', 'ME-HORMUZ', 'EU-EAST', 'EA-STRAIT', 'KR-DMZ', 'CYBER-GRID')),
  body text not null check (char_length(trim(body)) between 3 and 500),
  attached_score numeric(4,1) check (attached_score is null or (attached_score >= 0 and attached_score <= 100)),
  attached_scenarios text check (attached_scenarios is null or char_length(attached_scenarios) <= 240),
  seed_upvotes integer not null default 0 check (seed_upvotes >= 0),
  created_at timestamptz not null default now()
);

create index if not exists war_room_posts_created_at_idx on public.war_room_posts (created_at desc);
create index if not exists war_room_posts_theater_idx on public.war_room_posts (theater, created_at desc);
alter table public.war_room_posts enable row level security;

create policy "war_room_posts_select_public"
  on public.war_room_posts for select to anon, authenticated using (true);

create policy "war_room_posts_insert_public"
  on public.war_room_posts for insert to anon, authenticated
  with check (
    seed_upvotes = 0
    and char_length(trim(author_handle)) between 2 and 24
    and stance in ('chill', 'spicy', 'cooked')
    and theater in ('GLOBAL', 'ME-HORMUZ', 'EU-EAST', 'EA-STRAIT', 'KR-DMZ', 'CYBER-GRID')
    and char_length(trim(body)) between 3 and 500
  );

create table if not exists public.war_room_upvotes (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.war_room_posts(id) on delete cascade,
  voter_key text not null check (char_length(voter_key) between 16 and 64),
  created_at timestamptz not null default now(),
  constraint war_room_upvotes_post_voter_unique unique (post_id, voter_key)
);

create index if not exists war_room_upvotes_post_id_idx on public.war_room_upvotes (post_id);
alter table public.war_room_upvotes enable row level security;

create policy "war_room_upvotes_select_public"
  on public.war_room_upvotes for select to anon, authenticated using (true);

create policy "war_room_upvotes_insert_public"
  on public.war_room_upvotes for insert to anon, authenticated
  with check (char_length(voter_key) between 16 and 64);

create or replace view public.crowd_panic_summary
with (security_invoker = true) as
select
  count(*)::int as live_votes,
  coalesce(round(avg(vote_score)::numeric, 1), 68.4) as avg_score,
  count(*) filter (where vote_score = 28)::int as chill_votes,
  count(*) filter (where vote_score = 66)::int as spicy_votes,
  count(*) filter (where vote_score = 92)::int as cooked_votes
from public.panic_votes
where created_at >= now() - interval '7 days';

create or replace view public.prediction_market_totals
with (security_invoker = true) as
select
  m.id,
  m.slug,
  m.question,
  m.question_ko,
  m.theater,
  m.closes_at,
  (m.seed_yes + count(v.id) filter (where v.choice = 'yes'))::int as yes_total,
  (m.seed_no + count(v.id) filter (where v.choice = 'no'))::int as no_total
from public.prediction_markets m
left join public.prediction_votes v on v.market_id = m.id
where m.is_active = true
group by m.id;

create or replace view public.war_room_feed
with (security_invoker = true) as
select
  p.id,
  p.author_handle,
  p.stance,
  p.theater,
  p.body,
  p.attached_score,
  p.attached_scenarios,
  (p.seed_upvotes + count(u.id))::int as upvotes,
  p.created_at
from public.war_room_posts p
left join public.war_room_upvotes u on u.post_id = p.id
group by p.id;

grant usage on schema public to anon, authenticated;
grant select on public.prediction_markets, public.crowd_panic_summary, public.prediction_market_totals, public.war_room_feed to anon, authenticated;
grant select, insert on public.panic_votes, public.prediction_votes, public.war_room_posts, public.war_room_upvotes to anon, authenticated;

alter publication supabase_realtime add table public.war_room_posts;
alter publication supabase_realtime add table public.prediction_votes;
alter publication supabase_realtime add table public.panic_votes;
