import { exigirRol } from '@/lib/sesion';
import { cop, fecha, hoyBogota } from '@/lib/formato';
import { Icono } from '@/components/Icono';
import {
  BotonEliminarTraslado,
  BotonEstadoCuenta,
  FormConciliacion,
  FormNuevaCuenta,
  FormRenombrarCuenta,
  FormTrasladoCuenta,
} from './Formularios';

const NOMBRE_TIPO_CUENTA: Record<string, string> = { efectivo: 'Efectivo', banco: 'Banco', digital: 'Billetera digital' };

type Cuenta = { id: number; nombre: string; tipo: string; detalle: string | null; activo: boolean; saldo: number };

export default async function Cuentas() {
  const { supabase, perfil } = await exigirRol('admin', 'pastor', 'tesorero', 'auditor');
  const gestiona = perfil.rol === 'admin' || perfil.rol === 'tesorero';
  const [{ data: cuentasRaw }, { data: traslados }, { data: conciliaciones }, { data: sinCuenta }] = await Promise.all([
    supabase.from('v_cuentas').select('id, nombre, tipo, detalle, activo, saldo').order('id'),
    supabase
      .from('traslados_cuenta')
      .select('id, fecha, monto, descripcion, origen:cuentas!traslados_cuenta_cuenta_origen_fkey(nombre), destino:cuentas!traslados_cuenta_cuenta_destino_fkey(nombre), perfiles(nombre)')
      .eq('anulado', false)
      .order('fecha', { ascending: false })
      .order('id', { ascending: false })
      .limit(50),
    supabase
      .from('conciliaciones')
      .select('id, fecha, saldo_extracto, saldo_app, diferencia, nota, cuentas(nombre), perfiles(nombre)')
      .order('fecha', { ascending: false })
      .order('id', { ascending: false })
      .limit(50),
    supabase
      .from('movimientos')
      .select('id, departamentos!inner(eliminado)', { count: 'exact', head: false })
      .is('cuenta_id', null)
      .is('anulado_por', null)
      .not('tipo', 'in', '(reverso,traslado_entrada,traslado_salida)')
      .eq('departamentos.eliminado', false)
      .limit(1),
  ]);
  const cuentas = (cuentasRaw ?? []) as Cuenta[];
  const activas = cuentas.filter((c) => c.activo);
  const total = cuentas.reduce((s, c) => s + Number(c.saldo), 0);
  const hoy = hoyBogota();

  return (
    <>
      <div>
        <span className="sub">Dónde está guardado el dinero: en la caja (efectivo) o en el banco.</span>
        <h1>Caja y banco</h1>
      </div>

      <section className="cifras">
        <div className="tarjeta cifra grande">
          <span className="icono"><Icono nombre="billetera" /></span>
          <span className="titulo">Total en caja y bancos</span>
          <strong className={total < 0 ? 'negativo' : ''}>{cop(total)}</strong>
        </div>
        {cuentas.map((c, i) => (
          <div key={c.id} className={`tarjeta cifra ${['tono-azul', 'tono-verde', 'tono-naranja'][i % 3]}`} style={{ opacity: c.activo ? 1 : 0.6 }}>
            <span className="icono"><Icono nombre={c.tipo === 'efectivo' ? 'billetera' : 'banco'} /></span>
            <span className="titulo">
              {c.nombre}
              {!c.activo && <> · <span className="etiqueta roja">Inactiva</span></>}
            </span>
            <strong className={Number(c.saldo) < 0 ? 'negativo' : ''}>{cop(c.saldo)}</strong>
            <span className="sub">{NOMBRE_TIPO_CUENTA[c.tipo]}{c.detalle ? ` · ${c.detalle}` : ''}</span>
            {gestiona && (
              <div className="fila" style={{ position: 'relative', zIndex: 1 }}>
                <FormRenombrarCuenta id={c.id} nombre={c.nombre} detalle={c.detalle} />
                <BotonEstadoCuenta id={c.id} activo={c.activo} />
              </div>
            )}
          </div>
        ))}
      </section>

      {(sinCuenta ?? []).length > 0 && (
        <div className="aviso error">
          Hay movimientos registrados antes de crear las cuentas que no dicen si están en caja o en banco. Por eso la suma
          de las cuentas puede no ser igual al total de los departamentos.
        </div>
      )}

      {gestiona && (
        <section className="tarjeta">
          <h2 style={{ marginBottom: 4 }}>Conciliar con el extracto</h2>
          <p className="sub" style={{ marginBottom: 12 }}>
            Cada fin de mes escriba el saldo que aparece en el extracto del banco (o lo que contó en la caja). La app le dice si
            cuadra o cuánto falta.
          </p>
          <FormConciliacion cuentas={activas} hoy={hoy} />
        </section>
      )}

      {gestiona && activas.length >= 2 && (
        <section className="tarjeta">
          <h2 style={{ marginBottom: 4 }}>Mover dinero entre cuentas</h2>
          <p className="sub" style={{ marginBottom: 12 }}>Por ejemplo, cuando consigna en el banco el efectivo de las ofrendas.</p>
          <FormTrasladoCuenta cuentas={activas} hoy={hoy} />
        </section>
      )}

      {gestiona && (
        <section className="tarjeta">
          <h2 style={{ marginBottom: 12 }}>Agregar una cuenta</h2>
          <FormNuevaCuenta />
        </section>
      )}

      <section className="tarjeta">
        <h2 style={{ marginBottom: 8 }}>Conciliaciones</h2>
        <div className="tabla">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Cuenta</th>
                <th className="num">Extracto</th>
                <th className="num">App</th>
                <th className="num">Diferencia</th>
                <th>Hizo</th>
              </tr>
            </thead>
            <tbody>
              {(conciliaciones ?? []).map((c) => {
                const dif = Number(c.diferencia);
                return (
                  <tr key={c.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{fecha(c.fecha)}</td>
                    <td>
                      {(c.cuentas as unknown as { nombre: string } | null)?.nombre}
                      {c.nota && <div className="sub">{c.nota}</div>}
                    </td>
                    <td className="num">{cop(c.saldo_extracto)}</td>
                    <td className="num">{cop(c.saldo_app)}</td>
                    <td className="num">
                      {dif === 0 ? <span className="etiqueta">Cuadra</span> : <span className="etiqueta roja">{cop(dif)}</span>}
                    </td>
                    <td className="sub">{(c.perfiles as unknown as { nombre: string } | null)?.nombre}</td>
                  </tr>
                );
              })}
              {(conciliaciones ?? []).length === 0 && (
                <tr><td colSpan={6} className="sub">Aún no hay conciliaciones.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="tarjeta">
        <h2 style={{ marginBottom: 8 }}>Traslados entre cuentas</h2>
        <div className="tabla">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Concepto</th>
                <th>De → A</th>
                <th className="num">Monto</th>
                <th>Registró</th>
                {perfil.rol === 'admin' && <th />}
              </tr>
            </thead>
            <tbody>
              {(traslados ?? []).map((t) => (
                <tr key={t.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{fecha(t.fecha)}</td>
                  <td>{t.descripcion}</td>
                  <td>
                    {(t.origen as unknown as { nombre: string } | null)?.nombre} a{' '}
                    {(t.destino as unknown as { nombre: string } | null)?.nombre}
                  </td>
                  <td className="num">{cop(t.monto)}</td>
                  <td className="sub">{(t.perfiles as unknown as { nombre: string } | null)?.nombre}</td>
                  {perfil.rol === 'admin' && <td><BotonEliminarTraslado id={t.id} /></td>}
                </tr>
              ))}
              {(traslados ?? []).length === 0 && (
                <tr><td colSpan={6} className="sub">Aún no hay traslados entre cuentas.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
