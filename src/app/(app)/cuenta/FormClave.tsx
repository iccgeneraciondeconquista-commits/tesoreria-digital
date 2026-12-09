'use client';

import { useActionState } from 'react';
import { cambiarClave } from '@/app/acciones';
import { Aviso } from '@/components/Aviso';

export function FormClave() {
  const [r, accion, enviando] = useActionState(cambiarClave, null);
  return (
    <form action={accion} className="formulario">
      <div className="campo">
        <label htmlFor="clave">Nueva contraseña</label>
        <input id="clave" name="clave" type="password" minLength={8} autoComplete="new-password" required />
        <span className="sub">Mínimo 8 caracteres. Use una que solo usted conozca.</span>
      </div>
      <div className="campo">
        <label htmlFor="clave2">Repita la nueva contraseña</label>
        <input id="clave2" name="clave2" type="password" minLength={8} autoComplete="new-password" required />
      </div>
      <button className="boton" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar contraseña'}</button>
      <Aviso r={r} />
    </form>
  );
}
