import { IMPUESTOS_ACTIVO } from '@/lib/funciones';
import { NextResponse, type NextRequest } from 'next/server';
import ExcelJS from 'exceljs';
import { crearCliente } from '@/lib/supabase/server';

export const runtime = 'nodejs';

// Códigos DIAN de tipo de documento.
const TIPO_DOC: Record<string, number> = { CC: 13, TI: 12, CE: 22, NIT: 31, PA: 41, PPT: 48 };

// Separa un nombre de persona en nombres y apellidos (aproximado: el contador debe revisarlo).
function partirNombre(nombre: string) {
  const p = nombre.trim().split(/\s+/);
  if (p.length >= 4) return { n1: p[0], n2: p.slice(1, p.length - 2).join(' '), a1: p[p.length - 2], a2: p[p.length - 1] };
  if (p.length === 3) return { n1: p[0], n2: '', a1: p[1], a2: p[2] };
  if (p.length === 2) return { n1: p[0], n2: '', a1: p[1], a2: '' };
  return { n1: p[0] ?? '', n2: '', a1: '', a2: '' };
}

type Gasto = {
  monto: number;
  retencion_valor: number;
  retencion_concepto: string | null;
  beneficiario: string | null;
  terceros: { id: number; nombre: string; tipo_documento: string; documento: string; dv: number | null; direccion: string | null; municipio: string } | null;
};

function hoja(libro: ExcelJS.Workbook, nombre: string, filas: (string | number | null)[][], dinero: number[]) {
  const h = libro.addWorksheet(nombre, { views: [{ state: 'frozen', ySplit: 1 }] });
  for (const f of filas) h.addRow(f.map((v) => (v === null || v === undefined ? '' : v)));
  const cab = h.getRow(1);
  cab.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cab.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF14384D' } };
  cab.alignment = { vertical: 'middle', wrapText: true };
  cab.height = 32;
  h.columns.forEach((col, i) => {
    let ancho = 8;
    col.eachCell?.({ includeEmpty: false }, (c) => {
      ancho = Math.max(ancho, Math.min(40, String(c.value ?? '').length + 2));
    });
    col.width = ancho;
    if (dinero.includes(i)) col.numFmt = '#,##0';
  });
  return h;
}

// Borrador de información exógena (formatos 1001 y 1007) para que el contador lo revise y lo cargue en el prevalidador.
export async function GET(req: NextRequest) {
  if (!IMPUESTOS_ACTIVO) return new Response('No disponible por ahora.', { status: 404 });
  const supabase = await crearCliente();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse('No autorizado', { status: 401 });
  const { data: yo } = await supabase.from('perfiles').select('rol').eq('id', user.id).maybeSingle();
  if (!yo || !['admin', 'pastor', 'tesorero', 'auditor'].includes(yo.rol)) return new NextResponse('No autorizado', { status: 403 });
  const anio = Number(req.nextUrl.searchParams.get('anio'));
  if (!anio || anio < 2020 || anio > 2100) return new NextResponse('Año no válido', { status: 400 });
  const ini = `${anio}-01-01`;
  const fin = `${anio}-12-31`;

  const gastos: Gasto[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data } = await supabase
      .from('movimientos')
      .select('monto, retencion_valor, retencion_concepto, beneficiario, terceros(id, nombre, tipo_documento, documento, dv, direccion, municipio)')
      .in('tipo', ['gasto', 'ajuste_salida'])
      .is('anulado_por', null)
      .gte('fecha', ini)
      .lte('fecha', fin)
      .order('id')
      .range(desde, desde + 999)
      .returns<Gasto[]>();
    gastos.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  const [{ data: conceptos }, { data: ajustes }, { data: diezmos }, { data: personas }, { data: ingresos }, { data: datos }] = await Promise.all([
    supabase.from('conceptos_retencion').select('clave, concepto_1001'),
    supabase.from('ajustes').select('clave, valor').in('clave', ['exogena_cuantia_menor', 'exogena_concepto_1007']),
    supabase.from('v_recaudos').select('aportante, aportante_documento, efectivo, transferencias').eq('clase', 'Diezmos').gte('fecha', ini).lte('fecha', fin).limit(50000),
    supabase.from('diezmantes').select('nombre, documento, direccion').limit(10000),
    supabase.from('movimientos').select('monto').eq('tipo', 'ingreso').is('anulado_por', null).gte('fecha', ini).lte('fecha', fin).limit(50000),
    supabase.from('datos_iglesia').select('clave, valor'),
  ]);
  const aj = new Map((ajustes ?? []).map((a) => [a.clave as string, Number(a.valor)]));
  const cuantia = aj.get('exogena_cuantia_menor') ?? 0;
  const concepto1007 = String(aj.get('exogena_concepto_1007') ?? 4001);
  const cod1001 = new Map((conceptos ?? []).map((c) => [c.clave as string, c.concepto_1001 as string]));
  const iglesia = new Map((datos ?? []).map((d) => [d.clave as string, d.valor as string]));

  // ---- 1001: pagos por tercero y concepto ----
  type Pago = { t: NonNullable<Gasto['terceros']>; concepto: string; pago: number; ret: number };
  const pagos = new Map<string, Pago>();
  const sinNit = new Map<string, { nombre: string; total: number; veces: number }>();
  for (const g of gastos) {
    if (!g.terceros) {
      const n = (g.beneficiario ?? '(sin nombre)').trim();
      const s = sinNit.get(n.toLowerCase()) ?? { nombre: n, total: 0, veces: 0 };
      s.total += Number(g.monto);
      s.veces += 1;
      sinNit.set(n.toLowerCase(), s);
      continue;
    }
    const concepto = (g.retencion_concepto && cod1001.get(g.retencion_concepto)) || '5016';
    const k = `${g.terceros.id}|${concepto}`;
    const p = pagos.get(k) ?? { t: g.terceros, concepto, pago: 0, ret: 0 };
    p.pago += Number(g.monto);
    p.ret += Number(g.retencion_valor);
    pagos.set(k, p);
  }
  const f1001: (string | number | null)[][] = [[
    'Concepto', 'Tipo de documento', 'Número identificación', 'DV', 'Primer apellido', 'Segundo apellido', 'Primer nombre', 'Otros nombres',
    'Razón social', 'Dirección', 'Código dpto.', 'Código mcp.', 'País', 'Pago o abono en cuenta deducible', 'Pago o abono en cuenta no deducible',
    'IVA mayor valor del costo deducible', 'IVA mayor valor del costo no deducible', 'Retención en la fuente practicada renta',
    'Retención en la fuente asumida renta', 'Retención IVA régimen común', 'Retención IVA no domiciliados',
  ]];
  const menores1001 = new Map<string, { pago: number; ret: number }>();
  for (const p of [...pagos.values()].sort((a, b) => a.concepto.localeCompare(b.concepto) || b.pago - a.pago)) {
    if (cuantia && p.pago < cuantia && !p.ret) {
      const m = menores1001.get(p.concepto) ?? { pago: 0, ret: 0 };
      m.pago += p.pago;
      menores1001.set(p.concepto, m);
      continue;
    }
    const empresa = p.t.tipo_documento === 'NIT';
    const n = empresa ? null : partirNombre(p.t.nombre);
    f1001.push([
      p.concepto, TIPO_DOC[p.t.tipo_documento] ?? 13, p.t.documento, empresa ? p.t.dv : null,
      n?.a1 ?? null, n?.a2 ?? null, n?.n1 ?? null, n?.n2 ?? null, empresa ? p.t.nombre : null,
      p.t.direccion, p.t.municipio.slice(0, 2), p.t.municipio.slice(2), 169, p.pago, 0, 0, 0, p.ret, 0, 0, 0,
    ]);
  }
  for (const [concepto, m] of menores1001) {
    f1001.push([concepto, 43, '222222222', null, null, null, null, null, 'CUANTÍAS MENORES', null, null, null, 169, m.pago, 0, 0, 0, m.ret, 0, 0, 0]);
  }

  // ---- 1007: ingresos recibidos por persona (diezmos con cédula) y el resto como cuantías menores ----
  const porPersona = new Map<string, { nombre: string; valor: number }>();
  let totalDiezmos = 0;
  for (const r of diezmos ?? []) {
    const v = Number(r.efectivo) + Number(r.transferencias);
    totalDiezmos += v;
    if (!r.aportante_documento) continue;
    const p = porPersona.get(r.aportante_documento) ?? { nombre: r.aportante ?? '', valor: 0 };
    p.valor += v;
    porPersona.set(r.aportante_documento, p);
  }
  const nombres = new Map((personas ?? []).map((p) => [p.documento as string, p.nombre as string]));
  const totalIngresos = (ingresos ?? []).reduce((s, m) => s + Number(m.monto), 0);
  const f1007: (string | number | null)[][] = [[
    'Concepto', 'Tipo de documento', 'Número identificación', 'DV', 'Primer apellido', 'Segundo apellido', 'Primer nombre', 'Otros nombres',
    'Razón social', 'País de residencia', 'Ingresos brutos recibidos', 'Devoluciones, rebajas y descuentos',
  ]];
  let identificado = 0;
  for (const [doc, p] of [...porPersona.entries()].sort((a, b) => b[1].valor - a[1].valor)) {
    if (cuantia && p.valor < cuantia) {
      continue;
    }
    const n = partirNombre(nombres.get(doc) ?? p.nombre);
    f1007.push([concepto1007, 13, doc, null, n.a1, n.a2, n.n1, n.n2, null, 169, p.valor, 0]);
    identificado += p.valor;
  }
  const resto = Math.max(0, totalIngresos - identificado);
  if (resto > 0) f1007.push([concepto1007, 43, '222222222', null, null, null, null, null, 'CUANTÍAS MENORES (ofrendas y otros ingresos)', 169, resto, 0]);

  // ---- Revisar ----
  const revisar: (string | number | null)[][] = [['Qué revisar', 'Nombre', 'Veces', 'Valor']];
  for (const s of [...sinNit.values()].sort((a, b) => b.total - a.total)) revisar.push(['Gasto sin NIT ni cédula', s.nombre, s.veces, s.total]);
  const vistos = new Set<number>();
  for (const p of pagos.values()) {
    if (!p.t.direccion && !vistos.has(p.t.id)) {
      vistos.add(p.t.id);
      revisar.push(['Proveedor sin dirección', p.t.nombre, null, null]);
    }
  }

  const libro = new ExcelJS.Workbook();
  libro.creator = 'Tesorería La Ceiba';
  const leame = libro.addWorksheet('Léame');
  [
    `Información exógena ${anio} · borrador para el contador`,
    `${iglesia.get('nombre_legal') || 'La Ceiba, Iglesia Centro Cristiano'} · NIT ${iglesia.get('nit') || '(pendiente)'}`,
    '',
    'Hoja 1001: pagos a proveedores con NIT o cédula, por concepto, con la retención practicada.',
    'Hoja 1007: ingresos recibidos. Los diezmos van por persona (cédula); ofrendas y demás ingresos sin persona van como cuantías menores (222222222).',
    'Hoja Revisar: gastos sin NIT y proveedores sin dirección. Complételos en la app (Impuestos DIAN) y vuelva a descargar.',
    '',
    'Los nombres de personas se separan en nombres y apellidos de forma aproximada: revíselos.',
    'Los códigos de concepto, las cuantías menores y qué formatos presentar los define el contador según la resolución vigente de la DIAN.',
    `Total de ingresos del año en la app: ${totalIngresos.toLocaleString('es-CO')} · Diezmos: ${totalDiezmos.toLocaleString('es-CO')}`,
    `Generado el ${new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota' })}`,
  ].forEach((t, i) => {
    const c = leame.getCell(`A${i + 1}`);
    c.value = t;
    if (i === 0) c.font = { bold: true, size: 14, color: { argb: 'FF14384D' } };
  });
  leame.getColumn(1).width = 120;
  hoja(libro, '1001 Pagos', f1001, [13, 14, 15, 16, 17, 18, 19, 20]);
  hoja(libro, '1007 Ingresos', f1007, [10, 11]);
  hoja(libro, 'Revisar', revisar, [3]);

  const buf = await libro.xlsx.writeBuffer();
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="exogena-${anio}-borrador.xlsx"`,
    },
  });
}
