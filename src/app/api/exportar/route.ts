import { NextResponse, type NextRequest } from 'next/server';
import { crearCliente } from '@/lib/supabase/server';
import { NOMBRE_TIPO } from '@/lib/tipos';
import ExcelJS from 'exceljs';

export const runtime = 'nodejs';

type Celda = string | number | null | undefined;

// Archivo de Excel (.xlsx) de verdad: abre bien en computador y en celular.
async function excel(nombre: string, titulo: string, filas: Celda[][], columnasDinero: number[]) {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'Tesorería La Ceiba';
  const hoja = libro.addWorksheet(titulo, { views: [{ state: 'frozen', ySplit: 1 }] });
  for (const f of filas) hoja.addRow(f.map((v) => (v === null || v === undefined ? '' : v)));
  const cab = hoja.getRow(1);
  cab.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cab.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF14384D' } };
  cab.alignment = { vertical: 'middle', wrapText: true };
  hoja.columns.forEach((col, i) => {
    let ancho = 10;
    col.eachCell?.({ includeEmpty: false }, (c) => {
      ancho = Math.max(ancho, Math.min(50, String(c.value ?? '').length + 2));
    });
    col.width = ancho;
    if (columnasDinero.includes(i)) col.numFmt = '"$"#,##0';
  });
  hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: filas[0].length } };
  const buf = await libro.xlsx.writeBuffer();
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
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
    const filas: Celda[][] = [['Departamento', 'Activo', 'Saldo inicial', 'Entradas', 'Salidas', 'Disponible']];
    for (const d of data ?? []) filas.push([d.nombre, d.activo ? 'Sí' : 'No', Number(d.saldo_inicial), Number(d.entradas), Number(d.salidas), Number(d.disponible)]);
    return excel(`saldos-${hoy}.xlsx`, 'Saldos', filas, [2, 3, 4, 5]);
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
  const filas: Celda[][] = [
    ['N.º', 'Fecha', 'Departamento', 'Tipo', 'Categoría', 'Caja o banco', 'Descripción', 'Entrada', 'Salida', 'Sobregiro autorizado por', 'Estado'],
  ];
  for (const m of data ?? []) {
    const dep = m.departamentos as unknown as { nombre: string } | null;
    const cat = m.categorias as unknown as { nombre: string } | null;
    const cta = m.cuentas as unknown as { nombre: string } | null;
    filas.push([
      m.id, m.fecha, dep?.nombre ?? '', NOMBRE_TIPO[m.tipo] ?? m.tipo, cat?.nombre ?? '', cta?.nombre ?? '', m.descripcion,
      m.naturaleza === 'entrada' ? Number(m.monto) : '', m.naturaleza === 'salida' ? Number(m.monto) : '',
      m.sobregiro_autorizado_por,
      m.anulado_por ? `Anulado (${m.motivo_anulacion})` : m.reverso_de ? `Reverso del N.º ${m.reverso_de}` : 'Vigente',
    ]);
  }
  return excel(`movimientos-${hoy}.xlsx`, 'Movimientos', filas, [7, 8]);
}
