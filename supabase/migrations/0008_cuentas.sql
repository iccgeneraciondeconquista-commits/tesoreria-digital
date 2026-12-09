-- Caja y banco: dónde está físicamente el dinero.
--  * cuentas: efectivo (caja), banco o billetera digital.
--  * Cada ingreso, gasto, saldo inicial o ajuste indica de qué cuenta sale o a cuál entra.
--  * traslados_cuenta: mover dinero entre cuentas (p. ej. consignar el efectivo en el banco).
--  * conciliaciones: comparar el saldo de la app con el extracto del banco en una fecha.

create table if not exists public.cuentas (
  id bigint generated always as identity primary key,
  nombre text not null unique check (length(trim(nombre)) > 0),
  tipo text not null check (tipo in ('efectivo', 'banco', 'digital')),
  detalle text,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

alter table public.movimientos add column if not exists cuenta_id bigint references public.cuentas (id);

create table if not exists public.traslados_cuenta (
  id bigint generated always as identity primary key,
  cuenta_origen bigint not null references public.cuentas (id),
  cuenta_destino bigint not null references public.cuentas (id),
  monto numeric(14, 2) not null check (monto > 0),
  fecha date not null,
  descripcion text not null check (length(trim(descripcion)) > 0),
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now(),
  anulado boolean not null default false,
  motivo_anulacion text,
  check (cuenta_origen <> cuenta_destino)
);

create table if not exists public.conciliaciones (
  id bigint generated always as identity primary key,
  cuenta_id bigint not null references public.cuentas (id),
  fecha date not null,
  saldo_extracto numeric(14, 2) not null,
  saldo_app numeric(14, 2) not null,
  diferencia numeric(14, 2) generated always as (saldo_extracto - saldo_app) stored,
  nota text,
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now()
);

insert into public.cuentas (nombre, tipo) values ('Caja (efectivo)', 'efectivo') on conflict do nothing;

-- Auditoría de las tablas nuevas.
do $$
declare t text;
begin
  foreach t in array array['cuentas', 'traslados_cuenta', 'conciliaciones'] loop
    execute format('drop trigger if exists %I_auditoria on public.%I', t, t);
    execute format('create trigger %I_auditoria after insert or update or delete on public.%I
                    for each row execute function public.registrar_auditoria()', t, t);
  end loop;
end $$;

-- La cuenta del movimiento llega por un ajuste de la transacción; el reverso usa la del original.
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
  if new.cuenta_id is not null and new.tipo <> 'reverso'
     and not exists (select 1 from public.cuentas where id = new.cuenta_id and activo) then
    raise exception 'La cuenta no existe o está inactiva.';
  end if;
  return new;
end;
$$;

drop trigger if exists movimientos_cuenta on public.movimientos;
create trigger movimientos_cuenta
before insert on public.movimientos
for each row execute function public.asignar_cuenta_movimiento();

create or replace function public.registrar_movimiento_cuenta(
  p_departamento_id bigint,
  p_tipo public.tipo_movimiento,
  p_monto numeric,
  p_fecha date,
  p_descripcion text,
  p_cuenta_id bigint,
  p_categoria_id bigint default null,
  p_sobregiro_autorizado_por text default null
)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare v_id bigint;
begin
  perform set_config('tesoreria.cuenta', coalesce(p_cuenta_id::text, ''), true);
  v_id := public.registrar_movimiento(p_departamento_id, p_tipo, p_monto, p_fecha, p_descripcion, p_categoria_id, p_sobregiro_autorizado_por);
  perform set_config('tesoreria.cuenta', '', true);
  return v_id;
end;
$$;

-- Saldo de una cuenta (hasta una fecha, si se indica). Lo eliminado no cuenta. Solo quien ve todo.
create or replace function public.saldo_cuenta(p_cuenta bigint, p_hasta date default null)
returns numeric
language sql stable security definer set search_path = public
as $$
  select case when public.ve_todo() then
    coalesce((select sum(case when naturaleza = 'entrada' then monto else -monto end)
              from public.movimientos
              where cuenta_id = p_cuenta and anulado_por is null and tipo <> 'reverso'
                and (p_hasta is null or fecha <= p_hasta)), 0)
  + coalesce((select sum(monto) from public.traslados_cuenta
              where cuenta_destino = p_cuenta and not anulado and (p_hasta is null or fecha <= p_hasta)), 0)
  - coalesce((select sum(monto) from public.traslados_cuenta
              where cuenta_origen = p_cuenta and not anulado and (p_hasta is null or fecha <= p_hasta)), 0)
  end
$$;

create or replace function public.exigir_tesoreria()
returns void
language plpgsql stable security definer set search_path = public
as $$
begin
  if coalesce(public.rol_actual() in ('tesorero', 'admin'), false) = false then
    raise exception 'Solo tesorería o el administrador pueden hacer esta operación.';
  end if;
end;
$$;

create or replace function public.registrar_traslado_cuenta(p_origen bigint, p_destino bigint, p_monto numeric, p_fecha date, p_descripcion text)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare v_id bigint;
begin
  perform public.exigir_tesoreria();
  if exists (select 1 from public.periodos where anio = extract(year from p_fecha)::int
             and mes = extract(month from p_fecha)::int and estado = 'cerrado') then
    raise exception 'Ese mes está cerrado.';
  end if;
  if not exists (select 1 from public.cuentas where id = p_origen and activo)
     or not exists (select 1 from public.cuentas where id = p_destino and activo) then
    raise exception 'Las dos cuentas deben existir y estar activas.';
  end if;
  insert into public.traslados_cuenta (cuenta_origen, cuenta_destino, monto, fecha, descripcion, creado_por)
  values (p_origen, p_destino, round(p_monto, 2), p_fecha, trim(p_descripcion), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.proteger_traslados_cuenta()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then raise exception 'Los traslados no se borran; se eliminan con motivo.'; end if;
  if current_setting('tesoreria.anulando', true) is distinct from 'si' or old.anulado
     or new.monto <> old.monto or new.fecha <> old.fecha or new.cuenta_origen <> old.cuenta_origen
     or new.cuenta_destino <> old.cuenta_destino or new.creado_por <> old.creado_por then
    raise exception 'Los traslados no se pueden modificar.';
  end if;
  return new;
end;
$$;

drop trigger if exists traslados_cuenta_proteger on public.traslados_cuenta;
create trigger traslados_cuenta_proteger
before update or delete on public.traslados_cuenta
for each row execute function public.proteger_traslados_cuenta();

create or replace function public.anular_traslado_cuenta(p_id bigint, p_motivo text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if public.rol_actual() is distinct from 'admin' then
    raise exception 'Solo el administrador puede eliminar traslados.';
  end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Indique el motivo.'; end if;
  if not exists (select 1 from public.traslados_cuenta where id = p_id and not anulado) then
    raise exception 'El traslado no existe o ya fue eliminado.';
  end if;
  if exists (select 1 from public.traslados_cuenta t join public.periodos p
             on p.anio = extract(year from t.fecha)::int and p.mes = extract(month from t.fecha)::int
             where t.id = p_id and p.estado = 'cerrado') then
    raise exception 'Ese mes está cerrado.';
  end if;
  perform set_config('tesoreria.anulando', 'si', true);
  update public.traslados_cuenta set anulado = true, motivo_anulacion = trim(p_motivo) where id = p_id;
  perform set_config('tesoreria.anulando', 'no', true);
end;
$$;

create or replace function public.conciliar_cuenta(p_cuenta bigint, p_fecha date, p_saldo_extracto numeric, p_nota text default null)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare v_id bigint;
begin
  perform public.exigir_tesoreria();
  if not exists (select 1 from public.cuentas where id = p_cuenta) then raise exception 'La cuenta no existe.'; end if;
  insert into public.conciliaciones (cuenta_id, fecha, saldo_extracto, saldo_app, nota, creado_por)
  values (p_cuenta, p_fecha, round(p_saldo_extracto, 2), public.saldo_cuenta(p_cuenta, p_fecha), nullif(trim(p_nota), ''), auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create or replace view public.v_cuentas
with (security_invoker = true)
as
select c.id, c.nombre, c.tipo, c.detalle, c.activo, public.saldo_cuenta(c.id) as saldo
from public.cuentas c;

-- Permisos
alter table public.cuentas enable row level security;
alter table public.traslados_cuenta enable row level security;
alter table public.conciliaciones enable row level security;
drop policy if exists cuentas_ver on public.cuentas;
create policy cuentas_ver on public.cuentas for select to authenticated using (true);
drop policy if exists cuentas_crear on public.cuentas;
create policy cuentas_crear on public.cuentas for insert to authenticated
  with check (public.rol_actual() in ('admin', 'tesorero'));
drop policy if exists cuentas_editar on public.cuentas;
create policy cuentas_editar on public.cuentas for update to authenticated
  using (public.rol_actual() in ('admin', 'tesorero')) with check (public.rol_actual() in ('admin', 'tesorero'));
drop policy if exists traslados_cuenta_ver on public.traslados_cuenta;
create policy traslados_cuenta_ver on public.traslados_cuenta for select to authenticated using (public.ve_todo());
drop policy if exists conciliaciones_ver on public.conciliaciones;
create policy conciliaciones_ver on public.conciliaciones for select to authenticated using (public.ve_todo());

revoke all on public.cuentas, public.traslados_cuenta, public.conciliaciones, public.v_cuentas from anon;
grant select on public.cuentas, public.traslados_cuenta, public.conciliaciones, public.v_cuentas to authenticated;
grant insert, update on public.cuentas to authenticated;
revoke all on function public.registrar_movimiento_cuenta(bigint, public.tipo_movimiento, numeric, date, text, bigint, bigint, text) from public, anon;
revoke all on function public.saldo_cuenta(bigint, date) from public, anon;
revoke all on function public.registrar_traslado_cuenta(bigint, bigint, numeric, date, text) from public, anon;
revoke all on function public.anular_traslado_cuenta(bigint, text) from public, anon;
revoke all on function public.conciliar_cuenta(bigint, date, numeric, text) from public, anon;
grant execute on function public.registrar_movimiento_cuenta(bigint, public.tipo_movimiento, numeric, date, text, bigint, bigint, text) to authenticated;
grant execute on function public.saldo_cuenta(bigint, date) to authenticated;
grant execute on function public.registrar_traslado_cuenta(bigint, bigint, numeric, date, text) to authenticated;
grant execute on function public.anular_traslado_cuenta(bigint, text) to authenticated;
grant execute on function public.conciliar_cuenta(bigint, date, numeric, text) to authenticated;
