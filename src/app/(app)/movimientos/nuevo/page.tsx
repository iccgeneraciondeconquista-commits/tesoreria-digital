import { exigirRol } from '@/lib/sesion';
import { FormMovimiento } from './FormMovimiento';
import { hoyBogota } from '@/lib/formato';

export default async function NuevoMovimiento({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero', 'lider', 'auditor');
  const [{ data: deps }, { data: cats }, { data: cuentas }, { data: benef }] = await Promise.all([
    supabase.from('v_saldos').select('departamento_id, nombre, disponible').eq('activo', true).order('nombre'),
    supabase.from('categorias').select('id, nombre, tipo').eq('activo', true).order('nombre'),
    supabase.from('cuentas').select('id, nombre').eq('activo', true).order('id'),
    supabase.from('movimientos').select('beneficiario').not('beneficiario', 'is', null).order('id', { ascending: false }).limit(300),
  ]);
  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">Movimientos</span>
          <h1>Registrar movimiento</h1>
        </div>
        <a className="boton secundario" href="/movimientos/importar">Subir varios desde Excel</a>
      </div>
      <section className="tarjeta">
        <FormMovimiento
          departamentos={(deps ?? []).map((d) => ({ id: d.departamento_id, nombre: d.nombre, disponible: Number(d.disponible) }))}
          categorias={cats ?? []}
          cuentas={cuentas ?? []}
          beneficiarios={[...new Set((benef ?? []).map((b) => b.beneficiario as string))].slice(0, 100)}
          hoy={hoyBogota()}
          tipoInicial={tipo}
        />
      </section>
    </>
  );
}
