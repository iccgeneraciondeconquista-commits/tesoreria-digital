'use client';

import { useActionState, useState } from 'react';
import { registrarMovimiento } from '@/app/acciones';
import { Aviso } from '@/components/Aviso';
import { cop } from '@/lib/formato';

type Dep = { id: number; nombre: string; disponible: number };
type Cat = { id: number; nombre: string; tipo: string };
type Cuenta = { id: number; nombre: string };

import { Icono } from '@/components/Icono';

const TIPOS = [
  { v: 'gasto', t: 'Gasto', d: 'Pago o compra', i: 'abajo', c: 'naranja' },
  { v: 'ingreso', t: 'Ingreso', d: 'Dinero que entra', i: 'arriba', c: 'verde' },
  { v: 'traslado', t: 'Traslado', d: 'De un departamento a otro', i: 'flechas', c: 'azul' },
  { v: 'saldo_inicial', t: 'Saldo inicial', d: 'Con cuánto empieza', i: 'billetera', c: 'marino' },
  { v: 'ajuste_entrada', t: 'Ajuste a favor', d: 'Corrige sumando', i: 'mas', c: 'verde' },
  { v: 'ajuste_salida', t: 'Ajuste en contra', d: 'Corrige restando', i: 'alerta', c: 'rojo' },
];

export function FormMovimiento({
  departamentos,
  categorias,
  cuentas,
  beneficiarios = [],
  hoy,
  tipoInicial,
}: {
  departamentos: Dep[];
  categorias: Cat[];
  cuentas: Cuenta[];
  beneficiarios?: string[];
  hoy: string;
  tipoInicial?: string;
}) {
  const [r, accion, enviando] = useActionState(registrarMovimiento, null);
  const [tipo, setTipo] = useState(TIPOS.some((t) => t.v === tipoInicial) ? tipoInicial! : 'gasto');
  const [dep, setDep] = useState<number>(departamentos[0]?.id ?? 0);
  const [monto, setMonto] = useState('');

  const valor = Number(monto.replace(/\D/g, '')) || 0;
  const disponible = departamentos.find((d) => d.id === dep)?.disponible ?? 0;
  const sale = tipo === 'gasto' || tipo === 'ajuste_salida' || tipo === 'traslado';
  const queda = sale ? disponible - valor : disponible + valor;
  const sobregiro = sale && tipo !== 'traslado' && queda < 0;
  const cats = categorias.filter((c) => c.tipo === (tipo === 'ingreso' ? 'ingreso' : 'gasto'));

  if (departamentos.length === 0) {
    return <p>Primero cree los departamentos en Administración.</p>;
  }

  return (
    <form className="formulario" action={accion} key={r?.ok ? Math.random() : 'f'}>
      <Aviso r={r} />
      {r?.ok && r.id && (
        <a className="boton secundario" href={`/api/comprobante?id=${r.id}`} target="_blank" rel="noreferrer">
          Descargar comprobante en PDF
        </a>
      )}
      <fieldset className="campo selector">
        <legend>¿Qué va a registrar?</legend>
        <div className="opciones-tipo">
          {TIPOS.map((t) => (
            <label key={t.v} className={`opcion-tipo o-${t.c} ${tipo === t.v ? 'elegida' : ''}`}>
              <input type="radio" name="tipo" value={t.v} checked={tipo === t.v} onChange={() => setTipo(t.v)} />
              <span className="ico"><Icono nombre={t.i} /></span>
              <span><strong>{t.t}</strong><small>{t.d}</small></span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="campo">
        <label htmlFor="departamento">{tipo === 'traslado' ? 'Departamento que envía' : 'Departamento'}</label>
        <select id="departamento" name="departamento" value={dep} onChange={(e) => setDep(Number(e.target.value))}>
          {departamentos.map((d) => (
            <option key={d.id} value={d.id}>{d.nombre}</option>
          ))}
        </select>
      </div>
      {tipo === 'traslado' && (
        <div className="campo">
          <label htmlFor="destino">Departamento que recibe</label>
          <select id="destino" name="destino">
            {departamentos.filter((d) => d.id !== dep).map((d) => (
              <option key={d.id} value={d.id}>{d.nombre}</option>
            ))}
          </select>
        </div>
      )}
      {tipo !== 'traslado' && (
        <div className="campo">
          <label htmlFor="cuenta">{sale ? '¿De dónde sale el dinero?' : '¿Dónde entra el dinero?'}</label>
          <select id="cuenta" name="cuenta" required defaultValue={cuentas.length === 1 ? cuentas[0].id : ''}>
            {cuentas.length !== 1 && <option value="">Elija caja o banco…</option>}
            {cuentas.map((c) => (
              <option key={c.id} value={c.id}>{c.nombre}</option>
            ))}
          </select>
          {!cuentas.some((c) => c.nombre.toLowerCase() !== 'caja (efectivo)') && (
            <span className="sub">
              ¿No aparece el banco? Primero hay que agregarlo en <a href="/cuentas">Caja y banco</a> (lo hace Tesorería o el
              administrador). Después aparece aquí.
            </span>
          )}
        </div>
      )}
      <div className="fila">
        <div className="campo" style={{ flex: 2 }}>
          <label htmlFor="monto">Monto en pesos</label>
          <input id="monto" name="monto" inputMode="numeric" required value={monto}
            onChange={(e) => {
              const n = Number(e.target.value.replace(/\D/g, ''));
              setMonto(n ? n.toLocaleString('es-CO') : '');
            }} />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="fecha">Fecha</label>
          <input id="fecha" name="fecha" type="date" required defaultValue={hoy} />
        </div>
      </div>
      <div className={`aviso ${queda < 0 ? 'error' : 'ok'}`}>
        Disponible hoy: <strong>{cop(disponible)}</strong> · Quedaría: <strong>{cop(queda)}</strong>
      </div>
      {sobregiro && (
        <div className="campo">
          <label htmlFor="autoriza">El saldo quedaría en negativo. ¿Quién autoriza el sobregiro?</label>
          <input id="autoriza" name="autoriza" placeholder="Nombre y referencia, ej. Pastor, acta 12" required />
        </div>
      )}
      {tipo !== 'traslado' && cats.length > 0 && (
        <div className="campo">
          <label htmlFor="categoria">Categoría</label>
          <select id="categoria" name="categoria">
            <option value="">Sin categoría</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>{c.nombre}</option>
            ))}
          </select>
        </div>
      )}
      {sale && tipo !== 'traslado' && (
        <div className="campo">
          <label htmlFor="beneficiario">¿A quién se le pagó? (persona, tienda o proveedor)</label>
          <input id="beneficiario" name="beneficiario" list="lista-beneficiarios" placeholder="Ej. Panadería La Espiga" />
          <datalist id="lista-beneficiarios">
            {beneficiarios.map((b) => <option key={b} value={b} />)}
          </datalist>
        </div>
      )}
      <div className="campo">
        <label htmlFor="descripcion">Descripción</label>
        <textarea id="descripcion" name="descripcion" rows={2} required />
      </div>
      {tipo !== 'traslado' && (
        <div className="campo">
          <label htmlFor="soporte">Soporte (factura, recibo o foto)</label>
          <input id="soporte" name="soporte" type="file" accept="image/*,application/pdf" />
        </div>
      )}
      <button className="boton" disabled={enviando}>{enviando ? 'Guardando…' : 'Registrar'}</button>
      <span className="sub">El saldo cambia apenas lo registras. Queda en el historial con tu nombre y no se puede borrar.</span>
    </form>
  );
}
