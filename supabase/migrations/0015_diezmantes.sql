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
