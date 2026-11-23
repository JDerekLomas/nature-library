-- The Nature Library School: institutions, classes and class journals. Safe to run more than once.
-- Everything here is new (tables and functions named school_*) except delete_my_account(), which is replaced at the
-- end so that deleting an account hands a teacher's classes on instead of destroying them.
--
-- How it is meant to be used, and why it is shaped this way:
--   * A teacher signs in with an ordinary library account, registers their institution and creates classes.
--   * Younger pupils have NO accounts. A class keeps one journal; pupils appear only as the first names or
--     table names the teacher types in (school_classes.pupils, school_observations.observer).
--   * Older students who already have their own account may join a class with its code, but only once the
--     teacher has opened that class to students (off by default).
--   * An observation has no coordinates. "Where" is the institution's own location, rounded to about a kilometre.
--   * Codes live in their own tables: a class code is readable only by that class's teacher, a staff code only by
--     the institution's owner. They are tested inside functions and can never be listed or searched.

-- ---------- codes ----------
-- ten characters from a random uuid: about a million million possibilities, written XXXXX-XXXXX
create or replace function public.school_code() returns text
language sql volatile as $$
  select upper(substr(c, 1, 5) || '-' || substr(c, 6, 5)) from (select md5(gen_random_uuid()::text) as c) x
$$;

-- ---------- institutions ----------
create table if not exists public.school_institutions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 2 and 120),
  kind text not null default 'school' check (kind in ('school', 'home', 'club', 'museum', 'park', 'other')),
  country text check (country ~ '^[A-Z]{2}$'),
  place text check (char_length(place) <= 160),
  lat double precision check (lat between -90 and 90),
  lon double precision check (lon between -180 and 180),
  created_at timestamptz not null default now()
);

create table if not exists public.school_institution_codes (
  institution_id uuid primary key references public.school_institutions on delete cascade,
  code text not null unique default public.school_code()
);

create table if not exists public.school_staff (
  institution_id uuid not null references public.school_institutions on delete cascade,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  display_name text check (char_length(display_name) <= 80),
  joined_at timestamptz not null default now(),
  primary key (institution_id, user_id)
);

-- ---------- classes ----------
create table if not exists public.school_classes (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.school_institutions on delete cascade,
  teacher_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null check (char_length(name) between 1 and 80),
  grade text not null check (grade in ('k', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12')),
  year text check (char_length(year) <= 20),
  -- labels for pupils without accounts: first names, initials or table names. Never surnames, never contact details.
  pupils text[] not null default '{}' check (cardinality(pupils) <= 60 and char_length(array_to_string(pupils, '')) <= 2400),
  archived boolean not null default false,
  -- off until the teacher switches it on for this class, having checked that the school allows it and that every
  -- student who will join is old enough to hold an account under their country's law
  students_can_join boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists school_classes_institution_idx on public.school_classes (institution_id);
create index if not exists school_classes_teacher_idx on public.school_classes (teacher_id);

create table if not exists public.school_class_codes (
  class_id uuid primary key references public.school_classes on delete cascade,
  code text not null unique default public.school_code()
);

-- students with their own accounts who joined with the class code
create table if not exists public.school_members (
  class_id uuid not null references public.school_classes on delete cascade,
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  display_name text not null check (char_length(display_name) between 1 and 40),
  joined_at timestamptz not null default now(),
  primary key (class_id, user_id)
);
create index if not exists school_members_user_idx on public.school_members (user_id);

-- ---------- what a class has done ----------
create table if not exists public.school_lessons_taught (
  class_id uuid not null references public.school_classes on delete cascade,
  lesson text not null check (lesson ~ '^g(k|[0-9]{1,2})-u[0-9]-l[0-9]-[a-z0-9-]{1,60}$'),
  taught_on date not null default current_date,
  notes text check (char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  primary key (class_id, lesson)
);

-- the class journal: what was seen, by whom (a label), on which day. No coordinates, no photographs of the class's own.
create table if not exists public.school_observations (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.school_classes on delete cascade,
  created_by uuid references auth.users on delete set null default auth.uid(),
  observer text check (char_length(observer) <= 40),
  lesson text check (lesson ~ '^g(k|[0-9]{1,2})-u[0-9]-l[0-9]-[a-z0-9-]{1,60}$'),
  inat_id integer check (inat_id > 0),
  sci text not null check (char_length(sci) between 1 and 160),
  common text check (char_length(common) <= 160),
  grp text not null default 'other' check (grp in ('bird', 'mammal', 'fish', 'reptile', 'amphibian', 'insect', 'mollusc', 'arachnid', 'animal', 'plant', 'fungus', 'other')),
  -- the species' reference picture, from iNaturalist only: the journal can never be made to load an image from elsewhere
  img text check (char_length(img) <= 500 and img ~ '^https://(inaturalist-open-data\.s3\.amazonaws\.com|static\.inaturalist\.org)/[^\s"''<>]+$'),
  seen_on date not null default current_date check (seen_on <= current_date + 1),
  count integer check (count > 0 and count < 100000),
  habitat text check (char_length(habitat) <= 80),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists school_observations_class_idx on public.school_observations (class_id, seen_on desc);

-- ---------- who may see what ----------
-- These helpers run as the owner, so a policy can ask "is this person staff here?" without that question
-- itself being subject to the policies (which would loop).
create or replace function public.school_is_staff(p_institution uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from school_institutions i where i.id = p_institution and i.owner_id = auth.uid())
      or exists (select 1 from school_staff s where s.institution_id = p_institution and s.user_id = auth.uid())
$$;

create or replace function public.school_owns(p_institution uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from school_institutions i where i.id = p_institution and i.owner_id = auth.uid())
$$;

-- the class's own teacher, for as long as they are still on the institution's staff; or whoever registered the institution
create or replace function public.school_teaches(p_class uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from school_classes c join school_institutions i on i.id = c.institution_id
    where c.id = p_class
      and (i.owner_id = auth.uid()
        or (c.teacher_id = auth.uid() and exists (select 1 from school_staff s where s.institution_id = c.institution_id and s.user_id = auth.uid())))
  )
$$;

create or replace function public.school_in_class(p_class uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.school_teaches(p_class)
      or exists (select 1 from school_members m where m.class_id = p_class and m.user_id = auth.uid())
$$;

alter table public.school_institutions enable row level security;
alter table public.school_institution_codes enable row level security;
alter table public.school_staff enable row level security;
alter table public.school_classes enable row level security;
alter table public.school_class_codes enable row level security;
alter table public.school_members enable row level security;
alter table public.school_lessons_taught enable row level security;
alter table public.school_observations enable row level security;

-- institutions: seen by their staff; changed only by whoever registered them
-- (the owner is named outright as well: a row just inserted must be visible to the statement that returns it)
drop policy if exists "staff read" on public.school_institutions;
create policy "staff read" on public.school_institutions for select to authenticated using (owner_id = auth.uid() or public.school_is_staff(id));
drop policy if exists "register" on public.school_institutions;
create policy "register" on public.school_institutions for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "owner update" on public.school_institutions;
create policy "owner update" on public.school_institutions for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "owner delete" on public.school_institutions;
create policy "owner delete" on public.school_institutions for delete to authenticated using (owner_id = auth.uid());

-- the staff code: the owner's to read and to hand out
drop policy if exists "owner reads code" on public.school_institution_codes;
create policy "owner reads code" on public.school_institution_codes for select to authenticated using (public.school_owns(institution_id));

-- staff: colleagues see each other; joining goes through school_join_staff(); leaving is one's own choice or the owner's
drop policy if exists "colleagues read" on public.school_staff;
create policy "colleagues read" on public.school_staff for select to authenticated using (public.school_is_staff(institution_id));
drop policy if exists "leave or remove" on public.school_staff;
create policy "leave or remove" on public.school_staff for delete to authenticated
  using (user_id = auth.uid() or public.school_owns(institution_id));

-- classes: seen by their teacher, their members and the institution's staff; made by staff; changed by their teacher
drop policy if exists "class read" on public.school_classes;
create policy "class read" on public.school_classes for select to authenticated
  using (teacher_id = auth.uid() or public.school_in_class(id) or public.school_is_staff(institution_id));
drop policy if exists "class create" on public.school_classes;
create policy "class create" on public.school_classes for insert to authenticated
  with check (teacher_id = auth.uid() and public.school_is_staff(institution_id));
drop policy if exists "class update" on public.school_classes;
create policy "class update" on public.school_classes for update to authenticated
  using (public.school_teaches(id)) with check (public.school_is_staff(institution_id));
drop policy if exists "class delete" on public.school_classes;
create policy "class delete" on public.school_classes for delete to authenticated using (public.school_teaches(id));

-- the class code: only the class's teacher (or the institution's owner) may read it
drop policy if exists "teacher reads code" on public.school_class_codes;
create policy "teacher reads code" on public.school_class_codes for select to authenticated using (public.school_teaches(class_id));

-- members: a student sees their own membership, a teacher sees the class's; joining goes through school_join_class()
drop policy if exists "member read" on public.school_members;
create policy "member read" on public.school_members for select to authenticated
  using (user_id = auth.uid() or public.school_teaches(class_id));
drop policy if exists "member leave" on public.school_members;
create policy "member leave" on public.school_members for delete to authenticated
  using (user_id = auth.uid() or public.school_teaches(class_id));

-- lessons taught: the class reads, the teacher writes
drop policy if exists "taught read" on public.school_lessons_taught;
create policy "taught read" on public.school_lessons_taught for select to authenticated using (public.school_in_class(class_id));
drop policy if exists "taught write" on public.school_lessons_taught;
create policy "taught write" on public.school_lessons_taught for all to authenticated
  using (public.school_teaches(class_id)) with check (public.school_teaches(class_id));

-- observations: the class reads and adds; a student may remove their own; only the teacher may change an entry
drop policy if exists "journal read" on public.school_observations;
create policy "journal read" on public.school_observations for select to authenticated using (public.school_in_class(class_id));
drop policy if exists "journal add" on public.school_observations;
create policy "journal add" on public.school_observations for insert to authenticated
  with check (created_by = auth.uid() and public.school_in_class(class_id));
drop policy if exists "journal change" on public.school_observations;
create policy "journal change" on public.school_observations for update to authenticated
  using (public.school_teaches(class_id)) with check (public.school_teaches(class_id));
drop policy if exists "journal remove" on public.school_observations;
create policy "journal remove" on public.school_observations for delete to authenticated
  using (created_by = auth.uid() or public.school_teaches(class_id));

-- ---------- rules the policies cannot express ----------
-- an institution's position is kept to two decimal places (about a kilometre) whatever was sent
create or replace function public.school_institution_before() returns trigger
language plpgsql as $$
begin
  new.lat := round(new.lat::numeric, 2);
  new.lon := round(new.lon::numeric, 2);
  return new;
end $$;
drop trigger if exists school_institution_before on public.school_institutions;
create trigger school_institution_before before insert or update on public.school_institutions
  for each row execute function public.school_institution_before();

-- whoever registers an institution is its first member of staff, and it gets its staff code
create or replace function public.school_institution_after() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into school_staff (institution_id, user_id) values (new.id, new.owner_id) on conflict do nothing;
  insert into school_institution_codes (institution_id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists school_owner_is_staff on public.school_institutions;
drop trigger if exists school_institution_after on public.school_institutions;
create trigger school_institution_after after insert on public.school_institutions
  for each row execute function public.school_institution_after();

-- every class gets its code
create or replace function public.school_class_after() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into school_class_codes (class_id) values (new.id) on conflict do nothing;
  return new;
end $$;
drop trigger if exists school_class_after on public.school_classes;
create trigger school_class_after after insert on public.school_classes
  for each row execute function public.school_class_after();

-- a class stays in its institution, and only the institution's owner may hand it to another teacher (who must be staff).
-- The functions below that reassign classes when someone leaves set school.reassign for the length of their transaction.
create or replace function public.school_class_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.institution_id is distinct from old.institution_id then
    raise exception 'a class cannot be moved to another institution';
  end if;
  if new.teacher_id is distinct from old.teacher_id and coalesce(current_setting('school.reassign', true), '') <> 'on' then
    if not public.school_owns(old.institution_id) then
      raise exception 'only whoever registered the institution can hand a class to another teacher';
    end if;
    if not exists (select 1 from school_staff s where s.institution_id = new.institution_id and s.user_id = new.teacher_id) then
      raise exception 'the new teacher must be on the institution''s staff';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists school_class_guard on public.school_classes;
create trigger school_class_guard before update on public.school_classes
  for each row execute function public.school_class_guard();

-- when a colleague leaves or is removed, their classes pass to whoever registered the institution: the pupils' work stays
create or replace function public.school_staff_left() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_owner uuid;
begin
  select owner_id into v_owner from school_institutions where id = old.institution_id;
  if v_owner is not null and v_owner <> old.user_id then
    perform set_config('school.reassign', 'on', true);
    update school_classes set teacher_id = v_owner where institution_id = old.institution_id and teacher_id = old.user_id;
    perform set_config('school.reassign', '', true);
  end if;
  return old;
end $$;
drop trigger if exists school_staff_left on public.school_staff;
create trigger school_staff_left after delete on public.school_staff
  for each row execute function public.school_staff_left();

-- an entry written by a student is signed with the name they joined under, whatever the request said;
-- and a class journal has a ceiling, so it cannot be flooded
create or replace function public.school_observation_before() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.school_teaches(new.class_id) then
    select m.display_name into new.observer from school_members m where m.class_id = new.class_id and m.user_id = auth.uid();
  end if;
  if (select count(*) from school_observations o where o.class_id = new.class_id) >= 20000 then
    raise exception 'this class journal is full';
  end if;
  return new;
end $$;
drop trigger if exists school_observation_before on public.school_observations;
create trigger school_observation_before before insert on public.school_observations
  for each row execute function public.school_observation_before();

-- ---------- joining, by code ----------
-- a colleague joins an institution with its staff code
create or replace function public.school_join_staff(p_code text, p_name text default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select institution_id into v_id from school_institution_codes where code = upper(trim(p_code));
  if v_id is null then raise exception 'no institution has that code'; end if;
  insert into school_staff (institution_id, user_id, display_name) values (v_id, auth.uid(), nullif(left(trim(p_name), 80), ''))
  on conflict (institution_id, user_id) do update set display_name = coalesce(excluded.display_name, school_staff.display_name);
  return v_id;
end $$;

-- a student with their own account joins a class with its code
create or replace function public.school_join_class(p_code text, p_name text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if char_length(trim(coalesce(p_name, ''))) < 1 then raise exception 'a name is needed'; end if;
  select k.class_id into v_id from school_class_codes k join school_classes c on c.id = k.class_id
  where k.code = upper(trim(p_code)) and not c.archived;
  if v_id is null then raise exception 'no class has that code'; end if;
  if not (select students_can_join from school_classes where id = v_id) then
    raise exception 'this class is not open to students joining: ask your teacher';
  end if;
  insert into school_members (class_id, user_id, display_name) values (v_id, auth.uid(), left(trim(p_name), 40))
  on conflict (class_id, user_id) do update set display_name = excluded.display_name;
  return v_id;
end $$;

-- new codes, when the old ones have been shared too widely or a colleague has left
create or replace function public.school_new_class_code(p_class uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_code text;
begin
  if not public.school_teaches(p_class) then raise exception 'not your class'; end if;
  v_code := public.school_code();
  update school_class_codes set code = v_code where class_id = p_class;
  return v_code;
end $$;

create or replace function public.school_new_staff_code(p_institution uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_code text;
begin
  if not public.school_owns(p_institution) then raise exception 'not your institution'; end if;
  v_code := public.school_code();
  update school_institution_codes set code = v_code where institution_id = p_institution;
  return v_code;
end $$;

-- where a class is, for its members: the institution's name, town and rounded position, and nothing else about it
create or replace function public.school_class_place(p_class uuid)
returns table (institution text, place text, lat double precision, lon double precision)
language sql stable security definer set search_path = public, pg_temp as $$
  select i.name, i.place, round(i.lat::numeric, 2)::double precision, round(i.lon::numeric, 2)::double precision
  from school_classes c join school_institutions i on i.id = c.institution_id
  where c.id = p_class and public.school_in_class(p_class)
$$;

-- ---------- leaving for good ----------
-- Deleting an account must not take other people's work with it:
--   * an institution its owner leaves passes to the longest-standing colleague, if there is one;
--   * a teacher's classes elsewhere pass to that institution's owner;
--   * a student's name comes off the entries they wrote (the entries stay in the class journal, unsigned).
-- Only an institution with no other staff is deleted, with its classes, along with its owner's account.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_me uuid := auth.uid();
  v_inst record;
  v_next uuid;
begin
  if v_me is null then
    raise exception 'not signed in';
  end if;
  perform set_config('school.reassign', 'on', true);
  for v_inst in select id from school_institutions where owner_id = v_me loop
    select s.user_id into v_next from school_staff s where s.institution_id = v_inst.id and s.user_id <> v_me order by s.joined_at limit 1;
    if v_next is not null then
      update school_institutions set owner_id = v_next where id = v_inst.id;
      update school_classes set teacher_id = v_next where institution_id = v_inst.id and teacher_id = v_me;
    end if;
  end loop;
  update school_classes c set teacher_id = i.owner_id from school_institutions i
  where i.id = c.institution_id and c.teacher_id = v_me and i.owner_id <> v_me;
  update school_observations o set observer = null
  where o.created_by = v_me and exists (select 1 from school_members m where m.class_id = o.class_id and m.user_id = v_me);
  perform set_config('school.reassign', '', true);
  delete from auth.users where id = v_me;
end $$;

-- ---------- who may call and reach what ----------
revoke all on function public.school_code(), public.school_is_staff(uuid), public.school_owns(uuid), public.school_teaches(uuid),
  public.school_in_class(uuid), public.school_join_staff(text, text), public.school_join_class(text, text),
  public.school_new_class_code(uuid), public.school_new_staff_code(uuid), public.school_class_place(uuid),
  public.delete_my_account() from public, anon;
grant execute on function public.school_is_staff(uuid), public.school_owns(uuid), public.school_teaches(uuid),
  public.school_in_class(uuid), public.school_join_staff(text, text), public.school_join_class(text, text),
  public.school_new_class_code(uuid), public.school_new_staff_code(uuid), public.school_class_place(uuid),
  public.delete_my_account() to authenticated;

-- the tables are reached only by signed-in people, and only through the policies above. Codes can be read (by those
-- the policies allow) but never written directly; staff and membership rows are made only by the functions above.
revoke all on public.school_institutions, public.school_institution_codes, public.school_staff, public.school_classes,
  public.school_class_codes, public.school_members, public.school_lessons_taught, public.school_observations from anon, authenticated;
grant select, insert, update, delete on public.school_institutions, public.school_classes,
  public.school_lessons_taught, public.school_observations to authenticated;
grant select on public.school_institution_codes, public.school_class_codes to authenticated;
grant select, delete on public.school_staff, public.school_members to authenticated;
