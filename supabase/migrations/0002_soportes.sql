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
