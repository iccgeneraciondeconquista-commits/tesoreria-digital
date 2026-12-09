import { cop, fecha } from '@/lib/formato';
import { NOMBRE_TIPO, type Movimiento } from '@/lib/tipos';
import { BotonAnular } from './BotonAnular';

export function TablaMovimientos({
  movimientos,
  mostrarDepartamento,
  puedeAnular,
}: {
  movimientos: Movimiento[];
  mostrarDepartamento?: boolean;
  puedeAnular?: boolean;
}) {
  return (
    <div className="tabla">
      <table>
        <thead>
          <tr>
            <th>Fecha</th>
            {mostrarDepartamento && <th>Departamento</th>}
            <th>Concepto</th>
            <th>Tipo</th>
            <th className="num">Monto</th>
            <th>Registró</th>
            {puedeAnular && <th />}
          </tr>
        </thead>
        <tbody>
          {movimientos.map((m) => {
            const anulado = m.anulado_por !== null;
            return (
              <tr key={m.id}>
                <td style={{ whiteSpace: 'nowrap' }}>{fecha(m.fecha)}</td>
                {mostrarDepartamento && <td>{m.departamentos?.nombre}</td>}
                <td>
                  <span className={anulado ? 'anulado' : ''}>{m.descripcion}</span>
                  {(m.categorias?.nombre || m.cuentas?.nombre) && (
                    <div className="sub">{[m.categorias?.nombre, m.cuentas?.nombre].filter(Boolean).join(' · ')}</div>
                  )}
                  {anulado && <div><span className="etiqueta roja">Eliminado: {m.motivo_anulacion}</span></div>}
                  {m.tipo === 'reverso' && m.motivo_anulacion && <div className="sub">Motivo: {m.motivo_anulacion}</div>}
                  {m.sobregiro_autorizado_por && (
                    <div>
                      <span className="etiqueta roja">Sobregiro autorizado por {m.sobregiro_autorizado_por}</span>
                    </div>
                  )}
                  {m.tipo !== 'reverso' && !m.tipo.startsWith('traslado') && !anulado && (
                    <div>
                      <a href={`/api/comprobante?id=${m.id}`} target="_blank" rel="noreferrer">
                        Comprobante PDF
                      </a>
                    </div>
                  )}
                  {m.soportes?.map((s) => (
                    <div key={s.id}>
                      <a href={`/api/exportar?tipo=soporte&id=${s.id}`} target="_blank" rel="noreferrer">
                        Soporte: {s.nombre_archivo}
                      </a>
                    </div>
                  ))}
                </td>
                <td>
                  <span className="etiqueta">{NOMBRE_TIPO[m.tipo] ?? m.tipo}</span>
                </td>
                <td className={`num ${m.naturaleza === 'entrada' ? 'entrada' : 'salida'}`}>
                  {m.naturaleza === 'entrada' ? '+ ' : '− '}
                  {cop(m.monto)}
                </td>
                <td className="sub">{m.perfiles?.nombre}</td>
                {puedeAnular && (
                  <td>
                    {!anulado && m.tipo !== 'reverso' && !m.tipo.startsWith('traslado') && <BotonAnular id={m.id} />}
                  </td>
                )}
              </tr>
            );
          })}
          {movimientos.length === 0 && (
            <tr>
              <td colSpan={7} className="sub">
                No hay movimientos.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
