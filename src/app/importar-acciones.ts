'use server';

import { revalidatePath } from 'next/cache';
import { exigirRol, mensajeError } from '@/lib/sesion';
import { leerArchivo, leerFecha, leerMonto, normalizar, textoCelda, TIPOS_IMPORTAR } from '@/lib/importar';

export type FilaRevisada = {
  fila: number;
  departamento: string;
  tipo: string;
  fecha: string;
  monto: number | null;
  descripcion: string;
  cuenta: string;
  categoria: string;
  error: string | null;
};

export type Revision = {
  ok: boolean;
  mensaje: string;
  filas?: FilaRevisada[];
  datos?: string;
  guardado?: boolean;
} | null;

const NATURALEZA_ENTRADA = ['saldo_inicial', 'ingreso', 'ajuste_entrada'];

export async function revisarArchivo(_p: Revision, d: FormData): Promise<Revision> {
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero', 'lider', 'auditor');
  const archivo = d.get('archivo');
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, mensaje: 'Elija el archivo de Excel.' };
  if (archivo.size > 5 * 1024 * 1024) return { ok: false, mensaje: 'El archivo es muy grande (máximo 5 MB).' };

  let celdas;
  try {
    celdas = await leerArchivo(archivo);
  } catch (e) {
    return { ok: false, mensaje: e instanceof Error ? e.message : 'No se pudo leer el archivo.' };
  }

  const [{ data: deps }, { data: cuentas }, { data: cats }] = await Promise.all([
    supabase.from('v_saldos').select('departamento_id, nombre').eq('activo', true).eq('eliminado', false),
    supabase.from('cuentas').select('id, nombre, tipo').eq('activo', true),
    supabase.from('categorias').select('id, nombre, tipo').eq('activo', true),
  ]);
  const mapaDep = new Map((deps ?? []).map((x) => [normalizar(x.nombre), { id: x.departamento_id as number, nombre: x.nombre as string }]));
  const mapaCuenta = new Map((cuentas ?? []).map((x) => [normalizar(x.nombre), { id: x.id as number, nombre: x.nombre as string }]));
  // Atajos: "caja"/"efectivo" o "banco" cuando solo hay una cuenta de ese tipo.
  for (const [atajo, tipo] of [['caja', 'efectivo'], ['efectivo', 'efectivo'], ['banco', 'banco']] as const) {
    const de = (cuentas ?? []).filter((c) => c.tipo === tipo);
    if (de.length === 1 && !mapaCuenta.has(atajo)) mapaCuenta.set(atajo, { id: de[0].id, nombre: de[0].nombre });
  }

  const filas: FilaRevisada[] = [];
  const datos: Record<string, unknown>[] = [];
  // La fila 1 son los títulos.
  for (let i = 1; i < celdas.length; i++) {
    const c = celdas[i] ?? [];
    const monto = leerMonto(c[3]);
    const textos = c.map((v) => textoCelda(v));
    // Las filas sin monto (por ejemplo, las de la plantilla que no se llenaron) no se suben.
    if (!(textos[3] ?? '').trim()) continue;

    const errores: string[] = [];
    const dep = mapaDep.get(normalizar(textos[0] ?? ''));
    if (!dep) errores.push(textos[0] ? `no existe el departamento "${textos[0]}" o no tiene permiso` : 'falta el departamento');
    const tipo = TIPOS_IMPORTAR[normalizar(textos[1] ?? '')];
    if (!tipo) errores.push(textos[1] ? `tipo "${textos[1]}" no válido` : 'falta el tipo');
    const fecha = leerFecha(c[2]);
    if (!fecha) errores.push('fecha no válida (use día/mes/año)');
    if (monto === null || !(monto > 0)) errores.push('monto no válido');
    const descripcion = (textos[4] ?? '').trim();
    if (!descripcion) errores.push('falta la descripción');
    const cuenta = mapaCuenta.get(normalizar(textos[5] ?? ''));
    if (!cuenta) errores.push(textos[5] ? `no existe la cuenta "${textos[5]}"` : 'falta caja o banco');
    let categoriaId: number | null = null;
    if (textos[6]) {
      const tipoCat = tipo && NATURALEZA_ENTRADA.includes(tipo) ? 'ingreso' : 'gasto';
      const cat = (cats ?? []).find((x) => normalizar(x.nombre) === normalizar(textos[6]) && x.tipo === tipoCat);
      if (!cat) errores.push(`la categoría "${textos[6]}" no existe para ese tipo`);
      else categoriaId = cat.id;
    }

    filas.push({
      fila: i + 1,
      departamento: dep?.nombre ?? textos[0] ?? '',
      tipo: textos[1] ?? '',
      fecha: fecha ?? textos[2] ?? '',
      monto,
      descripcion,
      cuenta: cuenta?.nombre ?? textos[5] ?? '',
      categoria: textos[6] ?? '',
      error: errores.length ? errores.join('; ') : null,
    });
    if (!errores.length) {
      datos.push({
        fila: i + 1,
        departamento_id: dep!.id,
        tipo,
        monto,
        fecha,
        descripcion,
        cuenta_id: cuenta!.id,
        categoria_id: categoriaId,
        autoriza: (textos[7] ?? '').trim() || null,
      });
    }
  }

  if (filas.length === 0) return { ok: false, mensaje: 'El archivo no tiene filas con monto para subir.' };
  if (filas.length > 500) return { ok: false, mensaje: 'Máximo 500 filas por archivo. Divídalo en varios.' };
  const conError = filas.filter((f) => f.error).length;
  if (conError) {
    return {
      ok: false,
      mensaje: `Hay ${conError} ${conError === 1 ? 'fila' : 'filas'} con errores. Corríjalas en el Excel y vuelva a subirlo. No se ha guardado nada.`,
      filas,
    };
  }
  return { ok: true, mensaje: `Todo se ve bien: ${filas.length} ${filas.length === 1 ? 'movimiento' : 'movimientos'}. Revise y pulse Guardar.`, filas, datos: JSON.stringify(datos) };
}

export async function guardarImportacion(_p: Revision, d: FormData): Promise<Revision> {
  const { supabase } = await exigirRol('admin', 'pastor', 'tesorero', 'lider', 'auditor');
  let filas: unknown;
  try {
    filas = JSON.parse(String(d.get('datos') ?? '[]'));
  } catch {
    return { ok: false, mensaje: 'Los datos no son válidos. Vuelva a subir el archivo.' };
  }
  const { data, error } = await supabase.rpc('importar_movimientos', { p_filas: filas });
  if (error) {
    return { ok: false, mensaje: `No se guardó nada. ${mensajeError(error)}. Corrija esa fila en el Excel y vuelva a subirlo.` };
  }
  revalidatePath('/', 'layout');
  return { ok: true, guardado: true, mensaje: `¡Listo! Se registraron ${data} movimientos.` };
}
