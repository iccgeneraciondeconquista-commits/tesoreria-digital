-- Diezmos por persona: en un diezmo se anota quién lo da, con nombre y cédula (no hace falta quién contó).
alter table public.recaudos add column if not exists aportante text;
alter table public.recaudos add column if not exists aportante_documento text;
alter table public.recaudos alter column contado_por_1 drop not null;
alter table public.recaudos drop constraint if exists recaudos_contado_por_1_check;
alter table public.recaudos drop constraint if exists recaudos_quien_check;
alter table public.recaudos add constraint recaudos_quien_check check (
  (clase = 'Diezmos' and length(trim(coalesce(aportante, ''))) > 0)
  or (clase <> 'Diezmos' and length(trim(coalesce(contado_por_1, ''))) > 0)
);

drop function if exists public.registrar_recaudo(bigint, date, text, text, numeric, bigint, numeric, bigint, text, text, text);
create or replace function public.registrar_recaudo(
  p_departamento_id bigint,
  p_fecha date,
  p_culto text,
  p_clase text,
  p_efectivo numeric,
  p_cuenta_efectivo bigint,
  p_transferencias numeric,
  p_cuenta_transferencias bigint,
  p_contado_por_1 text default null,
  p_contado_por_2 text default null,
  p_nota text default null,
  p_aportante text default null,
  p_documento text default null
)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_cat bigint;
  v_desc text;
  v_m1 bigint;
  v_m2 bigint;
  v_id bigint;
begin
  if p_clase = 'Diezmos' and coalesce(trim(p_aportante), '') = '' then
    raise exception 'Escriba el nombre de quien da el diezmo.';
  end if;
  if p_clase = 'Diezmos' and coalesce(trim(p_documento), '') = '' then
    raise exception 'Escriba la cédula de quien da el diezmo.';
  end if;
  if p_clase <> 'Diezmos' and coalesce(trim(p_contado_por_1), '') = '' then
    raise exception 'Escriba quién contó el dinero.';
  end if;
  if coalesce(p_efectivo, 0) < 0 or coalesce(p_transferencias, 0) < 0 or coalesce(p_efectivo, 0) + coalesce(p_transferencias, 0) <= 0 then
    raise exception 'Escriba el valor en efectivo, en transferencias o en ambos.';
  end if;
  select id into v_cat from public.categorias where nombre = p_clase and tipo = 'ingreso' and activo;
  if p_clase = 'Diezmos' then
    v_desc := 'Diezmo de ' || trim(p_aportante) || ' · ' || trim(p_culto);
  else
    v_desc := p_clase || ' · ' || trim(p_culto)
      || ' · contó ' || trim(p_contado_por_1) || coalesce(' y ' || nullif(trim(p_contado_por_2), ''), '');
  end if;
  if coalesce(p_efectivo, 0) > 0 then
    if p_cuenta_efectivo is null then raise exception 'Elija dónde queda el efectivo.'; end if;
    v_m1 := public.registrar_movimiento_cuenta(p_departamento_id, 'ingreso', p_efectivo, p_fecha, v_desc || ' (efectivo)', p_cuenta_efectivo, v_cat);
  end if;
  if coalesce(p_transferencias, 0) > 0 then
    if p_cuenta_transferencias is null then raise exception 'Elija a qué cuenta llegaron las transferencias.'; end if;
    v_m2 := public.registrar_movimiento_cuenta(p_departamento_id, 'ingreso', p_transferencias, p_fecha, v_desc || ' (transferencia)', p_cuenta_transferencias, v_cat);
  end if;
  insert into public.recaudos (fecha, culto, clase, departamento_id, efectivo, transferencias, mov_efectivo, mov_transferencias,
                               contado_por_1, contado_por_2, nota, aportante, aportante_documento, creado_por)
  values (p_fecha, trim(p_culto), p_clase, p_departamento_id, round(coalesce(p_efectivo, 0), 2), round(coalesce(p_transferencias, 0), 2),
          v_m1, v_m2, nullif(trim(p_contado_por_1), ''), nullif(trim(p_contado_por_2), ''), nullif(trim(p_nota), ''),
          nullif(trim(p_aportante), ''), nullif(regexp_replace(coalesce(p_documento, ''), '[^0-9A-Za-z]', '', 'g'), ''), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.registrar_recaudo(bigint, date, text, text, numeric, bigint, numeric, bigint, text, text, text, text, text) from public, anon;
grant execute on function public.registrar_recaudo(bigint, date, text, text, numeric, bigint, numeric, bigint, text, text, text, text, text) to authenticated;

drop view if exists public.v_recaudos;
create view public.v_recaudos
with (security_invoker = true)
as
select r.id, r.fecha, r.culto, r.clase, r.departamento_id, d.nombre as departamento,
  case when m1.id is not null and m1.anulado_por is null then r.efectivo else 0 end as efectivo,
  case when m2.id is not null and m2.anulado_por is null then r.transferencias else 0 end as transferencias,
  r.contado_por_1, r.contado_por_2, r.nota, r.creado_en, r.mov_efectivo, r.mov_transferencias,
  coalesce(m1.anulado_por, 0) <> 0 or coalesce(m2.anulado_por, 0) <> 0 as tiene_eliminado,
  r.aportante, r.aportante_documento
from public.recaudos r
join public.departamentos d on d.id = r.departamento_id and not d.eliminado
left join public.movimientos m1 on m1.id = r.mov_efectivo
left join public.movimientos m2 on m2.id = r.mov_transferencias
where (m1.id is not null and m1.anulado_por is null) or (m2.id is not null and m2.anulado_por is null);
revoke all on public.v_recaudos from anon;
grant select on public.v_recaudos to authenticated;
