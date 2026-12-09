import Link from 'next/link';
import { obtenerSesion } from '@/lib/sesion';
import { cop } from '@/lib/formato';
import type { Saldo } from '@/lib/tipos';
import { Icono } from '@/components/Icono';

const COLORES = ['#14384d', '#e0892c', '#1f7a8c', '#b45309', '#2f6f4f', '#8a5a2b', '#1f5a78', '#d97706', '#3d5a6c', '#a3480f'];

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
  const entradas = lista.reduce((s, d) => s + Number(d.entradas), 0);
  const salidas = lista.reduce((s, d) => s + Number(d.salidas), 0);
  const nombre = perfil.nombre.split(/\s+/)[0];

  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">Saldos en tiempo real</span>
          <h1>Hola, {nombre} 👋</h1>
        </div>
        <div className="fila">
          <a className="boton secundario" href="/api/exportar?tipo=saldos"><Icono nombre="descarga" tam={18} />Exportar a Excel</a>
          <Link className="boton" href="/movimientos/nuevo"><Icono nombre="mas" tam={18} />Registrar movimiento</Link>
        </div>
      </div>
      <section className="cifras">
        <div className="tarjeta cifra grande">
          <span className="icono"><Icono nombre="billetera" /></span>
          <span className="titulo">Disponible total</span>
          <strong className={total < 0 ? 'negativo' : ''}>{cop(total)}</strong>
        </div>
        <div className="tarjeta cifra">
          <span className="icono verde"><Icono nombre="arriba" /></span>
          <span className="titulo">Total recibido</span>
          <strong className="entrada">{cop(entradas)}</strong>
        </div>
        <div className="tarjeta cifra">
          <span className="icono dorado"><Icono nombre="abajo" /></span>
          <span className="titulo">Total gastado</span>
          <strong>{cop(salidas)}</strong>
        </div>
        <div className="tarjeta cifra">
          <span className={`icono ${negativos ? 'rojo' : ''}`}><Icono nombre={negativos ? 'alerta' : 'depto'} /></span>
          <span className="titulo">{negativos ? 'Departamentos en negativo' : 'Departamentos activos'}</span>
          <strong className={negativos ? 'negativo' : ''}>{negativos || lista.length}</strong>
        </div>
      </section>
      {lista.length > 0 && (
        <section className="mosaico">
          {lista.map((d, i) => {
            const p = pres.get(d.departamento_id);
            const pct = p ? Math.round((Number(d.salidas) / p) * 100) : null;
            const color = COLORES[i % COLORES.length];
            return (
              <Link key={d.departamento_id} href={`/departamentos/${d.departamento_id}`} className="tarjeta depto">
                <div className="cabeza">
                  <span className="inicial" style={{ background: color }}>{d.nombre.charAt(0).toUpperCase()}</span>
                  <div>
                    <strong>{d.nombre}</strong>
                    <div className="sub">Disponible</div>
                  </div>
                </div>
                <span className={`monto ${Number(d.disponible) < 0 ? 'negativo' : ''}`}>{cop(d.disponible)}</span>
                <div className="barra">
                  <div className={pct !== null && pct >= 90 ? 'alta' : ''} style={{ width: `${pct === null ? 0 : Math.min(pct, 100)}%` }} />
                </div>
                <div className="pie">
                  <span className="entrada">+ {cop(d.entradas)}</span>
                  <span>{pct === null ? 'Sin presupuesto' : `${pct}% del presupuesto`}</span>
                </div>
              </Link>
            );
          })}
        </section>
      )}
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
                    Aún no hay departamentos. Créelos en Administración para empezar.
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
