-- El administrador también puede reabrir un mes cerrado (además del pastor). Siempre con motivo y queda en la auditoría.
create or replace function public.reabrir_mes(p_anio int, p_mes int, p_motivo text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if coalesce(public.rol_actual() in ('pastor', 'admin'), false) = false then
    raise exception 'Solo el pastor o el administrador pueden reabrir un mes cerrado.';
  end if;
  if coalesce(trim(p_motivo), '') = '' then
    raise exception 'Debe indicar el motivo para reabrir el mes.';
  end if;
  update public.periodos set estado = 'abierto' where anio = p_anio and mes = p_mes and estado = 'cerrado';
  if not found then raise exception 'Ese mes no está cerrado.'; end if;
  insert into public.auditoria (tabla, registro_id, accion, usuario_id, despues)
  values ('periodos', p_anio || '-' || p_mes, 'reapertura', auth.uid(), jsonb_build_object('motivo', trim(p_motivo)));
end;
$$;
