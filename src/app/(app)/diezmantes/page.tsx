import { exigirRol } from '@/lib/sesion';
import { cop, hoyBogota } from '@/lib/formato';
import { Icono } from '@/components/Icono';
import { FormDiezmante, BotonEstadoDiezmante, type Diezmante } from './FormDiezmante';

export default async function Diezmantes({ searchParams }: { searchParams: Promise<{ anio?: string; q?: string; editar?: string }> }) {
  const f = await searchParams;
  const { supabase, perfil } = await exigirRol('admin', 'pastor', 'tesorero', 'auditor');
  const puedeEditar = perfil.rol !== 'auditor';
  const hoy = hoyBogota();
  const anio = Number(f.anio) || Number(hoy.slice(0, 4));
  const q = (f.q ?? '').trim();
  let c = supabase.from('diezmantes').select('id, nombre, documento, telefono, correo, direccion, nota, activo').order('nombre').limit(1000);
  if (q) c = c.or(`nombre.ilike.%${q.replace(/[,()%*\\]/g, ' ')}%,documento.ilike.%${q.replace(/\D/g, '') || '§'}%`);
  const [{ data: personas }, { data: recs }] = await Promise.all([
    c.returns<Diezmante[]>(),
    supabase.from('v_recaudos').select('aportante_documento, efectivo, transferencias').eq('clase', 'Diezmos').gte('fecha', `${anio}-01-01`).lte('fecha', `${anio}-12-31`),
  ]);
  const totales = new Map<string, { veces: number; total: number }>();
  for (const r of recs ?? []) {
    if (!r.aportante_documento) continue;
    const t = totales.get(r.aportante_documento) ?? { veces: 0, total: 0 };
    t.veces += 1;
    t.total += Number(r.efectivo) + Number(r.transferencias);
    totales.set(r.aportante_documento, t);
  }
  const lista = personas ?? [];
  const editando = lista.find((p) => p.id === Number(f.editar));
  const totalAnio = [...totales.values()].reduce((s, t) => s + t.total, 0);

  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">Personas que dan diezmo</span>
          <h1>Diezmantes</h1>
        </div>
        <form className="fila">
          <select name="anio" defaultValue={anio} aria-label="Año">
            {[anio + 1, anio, anio - 1, anio - 2].map((a) => <option key={a}>{a}</option>)}
          </select>
          <button className="boton secundario">Ver</button>
          <a className="boton secundario" href={`/api/exportar?tipo=diezmantes&anio=${anio}`}><Icono nombre="descarga" tam={18} />Excel</a>
        </form>
      </div>

      <section className="cifras">
        <div className="tarjeta cifra grande">
          <span className="icono"><Icono nombre="usuarios" /></span>
          <span className="titulo">Personas registradas</span>
          <strong>{lista.filter((p) => p.activo).length}</strong>
        </div>
        <div className="tarjeta cifra tono-azul">
          <span className="icono"><Icono nombre="corazon" /></span>
          <span className="titulo">Diezmos de {anio}</span>
          <strong>{cop(totalAnio)}</strong>
        </div>
        <div className="tarjeta cifra tono-verde">
          <span className="icono"><Icono nombre="estrella" /></span>
          <span className="titulo">Dieron en {anio}</span>
          <strong>{totales.size} personas</strong>
        </div>
      </section>

      {puedeEditar && (
        <section className="tarjeta">
          <h2 style={{ marginBottom: 12 }}>{editando ? `Editar a ${editando.nombre}` : 'Agregar una persona'}</h2>
          <FormDiezmante key={editando?.id ?? 'nuevo'} p={editando} />
          {editando && <a href="/diezmantes" className="sub">Cancelar</a>}
          {!editando && <p className="sub" style={{ marginTop: 10 }}>También se agregan solas la primera vez que se registra un diezmo con su cédula.</p>}
        </section>
      )}

      <section className="tarjeta">
        <div className="encabezado" style={{ marginBottom: 10 }}>
          <h2>Lista</h2>
          <form className="buscador" style={{ padding: '2px 4px 2px 12px', boxShadow: 'none', border: '1px solid var(--borde)', borderRadius: 12 }}>
            <input type="hidden" name="anio" value={anio} />
            <span className="ico"><Icono nombre="lupa" tam={18} /></span>
            <input name="q" defaultValue={q} placeholder="Buscar por nombre o cédula" aria-label="Buscar persona" />
          </form>
        </div>
        <div className="tabla">
          <table>
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Cédula</th>
                <th>Contacto</th>
                <th className="num">Diezmos {anio}</th>
                <th className="num">Total {anio}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {lista.map((p) => {
                const t = totales.get(p.documento);
                return (
                  <tr key={p.id} className={p.activo ? '' : 'anulado'}>
                    <td><strong>{p.nombre}</strong>{!p.activo && <div className="sub">Inactivo</div>}</td>
                    <td className="sub">{p.documento}</td>
                    <td className="sub">{[p.telefono, p.correo].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="num">{t?.veces ?? 0}</td>
                    <td className="num"><strong>{cop(t?.total ?? 0)}</strong></td>
                    <td>
                      <div className="fila" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                        {t && (
                          <a className="boton" style={{ minHeight: 36 }} href={`/api/certificado?doc=${p.documento}&anio=${anio}`} target="_blank" rel="noreferrer">
                            <Icono nombre="certificado" tam={16} />Certificado
                          </a>
                        )}
                        {puedeEditar && <a className="boton secundario" style={{ minHeight: 36 }} href={`/diezmantes?editar=${p.id}&anio=${anio}`}>Editar</a>}
                        {puedeEditar && <BotonEstadoDiezmante id={p.id} activo={p.activo} />}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {lista.length === 0 && <tr><td colSpan={6} className="sub">{q ? 'No hay nadie con ese nombre o cédula.' : 'Todavía no hay personas. Agréguelas arriba o registre un diezmo.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
