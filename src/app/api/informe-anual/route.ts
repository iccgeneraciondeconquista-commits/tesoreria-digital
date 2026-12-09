import { NextResponse, type NextRequest } from 'next/server';
import { renderToBuffer } from '@react-pdf/renderer';
import { crearCliente } from '@/lib/supabase/server';
import { InformeAnual, type FilaDep, type Par } from '@/lib/informe-anual-pdf';

export const runtime = 'nodejs';

type Mov = {
  departamento_id: number;
  fecha: string;
  naturaleza: 'entrada' | 'salida';
  tipo: string;
  monto: number;
  beneficiario: string | null;
  categorias: { nombre: string } | null;
};

// Informe anual en PDF para la asamblea: resumen, gráfica por mes, departamentos,
// ofrendas por culto, gastos por categoría y principales proveedores.
export async function GET(req: NextRequest) {
  const supabase = await crearCliente();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse('No autorizado', { status: 401 });
  const anio = Number(req.nextUrl.searchParams.get('anio'));
  if (!anio || anio < 2020 || anio > 2100) return new NextResponse('Año no válido', { status: 400 });
  const depId = Number(req.nextUrl.searchParams.get('departamento')) || null;
  const ini = `${anio}-01-01`;
  const fin = `${anio}-12-31`;

  let qd = supabase.from('departamentos').select('id, nombre').eq('eliminado', false).order('nombre');
  if (depId) qd = qd.eq('id', depId);
  const { data: deps } = await qd;
  if (depId && !deps?.length) return new NextResponse('No encontrado', { status: 404 });

  // Movimientos hasta fin de año, por páginas (la base de datos entrega máximo 1000 por consulta).
  const movs: Mov[] = [];
  for (let desde = 0; ; desde += 1000) {
    let q = supabase
      .from('movimientos')
      .select('departamento_id, fecha, naturaleza, tipo, monto, beneficiario, categorias(nombre)')
      .lte('fecha', fin)
      .is('anulado_por', null)
      .neq('tipo', 'reverso')
      .order('id')
      .range(desde, desde + 999);
    if (depId) q = q.eq('departamento_id', depId);
    const { data } = await q.returns<Mov[]>();
    movs.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  let qr = supabase.from('v_recaudos').select('culto, clase, efectivo, transferencias').gte('fecha', ini).lte('fecha', fin);
  if (depId) qr = qr.eq('departamento_id', depId);
  const [{ data: recs }, { data: yo }] = await Promise.all([
    qr,
    supabase.from('perfiles').select('nombre').eq('id', user.id).maybeSingle(),
  ]);

  const filas = new Map<number, FilaDep>(
    (deps ?? []).map((d) => [d.id, { nombre: d.nombre, inicial: 0, entradas: 0, salidas: 0, final: 0 }]),
  );
  const meses = Array.from({ length: 12 }, () => ({ entradas: 0, salidas: 0 }));
  const cats = new Map<string, number>();
  const provs = new Map<string, { nombre: string; valor: number; veces: number }>();
  for (const m of movs) {
    const f = filas.get(m.departamento_id);
    if (!f) continue;
    const v = Number(m.monto);
    const entra = m.naturaleza === 'entrada';
    if (m.fecha < ini) {
      f.inicial += entra ? v : -v;
      continue;
    }
    const mes = Number(m.fecha.slice(5, 7)) - 1;
    if (entra) {
      // Los saldos iniciales cargados en el año cuentan como saldo inicial, no como entrada.
      if (m.tipo === 'saldo_inicial') f.inicial += v;
      else {
        f.entradas += v;
        meses[mes].entradas += v;
      }
    } else {
      f.salidas += v;
      meses[mes].salidas += v;
      const c = m.categorias?.nombre ?? 'Sin categoría';
      cats.set(c, (cats.get(c) ?? 0) + v);
      if (m.beneficiario) {
        const k = m.beneficiario.toLowerCase().trim();
        const p = provs.get(k) ?? { nombre: m.beneficiario, valor: 0, veces: 0 };
        p.valor += v;
        p.veces += 1;
        provs.set(k, p);
      }
    }
  }
  for (const f of filas.values()) f.final = f.inicial + f.entradas - f.salidas;

  const ofrendas = new Map<string, number>();
  const cultos = new Map<string, { valor: number; veces: number }>();
  for (const r of recs ?? []) {
    const v = Number(r.efectivo) + Number(r.transferencias);
    ofrendas.set(r.clase, (ofrendas.get(r.clase) ?? 0) + v);
    const c = cultos.get(r.culto) ?? { valor: 0, veces: 0 };
    c.valor += v;
    c.veces += 1;
    cultos.set(r.culto, c);
  }
  const top = (m: Map<string, number>, n: number): Par[] =>
    [...m.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([nombre, valor]) => ({ nombre, valor }));

  let logo: Buffer | null = null;
  try {
    const res = await fetch(new URL('/logo-ceiba-completo.png', req.nextUrl.origin));
    if (res.ok) logo = Buffer.from(await res.arrayBuffer());
  } catch {
    logo = null;
  }

  const alcance = depId ? (deps?.[0]?.nombre ?? '') : 'Todos los departamentos';
  const pdf = await renderToBuffer(
    InformeAnual({
      logo,
      anio,
      alcance,
      departamentos: [...filas.values()],
      meses,
      ofrendas: top(ofrendas, 5),
      cultos: [...cultos.entries()]
        .sort((a, b) => b[1].valor - a[1].valor)
        .slice(0, 8)
        .map(([nombre, c]) => ({ nombre, valor: c.valor, extra: `${c.veces} ${c.veces === 1 ? 'vez' : 'veces'}` })),
      categorias: top(cats, 8),
      proveedores: [...provs.values()]
        .sort((a, b) => b.valor - a.valor)
        .slice(0, 8)
        .map((p) => ({ nombre: p.nombre, valor: p.valor, extra: `${p.veces} ${p.veces === 1 ? 'pago' : 'pagos'}` })),
      generadoPor: yo?.nombre ?? '',
      generadoEn: new Date().toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'long', timeStyle: 'short' }),
    }),
  );
  const archivo = `informe-anual-${anio}-${alcance.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-')}.pdf`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${archivo}"` },
  });
}
