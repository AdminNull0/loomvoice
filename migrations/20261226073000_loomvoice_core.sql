-- LoomVoice Core Schema — AWS Amplify Gen 3 Managed PostgreSQL 17
-- Compliant with official Amplify Gen 3 skill rules:
--   * 14-digit UTC timestamp filename
--   * owner_id is TEXT (matching auth.uid() / auth."user"(id))
--   * Explicit GRANTs + RLS + policies using (select auth.uid())
--   * SECURITY DEFINER functions use SET search_path = '' with schema-qualified names

create extension if not exists vector;
create extension if not exists pg_trgm;

-- 1. Primary Tapestry Table
create table public.tapestries (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,79}$'),
  title              text not null check (char_length(title) between 2 and 80),
  story              text not null default '' check (char_length(story) <= 400),
  shafts             integer not null default 8 check (shafts in (4, 8)),
  palette            text not null default 'indigo-linen' check (
    palette in ('indigo-linen', 'oaxaca-cochineal', 'weld-slate', 'woad-terracotta')
  ),
  visibility         text not null default 'public' check (visibility in ('public', 'unlisted', 'private')),
  open_to_invite     boolean not null default false,
  invite_code_hash   text,
  owner_id           text default auth.uid(),
  harmonic_embedding public.vector(16),
  thread_count       integer not null default 0 check (thread_count >= 0 and thread_count <= 64),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index tapestries_owner_idx on public.tapestries (owner_id);
create index tapestries_public_recent_idx on public.tapestries (created_at desc) where visibility = 'public';
create index tapestries_title_trgm_idx on public.tapestries using gin (title public.gin_trgm_ops);
create index tapestries_harmonic_vec_idx on public.tapestries using hnsw (harmonic_embedding public.vector_cosine_ops);

-- 2. Ordered Woven Threads (Horizontal Acoustic Bands)
create table public.tapestry_threads (
  id               uuid primary key default gen_random_uuid(),
  tapestry_id      uuid not null references public.tapestries(id) on delete cascade,
  band_index       integer not null check (band_index >= 0 and band_index < 64),
  contributor_name text not null default 'Anonymous Weaver' check (char_length(contributor_name) between 1 and 48),
  source_mode      text not null check (source_mode in ('voice', 'text', 'preset')),
  phrase_excerpt   text not null default '' check (char_length(phrase_excerpt) <= 160),
  weave_structure  text not null check (
    weave_structure in ('Plain Tabby', '2/2 Twill', 'Pointed Herringbone', 'Rosepath Overshot', 'Broken Twill')
  ),
  warp_density     integer not null default 48 check (warp_density between 16 and 64),
  dominant_hz      real not null check (dominant_hz >= 60 and dominant_hz <= 2000),
  spectrum_16      double precision[] not null check (array_length(spectrum_16, 1) = 16),
  draft_meta       jsonb not null default '{}'::jsonb,
  created_at       timestamptz not null default now(),
  unique (tapestry_id, band_index)
);

create index tapestry_threads_lookup_idx on public.tapestry_threads (tapestry_id, band_index asc);

-- 3. Strict Row Level Security & Least-Privilege Grants
alter table public.tapestries enable row level security;
alter table public.tapestry_threads enable row level security;

-- Public museum gallery view (never exposes invite_code_hash or private rows)
create view public.public_tapestries
  with (security_invoker = true) as
  select
    id, slug, title, story, shafts, palette, visibility,
    open_to_invite, harmonic_embedding, thread_count, created_at, updated_at
  from public.tapestries
  where visibility = 'public';

-- Grants (Data API denies by default without explicit grants)
grant select (id, slug, title, story, shafts, palette, visibility, open_to_invite, harmonic_embedding, thread_count, created_at, updated_at)
  on public.tapestries to anon, authenticated;
grant select (id, slug, title, story, shafts, palette, visibility, open_to_invite, owner_id, harmonic_embedding, thread_count, created_at, updated_at)
  on public.tapestries to authenticated;
grant update (title, story, palette, visibility, open_to_invite, updated_at)
  on public.tapestries to authenticated;
grant delete on public.tapestries to authenticated;
grant select on public.public_tapestries to anon, authenticated;
grant select on public.tapestry_threads to anon, authenticated;

-- RLS Policies
create policy "tapestries_select_public_anon" on public.tapestries for select
  to anon using (visibility = 'public');

create policy "tapestries_select_public_or_own" on public.tapestries for select
  to authenticated using (visibility = 'public' or (select auth.uid()) = owner_id);

create policy "tapestries_update_own" on public.tapestries for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

create policy "tapestries_delete_own" on public.tapestries for delete
  to authenticated using ((select auth.uid()) = owner_id);

create policy "threads_select_public_anon" on public.tapestry_threads for select
  to anon using (
    exists (
      select 1 from public.tapestries t
      where t.id = tapestry_threads.tapestry_id and t.visibility = 'public'
    )
  );

create policy "threads_select_public_or_own" on public.tapestry_threads for select
  to authenticated using (
    exists (
      select 1 from public.tapestries t
      where t.id = tapestry_threads.tapestry_id
        and (t.visibility = 'public' or (select auth.uid()) = t.owner_id)
    )
  );

-- 4. Private Schema for Internal Definer Helper (not served by /rest/rpc)
create schema if not exists private;

create or replace function private.recompute_tapestry_centroid(p_tapestry_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_vec double precision[];
  v_count integer;
begin
  select count(*)::integer into v_count
  from public.tapestry_threads
  where tapestry_id = p_tapestry_id;

  if v_count > 0 then
    select array(
      select avg(t.spectrum_16[i])::double precision
      from generate_series(1, 16) as i
      join public.tapestry_threads t on t.tapestry_id = p_tapestry_id
      group by i
      order by i
    ) into v_vec;

    update public.tapestries
    set harmonic_embedding = (v_vec::real[])::public.vector(16),
        thread_count = v_count,
        updated_at = now()
    where id = p_tapestry_id;
  else
    update public.tapestries
    set thread_count = 0,
        updated_at = now()
    where id = p_tapestry_id;
  end if;
end;
$$;

-- 5. Atomic RPC: Create Tapestry + First Woven Band (returns raw invite_code ONCE)
create or replace function public.create_tapestry_with_first_thread(
  p_slug text,
  p_title text,
  p_story text,
  p_shafts integer,
  p_palette text,
  p_visibility text,
  p_open_to_invite boolean,
  p_contributor_name text,
  p_source_mode text,
  p_phrase_excerpt text,
  p_weave_structure text,
  p_warp_density integer,
  p_dominant_hz real,
  p_spectrum_16 double precision[],
  p_draft_meta jsonb default '{}'::jsonb
)
returns table(tapestry_id uuid, slug text, invite_code text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid text := (select auth.uid());
  v_vis text := coalesce(p_visibility, 'public');
  v_tid uuid;
  v_raw_code text := null;
  v_hash text := null;
begin
  if array_length(p_spectrum_16, 1) is distinct from 16 then
    raise exception 'spectrum_16 must contain exactly 16 values' using errcode = '22023';
  end if;

  if v_vis = 'private' and v_uid is null then
    raise exception 'Authentication required for private tapestries' using errcode = '42501';
  end if;

  if coalesce(p_open_to_invite, false) then
    v_raw_code := upper(substring(replace(pg_catalog.gen_random_uuid()::text, '-', '') from 1 for 10));
    v_hash := pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(v_raw_code, 'UTF8')), 'hex');
  end if;

  insert into public.tapestries (
    slug, title, story, shafts, palette, visibility,
    open_to_invite, invite_code_hash, owner_id, harmonic_embedding, thread_count
  )
  values (
    lower(trim(p_slug)),
    trim(p_title),
    coalesce(trim(p_story), ''),
    p_shafts,
    p_palette,
    v_vis,
    coalesce(p_open_to_invite, false),
    v_hash,
    v_uid,
    (p_spectrum_16::real[])::public.vector(16),
    1
  )
  returning id into v_tid;

  insert into public.tapestry_threads (
    tapestry_id, band_index, contributor_name, source_mode, phrase_excerpt,
    weave_structure, warp_density, dominant_hz, spectrum_16, draft_meta
  )
  values (
    v_tid, 0, trim(p_contributor_name), p_source_mode, coalesce(trim(p_phrase_excerpt), ''),
    p_weave_structure, p_warp_density, p_dominant_hz, p_spectrum_16, coalesce(p_draft_meta, '{}'::jsonb)
  );

  return query select v_tid, lower(trim(p_slug)), v_raw_code;
end;
$$;

-- 6. Atomic RPC: Append Collaborative Band (verifies SHA-256 invite hash or owner auth)
create or replace function public.append_thread_atomic(
  p_slug text,
  p_invite_code text,
  p_contributor_name text,
  p_source_mode text,
  p_phrase_excerpt text,
  p_weave_structure text,
  p_warp_density integer,
  p_dominant_hz real,
  p_spectrum_16 double precision[],
  p_draft_meta jsonb default '{}'::jsonb
)
returns table(band_index integer, new_thread_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid text := (select auth.uid());
  v_t public.tapestries%rowtype;
  v_next_idx integer;
  v_is_owner boolean;
  v_valid_code boolean;
begin
  if array_length(p_spectrum_16, 1) is distinct from 16 then
    raise exception 'spectrum_16 must contain exactly 16 values' using errcode = '22023';
  end if;

  select * into v_t
  from public.tapestries
  where slug = lower(trim(p_slug))
  for update;

  if not found then
    raise exception 'Tapestry not found' using errcode = 'P0002';
  end if;

  v_is_owner := (v_uid is not null and v_t.owner_id is not null and v_uid = v_t.owner_id);
  v_valid_code := (
    v_t.open_to_invite
    and v_t.invite_code_hash is not null
    and p_invite_code is not null
    and pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(upper(trim(p_invite_code)), 'UTF8')), 'hex') = v_t.invite_code_hash
  );

  if not (v_is_owner or v_valid_code) then
    raise exception 'Invalid or disabled invite code' using errcode = '42501';
  end if;

  if v_t.thread_count >= 64 then
    raise exception 'Tapestry band limit (64) reached' using errcode = '22023';
  end if;

  select coalesce(max(t.band_index) + 1, 0) into v_next_idx
  from public.tapestry_threads t
  where t.tapestry_id = v_t.id;

  insert into public.tapestry_threads (
    tapestry_id, band_index, contributor_name, source_mode, phrase_excerpt,
    weave_structure, warp_density, dominant_hz, spectrum_16, draft_meta
  )
  values (
    v_t.id, v_next_idx, trim(p_contributor_name), p_source_mode, coalesce(trim(p_phrase_excerpt), ''),
    p_weave_structure, p_warp_density, p_dominant_hz, p_spectrum_16, coalesce(p_draft_meta, '{}'::jsonb)
  );

  perform private.recompute_tapestry_centroid(v_t.id);

  return query select v_next_idx, v_next_idx + 1;
end;
$$;

-- 7. Harmonic Similarity Discovery RPC (pgvector cosine distance, public only, limit <= 12)
create or replace function public.find_resonant_tapestries(
  p_embedding double precision[],
  p_exclude_slug text default null,
  p_limit integer default 4
)
returns table(
  slug text,
  title text,
  story text,
  palette text,
  shafts integer,
  thread_count integer,
  similarity double precision
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.slug,
    t.title,
    t.story,
    t.palette,
    t.shafts,
    t.thread_count,
    greatest(0.0, least(1.0, 1.0 - (t.harmonic_embedding operator(public.<=>) (p_embedding::real[])::public.vector(16))))::double precision as similarity
  from public.tapestries t
  where t.visibility = 'public'
    and t.harmonic_embedding is not null
    and (p_exclude_slug is null or t.slug <> lower(trim(p_exclude_slug)))
  order by t.harmonic_embedding operator(public.<=>) (p_embedding::real[])::public.vector(16) asc
  limit greatest(1, least(12, coalesce(p_limit, 4)));
$$;

grant execute on function public.create_tapestry_with_first_thread(text,text,text,integer,text,text,boolean,text,text,text,text,integer,real,double precision[],jsonb) to anon, authenticated;
grant execute on function public.append_thread_atomic(text,text,text,text,text,text,integer,real,double precision[],jsonb) to anon, authenticated;
grant execute on function public.find_resonant_tapestries(double precision[],text,integer) to anon, authenticated;
