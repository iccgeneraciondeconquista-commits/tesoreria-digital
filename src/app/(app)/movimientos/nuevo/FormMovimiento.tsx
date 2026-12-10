'use client';

import { useActionState, useState } from 'react';
import { registrarMovimiento } from '@/app/acciones';
import { Aviso } from '@/components/Aviso';
import { cop } from '@/lib/formato';

type Dep = { id: number; nombre: string; disponible: number };
type Cat = { id: number; nombre: string; tipo: string };
type Cuenta = { id: number; nombre: string };
export type Tercero = { documento: string; nombre: string; declarante: boolean; tipo_documento: string; dv: number | null };
export type ConceptoRet = { clave: string; nombre: string; base_uvt: number; tarifa_declarante: number; tarifa_no_declarante: number };

import { Icono } from '@/components/Icono';
import { SoporteFoto } from '@/components/SoporteFoto';

const CATS_INGRESO = ['Actividad o evento', 'Ofrenda', 'Donación', 'Otro ingreso'];

const TIPOS = [
  { v: 'gasto', t: 'Gasto', d: 'Pago o compra', i: 'abajo', c: 'naranja' },
  { v: 'ingreso', t: 'Ingreso', d: 'Dinero que entra', i: 'arriba', c: 'verde' },
  { v: 'saldo_inicial', t: 'Saldo inicial', d: 'Con cuánto empieza', i: 'billetera', c: 'marino' },
];

export function FormMovimiento({
  departamentos,
  categorias,
  cuentas,
  beneficiarios = [],
  terceros = [],
  conceptos = [],
  uvt = 0,
  hoy,
  tipoInicial,
  tipoFijo,
}: {
  departamentos: Dep[];
  categorias: Cat[];
  cuentas: Cuenta[];
  beneficiarios?: string[];
  terceros?: Tercero[];
  conceptos?: ConceptoRet[];
  uvt?: number;
  hoy: string;
  tipoInicial?: string;
  tipoFijo?: 'gasto' | 'ingreso' | 'saldo_inicial';
}) {
  const [r, accion, enviando] = useActionState(registrarMovimiento, null);
  const [tipo, setTipo] = useState(tipoFijo ?? (TIPOS.some((t) => t.v === tipoInicial) ? tipoInicial! : 'gasto'));
  const [dep, setDep] = useState<number>(departamentos[0]?.id ?? 0);
  const [monto, setMonto] = useState('');
  const [doc, setDoc] = useState('');
  const [benef, setBenef] = useState('');
  const [ret, setRet] = useState('');
  // '' = todavía no se ha elegido; se llena solo si el proveedor ya existe o si es un NIT (empresa).
  const [decl, setDecl] = useState<'' | 'si' | 'no'>('');

  const valor = Number(monto.replace(/\D/g, '')) || 0;
  const disponible = departamentos.find((d) => d.id === dep)?.disponible ?? 0;
  const sale = tipo === 'gasto' || tipo === 'ajuste_salida' || tipo === 'traslado';
  const queda = sale ? disponible - valor : disponible + valor;
  const sobregiro = sale && tipo !== 'traslado' && queda < 0;
  const docLimpio = doc.replace(/[^0-9A-Za-z]/g, '');
  const tercero = terceros.find((t) => t.documento === docLimpio);
  const concepto = conceptos.find((c) => c.clave === ret);
  const base = concepto ? concepto.base_uvt * uvt : 0;
  const declara = decl === 'si' ? true : decl === 'no' ? false : null;
  const tarifa = concepto && declara !== null ? (declara ? concepto.tarifa_declarante : concepto.tarifa_no_declarante) : 0;
  const retiene = concepto && declara !== null && valor >= base ? Math.round((valor * tarifa) / 100) : 0;
  // En ingresos solo se muestran estas; diezmos y ofrendas especiales se registran en Ofrendas y diezmos.
  const cats = categorias.filter((c) =>
    tipo === 'ingreso' ? c.tipo === 'ingreso' && CATS_INGRESO.includes(c.nombre) : c.tipo === 'gasto',
  );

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
      {tipoFijo ? (
        <input type="hidden" name="tipo" value={tipoFijo} />
      ) : (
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
      )}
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
        <div className="fila">
          <div className="campo" style={{ flex: 2 }}>
            <label htmlFor="beneficiario">¿A quién se le pagó? (persona, tienda o proveedor)</label>
            <input id="beneficiario" name="beneficiario" list="lista-beneficiarios" placeholder="Ej. Panadería La Espiga" value={benef}
              onChange={(e) => {
                setBenef(e.target.value);
                const t = terceros.find((x) => x.nombre.toLowerCase() === e.target.value.toLowerCase().trim());
                if (t && !doc) { setDoc(t.documento); setDecl(t.declarante ? 'si' : 'no'); }
              }} />
            <datalist id="lista-beneficiarios">
              {[...new Set([...terceros.map((t) => t.nombre), ...beneficiarios])].map((b) => <option key={b} value={b} />)}
            </datalist>
          </div>
          <div className="campo" style={{ flex: 1 }}>
            <label htmlFor="tercero_documento">NIT o cédula</label>
            <input id="tercero_documento" name="tercero_documento" inputMode="numeric" list="lista-terceros" placeholder="Sin dígito de verificación" value={doc}
              onChange={(e) => {
                setDoc(e.target.value);
                const limpio = e.target.value.replace(/[^0-9A-Za-z]/g, '');
                const t = terceros.find((x) => x.documento === limpio);
                if (t) { setBenef(t.nombre); setDecl(t.declarante ? 'si' : 'no'); }
                else setDecl(/^[89][0-9]{8}$/.test(limpio) ? 'si' : '');
              }} />
            <datalist id="lista-terceros">
              {terceros.map((t) => <option key={t.documento} value={t.documento}>{t.nombre}</option>)}
            </datalist>
            {tercero && <span className="sub">✓ {tercero.nombre}{tercero.dv !== null ? ` · DV ${tercero.dv}` : ''}</span>}
          </div>
        </div>
      )}
      {tipo === 'gasto' && conceptos.length > 0 && (
        <div className="campo">
          <label htmlFor="retencion">Retención en la fuente</label>
          <select id="retencion" name="retencion" value={ret} onChange={(e) => setRet(e.target.value)}>
            <option value="">No aplica</option>
            {conceptos.map((c) => <option key={c.clave} value={c.clave}>{c.nombre}</option>)}
          </select>
          {concepto && (
            <div className="campo" style={{ marginTop: 8 }}>
              <label htmlFor="declarante">¿Quien recibe el pago declara renta?</label>
              <select id="declarante" name="declarante" value={decl} required onChange={(e) => setDecl(e.target.value as '' | 'si' | 'no')}>
                <option value="" disabled>Elija una opción</option>
                <option value="si">Sí, es declarante ({String(concepto.tarifa_declarante).replace('.', ',')} %)</option>
                <option value="no">No es declarante ({String(concepto.tarifa_no_declarante).replace('.', ',')} %)</option>
              </select>
              <span className="sub">Las empresas (NIT) casi siempre declaran. Si es una persona, pregúntele o mire su RUT.</span>
            </div>
          )}
          {concepto && (
            <div className={`aviso ${retiene ? 'ok' : ''}`} style={{ marginTop: 6 }}>
              {!docLimpio
                ? 'Escriba el NIT o la cédula de quien recibe el pago.'
                : declara === null
                  ? 'Elija si quien recibe el pago declara renta para saber la tarifa.'
                  : retiene
                  ? <>Se retiene <strong>{cop(retiene)}</strong> ({String(tarifa).replace('.', ',')} %). Se le paga <strong>{cop(valor - retiene)}</strong>. La iglesia le paga la retención a la DIAN.</>
                  : <>No se retiene: el valor no llega a la base de {cop(base)}.</>}
            </div>
          )}
        </div>
      )}
      <div className="campo">
        <label htmlFor="descripcion">Descripción</label>
        <textarea id="descripcion" name="descripcion" rows={2} required />
      </div>
      {tipo !== 'traslado' && (
        <SoporteFoto />
      )}
      <button className="boton" disabled={enviando}>{enviando ? 'Guardando…' : 'Registrar'}</button>
      <span className="sub">El saldo cambia apenas lo registras. Queda en el historial con tu nombre y no se puede borrar.</span>
    </form>
  );
}
