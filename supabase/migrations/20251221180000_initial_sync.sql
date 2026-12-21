-- DeutschLesen cloud sync (run in Supabase SQL editor or via CLI)

create table public.texts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id text not null,
  title text not null,
  body text not null,
  source text,
  progress_char integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, client_id)
);

create table public.vocab (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id text not null,
  text_client_id text,
  word text not null,
  lemma text not null,
  display text not null,
  sentence text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, client_id)
);

create index vocab_user_lemma_idx on public.vocab (user_id, lemma);

create table public.known_words (
  user_id uuid not null references auth.users (id) on delete cascade,
  lemma text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, lemma)
);

create table public.review_state (
  user_id uuid not null references auth.users (id) on delete cascade,
  lemma text not null,
  due timestamptz not null,
  interval_days integer not null default 0,
  ease real not null default 2.5,
  reps integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, lemma)
);

alter table public.texts enable row level security;
alter table public.vocab enable row level security;
alter table public.known_words enable row level security;
alter table public.review_state enable row level security;

create policy "texts_select_own" on public.texts for select using (auth.uid() = user_id);
create policy "texts_insert_own" on public.texts for insert with check (auth.uid() = user_id);
create policy "texts_update_own" on public.texts for update using (auth.uid() = user_id);
create policy "texts_delete_own" on public.texts for delete using (auth.uid() = user_id);

create policy "vocab_select_own" on public.vocab for select using (auth.uid() = user_id);
create policy "vocab_insert_own" on public.vocab for insert with check (auth.uid() = user_id);
create policy "vocab_update_own" on public.vocab for update using (auth.uid() = user_id);
create policy "vocab_delete_own" on public.vocab for delete using (auth.uid() = user_id);

create policy "known_words_select_own" on public.known_words for select using (auth.uid() = user_id);
create policy "known_words_insert_own" on public.known_words for insert with check (auth.uid() = user_id);
create policy "known_words_update_own" on public.known_words for update using (auth.uid() = user_id);
create policy "known_words_delete_own" on public.known_words for delete using (auth.uid() = user_id);

create policy "review_state_select_own" on public.review_state for select using (auth.uid() = user_id);
create policy "review_state_insert_own" on public.review_state for insert with check (auth.uid() = user_id);
create policy "review_state_update_own" on public.review_state for update using (auth.uid() = user_id);
create policy "review_state_delete_own" on public.review_state for delete using (auth.uid() = user_id);