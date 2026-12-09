import { exigirRol } from '@/lib/sesion';
import { cop, MESES } from '@/lib/formato';
import { FormCierre, FormEliminarCierre, FormReapertura } from './Formularios';

export default async function Cierres() {
  const { supabase, perfil } = await exigirRol('admin', 'pastor', 'tesorero', 'auditor');
  const [{ data: periodos }, { data: cierres }] = await Promise.all([
    supabase.from('periodos').select('anio, mes, estado, cerrado_en').order('anio', { ascending: false }).order('mes', { ascending: false }),
    supabase
      .from('cierres')
      .select('anio, mes, saldo_inicial, entradas, salidas, saldo_final, departamentos(nombre)')
      .order('anio', { ascending: false })
      .order('mes', { ascending: false })
      .limit(240),
  ]);
  const ahora = new Date();
  const opciones: string[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(ahora.getFullYear(), ahora.getMonth() - i, 1);
    opciones.push(`${d.getFullYear()}-${d.getMonth() + 1}`);
  }
  const cerrados = (periodos ?? []).filter((p) => p.estado === 'cerrado');

  return (
    <>
      <div>
        <span className="sub">Un mes cerrado no acepta movimientos. El pastor o el administrador pueden reabrirlo.</span>
        <h1>Cierres mensuales</h1>
      </div>
      {(perfil.rol === 'tesorero' || perfil.rol === 'admin') && (
        <section className="tarjeta">
          <h2 style={{ marginBottom: 10 }}>Cerrar un mes</h2>
          <FormCierre opciones={opciones.map((o) => ({ v: o, t: etiqueta(o) }))} />
        </section>
      )}
      {(perfil.rol === 'pastor' || perfil.rol === 'admin') && cerrados.length > 0 && (
        <section className="tarjeta">
          <h2 style={{ marginBottom: 10 }}>Reabrir un mes</h2>
          <FormReapertura opciones={cerrados.map((p) => ({ v: `${p.anio}-${p.mes}`, t: etiqueta(`${p.anio}-${p.mes}`) }))} />
        </section>
      )}
      {perfil.rol === 'admin' && cerrados.length > 0 && (
        <section className="tarjeta">
          <h2 style={{ marginBottom: 4 }}>Eliminar un cierre</h2>
          <p className="sub" style={{ marginBottom: 12 }}>
            Si cerró un mes por error: el mes queda abierto y sus saldos congelados se borran. Queda anotado en Auditoría.
          </p>
          <FormEliminarCierre opciones={cerrados.map((p) => ({ v: `${p.anio}-${p.mes}`, t: etiqueta(`${p.anio}-${p.mes}`) }))} />
        </section>
      )}
      <section className="tarjeta">
        <h2 style={{ marginBottom: 8 }}>Saldos congelados</h2>
        <div className="tabla">
          <table>
            <thead>
              <tr>
                <th>Mes</th>
                <th>Departamento</th>
                <th className="num">Saldo inicial</th>
                <th className="num">Entradas</th>
                <th className="num">Salidas</th>
                <th className="num">Saldo final</th>
              </tr>
            </thead>
            <tbody>
              {(cierres ?? []).map((c) => {
                const dep = c.departamentos as unknown as { nombre: string } | null;
                const abierto = (periodos ?? []).some((p) => p.anio === c.anio && p.mes === c.mes && p.estado === 'abierto');
                return (
                  <tr key={`${c.anio}-${c.mes}-${dep?.nombre}`}>
                    <td>
                      {etiqueta(`${c.anio}-${c.mes}`)}
                      {abierto && <div><span className="etiqueta roja">Reabierto</span></div>}
                    </td>
                    <td>{dep?.nombre}</td>
                    <td className="num">{cop(c.saldo_inicial)}</td>
                    <td className="num entrada">{cop(c.entradas)}</td>
                    <td className="num">{cop(c.salidas)}</td>
                    <td className="num"><strong>{cop(c.saldo_final)}</strong></td>
                  </tr>
                );
              })}
              {(cierres ?? []).length === 0 && (
                <tr><td colSpan={6} className="sub">Aún no se ha cerrado ningún mes.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function etiqueta(v: string) {
  const [a, m] = v.split('-').map(Number);
  return `${MESES[m - 1]} ${a}`;
}
