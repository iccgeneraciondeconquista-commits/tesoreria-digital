import { IMPUESTOS_ACTIVO } from '@/lib/funciones';
import { obtenerSesion } from '@/lib/sesion';
import { SELECT_MOVIMIENTO } from '@/lib/consultas';
import { cop, hoyBogota } from '@/lib/formato';
import { TablaMovimientos } from '@/components/TablaMovimientos';
import { Icono } from '@/components/Icono';
import { FormMovimiento } from '@/app/(app)/movimientos/nuevo/FormMovimiento';
import type { Movimiento } from '@/lib/tipos';

/** Módulo de Ingresos o de Gastos: registrar y ver solo ese tipo. */
export async function ModuloMovimientos({ tipo }: { tipo: 'ingreso' | 'gasto' }) {
  const { supabase, perfil } = await obtenerSesion();
  const hoy = hoyBogota();
  const anio = hoy.slice(0, 4);
  const mes = hoy.slice(0, 7);
  const esGasto = tipo === 'gasto';

  const [{ data: deps }, { data: cats }, { data: cuentas }, { data: benef }, { data: terceros }, { data: conceptos }, { data: uvt }, { data: movs }, { data: delAnio }] =
    await Promise.all([
      supabase.from('v_saldos').select('departamento_id, nombre, disponible').eq('activo', true).order('nombre'),
      supabase.from('categorias').select('id, nombre, tipo').eq('activo', true).order('nombre'),
      supabase.from('cuentas').select('id, nombre').eq('activo', true).order('id'),
      esGasto
        ? supabase.from('movimientos').select('beneficiario').not('beneficiario', 'is', null).order('id', { ascending: false }).limit(300)
        : Promise.resolve({ data: [] as { beneficiario: string }[] }),
      esGasto
        ? supabase.from('terceros').select('documento, nombre, declarante, tipo_documento, dv').eq('activo', true).order('nombre').limit(2000)
        : Promise.resolve({ data: [] }),
      esGasto
        ? supabase.from('conceptos_retencion').select('clave, nombre, base_uvt, tarifa_declarante, tarifa_no_declarante').eq('activo', true).order('orden')
        : Promise.resolve({ data: [] }),
      supabase.from('ajustes').select('valor').eq('clave', 'uvt').maybeSingle(),
      supabase
        .from('movimientos')
        .select(SELECT_MOVIMIENTO)
        .eq('tipo', tipo)
        .is('anulado_por', null)
        .eq('departamentos.eliminado', false)
        .order('fecha', { ascending: false })
        .order('id', { ascending: false })
        .limit(50)
        .returns<Movimiento[]>(),
      supabase
        .from('movimientos')
        .select('fecha, monto, departamentos!inner(eliminado)')
        .eq('tipo', tipo)
        .is('anulado_por', null)
        .eq('departamentos.eliminado', false)
        .gte('fecha', `${anio}-01-01`)
        .limit(20000),
    ]);
  const filas = delAnio ?? [];
  const totalAnio = filas.reduce((s, m) => s + Number(m.monto), 0);
  const totalMes = filas.filter((m) => (m.fecha as string).startsWith(mes)).reduce((s, m) => s + Number(m.monto), 0);

  return (
    <>
      <div className="encabezado">
        <div>
          <span className="sub">{esGasto ? 'Pagos y compras' : 'Dinero que entra'}</span>
          <h1>{esGasto ? 'Gastos' : 'Ingresos'}</h1>
        </div>
        <div className="fila">
          <a className="boton secundario" href={`/api/exportar?tipo=movimientos&tipo_mov=${tipo}&desde=${anio}-01-01`}><Icono nombre="descarga" tam={18} />Excel</a>
          <a className="boton secundario" href="/movimientos/importar">Subir desde Excel</a>
          {!esGasto && <a className="boton secundario" href="/movimientos/nuevo?tipo=saldo_inicial">Saldo inicial</a>}
        </div>
      </div>

      <section className="cifras">
        <div className={`tarjeta cifra ${esGasto ? 'tono-naranja' : 'tono-verde'}`}>
          <span className="icono"><Icono nombre={esGasto ? 'abajo' : 'arriba'} /></span>
          <span className="titulo">{esGasto ? 'Gastado' : 'Recibido'} este mes</span>
          <strong>{cop(totalMes)}</strong>
        </div>
        <div className="tarjeta cifra grande">
          <span className="icono"><Icono nombre="grafica" /></span>
          <span className="titulo">En {anio}</span>
          <strong>{cop(totalAnio)}</strong>
        </div>
        <div className="tarjeta cifra tono-azul">
          <span className="icono"><Icono nombre="historial" /></span>
          <span className="titulo">{esGasto ? 'Gastos' : 'Ingresos'} registrados en {anio}</span>
          <strong>{filas.length}</strong>
        </div>
      </section>

      <section className="tarjeta">
        <h2 style={{ marginBottom: 12 }}>{esGasto ? 'Registrar un gasto' : 'Registrar un ingreso'}</h2>
        {!esGasto && <p className="sub" style={{ marginBottom: 10 }}>Los diezmos y las ofrendas de los cultos se registran en <a href="/ofrendas">Ofrendas y diezmos</a>.</p>}
        <FormMovimiento
          tipoFijo={tipo}
          departamentos={(deps ?? []).map((d) => ({ id: d.departamento_id, nombre: d.nombre, disponible: Number(d.disponible) }))}
          categorias={cats ?? []}
          cuentas={cuentas ?? []}
          beneficiarios={[...new Set((benef ?? []).map((b) => b.beneficiario as string))].slice(0, 100)}
          terceros={terceros ?? []}
          conceptos={(IMPUESTOS_ACTIVO ? conceptos ?? [] : []).map((c) => ({ ...c, base_uvt: Number(c.base_uvt), tarifa_declarante: Number(c.tarifa_declarante), tarifa_no_declarante: Number(c.tarifa_no_declarante) }))}
          uvt={Number(uvt?.valor ?? 0)}
          hoy={hoy}
        />
      </section>

      <section className="tarjeta">
        <h2 style={{ marginBottom: 8 }}>Últimos {esGasto ? 'gastos' : 'ingresos'}</h2>
        <TablaMovimientos movimientos={movs ?? []} mostrarDepartamento={perfil.rol !== 'lider'} puedeAnular={perfil.rol === 'admin'} />
        <p className="sub" style={{ marginTop: 8 }}>Para buscar más atrás, use <a href={`/historial?tipo=${tipo}`}>Historial</a>.</p>
      </section>
    </>
  );
}
