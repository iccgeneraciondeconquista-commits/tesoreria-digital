'use client';

import { useActionState, useState } from 'react';
import { guardarAjustes } from '@/app/acciones';
import { Aviso } from '@/components/Aviso';

const miles = (v: string) => {
  const n = Number(v.replace(/\D/g, ''));
  return n ? n.toLocaleString('es-CO') : '0';
};

export function FormAlertas({ saldoBajo, gastoAlto }: { saldoBajo: number; gastoAlto: number }) {
  const [r, accion, enviando] = useActionState(guardarAjustes, null);
  const [a, setA] = useState(saldoBajo.toLocaleString('es-CO'));
  const [b, setB] = useState(gastoAlto.toLocaleString('es-CO'));
  return (
    <form action={accion} className="fila">
      <div className="campo" style={{ flex: 1, minWidth: 200 }}>
        <label htmlFor="al-saldo">Avisar cuando un departamento tenga menos de</label>
        <input id="al-saldo" name="alerta_saldo_bajo" inputMode="numeric" value={a} onChange={(e) => setA(miles(e.target.value))} />
      </div>
      <div className="campo" style={{ flex: 1, minWidth: 200 }}>
        <label htmlFor="al-gasto">Avisar de gastos iguales o mayores a</label>
        <input id="al-gasto" name="alerta_gasto_alto" inputMode="numeric" value={b} onChange={(e) => setB(miles(e.target.value))} />
      </div>
      <button className="boton" disabled={enviando}>Guardar</button>
      <Aviso r={r} />
    </form>
  );
}
