-- 1) Cerrar mes: los saldos congelados ya no cuentan lo eliminado ni los departamentos eliminados.
create or replace function public.cerrar_mes(p_anio int, p_mes int)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_ini date := make_date(p_anio, p_mes, 1);
  v_fin date := (make_date(p_anio, p_mes, 1) + interval '1 month')::date;
begin
  perform public.exigir_tesorero();
  if exists (select 1 from public.periodos where anio = p_anio and mes = p_mes and estado = 'cerrado') then
    raise exception 'El mes ya está cerrado.';
  end if;
  if exists (
    select 1 from public.movimientos m
    where m.fecha < v_ini
      and not exists (select 1 from public.periodos p
                      where p.anio = extract(year from m.fecha)::int
                        and p.mes = extract(month from m.fecha)::int
                        and p.estado = 'cerrado')
  ) then
    raise exception 'Hay meses anteriores con movimientos que siguen abiertos. Ciérrelos primero.';
  end if;

  insert into public.periodos (anio, mes, estado, cerrado_por, cerrado_en)
  values (p_anio, p_mes, 'cerrado', auth.uid(), now())
  on conflict (anio, mes) do update set estado = 'cerrado', cerrado_por = auth.uid(), cerrado_en = now();

  delete from public.cierres where anio = p_anio and mes = p_mes;
  insert into public.cierres (anio, mes, departamento_id, saldo_inicial, entradas, salidas, saldo_final)
  select p_anio, p_mes, d.id,
    coalesce(sum(case when m.naturaleza = 'entrada' then m.monto else -m.monto end) filter (where m.fecha < v_ini), 0),
    coalesce(sum(m.monto) filter (where m.naturaleza = 'entrada' and m.fecha >= v_ini and m.fecha < v_fin), 0),
    coalesce(sum(m.monto) filter (where m.naturaleza = 'salida' and m.fecha >= v_ini and m.fecha < v_fin), 0),
    coalesce(sum(case when m.naturaleza = 'entrada' then m.monto else -m.monto end) filter (where m.fecha < v_fin), 0)
  from public.departamentos d
  left join public.movimientos m
    on m.departamento_id = d.id and m.estado = 'ejecutado' and m.anulado_por is null and m.tipo <> 'reverso'
  where not d.eliminado
  group by d.id;
end;
$$;

-- 2) Eliminar un cierre hecho por error (solo administrador, con motivo): el mes queda abierto
--    y sus saldos congelados desaparecen. Queda en la auditoría.
create or replace function public.eliminar_cierre(p_anio int, p_mes int, p_motivo text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if public.rol_actual() is distinct from 'admin' then
    raise exception 'Solo el administrador puede eliminar un cierre.';
  end if;
  if coalesce(trim(p_motivo), '') = '' then
    raise exception 'Debe indicar el motivo para eliminar el cierre.';
  end if;
  if not exists (select 1 from public.periodos where anio = p_anio and mes = p_mes and estado = 'cerrado')
     and not exists (select 1 from public.cierres where anio = p_anio and mes = p_mes) then
    raise exception 'Ese mes no tiene cierre.';
  end if;
  update public.periodos set estado = 'abierto' where anio = p_anio and mes = p_mes;
  delete from public.cierres where anio = p_anio and mes = p_mes;
  insert into public.auditoria (tabla, registro_id, accion, usuario_id, despues)
  values ('periodos', p_anio || '-' || p_mes, 'eliminacion_cierre', auth.uid(), jsonb_build_object('motivo', trim(p_motivo)));
end;
$$;

revoke all on function public.eliminar_cierre(int, int, text) from public, anon;
grant execute on function public.eliminar_cierre(int, int, text) to authenticated;
