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
