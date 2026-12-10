-- TESORERÍA DIGITAL · Instalación completa en un solo paso.
-- Pegue todo este archivo en Supabase > SQL Editor y pulse Run.

-- =====================================================================
-- TESORERÍA DIGITAL · Esquema principal
-- Versión 1: sin flujo de aprobación de gastos (decisión 2026-12-04).
-- Tesorería registra ingresos y gastos; el saldo se calcula siempre
-- desde los movimientos. Ningún movimiento se edita ni se borra:
-- los errores se corrigen con un movimiento de reverso.
-- =====================================================================

-- ---------- Tipos ----------
create type public.rol_usuario as enum ('admin', 'pastor', 'tesorero', 'lider', 'auditor');
create type public.tipo_movimiento as enum (
  'saldo_inicial', 'ingreso', 'gasto', 'traslado_entrada', 'traslado_salida',
  'ajuste_entrada', 'ajuste_salida', 'reverso'
);
create type public.naturaleza_movimiento as enum ('entrada', 'salida');
-- 'pendiente' y 'rechazado' quedan reservados para el futuro flujo de aprobación.
create type public.estado_movimiento as enum ('pendiente', 'ejecutado', 'rechazado');

-- ---------- Tablas ----------
create table public.perfiles (
  id uuid primary key references auth.users (id) on delete restrict,
  nombre text not null,
  email text not null,
  rol public.rol_usuario not null default 'lider',
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create table public.departamentos (
  id bigint generated always as identity primary key,
  nombre text not null unique,
  codigo text unique,
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create table public.usuario_departamento (
  usuario_id uuid not null references public.perfiles (id) on delete cascade,
  departamento_id bigint not null references public.departamentos (id) on delete restrict,
  primary key (usuario_id, departamento_id)
);

create table public.categorias (
  id bigint generated always as identity primary key,
  nombre text not null,
  tipo text not null check (tipo in ('ingreso', 'gasto')),
  activo boolean not null default true,
  unique (nombre, tipo)
);

create table public.periodos (
  anio int not null check (anio between 2020 and 2100),
  mes int not null check (mes between 1 and 12),
  estado text not null default 'abierto' check (estado in ('abierto', 'cerrado')),
  cerrado_por uuid references public.perfiles (id),
  cerrado_en timestamptz,
  primary key (anio, mes)
);

create table public.presupuestos (
  id bigint generated always as identity primary key,
  departamento_id bigint not null references public.departamentos (id),
  anio int not null,
  monto numeric(14, 2) not null check (monto >= 0),
  creado_por uuid references public.perfiles (id) default auth.uid(),
  creado_en timestamptz not null default now(),
  unique (departamento_id, anio)
);

create table public.movimientos (
  id bigint generated always as identity primary key,
  departamento_id bigint not null references public.departamentos (id),
  tipo public.tipo_movimiento not null,
  naturaleza public.naturaleza_movimiento not null,
  categoria_id bigint references public.categorias (id),
  monto numeric(14, 2) not null check (monto > 0),
  fecha date not null,
  descripcion text not null check (length(trim(descripcion)) > 0),
  estado public.estado_movimiento not null default 'ejecutado',
  sobregiro_autorizado_por text,
  reverso_de bigint references public.movimientos (id),
  anulado_por bigint references public.movimientos (id),
  motivo_anulacion text,
  grupo_traslado uuid,
  creado_por uuid not null references public.perfiles (id),
  creado_en timestamptz not null default now()
);
create index on public.movimientos (departamento_id, fecha);
create unique index movimientos_un_solo_reverso on public.movimientos (reverso_de) where reverso_de is not null;

create table public.soportes (
  id bigint generated always as identity primary key,
  movimiento_id bigint not null references public.movimientos (id),
  ruta text not null,
  nombre_archivo text not null,
  subido_por uuid not null references public.perfiles (id) default auth.uid(),
  creado_en timestamptz not null default now()
);

create table public.cierres (
  anio int not null,
  mes int not null,
  departamento_id bigint not null references public.departamentos (id),
  saldo_inicial numeric(14, 2) not null,
  entradas numeric(14, 2) not null,
  salidas numeric(14, 2) not null,
  saldo_final numeric(14, 2) not null,
  creado_en timestamptz not null default now(),
  primary key (anio, mes, departamento_id),
  foreign key (anio, mes) references public.periodos (anio, mes)
);

create table public.auditoria (
  id bigint generated always as identity primary key,
  tabla text not null,
  registro_id text,
  accion text not null,
  usuario_id uuid,
  antes jsonb,
  despues jsonb,
  en timestamptz not null default now()
);

-- ---------- Funciones de permisos ----------
create or replace function public.rol_actual()
returns public.rol_usuario
language sql stable security definer set search_path = public
as $$
  select rol from public.perfiles where id = auth.uid() and activo
$$;

create or replace function public.ve_todo()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce(public.rol_actual() in ('admin', 'pastor', 'tesorero', 'auditor'), false)
$$;

create or replace function public.puede_ver_departamento(dep bigint)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.ve_todo() or exists (
    select 1 from public.usuario_departamento ud
    join public.perfiles p on p.id = ud.usuario_id and p.activo
    where ud.usuario_id = auth.uid() and ud.departamento_id = dep
  )
$$;

-- ---------- Saldos (siempre calculados) ----------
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
left join public.movimientos m on m.departamento_id = d.id and m.estado = 'ejecutado'
group by d.id, d.nombre, d.activo;

create or replace function public.saldo_departamento(dep bigint)
returns numeric
language sql stable security definer set search_path = public
as $$
  select coalesce(sum(case when naturaleza = 'entrada' then monto else -monto end), 0)
  from public.movimientos
  where departamento_id = dep and estado = 'ejecutado'
$$;

-- ---------- Reglas de integridad (triggers) ----------

-- Los movimientos no se borran ni se editan. La única actualización
-- permitida es marcar "anulado_por" desde la función anular_movimiento.
create or replace function public.proteger_movimientos()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Los movimientos no se pueden eliminar. Use la anulación con reverso.';
  end if;
  if current_setting('tesoreria.anulando', true) is distinct from 'si'
     or new.id <> old.id or new.monto <> old.monto or new.departamento_id <> old.departamento_id
     or new.tipo <> old.tipo or new.naturaleza <> old.naturaleza or new.fecha <> old.fecha
     or new.descripcion <> old.descripcion or new.estado <> old.estado
     or new.creado_por <> old.creado_por or old.anulado_por is not null then
    raise exception 'Los movimientos no se pueden modificar. Use la anulación con reverso.';
  end if;
  return new;
end;
$$;

create trigger movimientos_proteger
before update or delete on public.movimientos
for each row execute function public.proteger_movimientos();

-- No se registran movimientos en un mes cerrado.
create or replace function public.validar_periodo_abierto()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if exists (
    select 1 from public.periodos
    where anio = extract(year from new.fecha)::int
      and mes = extract(month from new.fecha)::int
      and estado = 'cerrado'
  ) then
    raise exception 'El mes % de % está cerrado. No se pueden registrar movimientos en él.',
      extract(month from new.fecha)::int, extract(year from new.fecha)::int;
  end if;
  return new;
end;
$$;

create trigger movimientos_periodo_abierto
before insert on public.movimientos
for each row execute function public.validar_periodo_abierto();

-- Bitácora de auditoría para todas las tablas.
create or replace function public.registrar_auditoria()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  fila jsonb;
begin
  fila := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  insert into public.auditoria (tabla, registro_id, accion, usuario_id, antes, despues)
  values (
    tg_table_name,
    coalesce(fila ->> 'id', fila ->> 'departamento_id', concat_ws('-', fila ->> 'anio', fila ->> 'mes')),
    lower(tg_op),
    auth.uid(),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['perfiles', 'departamentos', 'usuario_departamento', 'categorias',
                           'periodos', 'presupuestos', 'movimientos', 'soportes', 'cierres']
  loop
    execute format('create trigger %I_auditoria after insert or update or delete on public.%I
                    for each row execute function public.registrar_auditoria()', t, t);
  end loop;
end $$;

-- La auditoría no se modifica ni se borra.
create or replace function public.proteger_auditoria()
returns trigger
language plpgsql
as $$
begin
  raise exception 'La bitácora de auditoría no se puede modificar ni eliminar.';
end;
$$;

create trigger auditoria_proteger
before update or delete on public.auditoria
for each row execute function public.proteger_auditoria();

-- Crear el perfil al registrarse un usuario. El primer usuario es administrador.
create or replace function public.crear_perfil_nuevo_usuario()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.perfiles (id, nombre, email, rol)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'nombre', split_part(new.email, '@', 1)),
    new.email,
    case when exists (select 1 from public.perfiles) then 'lider'::public.rol_usuario
         else 'admin'::public.rol_usuario end
  );
  return new;
end;
$$;

create trigger al_crear_usuario
after insert on auth.users
for each row execute function public.crear_perfil_nuevo_usuario();

-- ---------- Operaciones financieras (únicas puertas de escritura) ----------

create or replace function public.exigir_tesorero()
returns void
language plpgsql stable security definer set search_path = public
as $$
begin
  if public.rol_actual() is distinct from 'tesorero' then
    raise exception 'Solo el tesorero puede registrar operaciones financieras.';
  end if;
end;
$$;

create or replace function public.registrar_movimiento(
  p_departamento_id bigint,
  p_tipo public.tipo_movimiento,
  p_monto numeric,
  p_fecha date,
  p_descripcion text,
  p_categoria_id bigint default null,
  p_sobregiro_autorizado_por text default null
)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_nat public.naturaleza_movimiento;
  v_saldo numeric;
  v_id bigint;
begin
  perform public.exigir_tesorero();

  if p_tipo in ('reverso', 'traslado_entrada', 'traslado_salida') then
    raise exception 'Use la función de anulación o de traslado para este tipo de movimiento.';
  end if;
  if not exists (select 1 from public.departamentos where id = p_departamento_id and activo) then
    raise exception 'El departamento no existe o está inactivo.';
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'El monto debe ser mayor que cero.';
  end if;
  if p_categoria_id is not null and not exists (
    select 1 from public.categorias c where c.id = p_categoria_id and c.activo
      and c.tipo = case when p_tipo = 'ingreso' then 'ingreso' else 'gasto' end
  ) then
    raise exception 'La categoría no corresponde al tipo de movimiento.';
  end if;

  v_nat := case when p_tipo in ('gasto', 'ajuste_salida') then 'salida' else 'entrada' end;

  -- Evitar saldos negativos sin autorización
  if v_nat = 'salida' then
    perform 1 from public.departamentos where id = p_departamento_id for update;
    v_saldo := public.saldo_departamento(p_departamento_id);
    if v_saldo - p_monto < 0 and coalesce(trim(p_sobregiro_autorizado_por), '') = '' then
      raise exception 'Saldo insuficiente: el departamento tiene % y el gasto es de %. Indique quién autoriza el sobregiro.',
        v_saldo, p_monto;
    end if;
  end if;

  insert into public.movimientos (
    departamento_id, tipo, naturaleza, categoria_id, monto, fecha, descripcion,
    estado, sobregiro_autorizado_por, creado_por
  ) values (
    p_departamento_id, p_tipo, v_nat, p_categoria_id, round(p_monto, 2), p_fecha, trim(p_descripcion),
    'ejecutado',
    case when v_nat = 'salida' and v_saldo - p_monto < 0 then trim(p_sobregiro_autorizado_por) end,
    auth.uid()
  ) returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.registrar_traslado(
  p_origen bigint,
  p_destino bigint,
  p_monto numeric,
  p_fecha date,
  p_descripcion text
)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_grupo uuid := gen_random_uuid();
  v_saldo numeric;
begin
  perform public.exigir_tesorero();
  if p_origen = p_destino then
    raise exception 'El origen y el destino deben ser distintos.';
  end if;
  if p_monto is null or p_monto <= 0 then
    raise exception 'El monto debe ser mayor que cero.';
  end if;
  perform 1 from public.departamentos where id = p_origen for update;
  v_saldo := public.saldo_departamento(p_origen);
  if v_saldo < p_monto then
    raise exception 'Saldo insuficiente en el departamento de origen (%).', v_saldo;
  end if;

  insert into public.movimientos (departamento_id, tipo, naturaleza, monto, fecha, descripcion, grupo_traslado, creado_por)
  values
    (p_origen, 'traslado_salida', 'salida', round(p_monto, 2), p_fecha, trim(p_descripcion), v_grupo, auth.uid()),
    (p_destino, 'traslado_entrada', 'entrada', round(p_monto, 2), p_fecha, trim(p_descripcion), v_grupo, auth.uid());
  return v_grupo;
end;
$$;

create or replace function public.anular_movimiento(p_id bigint, p_motivo text, p_fecha date default current_date)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v public.movimientos;
  v_rev bigint;
begin
  perform public.exigir_tesorero();
  if coalesce(trim(p_motivo), '') = '' then
    raise exception 'Debe indicar el motivo de la anulación.';
  end if;
  select * into v from public.movimientos where id = p_id for update;
  if not found then raise exception 'El movimiento no existe.'; end if;
  if v.tipo = 'reverso' then raise exception 'Un reverso no se puede anular.'; end if;
  if v.anulado_por is not null then raise exception 'El movimiento ya fue anulado.'; end if;
  if v.grupo_traslado is not null then
    raise exception 'Los traslados se corrigen con un traslado en sentido contrario.';
  end if;

  insert into public.movimientos (
    departamento_id, tipo, naturaleza, categoria_id, monto, fecha, descripcion,
    reverso_de, motivo_anulacion, creado_por
  ) values (
    v.departamento_id, 'reverso',
    case when v.naturaleza = 'entrada' then 'salida'::public.naturaleza_movimiento else 'entrada'::public.naturaleza_movimiento end,
    v.categoria_id, v.monto, p_fecha, 'Anulación de: ' || v.descripcion,
    v.id, trim(p_motivo), auth.uid()
  ) returning id into v_rev;

  perform set_config('tesoreria.anulando', 'si', true);
  update public.movimientos set anulado_por = v_rev, motivo_anulacion = trim(p_motivo) where id = p_id;
  perform set_config('tesoreria.anulando', 'no', true);
  return v_rev;
end;
$$;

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
  left join public.movimientos m on m.departamento_id = d.id and m.estado = 'ejecutado'
  group by d.id;
end;
$$;

create or replace function public.reabrir_mes(p_anio int, p_mes int, p_motivo text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if public.rol_actual() is distinct from 'pastor' then
    raise exception 'Solo el pastor puede reabrir un mes cerrado.';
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

-- ---------- Seguridad por filas (RLS) ----------
alter table public.perfiles enable row level security;
alter table public.departamentos enable row level security;
alter table public.usuario_departamento enable row level security;
alter table public.categorias enable row level security;
alter table public.periodos enable row level security;
alter table public.presupuestos enable row level security;
alter table public.movimientos enable row level security;
alter table public.soportes enable row level security;
alter table public.cierres enable row level security;
alter table public.auditoria enable row level security;

-- Perfiles: cada uno ve el suyo; los roles de dirección ven todos; solo admin modifica.
create policy perfiles_ver on public.perfiles for select to authenticated
  using (id = auth.uid() or public.ve_todo());
create policy perfiles_admin on public.perfiles for update to authenticated
  using (public.rol_actual() = 'admin') with check (public.rol_actual() = 'admin');

-- Departamentos
create policy departamentos_ver on public.departamentos for select to authenticated
  using (public.puede_ver_departamento(id));
create policy departamentos_crear on public.departamentos for insert to authenticated
  with check (public.rol_actual() in ('admin', 'tesorero'));
create policy departamentos_editar on public.departamentos for update to authenticated
  using (public.rol_actual() in ('admin', 'tesorero')) with check (public.rol_actual() in ('admin', 'tesorero'));

-- Asignación de líderes
create policy ud_ver on public.usuario_departamento for select to authenticated
  using (usuario_id = auth.uid() or public.ve_todo());
create policy ud_admin_ins on public.usuario_departamento for insert to authenticated
  with check (public.rol_actual() = 'admin');
create policy ud_admin_del on public.usuario_departamento for delete to authenticated
  using (public.rol_actual() = 'admin');

-- Categorías
create policy categorias_ver on public.categorias for select to authenticated using (true);
create policy categorias_crear on public.categorias for insert to authenticated
  with check (public.rol_actual() in ('admin', 'tesorero'));
create policy categorias_editar on public.categorias for update to authenticated
  using (public.rol_actual() in ('admin', 'tesorero')) with check (public.rol_actual() in ('admin', 'tesorero'));

-- Periodos y cierres: lectura para todos los autenticados (solo ven sus deptos en cierres).
create policy periodos_ver on public.periodos for select to authenticated using (true);
create policy cierres_ver on public.cierres for select to authenticated
  using (public.puede_ver_departamento(departamento_id));

-- Presupuestos
create policy presupuestos_ver on public.presupuestos for select to authenticated
  using (public.puede_ver_departamento(departamento_id));
create policy presupuestos_crear on public.presupuestos for insert to authenticated
  with check (public.rol_actual() in ('admin', 'tesorero'));
create policy presupuestos_editar on public.presupuestos for update to authenticated
  using (public.rol_actual() in ('admin', 'tesorero')) with check (public.rol_actual() in ('admin', 'tesorero'));

-- Movimientos: solo lectura directa. Toda escritura pasa por las funciones.
create policy movimientos_ver on public.movimientos for select to authenticated
  using (public.puede_ver_departamento(departamento_id));

-- Soportes
create policy soportes_ver on public.soportes for select to authenticated
  using (exists (select 1 from public.movimientos m where m.id = movimiento_id
                 and public.puede_ver_departamento(m.departamento_id)));
create policy soportes_crear on public.soportes for insert to authenticated
  with check (public.rol_actual() = 'tesorero' and subido_por = auth.uid());

-- Auditoría: solo lectura para dirección, tesorería y auditoría.
create policy auditoria_ver on public.auditoria for select to authenticated
  using (public.ve_todo());

-- Permisos de tablas para el rol autenticado (RLS decide las filas)
revoke all on all tables in schema public from anon;
grant usage on schema public to authenticated;
grant select on all tables in schema public to authenticated;
grant insert, update on public.departamentos, public.categorias, public.presupuestos to authenticated;
grant update on public.perfiles to authenticated;
grant insert, delete on public.usuario_departamento to authenticated;
grant insert on public.soportes to authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.rol_actual(), public.ve_todo(), public.puede_ver_departamento(bigint),
  public.saldo_departamento(bigint),
  public.registrar_movimiento(bigint, public.tipo_movimiento, numeric, date, text, bigint, text),
  public.registrar_traslado(bigint, bigint, numeric, date, text),
  public.anular_movimiento(bigint, text, date),
  public.cerrar_mes(int, int), public.reabrir_mes(int, int, text)
to authenticated;

-- ---------- Datos iniciales ----------
insert into public.categorias (nombre, tipo) values
  ('Ofrenda', 'ingreso'), ('Diezmo asignado', 'ingreso'), ('Donación', 'ingreso'),
  ('Actividad o evento', 'ingreso'), ('Otro ingreso', 'ingreso'),
  ('Alimentación y refrigerios', 'gasto'), ('Transporte', 'gasto'), ('Materiales e impresos', 'gasto'),
  ('Sonido y equipos', 'gasto'), ('Ayuda social', 'gasto'), ('Decoración', 'gasto'), ('Otro gasto', 'gasto');

-- Almacenamiento privado de soportes (facturas, recibos, fotos).
-- Ruta de cada archivo: <departamento_id>/<movimiento_id>/<archivo>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('soportes', 'soportes', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf'])
on conflict (id) do nothing;

-- Ver: quien puede ver el departamento de la carpeta.
create policy soportes_leer on storage.objects for select to authenticated
  using (bucket_id = 'soportes'
         and public.puede_ver_departamento(((storage.foldername(name))[1])::bigint));

-- Subir: solo el tesorero. No hay políticas de modificar ni borrar: los soportes son permanentes.
create policy soportes_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'soportes' and public.rol_actual() = 'tesorero');

-- Perfiles para usuarios creados antes de instalar (el más antiguo queda como administrador).
insert into public.perfiles (id, nombre, email, rol)
select u.id, split_part(u.email, '@', 1), u.email,
       case when u.n = 1 and not exists (select 1 from public.perfiles) then 'admin'::public.rol_usuario else 'lider'::public.rol_usuario end
from (select id, email, row_number() over (order by created_at) as n from auth.users) u
on conflict (id) do nothing;

-- Crear y eliminar usuarios desde la app sin necesitar la clave secreta de Supabase.
-- Solo el administrador puede usar estas funciones. Todo queda en auditoría (tabla perfiles).

create extension if not exists pgcrypto with schema extensions;

create or replace function public.admin_crear_usuario(
  p_email text,
  p_clave text,
  p_nombre text,
  p_rol public.rol_usuario,
  p_departamento_id bigint default null
)
returns uuid
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_id uuid := gen_random_uuid();
  v_email text := lower(trim(p_email));
begin
  if public.rol_actual() is distinct from 'admin' then
    raise exception 'Solo el administrador puede crear usuarios.';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'El correo no es válido.';
  end if;
  if length(coalesce(p_clave, '')) < 8 then
    raise exception 'La contraseña debe tener al menos 8 caracteres.';
  end if;
  if coalesce(trim(p_nombre), '') = '' then
    raise exception 'Escriba el nombre.';
  end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'Ya existe un usuario con ese correo.';
  end if;

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    crypt(p_clave, gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('nombre', trim(p_nombre)), now(), now(),
    '', '', '', '', '', '', '', ''
  );

  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (
    v_id::text, v_id,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
    'email', now(), now(), now()
  );

  -- El perfil lo crea el disparador al_crear_usuario; aquí se le pone el rol elegido.
  update public.perfiles set rol = p_rol, nombre = trim(p_nombre) where id = v_id;

  if p_departamento_id is not null then
    insert into public.usuario_departamento (usuario_id, departamento_id) values (v_id, p_departamento_id);
  end if;

  return v_id;
end;
$$;

-- Elimina un usuario que no tenga historial. Si ya registró o cerró algo, se debe inactivar
-- para no perder el rastro de quién hizo cada operación.
create or replace function public.admin_eliminar_usuario(p_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if public.rol_actual() is distinct from 'admin' then
    raise exception 'Solo el administrador puede eliminar usuarios.';
  end if;
  if p_id = auth.uid() then
    raise exception 'No puede eliminar su propio usuario.';
  end if;
  if not exists (select 1 from public.perfiles where id = p_id) then
    raise exception 'El usuario no existe.';
  end if;

  begin
    delete from public.perfiles where id = p_id;
  exception when foreign_key_violation then
    raise exception 'Este usuario ya tiene operaciones registradas y no se puede eliminar. Márquelo como Inactivo para que no pueda entrar.';
  end;

  delete from auth.users where id = p_id;
end;
$$;

revoke all on function public.admin_crear_usuario(text, text, text, public.rol_usuario, bigint) from public, anon;
revoke all on function public.admin_eliminar_usuario(uuid) from public, anon;
grant execute on function public.admin_crear_usuario(text, text, text, public.rol_usuario, bigint) to authenticated;
grant execute on function public.admin_eliminar_usuario(uuid) to authenticated;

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

-- Contraseñas: cada usuario cambia la temporal por una propia, y el administrador puede
-- restablecerla si alguien la olvida (sin depender del correo).

alter table public.perfiles add column if not exists debe_cambiar_clave boolean not null default false;

-- Quien recibe una contraseña temporal del administrador (desde la app) debe cambiarla al entrar.
create or replace function public.marcar_clave_temporal()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null and public.rol_actual() = 'admin' then
    new.debe_cambiar_clave := true;
  end if;
  return new;
end;
$$;

drop trigger if exists perfiles_clave_temporal on public.perfiles;
create trigger perfiles_clave_temporal
before insert on public.perfiles
for each row execute function public.marcar_clave_temporal();

create or replace function public.admin_restablecer_clave(p_id uuid, p_clave text)
returns void
language plpgsql security definer set search_path = public, extensions
as $$
begin
  if public.rol_actual() is distinct from 'admin' then
    raise exception 'Solo el administrador puede restablecer contraseñas.';
  end if;
  if length(coalesce(p_clave, '')) < 8 then
    raise exception 'La contraseña debe tener al menos 8 caracteres.';
  end if;
  update auth.users set encrypted_password = crypt(p_clave, gen_salt('bf')), updated_at = now() where id = p_id;
  if not found then raise exception 'El usuario no existe.'; end if;
  update public.perfiles set debe_cambiar_clave = (p_id <> auth.uid()) where id = p_id;
end;
$$;

create or replace function public.clave_cambiada()
returns void
language sql security definer set search_path = public
as $$
  update public.perfiles set debe_cambiar_clave = false where id = auth.uid();
$$;

revoke all on function public.admin_restablecer_clave(uuid, text) from public, anon;
revoke all on function public.clave_cambiada() from public, anon;
grant execute on function public.admin_restablecer_clave(uuid, text) to authenticated;
grant execute on function public.clave_cambiada() to authenticated;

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

-- ===== 0008_cuentas.sql =====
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

-- ===== 0009_reabrir_admin.sql =====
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

-- ===== 0010_eliminar_cierre.sql =====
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

-- ===== 0011_importar.sql =====
-- Importar varios movimientos de una vez (desde Excel). Todo o nada: si una fila falla,
-- no se guarda ninguna y el error dice qué fila revisar. Cada fila pasa por las mismas
-- reglas que un registro normal (permisos, mes cerrado, sobregiro, cuenta activa, auditoría).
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
        nullif(f->>'autoriza', '')
      );
    exception when others then
      raise exception 'Fila %: %', coalesce(f->>'fila', '?'), sqlerrm;
    end;
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke all on function public.importar_movimientos(jsonb) from public, anon;
grant execute on function public.importar_movimientos(jsonb) to authenticated;

-- ===== 0012_siguiente_nivel.sql =====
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

-- ===== 0013_diezmo_persona.sql =====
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

-- ===== 0014_verificar_comprobante.sql =====
-- Código de verificación de comprobantes: cada recibo PDF lleva un código que
-- cualquiera puede revisar en /verificar sin iniciar sesión.

create table if not exists public.clave_verificacion (
  id int primary key default 1 check (id = 1),
  clave text not null default md5(gen_random_uuid()::text || clock_timestamp()::text)
);
alter table public.clave_verificacion enable row level security;
-- Sin políticas: nadie la lee directamente, solo las funciones de abajo.
insert into public.clave_verificacion (id) values (1) on conflict (id) do nothing;
revoke all on public.clave_verificacion from public, anon, authenticated;

create or replace function public._codigo_movimiento(p_id bigint)
returns text
language sql stable security definer set search_path = public
as $$
  select upper(substr(h, 1, 5) || '-' || substr(h, 6, 5))
  from (
    select md5(m.id::text || '|' || m.creado_en::text || '|' || m.monto::text || '|' || c.clave) as h
    from public.movimientos m, public.clave_verificacion c
    where m.id = p_id
  ) x
$$;
revoke all on function public._codigo_movimiento(bigint) from public, anon, authenticated;

-- Para el PDF (solo usuarios con sesión).
create or replace function public.codigo_comprobante(p_id bigint)
returns text
language sql stable security definer set search_path = public
as $$ select public._codigo_movimiento(p_id) $$;
revoke all on function public.codigo_comprobante(bigint) from public, anon;
grant execute on function public.codigo_comprobante(bigint) to authenticated;

-- Verificación pública: con el número (RC-000123 o CE-000123) y el código.
create or replace function public.verificar_comprobante(p_numero text, p_codigo text)
returns table (numero text, fecha date, monto numeric, departamento text, clase text, eliminado boolean)
language plpgsql stable security definer set search_path = public
as $$
declare
  v_id bigint;
  v_pref text := upper(substring(trim(coalesce(p_numero, '')) from '^([A-Za-z]{2})'));
begin
  v_id := nullif(regexp_replace(coalesce(p_numero, ''), '\D', '', 'g'), '')::bigint;
  if v_id is null then return; end if;
  return query
    select (case when m.naturaleza = 'entrada' then 'RC-' else 'CE-' end) || lpad(m.id::text, 6, '0'),
           m.fecha, m.monto, d.nombre,
           case when m.naturaleza = 'entrada' then 'Recibo de caja' else 'Comprobante de egreso' end,
           m.anulado_por is not null
    from public.movimientos m
    join public.departamentos d on d.id = m.departamento_id
    where m.id = v_id
      and m.tipo <> 'reverso'
      and (v_pref is null or v_pref = case when m.naturaleza = 'entrada' then 'RC' else 'CE' end)
      and public._codigo_movimiento(m.id) = upper(regexp_replace(trim(coalesce(p_codigo, '')), '\s', '', 'g'));
end $$;
revoke all on function public.verificar_comprobante(text, text) from public;
grant execute on function public.verificar_comprobante(text, text) to anon, authenticated;

-- ===== 0015_diezmantes.sql =====
-- Lista de personas que dan diezmo (diezmantes): se escogen al registrar un diezmo
-- y sirven para el certificado anual de donaciones.

create table if not exists public.diezmantes (
  id bigserial primary key,
  nombre text not null check (length(trim(nombre)) > 0),
  documento text not null unique check (documento ~ '^[0-9A-Za-z]+$'),
  telefono text,
  correo text,
  direccion text,
  nota text,
  activo boolean not null default true,
  creado_por uuid references auth.users (id),
  creado_en timestamptz not null default now()
);
alter table public.recaudos add column if not exists diezmante_id bigint references public.diezmantes (id);

-- Personas que ya estaban en diezmos registrados.
insert into public.diezmantes (nombre, documento, creado_por)
select distinct on (aportante_documento) aportante, aportante_documento, creado_por
from public.recaudos
where clase = 'Diezmos' and aportante_documento is not null and aportante is not null
order by aportante_documento, id desc
on conflict (documento) do nothing;
update public.recaudos r set diezmante_id = d.id
from public.diezmantes d
where r.diezmante_id is null and r.aportante_documento = d.documento;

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
  v_doc text := nullif(regexp_replace(coalesce(p_documento, ''), '[^0-9A-Za-z]', '', 'g'), '');
  v_dz bigint;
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
  if p_clase = 'Diezmos' then
    -- Queda guardada la persona para no escribirla cada vez.
    insert into public.diezmantes (nombre, documento, creado_por)
    values (trim(p_aportante), v_doc, auth.uid())
    on conflict (documento) do nothing;
    select id into v_dz from public.diezmantes where documento = v_doc;
  end if;
  insert into public.recaudos (fecha, culto, clase, departamento_id, efectivo, transferencias, mov_efectivo, mov_transferencias,
                               contado_por_1, contado_por_2, nota, aportante, aportante_documento, diezmante_id, creado_por)
  values (p_fecha, trim(p_culto), p_clase, p_departamento_id, round(coalesce(p_efectivo, 0), 2), round(coalesce(p_transferencias, 0), 2),
          v_m1, v_m2, nullif(trim(p_contado_por_1), ''), nullif(trim(p_contado_por_2), ''), nullif(trim(p_nota), ''),
          nullif(trim(p_aportante), ''), v_doc, v_dz, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

-- Solo Tesorería, pastor, auditor y administrador ven la lista (tiene cédulas).
alter table public.diezmantes enable row level security;
drop policy if exists diezmantes_ver on public.diezmantes;
create policy diezmantes_ver on public.diezmantes for select to authenticated using (public.ve_todo());
drop policy if exists diezmantes_crear on public.diezmantes;
create policy diezmantes_crear on public.diezmantes for insert to authenticated
  with check (public.rol_actual() in ('admin', 'pastor', 'tesorero'));
drop policy if exists diezmantes_editar on public.diezmantes;
create policy diezmantes_editar on public.diezmantes for update to authenticated
  using (public.rol_actual() in ('admin', 'pastor', 'tesorero')) with check (public.rol_actual() in ('admin', 'pastor', 'tesorero'));
drop policy if exists diezmantes_borrar on public.diezmantes;
create policy diezmantes_borrar on public.diezmantes for delete to authenticated
  using (public.rol_actual() = 'admin' and not exists (select 1 from public.recaudos r where r.diezmante_id = diezmantes.id));
revoke all on public.diezmantes from anon;
grant select, insert, update, delete on public.diezmantes to authenticated;
grant usage on sequence public.diezmantes_id_seq to authenticated;

drop trigger if exists diezmantes_auditoria on public.diezmantes;
create trigger diezmantes_auditoria after insert or update or delete on public.diezmantes
  for each row execute function public.registrar_auditoria();

-- ===== 0016_datos_iglesia.sql =====
-- Datos legales de la iglesia y del contador, para el certificado de donaciones.
create table if not exists public.datos_iglesia (
  clave text primary key,
  valor text not null default ''
);
insert into public.datos_iglesia (clave, valor) values
  ('nombre_legal', 'La Ceiba, Iglesia Centro Cristiano'),
  ('nit', ''),
  ('ciudad', ''),
  ('resolucion', ''),
  ('finalidad', ''),
  ('contador_nombre', ''),
  ('contador_cedula', ''),
  ('contador_tp', '')
on conflict (clave) do nothing;

alter table public.datos_iglesia enable row level security;
drop policy if exists datos_iglesia_ver on public.datos_iglesia;
create policy datos_iglesia_ver on public.datos_iglesia for select to authenticated using (public.rol_actual() is not null);
drop policy if exists datos_iglesia_editar on public.datos_iglesia;
create policy datos_iglesia_editar on public.datos_iglesia for update to authenticated
  using (public.rol_actual() in ('admin', 'tesorero')) with check (public.rol_actual() in ('admin', 'tesorero'));
revoke all on public.datos_iglesia from anon;
grant select, update on public.datos_iglesia to authenticated;

drop trigger if exists datos_iglesia_auditoria on public.datos_iglesia;
create trigger datos_iglesia_auditoria after insert or update or delete on public.datos_iglesia
  for each row execute function public.registrar_auditoria();

-- ===== 0017_impuestos.sql =====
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

-- ===== 0018_arqueo_campanas.sql =====
-- Arqueo de caja (contar billetes y monedas y comparar con el saldo) y campañas con meta.

-- ---------- 1) Arqueos de caja ----------
create table if not exists public.arqueos (
  id bigint generated always as identity primary key,
  cuenta_id bigint not null references public.cuentas (id),
  fecha date not null default (now() at time zone 'America/Bogota')::date,
  detalle jsonb not null,
  contado numeric(14, 2) not null,
  esperado numeric(14, 2) not null,
  diferencia numeric(14, 2) generated always as (contado - esperado) stored,
  nota text,
  creado_por uuid references auth.users (id) default auth.uid(),
  creado_en timestamptz not null default now()
);

-- p_detalle: {"100000": 3, "50000": 2, "500": 10, ...} (denominación: cantidad)
create or replace function public.registrar_arqueo(p_cuenta bigint, p_detalle jsonb, p_nota text default null)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_total numeric := 0;
  v_id bigint;
  k text;
  v text;
begin
  if coalesce(public.rol_actual() in ('admin', 'pastor', 'tesorero'), false) = false then
    raise exception 'Solo Tesorería, el pastor o el administrador pueden hacer arqueos.';
  end if;
  if not exists (select 1 from public.cuentas where id = p_cuenta and tipo = 'efectivo') then
    raise exception 'El arqueo se hace sobre una caja de efectivo.';
  end if;
  if jsonb_typeof(p_detalle) is distinct from 'object' then
    raise exception 'Faltan las cantidades.';
  end if;
  for k, v in select * from jsonb_each_text(p_detalle) loop
    if k !~ '^[0-9]{2,6}$' or v !~ '^[0-9]{1,6}$' then
      raise exception 'Cantidad no válida.';
    end if;
    v_total := v_total + k::numeric * v::numeric;
  end loop;
  insert into public.arqueos (cuenta_id, detalle, contado, esperado, nota)
  values (p_cuenta, p_detalle, v_total, public.saldo_cuenta(p_cuenta), nullif(trim(coalesce(p_nota, '')), ''))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.registrar_arqueo(bigint, jsonb, text) from public, anon;
grant execute on function public.registrar_arqueo(bigint, jsonb, text) to authenticated;

-- ---------- 2) Campañas con meta (no es presupuesto: es lo que se quiere recoger) ----------
create table if not exists public.campanas (
  id bigint generated always as identity primary key,
  nombre text not null check (length(trim(nombre)) > 1),
  meta numeric(14, 2) not null check (meta > 0),
  departamento_id bigint not null references public.departamentos (id),
  desde date not null,
  hasta date,
  descripcion text,
  activo boolean not null default true,
  creado_por uuid references auth.users (id) default auth.uid(),
  creado_en timestamptz not null default now(),
  check (hasta is null or hasta >= desde)
);

-- Lo recogido = ingresos (ofrendas, diezmos, otros ingresos) del departamento de la campaña entre las fechas.
create or replace view public.v_campanas
with (security_invoker = true)
as
select c.id, c.nombre, c.meta, c.departamento_id, d.nombre as departamento, c.desde, c.hasta, c.descripcion, c.activo,
  coalesce((
    select sum(m.monto) from public.movimientos m
    where m.departamento_id = c.departamento_id
      and m.tipo = 'ingreso'
      and m.anulado_por is null
      and m.fecha >= c.desde
      and (c.hasta is null or m.fecha <= c.hasta)
  ), 0) as recogido,
  coalesce((
    select count(*) from public.movimientos m
    where m.departamento_id = c.departamento_id
      and m.tipo = 'ingreso'
      and m.anulado_por is null
      and m.fecha >= c.desde
      and (c.hasta is null or m.fecha <= c.hasta)
  ), 0) as aportes
from public.campanas c
join public.departamentos d on d.id = c.departamento_id
where not d.eliminado;

-- ---------- 3) Permisos y auditoría ----------
alter table public.arqueos enable row level security;
alter table public.campanas enable row level security;
drop policy if exists arqueos_ver on public.arqueos;
create policy arqueos_ver on public.arqueos for select to authenticated using (public.ve_todo());
drop policy if exists campanas_ver on public.campanas;
create policy campanas_ver on public.campanas for select to authenticated using (public.rol_actual() is not null);
drop policy if exists campanas_crear on public.campanas;
create policy campanas_crear on public.campanas for insert to authenticated
  with check (public.rol_actual() in ('admin', 'pastor', 'tesorero'));
drop policy if exists campanas_editar on public.campanas;
create policy campanas_editar on public.campanas for update to authenticated
  using (public.rol_actual() in ('admin', 'pastor', 'tesorero')) with check (public.rol_actual() in ('admin', 'pastor', 'tesorero'));
revoke all on public.arqueos, public.campanas, public.v_campanas from anon;
grant select on public.arqueos, public.v_campanas to authenticated;
grant select, insert, update on public.campanas to authenticated;

drop trigger if exists arqueos_auditoria on public.arqueos;
create trigger arqueos_auditoria after insert or update or delete on public.arqueos
  for each row execute function public.registrar_auditoria();
drop trigger if exists campanas_auditoria on public.campanas;
create trigger campanas_auditoria after insert or update or delete on public.campanas
  for each row execute function public.registrar_auditoria();

-- ===== 0019_retencion_declarante.sql =====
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

