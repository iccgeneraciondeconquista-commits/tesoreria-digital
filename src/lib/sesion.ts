import { redirect } from 'next/navigation';
import { crearCliente } from '@/lib/supabase/server';
import type { Perfil, Rol } from '@/lib/tipos';

export async function obtenerSesion() {
  const supabase = await crearCliente();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');
  const { data: perfil } = await supabase
    .from('perfiles')
    .select('id, nombre, email, rol, activo')
    .eq('id', user.id)
    .single<Perfil>();
  if (!perfil || !perfil.activo) {
    await supabase.auth.signOut();
    redirect('/login?error=inactivo');
  }
  return { supabase, perfil };
}

export async function exigirRol(...roles: Rol[]) {
  const sesion = await obtenerSesion();
  if (!roles.includes(sesion.perfil.rol)) redirect('/');
  return sesion;
}

export function mensajeError(e: unknown): string {
  const texto = typeof e === 'object' && e && 'message' in e ? String((e as { message: string }).message) : String(e);
  return texto.replace(/^.*?ERROR:\s*/, '');
}
