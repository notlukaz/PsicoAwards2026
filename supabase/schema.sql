-- PSICO AWARDS 2026 · esquema y reglas de seguridad para Supabase
-- Ejecutar UNA vez en Supabase > SQL Editor. Después, agregar la administradora (ver README).

-- ---------- Tablas ----------
create table public.settings (
  id int primary key default 1 check (id = 1),
  is_open boolean not null default false,
  access_mode text not null default 'google' check (access_mode in ('google','open')),
  allowed_domain text not null default ''
);
insert into public.settings (id) values (1);

create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 500),
  position int not null default 0,
  active boolean not null default true
);

create table public.nominees (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 500),
  image_url text not null default '' check (image_url = '' or image_url like 'https://%'),
  youtube_url text not null default '' check (
    youtube_url = '' or youtube_url ~* '^https://(www\.|m\.)?(youtube\.com|youtu\.be)/'),
  position int not null default 0,
  active boolean not null default true,
  unique (id, category_id)
);

-- Quién ya votó (sin sus elecciones y sin fecha).
create table public.voter_receipts (
  voter_key text primary key
);

-- Elecciones (sin identidad del votante y sin fecha).
-- "on delete restrict": no se puede borrar algo que ya recibió votos.
create table public.vote_choices (
  ballot_id uuid not null,
  category_id uuid not null references public.categories(id) on delete restrict,
  nominee_id uuid not null,
  primary key (ballot_id, category_id),
  foreign key (nominee_id, category_id)
    references public.nominees(id, category_id) on delete restrict
);

-- No se puede cambiar el modo de acceso si ya hay votos (permitiría votar dos veces).
create or replace function public.guard_access_mode() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.access_mode <> old.access_mode and exists (select 1 from public.voter_receipts) then
    raise exception 'HAY_VOTOS';
  end if;
  return new;
end $$;
create trigger guard_access_mode before update on public.settings
  for each row execute function public.guard_access_mode();

-- ---------- Funciones auxiliares ----------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- Permisos y RLS ----------
alter table public.settings       enable row level security;
alter table public.admins         enable row level security;
alter table public.categories     enable row level security;
alter table public.nominees       enable row level security;
alter table public.voter_receipts enable row level security;
alter table public.vote_choices   enable row level security;

revoke all on public.settings, public.admins, public.categories, public.nominees,
  public.voter_receipts, public.vote_choices from anon, authenticated;

grant select on public.categories, public.nominees to anon, authenticated;
grant insert, update, delete on public.categories, public.nominees to authenticated;
grant select, update on public.settings to authenticated;
-- admins, voter_receipts y vote_choices: sin acceso directo para nadie desde el navegador.

create policy "ver categorias" on public.categories for select
  using (active or public.is_admin());
create policy "admin crea categorias" on public.categories for insert to authenticated
  with check (public.is_admin());
create policy "admin edita categorias" on public.categories for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin borra categorias" on public.categories for delete to authenticated
  using (public.is_admin());

create policy "ver nominados" on public.nominees for select
  using (public.is_admin() or (active and exists (
    select 1 from public.categories c where c.id = category_id and c.active)));
create policy "admin crea nominados" on public.nominees for insert to authenticated
  with check (public.is_admin());
create policy "admin edita nominados" on public.nominees for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admin borra nominados" on public.nominees for delete to authenticated
  using (public.is_admin());

create policy "admin ve ajustes" on public.settings for select to authenticated
  using (public.is_admin());
create policy "admin edita ajustes" on public.settings for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------- Funciones públicas ----------
-- Solo expone estado y modo (no el dominio institucional).
create or replace function public.public_status() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('is_open', is_open, 'access_mode', access_mode)
  from public.settings where id = 1;
$$;

-- Clave del votante según el modo. Devuelve error si no puede votar.
create or replace function public.voter_key(p_device text) returns text
language plpgsql stable security definer set search_path = '' as $$
declare s public.settings; v_email text;
begin
  select * into s from public.settings where id = 1;
  if s.access_mode = 'open' then
    if p_device is null or p_device !~ '^[0-9a-f-]{36}$' then
      raise exception 'DISPOSITIVO_INVALIDO';
    end if;
    return 'd:' || p_device;
  end if;

  if auth.uid() is null then raise exception 'LOGIN_REQUERIDO'; end if;
  select lower(i.identity_data->>'email') into v_email
    from auth.identities i
   where i.user_id = auth.uid() and i.provider = 'google'
     and coalesce(i.identity_data->>'email_verified','false') = 'true'
     and s.allowed_domain <> ''
     and split_part(lower(i.identity_data->>'email'), '@', 2) = lower(s.allowed_domain)
   limit 1;
  if v_email is null then raise exception 'CORREO_NO_PERMITIDO'; end if;
  return 'u:' || auth.uid()::text;
end $$;

create or replace function public.voter_state(p_device text default null) returns json
language plpgsql stable security definer set search_path = '' as $$
declare k text;
begin
  k := public.voter_key(p_device);
  return json_build_object('has_voted',
    exists (select 1 from public.voter_receipts where voter_key = k));
end $$;

-- p_choices: {"<id categoria>": "<id nominado>", ...}
create or replace function public.submit_ballot(p_choices jsonb, p_device text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare s public.settings; k text; v_ballot uuid := gen_random_uuid();
        v_required int; v_valid int;
begin
  -- "for share": cerrar la votación espera a que terminen los envíos en curso.
  select * into s from public.settings where id = 1 for share;
  if not s.is_open then raise exception 'VOTACION_CERRADA'; end if;
  k := public.voter_key(p_device);

  if p_choices is null or jsonb_typeof(p_choices) <> 'object' then
    raise exception 'BOLETA_INVALIDA';
  end if;

  select count(*) into v_required from public.categories c
   where c.active and exists (
     select 1 from public.nominees n where n.category_id = c.id and n.active);

  select count(*) into v_valid
    from jsonb_each_text(p_choices) e
    join public.nominees n on n.id::text = e.value and n.category_id::text = e.key and n.active
    join public.categories c on c.id = n.category_id and c.active;

  if v_required = 0 or v_valid <> v_required
     or (select count(*) from jsonb_object_keys(p_choices)) <> v_required then
    raise exception 'BOLETA_DESACTUALIZADA';
  end if;

  begin
    insert into public.voter_receipts (voter_key) values (k);
  exception when unique_violation then
    raise exception 'YA_VOTASTE';
  end;

  insert into public.vote_choices (ballot_id, category_id, nominee_id)
  select v_ballot, e.key::uuid, e.value::uuid from jsonb_each_text(p_choices) e;
end $$;

-- ---------- Funciones de administración ----------
create or replace function public.admin_results() returns table (
  category_id uuid, category text, nominee_id uuid, nominee text, votes bigint, total_ballots bigint)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if not public.is_admin() then raise exception 'NO_AUTORIZADO'; end if;
  if (select s.is_open from public.settings s where s.id = 1) then
    raise exception 'VOTACION_ABIERTA';
  end if;
  return query
    select c.id, c.name, n.id, n.name, count(v.ballot_id),
           (select count(*) from public.voter_receipts)
      from public.categories c
      join public.nominees n on n.category_id = c.id
      left join public.vote_choices v on v.nominee_id = n.id
     group by c.id, n.id
     order by c.position, c.name, count(v.ballot_id) desc, n.name;
end $$;

-- Borra los votos (p. ej. después de hacer pruebas). Solo con la votación cerrada.
create or replace function public.admin_reset_votes(p_confirm text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NO_AUTORIZADO'; end if;
  if (select is_open from public.settings where id = 1) then raise exception 'VOTACION_ABIERTA'; end if;
  if p_confirm is distinct from 'BORRAR' then raise exception 'CONFIRMACION_INCORRECTA'; end if;
  delete from public.vote_choices where true;
  delete from public.voter_receipts where true;
end $$;

create or replace function public.admin_list() returns table (user_id uuid, email text, me boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NO_AUTORIZADO'; end if;
  return query select a.user_id, u.email::text, a.user_id = auth.uid()
    from public.admins a join auth.users u on u.id = a.user_id order by u.email;
end $$;

-- La cuenta debe existir ya en Supabase Auth y tener el correo confirmado.
create or replace function public.admin_add(p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'NO_AUTORIZADO'; end if;
  select id into v_id from auth.users
   where lower(email) = lower(trim(p_email)) and email_confirmed_at is not null limit 1;
  if v_id is null then raise exception 'USUARIO_NO_EXISTE'; end if;
  insert into public.admins (user_id) values (v_id) on conflict do nothing;
end $$;

create or replace function public.admin_remove(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'NO_AUTORIZADO'; end if;
  if p_user = auth.uid() then raise exception 'NO_PUEDES_QUITARTE'; end if;
  delete from public.admins where user_id = p_user;
end $$;

revoke execute on function public.voter_key(text) from public, anon, authenticated;
revoke execute on function public.admin_results(), public.admin_reset_votes(text),
  public.admin_list(), public.admin_add(text), public.admin_remove(uuid) from public, anon;
grant execute on function public.admin_results(), public.admin_reset_votes(text),
  public.admin_list(), public.admin_add(text), public.admin_remove(uuid) to authenticated;
grant execute on function public.is_admin(), public.public_status(),
  public.voter_state(text), public.submit_ballot(jsonb, text) to anon, authenticated;

-- ---------- Imágenes ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('nominados', 'nominados', true, 1048576, array['image/jpeg','image/png','image/webp']);

create policy "admin sube imagenes" on storage.objects for insert to authenticated
  with check (bucket_id = 'nominados' and public.is_admin());
create policy "admin lista imagenes" on storage.objects for select to authenticated
  using (bucket_id = 'nominados' and public.is_admin());
create policy "admin borra imagenes" on storage.objects for delete to authenticated
  using (bucket_id = 'nominados' and public.is_admin());

-- ---------- Filtro de registro (activar en Authentication > Hooks) ----------
-- Impide que se creen cuentas de Google fuera del dominio permitido,
-- para no guardar correos de personas que no pueden votar.
create or replace function public.hook_solo_dominio(event jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.settings;
begin
  select * into s from public.settings where id = 1;
  if event->'user'->'app_metadata'->>'provider' = 'google'
     and s.allowed_domain <> ''
     and split_part(lower(event->'user'->>'email'), '@', 2) <> lower(s.allowed_domain) then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 403, 'message', 'Usa tu correo institucional.'));
  end if;
  return '{}'::jsonb;
end $$;
revoke execute on function public.hook_solo_dominio(jsonb) from public, anon, authenticated;
grant execute on function public.hook_solo_dominio(jsonb) to supabase_auth_admin;
