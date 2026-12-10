import type { CSSProperties } from 'react';
import Link from 'next/link';
import { obtenerSesion } from '@/lib/sesion';
import { cop, hoyLargo } from '@/lib/formato';
import type { Saldo } from '@/lib/tipos';
import { Icono } from '@/components/Icono';

const COLORES = ['#1f7a8c', '#e0892c', '#10a37f', '#c2410c', '#2563a8', '#b4234a', '#14384d', '#d97706', '#0f8f8a', '#7c4dbd'];

export default async function Panel() {
  const { supabase, perfil } = await obtenerSesion();
  const { data: saldos } = await supabase.from('v_saldos').select('*').eq('activo', true).order('nombre').returns<Saldo[]>();
  const lista = saldos ?? [];
  const total = lista.reduce((s, d) => s + Number(d.disponible), 0);
  const negativos = lista.filter((d) => Number(d.disponible) < 0).length;
  const entradas = lista.reduce((s, d) => s + Number(d.entradas), 0);
  const salidas = lista.reduce((s, d) => s + Number(d.salidas), 0);
  const nombre = perfil.nombre.split(/\s+/)[0];

  // Alertas: departamentos con poco saldo y gastos altos de los últimos 30 días.
  const hace30 = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const { data: ajustes } = await supabase.from('ajustes').select('clave, valor');
  const ajuste = (k: string) => Number((ajustes ?? []).find((a) => a.clave === k)?.valor ?? 0);
  const saldoBajo = ajuste('alerta_saldo_bajo');
  const gastoAlto = ajuste('alerta_gasto_alto');
  const { data: altos } = gastoAlto > 0
    ? await supabase
        .from('movimientos')
        .select('id, fecha, monto, descripcion, beneficiario, departamentos!inner(nombre, eliminado)')
        .eq('naturaleza', 'salida')
        .neq('tipo', 'reverso')
        .is('anulado_por', null)
        .eq('departamentos.eliminado', false)
        .gte('monto', gastoAlto)
        .gte('fecha', hace30)
        .order('fecha', { ascending: false })
        .limit(5)
    : { data: [] };
  const bajos = lista.filter((d) => Number(d.disponible) < saldoBajo);

  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">Saldos en tiempo real</span>
          <h1>Hola, {nombre} 👋</h1>
          <p className="fecha-hoy">{hoyLargo()}</p>
        </div>
        <div className="fila">
          <a className="boton secundario" href="/api/exportar?tipo=saldos"><Icono nombre="descarga" tam={18} />Exportar a Excel</a>
          <Link className="boton solo-pc" href="/movimientos/nuevo"><Icono nombre="mas" tam={18} />Registrar movimiento</Link>
        </div>
      </div>
      <section className="cifras">
        <div className="tarjeta cifra grande">
          <span className="icono"><Icono nombre="billetera" /></span>
          <span className="titulo">Disponible total</span>
          <strong className={total < 0 ? 'negativo' : ''}>{cop(total)}</strong>
        </div>
        <div className="tarjeta cifra tono-verde">
          <span className="icono verde"><Icono nombre="arriba" /></span>
          <span className="titulo">Total recibido</span>
          <strong className="entrada">{cop(entradas)}</strong>
        </div>
        <div className="tarjeta cifra tono-naranja">
          <span className="icono dorado"><Icono nombre="abajo" /></span>
          <span className="titulo">Total gastado</span>
          <strong>{cop(salidas)}</strong>
        </div>
        <div className={`tarjeta cifra ${negativos ? 'tono-morado' : 'tono-azul'}`}>
          <span className={`icono ${negativos ? 'rojo' : ''}`}><Icono nombre={negativos ? 'alerta' : 'depto'} /></span>
          <span className="titulo">{negativos ? 'Departamentos en negativo' : 'Departamentos activos'}</span>
          <strong className={negativos ? 'negativo' : ''}>{negativos || lista.length}</strong>
        </div>
      </section>
      <section className="accesos" aria-label="Accesos rápidos">
        <Link href="/movimientos/nuevo?tipo=gasto" className="acceso a-naranja"><span className="ico"><Icono nombre="abajo" /></span><span><strong>Registrar gasto</strong><small>Pago o compra</small></span></Link>
        <Link href="/movimientos/nuevo?tipo=ingreso" className="acceso a-verde"><span className="ico"><Icono nombre="arriba" /></span><span><strong>Registrar ingreso</strong><small>Dinero que entra</small></span></Link>
        <Link href="/ofrendas" className="acceso a-azul"><span className="ico"><Icono nombre="regalo" /></span><span><strong>Ofrenda o diezmo</strong><small>Lo del culto</small></span></Link>
        <Link href="/reportes" className="acceso a-marino"><span className="ico"><Icono nombre="grafica" /></span><span><strong>Ver reportes</strong><small>Gráficas y PDF</small></span></Link>
      </section>
      {(bajos.length > 0 || (altos ?? []).length > 0) && (
        <section className="tarjeta alertas">
          <h2 style={{ marginBottom: 10 }}>Para tener en cuenta</h2>
          <ul>
            {bajos.map((d) => (
              <li key={`b${d.departamento_id}`}>
                <span className="punto rojo" />
                <span>
                  <Link href={`/departamentos/${d.departamento_id}`}><strong>{d.nombre}</strong></Link>{' '}
                  {Number(d.disponible) < 0 ? 'está en negativo' : 'tiene poco saldo'}: <strong>{cop(d.disponible)}</strong>
                </span>
              </li>
            ))}
            {(altos ?? []).map((g) => (
              <li key={`g${g.id}`}>
                <span className="punto naranja" />
                <span>
                  Gasto alto en <strong>{(g.departamentos as unknown as { nombre: string }).nombre}</strong>:{' '}
                  <strong>{cop(g.monto)}</strong> · {g.descripcion}
                  {g.beneficiario ? ` · pagado a ${g.beneficiario}` : ''} <span className="sub">({g.fecha.split('-').reverse().join('/')})</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {lista.length > 0 && (
        <section className="mosaico">
          {lista.map((d, i) => {
            const color = COLORES[i % COLORES.length];
            const recibido = Number(d.saldo_inicial) + Number(d.entradas);
            const pct = recibido > 0 ? Math.min(100, Math.round((Number(d.salidas) / recibido) * 100)) : 0;
            return (
              <Link key={d.departamento_id} href={`/departamentos/${d.departamento_id}`} className="tarjeta depto" style={{ '--color': color } as CSSProperties}>
                <div className="cabeza">
                  <span className="inicial">{d.nombre.charAt(0).toUpperCase()}</span>
                  <div>
                    <strong>{d.nombre}</strong>
                    <div className="sub">Disponible</div>
                  </div>
                </div>
                <span className={`monto ${Number(d.disponible) < 0 ? 'negativo' : ''}`}>{cop(d.disponible)}</span>
                <div className="uso" title="Parte de lo recibido que ya se gastó">
                  <div style={{ width: `${pct}%` }} />
                </div>
                <div className="pie">
                  <span className="entrada">Recibido: {cop(Number(d.saldo_inicial) + Number(d.entradas))}</span>
                  <span>Gastado: {cop(d.salidas)}</span>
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
              </tr>
            </thead>
            <tbody>
              {lista.map((d) => {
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
                  </tr>
                );
              })}
              {lista.length === 0 && (
                <tr>
                  <td colSpan={5} className="sub">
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
