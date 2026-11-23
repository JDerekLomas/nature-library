-- The Nature Library: hardening, November 2026. Safe to run more than once.
-- Run in the Supabase SQL editor (or `supabase db query --file supabase/003_hardening.sql --linked`).
--
-- NOTE: this Supabase project also serves other sites. Step 1 removes anonymous read access to whole rows of
-- public.profiles; any other site that reads public profiles straight from the table must switch to
-- public_profile() first (The Nature Library does, and falls back to the table while the old policy still exists).

-- 1. A public profile showed its whole row to anyone, home place and coordinates included, although the site promises
--    that places are never shown. Public readers now get the five public fields through a function, and nothing else.
create or replace function public.public_profile(p_handle text)
returns table (display_name text, handle text, avatar_url text, bio text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.display_name, p.handle, p.avatar_url, p.bio, p.created_at
  from profiles p
  where p.handle = p_handle and p.is_public
$$;
grant execute on function public.public_profile(text) to anon, authenticated;

drop policy if exists "public profiles" on public.profiles;

-- 2. Readers' photographs: the site only ever uploads re-encoded JPEGs of at most 1600 px (well under 2 MB).
--    Cap what the bucket accepts, so an account cannot be used to host arbitrary files.
update storage.buckets
set file_size_limit = 8 * 1024 * 1024,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'sightings';

-- 3. Entries are now written with an id made on the device and "insert unless already there", so a retry after a
--    dropped connection cannot duplicate a dive, an outing or a sighting. The id columns already accept a given
--    value (they only default to a random one), so nothing needs changing for that; these indexes keep the
--    per-dive and per-outing lookups fast as journals grow.
create index if not exists sightings_dive_id_idx on public.sightings (dive_id) where dive_id is not null;
create index if not exists sightings_outing_id_idx on public.sightings (outing_id) where outing_id is not null;

-- 4. Deleting a sighting now deletes its photograph too. Removing an object needs to be able to see it first, and
--    there was no policy letting a reader see their own objects, so nothing was ever removed (and no error raised).
drop policy if exists "read own photos" on storage.objects;
create policy "read own photos" on storage.objects for select to authenticated
  using (bucket_id = 'sightings' and (storage.foldername(name))[1] = auth.uid()::text);

-- 5. A reader can delete their own account from Settings (and the App Store requires that an app which creates
--    accounts can delete them). Removing the auth user cascades to the profile, sightings, outings, dives, garden,
--    activity and saved rows; the site removes the reader's photographs from storage first.
--    NOTE: accounts are shared with the other sites on this Supabase project: this deletes the reader's account for all of them.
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
