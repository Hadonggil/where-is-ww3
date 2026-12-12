-- User Feedback Collection Table (v6)
-- Public insert (anon + authenticated), admin-only read via Supabase Dashboard/service_role.

create table if not exists public.user_feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  category text not null check (category in ('bug', 'feature', 'data', 'shelter', 'other')),
  message text not null check (char_length(trim(message)) between 10 and 1500),
  contact_email text check (contact_email is null or char_length(contact_email) <= 160),
  page_tab text check (page_tab is null or char_length(page_tab) <= 60),
  lang text check (lang is null or char_length(lang) <= 16),
  app_url text check (app_url is null or char_length(app_url) <= 400),
  voter_key text check (voter_key is null or char_length(voter_key) <= 128),
  user_id uuid references auth.users(id) on delete set null
);

alter table public.user_feedback enable row level security;

drop policy if exists "Anyone can submit feedback" on public.user_feedback;
create policy "Anyone can submit feedback"
  on public.user_feedback
  for insert
  to anon, authenticated
  with check (
    char_length(trim(message)) between 10 and 1500
    and category in ('bug', 'feature', 'data', 'shelter', 'other')
  );

-- No SELECT / UPDATE / DELETE policies for anon/authenticated:
-- Feedback (and optional contact email) is readable only in Supabase Dashboard / service_role.
create index if not exists idx_user_feedback_created_at on public.user_feedback (created_at desc);
create index if not exists idx_user_feedback_category on public.user_feedback (category);
