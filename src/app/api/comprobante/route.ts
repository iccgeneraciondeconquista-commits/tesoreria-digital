import { NextResponse, type NextRequest } from 'next/server';
import { renderToBuffer } from '@react-pdf/renderer';
import { crearCliente } from '@/lib/supabase/server';
import { NOMBRE_TIPO } from '@/lib/tipos';
import QRCode from 'qrcode';
import { Comprobante, type Verificacion } from '@/lib/comprobante-pdf';

export const runtime = 'nodejs';

type Fila = {
  id: number;
  tipo: string;
  naturaleza: 'entrada' | 'salida';
  monto: number;
  fecha: string;
  descripcion: string;
  anulado_por: number | null;
  motivo_anulacion: string | null;
  creado_en: string;
  beneficiario: string | null;
  retencion_valor: number;
  retencion_tarifa: number;
  conceptos_retencion: { nombre: string } | null;
  terceros: { nombre: string; documento: string; tipo_documento: string; dv: number | null } | null;
  departamentos: { nombre: string; eliminado: boolean } | null;
  categorias: { nombre: string } | null;
  cuentas: { nombre: string; tipo: string } | null;
  perfiles: { nombre: string } | null;
};

// Comprobante en PDF de un movimiento: recibo de caja (entradas) o comprobante de egreso (salidas).
export async function GET(req: NextRequest) {
  const supabase = await crearCliente();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse('No autorizado', { status: 401 });
  const id = Number(req.nextUrl.searchParams.get('id'));
  if (!id) return new NextResponse('Falta el movimiento', { status: 400 });

  // La seguridad de la base de datos solo devuelve movimientos que este usuario puede ver.
  const { data: m } = await supabase
    .from('movimientos')
    .select(
      'id, tipo, naturaleza, monto, fecha, descripcion, anulado_por, motivo_anulacion, creado_en, beneficiario, retencion_valor, retencion_tarifa, conceptos_retencion(nombre), terceros(nombre, documento, tipo_documento, dv), departamentos(nombre, eliminado), categorias(nombre), cuentas(nombre, tipo), perfiles!movimientos_creado_por_fkey(nombre)',
    )
    .eq('id', id)
    .maybeSingle<Fila>();
  if (!m || m.tipo === 'reverso' || m.departamentos?.eliminado) {
    return new NextResponse('No encontrado', { status: 404 });
  }

  // Si viene de una ofrenda de culto, el comprobante lleva los nombres de quienes contaron.
  const { data: rec } = await supabase
    .from('recaudos')
    .select('culto, clase, contado_por_1, contado_por_2, aportante, aportante_documento')
    .or(`mov_efectivo.eq.${m.id},mov_transferencias.eq.${m.id}`)
    .maybeSingle();

  let logo: Buffer | null = null;
  try {
    const res = await fetch(new URL('/logo-ceiba-completo.png', req.nextUrl.origin));
    if (res.ok) logo = Buffer.from(await res.arrayBuffer());
  } catch {
    logo = null;
  }

  const entrada = m.naturaleza === 'entrada';
  const numero = `${entrada ? 'RC' : 'CE'}-${String(m.id).padStart(6, '0')}`;
  const [a, mm, dd] = m.fecha.split('-');
  let verificacion: Verificacion | null = null;
  const { data: codigo } = await supabase.rpc('codigo_comprobante', { p_id: m.id });
  if (typeof codigo === 'string' && codigo) {
    const url = `${req.nextUrl.origin}/verificar?n=${numero}&c=${codigo}`;
    let qr: Buffer | null = null;
    try {
      qr = await QRCode.toBuffer(url, { margin: 1, width: 256, color: { dark: '#14384d', light: '#f1f6f8' } });
    } catch {
      qr = null;
    }
    verificacion = { codigo, url, qr };
  }
  const bogota = (d: Date) => d.toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'long', timeStyle: 'short' });
  const pdf = await renderToBuffer(
    Comprobante({
      logo,
      generadoEn: bogota(new Date()),
      verificacion,
      d: {
        numero,
        entrada,
        fecha: `${dd}/${mm}/${a}`,
        monto: Number(m.monto),
        departamento: m.departamentos?.nombre ?? '',
        concepto: m.descripcion,
        tipo: NOMBRE_TIPO[m.tipo] ?? m.tipo,
        tipoMov: m.tipo,
        tipoCuenta: m.cuentas?.tipo ?? null,
        tercero: rec?.aportante ?? m.terceros?.nombre ?? null,
        terceroDoc: rec?.aportante_documento
          ? (Number(rec.aportante_documento) ? Number(rec.aportante_documento).toLocaleString('es-CO') : rec.aportante_documento)
          : m.terceros
            ? `${m.terceros.tipo_documento} ${Number(m.terceros.documento) ? Number(m.terceros.documento).toLocaleString('es-CO') : m.terceros.documento}${m.terceros.dv !== null ? `-${m.terceros.dv}` : ''}`
            : null,
        retencion: Number(m.retencion_valor) ? { valor: Number(m.retencion_valor), tarifa: Number(m.retencion_tarifa), concepto: m.conceptos_retencion?.nombre ?? '' } : null,
        culto: rec?.culto ?? null,
        categoria: m.categorias?.nombre ?? null,
        cuenta: m.cuentas?.nombre ?? null,
        registro: m.perfiles?.nombre ?? '',
        registradoEn: bogota(new Date(m.creado_en)),
        eliminado: m.anulado_por ? m.motivo_anulacion ?? 'sin motivo' : null,
        beneficiario: m.beneficiario,
        contaron: rec ? [rec.contado_por_1, rec.contado_por_2].filter(Boolean) as string[] : null,
        diezmoDe: rec?.aportante ? `${rec.aportante}${rec.aportante_documento ? `, C.C. ${rec.aportante_documento}` : ''}` : null,
      },
    }),
  );
  return new NextResponse(new Uint8Array(pdf), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${numero}.pdf"` },
  });
}
