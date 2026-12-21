-- Per-user reading progress for curated stories (keyed by story slug).
-- Run this in Supabase SQL editor after the initial migration.
-- The legacy public.texts table is unused by the app; you may drop it later if empty.

create table if not exists public.reading_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  story_slug text not null,
  progress_char integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, story_slug)
);

alter table public.reading_progress enable row level security;

create policy "reading_progress_select_own"
  on public.reading_progress for select
  using (auth.uid() = user_id);

create policy "reading_progress_insert_own"
  on public.reading_progress for insert
  with check (auth.uid() = user_id);

create policy "reading_progress_update_own"
  on public.reading_progress for update
  using (auth.uid() = user_id);

create policy "reading_progress_delete_own"
  on public.reading_progress for delete
  using (auth.uid() = user_id);

-- Optional: migrate progress from texts.client_id -> reading_progress.story_slug
-- insert into public.reading_progress (user_id, story_slug, progress_char, updated_at)
-- select user_id, client_id, progress_char, updated_at from public.texts
-- on conflict (user_id, story_slug) do update
--   set progress_char = excluded.progress_char,
--       updated_at = excluded.updated_at
--   where excluded.updated_at > public.reading_progress.updated_at;

-- Optional: point vocab at story slugs (was text_client_id)
-- update public.vocab set text_client_id = client_id where text_client_id is null;