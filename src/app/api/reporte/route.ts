import { NextResponse, type NextRequest } from 'next/server';
import { crearCliente } from '@/lib/supabase/server';
import { generarInformeMensual } from '@/lib/informe-mensual';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const supabase = await crearCliente();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse('No autorizado', { status: 401 });
  const p = req.nextUrl.searchParams;
  const anio = Number(p.get('anio'));
  const mes = Number(p.get('mes'));
  if (!anio || !mes || mes < 1 || mes > 12) return new NextResponse('Mes no válido', { status: 400 });
  const depId = Number(p.get('departamento')) || null;
  const { data: yo } = await supabase.from('perfiles').select('nombre').eq('id', user.id).maybeSingle();
  const r = await generarInformeMensual(supabase, { anio, mes, depId, generadoPor: yo?.nombre ?? '', origen: req.nextUrl.origin });
  if (!r) return new NextResponse('No encontrado', { status: 404 });
  return new NextResponse(new Uint8Array(r.pdf), {
    headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${r.archivo}"` },
  });
}
