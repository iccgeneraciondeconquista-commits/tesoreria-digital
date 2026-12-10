'use client';

import { useActionState, useEffect, useState } from 'react';
import { registrarArqueo } from '@/app/acciones';
import { Aviso } from '@/components/Aviso';
import { cop } from '@/lib/formato';

const BILLETES = [100000, 50000, 20000, 10000, 5000, 2000, 1000];
const MONEDAS = [1000, 500, 200, 100, 50];

export function FormArqueo({ cajas }: { cajas: { id: number; nombre: string; saldo: number }[] }) {
  const [r, accion, enviando] = useActionState(registrarArqueo, null);
  const [caja, setCaja] = useState(cajas[0]?.id ?? 0);
  const [cant, setCant] = useState<Record<string, string>>({});
  useEffect(() => {
    if (r?.ok) setCant({});
  }, [r]);
  const n = (k: string) => Number((cant[k] ?? '').replace(/\D/g, '')) || 0;
  const total = BILLETES.reduce((s, d) => s + d * n(`b${d}`), 0) + MONEDAS.reduce((s, d) => s + d * n(`m${d}`), 0);
  const saldo = cajas.find((c) => c.id === caja)?.saldo ?? 0;
  const dif = total - saldo;

  if (cajas.length === 0) return <p>No hay cajas de efectivo. Agregue una en Caja y banco.</p>;

  const casilla = (k: string, d: number) => (
    <label className="denominacion" key={k}>
      <span>{cop(d)}</span>
      <input name={k} inputMode="numeric" placeholder="0" value={cant[k] ?? ''}
        onChange={(e) => setCant({ ...cant, [k]: e.target.value.replace(/\D/g, '') })} aria-label={`Cantidad de ${cop(d)}`} />
      <small>{n(k) ? cop(d * n(k)) : ''}</small>
    </label>
  );

  return (
    <form action={accion} className="formulario">
      <Aviso r={r} />
      <div className="campo">
        <label htmlFor="cuenta">Caja que se cuenta</label>
        <select id="cuenta" name="cuenta" value={caja} onChange={(e) => setCaja(Number(e.target.value))}>
          {cajas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </div>
      <h3>Billetes <span className="sub">(cuántos hay de cada uno)</span></h3>
      <div className="denominaciones">{BILLETES.map((d) => casilla(`b${d}`, d))}</div>
      <h3>Monedas</h3>
      <div className="denominaciones">{MONEDAS.map((d) => casilla(`m${d}`, d))}</div>
      <div className={`aviso ${dif === 0 && total ? 'ok' : dif < 0 ? 'error' : ''}`}>
        Contado: <strong>{cop(total)}</strong> · Según la app: <strong>{cop(saldo)}</strong> ·{' '}
        {dif === 0 ? <strong>¡Cuadra!</strong> : dif > 0 ? <>Sobran <strong>{cop(dif)}</strong></> : <>Faltan <strong>{cop(-dif)}</strong></>}
      </div>
      <div className="campo">
        <label htmlFor="nota">Nota (opcional)</label>
        <input id="nota" name="nota" placeholder="Ej. después del culto del domingo, contó Ana y Luis" />
      </div>
      <button className="boton" disabled={enviando || !total}>{enviando ? 'Guardando…' : 'Guardar arqueo'}</button>
      <span className="sub">Si no cuadra, revise si falta registrar alguna ofrenda o gasto antes de guardar.</span>
    </form>
  );
}
