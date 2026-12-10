'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Icono } from './Icono';
import { cerrarSesion } from '@/app/login/actions';

export type Enlace = { href: string; texto: string; icono: string; grupo?: string; corto?: string };

function esActivo(ruta: string, href: string) {
  return href === '/' ? ruta === '/' || ruta.startsWith('/departamentos') : ruta.startsWith(href);
}

/** Menú lateral (computador), agrupado por secciones. */
export function MenuEnlaces({ enlaces }: { enlaces: Enlace[] }) {
  const ruta = usePathname();
  const grupos: { nombre: string; items: Enlace[] }[] = [];
  for (const e of enlaces) {
    const g = e.grupo ?? '';
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.nombre === g) ultimo.items.push(e);
    else grupos.push({ nombre: g, items: [e] });
  }
  return (
    <div className="menu-enlaces">
      {grupos.map((g) => (
        <div key={g.nombre} className="grupo-menu">
          {g.nombre && <span className="titulo-grupo">{g.nombre}</span>}
          {g.items.map((e) => {
            const activo = esActivo(ruta, e.href);
            return (
              <Link key={e.href} href={e.href} className={activo ? 'activo' : ''} aria-current={activo ? 'page' : undefined}>
                <Icono nombre={e.icono} />
                <span>{e.texto}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Barra inferior para el celular, con un botón "Más" que abre el menú completo. */
export function MenuMovil({ principales, enlaces, nombre, rol, iniciales }: {
  principales: Enlace[];
  enlaces: Enlace[];
  nombre: string;
  rol: string;
  iniciales: string;
}) {
  const ruta = usePathname();
  const [abierto, setAbierto] = useState(false);
  useEffect(() => setAbierto(false), [ruta]);
  const [a, b, c, d] = principales;
  const item = (e: Enlace, centro = false) => {
    const activo = esActivo(ruta, e.href);
    return (
      <Link key={e.href} href={e.href} className={`${activo ? 'activo' : ''} ${centro ? 'centro' : ''}`} aria-current={activo ? 'page' : undefined}>
        <span className="ico"><Icono nombre={e.icono} tam={centro ? 26 : 22} /></span>
        <span>{e.corto ?? e.texto}</span>
      </Link>
    );
  };
  return (
    <>
      <nav className="tabs-movil" aria-label="Menú del celular">
        {a && item(a)}
        {b && item(b)}
        {c && item(c, c.icono === 'mas')}
        {d && item(d)}
        <button type="button" className={abierto ? 'activo' : ''} onClick={() => setAbierto(!abierto)} aria-expanded={abierto}>
          <span className="ico"><Icono nombre={abierto ? 'cerrar' : 'menu'} tam={22} /></span>
          <span>Más</span>
        </button>
      </nav>
      {abierto && (
        <div className="hoja-movil" role="dialog" aria-label="Menú completo" onClick={() => setAbierto(false)}>
          <div className="hoja" onClick={(e) => e.stopPropagation()}>
            <div className="usuario-hoja">
              <span className="avatar">{iniciales || '?'}</span>
              <span className="quien"><strong>{nombre}</strong><small>{rol}</small></span>
            </div>
            <div className="rejilla-hoja">
              {enlaces.map((e) => (
                <Link key={e.href} href={e.href} className={esActivo(ruta, e.href) ? 'activo' : ''}>
                  <span className="ico"><Icono nombre={e.icono} /></span>
                  <span>{e.texto}</span>
                </Link>
              ))}
            </div>
            <form action={cerrarSesion}>
              <button className="boton secundario" style={{ width: '100%' }}><Icono nombre="salir" tam={18} />Cerrar sesión</button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
