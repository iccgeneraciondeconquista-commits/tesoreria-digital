'use client';

import { useActionState } from 'react';
import { iniciarSesion } from './actions';

export default function Login() {
  const [error, accion, enviando] = useActionState(iniciarSesion, null);
  return (
    <main className="login">
      <form className="tarjeta" action={accion}>
        <div>
          <span className="sub">Iglesia · Tesorería</span>
          <h1>Tesorería Digital</h1>
        </div>
        {error && <div className="aviso error">{error}</div>}
        <div className="campo">
          <label htmlFor="email">Correo</label>
          <input id="email" name="email" type="email" autoComplete="email" required />
        </div>
        <div className="campo">
          <label htmlFor="password">Contraseña</label>
          <input id="password" name="password" type="password" autoComplete="current-password" required />
        </div>
        <button className="boton" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </main>
  );
}
