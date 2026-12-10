'use client';

import { useActionState } from 'react';
import { iniciarSesion } from './actions';
import { Icono } from '@/components/Icono';

export default function Login() {
  const [error, accion, enviando] = useActionState(iniciarSesion, null);
  return (
    <main className="login">
      <section className="lado">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <div className="logo-grande"><img src="/logo-ceiba-completo.png" alt="La Ceiba, Iglesia Centro Cristiano" /></div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h2>Tesorería de La Ceiba: <em>finanzas claras y en tiempo real.</em></h2>
          <p>Ingresos, gastos y saldos de cada departamento y ministerio en un solo lugar, con cada operación registrada.</p>
        </div>
        <figure className="versiculo">
          <blockquote>“Ahora bien, se requiere de los administradores, que cada uno sea hallado fiel.”</blockquote>
          <figcaption>1 Corintios 4:2</figcaption>
        </figure>
        <ul className="ventajas">
          <li><span><Icono nombre="grafica" tam={18} /></span>Saldos al día por departamento</li>
          <li><span><Icono nombre="escudo" tam={18} /></span>Auditoría de quién hizo cada cambio</li>
          <li><span><Icono nombre="descarga" tam={18} /></span>Reportes en Excel con un clic</li>
        </ul>
      </section>
      <section className="formulario-login">
        <form className="tarjeta" action={accion}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="arbol-login" src="/logo-ceiba.png" alt="" />
          <div>
            <h1>Bienvenido</h1>
            <span className="sub">Ingrese con el correo y la contraseña que le entregó Tesorería.</span>
          </div>
          {error && <div className="aviso error">{error}</div>}
          <div className="campo">
            <label htmlFor="email">Correo</label>
            <input id="email" name="email" type="email" autoComplete="email" placeholder="nombre@correo.com" required />
          </div>
          <div className="campo">
            <label htmlFor="password">Contraseña</label>
            <input id="password" name="password" type="password" autoComplete="current-password" placeholder="••••••••" required />
          </div>
          <button className="boton" disabled={enviando}>
            {enviando ? 'Entrando…' : 'Entrar'}
          </button>
        </form>
      </section>
    </main>
  );
}
