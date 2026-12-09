'use server';

import { revalidatePath } from 'next/cache';
import { exigirRol, mensajeError, obtenerSesion } from '@/lib/sesion';

export type Resultado = { ok: boolean; mensaje: string } | null;

function texto(d: FormData, k: string) {
  return String(d.get(k) ?? '').trim();
}

function monto(d: FormData) {
  return Number(texto(d, 'monto').replace(/[^\d,]/g, '').replace(',', '.'));
}

export async function registrarMovimiento(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase, perfil } = await exigirRol('admin', 'pastor', 'tesorero', 'lider', 'auditor');
  const tipo = texto(d, 'tipo');
  const departamento = Number(texto(d, 'departamento'));
  const fecha = texto(d, 'fecha');
  const descripcion = texto(d, 'descripcion');
  const valor = monto(d);
  if (!departamento || !fecha || !descripcion || !valor) {
    return { ok: false, mensaje: 'Complete departamento, fecha, monto y descripción.' };
  }

  if (tipo === 'traslado') {
    const destino = Number(texto(d, 'destino'));
    const { error } = await supabase.rpc('registrar_traslado', {
      p_origen: departamento,
      p_destino: destino,
      p_monto: valor,
      p_fecha: fecha,
      p_descripcion: descripcion,
    });
    if (error) return { ok: false, mensaje: mensajeError(error) };
    revalidatePath('/', 'layout');
    return { ok: true, mensaje: 'Traslado registrado.' };
  }

  const { data: id, error } = await supabase.rpc('registrar_movimiento', {
    p_departamento_id: departamento,
    p_tipo: tipo,
    p_monto: valor,
    p_fecha: fecha,
    p_descripcion: descripcion,
    p_categoria_id: Number(texto(d, 'categoria')) || null,
    p_sobregiro_autorizado_por: texto(d, 'autoriza') || null,
  });
  if (error) return { ok: false, mensaje: mensajeError(error) };

  const archivo = d.get('soporte');
  if (archivo instanceof File && archivo.size > 0) {
    const limpio = archivo.name.replace(/[^\w.\-]+/g, '_').slice(-80);
    const ruta = `${departamento}/${id}/${Date.now()}-${limpio}`;
    const subida = await supabase.storage.from('soportes').upload(ruta, archivo, { contentType: archivo.type });
    if (subida.error) {
      revalidatePath('/', 'layout');
      return { ok: false, mensaje: `El movimiento se registró, pero el soporte no se pudo subir: ${subida.error.message}` };
    }
    const { error: e2 } = await supabase
      .from('soportes')
      .insert({ movimiento_id: id, ruta, nombre_archivo: archivo.name, subido_por: perfil.id });
    if (e2) return { ok: false, mensaje: `El movimiento se registró, pero el soporte no quedó enlazado: ${e2.message}` };
  }
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: 'Movimiento registrado.' };
}

export async function anularMovimiento(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin');
  const { error } = await supabase.rpc('anular_movimiento', {
    p_id: Number(texto(d, 'id')),
    p_motivo: texto(d, 'motivo'),
  });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: 'Movimiento eliminado. Ya no suma ni resta en el saldo.' };
}

export async function cerrarMes(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('tesorero', 'admin');
  const [anio, mes] = texto(d, 'periodo').split('-').map(Number);
  const { error } = await supabase.rpc('cerrar_mes', { p_anio: anio, p_mes: mes });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: 'Mes cerrado.' };
}

export async function reabrirMes(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('pastor');
  const [anio, mes] = texto(d, 'periodo').split('-').map(Number);
  const { error } = await supabase.rpc('reabrir_mes', { p_anio: anio, p_mes: mes, p_motivo: texto(d, 'motivo') });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: 'Mes reabierto.' };
}

export async function cambiarClave(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await obtenerSesion({ permitirClaveTemporal: true });
  const clave = String(d.get('clave') ?? '');
  if (clave.length < 8) return { ok: false, mensaje: 'La contraseña debe tener al menos 8 caracteres.' };
  if (clave !== String(d.get('clave2') ?? '')) return { ok: false, mensaje: 'Las dos contraseñas no coinciden.' };
  const { error } = await supabase.auth.updateUser({ password: clave });
  if (error) {
    return {
      ok: false,
      mensaje: error.message.includes('different') ? 'La nueva contraseña debe ser distinta de la anterior.' : mensajeError(error),
    };
  }
  await supabase.rpc('clave_cambiada');
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: 'Contraseña guardada. Ya puede usar la aplicación normalmente.' };
}
