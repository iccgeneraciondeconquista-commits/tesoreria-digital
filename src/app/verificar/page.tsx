import { crearCliente } from '@/lib/supabase/server';
import { cop, fecha } from '@/lib/formato';
import { Icono } from '@/components/Icono';

export const metadata = { title: 'Verificar comprobante · La Ceiba' };

type Resultado = { numero: string; fecha: string; monto: number; departamento: string; clase: string; eliminado: boolean };

// Página pública: cualquiera puede comprobar que un recibo de la Tesorería es auténtico.
export default async function Verificar({ searchParams }: { searchParams: Promise<{ n?: string; c?: string }> }) {
  const { n = '', c = '' } = await searchParams;
  let r: Resultado | null = null;
  const buscado = Boolean(n && c);
  if (buscado) {
    const supabase = await crearCliente();
    const { data } = await supabase.rpc('verificar_comprobante', { p_numero: n, p_codigo: c });
    r = (data as Resultado[] | null)?.[0] ?? null;
  }
  return (
    <main className="verificar">
      <div className="tarjeta">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-ceiba-completo.png" alt="La Ceiba, Iglesia Centro Cristiano" className="logo-verificar" />
        <h1>Verificar comprobante</h1>
        <span className="sub">Escriba el número y el código que aparecen en el recibo.</span>
        {buscado && r && (
          <div className={`resultado ${r.eliminado ? 'malo' : 'bueno'}`}>
            <span className="ico"><Icono nombre={r.eliminado ? 'alerta' : 'verificado'} tam={28} /></span>
            <div>
              <strong>{r.eliminado ? 'Este comprobante existe, pero fue ELIMINADO' : 'Comprobante auténtico'}</strong>
              <div>{r.clase} N.º {r.numero}</div>
              <div>{fecha(r.fecha)} · {r.departamento}</div>
              <div className="valor">{cop(r.monto)}</div>
            </div>
          </div>
        )}
        {buscado && !r && (
          <div className="resultado malo">
            <span className="ico"><Icono nombre="alerta" tam={28} /></span>
            <div><strong>No coincide</strong><div>Revise el número y el código. Si están bien escritos, este documento no fue emitido por la Tesorería.</div></div>
          </div>
        )}
        <form className="formulario" method="get">
          <div className="campo">
            <label htmlFor="n">Número del comprobante</label>
            <input id="n" name="n" defaultValue={n} placeholder="Ej. RC-000123" required />
          </div>
          <div className="campo">
            <label htmlFor="c">Código de verificación</label>
            <input id="c" name="c" defaultValue={c} placeholder="Ej. 3F9A1-0C7B2" required />
          </div>
          <button className="boton">Verificar</button>
        </form>
      </div>
    </main>
  );
}
