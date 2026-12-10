-- 0019: al registrar un gasto con retención se indica si quien recibe el pago declara renta;
-- la tarifa (declarante / no declarante) sale de eso y queda guardada en el tercero.

-- Registrar con caja/banco, a quién se le pagó y la retención según si quien recibe es declarante o no.
drop function if exists public.registrar_movimiento_cuenta(bigint, public.tipo_movimiento, numeric, date, text, bigint, bigint, text, text, text, text);
create or replace function public.registrar_movimiento_cuenta(
  p_departamento_id bigint,
  p_tipo public.tipo_movimiento,
  p_monto numeric,
  p_fecha date,
  p_descripcion text,
  p_cuenta_id bigint,
  p_categoria_id bigint default null,
  p_sobregiro_autorizado_por text default null,
  p_beneficiario text default null,
  p_tercero_documento text default null,
  p_retencion text default null,
  p_declarante boolean default null
)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_id bigint;
  v_doc text := nullif(regexp_replace(coalesce(p_tercero_documento, ''), '[^0-9A-Za-z]', '', 'g'), '');
  v_ter public.terceros%rowtype;
  v_con public.conceptos_retencion%rowtype;
  v_uvt numeric;
  v_tarifa numeric := 0;
  v_valor numeric := 0;
  v_benef text := nullif(trim(coalesce(p_beneficiario, '')), '');
begin
  if nullif(p_retencion, '') is not null and p_tipo <> 'gasto' then
    raise exception 'La retención en la fuente solo se aplica a gastos.';
  end if;
  if nullif(p_retencion, '') is not null and v_doc is null then
    raise exception 'Para aplicar la retención escriba el NIT o la cédula de quien recibe el pago.';
  end if;

  if v_doc is not null and p_tipo in ('gasto', 'ajuste_salida') then
    select * into v_ter from public.terceros where documento = v_doc;
    if not found then
      if v_benef is null then
        raise exception 'Escriba el nombre de quien recibe el pago.';
      end if;
      insert into public.terceros (nombre, documento, tipo_documento, declarante)
      values (v_benef, v_doc, case when v_doc ~ '^[89][0-9]{8}$' then 'NIT' else 'CC' end, coalesce(p_declarante, true))
      returning * into v_ter;
    elsif p_declarante is not null and v_ter.declarante is distinct from p_declarante then
      update public.terceros set declarante = p_declarante where id = v_ter.id returning * into v_ter;
    end if;
    v_benef := coalesce(v_benef, v_ter.nombre);
  end if;

  if nullif(p_retencion, '') is not null then
    select * into v_con from public.conceptos_retencion where clave = p_retencion and activo;
    if not found then raise exception 'Ese concepto de retención no existe.'; end if;
    select valor into v_uvt from public.ajustes where clave = 'uvt';
    if p_monto >= v_con.base_uvt * coalesce(v_uvt, 0) then
      v_tarifa := case when v_ter.declarante then v_con.tarifa_declarante else v_con.tarifa_no_declarante end;
      v_valor := round(p_monto * v_tarifa / 100);
    end if;
  end if;

  perform set_config('tesoreria.cuenta', coalesce(p_cuenta_id::text, ''), true);
  perform set_config('tesoreria.beneficiario', coalesce(v_benef, ''), true);
  perform set_config('tesoreria.tercero', coalesce(v_ter.id::text, ''), true);
  perform set_config('tesoreria.ret_concepto', coalesce(nullif(p_retencion, ''), ''), true);
  perform set_config('tesoreria.ret_tarifa', v_tarifa::text, true);
  perform set_config('tesoreria.ret_valor', v_valor::text, true);
  v_id := public.registrar_movimiento(p_departamento_id, p_tipo, p_monto, p_fecha, p_descripcion, p_categoria_id, p_sobregiro_autorizado_por);
  perform set_config('tesoreria.cuenta', '', true);
  perform set_config('tesoreria.beneficiario', '', true);
  perform set_config('tesoreria.tercero', '', true);
  perform set_config('tesoreria.ret_concepto', '', true);
  perform set_config('tesoreria.ret_tarifa', '', true);
  perform set_config('tesoreria.ret_valor', '', true);

  return v_id;
end;
$$;
revoke all on function public.registrar_movimiento_cuenta(bigint, public.tipo_movimiento, numeric, date, text, bigint, bigint, text, text, text, text, boolean) from public, anon;
grant execute on function public.registrar_movimiento_cuenta(bigint, public.tipo_movimiento, numeric, date, text, bigint, bigint, text, text, text, text, boolean) to authenticated;

