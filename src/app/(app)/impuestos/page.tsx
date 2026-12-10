import { redirect } from 'next/navigation';
import { IMPUESTOS_ACTIVO } from '@/lib/funciones';
import { exigirRol } from '@/lib/sesion';
import { cop, hoyBogota, MESES } from '@/lib/formato';
import { Icono } from '@/components/Icono';
import { FormTercero, FormAjustesDian, FilaConcepto, type TerceroFila, type Concepto } from './Formularios';

type Ret = { fecha: string; monto: number; retencion_valor: number; retencion_concepto: string | null; tercero_id: number | null };

export default async function Impuestos({ searchParams }: { searchParams: Promise<{ anio?: string; editar?: string }> }) {
  if (!IMPUESTOS_ACTIVO) redirect('/panel');
  const f = await searchParams;
  const { supabase, perfil } = await exigirRol('admin', 'pastor', 'tesorero', 'auditor');
  const puedeEditar = perfil.rol !== 'auditor';
  const puedeConfigurar = perfil.rol === 'admin' || perfil.rol === 'tesorero';
  const hoy = hoyBogota();
  const anio = Number(f.anio) || Number(hoy.slice(0, 4));

  const [{ data: movs }, { data: terceros }, { data: conceptos }, { data: ajustes }] = await Promise.all([
    supabase
      .from('movimientos')
      .select('fecha, monto, retencion_valor, retencion_concepto, tercero_id')
      .in('tipo', ['gasto', 'ajuste_salida'])
      .is('anulado_por', null)
      .gte('fecha', `${anio}-01-01`)
      .lte('fecha', `${anio}-12-31`)
      .limit(20000)
      .returns<Ret[]>(),
    supabase.from('terceros').select('id, nombre, tipo_documento, documento, dv, declarante, direccion, municipio, telefono, correo').order('nombre').limit(3000).returns<TerceroFila[]>(),
    supabase.from('conceptos_retencion').select('clave, nombre, base_uvt, tarifa_declarante, tarifa_no_declarante, concepto_1001, activo').order('orden').returns<Concepto[]>(),
    supabase.from('ajustes').select('clave, valor').in('clave', ['uvt', 'exogena_cuantia_menor', 'exogena_concepto_1007']),
  ]);
  const aj = new Map((ajustes ?? []).map((a) => [a.clave as string, Number(a.valor)]));
  const lista = movs ?? [];
  const nombreConcepto = new Map((conceptos ?? []).map((c) => [c.clave, c.nombre]));

  // Retenciones por mes (para el formulario 350 que presenta el contador).
  const porMes = Array.from({ length: 12 }, () => new Map<string, number>());
  let totalRet = 0;
  let pagadoConNit = 0;
  let sinNit = 0;
  const pagosPorTercero = new Map<number, number>();
  for (const m of lista) {
    const v = Number(m.retencion_valor);
    if (v && m.retencion_concepto) {
      const mes = porMes[Number(m.fecha.slice(5, 7)) - 1];
      mes.set(m.retencion_concepto, (mes.get(m.retencion_concepto) ?? 0) + v);
      totalRet += v;
    }
    if (m.tercero_id) {
      pagadoConNit += Number(m.monto);
      pagosPorTercero.set(m.tercero_id, (pagosPorTercero.get(m.tercero_id) ?? 0) + Number(m.monto));
    } else sinNit += Number(m.monto);
  }
  const ter = terceros ?? [];
  const incompletos = ter.filter((t) => !t.direccion).length;
  const editando = ter.find((t) => t.id === Number(f.editar));

  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">Retención en la fuente y exógena</span>
          <h1>Impuestos DIAN</h1>
        </div>
        <form className="fila">
          <select name="anio" defaultValue={anio} aria-label="Año">
            {[anio + 1, anio, anio - 1, anio - 2].map((a) => <option key={a}>{a}</option>)}
          </select>
          <button className="boton secundario">Ver</button>
          <a className="boton" href={`/api/exogena?anio=${anio}`}><Icono nombre="descarga" tam={18} />Exógena {anio} (Excel)</a>
        </form>
      </div>

      <section className="cifras">
        <div className="tarjeta cifra grande">
          <span className="icono"><Icono nombre="recibo" /></span>
          <span className="titulo">Retenciones de {anio}</span>
          <strong>{cop(totalRet)}</strong>
        </div>
        <div className="tarjeta cifra tono-azul">
          <span className="icono"><Icono nombre="usuarios" /></span>
          <span className="titulo">Pagado a proveedores con NIT</span>
          <strong>{cop(pagadoConNit)}</strong>
        </div>
        <div className="tarjeta cifra tono-naranja">
          <span className="icono"><Icono nombre="alerta" /></span>
          <span className="titulo">Gastos sin NIT ni cédula</span>
          <strong>{cop(sinNit)}</strong>
        </div>
      </section>

      <section className="tarjeta">
        <h2 style={{ marginBottom: 4 }}>Retenciones por mes</h2>
        <p className="sub" style={{ marginBottom: 10 }}>
          Lo que se le retuvo a los proveedores y se le debe pagar a la DIAN. El contador lo declara cada mes en el formulario 350.
        </p>
        <div className="tabla">
          <table>
            <thead>
              <tr><th>Mes</th><th>Detalle</th><th className="num">Total a pagar a la DIAN</th></tr>
            </thead>
            <tbody>
              {porMes.map((m, i) => {
                const total = [...m.values()].reduce((s, v) => s + v, 0);
                if (!total) return null;
                return (
                  <tr key={i}>
                    <td><strong>{MESES[i]}</strong></td>
                    <td className="sub">{[...m.entries()].map(([k, v]) => `${nombreConcepto.get(k) ?? k}: ${cop(v)}`).join(' · ')}</td>
                    <td className="num"><strong>{cop(total)}</strong></td>
                  </tr>
                );
              })}
              {totalRet === 0 && <tr><td colSpan={3} className="sub">Aún no hay retenciones en {anio}. Al registrar un gasto, elija el tipo de retención.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {puedeEditar && (
        <section className="tarjeta">
          <h2 style={{ marginBottom: 12 }}>{editando ? `Editar a ${editando.nombre}` : 'Agregar un proveedor'}</h2>
          <FormTercero key={editando?.id ?? 'nuevo'} t={editando} />
          {editando && <a href={`/impuestos?anio=${anio}`} className="sub">Cancelar</a>}
          {!editando && <p className="sub" style={{ marginTop: 10 }}>También se agregan solos al registrar un gasto con NIT o cédula. Complete después la dirección para la exógena.</p>}
        </section>
      )}

      <section className="tarjeta">
        <h2 style={{ marginBottom: 4 }}>Proveedores con NIT o cédula</h2>
        {incompletos > 0 && <p className="sub" style={{ marginBottom: 10 }}>⚠ {incompletos} sin dirección: complétela para la exógena.</p>}
        <div className="tabla">
          <table>
            <thead>
              <tr><th>Nombre</th><th>Documento</th><th>Declara</th><th>Dirección</th><th className="num">Pagado {anio}</th><th /></tr>
            </thead>
            <tbody>
              {ter.map((t) => (
                <tr key={t.id}>
                  <td><strong>{t.nombre}</strong></td>
                  <td className="sub" style={{ whiteSpace: 'nowrap' }}>{t.tipo_documento} {t.documento}{t.dv !== null ? `-${t.dv}` : ''}</td>
                  <td className="sub">{t.declarante ? 'Sí' : 'No'}</td>
                  <td className="sub">{t.direccion ?? <span style={{ color: '#c2410c' }}>Falta</span>}</td>
                  <td className="num">{cop(pagosPorTercero.get(t.id) ?? 0)}</td>
                  <td>{puedeEditar && <a className="boton secundario" style={{ minHeight: 36 }} href={`/impuestos?editar=${t.id}&anio=${anio}`}>Editar</a>}</td>
                </tr>
              ))}
              {ter.length === 0 && <tr><td colSpan={6} className="sub">Todavía no hay proveedores con NIT.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="tarjeta">
        <h2 style={{ marginBottom: 4 }}>Tabla de retención</h2>
        <p className="sub" style={{ marginBottom: 10 }}>
          Bases y tarifas de 2026. La app retiene solo si el pago llega a la base (base en UVT × valor de la UVT). Pídale al contador que la revise cada enero.
        </p>
        <div className="tabla">
          <table>
            <thead>
              <tr><th>Concepto</th><th className="num">Base (UVT)</th><th className="num">Declarante</th><th className="num">No declarante</th><th className="num">Código 1001</th><th /></tr>
            </thead>
            <tbody>
              {(conceptos ?? []).map((c) => (
                <FilaConcepto key={c.clave} puedeEditar={puedeConfigurar}
                  c={{ ...c, base_uvt: Number(c.base_uvt), tarifa_declarante: Number(c.tarifa_declarante), tarifa_no_declarante: Number(c.tarifa_no_declarante) }} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {puedeConfigurar && (
        <section className="tarjeta">
          <h2 style={{ marginBottom: 12 }}>UVT y exógena</h2>
          <FormAjustesDian uvt={aj.get('uvt') ?? 0} cuantia={aj.get('exogena_cuantia_menor') ?? 0} concepto1007={aj.get('exogena_concepto_1007') ?? 4001} />
        </section>
      )}
    </>
  );
}
