-- Contraseñas: cada usuario cambia la temporal por una propia, y el administrador puede
-- restablecerla si alguien la olvida (sin depender del correo).

alter table public.perfiles add column if not exists debe_cambiar_clave boolean not null default false;

-- Quien recibe una contraseña temporal del administrador (desde la app) debe cambiarla al entrar.
create or replace function public.marcar_clave_temporal()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null and public.rol_actual() = 'admin' then
    new.debe_cambiar_clave := true;
  end if;
  return new;
end;
$$;

drop trigger if exists perfiles_clave_temporal on public.perfiles;
create trigger perfiles_clave_temporal
before insert on public.perfiles
for each row execute function public.marcar_clave_temporal();

create or replace function public.admin_restablecer_clave(p_id uuid, p_clave text)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if public.rol_actual() is distinct from 'admin' then
    raise exception 'Solo el administrador puede restablecer contraseñas.';
  end if;
  if length(coalesce(p_clave, '')) < 8 then
    raise exception 'La contraseña debe tener al menos 8 caracteres.';
  end if;
  update auth.users set encrypted_password = crypt(p_clave, gen_salt('bf')), updated_at = now() where id = p_id;
  if not found then raise exception 'El usuario no existe.'; end if;
  update public.perfiles set debe_cambiar_clave = (p_id <> auth.uid()) where id = p_id;
end;
$$;

create or replace function public.clave_cambiada()
returns void
language sql security definer set search_path = public
as $$
  update public.perfiles set debe_cambiar_clave = false where id = auth.uid();
$$;

revoke all on function public.admin_restablecer_clave(uuid, text) from public, anon;
revoke all on function public.clave_cambiada() from public, anon;
grant execute on function public.admin_restablecer_clave(uuid, text) to authenticated;
grant execute on function public.clave_cambiada() to authenticated;
