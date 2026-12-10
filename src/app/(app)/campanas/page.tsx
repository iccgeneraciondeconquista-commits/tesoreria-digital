import { exigirRol } from '@/lib/sesion';
import { hoyBogota } from '@/lib/formato';
import { FormCampana, BotonEstadoCampana } from './FormCampana';
import { TarjetaCampana, type FilaCampana as Fila } from '@/components/TarjetaCampana';

export default async function Campanas({ searchParams }: { searchParams: Promise<{ editar?: string }> }) {
  const f = await searchParams;
  const { supabase, perfil } = await exigirRol('admin', 'pastor', 'tesorero', 'lider', 'auditor');
  const puedeEditar = ['admin', 'pastor', 'tesorero'].includes(perfil.rol);
  const [{ data: campanas }, { data: deps }] = await Promise.all([
    supabase.from('v_campanas').select('*').order('activo', { ascending: false }).order('desde', { ascending: false }).returns<Fila[]>(),
    supabase.from('v_saldos').select('departamento_id, nombre').eq('activo', true).eq('eliminado', false).order('nombre'),
  ]);
  const lista = campanas ?? [];
  const editando = lista.find((c) => c.id === Number(f.editar));
  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">Lo que se quiere recoger para un propósito</span>
          <h1>Campañas</h1>
        </div>
      </div>
      {puedeEditar && (
        <section className="tarjeta">
          <h2 style={{ marginBottom: 12 }}>{editando ? `Editar «${editando.nombre}»` : 'Nueva campaña'}</h2>
          <FormCampana key={editando?.id ?? 'nueva'} c={editando}
            departamentos={(deps ?? []).map((d) => ({ id: d.departamento_id as number, nombre: d.nombre as string }))} hoy={hoyBogota()} />
          {editando && <a className="sub" href="/campanas">Cancelar</a>}
          {!editando && <p className="sub" style={{ marginTop: 10 }}>Consejo: cree un departamento para la campaña (ej. «Construcción») y registre ahí las ofrendas especiales.</p>}
        </section>
      )}
      <section className="campanas">
        {lista.map((c) => (
          <TarjetaCampana key={c.id} c={c} acciones={puedeEditar ? (
            <>
              <a className="boton secundario" style={{ minHeight: 36 }} href={`/campanas?editar=${c.id}`}>Editar</a>
              <BotonEstadoCampana id={c.id} activo={c.activo} />
            </>
          ) : undefined} />
        ))}
        {lista.length === 0 && <div className="tarjeta sub">Todavía no hay campañas.</div>}
      </section>
    </>
  );
}
