import { NextResponse } from 'next/server';
import { crearCliente } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// Tabla y columnas para ordenar (paginación estable).
const TABLAS: [string, string[]][] = [
  ['perfiles', ['id']], ['departamentos', ['id']], ['usuario_departamento', ['usuario_id', 'departamento_id']],
  ['categorias', ['id']], ['periodos', ['anio', 'mes']], ['presupuestos', ['id']], ['movimientos', ['id']],
  ['soportes', ['id']], ['cierres', ['anio', 'mes', 'departamento_id']], ['cuentas', ['id']], ['traslados_cuenta', ['id']], ['conciliaciones', ['id']], ['auditoria', ['id']],
];

// Copia de seguridad completa (solo administrador): todas las tablas en un archivo JSON.
export async function GET() {
  const supabase = await crearCliente();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse('No autorizado', { status: 401 });
  const { data: yo } = await supabase.from('perfiles').select('rol').eq('id', user.id).maybeSingle();
  if (yo?.rol !== 'admin') return new NextResponse('Solo el administrador', { status: 403 });

  const copia: Record<string, unknown[]> = {};
  for (const [t, orden] of TABLAS) {
    const filas: unknown[] = [];
    for (let desde = 0; ; desde += 1000) {
      let q = supabase.from(t).select('*');
      for (const c of orden) q = q.order(c, { ascending: true });
      const { data, error } = await q.range(desde, desde + 999);
      if (error) return new NextResponse(`Error leyendo ${t}: ${error.message}`, { status: 500 });
      filas.push(...(data ?? []));
      if ((data ?? []).length < 1000) break;
    }
    copia[t] = filas;
  }
  const fecha = new Date().toLocaleString('sv-SE', { timeZone: 'America/Bogota' }).replace(' ', '_').replace(/:/g, '-').slice(0, 16);
  const cuerpo = JSON.stringify({ app: 'Tesorería La Ceiba', generado: new Date().toISOString(), tablas: copia }, null, 1);
  return new NextResponse(cuerpo, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="copia-tesoreria-${fecha}.json"`,
    },
  });
}
