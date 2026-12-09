-- Departamentos inactivos y eliminados (decisión de YeKa, 2026-12-09):
--  * Inactivo: no se puede registrar nada en él.
--  * Eliminado: desaparece de la app. Si no tiene historial se borra; si lo tiene,
--    se oculta para siempre (queda en la auditoría y en la copia de seguridad).

alter table public.departamentos add column if not exists eliminado boolean not null default false;

-- Nada se registra en un departamento inactivo (solo el administrador puede eliminar movimientos viejos).
create or replace function public.validar_departamento_activo()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.tipo <> 'reverso' and not exists (
    select 1 from public.departamentos where id = new.departamento_id and activo and not eliminado
  ) then
    raise exception 'El departamento está inactivo o eliminado: no se pueden registrar movimientos.';
  end if;
  return new;
end;
$$;

drop trigger if exists movimientos_departamento_activo on public.movimientos;
create trigger movimientos_departamento_activo
before insert on public.movimientos
for each row execute function public.validar_departamento_activo();

create or replace function public.admin_eliminar_departamento(p_id bigint)
returns text
language plpgsql security definer set search_path = public
as $$
begin
  if public.rol_actual() is distinct from 'admin' then
    raise exception 'Solo el administrador puede eliminar departamentos.';
  end if;
  if not exists (select 1 from public.departamentos where id = p_id and not eliminado) then
    raise exception 'El departamento no existe.';
  end if;
  begin
    delete from public.usuario_departamento where departamento_id = p_id;
    delete from public.presupuestos where departamento_id = p_id;
    delete from public.departamentos where id = p_id;
    return 'borrado';
  exception when foreign_key_violation then
    -- Tiene movimientos o cierres: se oculta sin perder el historial.
    update public.departamentos
       set eliminado = true, activo = false,
           nombre = nombre || ' (eliminado ' || p_id || ')', codigo = null
     where id = p_id;
    delete from public.usuario_departamento where departamento_id = p_id;
    return 'ocultado';
  end;
end;
$$;

revoke all on function public.admin_eliminar_departamento(bigint) from public, anon;
grant execute on function public.admin_eliminar_departamento(bigint) to authenticated;

create or replace view public.v_saldos
with (security_invoker = true)
as
select
  d.id as departamento_id,
  d.nombre,
  d.activo,
  coalesce(sum(m.monto) filter (where m.tipo = 'saldo_inicial'), 0) as saldo_inicial,
  coalesce(sum(m.monto) filter (where m.naturaleza = 'entrada' and m.tipo <> 'saldo_inicial'), 0) as entradas,
  coalesce(sum(m.monto) filter (where m.naturaleza = 'salida'), 0) as salidas,
  coalesce(sum(case when m.naturaleza = 'entrada' then m.monto else -m.monto end), 0) as disponible,
  d.eliminado
from public.departamentos d
left join public.movimientos m
  on m.departamento_id = d.id and m.estado = 'ejecutado' and m.anulado_por is null and m.tipo <> 'reverso'
group by d.id, d.nombre, d.activo, d.eliminado;
