'use server';

import { IMPUESTOS_ACTIVO } from '@/lib/funciones';
import { revalidatePath } from 'next/cache';
import { exigirRol, mensajeError, obtenerSesion } from '@/lib/sesion';

export type Resultado = { ok: boolean; mensaje: string; id?: number } | null;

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

  const cuenta = Number(texto(d, 'cuenta'));
  if (!cuenta) return { ok: false, mensaje: 'Elija la cuenta: de dónde sale o a dónde entra el dinero (caja o banco).' };
  const { data: id, error } = await supabase.rpc('registrar_movimiento_cuenta', {
    p_cuenta_id: cuenta,
    p_departamento_id: departamento,
    p_tipo: tipo,
    p_monto: valor,
    p_fecha: fecha,
    p_descripcion: descripcion,
    p_categoria_id: Number(texto(d, 'categoria')) || null,
    p_sobregiro_autorizado_por: texto(d, 'autoriza') || null,
    p_beneficiario: texto(d, 'beneficiario') || null,
    p_tercero_documento: tipo === 'gasto' || tipo === 'ajuste_salida' ? texto(d, 'tercero_documento') || null : null,
    p_retencion: IMPUESTOS_ACTIVO && tipo === 'gasto' ? texto(d, 'retencion') || null : null,
    p_declarante: tipo === 'gasto' && texto(d, 'retencion') && texto(d, 'declarante')
      ? texto(d, 'declarante') === 'si'
      : null,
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
  return { ok: true, mensaje: 'Movimiento registrado.', id: Number(id) };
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
  const { supabase } = await exigirRol('pastor', 'admin');
  const [anio, mes] = texto(d, 'periodo').split('-').map(Number);
  const { error } = await supabase.rpc('reabrir_mes', { p_anio: anio, p_mes: mes, p_motivo: texto(d, 'motivo') });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: 'Mes reabierto.' };
}

export async function eliminarCierre(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin');
  const [anio, mes] = texto(d, 'periodo').split('-').map(Number);
  const { error } = await supabase.rpc('eliminar_cierre', { p_anio: anio, p_mes: mes, p_motivo: texto(d, 'motivo') });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: 'Cierre eliminado. El mes quedó abierto otra vez.' };
}

export async function renombrarCuenta(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'tesorero');
  const nombre = texto(d, 'nombre');
  if (!nombre) return { ok: false, mensaje: 'Escriba el nombre.' };
  const { error } = await supabase
    .from('cuentas')
    .update({ nombre, detalle: texto(d, 'detalle') || null })
    .eq('id', Number(texto(d, 'id')));
  if (error) return { ok: false, mensaje: error.code === '23505' ? 'Ya existe una cuenta con ese nombre.' : mensajeError(error) };
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: 'Nombre guardado.' };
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

// ---------- Caja y banco ----------
export async function crearCuenta(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'tesorero');
  const nombre = texto(d, 'nombre');
  const tipo = texto(d, 'tipo');
  if (!nombre) return { ok: false, mensaje: 'Escriba el nombre de la cuenta.' };
  const { error } = await supabase.from('cuentas').insert({ nombre, tipo, detalle: texto(d, 'detalle') || null });
  if (error) return { ok: false, mensaje: error.code === '23505' ? 'Ya existe una cuenta con ese nombre.' : mensajeError(error) };
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: 'Cuenta creada.' };
}

export async function cambiarEstadoCuenta(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'tesorero');
  const { error } = await supabase
    .from('cuentas')
    .update({ activo: texto(d, 'activo') === 'si' })
    .eq('id', Number(texto(d, 'id')));
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: 'Listo.' };
}

export async function trasladarEntreCuentas(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'tesorero');
  const origen = Number(texto(d, 'origen'));
  const destino = Number(texto(d, 'destino'));
  const valor = monto(d);
  if (!origen || !destino || !valor || !texto(d, 'fecha') || !texto(d, 'descripcion')) {
    return { ok: false, mensaje: 'Complete las dos cuentas, monto, fecha y descripción.' };
  }
  if (origen === destino) return { ok: false, mensaje: 'Las dos cuentas deben ser distintas.' };
  const { error } = await supabase.rpc('registrar_traslado_cuenta', {
    p_origen: origen,
    p_destino: destino,
    p_monto: valor,
    p_fecha: texto(d, 'fecha'),
    p_descripcion: texto(d, 'descripcion'),
  });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: 'Traslado entre cuentas registrado.' };
}

export async function eliminarTrasladoCuenta(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin');
  const { error } = await supabase.rpc('anular_traslado_cuenta', {
    p_id: Number(texto(d, 'id')),
    p_motivo: texto(d, 'motivo'),
  });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: 'Traslado eliminado.' };
}

export async function conciliarCuenta(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'tesorero');
  const cuenta = Number(texto(d, 'cuenta'));
  const fecha = texto(d, 'fecha');
  const bruto = texto(d, 'saldo').replace(/[^\d,-]/g, '').replace(',', '.');
  const saldo = Number(bruto);
  if (!cuenta || !fecha || bruto === '' || Number.isNaN(saldo)) {
    return { ok: false, mensaje: 'Complete la cuenta, la fecha y el saldo del extracto.' };
  }
  const { data: id, error } = await supabase.rpc('conciliar_cuenta', {
    p_cuenta: cuenta,
    p_fecha: fecha,
    p_saldo_extracto: saldo,
    p_nota: texto(d, 'nota') || null,
  });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  const { data: c } = await supabase.from('conciliaciones').select('diferencia').eq('id', id).maybeSingle();
  revalidatePath('/', 'layout');
  const dif = Number(c?.diferencia ?? 0);
  return {
    ok: true,
    mensaje:
      dif === 0
        ? '¡Cuadra! El saldo de la app es igual al del extracto.'
        : `Quedó guardada. Hay una diferencia de ${dif.toLocaleString('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })}: revise qué falta registrar.`,
  };
}

// ---------- Ofrendas y diezmos por culto ----------
function pesos(d: FormData, k: string) {
  return Number(texto(d, k).replace(/[^\d,]/g, '').replace(',', '.')) || 0;
}

export async function registrarRecaudo(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero', 'lider', 'auditor');
  const culto = texto(d, 'culto') === 'Otro' ? texto(d, 'culto_otro') : texto(d, 'culto');
  const efectivo = pesos(d, 'efectivo');
  const transferencias = pesos(d, 'transferencias');
  if (!culto) return { ok: false, mensaje: 'Escriba el nombre del culto o servicio.' };
  if (efectivo + transferencias <= 0) return { ok: false, mensaje: 'Escriba cuánto se recogió en efectivo o en transferencias.' };
  const esDiezmo = texto(d, 'clase') === 'Diezmos';
  if (esDiezmo && !texto(d, 'aportante')) return { ok: false, mensaje: 'Escriba el nombre de quien da el diezmo.' };
  if (esDiezmo && !texto(d, 'documento')) return { ok: false, mensaje: 'Escriba la cédula de quien da el diezmo.' };
  if (!esDiezmo && !texto(d, 'contado1')) return { ok: false, mensaje: 'Escriba quién contó el dinero.' };
  const { data: id, error } = await supabase.rpc('registrar_recaudo', {
    p_departamento_id: Number(texto(d, 'departamento')),
    p_fecha: texto(d, 'fecha'),
    p_culto: culto,
    p_clase: texto(d, 'clase'),
    p_efectivo: efectivo,
    p_cuenta_efectivo: Number(texto(d, 'cuenta_efectivo')) || null,
    p_transferencias: transferencias,
    p_cuenta_transferencias: Number(texto(d, 'cuenta_transferencias')) || null,
    p_contado_por_1: esDiezmo ? null : texto(d, 'contado1'),
    p_contado_por_2: esDiezmo ? null : texto(d, 'contado2') || null,
    p_nota: texto(d, 'nota') || null,
    p_aportante: esDiezmo ? texto(d, 'aportante') : null,
    p_documento: esDiezmo ? texto(d, 'documento') : null,
  });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: esDiezmo ? 'Diezmo registrado. Ya suma en el saldo.' : 'Ofrenda registrada. Ya suma en el saldo.', id: Number(id) };
}

// ---------- Ajustes de alertas ----------
export async function guardarAjustes(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'tesorero');
  for (const clave of ['alerta_saldo_bajo', 'alerta_gasto_alto']) {
    const valor = pesos(d, clave);
    const { error } = await supabase.from('ajustes').update({ valor }).eq('clave', clave);
    if (error) return { ok: false, mensaje: mensajeError(error) };
  }
  revalidatePath('/', 'layout');
  return { ok: true, mensaje: 'Alertas guardadas.' };
}

// ---------- Diezmantes (personas que dan diezmo) ----------
function datosDiezmante(d: FormData) {
  return {
    nombre: texto(d, 'nombre'),
    documento: texto(d, 'documento').replace(/[^0-9A-Za-z]/g, ''),
    telefono: texto(d, 'telefono') || null,
    correo: texto(d, 'correo') || null,
    direccion: texto(d, 'direccion') || null,
    nota: texto(d, 'nota') || null,
  };
}

export async function guardarDiezmante(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero');
  const datos = datosDiezmante(d);
  if (!datos.nombre) return { ok: false, mensaje: 'Escriba el nombre.' };
  if (!datos.documento) return { ok: false, mensaje: 'Escriba la cédula.' };
  const id = Number(texto(d, 'id')) || null;
  const { error } = id
    ? await supabase.from('diezmantes').update(datos).eq('id', id)
    : await supabase.from('diezmantes').insert(datos);
  if (error) {
    if (error.code === '23505') return { ok: false, mensaje: 'Ya hay una persona registrada con esa cédula.' };
    return { ok: false, mensaje: mensajeError(error) };
  }
  revalidatePath('/diezmantes');
  revalidatePath('/ofrendas');
  return { ok: true, mensaje: id ? 'Datos actualizados.' : 'Persona agregada.' };
}

export async function cambiarEstadoDiezmante(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero');
  const { error } = await supabase.from('diezmantes').update({ activo: texto(d, 'activo') === '1' }).eq('id', Number(texto(d, 'id')));
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/diezmantes');
  revalidatePath('/ofrendas');
  return { ok: true, mensaje: 'Listo.' };
}

// ---------- Datos legales de la iglesia (certificados) ----------
const CLAVES_IGLESIA = ['nombre_legal', 'nit', 'ciudad', 'resolucion', 'finalidad', 'contador_nombre', 'contador_cedula', 'contador_tp'] as const;

export async function guardarDatosIglesia(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'tesorero');
  for (const clave of CLAVES_IGLESIA) {
    const { error } = await supabase.from('datos_iglesia').update({ valor: texto(d, clave) }).eq('clave', clave);
    if (error) return { ok: false, mensaje: mensajeError(error) };
  }
  revalidatePath('/admin');
  return { ok: true, mensaje: 'Datos guardados. Ya salen en los certificados.' };
}

// ---------- Impuestos DIAN: terceros, retención, UVT ----------
export async function guardarTercero(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero');
  const datos = {
    nombre: texto(d, 'nombre'),
    tipo_documento: texto(d, 'tipo_documento') || 'CC',
    documento: texto(d, 'documento').replace(/[^0-9A-Za-z]/g, ''),
    declarante: texto(d, 'declarante') !== 'no',
    direccion: texto(d, 'direccion') || null,
    municipio: (texto(d, 'municipio') || '08001').replace(/\D/g, ''),
    telefono: texto(d, 'telefono') || null,
    correo: texto(d, 'correo') || null,
  };
  if (datos.nombre.length < 2) return { ok: false, mensaje: 'Escriba el nombre o la razón social.' };
  if (datos.documento.length < 3) return { ok: false, mensaje: 'Escriba el NIT o la cédula (sin el dígito de verificación).' };
  if (!/^[0-9]{5}$/.test(datos.municipio)) return { ok: false, mensaje: 'El código del municipio tiene 5 números (Barranquilla es 08001).' };
  const id = Number(texto(d, 'id')) || null;
  const { error } = id
    ? await supabase.from('terceros').update(datos).eq('id', id)
    : await supabase.from('terceros').insert(datos);
  if (error) {
    if (error.code === '23505') return { ok: false, mensaje: 'Ya hay un proveedor con ese NIT o cédula.' };
    return { ok: false, mensaje: mensajeError(error) };
  }
  revalidatePath('/impuestos');
  revalidatePath('/movimientos/nuevo');
  return { ok: true, mensaje: id ? 'Proveedor actualizado.' : 'Proveedor agregado.' };
}

export async function guardarConceptoRetencion(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'tesorero');
  const num = (k: string) => Number(texto(d, k).replace(',', '.'));
  const datos = {
    base_uvt: num('base_uvt'),
    tarifa_declarante: num('tarifa_declarante'),
    tarifa_no_declarante: num('tarifa_no_declarante'),
    concepto_1001: texto(d, 'concepto_1001').replace(/\D/g, '') || '5016',
    activo: texto(d, 'activo') !== 'no',
  };
  if ([datos.base_uvt, datos.tarifa_declarante, datos.tarifa_no_declarante].some((n) => !Number.isFinite(n) || n < 0 || n > 1000)) {
    return { ok: false, mensaje: 'Revise la base y las tarifas.' };
  }
  const { error } = await supabase.from('conceptos_retencion').update(datos).eq('clave', texto(d, 'clave'));
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/impuestos');
  return { ok: true, mensaje: 'Concepto guardado.' };
}

export async function guardarAjustesDian(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'tesorero');
  for (const clave of ['uvt', 'exogena_cuantia_menor', 'exogena_concepto_1007']) {
    const valor = Number(texto(d, clave).replace(/\D/g, ''));
    if (clave === 'uvt' && !valor) return { ok: false, mensaje: 'Escriba el valor de la UVT.' };
    const { error } = await supabase.from('ajustes').update({ valor }).eq('clave', clave);
    if (error) return { ok: false, mensaje: mensajeError(error) };
  }
  revalidatePath('/impuestos');
  revalidatePath('/movimientos/nuevo');
  return { ok: true, mensaje: 'Guardado.' };
}

// ---------- Arqueo de caja ----------

export async function registrarArqueo(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero');
  const detalle: Record<string, number> = {};
  for (const den of [100000, 50000, 20000, 10000, 5000, 2000, 1000, 500, 200, 100, 50]) {
    for (const tipo of ['b', 'm']) {
      const n = Number(texto(d, `${tipo}${den}`).replace(/\D/g, '')) || 0;
      if (n) detalle[String(den)] = (detalle[String(den)] ?? 0) + n;
    }
  }
  if (Object.keys(detalle).length === 0) return { ok: false, mensaje: 'Escriba cuántos billetes o monedas hay.' };
  const { data: id, error } = await supabase.rpc('registrar_arqueo', {
    p_cuenta: Number(texto(d, 'cuenta')),
    p_detalle: detalle,
    p_nota: texto(d, 'nota') || null,
  });
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/arqueo');
  return { ok: true, mensaje: 'Arqueo guardado.', id: Number(id) };
}

// ---------- Campañas con meta ----------
export async function guardarCampana(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero');
  const datos = {
    nombre: texto(d, 'nombre'),
    meta: pesos(d, 'meta'),
    departamento_id: Number(texto(d, 'departamento')),
    desde: texto(d, 'desde'),
    hasta: texto(d, 'hasta') || null,
    descripcion: texto(d, 'descripcion') || null,
  };
  if (datos.nombre.length < 2 || !datos.meta || !datos.departamento_id || !datos.desde) {
    return { ok: false, mensaje: 'Complete nombre, meta, departamento y fecha de inicio.' };
  }
  const id = Number(texto(d, 'id')) || null;
  const { error } = id ? await supabase.from('campanas').update(datos).eq('id', id) : await supabase.from('campanas').insert(datos);
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/campanas');
  revalidatePath('/panel');
  return { ok: true, mensaje: id ? 'Campaña actualizada.' : 'Campaña creada.' };
}

export async function cambiarEstadoCampana(_p: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero');
  const { error } = await supabase.from('campanas').update({ activo: texto(d, 'activo') === '1' }).eq('id', Number(texto(d, 'id')));
  if (error) return { ok: false, mensaje: mensajeError(error) };
  revalidatePath('/campanas');
  revalidatePath('/panel');
  return { ok: true, mensaje: 'Listo.' };
}
