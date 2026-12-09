import { exigirRol } from '@/lib/sesion';
import { FormMovimiento } from './FormMovimiento';
import { hoyBogota } from '@/lib/formato';

export default async function NuevoMovimiento() {
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero', 'lider', 'auditor');
  const [{ data: deps }, { data: cats }] = await Promise.all([
    supabase.from('v_saldos').select('departamento_id, nombre, disponible').eq('activo', true).order('nombre'),
    supabase.from('categorias').select('id, nombre, tipo').eq('activo', true).order('nombre'),
  ]);
  return (
    <>
      <div>
        <span className="sub">Movimientos</span>
        <h1>Registrar movimiento</h1>
      </div>
      <section className="tarjeta">
        <FormMovimiento
          departamentos={(deps ?? []).map((d) => ({ id: d.departamento_id, nombre: d.nombre, disponible: Number(d.disponible) }))}
          categorias={cats ?? []}
          hoy={hoyBogota()}
        />
      </section>
    </>
  );
}
