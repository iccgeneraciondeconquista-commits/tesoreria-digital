-- Permisos de registro (decisión de YeKa, 2026-12-09):
--  * Todo usuario activo puede registrar ingresos, gastos y traslados en los departamentos que ve
--    (el líder, solo en el suyo).
--  * Solo el administrador puede anular (eliminar) movimientos.
--  * Cerrar el mes sigue siendo de tesorería o del administrador; reabrir, del pastor.
-- Todo queda en la auditoría con el nombre de quien lo hizo.

-- Las funciones de registro llaman a exigir_tesorero(): ahora basta con ser usuario activo.
create or replace function public.exigir_tesorero()
returns void
language plpgsql stable security definer set search_path = public
as $$
begin
  if public.rol_actual() is null then
    raise exception 'Su usuario no está activo.';
  end if;
end;
$$;

create or replace function public.validar_permiso_movimiento()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.tipo = 'reverso' then
    if public.rol_actual() is distinct from 'admin' then
      raise exception 'Solo el administrador puede eliminar (anular) movimientos.';
    end if;
  elsif not public.puede_ver_departamento(new.departamento_id) then
    raise exception 'No tiene permiso para registrar en ese departamento.';
  end if;
  return new;
end;
$$;

drop trigger if exists movimientos_permiso on public.movimientos;
create trigger movimientos_permiso
before insert on public.movimientos
for each row execute function public.validar_permiso_movimiento();

create or replace function public.validar_permiso_cierre()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.estado = 'cerrado' and coalesce(public.rol_actual() in ('tesorero', 'admin'), false) = false then
    raise exception 'Solo tesorería o el administrador pueden cerrar el mes.';
  end if;
  return new;
end;
$$;

drop trigger if exists periodos_permiso on public.periodos;
create trigger periodos_permiso
before insert or update on public.periodos
for each row execute function public.validar_permiso_cierre();

-- Soportes (fotos/PDF): los puede subir quien ve el departamento del movimiento.
drop policy if exists soportes_crear on public.soportes;
create policy soportes_crear on public.soportes for insert to authenticated
  with check (subido_por = auth.uid() and exists (
    select 1 from public.movimientos m where m.id = movimiento_id and public.puede_ver_departamento(m.departamento_id)));

drop policy if exists soportes_subir on storage.objects;
create policy soportes_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'soportes'
              and public.puede_ver_departamento(((storage.foldername(name))[1])::bigint));
