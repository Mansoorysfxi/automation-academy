-- Run this once in Supabase → SQL Editor → New query → Run.
-- Creates one row of progress per user, readable and writable only by that user.

create table if not exists public.progress (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.progress enable row level security;

drop policy if exists "Users read own progress"   on public.progress;
drop policy if exists "Users insert own progress" on public.progress;
drop policy if exists "Users update own progress" on public.progress;

create policy "Users read own progress" on public.progress
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users insert own progress" on public.progress
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users update own progress" on public.progress
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update on public.progress to authenticated;
