import type { SupabaseClient } from '@supabase/supabase-js';
import { renderToBuffer } from '@react-pdf/renderer';
import { NOMBRE_TIPO } from '@/lib/tipos';
import { MESES, ReporteMensual, type FilaMovimiento, type FilaResumen } from '@/lib/reporte-pdf';

type Mov = {
  departamento_id: number;
  fecha: string;
  tipo: string;
  naturaleza: 'entrada' | 'salida';
  monto: number;
  descripcion: string;
  perfiles: { nombre: string } | null;
};

/** Informe mensual en PDF (lo usan la descarga y el envío automático al pastor). */
export async function generarInformeMensual(
  supabase: SupabaseClient,
  { anio, mes, depId, generadoPor, origen }: { anio: number; mes: number; depId: number | null; generadoPor: string; origen: string },
): Promise<{ pdf: Buffer; archivo: string } | null> {
  const desde = `${anio}-${String(mes).padStart(2, '0')}-01`;
  const sig = mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, '0')}-01`;

  let qd = supabase.from('departamentos').select('id, nombre').eq('eliminado', false).order('nombre');
  if (depId) qd = qd.eq('id', depId);
  // Lo eliminado (anulado y su reverso) no cuenta en el informe.
  let qm = supabase
    .from('movimientos')
    .select('departamento_id, fecha, tipo, naturaleza, monto, descripcion, perfiles!movimientos_creado_por_fkey(nombre)')
    .lt('fecha', sig)
    .is('anulado_por', null)
    .neq('tipo', 'reverso')
    .order('fecha')
    .order('id');
  if (depId) qm = qm.eq('departamento_id', depId);
  const [{ data: deps }, { data: movs }] = await Promise.all([qd, qm.returns<Mov[]>()]);
  if (depId && (!deps || deps.length === 0)) return null;

  const nombreDep = new Map((deps ?? []).map((d) => [d.id, d.nombre]));
  const resumen = new Map<number, FilaResumen>();
  for (const d of deps ?? []) resumen.set(d.id, { nombre: d.nombre, inicial: 0, entradas: 0, salidas: 0, final: 0 });
  const delMes: FilaMovimiento[] = [];
  for (const m of movs ?? []) {
    const r = resumen.get(m.departamento_id);
    if (!r) continue;
    const v = Number(m.monto) * (m.naturaleza === 'entrada' ? 1 : -1);
    if (m.fecha < desde) {
      r.inicial += v;
    } else {
      if (v > 0) r.entradas += v;
      else r.salidas -= v;
      const [a, mm, dd] = m.fecha.split('-');
      delMes.push({
        fecha: `${dd}/${mm}/${a}`,
        departamento: nombreDep.get(m.departamento_id) ?? '',
        descripcion: m.descripcion,
        tipo: NOMBRE_TIPO[m.tipo] ?? m.tipo,
        entrada: v > 0 ? v : 0,
        salida: v < 0 ? -v : 0,
        registro: m.perfiles?.nombre ?? '',
      });
    }
  }
  for (const r of resumen.values()) r.final = r.inicial + r.entradas - r.salidas;

  let logo: Buffer | null = null;
  try {
    const res = await fetch(new URL('/logo-ceiba-completo.png', origen));
    if (res.ok) logo = Buffer.from(await res.arrayBuffer());
  } catch {
    logo = null;
  }

  const ahora = new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'long', timeStyle: 'short' });
  const nombre = depId ? nombreDep.get(depId)! : 'Todos los departamentos';
  const pdf = await renderToBuffer(
    ReporteMensual({
      logo,
      departamento: nombre,
      anio,
      mes,
      resumen: [...resumen.values()],
      movimientos: delMes,
      generadoPor,
      generadoEn: ahora,
    }),
  );
  const archivo = `informe-${MESES[mes - 1].toLowerCase()}-${anio}-${nombre.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-')}.pdf`;
  return { pdf, archivo };
}
