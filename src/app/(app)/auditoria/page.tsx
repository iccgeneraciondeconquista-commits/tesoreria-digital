import { exigirRol } from '@/lib/sesion';

const ACCION: Record<string, string> = { insert: 'Creó', update: 'Modificó', delete: 'Eliminó', reapertura: 'Reabrió' };

export default async function Auditoria() {
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero', 'auditor');
  const [{ data: filas }, { data: personas }] = await Promise.all([
    supabase.from('auditoria').select('*').order('id', { ascending: false }).limit(200),
    supabase.from('perfiles').select('id, nombre'),
  ]);
  const nombre = new Map((personas ?? []).map((p) => [p.id, p.nombre]));
  return (
    <>
      <div>
        <span className="sub">Registro inalterable de cada operación. Últimas 200.</span>
        <h1>Auditoría</h1>
      </div>
      <section className="tarjeta tabla">
        <table>
          <thead>
            <tr>
              <th>Fecha y hora</th>
              <th>Usuario</th>
              <th>Acción</th>
              <th>Tabla</th>
              <th>Detalle</th>
            </tr>
          </thead>
          <tbody>
            {(filas ?? []).map((f) => (
              <tr key={f.id}>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {new Date(f.en).toLocaleString('es-CO', { timeZone: 'America/Bogota' })}
                </td>
                <td>{f.usuario_id ? nombre.get(f.usuario_id) ?? 'Usuario' : 'Sistema'}</td>
                <td>{ACCION[f.accion] ?? f.accion}</td>
                <td>{f.tabla} #{f.registro_id}</td>
                <td>
                  <details>
                    <summary className="sub">Ver valores</summary>
                    {f.antes && <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>Antes: {JSON.stringify(f.antes, null, 1)}</pre>}
                    {f.despues && <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>Después: {JSON.stringify(f.despues, null, 1)}</pre>}
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
