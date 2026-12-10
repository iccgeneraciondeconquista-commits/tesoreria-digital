'use client';

import { useActionState, useState } from 'react';
import { guardarCampana, cambiarEstadoCampana } from '@/app/acciones';
import { Aviso } from '@/components/Aviso';

export type Campana = { id: number; nombre: string; meta: number; departamento_id: number; desde: string; hasta: string | null; descripcion: string | null; activo: boolean };

export function FormCampana({ c, departamentos, hoy }: { c?: Campana; departamentos: { id: number; nombre: string }[]; hoy: string }) {
  const [r, accion, enviando] = useActionState(guardarCampana, null);
  const [meta, setMeta] = useState(c ? Number(c.meta).toLocaleString('es-CO') : '');
  const k = c?.id ?? 0;
  return (
    <form action={accion} className="formulario" key={r?.ok && !c ? Math.random() : 'f'}>
      <Aviso r={r} />
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="fila">
        <div className="campo" style={{ flex: 2 }}>
          <label htmlFor={`ca-n-${k}`}>Nombre de la campaña</label>
          <input id={`ca-n-${k}`} name="nombre" required defaultValue={c?.nombre} placeholder="Ej. Construcción del templo" />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor={`ca-m-${k}`}>Meta en pesos</label>
          <input id={`ca-m-${k}`} name="meta" inputMode="numeric" required value={meta}
            onChange={(e) => {
              const n = Number(e.target.value.replace(/\D/g, ''));
              setMeta(n ? n.toLocaleString('es-CO') : '');
            }} />
        </div>
      </div>
      <div className="fila">
        <div className="campo" style={{ flex: 2 }}>
          <label htmlFor={`ca-d-${k}`}>¿En qué departamento entra lo recogido?</label>
          <select id={`ca-d-${k}`} name="departamento" defaultValue={c?.departamento_id ?? departamentos[0]?.id}>
            {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
          </select>
          <span className="sub">Se suman todos los ingresos de ese departamento entre las fechas (ofrendas, diezmos y otros).</span>
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor={`ca-i-${k}`}>Desde</label>
          <input id={`ca-i-${k}`} name="desde" type="date" required defaultValue={c?.desde ?? hoy} />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor={`ca-f-${k}`}>Hasta (opcional)</label>
          <input id={`ca-f-${k}`} name="hasta" type="date" defaultValue={c?.hasta ?? ''} />
        </div>
      </div>
      <div className="campo">
        <label htmlFor={`ca-x-${k}`}>Para qué es (opcional)</label>
        <input id={`ca-x-${k}`} name="descripcion" defaultValue={c?.descripcion ?? ''} />
      </div>
      <button className="boton" disabled={enviando}>{enviando ? 'Guardando…' : c ? 'Guardar cambios' : 'Crear campaña'}</button>
    </form>
  );
}

export function BotonEstadoCampana({ id, activo }: { id: number; activo: boolean }) {
  const [, accion, enviando] = useActionState(cambiarEstadoCampana, null);
  return (
    <form action={accion}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="activo" value={activo ? '0' : '1'} />
      <button className="boton secundario" disabled={enviando} style={{ minHeight: 36 }}>{activo ? 'Terminar' : 'Reactivar'}</button>
    </form>
  );
}
