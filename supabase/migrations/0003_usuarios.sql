-- Crear y eliminar usuarios desde la app sin necesitar la clave secreta de Supabase.
-- Solo el administrador puede usar estas funciones. Todo queda en auditoría (tabla perfiles).

create extension if not exists pgcrypto with schema extensions;

create or replace function public.admin_crear_usuario(
  p_email text,
  p_clave text,
  p_nombre text,
  p_rol public.rol_usuario,
  p_departamento_id bigint default null
)
returns uuid
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_id uuid := gen_random_uuid();
  v_email text := lower(trim(p_email));
begin
  if public.rol_actual() is distinct from 'admin' then
    raise exception 'Solo el administrador puede crear usuarios.';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'El correo no es válido.';
  end if;
  if length(coalesce(p_clave, '')) < 8 then
    raise exception 'La contraseña debe tener al menos 8 caracteres.';
  end if;
  if coalesce(trim(p_nombre), '') = '' then
    raise exception 'Escriba el nombre.';
  end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'Ya existe un usuario con ese correo.';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    crypt(p_clave, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('nombre', trim(p_nombre)), now(), now(),
    '', '', '', '', '', '', '', ''
  );

  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (
    v_id::text, v_id,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
    'email', now(), now(), now()
  );

  -- El perfil lo crea el disparador al_crear_usuario; aquí se le pone el rol elegido.
  update public.perfiles set rol = p_rol, nombre = trim(p_nombre) where id = v_id;

  if p_departamento_id is not null then
    insert into public.usuario_departamento (usuario_id, departamento_id) values (v_id, p_departamento_id);
  end if;

  return v_id;
end;
$$;

-- Elimina un usuario que no tenga historial. Si ya registró o cerró algo, se debe inactivar
-- para no perder el rastro de quién hizo cada operación.
create or replace function public.admin_eliminar_usuario(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if public.rol_actual() is distinct from 'admin' then
    raise exception 'Solo el administrador puede eliminar usuarios.';
  end if;
  if p_id = auth.uid() then
    raise exception 'No puede eliminar su propio usuario.';
  end if;
  if not exists (select 1 from public.perfiles where id = p_id) then
    raise exception 'El usuario no existe.';
  end if;

  begin
    delete from public.perfiles where id = p_id;
  exception when foreign_key_violation then
    raise exception 'Este usuario ya tiene operaciones registradas y no se puede eliminar. Márquelo como Inactivo para que no pueda entrar.';
  end;

  delete from auth.users where id = p_id;
end;
$$;

revoke all on function public.admin_crear_usuario(text, text, text, public.rol_usuario, bigint) from public, anon;
revoke all on function public.admin_eliminar_usuario(uuid) from public, anon;
grant execute on function public.admin_crear_usuario(text, text, text, public.rol_usuario, bigint) to authenticated;
grant execute on function public.admin_eliminar_usuario(uuid) to authenticated;
