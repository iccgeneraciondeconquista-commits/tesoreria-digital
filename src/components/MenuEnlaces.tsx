'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icono } from './Icono';

export type Enlace = { href: string; texto: string; icono: string };

export function MenuEnlaces({ enlaces }: { enlaces: Enlace[] }) {
  const ruta = usePathname();
  return (
    <div className="menu-enlaces">
      {enlaces.map((e) => {
        const activo = e.href === '/' ? ruta === '/' || ruta.startsWith('/departamentos') : ruta.startsWith(e.href);
        return (
          <Link key={e.href} href={e.href} className={activo ? 'activo' : ''} aria-current={activo ? 'page' : undefined}>
            <Icono nombre={e.icono} />
            <span>{e.texto}</span>
          </Link>
        );
      })}
    </div>
  );
}
