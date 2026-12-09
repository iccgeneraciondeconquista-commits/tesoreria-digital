-- Los movimientos eliminados (anulados) y sus reversos no cuentan en entradas ni salidas.
-- El disponible no cambia: el original y su reverso se cancelan entre sí.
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
  coalesce(sum(case when m.naturaleza = 'entrada' then m.monto else -m.monto end), 0) as disponible
from public.departamentos d
left join public.movimientos m
  on m.departamento_id = d.id and m.estado = 'ejecutado' and m.anulado_por is null and m.tipo <> 'reverso'
group by d.id, d.nombre, d.activo;
