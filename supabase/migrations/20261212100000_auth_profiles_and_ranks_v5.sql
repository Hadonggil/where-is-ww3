-- Phase 5 Migration: Progressive Auth Profiles, Guest-to-Account Merge, Military Ranks & Wargame AAR Persistence
-- Non-breaking, backwards-compatible with existing guest voterKey flows in community.js.

begin;

-- 1. Rank calculation helper (immutable, deterministic)
create or replace function public.compute_military_rank_code(p_xp integer)
returns text
language sql
immutable
strict
set search_path = public, pg_catalog
as $$
  select case
    when p_xp >= 2500 then 'GEN'
    when p_xp >= 1800 then 'LTG'
    when p_xp >= 1300 then 'MG'
    when p_xp >= 900  then 'BG'
    when p_xp >= 600  then 'COL'
    when p_xp >= 420  then 'LTC'
    when p_xp >= 280  then 'MAJ'
    when p_xp >= 180  then 'CPT'
    when p_xp >= 110  then '1LT'
    when p_xp >= 65   then '2LT'
    when p_xp >= 35   then 'SSG'
    when p_xp >= 15   then 'SGT'
    when p_xp >= 5    then 'CPL'
    else 'PVT'
  end;
$$;

-- 2. User profiles table (linked 1:1 to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  callsign text not null check (char_length(trim(callsign)) between 2 and 24),
  author_tag text not null check (char_length(author_tag) between 4 and 8),
  xp integer not null default 0 check (xp >= 0),
  rank_code text not null default 'PVT',
  medals jsonb not null default '[]'::jsonb,
  wargame_stats jsonb not null default '{"played":0,"deterrence_held":0,"nuclear_brink":0,"scenarios":[]}'::jsonb,
  predictions_correct integer not null default 0 check (predictions_correct >= 0),
  predictions_total integer not null default 0 check (predictions_total >= 0),
  last_active_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists profiles_xp_idx on public.profiles (xp desc);
alter table public.profiles enable row level security;

drop policy if exists "profiles_select_public" on public.profiles;
create policy "profiles_select_public"
  on public.profiles for select
  to anon, authenticated
  using (true);

-- Only allow authenticated users to update their own callsign (XP/rank/medals are managed via SECURITY DEFINER RPCs)
drop policy if exists "profiles_update_own_callsign" on public.profiles;
create policy "profiles_update_own_callsign"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Private device-key claim ledger (prevents double-claiming or enumerating device hashes)
create table if not exists public.profile_device_links (
  key_hash text primary key check (char_length(key_hash) = 64),
  user_id uuid not null references public.profiles(id) on delete cascade,
  claimed_at timestamptz not null default now()
);

create index if not exists profile_device_links_user_idx on public.profile_device_links (user_id);
alter table public.profile_device_links enable row level security;

drop policy if exists "profile_device_links_deny_direct" on public.profile_device_links;
create policy "profile_device_links_deny_direct"
  on public.profile_device_links for all
  to anon, authenticated
  using (false)
  with check (false);

-- 3. Wargame AAR runs table
create table if not exists public.wargame_runs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  scenario_id text not null check (char_length(trim(scenario_id)) between 2 and 64),
  outcome_type text not null check (outcome_type in ('deterrence_held', 'limited_escalation', 'nuclear_brink', 'supply_collapse', 'other')),
  final_tension smallint not null check (final_tension between 0 and 100),
  turns_survived smallint not null default 4 check (turns_survived between 1 and 12),
  xp_awarded integer not null default 0 check (xp_awarded >= 0),
  aar_summary jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists wargame_runs_user_created_idx
  on public.wargame_runs (user_id, created_at desc);

alter table public.wargame_runs enable row level security;

drop policy if exists "wargame_runs_select_public" on public.wargame_runs;
create policy "wargame_runs_select_public"
  on public.wargame_runs for select
  to anon, authenticated
  using (true);

-- Direct inserts/updates/deletes blocked; handled via record_wargame_run() RPC
drop policy if exists "wargame_runs_deny_write" on public.wargame_runs;
create policy "wargame_runs_deny_write"
  on public.wargame_runs for insert
  to anon, authenticated
  with check (false);

-- 4. Extend existing community tables with nullable user_id & prediction resolution columns
alter table public.war_room_posts
  add column if not exists user_id uuid references auth.users(id) on delete set null;

alter table public.war_room_replies
  add column if not exists user_id uuid references auth.users(id) on delete set null;

alter table public.prediction_votes
  add column if not exists user_id uuid references auth.users(id) on delete set null;

alter table public.panic_votes
  add column if not exists user_id uuid references auth.users(id) on delete set null;

alter table public.prediction_markets
  add column if not exists user_id uuid references auth.users(id) on delete set null,
  add column if not exists resolved_outcome text,
  add column if not exists resolved_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'prediction_markets_resolved_outcome_chk'
      and conrelid = 'public.prediction_markets'::regclass
  ) then
    alter table public.prediction_markets
      add constraint prediction_markets_resolved_outcome_chk
      check (resolved_outcome is null or resolved_outcome in ('yes', 'no', 'void'));
  end if;
end $$;

create index if not exists war_room_posts_user_id_idx on public.war_room_posts (user_id) where user_id is not null;
create index if not exists war_room_replies_user_id_idx on public.war_room_replies (user_id) where user_id is not null;
create index if not exists prediction_votes_user_id_idx on public.prediction_votes (user_id) where user_id is not null;
create index if not exists panic_votes_user_id_idx on public.panic_votes (user_id) where user_id is not null;

-- 5. Update anti-spam triggers to bind auth.uid() automatically when logged in
create or replace function public.enforce_war_room_post_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_raw_key text;
  v_hash text;
  v_url_count int;
begin
  v_raw_key := lower(trim(coalesce(NEW.author_key, '')));
  if v_raw_key !~ '^[0-9a-f]{16,64}$' then
    raise exception 'ERR_INVALID_KEY' using errcode = 'P0001';
  end if;

  if left(v_raw_key, 4) <> lower(trim(coalesce(NEW.author_tag, ''))) then
    raise exception 'ERR_TAG_MISMATCH' using errcode = 'P0001';
  end if;

  v_hash := public.hash_community_device_key(v_raw_key);

  if exists (
    select 1 from public.war_room_posts
    where author_key = v_hash
      and created_at > now() - interval '45 seconds'
  ) then
    raise exception 'ERR_POST_COOLDOWN' using errcode = 'P0001';
  end if;

  if (
    select count(*) from public.war_room_posts
    where author_key = v_hash
      and created_at > now() - interval '1 hour'
  ) >= 10 then
    raise exception 'ERR_POST_HOURLY_CAP' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.war_room_posts
    where created_at > now() - interval '30 minutes'
      and lower(trim(coalesce(title, ''))) = lower(trim(coalesce(NEW.title, '')))
      and lower(trim(body)) = lower(trim(NEW.body))
  ) then
    raise exception 'ERR_DUPLICATE_POST' using errcode = 'P0001';
  end if;

  select count(*) into v_url_count
  from pg_catalog.regexp_matches(coalesce(NEW.body, ''), 'https?://', 'gi');

  if v_url_count > 4 or coalesce(NEW.body, '') ~ '(.)\1{29,}' then
    raise exception 'ERR_LINK_SPAM' using errcode = 'P0001';
  end if;

  NEW.author_key := v_hash;
  NEW.user_id := auth.uid();
  NEW.report_count := 0;
  NEW.is_hidden := false;
  return NEW;
end;
$$;

create or replace function public.enforce_war_room_reply_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_raw_key text;
  v_hash text;
  v_url_count int;
begin
  v_raw_key := lower(trim(coalesce(NEW.author_key, '')));
  if v_raw_key !~ '^[0-9a-f]{16,64}$' then
    raise exception 'ERR_INVALID_KEY' using errcode = 'P0001';
  end if;

  if left(v_raw_key, 4) <> lower(trim(coalesce(NEW.author_tag, ''))) then
    raise exception 'ERR_TAG_MISMATCH' using errcode = 'P0001';
  end if;

  if NEW.parent_reply_id is not null and not exists (
    select 1 from public.war_room_replies
    where id = NEW.parent_reply_id and post_id = NEW.post_id
  ) then
    raise exception 'ERR_INVALID_PARENT' using errcode = 'P0001';
  end if;

  v_hash := public.hash_community_device_key(v_raw_key);

  if exists (
    select 1 from public.war_room_replies
    where author_key = v_hash
      and created_at > now() - interval '12 seconds'
  ) then
    raise exception 'ERR_REPLY_COOLDOWN' using errcode = 'P0001';
  end if;

  if (
    select count(*) from public.war_room_replies
    where author_key = v_hash
      and created_at > now() - interval '1 hour'
  ) >= 30 then
    raise exception 'ERR_REPLY_HOURLY_CAP' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.war_room_replies
    where post_id = NEW.post_id
      and author_key = v_hash
      and created_at > now() - interval '10 minutes'
      and lower(trim(body)) = lower(trim(NEW.body))
  ) then
    raise exception 'ERR_DUPLICATE_REPLY' using errcode = 'P0001';
  end if;

  select count(*) into v_url_count
  from pg_catalog.regexp_matches(coalesce(NEW.body, ''), 'https?://', 'gi');

  if v_url_count > 2 or coalesce(NEW.body, '') ~ '(.)\1{29,}' then
    raise exception 'ERR_LINK_SPAM' using errcode = 'P0001';
  end if;

  NEW.author_key := v_hash;
  NEW.user_id := auth.uid();
  NEW.report_count := 0;
  NEW.is_hidden := false;
  return NEW;
end;
$$;

create or replace function public.enforce_poll_proposal_guard()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_raw_key text;
begin
  if coalesce(NEW.is_community, false) = true then
    v_raw_key := lower(trim(coalesce(NEW.proposer_key, '')));
    if v_raw_key !~ '^[0-9a-f]{16,64}$' then
      raise exception 'ERR_INVALID_KEY' using errcode = 'P0001';
    end if;

    if left(v_raw_key, 4) <> lower(trim(coalesce(NEW.proposer_tag, ''))) then
      raise exception 'ERR_TAG_MISMATCH' using errcode = 'P0001';
    end if;

    if coalesce(NEW.question, '') ~* 'https?://' or coalesce(NEW.question_ko, '') ~* 'https?://' then
      raise exception 'ERR_LINK_SPAM' using errcode = 'P0001';
    end if;

    NEW.proposer_key := public.hash_community_device_key(v_raw_key);
    NEW.user_id := auth.uid();
  end if;
  return NEW;
end;
$$;

-- 6. RPCs for Profile Initialization, XP Recalculation, Guest History Merge & Wargame Recording
create or replace function public.recalculate_profile_xp(p_user_id uuid)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_post_xp int := 0;
  v_reply_xp int := 0;
  v_pred_xp int := 0;
  v_panic_xp int := 0;
  v_wargame_xp int := 0;
  v_pred_total int := 0;
  v_pred_correct int := 0;
  v_total_xp int := 0;
  v_rank text := 'PVT';
  v_profile public.profiles;
begin
  select
    coalesce(sum(3 + (p.seed_upvotes + (select count(*) from public.war_room_upvotes u where u.post_id = p.id)) * 5), 0)::int
  into v_post_xp
  from public.war_room_posts p
  where p.user_id = p_user_id and p.is_hidden = false;

  select
    coalesce(sum(2 + (select count(*) from public.war_room_reply_upvotes ru where ru.reply_id = r.id) * 3), 0)::int
  into v_reply_xp
  from public.war_room_replies r
  where r.user_id = p_user_id and r.is_hidden = false;

  select
    count(*)::int,
    count(*) filter (where m.resolved_outcome in ('yes', 'no') and m.resolved_outcome = v.choice)::int,
    coalesce(sum(
      2 + case when m.resolved_outcome in ('yes', 'no') and m.resolved_outcome = v.choice then 20 else 0 end
    ), 0)::int
  into v_pred_total, v_pred_correct, v_pred_xp
  from public.prediction_votes v
  join public.prediction_markets m on m.id = v.market_id
  where v.user_id = p_user_id;

  select coalesce(count(*), 0)::int
  into v_panic_xp
  from public.panic_votes pv
  where pv.user_id = p_user_id;

  select coalesce(sum(w.xp_awarded), 0)::int
  into v_wargame_xp
  from public.wargame_runs w
  where w.user_id = p_user_id;

  v_total_xp := greatest(0, v_post_xp + v_reply_xp + v_pred_xp + v_panic_xp + v_wargame_xp);
  v_rank := public.compute_military_rank_code(v_total_xp);

  update public.profiles
  set
    xp = v_total_xp,
    rank_code = v_rank,
    predictions_total = v_pred_total,
    predictions_correct = v_pred_correct,
    last_active_at = now(),
    updated_at = now()
  where id = p_user_id
  returning * into v_profile;

  return v_profile;
end;
$$;

create or replace function public.ensure_profile(
  p_callsign text default null,
  p_author_tag text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_uid uuid := auth.uid();
  v_callsign text;
  v_tag text;
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'ERR_AUTH_REQUIRED' using errcode = 'P0001';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if found then
    return v_profile;
  end if;

  v_callsign := regexp_replace(trim(coalesce(p_callsign, '')), '[^a-zA-Z0-9가-힣_\- ]', '', 'g');
  if char_length(v_callsign) < 2 then
    v_callsign := 'OSINT-' || upper(substr(replace(v_uid::text, '-', ''), 1, 4));
  elsif char_length(v_callsign) > 24 then
    v_callsign := substr(v_callsign, 1, 24);
  end if;

  v_tag := lower(regexp_replace(trim(coalesce(p_author_tag, '')), '[^0-9a-f]', '', 'g'));
  if char_length(v_tag) < 4 then
    v_tag := substr(replace(v_uid::text, '-', ''), 1, 4);
  elsif char_length(v_tag) > 8 then
    v_tag := substr(v_tag, 1, 8);
  end if;

  insert into public.profiles (id, callsign, author_tag)
  values (v_uid, v_callsign, v_tag)
  on conflict (id) do nothing;

  select * into v_profile from public.profiles where id = v_uid;
  return v_profile;
end;
$$;

create or replace function public.claim_guest_history(
  p_raw_voter_key text,
  p_callsign text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_uid uuid := auth.uid();
  v_raw text;
  v_hash text;
  v_existing_owner uuid;
  v_tag text;
  v_posts_claimed int := 0;
  v_replies_claimed int := 0;
  v_votes_claimed int := 0;
  v_panic_claimed int := 0;
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'ERR_AUTH_REQUIRED' using errcode = 'P0001';
  end if;

  v_raw := lower(trim(coalesce(p_raw_voter_key, '')));
  if v_raw !~ '^[0-9a-f]{16,64}$' then
    raise exception 'ERR_INVALID_KEY' using errcode = 'P0001';
  end if;

  v_tag := left(v_raw, 4);
  v_hash := public.hash_community_device_key(v_raw);

  perform public.ensure_profile(p_callsign, v_tag);

  select user_id into v_existing_owner
  from public.profile_device_links
  where key_hash = v_hash;

  if found and v_existing_owner <> v_uid then
    raise exception 'ERR_KEY_ALREADY_CLAIMED' using errcode = 'P0001';
  end if;

  insert into public.profile_device_links (key_hash, user_id)
  values (v_hash, v_uid)
  on conflict (key_hash) do nothing;

  update public.war_room_posts
  set user_id = v_uid
  where author_key = v_hash and user_id is null;
  get diagnostics v_posts_claimed = row_count;

  update public.war_room_replies
  set user_id = v_uid
  where author_key = v_hash and user_id is null;
  get diagnostics v_replies_claimed = row_count;

  update public.prediction_markets
  set user_id = v_uid
  where proposer_key = v_hash and user_id is null;

  update public.prediction_votes
  set user_id = v_uid
  where voter_key = v_raw and user_id is null;
  get diagnostics v_votes_claimed = row_count;

  update public.panic_votes
  set user_id = v_uid
  where voter_key = v_raw and user_id is null;
  get diagnostics v_panic_claimed = row_count;

  v_profile := public.recalculate_profile_xp(v_uid);

  return jsonb_build_object(
    'ok', true,
    'claimed', jsonb_build_object(
      'posts', v_posts_claimed,
      'replies', v_replies_claimed,
      'prediction_votes', v_votes_claimed,
      'panic_votes', v_panic_claimed
    ),
    'profile', to_jsonb(v_profile)
  );
end;
$$;

create or replace function public.record_wargame_run(
  p_scenario_id text,
  p_outcome_type text,
  p_final_tension integer,
  p_turns_survived integer default 4,
  p_aar_summary jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_uid uuid := auth.uid();
  v_today_runs int := 0;
  v_xp int := 0;
  v_profile public.profiles;
  v_stats jsonb;
  v_scenarios jsonb;
  v_medals jsonb;
  v_deterrence_count int := 0;
  v_nuclear_count int := 0;
begin
  if v_uid is null then
    raise exception 'ERR_AUTH_REQUIRED' using errcode = 'P0001';
  end if;

  if p_outcome_type not in ('deterrence_held', 'limited_escalation', 'nuclear_brink', 'supply_collapse', 'other') then
    raise exception 'ERR_INVALID_OUTCOME' using errcode = 'P0001';
  end if;

  perform public.ensure_profile(null, null);

  select count(*)::int into v_today_runs
  from public.wargame_runs
  where user_id = v_uid
    and created_at >= ((now() at time zone 'utc')::date)::timestamptz;

  if v_today_runs < 5 then
    v_xp := case p_outcome_type
      when 'deterrence_held' then 25
      when 'limited_escalation' then 15
      when 'nuclear_brink' then 8
      when 'supply_collapse' then 8
      else 10
    end;
  else
    v_xp := 0;
  end if;

  insert into public.wargame_runs (
    user_id, scenario_id, outcome_type, final_tension, turns_survived, xp_awarded, aar_summary
  ) values (
    v_uid,
    left(trim(p_scenario_id), 64),
    p_outcome_type,
    greatest(0, least(100, p_final_tension)),
    greatest(1, least(12, p_turns_survived)),
    v_xp,
    coalesce(p_aar_summary, '{}'::jsonb)
  );

  select wargame_stats, medals into v_stats, v_medals
  from public.profiles where id = v_uid;

  select
    count(*) filter (where outcome_type = 'deterrence_held')::int,
    count(*) filter (where outcome_type = 'nuclear_brink')::int
  into v_deterrence_count, v_nuclear_count
  from public.wargame_runs
  where user_id = v_uid;

  select coalesce(jsonb_agg(distinct s), '[]'::jsonb)
  into v_scenarios
  from (
    select scenario_id as s from public.wargame_runs where user_id = v_uid
  ) t;

  v_stats := jsonb_build_object(
    'played', (select count(*)::int from public.wargame_runs where user_id = v_uid),
    'deterrence_held', v_deterrence_count,
    'nuclear_brink', v_nuclear_count,
    'scenarios', v_scenarios
  );

  -- Award deterministic campaign medals
  if v_deterrence_count >= 1 and not (v_medals @> '["DETERRENCE_FIRST"]'::jsonb) then
    v_medals := v_medals || '["DETERRENCE_FIRST"]'::jsonb;
  end if;
  if v_deterrence_count >= 3 and not (v_medals @> '["STRATEGIC_SHIELD"]'::jsonb) then
    v_medals := v_medals || '["STRATEGIC_SHIELD"]'::jsonb;
  end if;
  if jsonb_array_length(v_scenarios) >= 4 and not (v_medals @> '["GLOBAL_COMMANDER"]'::jsonb) then
    v_medals := v_medals || '["GLOBAL_COMMANDER"]'::jsonb;
  end if;

  update public.profiles
  set wargame_stats = v_stats,
      medals = v_medals
  where id = v_uid;

  v_profile := public.recalculate_profile_xp(v_uid);

  return jsonb_build_object(
    'ok', true,
    'xp_awarded', v_xp,
    'daily_cap_reached', (v_today_runs >= 5),
    'profile', to_jsonb(v_profile)
  );
end;
$$;

grant execute on function public.compute_military_rank_code(integer) to anon, authenticated;
grant execute on function public.ensure_profile(text, text) to authenticated;
grant execute on function public.claim_guest_history(text, text) to authenticated;
grant execute on function public.record_wargame_run(text, text, integer, integer, jsonb) to authenticated;
revoke all on function public.recalculate_profile_xp(uuid) from public, anon, authenticated;

-- 7. Update public views to expose rank_code, xp & user_id (non-breaking)
drop view if exists public.war_room_feed;
create view public.war_room_feed
with (security_invoker = true) as
select
  p.id,
  p.title,
  p.flair,
  p.author_handle,
  p.author_tag,
  p.user_id,
  prof.rank_code,
  prof.xp as author_xp,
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
  (select count(*) from public.war_room_replies r where r.post_id = p.id and r.is_hidden = false)::int as reply_count,
  p.report_count,
  (p.author_key is not null) as can_self_manage,
  p.created_at
from public.war_room_posts p
left join public.profiles prof on prof.id = p.user_id
where p.is_hidden = false;

drop view if exists public.war_room_replies_feed;
create view public.war_room_replies_feed
with (security_invoker = true) as
select
  r.id,
  r.post_id,
  r.parent_reply_id,
  r.author_handle,
  r.author_tag,
  r.user_id,
  prof.rank_code,
  r.stance,
  case when r.is_hidden then '[Quarantined by community reports]' else r.body end as body,
  r.is_hidden,
  r.report_count,
  (r.author_key is not null) as can_self_manage,
  (select count(*) from public.war_room_reply_upvotes ru where ru.reply_id = r.id)::int as upvotes,
  r.created_at
from public.war_room_replies r
left join public.profiles prof on prof.id = r.user_id;

drop view if exists public.analyst_leaderboard;
create view public.analyst_leaderboard
with (security_invoker = true) as
with post_pts as (
  select
    p.author_handle,
    p.author_tag,
    max(p.user_id::text)::uuid as user_id,
    count(*)::int as post_count,
    sum(p.seed_upvotes + (select count(*) from public.war_room_upvotes u where u.post_id = p.id))::int as upvotes_received
  from public.war_room_posts p
  where p.is_hidden = false
  group by p.author_handle, p.author_tag
),
reply_pts as (
  select
    r.author_handle,
    r.author_tag,
    max(r.user_id::text)::uuid as user_id,
    count(*)::int as reply_count
  from public.war_room_replies r
  where r.is_hidden = false
  group by r.author_handle, r.author_tag
)
select
  coalesce(pp.author_handle, rp.author_handle) as author_handle,
  coalesce(pp.author_tag, rp.author_tag) as author_tag,
  coalesce(pp.user_id, rp.user_id) as user_id,
  coalesce(prof.rank_code, public.compute_military_rank_code(
    (coalesce(pp.post_count, 0) * 3 + coalesce(pp.upvotes_received, 0) * 5 + coalesce(rp.reply_count, 0) * 2)::int
  )) as rank_code,
  (coalesce(pp.user_id, rp.user_id) is not null) as is_verified,
  coalesce(pp.post_count, 0) as post_count,
  coalesce(rp.reply_count, 0) as reply_count,
  coalesce(pp.upvotes_received, 0) as upvotes_received,
  coalesce(
    prof.xp,
    (coalesce(pp.post_count, 0) * 3 + coalesce(pp.upvotes_received, 0) * 5 + coalesce(rp.reply_count, 0) * 2)::int
  )::int as reputation_pts
from post_pts pp
full outer join reply_pts rp
  on pp.author_handle = rp.author_handle and pp.author_tag = rp.author_tag
left join public.profiles prof
  on prof.id = coalesce(pp.user_id, rp.user_id)
order by reputation_pts desc, post_count desc
limit 12;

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
  m.resolved_outcome,
  m.resolved_at,
  (m.seed_yes + (select count(*) from public.prediction_votes v where v.market_id = m.id and v.choice = 'yes'))::int as yes_total,
  (m.seed_no + (select count(*) from public.prediction_votes v where v.market_id = m.id and v.choice = 'no'))::int as no_total,
  (select count(*) from public.war_room_posts p where p.linked_market_id = m.id and p.is_hidden = false)::int as comment_count,
  m.created_at
from public.prediction_markets m
where m.is_active = true;

grant select on public.war_room_feed, public.war_room_replies_feed, public.analyst_leaderboard, public.prediction_market_totals to anon, authenticated;

commit;
