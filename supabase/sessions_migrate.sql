-- =========================================================
-- Sessions table migration
-- Run once in: Supabase Dashboard → SQL Editor → New query
--
-- The scorer already has a `sessions` table used for email
-- notes (venue_code, match_date, session_note). This extends
-- it to also hold bookable session data for the website.
-- Existing rows and all existing code are unaffected.
-- =========================================================

-- Add new columns (safe to re-run; each is IF NOT EXISTS)
alter table public.sessions
  add column if not exists id               uuid    default gen_random_uuid(),
  add column if not exists code             text,
  add column if not exists venue_key        text,
  add column if not exists starts_at        timestamptz,
  add column if not exists ends_at          timestamptz,
  add column if not exists price_pence      int,
  add column if not exists capacity         int     default 12,
  add column if not exists sumup_product_name text,
  add column if not exists sumup_url        text,
  add column if not exists status           text    default 'open',
  add column if not exists created_at       timestamptz default now();

-- Unique constraint on session code (nulls are fine for old note-only rows)
alter table public.sessions
  drop constraint if exists sessions_code_key;
alter table public.sessions
  add  constraint sessions_code_key unique (code);

-- Index for the upcoming-sessions query
create index if not exists sessions_starts_at_idx
  on public.sessions (starts_at);

-- RLS (enable and add policies so the website anon key can read sessions)
alter table public.sessions enable row level security;

drop policy if exists "anon_read"   on public.sessions;
drop policy if exists "auth_all"    on public.sessions;
drop policy if exists "service_all" on public.sessions;

create policy "anon_read" on public.sessions
  for select to anon using (true);

create policy "auth_all" on public.sessions
  for all to authenticated using (true) with check (true);

create policy "service_all" on public.sessions
  for all to service_role using (true);

grant select                           on public.sessions to anon;
grant select, insert, update, delete   on public.sessions to authenticated;
grant select, insert, update, delete   on public.sessions to service_role;

notify pgrst, 'reload schema';
