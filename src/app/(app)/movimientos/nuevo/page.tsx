import { IMPUESTOS_ACTIVO } from '@/lib/funciones';
import { redirect } from 'next/navigation';
import { exigirRol } from '@/lib/sesion';
import { FormMovimiento } from './FormMovimiento';
import { hoyBogota } from '@/lib/formato';

export default async function NuevoMovimiento({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  // Ingresos y gastos tienen su propio módulo; aquí solo queda el saldo inicial.
  if (tipo === 'ingreso') redirect('/ingresos');
  if (tipo !== 'saldo_inicial') redirect('/gastos');
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero', 'lider', 'auditor');
  const [{ data: deps }, { data: cats }, { data: cuentas }, { data: benef }, { data: terceros }, { data: conceptos }, { data: uvt }] = await Promise.all([
    supabase.from('v_saldos').select('departamento_id, nombre, disponible').eq('activo', true).order('nombre'),
    supabase.from('categorias').select('id, nombre, tipo').eq('activo', true).order('nombre'),
    supabase.from('cuentas').select('id, nombre').eq('activo', true).order('id'),
    supabase.from('movimientos').select('beneficiario').not('beneficiario', 'is', null).order('id', { ascending: false }).limit(300),
    supabase.from('terceros').select('documento, nombre, declarante, tipo_documento, dv').eq('activo', true).order('nombre').limit(2000),
    supabase.from('conceptos_retencion').select('clave, nombre, base_uvt, tarifa_declarante, tarifa_no_declarante').eq('activo', true).order('orden'),
    supabase.from('ajustes').select('valor').eq('clave', 'uvt').maybeSingle(),
  ]);
  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">Con cuánto empieza cada departamento</span>
          <h1>Saldo inicial</h1>
        </div>
        <a className="boton secundario" href="/movimientos/importar">Subir varios desde Excel</a>
      </div>
      <section className="tarjeta">
        <FormMovimiento
          departamentos={(deps ?? []).map((d) => ({ id: d.departamento_id, nombre: d.nombre, disponible: Number(d.disponible) }))}
          categorias={cats ?? []}
          cuentas={cuentas ?? []}
          beneficiarios={[...new Set((benef ?? []).map((b) => b.beneficiario as string))].slice(0, 100)}
          terceros={terceros ?? []}
          conceptos={(IMPUESTOS_ACTIVO ? conceptos ?? [] : []).map((c) => ({ ...c, base_uvt: Number(c.base_uvt), tarifa_declarante: Number(c.tarifa_declarante), tarifa_no_declarante: Number(c.tarifa_no_declarante) }))}
          uvt={Number(uvt?.valor ?? 0)}
          hoy={hoyBogota()}
          tipoFijo="saldo_inicial"
        />
      </section>
    </>
  );
}
