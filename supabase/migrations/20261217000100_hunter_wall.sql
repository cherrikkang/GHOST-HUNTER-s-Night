begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hunter-wall', 'hunter-wall', false, 700000, array['image/jpeg'])
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Receipts preserve the rate limit and idempotency even after a photo is deleted.
create table if not exists public.hunter_wall_receipts (
  id uuid primary key,
  author_id uuid not null,
  requested_at timestamptz not null default now(),
  page integer
);
create index if not exists hunter_wall_receipts_author_time
  on public.hunter_wall_receipts (author_id, requested_at desc);
create index if not exists hunter_wall_receipts_page on public.hunter_wall_receipts (page);

create table if not exists public.hunter_wall_posts (
  id uuid primary key references public.hunter_wall_receipts(id),
  author_id uuid not null,
  content_hash text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  file_path text generated always as (id::text || '-' || content_hash || '.jpg') stored unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  state text not null default 'uploading'
    check (state in ('uploading', 'resetting', 'published', 'deleting')),
  page integer check (page >= 1),
  slot integer check (slot between 0 and 7),
  x double precision check (x between 24 and 76),
  y double precision check (y between 35 and 73),
  tilt double precision check (tilt between -8 and 8),
  color integer check (color between 0 and 3),
  shape text check (shape in ('ghost', 'star')),
  unique (page, slot),
  check (state <> 'published' or (published_at is not null and page is not null and
    slot is not null and x is not null and y is not null and tilt is not null and
    color is not null and shape is not null))
);
create index if not exists hunter_wall_posts_author on public.hunter_wall_posts (author_id);

alter table public.hunter_wall_receipts enable row level security;
alter table public.hunter_wall_posts enable row level security;
revoke all on public.hunter_wall_receipts, public.hunter_wall_posts from public, anon, authenticated;
grant select on public.hunter_wall_posts to authenticated;

drop policy if exists hunter_wall_read_own_post on public.hunter_wall_posts;
create policy hunter_wall_read_own_post on public.hunter_wall_posts for select to authenticated
  using (author_id = (select auth.uid()));
drop policy if exists hunter_wall_delete_own_post on public.hunter_wall_posts;
create policy hunter_wall_delete_own_post on public.hunter_wall_posts for delete to authenticated
  using (author_id = (select auth.uid()) and state = 'deleting');
-- Direct writes stay revoked. The RPCs enforce ownership, state and file existence together.

create or replace function public.hunter_wall_storage_access(p_path text, p_operation text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
begin
  if p_operation = 'insert' then
    -- Serialize the storage row insert against resetting or deleting its reservation.
    perform 1 from public.hunter_wall_posts
      where file_path = p_path and author_id = viewer and state = 'uploading'
      for share;
    return found;
  end if;
  return exists (
    select 1 from public.hunter_wall_posts as post where post.file_path = p_path and
      ((p_operation = 'select' and (post.state = 'published' or post.author_id = viewer))
        or (p_operation = 'delete' and post.author_id = viewer and post.state in ('deleting', 'resetting')))
  );
end;
$$;

drop policy if exists hunter_wall_storage_read on storage.objects;
create policy hunter_wall_storage_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'hunter-wall' and public.hunter_wall_storage_access(name, 'select'));
drop policy if exists hunter_wall_storage_insert on storage.objects;
create policy hunter_wall_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'hunter-wall' and public.hunter_wall_storage_access(name, 'insert'));
drop policy if exists hunter_wall_storage_delete on storage.objects;
create policy hunter_wall_storage_delete on storage.objects for delete to authenticated
  using (bucket_id = 'hunter-wall' and owner_id = (select auth.uid())::text
    and public.hunter_wall_storage_access(name, 'delete'));

-- Also protect this bucket in projects with pre-existing permissive Storage policies.
drop policy if exists hunter_wall_storage_read_guard on storage.objects;
create policy hunter_wall_storage_read_guard on storage.objects as restrictive for select
  using (bucket_id <> 'hunter-wall' or public.hunter_wall_storage_access(name, 'select'));
drop policy if exists hunter_wall_storage_insert_guard on storage.objects;
create policy hunter_wall_storage_insert_guard on storage.objects as restrictive for insert
  with check (bucket_id <> 'hunter-wall' or public.hunter_wall_storage_access(name, 'insert'));
drop policy if exists hunter_wall_storage_update_guard on storage.objects;
create policy hunter_wall_storage_update_guard on storage.objects as restrictive for update
  using (bucket_id <> 'hunter-wall') with check (bucket_id <> 'hunter-wall');
drop policy if exists hunter_wall_storage_delete_guard on storage.objects;
create policy hunter_wall_storage_delete_guard on storage.objects as restrictive for delete
  using (bucket_id <> 'hunter-wall' or (owner_id = (select auth.uid())::text
    and public.hunter_wall_storage_access(name, 'delete')));

create or replace function public.hunter_wall_page(p_page integer default null)
returns jsonb language sql stable security definer set search_path = ''
as $$
  with pages as (
    select distinct page from public.hunter_wall_posts where state = 'published'
  ), target as (
    select coalesce(max(page) filter (where p_page is null or page <= p_page), min(page), 1) as page
    from pages
  )
  select jsonb_build_object(
    'page', target.page,
    'previous', (select max(page) from pages where page < target.page),
    'next', (select min(page) from pages where page > target.page),
    'position', (select count(*) from pages where page <= target.page),
    'total', (select count(*) from pages),
    'photos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', post.id, 'filePath', post.file_path, 'x', post.x, 'y', post.y, 'tilt', post.tilt,
        'color', post.color, 'shape', post.shape, 'mine', coalesce(post.author_id = auth.uid(), false)
      ) order by post.slot), '[]'::jsonb)
      from public.hunter_wall_posts as post where post.state = 'published' and post.page = target.page
    )
  ) from target;
$$;

create or replace function public.hunter_wall_reserve(p_id uuid, p_hash text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
  post public.hunter_wall_posts%rowtype;
  receipt_author uuid;
begin
  if viewer is null then raise insufficient_privilege using message = 'wall_identity_required'; end if;
  if p_id is null or p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then
    raise invalid_parameter_value using message = 'wall_invalid_upload';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(viewer::text, 20261217));
  select author_id into receipt_author from public.hunter_wall_receipts where id = p_id;
  if found then
    if receipt_author <> viewer then raise insufficient_privilege using message = 'wall_not_owner'; end if;
    select * into post from public.hunter_wall_posts where id = p_id for update;
    if not found or post.state = 'deleting' then raise sqlstate 'PT410' using message = 'wall_photo_deleted'; end if;
    if post.state = 'published' and post.content_hash <> p_hash then
      raise sqlstate 'PT409' using message = 'wall_already_published';
    end if;
    if post.state = 'resetting' or (post.state = 'uploading' and post.content_hash <> p_hash) then
      if exists (select 1 from storage.objects where bucket_id = 'hunter-wall' and name = post.file_path) then
        update public.hunter_wall_posts set state = 'resetting', updated_at = now() where id = p_id returning * into post;
      else
        update public.hunter_wall_posts set state = 'uploading', content_hash = p_hash, updated_at = now()
          where id = p_id returning * into post;
      end if;
    else
      update public.hunter_wall_posts set updated_at = now() where id = p_id returning * into post;
    end if;
  else
    if exists (select 1 from public.hunter_wall_receipts where author_id = viewer and requested_at > now() - interval '8 seconds')
      or (select count(*) from public.hunter_wall_receipts where author_id = viewer and requested_at > now() - interval '1 hour') >= 20
    then raise sqlstate 'PT429' using message = 'wall_rate_limited'; end if;
    insert into public.hunter_wall_receipts (id, author_id) values (p_id, viewer) on conflict do nothing;
    if not found then raise insufficient_privilege using message = 'wall_not_owner'; end if;
    insert into public.hunter_wall_posts (id, author_id, content_hash)
      values (p_id, viewer, p_hash) returning * into post;
  end if;
  return jsonb_build_object('state', post.state, 'filePath', post.file_path, 'page', post.page);
end;
$$;

create or replace function public.hunter_wall_finalize(p_id uuid, p_hash text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
  post public.hunter_wall_posts%rowtype;
  latest integer;
  free_slot integer;
begin
  select * into post from public.hunter_wall_posts where id = p_id for update;
  if viewer is null or not found or post.author_id <> viewer then
    raise insufficient_privilege using message = 'wall_not_owner';
  end if;
  if post.content_hash <> p_hash or post.state not in ('uploading', 'published') then
    raise sqlstate 'PT409' using message = 'wall_upload_changed';
  end if;
  if post.state = 'published' then return jsonb_build_object('id', p_id, 'page', post.page); end if;
  if not exists (select 1 from storage.objects where bucket_id = 'hunter-wall'
    and name = post.file_path and owner_id = viewer::text) then
    raise sqlstate 'PT409' using message = 'wall_file_missing';
  end if;

  perform pg_advisory_xact_lock(61217, 8);
  select coalesce(max(page), 1) into latest from public.hunter_wall_receipts;
  select candidate into free_slot from generate_series(0, 7) as candidate
    where not exists (select 1 from public.hunter_wall_posts where page = latest and slot = candidate)
    order by random() limit 1;
  if free_slot is null then
    latest := latest + 1;
    free_slot := floor(random() * 8)::integer;
  end if;
  update public.hunter_wall_posts set
    state = 'published', published_at = now(), updated_at = now(), page = latest, slot = free_slot,
    x = 25 + (free_slot % 4) * 16.5 + random() * 1.3 - .65,
    y = 39 + (free_slot / 4) * 30 + random() * 6 - 3,
    tilt = random() * 16 - 8,
    color = floor(random() * 4)::integer,
    shape = case when random() < .5 then 'ghost' else 'star' end
    where id = p_id;
  update public.hunter_wall_receipts set page = latest where id = p_id;
  return jsonb_build_object('id', p_id, 'page', latest);
end;
$$;

create or replace function public.hunter_wall_start_delete(p_id uuid, p_expired boolean default false)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
  post public.hunter_wall_posts%rowtype;
begin
  if viewer is null or not exists (select 1 from public.hunter_wall_receipts
    where id = p_id and author_id = viewer) then
    raise insufficient_privilege using message = 'wall_not_owner';
  end if;
  select * into post from public.hunter_wall_posts where id = p_id for update;
  if not found then return null; end if;
  if p_expired and (post.state not in ('uploading', 'resetting') or post.updated_at >= now() - interval '1 day')
    and post.state <> 'deleting' then return null;
  end if;
  update public.hunter_wall_posts set state = 'deleting', updated_at = now() where id = p_id;
  return post.file_path;
end;
$$;

create or replace function public.hunter_wall_finish_delete(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  viewer uuid := auth.uid();
  post public.hunter_wall_posts%rowtype;
begin
  if viewer is null or not exists (select 1 from public.hunter_wall_receipts
    where id = p_id and author_id = viewer) then
    raise insufficient_privilege using message = 'wall_not_owner';
  end if;
  select * into post from public.hunter_wall_posts where id = p_id for update;
  if not found then return; end if;
  if post.state <> 'deleting' or exists (
    select 1 from storage.objects where bucket_id = 'hunter-wall' and name = post.file_path
  ) then raise sqlstate 'PT409' using message = 'wall_delete_incomplete'; end if;
  delete from public.hunter_wall_posts where id = p_id and author_id = viewer and state = 'deleting';
end;
$$;

create or replace function public.hunter_wall_recoveries()
returns setof uuid language sql stable security invoker set search_path = ''
as $$
  select id from public.hunter_wall_posts where author_id = auth.uid()
    and (state = 'deleting' or (state in ('uploading', 'resetting') and updated_at < now() - interval '1 day'))
  order by updated_at limit 10;
$$;

revoke execute on function
  public.hunter_wall_storage_access(text, text), public.hunter_wall_page(integer),
  public.hunter_wall_reserve(uuid, text), public.hunter_wall_finalize(uuid, text),
  public.hunter_wall_start_delete(uuid, boolean), public.hunter_wall_finish_delete(uuid),
  public.hunter_wall_recoveries()
  from public, anon, authenticated;
grant execute on function public.hunter_wall_storage_access(text, text), public.hunter_wall_page(integer)
  to anon, authenticated;
grant execute on function public.hunter_wall_reserve(uuid, text), public.hunter_wall_finalize(uuid, text),
  public.hunter_wall_start_delete(uuid, boolean), public.hunter_wall_finish_delete(uuid), public.hunter_wall_recoveries()
  to authenticated;

commit;
