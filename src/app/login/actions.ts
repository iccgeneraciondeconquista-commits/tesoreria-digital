'use server';

import { redirect } from 'next/navigation';
import { crearCliente } from '@/lib/supabase/server';

export async function iniciarSesion(_previo: string | null, datos: FormData): Promise<string | null> {
  const supabase = await crearCliente();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(datos.get('email') ?? '').trim(),
    password: String(datos.get('password') ?? ''),
  });
  if (error) return 'Correo o contraseña incorrectos.';
  redirect('/');
}

export async function cerrarSesion() {
  const supabase = await crearCliente();
  await supabase.auth.signOut();
  redirect('/login');
}
