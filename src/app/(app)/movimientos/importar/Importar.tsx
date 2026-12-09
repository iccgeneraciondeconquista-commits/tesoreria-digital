'use client';

import { useActionState } from 'react';
import { guardarImportacion, revisarArchivo } from '@/app/importar-acciones';
import { cop } from '@/lib/formato';

export function Importar() {
  const [rev, revisar, revisando] = useActionState(revisarArchivo, null);
  const [res, guardar, guardando] = useActionState(guardarImportacion, null);
  const guardado = res?.guardado && rev?.datos;

  return (
    <>
      <section className="tarjeta">
        <h2 style={{ marginBottom: 4 }}>Paso 1. Descargue la plantilla</h2>
        <p className="sub" style={{ marginBottom: 12 }}>
          Ya trae sus departamentos y listas para elegir. Llénela en Excel (o en Google Sheets y descárguela como .xlsx).
        </p>
        <a className="boton secundario" href="/api/plantilla">Descargar plantilla de Excel</a>
      </section>

      <section className="tarjeta">
        <h2 style={{ marginBottom: 4 }}>Paso 2. Suba el archivo lleno</h2>
        <p className="sub" style={{ marginBottom: 12 }}>La app revisa cada fila y le muestra todo antes de guardar.</p>
        <form action={revisar} className="fila">
          <input name="archivo" type="file" accept=".xlsx,.csv" required style={{ flex: 1, minWidth: 220 }} />
          <button className="boton" disabled={revisando}>{revisando ? 'Revisando…' : 'Revisar archivo'}</button>
        </form>
        {rev && <div className={`aviso ${rev.ok ? 'ok' : 'error'}`} style={{ marginTop: 12 }}>{rev.mensaje}</div>}
      </section>

      {rev?.filas && (
        <section className="tarjeta">
          <div className="encabezado" style={{ marginBottom: 8 }}>
            <h2>Paso 3. Revise y guarde</h2>
            {rev.ok && !guardado && (
              <form action={guardar}>
                <input type="hidden" name="datos" value={rev.datos} />
                <button className="boton" disabled={guardando}>
                  {guardando ? 'Guardando…' : `Guardar ${rev.filas.length} movimientos`}
                </button>
              </form>
            )}
          </div>
          {res && <div className={`aviso ${res.ok ? 'ok' : 'error'}`} style={{ marginBottom: 12 }}>{res.mensaje}</div>}
          <div className="tabla">
            <table>
              <thead>
                <tr>
                  <th>Fila</th>
                  <th>Departamento</th>
                  <th>Tipo</th>
                  <th>Fecha</th>
                  <th>Caja o banco</th>
                  <th>Descripción</th>
                  <th className="num">Monto</th>
                </tr>
              </thead>
              <tbody>
                {rev.filas.map((f) => (
                  <tr key={f.fila}>
                    <td>{f.fila}</td>
                    <td>{f.departamento}</td>
                    <td>{f.tipo}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{f.fecha}</td>
                    <td>{f.cuenta}</td>
                    <td>
                      {f.descripcion}
                      {f.categoria && <div className="sub">{f.categoria}</div>}
                      {f.error && <div><span className="etiqueta roja">{f.error}</span></div>}
                    </td>
                    <td className="num">{f.monto !== null ? cop(f.monto) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
