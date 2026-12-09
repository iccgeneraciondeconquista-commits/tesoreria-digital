export const SELECT_MOVIMIENTO =
  'id, departamento_id, tipo, naturaleza, monto, fecha, descripcion, sobregiro_autorizado_por, reverso_de, anulado_por, motivo_anulacion, creado_en, departamentos!inner(nombre, eliminado), categorias(nombre), cuentas(nombre), perfiles!movimientos_creado_por_fkey(nombre), soportes(id, ruta, nombre_archivo)';
