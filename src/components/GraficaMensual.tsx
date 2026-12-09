'use client';

import { useState } from 'react';
import { cop } from '@/lib/formato';

export type PuntoMes = { mes: string; entradas: number; salidas: number };

const ENTRADAS = '#1b75a3';
const SALIDAS = '#c96a12';
const W = 760;
const H = 260;
const M = { arriba: 12, derecha: 8, abajo: 28, izquierda: 64 };

function corto(n: number) {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toLocaleString('es-CO', { maximumFractionDigits: 1 })} M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)} mil`;
  return `$${n}`;
}

function marcas(max: number) {
  if (max <= 0) return [0];
  const paso0 = max / 4;
  const mag = 10 ** Math.floor(Math.log10(paso0));
  const paso = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((p) => p >= paso0) ?? paso0;
  const out = [];
  for (let v = 0; v <= max + paso * 0.001; v += paso) out.push(v);
  if (out[out.length - 1] < max) out.push(out[out.length - 1] + paso);
  return out;
}

export function GraficaMensual({ datos }: { datos: PuntoMes[] }) {
  const [activo, setActivo] = useState<number | null>(null);
  const max = Math.max(0, ...datos.flatMap((d) => [d.entradas, d.salidas]));
  const ticks = marcas(max);
  const tope = ticks[ticks.length - 1] || 1;
  const ancho = W - M.izquierda - M.derecha;
  const alto = H - M.arriba - M.abajo;
  const banda = ancho / datos.length;
  const barra = Math.min(18, (banda - 10) / 2);
  const y = (v: number) => M.arriba + alto - (v / tope) * alto;

  return (
    <div style={{ position: 'relative' }}>
      <div className="fila" style={{ gap: 18, marginBottom: 8, fontSize: 13 }}>
        <span className="fila" style={{ gap: 6, alignItems: 'center' }}>
          <span style={{ width: 12, height: 12, borderRadius: 3, background: ENTRADAS }} /> Entradas
        </span>
        <span className="fila" style={{ gap: 6, alignItems: 'center' }}>
          <span style={{ width: 12, height: 12, borderRadius: 3, background: SALIDAS }} /> Salidas
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Entradas y salidas por mes" onMouseLeave={() => setActivo(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.izquierda} x2={W - M.derecha} y1={y(t)} y2={y(t)} stroke="#e5e8ef" strokeWidth={1} />
            <text x={M.izquierda - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="#64748b">{corto(t)}</text>
          </g>
        ))}
        {datos.map((d, i) => {
          const x0 = M.izquierda + i * banda + banda / 2;
          const barraEn = (v: number, x: number, color: string) => {
            const h = Math.max(0, y(0) - y(v));
            const r = Math.min(4, h);
            return (
              <path
                d={`M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + barra - r} Q${x + barra},${y(0) - h} ${x + barra},${y(0) - h + r} V${y(0)} Z`}
                fill={color}
                opacity={activo === null || activo === i ? 1 : 0.35}
              />
            );
          };
          return (
            <g key={d.mes} onMouseEnter={() => setActivo(i)} onClick={() => setActivo(i)}>
              <rect x={x0 - banda / 2} y={M.arriba} width={banda} height={alto} fill={activo === i ? '#f3f6f8' : 'transparent'} />
              {barraEn(d.entradas, x0 - barra - 1, ENTRADAS)}
              {barraEn(d.salidas, x0 + 1, SALIDAS)}
              <text x={x0} y={H - 8} textAnchor="middle" fontSize={11} fill="#64748b">{d.mes}</text>
            </g>
          );
        })}
        <line x1={M.izquierda} x2={W - M.derecha} y1={y(0)} y2={y(0)} stroke="#94a3b8" strokeWidth={1} />
      </svg>
      {activo !== null && (
        <div
          className="tarjeta"
          style={{
            position: 'absolute',
            top: 36,
            left: `${((M.izquierda + activo * banda + banda / 2) / W) * 100}%`,
            transform: `translateX(${activo > datos.length / 2 ? '-105%' : '5%'})`,
            padding: '10px 14px',
            pointerEvents: 'none',
            fontSize: 13,
            minWidth: 170,
          }}
        >
          <strong>{datos[activo].mes}</strong>
          <div className="fila" style={{ justifyContent: 'space-between' }}><span>Entradas</span><span>{cop(datos[activo].entradas)}</span></div>
          <div className="fila" style={{ justifyContent: 'space-between' }}><span>Salidas</span><span>{cop(datos[activo].salidas)}</span></div>
        </div>
      )}
    </div>
  );
}
