'use client';

import { useEffect, useState } from 'react';
import { Icono } from './Icono';

/** Cambia entre modo claro y oscuro; se recuerda en este equipo. */
export function BotonTema() {
  const [oscuro, setOscuro] = useState(false);
  useEffect(() => setOscuro(document.documentElement.classList.contains('oscuro')), []);
  function cambiar() {
    const nuevo = !oscuro;
    setOscuro(nuevo);
    document.documentElement.classList.toggle('oscuro', nuevo);
    try {
      localStorage.setItem('tema', nuevo ? 'oscuro' : 'claro');
    } catch {}
  }
  return (
    <button type="button" className="boton-tema" onClick={cambiar} aria-label={oscuro ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'} title={oscuro ? 'Modo claro' : 'Modo oscuro'}>
      <Icono nombre={oscuro ? 'sol' : 'luna'} tam={18} />
      <span>{oscuro ? 'Modo claro' : 'Modo oscuro'}</span>
    </button>
  );
}
