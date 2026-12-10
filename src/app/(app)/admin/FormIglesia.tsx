'use client';

import { useActionState } from 'react';
import { guardarDatosIglesia } from '@/app/acciones';
import { Aviso } from '@/components/Aviso';

const CAMPOS: { k: string; t: string; ej: string; ancho?: number; largo?: boolean }[] = [
  { k: 'nombre_legal', t: 'Nombre legal de la iglesia', ej: 'La Ceiba, Iglesia Centro Cristiano', ancho: 2 },
  { k: 'nit', t: 'NIT', ej: '900.000.000-0' },
  { k: 'ciudad', t: 'Ciudad (domicilio)', ej: 'Ej. Barranquilla' },
  { k: 'resolucion', t: 'Resolución del Ministerio del Interior', ej: 'Resolución No. 0000 del 1 de enero de 2020', ancho: 2 },
  { k: 'finalidad', t: 'Finalidad de la iglesia (como dice en los estatutos)', ej: 'La divulgación, difusión y enseñanza del evangelio…', largo: true },
  { k: 'contador_nombre', t: 'Nombre del contador público', ej: 'Nombre y apellido', ancho: 2 },
  { k: 'contador_cedula', t: 'Cédula del contador', ej: '1234567890' },
  { k: 'contador_tp', t: 'Tarjeta profesional del contador', ej: '123456-T' },
];

export function FormIglesia({ datos }: { datos: Record<string, string> }) {
  const [r, accion, enviando] = useActionState(guardarDatosIglesia, null);
  return (
    <form action={accion} className="formulario" style={{ maxWidth: 820 }}>
      <Aviso r={r} />
      <div className="rejilla-datos">
        {CAMPOS.map((c) => (
          <div key={c.k} className="campo" style={{ gridColumn: c.largo ? '1 / -1' : `span ${c.ancho ?? 1}` }}>
            <label htmlFor={`ig-${c.k}`}>{c.t}</label>
            {c.largo
              ? <textarea id={`ig-${c.k}`} name={c.k} rows={2} defaultValue={datos[c.k] ?? ''} placeholder={c.ej} />
              : <input id={`ig-${c.k}`} name={c.k} defaultValue={datos[c.k] ?? ''} placeholder={c.ej} />}
          </div>
        ))}
      </div>
      <button className="boton" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar datos'}</button>
    </form>
  );
}
