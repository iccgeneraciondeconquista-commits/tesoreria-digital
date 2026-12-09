import { obtenerSesion } from '@/lib/sesion';
import { cop } from '@/lib/formato';
import { MESES } from '@/lib/reporte-pdf';
import { GraficaMensual } from '@/components/GraficaMensual';
import { Icono } from '@/components/Icono';

type Filtros = { anio?: string; departamento?: string };

export default async function Reportes({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const { supabase } = await obtenerSesion();
  const ahora = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/Bogota' }));
  const anio = Number(f.anio) || ahora.getFullYear();
  const depId = Number(f.departamento) || null;

  let q = supabase
    .from('movimientos')
    .select('fecha, naturaleza, monto, tipo')
    .gte('fecha', `${anio}-01-01`)
    .lt('fecha', `${anio + 1}-01-01`)
    .is('anulado_por', null)
    .neq('tipo', 'reverso')
    .neq('tipo', 'saldo_inicial');
  if (depId) q = q.eq('departamento_id', depId);
  const [{ data: movs }, { data: deps }] = await Promise.all([
    q,
    supabase.from('departamentos').select('id, nombre').eq('activo', true).order('nombre'),
  ]);

  const meses = MESES.map((m) => ({ mes: m.slice(0, 3), nombre: m, entradas: 0, salidas: 0 }));
  for (const m of movs ?? []) {
    const i = Number(m.fecha.slice(5, 7)) - 1;
    if (m.naturaleza === 'entrada') meses[i].entradas += Number(m.monto);
    else meses[i].salidas += Number(m.monto);
  }
  const totalE = meses.reduce((s, m) => s + m.entradas, 0);
  const totalS = meses.reduce((s, m) => s + m.salidas, 0);
  const anios = [ahora.getFullYear() + 1, ahora.getFullYear(), ahora.getFullYear() - 1];
  const pdf = (mes: number) => {
    const u = new URLSearchParams({ anio: String(anio), mes: String(mes) });
    if (depId) u.set('departamento', String(depId));
    return `/api/reporte?${u.toString()}`;
  };

  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">Informes y gráficas</span>
          <h1>Reportes</h1>
        </div>
        <a className="boton" href={`/api/informe-anual?anio=${anio}${depId ? `&departamento=${depId}` : ''}`}>
          <Icono nombre="descarga" tam={18} />Informe anual {anio} (PDF)
        </a>
      </div>
      <form className="tarjeta fila" method="get">
        <div className="campo">
          <label htmlFor="anio">Año</label>
          <select id="anio" name="anio" defaultValue={String(anio)}>
            {anios.map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="departamento">Departamento</label>
          <select id="departamento" name="departamento" defaultValue={depId ? String(depId) : ''}>
            {(deps ?? []).length > 1 && <option value="">Todos</option>}
            {(deps ?? []).map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
        </div>
        <button className="boton">Ver</button>
      </form>

      <section className="cifras">
        <div className="tarjeta cifra tono-verde">
          <span className="icono verde"><Icono nombre="arriba" /></span>
          <span className="titulo">Entradas de {anio}</span>
          <strong className="entrada">{cop(totalE)}</strong>
        </div>
        <div className="tarjeta cifra tono-naranja">
          <span className="icono dorado"><Icono nombre="abajo" /></span>
          <span className="titulo">Salidas de {anio}</span>
          <strong>{cop(totalS)}</strong>
        </div>
        <div className="tarjeta cifra grande">
          <span className="icono"><Icono nombre="grafica" /></span>
          <span className="titulo">Resultado de {anio}</span>
          <strong>{cop(totalE - totalS)}</strong>
        </div>
      </section>

      <section className="tarjeta">
        <h2 style={{ marginBottom: 4 }}>Entradas y salidas por mes, {anio}</h2>
        <span className="sub">Sin saldos iniciales ni movimientos eliminados. Pase el dedo o el mouse por un mes para ver los valores.</span>
        <div style={{ marginTop: 12 }}>
          <GraficaMensual datos={meses.map(({ mes, entradas, salidas }) => ({ mes, entradas, salidas }))} />
        </div>
      </section>

      <section className="tarjeta">
        <h2 style={{ marginBottom: 8 }}>Informe mensual en PDF</h2>
        <div className="tabla">
          <table>
            <thead>
              <tr><th>Mes</th><th className="num">Entradas</th><th className="num">Salidas</th><th className="num">Resultado</th><th /></tr>
            </thead>
            <tbody>
              {meses.map((m, i) => (
                <tr key={m.nombre}>
                  <td>{m.nombre}</td>
                  <td className="num entrada">{cop(m.entradas)}</td>
                  <td className="num">{cop(m.salidas)}</td>
                  <td className={`num ${m.entradas - m.salidas < 0 ? 'negativo' : ''}`}><strong>{cop(m.entradas - m.salidas)}</strong></td>
                  <td className="num">
                    <a className="boton secundario" href={pdf(i + 1)} style={{ minHeight: 36 }}>
                      <Icono nombre="descarga" tam={16} />PDF
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
