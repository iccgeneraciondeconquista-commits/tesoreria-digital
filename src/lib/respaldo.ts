import type { SupabaseClient } from '@supabase/supabase-js';

// Tabla y columnas para ordenar (paginación estable).
export const TABLAS_RESPALDO: [string, string[]][] = [
  ['perfiles', ['id']], ['departamentos', ['id']], ['usuario_departamento', ['usuario_id', 'departamento_id']],
  ['categorias', ['id']], ['periodos', ['anio', 'mes']], ['presupuestos', ['id']], ['movimientos', ['id']],
  ['soportes', ['id']], ['cierres', ['anio', 'mes', 'departamento_id']], ['cuentas', ['id']], ['traslados_cuenta', ['id']],
  ['conciliaciones', ['id']], ['recaudos', ['id']], ['ajustes', ['clave']], ['auditoria', ['id']],
];

// Copia completa de todas las tablas en un JSON.
export async function generarRespaldo(supabase: SupabaseClient): Promise<string> {
  const copia: Record<string, unknown[]> = {};
  for (const [t, orden] of TABLAS_RESPALDO) {
    const filas: unknown[] = [];
    for (let desde = 0; ; desde += 1000) {
      let q = supabase.from(t).select('*');
      for (const c of orden) q = q.order(c, { ascending: true });
      const { data, error } = await q.range(desde, desde + 999);
      if (error) throw new Error(`Error leyendo ${t}: ${error.message}`);
      filas.push(...(data ?? []));
      if ((data ?? []).length < 1000) break;
    }
    copia[t] = filas;
  }
  return JSON.stringify({ app: 'Tesorería La Ceiba', generado: new Date().toISOString(), tablas: copia }, null, 1);
}

export function nombreRespaldo() {
  const fecha = new Date().toLocaleString('sv-SE', { timeZone: 'America/Bogota' }).replace(' ', '_').replace(/:/g, '-').slice(0, 16);
  return `copia-tesoreria-${fecha}.json`;
}
