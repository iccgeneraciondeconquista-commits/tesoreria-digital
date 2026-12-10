import { exigirRol } from '@/lib/sesion';
import { cop, fecha, hoyBogota, MESES } from '@/lib/formato';
import { Icono } from '@/components/Icono';
import { FormOfrenda } from './FormOfrenda';

type Recaudo = {
  id: number;
  fecha: string;
  culto: string;
  clase: string;
  departamento: string;
  efectivo: number;
  transferencias: number;
  contado_por_1: string | null;
  contado_por_2: string | null;
  mov_efectivo: number | null;
  mov_transferencias: number | null;
  aportante: string | null;
  aportante_documento: string | null;
};

export default async function Ofrendas({ searchParams }: { searchParams: Promise<{ anio?: string }> }) {
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero', 'lider', 'auditor');
  const hoy = hoyBogota();
  const anio = Number((await searchParams).anio) || Number(hoy.slice(0, 4));
  const [{ data: deps }, { data: cuentas }, { data: recs }] = await Promise.all([
    supabase.from('v_saldos').select('departamento_id, nombre').eq('activo', true).eq('eliminado', false).order('nombre'),
    supabase.from('cuentas').select('id, nombre, tipo').eq('activo', true).order('id'),
    supabase
      .from('v_recaudos')
      .select('id, fecha, culto, clase, departamento, efectivo, transferencias, contado_por_1, contado_por_2, mov_efectivo, mov_transferencias, aportante, aportante_documento')
      .gte('fecha', `${anio}-01-01`)
      .lte('fecha', `${anio}-12-31`)
      .order('fecha', { ascending: false })
      .order('id', { ascending: false })
      .returns<Recaudo[]>(),
  ]);
  const departamentos = (deps ?? []).map((d) => ({ id: d.departamento_id as number, nombre: d.nombre as string }));
  const general = departamentos.find((d) => /general|iglesia|tesorer/i.test(d.nombre)) ?? departamentos[0];
  const lista = recs ?? [];
  const total = (r: Recaudo) => Number(r.efectivo) + Number(r.transferencias);

  const porMes = Array.from({ length: 12 }, () => ({ Ofrenda: 0, Diezmos: 0, 'Ofrenda especial': 0 }));
  const porCulto = new Map<string, { veces: number; total: number }>();
  for (const r of lista) {
    const m = Number(r.fecha.slice(5, 7)) - 1;
    porMes[m][r.clase as keyof (typeof porMes)[number]] += total(r);
    const c = porCulto.get(r.culto) ?? { veces: 0, total: 0 };
    c.veces += 1;
    c.total += total(r);
    porCulto.set(r.culto, c);
  }
  const porPersona = new Map<string, { nombre: string; documento: string | null; veces: number; total: number }>();
  for (const r of lista) {
    if (r.clase !== 'Diezmos' || !r.aportante) continue;
    const k = r.aportante_documento || r.aportante.toLowerCase();
    const p = porPersona.get(k) ?? { nombre: r.aportante, documento: r.aportante_documento, veces: 0, total: 0 };
    p.veces += 1;
    p.total += total(r);
    porPersona.set(k, p);
  }
  // Personas guardadas en la lista de diezmantes (solo la ve Tesorería); si no, las de este año.
  const { data: guardados } = await supabase.from('diezmantes').select('nombre, documento').eq('activo', true).order('nombre').limit(2000);
  const aportantes = guardados?.length
    ? guardados.map((p) => ({ nombre: p.nombre as string, documento: p.documento as string }))
    : [...porPersona.values()].map((p) => ({ nombre: p.nombre, documento: p.documento }));
  const sum = (k: 'Ofrenda' | 'Diezmos' | 'Ofrenda especial') => porMes.reduce((s, m) => s + m[k], 0);
  const totalAnio = sum('Ofrenda') + sum('Diezmos') + sum('Ofrenda especial');

  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">Lo que se recoge en cada culto</span>
          <h1>Ofrendas y diezmos</h1>
        </div>
        <form className="fila">
          <select name="anio" defaultValue={anio} aria-label="Año">
            {[anio + 1, anio, anio - 1, anio - 2].map((a) => <option key={a}>{a}</option>)}
          </select>
          <button className="boton secundario">Ver</button>
          <a className="boton secundario" href={`/api/exportar?tipo=ofrendas&anio=${anio}`}><Icono nombre="descarga" tam={18} />Excel</a>
        </form>
      </div>

      <section className="cifras">
        <div className="tarjeta cifra grande">
          <span className="icono"><Icono nombre="billetera" /></span>
          <span className="titulo">Total recogido en {anio}</span>
          <strong>{cop(totalAnio)}</strong>
        </div>
        <div className="tarjeta cifra tono-verde">
          <span className="icono"><Icono nombre="arriba" /></span>
          <span className="titulo">Ofrendas</span>
          <strong>{cop(sum('Ofrenda'))}</strong>
        </div>
        <div className="tarjeta cifra tono-azul">
          <span className="icono"><Icono nombre="chispa" /></span>
          <span className="titulo">Diezmos</span>
          <strong>{cop(sum('Diezmos'))}</strong>
        </div>
        <div className="tarjeta cifra tono-naranja">
          <span className="icono"><Icono nombre="mas" /></span>
          <span className="titulo">Ofrendas especiales</span>
          <strong>{cop(sum('Ofrenda especial'))}</strong>
        </div>
      </section>

      <section className="tarjeta">
        <h2 style={{ marginBottom: 12 }}>Registrar lo recogido en un culto</h2>
        <FormOfrenda
          departamentos={departamentos}
          cuentas={(cuentas ?? []).map((c) => ({ id: c.id, nombre: c.nombre }))}
          depDefecto={general?.id}
          cajaDefecto={(cuentas ?? []).find((c) => c.tipo === 'efectivo')?.id}
          bancoDefecto={((cuentas ?? []).find((c) => c.tipo !== 'efectivo') ?? (cuentas ?? [])[0])?.id}
          hoy={hoy}
          aportantes={aportantes}
        />
      </section>

      <section className="tarjeta">
        <h2 style={{ marginBottom: 8 }}>Mes a mes, {anio}</h2>
        <div className="tabla">
          <table>
            <thead>
              <tr>
                <th>Mes</th>
                <th className="num">Ofrendas</th>
                <th className="num">Diezmos</th>
                <th className="num">Especiales</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {porMes.map((m, i) => {
                const t = m.Ofrenda + m.Diezmos + m['Ofrenda especial'];
                if (!t) return null;
                return (
                  <tr key={i}>
                    <td style={{ textTransform: 'capitalize' }}>{MESES[i]}</td>
                    <td className="num">{cop(m.Ofrenda)}</td>
                    <td className="num">{cop(m.Diezmos)}</td>
                    <td className="num">{cop(m['Ofrenda especial'])}</td>
                    <td className="num"><strong>{cop(t)}</strong></td>
                  </tr>
                );
              })}
              {totalAnio === 0 && <tr><td colSpan={5} className="sub">Aún no hay ofrendas registradas en {anio}.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {porCulto.size > 0 && (
        <section className="tarjeta">
          <h2 style={{ marginBottom: 8 }}>Por culto, {anio}</h2>
          <div className="tabla">
            <table>
              <thead>
                <tr>
                  <th>Culto</th>
                  <th className="num">Veces</th>
                  <th className="num">Promedio por culto</th>
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {[...porCulto.entries()].sort((a, b) => b[1].total - a[1].total).map(([c, v]) => (
                  <tr key={c}>
                    <td>{c}</td>
                    <td className="num">{v.veces}</td>
                    <td className="num">{cop(v.total / v.veces)}</td>
                    <td className="num"><strong>{cop(v.total)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {porPersona.size > 0 && (
        <section className="tarjeta">
          <h2 style={{ marginBottom: 8 }}>Diezmos por persona, {anio}</h2>
          <div className="tabla">
            <table>
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Cédula</th>
                  <th className="num">Veces</th>
                  <th className="num">Total</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...porPersona.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((p) => (
                  <tr key={p.documento ?? p.nombre}>
                    <td>{p.nombre}</td>
                    <td className="sub">{p.documento ?? '—'}</td>
                    <td className="num">{p.veces}</td>
                    <td className="num"><strong>{cop(p.total)}</strong></td>
                    <td>{p.documento && <a href={`/api/certificado?doc=${p.documento}&anio=${anio}`} target="_blank" rel="noreferrer">Certificado</a>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="tarjeta">
        <h2 style={{ marginBottom: 8 }}>Últimos registros</h2>
        <div className="tabla">
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Culto</th>
                <th>Dio / contaron</th>
                <th className="num">Efectivo</th>
                <th className="num">Transferencias</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {lista.slice(0, 40).map((r) => (
                <tr key={r.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{fecha(r.fecha)}</td>
                  <td>
                    {r.culto}
                    <div className="sub">{r.clase === 'Diezmos' ? 'Diezmo' : `${r.clase} · ${r.departamento}`}</div>
                    {(r.mov_efectivo || r.mov_transferencias) && (
                      <a href={`/api/comprobante?id=${r.mov_efectivo ?? r.mov_transferencias}`} target="_blank" rel="noreferrer">Recibo PDF</a>
                    )}
                  </td>
                  <td className="sub">
                    {r.clase === 'Diezmos' && r.aportante
                      ? <>{r.aportante}{r.aportante_documento ? <div>C.C. {r.aportante_documento}</div> : null}</>
                      : [r.contado_por_1, r.contado_por_2].filter(Boolean).join(' y ')}
                  </td>
                  <td className="num">{cop(r.efectivo)}</td>
                  <td className="num">{cop(r.transferencias)}</td>
                  <td className="num"><strong>{cop(total(r))}</strong></td>
                </tr>
              ))}
              {lista.length === 0 && <tr><td colSpan={6} className="sub">Sin registros.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
