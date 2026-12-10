'use client';

import { useActionState, useState } from 'react';
import { registrarRecaudo } from '@/app/acciones';
import { Aviso } from '@/components/Aviso';
import { cop } from '@/lib/formato';

type Op = { id: number; nombre: string };
export const CULTOS = ['Escuela Dominical', 'Sábados Edificantes', 'Ayuno de Liberación', 'Servicio de Oración', 'Ayuno de Altar', 'Otro'];

function miles(v: string) {
  const n = Number(v.replace(/\D/g, ''));
  return n ? n.toLocaleString('es-CO') : '';
}

export function FormOfrenda({
  departamentos,
  cuentas,
  depDefecto,
  cajaDefecto,
  bancoDefecto,
  hoy,
  aportantes = [],
}: {
  departamentos: Op[];
  cuentas: Op[];
  depDefecto?: number;
  cajaDefecto?: number;
  bancoDefecto?: number;
  hoy: string;
  aportantes?: { nombre: string; documento: string | null }[];
}) {
  const [r, accion, enviando] = useActionState(registrarRecaudo, null);
  const [culto, setCulto] = useState(CULTOS[0]);
  const [clase, setClase] = useState('Ofrenda');
  const [nombre, setNombre] = useState('');
  const [cedula, setCedula] = useState('');
  const esDiezmo = clase === 'Diezmos';
  function elegirNombre(v: string) {
    setNombre(v);
    const previo = aportantes.find((a) => a.nombre.toLowerCase() === v.trim().toLowerCase());
    if (previo?.documento) setCedula(previo.documento);
  }
  function elegirCedula(v: string) {
    setCedula(v);
    const limpio = v.replace(/[^0-9A-Za-z]/g, '');
    const previo = aportantes.find((a) => a.documento === limpio);
    if (previo && !nombre) setNombre(previo.nombre);
  }
  const [abierto, setAbierto] = useState(false);
  const [resaltado, setResaltado] = useState(0);
  const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const buscado = sinTildes(nombre.trim());
  const sugerencias = buscado
    ? aportantes
        .filter((a) => sinTildes(a.nombre).split(/\s+/).some((p) => p.startsWith(buscado)) || sinTildes(a.nombre).includes(buscado) || (a.documento ?? '').includes(buscado.replace(/\D/g, '') || '§'))
        .filter((a) => sinTildes(a.nombre) !== buscado)
        .slice(0, 8)
    : aportantes.slice(0, 8);
  function escoger(a: { nombre: string; documento: string | null }) {
    setNombre(a.nombre);
    if (a.documento) setCedula(a.documento);
    setAbierto(false);
  }
  const conocido = aportantes.find((a) => a.documento && a.documento === cedula.replace(/[^0-9A-Za-z]/g, ''));
  const [efectivo, setEfectivo] = useState('');
  const [transf, setTransf] = useState('');
  const total = (Number(efectivo.replace(/\D/g, '')) || 0) + (Number(transf.replace(/\D/g, '')) || 0);

  return (
    <form action={accion} className="formulario" key={r?.ok ? Math.random() : 'f'} style={{ maxWidth: 720 }}>
      <Aviso r={r} />
      {r?.ok && r.id ? <span className="sub">Puede seguir con el siguiente culto.</span> : null}
      <div className="fila">
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="o-fecha">Fecha del culto</label>
          <input id="o-fecha" name="fecha" type="date" required defaultValue={hoy} />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="o-culto">Culto o servicio</label>
          <select id="o-culto" name="culto" value={culto} onChange={(e) => setCulto(e.target.value)}>
            {CULTOS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        {culto === 'Otro' && (
          <div className="campo" style={{ flex: 1 }}>
            <label htmlFor="o-otro">¿Cuál?</label>
            <input id="o-otro" name="culto_otro" placeholder="Ej. Congreso de jóvenes" required />
          </div>
        )}
      </div>
      <div className="fila">
        <fieldset className="campo selector" style={{ flex: 1 }}>
          <legend>Qué se recogió</legend>
          <div className="pastillas">
            {['Ofrenda', 'Diezmos', 'Ofrenda especial'].map((c) => (
              <label key={c} className={clase === c ? 'elegida' : ''}>
                <input type="radio" name="clase" value={c} checked={clase === c} onChange={() => setClase(c)} />
                {c === 'Diezmos' ? 'Diezmo' : c}
              </label>
            ))}
          </div>
        </fieldset>
        {esDiezmo ? (
          <input type="hidden" name="departamento" value={depDefecto ?? departamentos[0]?.id ?? ''} />
        ) : (
          <div className="campo" style={{ flex: 1 }}>
            <label htmlFor="o-dep">Para el departamento</label>
            <select id="o-dep" name="departamento" defaultValue={depDefecto}>
              {departamentos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
          </div>
        )}
      </div>
      {esDiezmo && (
        <div className="fila">
          <div className="campo" style={{ flex: 2 }}>
            <label htmlFor="o-apo">Nombre de quien da el diezmo</label>
            <div className="autocompletar">
              <input id="o-apo" name="aportante" placeholder="Escriba el nombre o la cédula" required autoComplete="off" value={nombre}
                onChange={(e) => { elegirNombre(e.target.value); setAbierto(true); setResaltado(0); }}
                onFocus={() => setAbierto(true)}
                onBlur={() => setTimeout(() => setAbierto(false), 150)}
                onKeyDown={(e) => {
                  if (!abierto || sugerencias.length === 0) return;
                  if (e.key === 'ArrowDown') { e.preventDefault(); setResaltado((i) => Math.min(i + 1, sugerencias.length - 1)); }
                  if (e.key === 'ArrowUp') { e.preventDefault(); setResaltado((i) => Math.max(i - 1, 0)); }
                  if (e.key === 'Enter') { e.preventDefault(); escoger(sugerencias[resaltado]); }
                }}
                role="combobox" aria-expanded={abierto && sugerencias.length > 0} aria-controls="sug-aportantes" />
              {abierto && sugerencias.length > 0 && (
                <ul id="sug-aportantes" className="sugerencias" role="listbox">
                  {sugerencias.map((a, i) => (
                    <li key={`${a.nombre}-${a.documento}`} role="option" aria-selected={i === resaltado}
                      className={i === resaltado ? 'resaltado' : ''}
                      onMouseDown={(e) => { e.preventDefault(); escoger(a); }}>
                      <span className="inicial-sug">{a.nombre.charAt(0).toUpperCase()}</span>
                      <span><strong>{a.nombre}</strong>{a.documento && <small>C.C. {a.documento}</small>}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className="campo" style={{ flex: 1 }}>
            <label htmlFor="o-doc">Cédula</label>
            <input id="o-doc" name="documento" inputMode="numeric" placeholder="Ej. 1234567890" required value={cedula} onChange={(e) => elegirCedula(e.target.value)} />
          </div>
          <span className="sub" style={{ flexBasis: '100%' }}>
            {conocido ? `✓ ${conocido.nombre} ya está en la lista de diezmantes.` : 'Escriba el nombre y escoja de la lista. Si es nueva, queda guardada para la próxima vez.'}
          </span>
        </div>
      )}
      <div className="fila">
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="o-efe">Efectivo</label>
          <input id="o-efe" name="efectivo" inputMode="numeric" value={efectivo} placeholder="0" onChange={(e) => setEfectivo(miles(e.target.value))} />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="o-cefe">El efectivo queda en</label>
          <select id="o-cefe" name="cuenta_efectivo" defaultValue={cajaDefecto}>
            {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
      </div>
      <div className="fila">
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="o-tra">Transferencias y Nequi</label>
          <input id="o-tra" name="transferencias" inputMode="numeric" value={transf} placeholder="0" onChange={(e) => setTransf(miles(e.target.value))} />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="o-ctra">Llegaron a</label>
          <select id="o-ctra" name="cuenta_transferencias" defaultValue={bancoDefecto}>
            {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
      </div>
      <div className="aviso ok">Total recogido: <strong>{cop(total)}</strong></div>
      {!esDiezmo && <div className="fila">
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="o-c1">Contó el dinero</label>
          <input id="o-c1" name="contado1" placeholder="Nombre" required />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="o-c2">Segunda persona que contó</label>
          <input id="o-c2" name="contado2" placeholder="Nombre (recomendado)" />
        </div>
      </div>}
      <div className="campo">
        <label htmlFor="o-nota">Nota (opcional)</label>
        <input id="o-nota" name="nota" placeholder="Ej. incluye ofrenda para misiones" />
      </div>
      <button className="boton" disabled={enviando}>{enviando ? 'Guardando…' : esDiezmo ? 'Registrar diezmo' : 'Registrar ofrenda'}</button>
      <span className="sub">{esDiezmo ? 'Se registra como ingreso de la iglesia con el nombre y la cédula de quien lo da.' : 'Se registra como ingreso del departamento y queda con los nombres de quienes contaron.'}</span>
    </form>
  );
}
