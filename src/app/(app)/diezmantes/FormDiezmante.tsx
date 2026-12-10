'use client';

import { useActionState } from 'react';
import { guardarDiezmante, cambiarEstadoDiezmante } from '@/app/acciones';
import { Aviso } from '@/components/Aviso';

export type Diezmante = { id: number; nombre: string; documento: string; telefono: string | null; correo: string | null; direccion: string | null; nota: string | null; activo: boolean };

export function FormDiezmante({ p }: { p?: Diezmante }) {
  const [r, accion, enviando] = useActionState(guardarDiezmante, null);
  return (
    <form action={accion} className="formulario" key={r?.ok && !p ? Math.random() : 'f'}>
      <Aviso r={r} />
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="fila">
        <div className="campo" style={{ flex: 2 }}>
          <label htmlFor={`dz-n-${p?.id ?? 0}`}>Nombre completo</label>
          <input id={`dz-n-${p?.id ?? 0}`} name="nombre" required defaultValue={p?.nombre} placeholder="Nombre y apellido" />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor={`dz-d-${p?.id ?? 0}`}>Cédula</label>
          <input id={`dz-d-${p?.id ?? 0}`} name="documento" inputMode="numeric" required defaultValue={p?.documento} placeholder="1234567890" />
        </div>
      </div>
      <div className="fila">
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor={`dz-t-${p?.id ?? 0}`}>Celular (opcional)</label>
          <input id={`dz-t-${p?.id ?? 0}`} name="telefono" inputMode="tel" defaultValue={p?.telefono ?? ''} />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor={`dz-c-${p?.id ?? 0}`}>Correo (opcional)</label>
          <input id={`dz-c-${p?.id ?? 0}`} name="correo" type="email" defaultValue={p?.correo ?? ''} />
        </div>
      </div>
      <div className="campo">
        <label htmlFor={`dz-a-${p?.id ?? 0}`}>Dirección (opcional)</label>
        <input id={`dz-a-${p?.id ?? 0}`} name="direccion" defaultValue={p?.direccion ?? ''} />
      </div>
      <button className="boton" disabled={enviando}>{enviando ? 'Guardando…' : p ? 'Guardar cambios' : 'Agregar persona'}</button>
    </form>
  );
}

export function BotonEstadoDiezmante({ id, activo }: { id: number; activo: boolean }) {
  const [, accion, enviando] = useActionState(cambiarEstadoDiezmante, null);
  return (
    <form action={accion}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="activo" value={activo ? '0' : '1'} />
      <button className="boton secundario" disabled={enviando} style={{ minHeight: 36 }}>{activo ? 'Desactivar' : 'Activar'}</button>
    </form>
  );
}
