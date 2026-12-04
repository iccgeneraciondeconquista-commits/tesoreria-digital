'use client';

import { useActionState } from 'react';
import { cerrarMes, reabrirMes } from '@/app/acciones';
import { Aviso } from '@/components/Aviso';

type Op = { v: string; t: string };

export function FormCierre({ opciones }: { opciones: Op[] }) {
  const [r, accion, enviando] = useActionState(cerrarMes, null);
  return (
    <form action={accion} className="fila">
      <div className="campo">
        <label htmlFor="periodo">Mes</label>
        <select id="periodo" name="periodo">
          {opciones.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
        </select>
      </div>
      <button className="boton" disabled={enviando}>Cerrar mes</button>
      <Aviso r={r} />
    </form>
  );
}

export function FormReapertura({ opciones }: { opciones: Op[] }) {
  const [r, accion, enviando] = useActionState(reabrirMes, null);
  return (
    <form action={accion} className="fila">
      <div className="campo">
        <label htmlFor="periodo-r">Mes</label>
        <select id="periodo-r" name="periodo">
          {opciones.map((o) => <option key={o.v} value={o.v}>{o.t}</option>)}
        </select>
      </div>
      <div className="campo" style={{ flex: 1 }}>
        <label htmlFor="motivo">Motivo</label>
        <input id="motivo" name="motivo" required />
      </div>
      <button className="boton peligro" disabled={enviando}>Reabrir</button>
      <Aviso r={r} />
    </form>
  );
}
