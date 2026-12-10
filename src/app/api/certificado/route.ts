import { NextResponse, type NextRequest } from 'next/server';
import { renderToBuffer } from '@react-pdf/renderer';
import { crearCliente } from '@/lib/supabase/server';
import { Certificado } from '@/lib/certificado-pdf';

export const runtime = 'nodejs';

// Certificado anual de donaciones (diezmos) de una persona, por su cédula.
export async function GET(req: NextRequest) {
  const supabase = await crearCliente();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse('No autorizado', { status: 401 });
  const doc = (req.nextUrl.searchParams.get('doc') ?? '').replace(/[^0-9A-Za-z]/g, '');
  const anio = Number(req.nextUrl.searchParams.get('anio'));
  if (!doc || !anio) return new NextResponse('Faltan datos', { status: 400 });

  // La seguridad de la base de datos solo deja ver la lista a Tesorería, pastor, auditor y administrador.
  const [{ data: persona }, { data: recs }] = await Promise.all([
    supabase.from('diezmantes').select('nombre, documento').eq('documento', doc).maybeSingle(),
    supabase
      .from('v_recaudos')
      .select('fecha, culto, efectivo, transferencias, aportante')
      .eq('clase', 'Diezmos')
      .eq('aportante_documento', doc)
      .gte('fecha', `${anio}-01-01`)
      .lte('fecha', `${anio}-12-31`)
      .order('fecha'),
  ]);
  if (!persona) return new NextResponse('No encontrado', { status: 404 });

  let logo: Buffer | null = null;
  try {
    const res = await fetch(new URL('/logo-ceiba-completo.png', req.nextUrl.origin));
    if (res.ok) logo = Buffer.from(await res.arrayBuffer());
  } catch {
    logo = null;
  }
  const ahora = new Date();
  const pdf = await renderToBuffer(
    Certificado({
      logo,
      nombre: persona.nombre,
      documento: Number(persona.documento) ? Number(persona.documento).toLocaleString('es-CO') : persona.documento,
      anio,
      aportes: (recs ?? []).map((r) => ({
        fecha: r.fecha.split('-').reverse().join('/'),
        culto: r.culto,
        valor: Number(r.efectivo) + Number(r.transferencias),
      })),
      ciudadFecha: `${ahora.toLocaleDateString('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric' })}`,
      generadoEn: ahora.toLocaleString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'long', timeStyle: 'short' }),
    }),
  );
  const archivo = `certificado-donaciones-${anio}-${doc}.pdf`;
  return new NextResponse(new Uint8Array(pdf), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${archivo}"` },
  });
}
