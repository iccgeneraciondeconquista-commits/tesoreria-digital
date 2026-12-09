-- Siguiente nivel: a quién se le paga (proveedores), ofrendas y diezmos por culto, y ajustes de alertas.

-- ---------- 1) Beneficiario (a quién se le pagó) ----------
alter table public.movimientos add column if not exists beneficiario text;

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
  if new.cuenta_id is not null and new.tipo <> 'reverso'
     and not exists (select 1 from public.cuentas where id = new.cuenta_id and activo) then
    raise exception 'La cuenta no existe o está inactiva.';
  end if;
  return new;
end;
$$;

drop function if exists public.registrar_movimiento_cuenta(bigint, public.tipo_movimiento, numeric, date, text, bigint, bigint, text);
create or replace function public.registrar_movimiento_cuenta(
  p_departamento_id bigint,
  p_tipo public.tipo_movimiento,
  p_monto numeric,
  p_fecha date,
  p_descripcion text,
  p_cuenta_id bigint,
  p_categoria_id bigint default null,
  p_sobregiro_autorizado_por text default null,
  p_beneficiario text default null
)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare v_id bigint;
begin
  perform set_config('tesoreria.cuenta', coalesce(p_cuenta_id::text, ''), true);
  perform set_config('tesoreria.beneficiario', coalesce(p_beneficiario, ''), true);
  v_id := public.registrar_movimiento(p_departamento_id, p_tipo, p_monto, p_fecha, p_descripcion, p_categoria_id, p_sobregiro_autorizado_por);
  perform set_config('tesoreria.cuenta', '', true);
  perform set_config('tesoreria.beneficiario', '', true);
  return v_id;
end;
$$;
revoke all on function public.registrar_movimiento_cuenta(bigint, public.tipo_movimiento, numeric, date, text, bigint, bigint, text, text) from public, anon;
grant execute on function public.registrar_movimiento_cuenta(bigint, public.tipo_movimiento, numeric, date, text, bigint, bigint, text, text) to authenticated;

create or replace function public.importar_movimientos(p_filas jsonb)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  f jsonb;
  n int := 0;
begin
  if jsonb_typeof(p_filas) is distinct from 'array' or jsonb_array_length(p_filas) = 0 then
    raise exception 'No hay filas para importar.';
  end if;
  if jsonb_array_length(p_filas) > 500 then
    raise exception 'Máximo 500 filas por archivo.';
  end if;
  for f in select * from jsonb_array_elements(p_filas) loop
    begin
      if (f->>'tipo') not in ('saldo_inicial', 'ingreso', 'gasto', 'ajuste_entrada', 'ajuste_salida') then
        raise exception 'tipo no permitido';
      end if;
      perform public.registrar_movimiento_cuenta(
        (f->>'departamento_id')::bigint,
        (f->>'tipo')::public.tipo_movimiento,
        (f->>'monto')::numeric,
        (f->>'fecha')::date,
        f->>'descripcion',
        (f->>'cuenta_id')::bigint,
        nullif(f->>'categoria_id', '')::bigint,
        nullif(f->>'autoriza', ''),
        nullif(f->>'beneficiario', '')
      );
    exception when others then
      raise exception 'Fila %: %', coalesce(f->>'fila', '?'), sqlerrm;
    end;
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------- 2) Ofrendas y diezmos por culto ----------
insert into public.categorias (nombre, tipo) values ('Diezmos', 'ingreso'), ('Ofrenda especial', 'ingreso')
on conflict do nothing;

create table if not exists public.recaudos (
  id bigint generated always as identity primary key,
  fecha date not null,
  culto text not null check (length(trim(culto)) > 0),
  clase text not null check (clase in ('Ofrenda', 'Diezmos', 'Ofrenda especial')),
  departamento_id bigint not null references public.departamentos (id),
  efectivo numeric(14, 2) not null default 0 check (efectivo >= 0),
  transferencias numeric(14, 2) not null default 0 check (transferencias >= 0),
  mov_efectivo bigint references public.movimientos (id),
  mov_transferencias bigint references public.movimientos (id),
  contado_por_1 text not null check (length(trim(contado_por_1)) > 0),
  contado_por_2 text,
  nota text,
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  check (efectivo + transferencias > 0)
);

create or replace function public.registrar_recaudo(
  p_departamento_id bigint,
  p_fecha date,
  p_culto text,
  p_clase text,
  p_efectivo numeric,
  p_cuenta_efectivo bigint,
  p_transferencias numeric,
  p_cuenta_transferencias bigint,
  p_contado_por_1 text,
  p_contado_por_2 text default null,
  p_nota text default null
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
  if coalesce(trim(p_contado_por_1), '') = '' then
    raise exception 'Escriba quién contó el dinero.';
  end if;
  if coalesce(p_efectivo, 0) < 0 or coalesce(p_transferencias, 0) < 0 or coalesce(p_efectivo, 0) + coalesce(p_transferencias, 0) <= 0 then
    raise exception 'Escriba el valor en efectivo, en transferencias o en ambos.';
  end if;
  select id into v_cat from public.categorias where nombre = p_clase and tipo = 'ingreso' and activo;
  if p_clase = 'Ofrenda' and v_cat is null then
    select id into v_cat from public.categorias where nombre = 'Ofrenda' and tipo = 'ingreso';
  end if;
  v_desc := p_clase || ' · ' || trim(p_culto)
    || ' · contó ' || trim(p_contado_por_1) || coalesce(' y ' || nullif(trim(p_contado_por_2), ''), '');
  if coalesce(p_efectivo, 0) > 0 then
    if p_cuenta_efectivo is null then raise exception 'Elija dónde queda el efectivo.'; end if;
    v_m1 := public.registrar_movimiento_cuenta(p_departamento_id, 'ingreso', p_efectivo, p_fecha, v_desc || ' (efectivo)', p_cuenta_efectivo, v_cat);
  end if;
  if coalesce(p_transferencias, 0) > 0 then
    if p_cuenta_transferencias is null then raise exception 'Elija a qué cuenta llegaron las transferencias.'; end if;
    v_m2 := public.registrar_movimiento_cuenta(p_departamento_id, 'ingreso', p_transferencias, p_fecha, v_desc || ' (transferencias)', p_cuenta_transferencias, v_cat);
  end if;
  insert into public.recaudos (fecha, culto, clase, departamento_id, efectivo, transferencias, mov_efectivo, mov_transferencias,
                               contado_por_1, contado_por_2, nota, creado_por)
  values (p_fecha, trim(p_culto), p_clase, p_departamento_id, round(coalesce(p_efectivo, 0), 2), round(coalesce(p_transferencias, 0), 2),
          v_m1, v_m2, trim(p_contado_por_1), nullif(trim(p_contado_por_2), ''), nullif(trim(p_nota), ''), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

-- Recaudos vigentes: lo eliminado (movimiento anulado) no cuenta.
create or replace view public.v_recaudos
with (security_invoker = true)
as
select r.id, r.fecha, r.culto, r.clase, r.departamento_id, d.nombre as departamento,
  case when m1.id is not null and m1.anulado_por is null then r.efectivo else 0 end as efectivo,
  case when m2.id is not null and m2.anulado_por is null then r.transferencias else 0 end as transferencias,
  r.contado_por_1, r.contado_por_2, r.nota, r.creado_en, r.mov_efectivo, r.mov_transferencias,
  coalesce(m1.anulado_por, 0) <> 0 or coalesce(m2.anulado_por, 0) <> 0 as tiene_eliminado
from public.recaudos r
join public.departamentos d on d.id = r.departamento_id and not d.eliminado
left join public.movimientos m1 on m1.id = r.mov_efectivo
left join public.movimientos m2 on m2.id = r.mov_transferencias
where (m1.id is not null and m1.anulado_por is null) or (m2.id is not null and m2.anulado_por is null);

-- ---------- 3) Ajustes de alertas ----------
create table if not exists public.ajustes (
  clave text primary key,
  valor numeric(14, 2) not null check (valor >= 0)
);
insert into public.ajustes (clave, valor) values ('alerta_saldo_bajo', 100000), ('alerta_gasto_alto', 1000000)
on conflict do nothing;

-- ---------- Permisos y auditoría ----------
alter table public.recaudos enable row level security;
alter table public.ajustes enable row level security;
drop policy if exists recaudos_ver on public.recaudos;
create policy recaudos_ver on public.recaudos for select to authenticated using (public.puede_ver_departamento(departamento_id));
drop policy if exists ajustes_ver on public.ajustes;
create policy ajustes_ver on public.ajustes for select to authenticated using (true);
drop policy if exists ajustes_editar on public.ajustes;
create policy ajustes_editar on public.ajustes for update to authenticated
  using (public.rol_actual() in ('admin', 'tesorero')) with check (public.rol_actual() in ('admin', 'tesorero'));

revoke all on public.recaudos, public.ajustes, public.v_recaudos from anon;
grant select on public.recaudos, public.ajustes, public.v_recaudos to authenticated;
grant update on public.ajustes to authenticated;
revoke all on function public.registrar_recaudo(bigint, date, text, text, numeric, bigint, numeric, bigint, text, text, text) from public, anon;
grant execute on function public.registrar_recaudo(bigint, date, text, text, numeric, bigint, numeric, bigint, text, text, text) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['recaudos', 'ajustes'] loop
    execute format('drop trigger if exists %I_auditoria on public.%I', t, t);
    execute format('create trigger %I_auditoria after insert or update or delete on public.%I
                    for each row execute function public.registrar_auditoria()', t, t);
  end loop;
end $$;
