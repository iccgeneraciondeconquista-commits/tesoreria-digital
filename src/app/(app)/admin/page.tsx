import { exigirRol } from '@/lib/sesion';
import { cop } from '@/lib/formato';
import { NOMBRE_ROL, type Perfil, type Rol } from '@/lib/tipos';
import { actualizarUsuario, asignarDepartamento, cambiarEstadoDepartamento } from '@/app/admin-acciones';
import { BotonEliminarDepartamento, BotonEliminarUsuario, BotonRestablecerClave, FormDepartamento, FormPresupuesto, FormUsuario } from './Formularios';

export default async function Admin() {
  const { supabase, perfil } = await exigirRol('admin', 'tesorero');
  const anio = new Date().getFullYear();
  const esAdmin = perfil.rol === 'admin';
  const [{ data: deps }, { data: pres }, { data: usuarios }, { data: asig }] = await Promise.all([
    supabase.from('departamentos').select('id, nombre, codigo, activo').eq('eliminado', false).order('nombre'),
    supabase.from('presupuestos').select('departamento_id, anio, monto').gte('anio', anio - 1),
    supabase.from('perfiles').select('id, nombre, email, rol, activo').order('nombre').returns<Perfil[]>(),
    supabase.from('usuario_departamento').select('usuario_id, departamento_id'),
  ]);
  const listaDeps = deps ?? [];
  const activos = listaDeps.filter((d) => d.activo);
  const nombreDep = new Map(listaDeps.map((d) => [d.id, d.nombre]));

  return (
    <>
      <div>
        <span className="sub">Departamentos, presupuestos y usuarios</span>
        <h1>Administración</h1>
      </div>

      <section className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Departamentos y ministerios</h2>
        <FormDepartamento />
        <div className="tabla">
          <table>
            <thead><tr><th>Nombre</th><th>Código</th><th className="num">Presupuesto {anio}</th><th>Estado</th></tr></thead>
            <tbody>
              {listaDeps.map((d) => {
                const p = (pres ?? []).find((x) => x.departamento_id === d.id && x.anio === anio);
                return (
                  <tr key={d.id}>
                    <td>{d.nombre}</td>
                    <td>{d.codigo}</td>
                    <td className="num">{p ? cop(p.monto) : <span className="sub">Sin definir</span>}</td>
                    <td>
                      <form action={cambiarEstadoDepartamento} className="fila" style={{ alignItems: 'center' }}>
                        <input type="hidden" name="id" value={d.id} />
                        <input type="hidden" name="activo" value={String(!d.activo)} />
                        <span className={`etiqueta ${d.activo ? 'verde' : 'roja'}`}>{d.activo ? 'Activo' : 'Inactivo'}</span>
                        <button className="boton secundario">{d.activo ? 'Inactivar' : 'Activar'}</button>
                      </form>
                      {esAdmin && <div style={{ marginTop: 8 }}><BotonEliminarDepartamento id={d.id} nombre={d.nombre} /></div>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {activos.length > 0 && (
        <section className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2>Presupuesto anual</h2>
          <FormPresupuesto departamentos={activos} anio={anio} />
        </section>
      )}

      {esAdmin && (
        <section className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2>Copia de seguridad</h2>
          <span className="sub">
            Descarga toda la información de la tesorería en un archivo. Guárdelo en Google Drive cada semana y al cerrar cada mes.
          </span>
          <div><a className="boton" href="/api/respaldo">Descargar copia de seguridad</a></div>
        </section>
      )}

      {esAdmin && (
        <section className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2>Usuarios</h2>
          <FormUsuario departamentos={activos} />
          <div className="tabla">
            <table>
              <thead><tr><th>Usuario</th><th>Perfil y estado</th><th>Departamentos</th></tr></thead>
              <tbody>
                {(usuarios ?? []).map((u) => {
                  const suyos = (asig ?? []).filter((a) => a.usuario_id === u.id);
                  return (
                    <tr key={u.id}>
                      <td>{u.nombre}<div className="sub">{u.email}</div></td>
                      <td>
                        <form action={actualizarUsuario} className="fila">
                          <input type="hidden" name="id" value={u.id} />
                          <select name="rol" defaultValue={u.rol} aria-label="Perfil">
                            {(Object.keys(NOMBRE_ROL) as Rol[]).map((k) => <option key={k} value={k}>{NOMBRE_ROL[k]}</option>)}
                          </select>
                          <select name="activo" defaultValue={String(u.activo)} aria-label="Estado">
                            <option value="true">Activo</option>
                            <option value="false">Inactivo</option>
                          </select>
                          <button className="boton secundario">Guardar</button>
                        </form>
                        <div className="fila" style={{ marginTop: 8 }}>
                          <BotonRestablecerClave id={u.id} />
                          {u.id !== perfil.id && <BotonEliminarUsuario id={u.id} nombre={u.nombre} />}
                        </div>
                      </td>
                      <td>
                        <div className="fila">
                          {suyos.map((a) => (
                            <form key={a.departamento_id} action={asignarDepartamento}>
                              <input type="hidden" name="usuario" value={u.id} />
                              <input type="hidden" name="departamento" value={a.departamento_id} />
                              <input type="hidden" name="quitar" value="si" />
                              <button className="etiqueta" style={{ border: 0, cursor: 'pointer' }} title="Quitar">
                                {nombreDep.get(a.departamento_id)} ×
                              </button>
                            </form>
                          ))}
                          <form action={asignarDepartamento} className="fila">
                            <input type="hidden" name="usuario" value={u.id} />
                            <select name="departamento" aria-label="Asignar departamento" defaultValue="">
                              <option value="">Asignar…</option>
                              {activos.filter((d) => !suyos.some((a) => a.departamento_id === d.id)).map((d) => (
                                <option key={d.id} value={d.id}>{d.nombre}</option>
                              ))}
                            </select>
                            <button className="boton secundario">Asignar</button>
                          </form>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
