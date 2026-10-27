-- Things a reader keeps: remedies for their medicine cabinet, plants and species to look for or grow.
create table if not exists public.saved (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  kind text not null check (kind in ('remedy','species')),
  ref text not null,            -- remedy slug, codex slug, or "inat:<id>"
  title text not null,
  sci text,
  img text,
  href text not null,
  note text check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  unique (user_id, kind, ref)
);
alter table public.saved enable row level security;
drop policy if exists "own rows" on public.saved;
create policy "own rows" on public.saved for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
