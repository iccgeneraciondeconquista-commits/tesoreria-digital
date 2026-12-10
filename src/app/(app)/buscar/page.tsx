import { obtenerSesion } from '@/lib/sesion';
import { SELECT_MOVIMIENTO } from '@/lib/consultas';
import { TablaMovimientos } from '@/components/TablaMovimientos';
import { Icono } from '@/components/Icono';
import type { Movimiento } from '@/lib/tipos';

// Buscador rápido: por nombre o concepto, por valor, por fecha o por número de comprobante.
function interpretar(q: string) {
  const t = q.trim();
  const comp = t.match(/^(RC|CE)[-\s]?0*(\d+)$/i);
  if (comp) return { id: Number(comp[2]) };
  const f1 = t.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?$/);
  if (f1) {
    const anio = f1[3] ? (f1[3].length === 2 ? 2000 + Number(f1[3]) : Number(f1[3])) : Number(new Date().getFullYear());
    return { fecha: `${anio}-${f1[2].padStart(2, '0')}-${f1[1].padStart(2, '0')}` };
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return { fecha: t };
  const n = t.replace(/[$\s.]/g, '').replace(',', '.');
  if (/^\d+(\.\d+)?$/.test(n)) return { monto: Number(n) };
  return { texto: t.replace(/[,()%*\\]/g, ' ').trim() };
}

export default async function Buscar({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = '' } = await searchParams;
  const { supabase, perfil } = await obtenerSesion();
  let movs: Movimiento[] = [];
  let como = '';
  if (q.trim()) {
    const b = interpretar(q);
    let c = supabase
      .from('movimientos')
      .select(SELECT_MOVIMIENTO)
      .eq('departamentos.eliminado', false)
      .is('anulado_por', null)
      .neq('tipo', 'reverso')
      .order('fecha', { ascending: false })
      .order('id', { ascending: false })
      .limit(200);
    if ('id' in b) { c = c.eq('id', b.id!); como = 'número de comprobante'; }
    else if ('fecha' in b) { c = c.eq('fecha', b.fecha!); como = 'fecha'; }
    else if ('monto' in b) { c = c.eq('monto', b.monto!); como = 'valor'; }
    else if (b.texto) {
      const { data: deps } = await supabase.from('departamentos').select('id').eq('eliminado', false).ilike('nombre', `%${b.texto}%`);
      const filtros = [`descripcion.ilike.%${b.texto}%`, `beneficiario.ilike.%${b.texto}%`];
      if (deps?.length) filtros.push(`departamento_id.in.(${deps.map((d) => d.id).join(',')})`);
      c = c.or(filtros.join(','));
      como = 'nombre, concepto o departamento';
    }
    const { data } = await c.returns<Movimiento[]>();
    movs = data ?? [];
  }
  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">Encuentre cualquier movimiento</span>
          <h1>Buscar</h1>
        </div>
      </div>
      <form className="tarjeta buscador" method="get" role="search">
        <span className="ico"><Icono nombre="lupa" tam={22} /></span>
        <input name="q" defaultValue={q} placeholder="Nombre, concepto, valor (150000), fecha (07/12/2026) o número (RC-000012)" aria-label="Buscar" autoFocus />
        <button className="boton">Buscar</button>
      </form>
      {q.trim() && (
        <section className="tarjeta">
          <h2 style={{ marginBottom: 8 }}>{movs.length === 0 ? 'No se encontró nada' : `${movs.length}${movs.length === 200 ? '+' : ''} resultado${movs.length === 1 ? '' : 's'}`}</h2>
          <span className="sub">Buscando por {como}: “{q.trim()}”</span>
          {movs.length > 0 && <TablaMovimientos movimientos={movs} mostrarDepartamento puedeAnular={perfil.rol === 'admin'} />}
        </section>
      )}
    </>
  );
}
