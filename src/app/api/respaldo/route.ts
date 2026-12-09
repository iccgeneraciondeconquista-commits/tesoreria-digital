import { NextResponse } from 'next/server';
import { crearCliente } from '@/lib/supabase/server';
import { generarRespaldo, nombreRespaldo } from '@/lib/respaldo';

export const runtime = 'nodejs';

// Copia de seguridad completa (solo administrador): todas las tablas en un archivo JSON.
export async function GET() {
  const supabase = await crearCliente();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse('No autorizado', { status: 401 });
  const { data: yo } = await supabase.from('perfiles').select('rol').eq('id', user.id).maybeSingle();
  if (yo?.rol !== 'admin') return new NextResponse('Solo el administrador', { status: 403 });
  try {
    const cuerpo = await generarRespaldo(supabase);
    return new NextResponse(cuerpo, {
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="${nombreRespaldo()}"`,
      },
    });
  } catch (e) {
    return new NextResponse(e instanceof Error ? e.message : 'Error', { status: 500 });
  }
}
