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
