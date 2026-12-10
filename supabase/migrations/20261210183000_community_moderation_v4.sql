-- Phase 4 Community Moderation & Anti-Spam Migration:
-- Device-key hashing, cooldowns, link/duplicate/tag-spoof guards, community reporting, auto-quarantine & self-delete.

alter table public.war_room_posts
  add column if not exists author_key text,
  add column if not exists report_count integer not null default 0,
  add column if not exists is_hidden boolean not null default false;

alter table public.war_room_replies
  add column if not exists author_key text,
  add column if not exists report_count integer not null default 0,
  add column if not exists is_hidden boolean not null default false;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'war_room_posts_author_key_len'
      and conrelid = 'public.war_room_posts'::regclass
  ) then
    alter table public.war_room_posts
      add constraint war_room_posts_author_key_len
      check (author_key is null or char_length(author_key) between 16 and 64);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'war_room_posts_report_count_chk'
      and conrelid = 'public.war_room_posts'::regclass
  ) then
    alter table public.war_room_posts
      add constraint war_room_posts_report_count_chk
      check (report_count >= 0);
  end if;

  alter table public.war_room_posts
    drop constraint if exists war_room_posts_cited_url_scheme_chk;
  alter table public.war_room_posts
    add constraint war_room_posts_cited_url_scheme_chk
    check (cited_signal_url is null or cited_signal_url ~* '^https?://[^\s]+$');

  if not exists (
    select 1 from pg_constraint
    where conname = 'war_room_replies_author_key_len'
      and conrelid = 'public.war_room_replies'::regclass
  ) then
    alter table public.war_room_replies
      add constraint war_room_replies_author_key_len
      check (author_key is null or char_length(author_key) between 16 and 64);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'war_room_replies_report_count_chk'
      and conrelid = 'public.war_room_replies'::regclass
  ) then
    alter table public.war_room_replies
      add constraint war_room_replies_report_count_chk
      check (report_count >= 0);
  end if;
end $$;

create index if not exists war_room_posts_author_key_created_idx
  on public.war_room_posts (author_key, created_at desc);

create index if not exists war_room_replies_author_key_created_idx
  on public.war_room_replies (author_key, created_at desc);

create or replace function public.hash_community_device_key(p_raw_key text)
returns text
language sql
immutable
strict
set search_path = public, pg_catalog
as $$
  select encode(pg_catalog.sha256(('ww3-mod-v1:' || lower(trim(p_raw_key)))::bytea), 'hex');
$$;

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
  NEW.report_count := 0;
  NEW.is_hidden := false;
  return NEW;
end;
$$;

drop trigger if exists trg_enforce_war_room_post_guard on public.war_room_posts;
create trigger trg_enforce_war_room_post_guard
  before insert on public.war_room_posts
  for each row
  execute function public.enforce_war_room_post_guard();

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
  NEW.report_count := 0;
  NEW.is_hidden := false;
  return NEW;
end;
$$;

drop trigger if exists trg_enforce_war_room_reply_guard on public.war_room_replies;
create trigger trg_enforce_war_room_reply_guard
  before insert on public.war_room_replies
  for each row
  execute function public.enforce_war_room_reply_guard();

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
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_enforce_poll_proposal_guard on public.prediction_markets;
create trigger trg_enforce_poll_proposal_guard
  before insert on public.prediction_markets
  for each row
  execute function public.enforce_poll_proposal_guard();

drop policy if exists "war_room_posts_insert_public" on public.war_room_posts;
create policy "war_room_posts_insert_public"
  on public.war_room_posts for insert
  to anon, authenticated
  with check (
    seed_upvotes = 0
    and author_key is not null
    and char_length(author_key) between 16 and 64
    and report_count = 0
    and is_hidden = false
    and char_length(trim(author_handle)) between 2 and 24
    and char_length(author_tag) between 4 and 8
    and (title is null or char_length(trim(title)) between 2 and 160)
    and flair in ('discussion', 'analysis', 'scenario', 'survival', 'osint', 'question')
    and stance in ('chill', 'spicy', 'cooked')
    and theater in ('GLOBAL', 'ME-HORMUZ', 'EU-EAST', 'EA-STRAIT', 'KR-DMZ', 'CYBER-GRID')
    and char_length(trim(body)) between 3 and 3000
  );

drop policy if exists "war_room_replies_insert_public" on public.war_room_replies;
create policy "war_room_replies_insert_public"
  on public.war_room_replies for insert
  to anon, authenticated
  with check (
    author_key is not null
    and char_length(author_key) between 16 and 64
    and report_count = 0
    and is_hidden = false
    and char_length(trim(author_handle)) between 2 and 24
    and char_length(author_tag) between 4 and 8
    and stance in ('chill', 'spicy', 'cooked')
    and char_length(trim(body)) between 2 and 1200
  );

create table if not exists public.war_room_reports (
  id bigint generated always as identity primary key,
  target_type text not null check (target_type in ('post', 'reply')),
  target_id bigint not null,
  reporter_key_hash text not null check (char_length(reporter_key_hash) = 64),
  reason text not null check (reason in ('spam', 'abuse', 'disinfo', 'offtopic')),
  created_at timestamptz not null default now(),
  constraint war_room_reports_unique unique (target_type, target_id, reporter_key_hash)
);

create index if not exists war_room_reports_reporter_created_idx
  on public.war_room_reports (reporter_key_hash, created_at desc);

create index if not exists war_room_reports_target_idx
  on public.war_room_reports (target_type, target_id);

alter table public.war_room_reports enable row level security;

create or replace function public.report_community_item(
  p_target_type text,
  p_target_id bigint,
  p_voter_key text,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_raw_key text;
  v_reporter text;
  v_seed int := 0;
  v_threshold int := 3;
  v_count int := 0;
  v_hidden boolean := false;
begin
  if p_target_type not in ('post', 'reply') then
    raise exception 'ERR_INVALID_TARGET_TYPE' using errcode = 'P0001';
  end if;

  if p_reason not in ('spam', 'abuse', 'disinfo', 'offtopic') then
    raise exception 'ERR_INVALID_REASON' using errcode = 'P0001';
  end if;

  v_raw_key := lower(trim(coalesce(p_voter_key, '')));
  if v_raw_key !~ '^[0-9a-f]{16,64}$' then
    raise exception 'ERR_INVALID_KEY' using errcode = 'P0001';
  end if;

  v_reporter := public.hash_community_device_key(v_raw_key);

  if (
    select count(*) from public.war_room_reports
    where reporter_key_hash = v_reporter
      and created_at > now() - interval '1 hour'
  ) >= 12 then
    raise exception 'ERR_REPORT_RATE_LIMIT' using errcode = 'P0001';
  end if;

  if p_target_type = 'post' then
    select seed_upvotes into v_seed from public.war_room_posts where id = p_target_id;
    if not found then
      raise exception 'ERR_TARGET_NOT_FOUND' using errcode = 'P0001';
    end if;
    v_threshold := case when v_seed >= 10 then 5 else 3 end;
  else
    perform 1 from public.war_room_replies where id = p_target_id;
    if not found then
      raise exception 'ERR_TARGET_NOT_FOUND' using errcode = 'P0001';
    end if;
    v_threshold := 3;
  end if;

  insert into public.war_room_reports (target_type, target_id, reporter_key_hash, reason)
  values (p_target_type, p_target_id, v_reporter, p_reason)
  on conflict (target_type, target_id, reporter_key_hash) do nothing;

  select count(*)::int into v_count
  from public.war_room_reports
  where target_type = p_target_type and target_id = p_target_id;

  if p_target_type = 'post' then
    update public.war_room_posts
    set report_count = v_count,
        is_hidden = (is_hidden or v_count >= v_threshold)
    where id = p_target_id
    returning is_hidden into v_hidden;
  else
    update public.war_room_replies
    set report_count = v_count,
        is_hidden = (is_hidden or v_count >= v_threshold)
    where id = p_target_id
    returning is_hidden into v_hidden;
  end if;

  return jsonb_build_object(
    'ok', true,
    'report_count', v_count,
    'quarantined', coalesce(v_hidden, false)
  );
end;
$$;

grant execute on function public.report_community_item(text, bigint, text, text) to anon, authenticated;

create or replace function public.delete_own_community_item(
  p_target_type text,
  p_target_id bigint,
  p_voter_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_raw_key text;
  v_hash text;
  v_deleted int := 0;
begin
  if p_target_type not in ('post', 'reply') then
    raise exception 'ERR_INVALID_TARGET_TYPE' using errcode = 'P0001';
  end if;

  v_raw_key := lower(trim(coalesce(p_voter_key, '')));
  if v_raw_key !~ '^[0-9a-f]{16,64}$' then
    raise exception 'ERR_INVALID_KEY' using errcode = 'P0001';
  end if;

  v_hash := public.hash_community_device_key(v_raw_key);

  if p_target_type = 'post' then
    delete from public.war_room_posts
    where id = p_target_id and author_key = v_hash;
    get diagnostics v_deleted = row_count;
    if v_deleted > 0 then
      delete from public.war_room_reports
      where target_type = 'post' and target_id = p_target_id;
    end if;
  else
    delete from public.war_room_replies
    where id = p_target_id and author_key = v_hash;
    get diagnostics v_deleted = row_count;
    if v_deleted > 0 then
      delete from public.war_room_reports
      where target_type = 'reply' and target_id = p_target_id;
    end if;
  end if;

  return jsonb_build_object('ok', v_deleted > 0);
end;
$$;

grant execute on function public.delete_own_community_item(text, bigint, text) to anon, authenticated;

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
  (select count(*) from public.war_room_replies r where r.post_id = p.id and r.is_hidden = false)::int as reply_count,
  p.report_count,
  (p.author_key is not null) as can_self_manage,
  p.created_at
from public.war_room_posts p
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
  r.stance,
  case when r.is_hidden then '[Quarantined by community reports]' else r.body end as body,
  r.is_hidden,
  r.report_count,
  (r.author_key is not null) as can_self_manage,
  (select count(*) from public.war_room_reply_upvotes ru where ru.reply_id = r.id)::int as upvotes,
  r.created_at
from public.war_room_replies r;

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
  where p.is_hidden = false
  group by p.author_handle, p.author_tag
),
reply_pts as (
  select
    r.author_handle,
    r.author_tag,
    count(*)::int as reply_count
  from public.war_room_replies r
  where r.is_hidden = false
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
  (select count(*) from public.war_room_posts p where p.linked_market_id = m.id and p.is_hidden = false)::int as comment_count,
  m.created_at
from public.prediction_markets m
where m.is_active = true;

grant select on public.war_room_feed, public.war_room_replies_feed, public.analyst_leaderboard, public.prediction_market_totals to anon, authenticated;

revoke all on function public.hash_community_device_key(text) from public, anon, authenticated;
revoke all on function public.enforce_war_room_post_guard() from public, anon, authenticated;
revoke all on function public.enforce_war_room_reply_guard() from public, anon, authenticated;
revoke all on function public.enforce_poll_proposal_guard() from public, anon, authenticated;

revoke all on table public.war_room_reports from anon, authenticated;
drop policy if exists "war_room_reports_deny_direct" on public.war_room_reports;
create policy "war_room_reports_deny_direct"
  on public.war_room_reports for all
  to anon, authenticated
  using (false)
  with check (false);
