import { obtenerSesion } from '@/lib/sesion';
import { SELECT_MOVIMIENTO } from '@/lib/consultas';
import { TablaMovimientos } from '@/components/TablaMovimientos';
import type { Movimiento } from '@/lib/tipos';

type Filtros = { departamento?: string; desde?: string; hasta?: string; tipo?: string; eliminados?: string };

export default async function Historial({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const { supabase, perfil } = await obtenerSesion();
  const { data: deps } = await supabase.from('departamentos').select('id, nombre').eq('eliminado', false).order('nombre');

  let q = supabase
    .from('movimientos')
    .select(SELECT_MOVIMIENTO)
    .order('fecha', { ascending: false })
    .order('id', { ascending: false })
    .eq('departamentos.eliminado', false)
    .limit(300);
  if (f.departamento) q = q.eq('departamento_id', f.departamento);
  if (f.desde) q = q.gte('fecha', f.desde);
  if (f.hasta) q = q.lte('fecha', f.hasta);
  if (f.tipo) q = q.eq('tipo', f.tipo);
  const verEliminados = f.eliminados === '1';
  // Lo eliminado no se borra (queda para auditoría), pero se oculta salvo que se pida verlo.
  if (!verEliminados) q = q.is('anulado_por', null).neq('tipo', 'reverso');
  const { data: movs } = await q.returns<Movimiento[]>();

  const exportar = new URLSearchParams({ tipo: 'movimientos' });
  if (f.departamento) exportar.set('departamento', f.departamento);
  if (f.desde) exportar.set('desde', f.desde);
  if (f.hasta) exportar.set('hasta', f.hasta);
  if (f.tipo) exportar.set('tipo_mov', f.tipo);
  if (verEliminados) exportar.set('eliminados', '1');

  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">{verEliminados ? 'Incluye los movimientos eliminados' : 'Movimientos vigentes'}</span>
          <h1>Historial</h1>
        </div>
        <a className="boton secundario" href={`/api/exportar?${exportar.toString()}`}>Exportar (Excel)</a>
      </div>
      <form className="tarjeta fila" method="get">
        <div className="campo">
          <label htmlFor="departamento">Departamento</label>
          <select id="departamento" name="departamento" defaultValue={f.departamento ?? ''}>
            <option value="">Todos</option>
            {(deps ?? []).map((d) => (
              <option key={d.id} value={d.id}>{d.nombre}</option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="tipo">Tipo</label>
          <select id="tipo" name="tipo" defaultValue={f.tipo ?? ''}>
            <option value="">Todos</option>
            <option value="ingreso">Ingresos</option>
            <option value="gasto">Gastos</option>
            <option value="traslado_entrada">Traslados recibidos</option>
            <option value="traslado_salida">Traslados enviados</option>
          </select>
        </div>
        <div className="campo">
          <label htmlFor="desde">Desde</label>
          <input id="desde" name="desde" type="date" defaultValue={f.desde} />
        </div>
        <div className="campo">
          <label htmlFor="hasta">Hasta</label>
          <input id="hasta" name="hasta" type="date" defaultValue={f.hasta} />
        </div>
        <label className="fila" style={{ alignItems: 'center', gap: 8, minHeight: 46 }}>
          <input type="checkbox" name="eliminados" value="1" defaultChecked={verEliminados} style={{ minHeight: 0, width: 18, height: 18 }} />
          <span>Ver también los eliminados</span>
        </label>
        <button className="boton">Filtrar</button>
      </form>
      <section className="tarjeta">
        <TablaMovimientos movimientos={movs ?? []} mostrarDepartamento puedeAnular={perfil.rol === 'admin'} />
      </section>
    </>
  );
}
