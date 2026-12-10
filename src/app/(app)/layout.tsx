import { IMPUESTOS_ACTIVO } from '@/lib/funciones';
import { Icono } from '@/components/Icono';
import { BotonTema } from '@/components/BotonTema';
import { MenuEnlaces, MenuMovil, type Enlace } from '@/components/MenuEnlaces';
import { obtenerSesion } from '@/lib/sesion';
import { NOMBRE_ROL } from '@/lib/tipos';
import { cerrarSesion } from '@/app/login/actions';

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const { perfil } = await obtenerSesion({ permitirClaveTemporal: true });
  const r = perfil.rol;
  const veTodo = r !== 'lider';
  const inicio: Enlace = veTodo
    ? { href: '/panel', texto: 'Panel general', icono: 'panel', grupo: 'Principal', corto: 'Inicio' }
    : { href: '/', texto: 'Mi departamento', icono: 'casa', grupo: 'Principal', corto: 'Inicio' };
  const ingresos: Enlace = { href: '/ingresos', texto: 'Ingresos', icono: 'arriba', grupo: 'Principal', corto: 'Ingresos' };
  const gastos: Enlace = { href: '/gastos', texto: 'Gastos', icono: 'abajo', grupo: 'Principal', corto: 'Gastos' };
  const ofrendas: Enlace = { href: '/ofrendas', texto: 'Ofrendas y diezmos', icono: 'regalo', grupo: 'Principal', corto: 'Ofrendas' };
  const historial: Enlace = { href: '/historial', texto: 'Historial', icono: 'historial', grupo: 'Consultas' };
  const enlaces: Enlace[] = [
    inicio,
    ingresos,
    gastos,
    ofrendas,
    historial,
    { href: '/buscar', texto: 'Buscar', icono: 'lupa', grupo: 'Consultas' },
    { href: '/reportes', texto: 'Reportes', icono: 'grafica', grupo: 'Consultas' },
    ...(veTodo ? [{ href: '/diezmantes', texto: 'Diezmantes', icono: 'corazon', grupo: 'Consultas' }] : []),
    ...(veTodo ? [{ href: '/proveedores', texto: 'Proveedores', icono: 'recibo', grupo: 'Consultas' }] : []),
    { href: '/campanas', texto: 'Campañas', icono: 'estrella', grupo: 'Consultas' },
    ...(veTodo ? [{ href: '/cuentas', texto: 'Caja y banco', icono: 'banco', grupo: 'Control' }] : []),
    ...(veTodo ? [{ href: '/arqueo', texto: 'Arqueo de caja', icono: 'billetera', grupo: 'Control' }] : []),
    ...(veTodo && IMPUESTOS_ACTIVO ? [{ href: '/impuestos', texto: 'Impuestos DIAN', icono: 'certificado', grupo: 'Control' }] : []),
    ...(veTodo ? [{ href: '/cierres', texto: 'Cierres mensuales', icono: 'candado', grupo: 'Control' }] : []),
    ...(veTodo ? [{ href: '/auditoria', texto: 'Auditoría', icono: 'escudo', grupo: 'Control' }] : []),
    ...(r === 'admin' || r === 'tesorero' ? [{ href: '/admin', texto: 'Administración', icono: 'ajustes', grupo: 'Ajustes' }] : []),
    { href: '/cuenta', texto: 'Mi cuenta', icono: 'usuarios', grupo: 'Ajustes' },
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
        <form action="/buscar" className="buscar-menu" role="search">
          <Icono nombre="lupa" tam={18} />
          <input name="q" placeholder="Buscar movimiento…" aria-label="Buscar movimiento" />
        </form>
        <MenuEnlaces enlaces={enlaces.filter((e) => e.href !== '/buscar')} />
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <BotonTema />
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
        </div>
      </nav>
      <header className="cabecera-movil">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <span className="logo"><img src="/logo-ceiba.png" alt="" /></span>
        <span className="titulo-movil">La Ceiba <b>Tesorería</b></span>
        <a href="/buscar" className="lupa-movil" aria-label="Buscar"><Icono nombre="lupa" tam={20} /></a>
        <BotonTema />
        <span className="avatar" title={perfil.nombre}>{iniciales || '?'}</span>
      </header>
      <main className="contenido">{children}</main>
      <MenuMovil principales={[inicio, ingresos, gastos, ofrendas]} enlaces={enlaces} nombre={perfil.nombre} rol={NOMBRE_ROL[r]} iniciales={iniciales} />
    </div>
  );
}
