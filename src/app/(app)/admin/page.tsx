import { exigirRol } from '@/lib/sesion';
import { NOMBRE_ROL, type Perfil, type Rol } from '@/lib/tipos';
import { actualizarUsuario, asignarDepartamento, cambiarEstadoDepartamento } from '@/app/admin-acciones';
import { FormAlertas } from './FormAlertas';
import { FormIglesia } from './FormIglesia';
import { BotonResumen } from './BotonResumen';
import { BotonEliminarDepartamento, BotonEliminarUsuario, BotonRestablecerClave, FormDepartamento, FormUsuario } from './Formularios';

export default async function Admin() {
  const { supabase, perfil } = await exigirRol('admin', 'tesorero');
  const esAdmin = perfil.rol === 'admin';
  const [{ data: deps }, { data: usuarios }, { data: asig }, { data: ajustes }] = await Promise.all([
    supabase.from('departamentos').select('id, nombre, codigo, activo').eq('eliminado', false).order('nombre'),
    supabase.from('perfiles').select('id, nombre, email, rol, activo').order('nombre').returns<Perfil[]>(),
    supabase.from('usuario_departamento').select('usuario_id, departamento_id'),
    supabase.from('ajustes').select('clave, valor'),
  ]);
  const { data: iglesia } = await supabase.from('datos_iglesia').select('clave, valor');
  const datosIglesia = Object.fromEntries((iglesia ?? []).map((d) => [d.clave as string, d.valor as string]));
  const faltan = ['nit', 'ciudad', 'resolucion', 'finalidad', 'contador_nombre', 'contador_tp'].filter((k) => !datosIglesia[k]).length;
  const ajuste = (k: string) => Number((ajustes ?? []).find((a) => a.clave === k)?.valor ?? 0);
  const listaDeps = deps ?? [];
  const activos = listaDeps.filter((d) => d.activo);
  const nombreDep = new Map(listaDeps.map((d) => [d.id, d.nombre]));

  return (
    <>
      <div>
        <span className="sub">Departamentos, usuarios y copia de seguridad</span>
        <h1>Administración</h1>
      </div>

      <section className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }} id="datos-iglesia">
        <h2>Datos de la iglesia y del contador</h2>
        <span className="sub">
          Salen en el certificado de donaciones.{faltan > 0 && <strong style={{ color: '#c56a12' }}> Faltan {faltan} datos: mientras tanto el certificado muestra “pendiente”.</strong>}
        </span>
        <FormIglesia datos={datosIglesia} />
      </section>

      <section className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Alertas</h2>
        <span className="sub">Aparecen en el Panel general para que nadie se lleve sorpresas.</span>
        <FormAlertas saldoBajo={ajuste('alerta_saldo_bajo')} gastoAlto={ajuste('alerta_gasto_alto')} />
      </section>

      {esAdmin && (
        <section className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2>Resumen semanal por correo</h2>
          <span className="sub">
            Cada lunes a las 8 a. m. llega un correo al administrador, al pastor y a tesorería con los saldos, las alertas y la
            copia de seguridad adjunta.
            {ajuste('ultimo_resumen') > 0
              ? ` Último envío: ${new Date(ajuste('ultimo_resumen') * 1000).toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'long', timeStyle: 'short' })}.`
              : ' Aún no se ha enviado ninguno.'}
          </span>
          <BotonResumen />
        </section>
      )}

      <section className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Departamentos y ministerios</h2>
        <FormDepartamento />
        <div className="tabla">
          <table>
            <thead><tr><th>Nombre</th><th>Código</th><th>Estado</th></tr></thead>
            <tbody>
              {listaDeps.map((d) => {
                return (
                  <tr key={d.id}>
                    <td>{d.nombre}</td>
                    <td>{d.codigo}</td>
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
