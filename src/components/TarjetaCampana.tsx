import { cop, fecha } from '@/lib/formato';
import type { Campana } from '@/app/(app)/campanas/FormCampana';

export type FilaCampana = Campana & { departamento: string; recogido: number; aportes: number };

export function TarjetaCampana({ c, acciones }: { c: FilaCampana; acciones?: React.ReactNode }) {
  const pct = Math.min(100, Math.round((Number(c.recogido) / Number(c.meta)) * 100));
  const falta = Math.max(0, Number(c.meta) - Number(c.recogido));
  return (
    <div className={`tarjeta campana ${pct >= 100 ? 'lograda' : ''}`} style={{ margin: 0, opacity: c.activo ? 1 : 0.6 }}>
      <div className="fila" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h3 style={{ margin: 0 }}>{c.nombre}</h3>
        <span className="porcentaje">{pct}%</span>
      </div>
      <div className="meta"><div style={{ width: `${pct}%` }} /></div>
      <div className="sub">
        {cop(Number(c.recogido))} de {cop(Number(c.meta))} · {pct >= 100 ? '¡Meta lograda! 🎉' : `faltan ${cop(falta)}`}
      </div>
      <div className="sub" style={{ marginTop: 4 }}>
        {c.departamento} · desde {fecha(c.desde)}{c.hasta ? ` hasta ${fecha(c.hasta)}` : ''} · {c.aportes} aportes
      </div>
      {c.descripcion && <p className="sub" style={{ marginTop: 6 }}>{c.descripcion}</p>}
      {acciones && <div className="fila" style={{ marginTop: 10 }}>{acciones}</div>}
    </div>
  );
}

