import { NextResponse, type NextRequest } from 'next/server';
import { crearCliente } from '@/lib/supabase/server';
import { NOMBRE_TIPO } from '@/lib/tipos';

// Exporta CSV con separador ";" y BOM UTF-8, que Excel en español abre directamente.
function csv(filas: (string | number | null | undefined)[][]) {
  const celda = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + filas.map((f) => f.map(celda).join(';')).join('\r\n');
}

function archivo(nombre: string, contenido: string) {
  return new NextResponse(contenido, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${nombre}"`,
    },
  });
}

export async function GET(req: NextRequest) {
  const supabase = await crearCliente();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse('No autorizado', { status: 401 });
  const p = req.nextUrl.searchParams;
  const hoy = new Date().toISOString().slice(0, 10);

  if (p.get('tipo') === 'soporte') {
    const { data: s } = await supabase.from('soportes').select('ruta').eq('id', Number(p.get('id'))).maybeSingle();
    if (!s) return new NextResponse('No encontrado', { status: 404 });
    const { data } = await supabase.storage.from('soportes').createSignedUrl(s.ruta, 60);
    if (!data) return new NextResponse('No encontrado', { status: 404 });
    return NextResponse.redirect(data.signedUrl);
  }

  if (p.get('tipo') === 'saldos') {
    const { data } = await supabase.from('v_saldos').select('*').eq('eliminado', false).order('nombre');
    const filas = [['Departamento', 'Activo', 'Saldo inicial', 'Entradas', 'Salidas', 'Disponible']];
    for (const d of data ?? []) filas.push([d.nombre, d.activo ? 'Sí' : 'No', d.saldo_inicial, d.entradas, d.salidas, d.disponible]);
    return archivo(`saldos-${hoy}.csv`, csv(filas));
  }

  let q = supabase
    .from('movimientos')
    .select('id, fecha, tipo, naturaleza, monto, descripcion, sobregiro_autorizado_por, anulado_por, motivo_anulacion, reverso_de, departamentos!inner(nombre, eliminado), categorias(nombre), cuentas(nombre)')
    .eq('departamentos.eliminado', false)
    .order('fecha')
    .order('id');
  if (p.get('departamento')) q = q.eq('departamento_id', Number(p.get('departamento')));
  if (p.get('desde')) q = q.gte('fecha', p.get('desde')!);
  if (p.get('hasta')) q = q.lte('fecha', p.get('hasta')!);
  if (p.get('tipo_mov')) q = q.eq('tipo', p.get('tipo_mov')!);
  if (p.get('eliminados') !== '1') q = q.is('anulado_por', null).neq('tipo', 'reverso');
  const { data } = await q;
  const filas: (string | number | null)[][] = [
    ['N.º', 'Fecha', 'Departamento', 'Tipo', 'Categoría', 'Caja o banco', 'Descripción', 'Entrada', 'Salida', 'Sobregiro autorizado por', 'Estado'],
  ];
  for (const m of data ?? []) {
    const dep = m.departamentos as unknown as { nombre: string } | null;
    const cat = m.categorias as unknown as { nombre: string } | null;
    const cta = m.cuentas as unknown as { nombre: string } | null;
    filas.push([
      m.id, m.fecha, dep?.nombre ?? '', NOMBRE_TIPO[m.tipo] ?? m.tipo, cat?.nombre ?? '', cta?.nombre ?? '', m.descripcion,
      m.naturaleza === 'entrada' ? m.monto : '', m.naturaleza === 'salida' ? m.monto : '',
      m.sobregiro_autorizado_por,
      m.anulado_por ? `Anulado (${m.motivo_anulacion})` : m.reverso_de ? `Reverso del N.º ${m.reverso_de}` : 'Vigente',
    ]);
  }
  return archivo(`movimientos-${hoy}.csv`, csv(filas));
}
