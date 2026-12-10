import { exigirRol } from '@/lib/sesion';
import { cop } from '@/lib/formato';
import { FormArqueo } from './FormArqueo';

type Arqueo = { id: number; fecha: string; contado: number; esperado: number; diferencia: number; nota: string | null; creado_en: string; cuentas: { nombre: string } | null; perfiles: { nombre: string } | null };

export default async function ArqueoCaja() {
  const { supabase, perfil } = await exigirRol('admin', 'pastor', 'tesorero', 'auditor');
  const [{ data: cajas }, { data: arqueos }] = await Promise.all([
    supabase.from('v_cuentas').select('id, nombre, saldo').eq('tipo', 'efectivo').eq('activo', true).order('id'),
    supabase.from('arqueos').select('id, fecha, contado, esperado, diferencia, nota, creado_en, cuentas(nombre)').order('id', { ascending: false }).limit(30).returns<Arqueo[]>(),
  ]);
  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">Contar el efectivo y compararlo con la app</span>
          <h1>Arqueo de caja</h1>
        </div>
      </div>
      {perfil.rol !== 'auditor' && (
        <section className="tarjeta">
          <FormArqueo cajas={(cajas ?? []).map((c) => ({ id: c.id as number, nombre: c.nombre as string, saldo: Number(c.saldo) }))} />
        </section>
      )}
      <section className="tarjeta">
        <h2 style={{ marginBottom: 8 }}>Arqueos anteriores</h2>
        <div className="tabla">
          <table>
            <thead>
              <tr><th>Fecha</th><th>Caja</th><th className="num">Contado</th><th className="num">Según la app</th><th className="num">Diferencia</th><th>Nota</th></tr>
            </thead>
            <tbody>
              {(arqueos ?? []).map((a) => {
                const d = Number(a.diferencia);
                return (
                  <tr key={a.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{new Date(a.creado_en).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'medium', timeStyle: 'short' })}</td>
                    <td>{a.cuentas?.nombre}</td>
                    <td className="num">{cop(Number(a.contado))}</td>
                    <td className="num">{cop(Number(a.esperado))}</td>
                    <td className="num"><strong style={{ color: d === 0 ? '#15803d' : d < 0 ? '#be123c' : '#c2410c' }}>{d === 0 ? 'Cuadra' : (d > 0 ? '+' : '') + cop(d)}</strong></td>
                    <td className="sub">{a.nota}</td>
                  </tr>
                );
              })}
              {(arqueos ?? []).length === 0 && <tr><td colSpan={6} className="sub">Aún no se ha hecho ningún arqueo.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
