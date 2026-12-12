-- Pre-Launch Clean Reset Migration (2026-12-12)
-- Run once in Supabase Dashboard -> SQL Editor before public launch.
-- Removes all seeded/test posts, replies, upvotes, reports, and fake seed vote counts,
-- leaving only 4 official 2026-2027 Flashpoint Polls starting cleanly at 0 votes.

begin;

-- 1. Clear all user/seed forum content & test engagement
delete from public.war_room_reports;
delete from public.war_room_reply_upvotes;
delete from public.war_room_replies;
delete from public.war_room_upvotes;
delete from public.war_room_posts;
delete from public.prediction_votes;
delete from public.panic_votes;

-- 2. Reset all polls and seed only 4 clean official questions at 0 votes
delete from public.prediction_markets;

insert into public.prediction_markets (
  slug,
  question,
  question_ko,
  theater,
  closes_at,
  seed_yes,
  seed_no,
  is_active,
  is_community
) values
(
  'launch_me_hormuz_standoff',
  'Will a major commercial tanker seizure or naval escort clash occur in the Strait of Hormuz within 60 days?',
  '60일 내 호르무즈 해협에서 대형 유조선 나포 또는 호위함 무력 대치가 발생할까요?',
  'ME-HORMUZ',
  now() + interval '60 days',
  0,
  0,
  true,
  false
),
(
  'launch_eu_ceasefire_pact',
  'Will Ukraine and Russia sign a formal frontline freeze or ceasefire pact within 90 days?',
  '90일 내 우크라이나·러시아 전선 동결 또는 공식 휴전 협정이 타결될까요?',
  'EU-EAST',
  now() + interval '90 days',
  0,
  0,
  true,
  false
),
(
  'launch_ea_taiwan_grayzone',
  'Will China enforce a coast-guard ship boarding or full encirclement drill around Taiwan within 60 days?',
  '60일 내 중국이 대만 해협 포위 훈련 또는 해경 강제 검문을 단행할까요?',
  'EA-STRAIT',
  now() + interval '60 days',
  0,
  0,
  true,
  false
),
(
  'launch_kr_dprk_provocation',
  'Will North Korea conduct a 7th nuclear test or major West Sea NLL provocation within 90 days?',
  '90일 내 북한이 7차 핵실험 또는 서해 NLL 대형 무력 도발을 감행할까요?',
  'KR-DMZ',
  now() + interval '90 days',
  0,
  0,
  true,
  false
);

commit;
