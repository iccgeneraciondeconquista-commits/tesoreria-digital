'use client';

import { useActionState, useState } from 'react';
import { anularMovimiento } from '@/app/acciones';
import { Aviso } from './Aviso';

export function BotonAnular({ id }: { id: number }) {
  const [abierto, setAbierto] = useState(false);
  const [r, accion, enviando] = useActionState(anularMovimiento, null);
  if (r?.ok) return <Aviso r={r} />;
  if (!abierto) {
    return (
      <button type="button" className="boton peligro" onClick={() => setAbierto(true)}>
        Anular
      </button>
    );
  }
  return (
    <form action={accion} className="fila" style={{ minWidth: 260 }}>
      <input type="hidden" name="id" value={id} />
      <input name="motivo" placeholder="Motivo de la anulación" aria-label="Motivo de la anulación" required style={{ flex: 1 }} />
      <button className="boton peligro" disabled={enviando}>Confirmar</button>
      <Aviso r={r} />
    </form>
  );
}
