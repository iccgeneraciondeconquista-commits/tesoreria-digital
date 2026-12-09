'use server';

import { revalidatePath } from 'next/cache';
import { exigirRol, mensajeError } from '@/lib/sesion';
import type { Resultado } from '@/app/acciones';
import type { Rol } from '@/lib/tipos';

const t = (d: FormData, k: string) => String(d.get(k) ?? '').trim();
const ROLES: Rol[] = ['admin', 'pastor', 'tesorero', 'lider', 'auditor'];

export async function crearDepartamento(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'tesorero');
  const nombre = t(d, 'nombre');
  if (!nombre) return { ok: false, mensaje: 'Escriba el nombre.' };
  const { error } = await supabase.from('departamentos').insert({ nombre, codigo: t(d, 'codigo') || null });
  if (error) return { ok: false, mensaje: error.code === '23505' ? 'Ya existe un departamento con ese nombre o código.' : mensajeError(error) };
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: `Departamento ${nombre} creado.` };
}

export async function cambiarEstadoDepartamento(d: FormData) {
  const { supabase } = await exigirRol('admin', 'tesorero');
  await supabase.from('departamentos').update({ activo: t(d, 'activo') === 'true' }).eq('id', Number(t(d, 'id')));
  revalidatePath('/', 'layout');
}

export async function guardarPresupuesto(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'tesorero');
  const monto = Number(t(d, 'monto').replace(/\D/g, ''));
  const fila = { departamento_id: Number(t(d, 'departamento')), anio: Number(t(d, 'anio')), monto };
  if (!fila.departamento_id || !fila.anio) return { ok: false, mensaje: 'Complete departamento y año.' };
  const { error } = await supabase.from('presupuestos').upsert(fila, { onConflict: 'departamento_id,anio' });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: 'Presupuesto guardado.' };
}

export async function crearUsuario(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin');
  const email = t(d, 'email').toLowerCase();
  const nombre = t(d, 'nombre');
  const clave = t(d, 'clave');
  const rol = t(d, 'rol') as Rol;
  if (!email || !nombre || clave.length < 8 || !ROLES.includes(rol)) {
    return { ok: false, mensaje: 'Complete nombre, correo, perfil y una contraseña de al menos 8 caracteres.' };
  }
  const dep = Number(t(d, 'departamento'));
  const { error } = await supabase.rpc('admin_crear_usuario', {
    p_email: email,
    p_clave: clave,
    p_nombre: nombre,
    p_rol: rol,
    p_departamento_id: dep || null,
  });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/admin');
  return { ok: true, mensaje: `Usuario ${email} creado. Entréguele su contraseña temporal en persona.` };
}

export async function eliminarUsuario(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin');
  const { error } = await supabase.rpc('admin_eliminar_usuario', { p_id: t(d, 'id') });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/admin');
  return { ok: true, mensaje: 'Usuario eliminado.' };
}

export async function actualizarUsuario(d: FormData) {
  const { supabase, perfil } = await exigirRol('admin');
  const id = t(d, 'id');
  const rol = t(d, 'rol') as Rol;
  const activo = t(d, 'activo') === 'true';
  if (id === perfil.id && (rol !== 'admin' || !activo)) return; // evitar quedarse sin administrador
  if (ROLES.includes(rol)) await supabase.from('perfiles').update({ rol, activo }).eq('id', id);
  revalidatePath('/admin');
}

export async function asignarDepartamento(d: FormData) {
  const { supabase } = await exigirRol('admin');
  const fila = { usuario_id: t(d, 'usuario'), departamento_id: Number(t(d, 'departamento')) };
  if (t(d, 'quitar') === 'si') {
    await supabase.from('usuario_departamento').delete().match(fila);
  } else if (fila.departamento_id) {
    await supabase.from('usuario_departamento').insert(fila);
  }
  revalidatePath('/admin');
}

export async function restablecerClave(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin');
  const { error } = await supabase.rpc('admin_restablecer_clave', { p_id: t(d, 'id'), p_clave: t(d, 'clave') });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/admin');
  return { ok: true, mensaje: 'Contraseña restablecida. Entréguela en persona; la persona deberá cambiarla al entrar.' };
}

export async function eliminarDepartamento(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin');
  const { data, error } = await supabase.rpc('admin_eliminar_departamento', { p_id: Number(t(d, 'id')) });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/', 'layout');
  return {
    ok: true,
    mensaje: data === 'borrado' ? 'Departamento eliminado.' : 'Departamento eliminado. Su historial queda solo en la auditoría.',
  };
}
