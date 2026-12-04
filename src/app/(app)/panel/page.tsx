import Link from 'next/link';
import { obtenerSesion } from '@/lib/sesion';
import { cop } from '@/lib/formato';
import type { Saldo } from '@/lib/tipos';

export default async function Panel() {
  const { supabase, perfil } = await obtenerSesion();
  const anio = new Date().getFullYear();
  const [{ data: saldos }, { data: presupuestos }] = await Promise.all([
    supabase.from('v_saldos').select('*').eq('activo', true).order('nombre').returns<Saldo[]>(),
    supabase.from('presupuestos').select('departamento_id, monto').eq('anio', anio),
  ]);
  const lista = saldos ?? [];
  const pres = new Map((presupuestos ?? []).map((p) => [p.departamento_id, Number(p.monto)]));
  const total = lista.reduce((s, d) => s + Number(d.disponible), 0);
  const negativos = lista.filter((d) => Number(d.disponible) < 0).length;

  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">Saldos en tiempo real</span>
          <h1>Panel general</h1>
        </div>
        <div className="fila">
          <a className="boton secundario" href="/api/exportar?tipo=saldos">Exportar saldos (Excel)</a>
          {perfil.rol === 'tesorero' && <Link className="boton" href="/movimientos/nuevo">Registrar movimiento</Link>}
        </div>
      </div>
      <section className="cifras">
        <div className="tarjeta cifra grande">
          <span>Disponible total</span>
          <strong>{cop(total)}</strong>
        </div>
        <div className="tarjeta cifra">
          <span>Departamentos activos</span>
          <strong>{lista.length}</strong>
        </div>
        <div className="tarjeta cifra">
          <span>Departamentos en negativo</span>
          <strong className={negativos ? 'negativo' : ''}>{negativos}</strong>
        </div>
      </section>
      <section className="tarjeta">
        <div className="encabezado" style={{ marginBottom: 8 }}>
          <h2>Saldos por departamento</h2>
          <span className="sub">Disponible = saldo inicial + entradas − salidas</span>
        </div>
        <div className="tabla">
          <table>
            <thead>
              <tr>
                <th>Departamento</th>
                <th className="num">Saldo inicial</th>
                <th className="num">Entradas</th>
                <th className="num">Salidas</th>
                <th className="num">Disponible</th>
                <th>Presupuesto {anio}</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((d) => {
                const p = pres.get(d.departamento_id);
                const pct = p ? Math.round((Number(d.salidas) / p) * 100) : null;
                return (
                  <tr key={d.departamento_id}>
                    <td>
                      <Link href={`/departamentos/${d.departamento_id}`}>{d.nombre}</Link>
                    </td>
                    <td className="num">{cop(d.saldo_inicial)}</td>
                    <td className="num entrada">{cop(d.entradas)}</td>
                    <td className="num">{cop(d.salidas)}</td>
                    <td className={`num ${Number(d.disponible) < 0 ? 'negativo' : ''}`}>
                      <strong>{cop(d.disponible)}</strong>
                    </td>
                    <td>
                      {pct === null ? (
                        <span className="sub">Sin presupuesto</span>
                      ) : (
                        <div className="fila" style={{ alignItems: 'center' }}>
                          <div className="barra" style={{ flex: 1 }}>
                            <div className={pct >= 90 ? 'alta' : ''} style={{ width: `${Math.min(pct, 100)}%` }} />
                          </div>
                          <span className="sub">{pct}%</span>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {lista.length === 0 && (
                <tr>
                  <td colSpan={6} className="sub">
                    Aún no hay departamentos. Créelos en Administración.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
