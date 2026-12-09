import { Icono } from '@/components/Icono';
import { MenuEnlaces, type Enlace } from '@/components/MenuEnlaces';
import { obtenerSesion } from '@/lib/sesion';
import { NOMBRE_ROL } from '@/lib/tipos';
import { cerrarSesion } from '@/app/login/actions';

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const { perfil } = await obtenerSesion({ permitirClaveTemporal: true });
  const r = perfil.rol;
  const veTodo = r !== 'lider';
  const enlaces: Enlace[] = [
    veTodo ? { href: '/panel', texto: 'Panel general', icono: 'panel' } : { href: '/', texto: 'Mi departamento', icono: 'depto' },
    { href: '/movimientos/nuevo', texto: 'Registrar movimiento', icono: 'mas' },
    { href: '/ofrendas', texto: 'Ofrendas y diezmos', icono: 'chispa' },
    { href: '/historial', texto: 'Historial', icono: 'historial' },
    { href: '/reportes', texto: 'Reportes', icono: 'grafica' },
    ...(veTodo ? [{ href: '/cuentas', texto: 'Caja y banco', icono: 'banco' }] : []),
    ...(veTodo ? [{ href: '/proveedores', texto: 'Proveedores', icono: 'usuarios' }] : []),
    ...(veTodo ? [{ href: '/cierres', texto: 'Cierres mensuales', icono: 'candado' }] : []),
    ...(veTodo ? [{ href: '/auditoria', texto: 'Auditoría', icono: 'escudo' }] : []),
    ...(r === 'admin' || r === 'tesorero' ? [{ href: '/admin', texto: 'Administración', icono: 'ajustes' }] : []),
    { href: '/cuenta', texto: 'Mi cuenta', icono: 'usuarios' },
  ];
  const iniciales = perfil.nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
  return (
    <div className="app">
      <nav className="menu" aria-label="Menú principal">
        <div className="marca">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className="logo"><img src="/logo-ceiba.png" alt="" /></span>
          <span>
            La Ceiba <b>Tesorería</b>
            <small>Iglesia Centro Cristiano</small>
          </span>
        </div>
        <MenuEnlaces enlaces={enlaces} />
        <div className="usuario">
          <span className="avatar">{iniciales || '?'}</span>
          <span className="quien">
            <strong>{perfil.nombre}</strong>
            <small>{NOMBRE_ROL[r]}</small>
          </span>
          <form action={cerrarSesion}>
            <button type="submit" title="Cerrar sesión" aria-label="Cerrar sesión"><Icono nombre="salir" tam={18} /></button>
          </form>
        </div>
      </nav>
      <main className="contenido">{children}</main>
    </div>
  );
}
