import { exigirRol } from '@/lib/sesion';
import { cop, fecha, hoyBogota } from '@/lib/formato';
import { Icono } from '@/components/Icono';

type Gasto = { beneficiario: string | null; monto: number; fecha: string; departamentos: { nombre: string; eliminado: boolean } | null };

function clave(n: string) {
  return n.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export default async function Proveedores({ searchParams }: { searchParams: Promise<{ anio?: string }> }) {
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero', 'auditor');
  const hoy = hoyBogota();
  const anio = Number((await searchParams).anio) || Number(hoy.slice(0, 4));
  const { data } = await supabase
    .from('movimientos')
    .select('beneficiario, monto, fecha, departamentos!inner(nombre, eliminado)')
    .in('tipo', ['gasto', 'ajuste_salida'])
    .is('anulado_por', null)
    .eq('departamentos.eliminado', false)
    .gte('fecha', `${anio}-01-01`)
    .lte('fecha', `${anio}-12-31`)
    .limit(10000)
    .returns<Gasto[]>();
  const gastos = data ?? [];

  const mapa = new Map<string, { nombre: string; total: number; veces: number; ultimo: string; deps: Set<string> }>();
  let sinNombre = 0;
  for (const g of gastos) {
    if (!g.beneficiario) {
      sinNombre += Number(g.monto);
      continue;
    }
    const k = clave(g.beneficiario);
    const p = mapa.get(k) ?? { nombre: g.beneficiario, total: 0, veces: 0, ultimo: g.fecha, deps: new Set<string>() };
    p.total += Number(g.monto);
    p.veces += 1;
    if (g.fecha > p.ultimo) p.ultimo = g.fecha;
    if (g.departamentos?.nombre) p.deps.add(g.departamentos.nombre);
    mapa.set(k, p);
  }
  const lista = [...mapa.values()].sort((a, b) => b.total - a.total);
  const totalGastos = gastos.reduce((s, g) => s + Number(g.monto), 0);
  const max = lista[0]?.total ?? 0;

  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">A quién se le paga</span>
          <h1>Proveedores</h1>
        </div>
        <form className="fila">
          <select name="anio" defaultValue={anio} aria-label="Año">
            {[anio + 1, anio, anio - 1, anio - 2].map((a) => <option key={a}>{a}</option>)}
          </select>
          <button className="boton secundario">Ver</button>
        </form>
      </div>

      <section className="cifras">
        <div className="tarjeta cifra grande">
          <span className="icono"><Icono nombre="abajo" /></span>
          <span className="titulo">Total gastado en {anio}</span>
          <strong>{cop(totalGastos)}</strong>
        </div>
        <div className="tarjeta cifra tono-azul">
          <span className="icono"><Icono nombre="usuarios" /></span>
          <span className="titulo">Proveedores distintos</span>
          <strong>{lista.length}</strong>
        </div>
        <div className="tarjeta cifra tono-naranja">
          <span className="icono"><Icono nombre="alerta" /></span>
          <span className="titulo">Gastos sin decir a quién</span>
          <strong>{cop(sinNombre)}</strong>
        </div>
      </section>

      <section className="tarjeta">
        <h2 style={{ marginBottom: 8 }}>A quién se le pagó más en {anio}</h2>
        <div className="tabla">
          <table>
            <thead>
              <tr>
                <th>Proveedor o persona</th>
                <th>Departamentos</th>
                <th className="num">Pagos</th>
                <th>Último pago</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.nombre}>
                  <td>
                    <strong>{p.nombre}</strong>
                    <div className="barra" style={{ marginTop: 6 }}><div style={{ width: `${max ? (p.total / max) * 100 : 0}%` }} /></div>
                  </td>
                  <td className="sub">{[...p.deps].join(', ')}</td>
                  <td className="num">{p.veces}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{fecha(p.ultimo)}</td>
                  <td className="num"><strong>{cop(p.total)}</strong></td>
                </tr>
              ))}
              {lista.length === 0 && (
                <tr><td colSpan={5} className="sub">Aún no hay gastos con proveedor. Al registrar un gasto, escriba a quién se le pagó.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
