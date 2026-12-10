'use client';

import { useActionState, useState } from 'react';
import { guardarTercero, guardarConceptoRetencion, guardarAjustesDian } from '@/app/acciones';
import { Aviso } from '@/components/Aviso';

export type TerceroFila = {
  id: number;
  nombre: string;
  tipo_documento: string;
  documento: string;
  dv: number | null;
  declarante: boolean;
  direccion: string | null;
  municipio: string;
  telefono: string | null;
  correo: string | null;
};
export type Concepto = { clave: string; nombre: string; base_uvt: number; tarifa_declarante: number; tarifa_no_declarante: number; concepto_1001: string; activo: boolean };

// Dígito de verificación DIAN (para mostrarlo mientras se escribe).
function dv(nit: string) {
  const v = nit.replace(/\D/g, '');
  if (!v) return null;
  const pesos = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  let s = 0;
  for (let i = 0; i < v.length && i < 15; i++) s += Number(v[v.length - 1 - i]) * pesos[i];
  const r = s % 11;
  return r > 1 ? 11 - r : r;
}

export function FormTercero({ t }: { t?: TerceroFila }) {
  const [r, accion, enviando] = useActionState(guardarTercero, null);
  const [tipo, setTipo] = useState(t?.tipo_documento ?? 'NIT');
  const [doc, setDoc] = useState(t?.documento ?? '');
  const k = t?.id ?? 0;
  return (
    <form action={accion} className="formulario" key={r?.ok && !t ? Math.random() : 'f'}>
      <Aviso r={r} />
      {t && <input type="hidden" name="id" value={t.id} />}
      <div className="fila">
        <div className="campo" style={{ flex: 2 }}>
          <label htmlFor={`te-n-${k}`}>Nombre o razón social</label>
          <input id={`te-n-${k}`} name="nombre" required defaultValue={t?.nombre} placeholder="Ej. Sonido Total S.A.S." />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor={`te-t-${k}`}>Tipo de documento</label>
          <select id={`te-t-${k}`} name="tipo_documento" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="NIT">NIT (empresa)</option>
            <option value="CC">Cédula de ciudadanía</option>
            <option value="CE">Cédula de extranjería</option>
            <option value="PPT">Permiso de protección temporal</option>
            <option value="PA">Pasaporte</option>
          </select>
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor={`te-d-${k}`}>Número {tipo === 'NIT' ? '(sin DV)' : ''}</label>
          <input id={`te-d-${k}`} name="documento" inputMode="numeric" required value={doc} onChange={(e) => setDoc(e.target.value)} />
          {tipo === 'NIT' && dv(doc) !== null && <span className="sub">Dígito de verificación: <strong>{dv(doc)}</strong></span>}
        </div>
      </div>
      <div className="fila">
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor={`te-x-${k}`}>¿Declara renta?</label>
          <select id={`te-x-${k}`} name="declarante" defaultValue={t && !t.declarante ? 'no' : 'si'}>
            <option value="si">Sí, es declarante (o no sé)</option>
            <option value="no">No es declarante</option>
          </select>
        </div>
        <div className="campo" style={{ flex: 2 }}>
          <label htmlFor={`te-a-${k}`}>Dirección</label>
          <input id={`te-a-${k}`} name="direccion" defaultValue={t?.direccion ?? ''} placeholder="Para la exógena" />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor={`te-m-${k}`}>Código del municipio</label>
          <input id={`te-m-${k}`} name="municipio" inputMode="numeric" defaultValue={t?.municipio ?? '08001'} />
          <span className="sub">Barranquilla: 08001 · Soledad: 08758</span>
        </div>
      </div>
      <div className="fila">
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor={`te-f-${k}`}>Teléfono (opcional)</label>
          <input id={`te-f-${k}`} name="telefono" inputMode="tel" defaultValue={t?.telefono ?? ''} />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor={`te-c-${k}`}>Correo (opcional)</label>
          <input id={`te-c-${k}`} name="correo" type="email" defaultValue={t?.correo ?? ''} />
        </div>
      </div>
      <button className="boton" disabled={enviando}>{enviando ? 'Guardando…' : t ? 'Guardar cambios' : 'Agregar proveedor'}</button>
    </form>
  );
}

export function FormAjustesDian({ uvt, cuantia, concepto1007 }: { uvt: number; cuantia: number; concepto1007: number }) {
  const [r, accion, enviando] = useActionState(guardarAjustesDian, null);
  return (
    <form action={accion} className="formulario">
      <Aviso r={r} />
      <div className="fila">
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="uvt">Valor de la UVT (pesos)</label>
          <input id="uvt" name="uvt" inputMode="numeric" defaultValue={uvt} />
          <span className="sub">2026: 52.374. Cámbielo en enero cuando la DIAN publique el de 2027.</span>
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="exogena_cuantia_menor">Exógena: cuantía menor (pesos)</label>
          <input id="exogena_cuantia_menor" name="exogena_cuantia_menor" inputMode="numeric" defaultValue={cuantia} />
          <span className="sub">Quien sume menos va en un solo renglón (222222222). 0 = reportar a todos.</span>
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="exogena_concepto_1007">Concepto para el formato 1007</label>
          <input id="exogena_concepto_1007" name="exogena_concepto_1007" inputMode="numeric" defaultValue={concepto1007} />
          <span className="sub">Lo define el contador.</span>
        </div>
      </div>
      <button className="boton" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar'}</button>
    </form>
  );
}

export function FilaConcepto({ c, puedeEditar }: { c: Concepto; puedeEditar: boolean }) {
  const [r, accion, enviando] = useActionState(guardarConceptoRetencion, null);
  if (!puedeEditar) {
    return (
      <tr>
        <td>{c.nombre}</td>
        <td className="num">{c.base_uvt}</td>
        <td className="num">{c.tarifa_declarante} %</td>
        <td className="num">{c.tarifa_no_declarante} %</td>
        <td className="num">{c.concepto_1001}</td>
        <td />
      </tr>
    );
  }
  const f = `cr-${c.clave}`;
  return (
    <tr className={c.activo ? '' : 'anulado'}>
      <td>
        <strong>{c.nombre}</strong>
        {r && <div className="sub" style={{ fontSize: 12, color: r.ok ? undefined : '#be123c' }}>{r.mensaje}</div>}
        <form id={f} action={accion}><input type="hidden" name="clave" value={c.clave} /></form>
      </td>
      <td className="num"><input form={f} name="base_uvt" defaultValue={c.base_uvt} inputMode="decimal" style={{ width: 70 }} aria-label="Base en UVT" /></td>
      <td className="num"><input form={f} name="tarifa_declarante" defaultValue={c.tarifa_declarante} inputMode="decimal" style={{ width: 70 }} aria-label="Tarifa declarante" /></td>
      <td className="num"><input form={f} name="tarifa_no_declarante" defaultValue={c.tarifa_no_declarante} inputMode="decimal" style={{ width: 70 }} aria-label="Tarifa no declarante" /></td>
      <td className="num"><input form={f} name="concepto_1001" defaultValue={c.concepto_1001} inputMode="numeric" style={{ width: 70 }} aria-label="Concepto 1001" /></td>
      <td>
        <div className="fila" style={{ flexWrap: 'nowrap' }}>
          <select form={f} name="activo" defaultValue={c.activo ? 'si' : 'no'} aria-label="Usar">
            <option value="si">Se usa</option>
            <option value="no">No se usa</option>
          </select>
          <button form={f} className="boton secundario" style={{ minHeight: 36 }} disabled={enviando}>Guardar</button>
        </div>
      </td>
    </tr>
  );
}
