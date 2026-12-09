'use client';

import { useActionState, useState } from 'react';
import { crearDepartamento, crearUsuario, eliminarDepartamento, eliminarUsuario, guardarPresupuesto, restablecerClave } from '@/app/admin-acciones';
import { Aviso } from '@/components/Aviso';
import { NOMBRE_ROL, type Rol } from '@/lib/tipos';

type Dep = { id: number; nombre: string };

export function FormDepartamento() {
  const [r, accion, enviando] = useActionState(crearDepartamento, null);
  return (
    <form action={accion} className="fila">
      <div className="campo" style={{ flex: 2 }}>
        <label htmlFor="dnombre">Nombre</label>
        <input id="dnombre" name="nombre" required placeholder="Ej. Ministerio de Jóvenes" />
      </div>
      <div className="campo" style={{ flex: 1 }}>
        <label htmlFor="dcodigo">Código (opcional)</label>
        <input id="dcodigo" name="codigo" placeholder="JOV" />
      </div>
      <button className="boton" disabled={enviando}>Crear</button>
      <Aviso r={r} />
    </form>
  );
}

export function FormPresupuesto({ departamentos, anio }: { departamentos: Dep[]; anio: number }) {
  const [r, accion, enviando] = useActionState(guardarPresupuesto, null);
  return (
    <form action={accion} className="fila">
      <div className="campo">
        <label htmlFor="pdep">Departamento</label>
        <select id="pdep" name="departamento">
          {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
        </select>
      </div>
      <div className="campo">
        <label htmlFor="panio">Año</label>
        <input id="panio" name="anio" type="number" defaultValue={anio} style={{ width: 100 }} />
      </div>
      <div className="campo">
        <label htmlFor="pmonto">Monto anual</label>
        <input id="pmonto" name="monto" inputMode="numeric" required />
      </div>
      <button className="boton" disabled={enviando}>Guardar</button>
      <Aviso r={r} />
    </form>
  );
}

export function FormUsuario({ departamentos }: { departamentos: Dep[] }) {
  const [r, accion, enviando] = useActionState(crearUsuario, null);
  return (
    <form action={accion} className="fila">
      <div className="campo">
        <label htmlFor="unombre">Nombre</label>
        <input id="unombre" name="nombre" required />
      </div>
      <div className="campo">
        <label htmlFor="uemail">Correo</label>
        <input id="uemail" name="email" type="email" required />
      </div>
      <div className="campo">
        <label htmlFor="uclave">Contraseña temporal</label>
        <input id="uclave" name="clave" minLength={8} required />
      </div>
      <div className="campo">
        <label htmlFor="urol">Perfil</label>
        <select id="urol" name="rol" defaultValue="lider">
          {(Object.keys(NOMBRE_ROL) as Rol[]).map((k) => <option key={k} value={k}>{NOMBRE_ROL[k]}</option>)}
        </select>
      </div>
      <div className="campo">
        <label htmlFor="udep">Departamento (líderes)</label>
        <select id="udep" name="departamento">
          <option value="">Ninguno</option>
          {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
        </select>
      </div>
      <button className="boton" disabled={enviando}>Crear usuario</button>
      <Aviso r={r} />
    </form>
  );
}

export function BotonEliminarUsuario({ id, nombre }: { id: string; nombre: string }) {
  const [abierto, setAbierto] = useState(false);
  const [r, accion, enviando] = useActionState(eliminarUsuario, null);
  if (!abierto) {
    return (
      <button type="button" className="boton peligro" onClick={() => setAbierto(true)}>
        Eliminar
      </button>
    );
  }
  return (
    <form action={accion} className="fila" style={{ alignItems: 'center' }}>
      <input type="hidden" name="id" value={id} />
      <span>¿Eliminar a {nombre}? No se puede deshacer.</span>
      <button className="boton peligro" disabled={enviando}>Sí, eliminar</button>
      <button type="button" className="boton secundario" onClick={() => setAbierto(false)}>Cancelar</button>
      <Aviso r={r} />
    </form>
  );
}

export function BotonRestablecerClave({ id }: { id: string }) {
  const [abierto, setAbierto] = useState(false);
  const [r, accion, enviando] = useActionState(restablecerClave, null);
  if (!abierto) {
    return (
      <button type="button" className="boton secundario" onClick={() => setAbierto(true)}>
        Nueva contraseña
      </button>
    );
  }
  return (
    <form action={accion} className="fila" style={{ alignItems: 'center' }}>
      <input type="hidden" name="id" value={id} />
      <input name="clave" minLength={8} required placeholder="Contraseña temporal" aria-label="Contraseña temporal" />
      <button className="boton" disabled={enviando}>Guardar</button>
      <button type="button" className="boton secundario" onClick={() => setAbierto(false)}>Cerrar</button>
      <Aviso r={r} />
    </form>
  );
}

export function BotonEliminarDepartamento({ id, nombre }: { id: number; nombre: string }) {
  const [abierto, setAbierto] = useState(false);
  const [r, accion, enviando] = useActionState(eliminarDepartamento, null);
  if (r?.ok) return <Aviso r={r} />;
  if (!abierto) {
    return (
      <button type="button" className="boton peligro" onClick={() => setAbierto(true)}>
        Eliminar
      </button>
    );
  }
  return (
    <form action={accion} className="fila" style={{ alignItems: 'center' }}>
      <input type="hidden" name="id" value={id} />
      <span>¿Eliminar {nombre}? Desaparecerá de la aplicación.</span>
      <button className="boton peligro" disabled={enviando}>Sí, eliminar</button>
      <button type="button" className="boton secundario" onClick={() => setAbierto(false)}>Cancelar</button>
      <Aviso r={r} />
    </form>
  );
}
