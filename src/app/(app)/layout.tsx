import Link from 'next/link';
import { obtenerSesion } from '@/lib/sesion';
import { NOMBRE_ROL } from '@/lib/tipos';
import { cerrarSesion } from '@/app/login/actions';

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const { perfil } = await obtenerSesion();
  const r = perfil.rol;
  const veTodo = r !== 'lider';
  return (
    <div className="app">
      <nav className="menu" aria-label="Menú principal">
        <span className="marca">Tesorería Digital</span>
        {veTodo ? <Link href="/panel">Panel general</Link> : <Link href="/">Mi departamento</Link>}
        {r === 'tesorero' && <Link href="/movimientos/nuevo">Registrar movimiento</Link>}
        <Link href="/historial">Historial</Link>
        {veTodo && <Link href="/cierres">Cierres mensuales</Link>}
        {veTodo && <Link href="/auditoria">Auditoría</Link>}
        {(r === 'admin' || r === 'tesorero') && <Link href="/admin">Administración</Link>}
        <div className="usuario">
          <span>
            {perfil.nombre}
            <br />
            {NOMBRE_ROL[r]}
          </span>
          <form action={cerrarSesion}>
            <button type="submit">Cerrar sesión</button>
          </form>
        </div>
      </nav>
      <main className="contenido">{children}</main>
    </div>
  );
}
