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
