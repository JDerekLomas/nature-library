-- The Nature Library: readers' accounts, field journals, logs and gardens.
-- Every table is private to its owner (row-level security); a profile marked public
-- exposes its collection through public_collection(), never exact places.

create extension if not exists "pgcrypto";

-- ---------- profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  handle text unique check (handle ~ '^[a-z0-9_]{3,24}$'),
  display_name text,
  avatar_url text,
  bio text check (char_length(bio) <= 400),
  home_place text,
  home_lat double precision,
  home_lon double precision,
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);

-- a profile row for every new account, named from Google or the email
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- birding outings (a checklist: one place, one stretch of time) ----------
create table if not exists public.outings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  place text,
  lat double precision,
  lon double precision,
  started_at timestamptz not null default now(),
  duration_min integer check (duration_min >= 0),
  distance_km numeric(6,2) check (distance_km >= 0),
  protocol text not null default 'traveling' check (protocol in ('stationary','traveling','incidental')),
  complete boolean not null default true,  -- "I reported every species I could identify"
  notes text,
  created_at timestamptz not null default now()
);

-- ---------- dives ----------
create table if not exists public.dives (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  site text not null,
  lat double precision,
  lon double precision,
  dived_at timestamptz not null default now(),
  max_depth_m numeric(5,1) check (max_depth_m >= 0),
  duration_min integer check (duration_min >= 0),
  water_temp_c numeric(4,1),
  visibility_m numeric(5,1) check (visibility_m >= 0),
  entry text check (entry in ('shore','boat','liveaboard')),
  kind text check (kind in ('scuba','freedive','snorkel')) default 'scuba',
  gas text,
  buddy text,
  rating smallint check (rating between 1 and 5),
  notes text,
  created_at timestamptz not null default now()
);

-- ---------- sightings: every living thing a reader has seen ----------
create table if not exists public.sightings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  inat_id integer,                       -- iNaturalist taxon id: the key that joins sightings into a collection
  sci text not null,                     -- scientific name
  common text,
  slug text,                             -- codex slug when the library has a sheet
  grp text not null default 'other',     -- bird | mammal | fish | reptile | amphibian | insect | mollusc | arachnid | animal | plant | fungus | other
  img text,                              -- a photo of the species (not the reader's)
  observations integer,                  -- iNaturalist observation count at the time: the rarity of the find
  iucn text,
  seen_at timestamptz not null default now(),
  place text,
  lat double precision,
  lon double precision,
  count integer check (count > 0),
  notes text,
  photo_url text,                        -- the reader's own photo, in storage
  source text not null default 'journal' check (source in ('journal','outing','dive','identify','garden')),
  outing_id uuid references public.outings on delete cascade,
  dive_id uuid references public.dives on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists sightings_user_idx on public.sightings (user_id, seen_at desc);
create index if not exists sightings_taxon_idx on public.sightings (user_id, inat_id);

-- ---------- the reader's garden ----------
create table if not exists public.garden_plants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  slug text,
  inat_id integer,
  sci text not null,
  common text,
  img text,
  status text not null default 'planned' check (status in ('planned','sown','growing','harvested','lost')),
  planted_at date,
  bed text,
  notes text,
  created_at timestamptz not null default now(),
  unique (user_id, sci)
);

-- ---------- things done in the library (identify, reading, ...) that earn badges ----------
create table if not exists public.activity (
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  kind text not null,      -- identify | herball | apothecary | shelf | exhibition | species
  ref text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, kind, ref)
);

-- ---------- row-level security: each reader sees only their own rows ----------
alter table public.profiles enable row level security;
alter table public.outings enable row level security;
alter table public.dives enable row level security;
alter table public.sightings enable row level security;
alter table public.garden_plants enable row level security;
alter table public.activity enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles for all using (auth.uid() = id) with check (auth.uid() = id);
-- no table-level policy for public profiles: a row holds the reader's home place. Public fields go through public_profile().
drop policy if exists "public profiles" on public.profiles;

do $$ declare t text; begin
  foreach t in array array['outings','dives','sightings','garden_plants','activity'] loop
    execute format('drop policy if exists "own rows" on public.%I', t);
    execute format('create policy "own rows" on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

-- ---------- a public naturalist's collection: species and first dates, no places ----------
create or replace function public.public_collection(p_handle text)
returns table (inat_id integer, sci text, common text, slug text, grp text, img text, observations integer, iucn text, first_seen timestamptz, times bigint)
language sql stable security definer set search_path = public as $$
  select s.inat_id, min(s.sci), min(s.common), min(s.slug), min(s.grp), min(s.img), min(s.observations), min(s.iucn), min(s.seen_at), count(*)
  from sightings s join profiles p on p.id = s.user_id
  where p.handle = p_handle and p.is_public
  group by s.inat_id, case when s.inat_id is null then s.sci end
$$;

create or replace function public.public_profile(p_handle text)
returns table (display_name text, handle text, avatar_url text, bio text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.display_name, p.handle, p.avatar_url, p.bio, p.created_at
  from profiles p
  where p.handle = p_handle and p.is_public
$$;

create or replace function public.public_counts(p_handle text)
returns table (dives bigint, outings bigint, plants bigint)
language sql stable security definer set search_path = public as $$
  select (select count(*) from dives d where d.user_id = p.id),
         (select count(*) from outings o where o.user_id = p.id),
         (select count(*) from garden_plants g where g.user_id = p.id)
  from profiles p where p.handle = p_handle and p.is_public
$$;

grant execute on function public.public_collection(text) to anon, authenticated;
grant execute on function public.public_counts(text) to anon, authenticated;
grant execute on function public.public_profile(text) to anon, authenticated;

-- ---------- leaving: a reader deletes their own account (everything of theirs cascades from auth.users) ----------
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------- readers' own photographs ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sightings', 'sightings', true, 8 * 1024 * 1024, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "upload own photos" on storage.objects;
create policy "upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'sightings' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "read own photos" on storage.objects;
create policy "read own photos" on storage.objects for select to authenticated
  using (bucket_id = 'sightings' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "delete own photos" on storage.objects;
create policy "delete own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'sightings' and (storage.foldername(name))[1] = auth.uid()::text);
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
