import { notFound } from 'next/navigation';
import { obtenerSesion } from '@/lib/sesion';
import { cop } from '@/lib/formato';
import { SELECT_MOVIMIENTO } from '@/lib/consultas';
import { TablaMovimientos } from '@/components/TablaMovimientos';
import type { Movimiento, Saldo } from '@/lib/tipos';
import { Icono } from '@/components/Icono';

export default async function Departamento({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, perfil } = await obtenerSesion();
  const anio = new Date().getFullYear();
  const { data: saldo } = await supabase.from('v_saldos').select('*').eq('departamento_id', id).maybeSingle<Saldo>();
  if (!saldo || saldo.eliminado) notFound();
  const [{ data: movs }, { data: pres }] = await Promise.all([
    supabase
      .from('movimientos')
      .select(SELECT_MOVIMIENTO)
      .eq('departamento_id', id)
      .is('anulado_por', null)
      .neq('tipo', 'reverso')
      .order('fecha', { ascending: false })
      .order('id', { ascending: false })
      .limit(50)
      .returns<Movimiento[]>(),
    supabase.from('presupuestos').select('monto').eq('departamento_id', id).eq('anio', anio).maybeSingle(),
  ]);
  const disponible = Number(saldo.disponible);
  const presupuesto = pres ? Number(pres.monto) : null;
  const pct = presupuesto ? Math.round((Number(saldo.salidas) / presupuesto) * 100) : null;

  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">Departamento</span>
          <h1>{saldo.nombre}</h1>
        </div>
        <a className="boton secundario" href={`/api/exportar?tipo=movimientos&departamento=${id}`}>
          <Icono nombre="descarga" tam={18} />Descargar movimientos (Excel)
        </a>
      </div>
      <section className="cifras">
        <div className="tarjeta cifra grande">
          <span className="icono"><Icono nombre="billetera" /></span>
          <span className="titulo">Saldo disponible</span>
          <strong className={disponible < 0 ? 'negativo' : ''}>{cop(disponible)}</strong>
        </div>
        <div className="tarjeta cifra">
          <span className="icono"><Icono nombre="chispa" /></span>
          <span className="titulo">Saldo inicial</span>
          <strong>{cop(saldo.saldo_inicial)}</strong>
        </div>
        <div className="tarjeta cifra">
          <span className="icono verde"><Icono nombre="arriba" /></span>
          <span className="titulo">Recibido</span>
          <strong className="entrada">{cop(saldo.entradas)}</strong>
        </div>
        <div className="tarjeta cifra">
          <span className="icono dorado"><Icono nombre="abajo" /></span>
          <span className="titulo">Gastado</span>
          <strong>{cop(saldo.salidas)}</strong>
        </div>
      </section>
      {presupuesto !== null && pct !== null && (
        <section className="tarjeta" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="encabezado">
            <h2>Presupuesto {anio}</h2>
            <span className="sub">
              {pct}% usado de {cop(presupuesto)}
            </span>
          </div>
          <div className="barra">
            <div className={pct >= 90 ? 'alta' : ''} style={{ width: `${Math.min(pct, 100)}%` }} />
          </div>
        </section>
      )}
      <section className="tarjeta">
        <h2 style={{ marginBottom: 8 }}>Últimos movimientos</h2>
        <TablaMovimientos movimientos={movs ?? []} puedeAnular={perfil.rol === 'admin'} />
      </section>
    </>
  );
}
