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
