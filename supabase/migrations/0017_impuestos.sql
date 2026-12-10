-- Impuestos DIAN: proveedores con NIT (terceros), retención en la fuente al pagar
-- e información para la exógena. Los valores (UVT, bases y tarifas) se pueden cambiar en la app.

-- ---------- 1) Dígito de verificación del NIT (método DIAN) ----------
create or replace function public.calcular_dv(p_nit text)
returns smallint
language plpgsql immutable
as $$
declare
  v text := regexp_replace(coalesce(p_nit, ''), '\D', '', 'g');
  pesos int[] := array[3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  s int := 0;
  r int;
  i int;
begin
  if v = '' or length(v) > 15 then return null; end if;
  for i in 1 .. length(v) loop
    s := s + substr(v, length(v) - i + 1, 1)::int * pesos[i];
  end loop;
  r := s % 11;
  return (case when r > 1 then 11 - r else r end)::smallint;
end;
$$;

-- ---------- 2) Terceros: proveedores y personas a quienes se les paga ----------
create table if not exists public.terceros (
  id bigint generated always as identity primary key,
  nombre text not null check (length(trim(nombre)) > 1),
  tipo_documento text not null default 'CC' check (tipo_documento in ('NIT', 'CC', 'CE', 'PA', 'TI', 'PPT')),
  documento text not null unique check (documento ~ '^[0-9A-Za-z]{3,20}$'),
  dv smallint check (dv between 0 and 9),
  declarante boolean not null default true,
  direccion text,
  municipio text not null default '08001' check (municipio ~ '^[0-9]{5}$'),
  telefono text,
  correo text,
  activo boolean not null default true,
  creado_por uuid references auth.users (id) default auth.uid(),
  creado_en timestamptz not null default now()
);

-- El DV se calcula solo para los NIT.
create or replace function public.terceros_dv()
returns trigger
language plpgsql
as $$
begin
  new.documento := regexp_replace(new.documento, '[^0-9A-Za-z]', '', 'g');
  new.nombre := trim(new.nombre);
  new.dv := case when new.tipo_documento = 'NIT' then public.calcular_dv(new.documento) else null end;
  return new;
end;
$$;
drop trigger if exists terceros_dv on public.terceros;
create trigger terceros_dv before insert or update on public.terceros
  for each row execute function public.terceros_dv();

-- ---------- 3) Conceptos de retención en la fuente (bases en UVT y tarifas en %) ----------
create table if not exists public.conceptos_retencion (
  clave text primary key,
  nombre text not null,
  base_uvt numeric(8, 2) not null default 0 check (base_uvt >= 0),
  tarifa_declarante numeric(6, 3) not null check (tarifa_declarante between 0 and 100),
  tarifa_no_declarante numeric(6, 3) not null check (tarifa_no_declarante between 0 and 100),
  concepto_1001 text not null default '5016',
  orden int not null default 0,
  activo boolean not null default true
);
-- Tabla 2026 (bases desde el 1 de julio de 2026). El contador debe revisarla cada año.
insert into public.conceptos_retencion (clave, nombre, base_uvt, tarifa_declarante, tarifa_no_declarante, concepto_1001, orden) values
  ('compras', 'Compras generales', 10, 2.5, 3.5, '5007', 1),
  ('servicios', 'Servicios generales', 2, 4, 6, '5004', 2),
  ('honorarios_pn', 'Honorarios (persona)', 0, 10, 11, '5002', 3),
  ('honorarios_pj', 'Honorarios (empresa)', 0, 11, 11, '5002', 4),
  ('arriendo_inmuebles', 'Arriendo de locales o casas', 10, 3.5, 3.5, '5005', 5),
  ('arriendo_muebles', 'Alquiler de equipos (sonido, sillas, etc.)', 0, 4, 4, '5005', 6),
  ('transporte_carga', 'Transporte de carga', 2, 1, 1, '5004', 7),
  ('hoteles_restaurantes', 'Hoteles y restaurantes', 2, 3.5, 3.5, '5004', 8)
on conflict (clave) do nothing;

-- Valor de la UVT y ajustes de la exógena (ajustes ya existe; valor numérico).
insert into public.ajustes (clave, valor) values
  ('uvt', 52374),
  ('exogena_cuantia_menor', 0),
  ('exogena_concepto_1007', 4001)
on conflict (clave) do nothing;

-- ---------- 4) Movimientos: a quién (tercero) y retención practicada ----------
alter table public.movimientos add column if not exists tercero_id bigint references public.terceros (id);
alter table public.movimientos add column if not exists retencion_concepto text references public.conceptos_retencion (clave);
alter table public.movimientos add column if not exists retencion_tarifa numeric(6, 3) not null default 0;
alter table public.movimientos add column if not exists retencion_valor numeric(14, 2) not null default 0 check (retencion_valor >= 0);
create index if not exists movimientos_tercero on public.movimientos (tercero_id) where tercero_id is not null;

-- Al insertar, el movimiento toma el tercero y la retención que dejó lista registrar_movimiento_cuenta.
create or replace function public.asignar_cuenta_movimiento()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.cuenta_id is null then
    if new.tipo = 'reverso' then
      select cuenta_id into new.cuenta_id from public.movimientos where id = new.reverso_de;
    elsif new.tipo not in ('traslado_entrada', 'traslado_salida') then
      new.cuenta_id := nullif(current_setting('tesoreria.cuenta', true), '')::bigint;
    end if;
  end if;
  if new.beneficiario is null and new.tipo in ('gasto', 'ajuste_salida') then
    new.beneficiario := nullif(trim(coalesce(current_setting('tesoreria.beneficiario', true), '')), '');
  end if;
  if new.tipo in ('gasto', 'ajuste_salida') then
    new.tercero_id := coalesce(new.tercero_id, nullif(current_setting('tesoreria.tercero', true), '')::bigint);
  end if;
  if new.tipo = 'gasto' and nullif(current_setting('tesoreria.ret_concepto', true), '') is not null then
    new.retencion_concepto := current_setting('tesoreria.ret_concepto', true);
    new.retencion_tarifa := coalesce(nullif(current_setting('tesoreria.ret_tarifa', true), '')::numeric, 0);
    new.retencion_valor := coalesce(nullif(current_setting('tesoreria.ret_valor', true), '')::numeric, 0);
  end if;
  if new.cuenta_id is not null and new.tipo <> 'reverso'
     and not exists (select 1 from public.cuentas where id = new.cuenta_id and activo) then
    raise exception 'La cuenta no existe o está inactiva.';
  end if;
  return new;
end;
$$;

-- Registrar con caja/banco, a quién se le pagó y, si aplica, la retención.
drop function if exists public.registrar_movimiento_cuenta(bigint, public.tipo_movimiento, numeric, date, text, bigint, bigint, text, text);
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
  p_retencion text default null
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
      insert into public.terceros (nombre, documento, tipo_documento)
      values (v_benef, v_doc, case when v_doc ~ '^[89][0-9]{8}$' then 'NIT' else 'CC' end)
      returning * into v_ter;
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
revoke all on function public.registrar_movimiento_cuenta(bigint, public.tipo_movimiento, numeric, date, text, bigint, bigint, text, text, text, text) from public, anon;
grant execute on function public.registrar_movimiento_cuenta(bigint, public.tipo_movimiento, numeric, date, text, bigint, bigint, text, text, text, text) to authenticated;

-- La retención y el tercero no se pueden cambiar después: proteger_movimientos ya impide editar movimientos.
drop trigger if exists movimientos_proteger_retencion on public.movimientos;
drop function if exists public.proteger_retencion();

-- ---------- 5) Permisos y auditoría ----------
alter table public.terceros enable row level security;
alter table public.conceptos_retencion enable row level security;
drop policy if exists terceros_ver on public.terceros;
create policy terceros_ver on public.terceros for select to authenticated using (public.rol_actual() is not null);
drop policy if exists terceros_crear on public.terceros;
create policy terceros_crear on public.terceros for insert to authenticated
  with check (public.rol_actual() in ('admin', 'pastor', 'tesorero'));
drop policy if exists terceros_editar on public.terceros;
create policy terceros_editar on public.terceros for update to authenticated
  using (public.rol_actual() in ('admin', 'pastor', 'tesorero')) with check (public.rol_actual() in ('admin', 'pastor', 'tesorero'));
drop policy if exists conceptos_ver on public.conceptos_retencion;
create policy conceptos_ver on public.conceptos_retencion for select to authenticated using (true);
drop policy if exists conceptos_editar on public.conceptos_retencion;
create policy conceptos_editar on public.conceptos_retencion for update to authenticated
  using (public.rol_actual() in ('admin', 'tesorero')) with check (public.rol_actual() in ('admin', 'tesorero'));
revoke all on public.terceros, public.conceptos_retencion from anon;
grant select, insert, update on public.terceros to authenticated;
grant select, update on public.conceptos_retencion to authenticated;

drop trigger if exists terceros_auditoria on public.terceros;
create trigger terceros_auditoria after insert or update or delete on public.terceros
  for each row execute function public.registrar_auditoria();
drop trigger if exists conceptos_retencion_auditoria on public.conceptos_retencion;
create trigger conceptos_retencion_auditoria after insert or update or delete on public.conceptos_retencion
  for each row execute function public.registrar_auditoria();
