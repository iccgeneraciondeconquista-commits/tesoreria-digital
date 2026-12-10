// Cuentas contables (PUC colombiano) para el asiento de cada comprobante.
// Son las más usadas por entidades sin ánimo de lucro; el contador puede pedir otras.
export type CuentaPUC = { codigo: string; nombre: string };

export function cuentaDinero(tipo: string | null | undefined, nombre: string | null | undefined): CuentaPUC {
  if (tipo === 'efectivo' || !tipo) return { codigo: '110505', nombre: `Caja general${nombre ? ` · ${nombre}` : ''}` };
  return { codigo: '111005', nombre: `Bancos · ${nombre ?? 'Cuenta bancaria'}` };
}

export function contrapartida(tipoMov: string, categoria: string | null, entrada: boolean): CuentaPUC {
  const c = (categoria ?? '').toLowerCase();
  if (entrada) {
    if (tipoMov === 'saldo_inicial') return { codigo: '310505', nombre: 'Fondo social · saldo inicial' };
    if (tipoMov === 'traslado_entrada') return { codigo: '281505', nombre: 'Traslado entre departamentos' };
    if (tipoMov === 'ajuste_entrada') return { codigo: '425050', nombre: 'Reintegros y ajustes' };
    if (c.includes('diezmo')) return { codigo: '417505', nombre: 'Donaciones · Diezmos' };
    if (c.includes('ofrenda')) return { codigo: '417510', nombre: `Donaciones · ${categoria}` };
    return { codigo: '429595', nombre: `Ingresos diversos${categoria ? ` · ${categoria}` : ''}` };
  }
  if (tipoMov === 'traslado_salida') return { codigo: '281505', nombre: 'Traslado entre departamentos' };
  if (tipoMov === 'ajuste_salida') return { codigo: '531595', nombre: 'Gastos extraordinarios · ajustes' };
  return { codigo: '519595', nombre: `Gastos diversos${categoria ? ` · ${categoria}` : ''}` };
}

// Retención en la fuente por pagar (pasivo), según el concepto.
export function cuentaRetencion(concepto: string): CuentaPUC {
  const c = concepto.toLowerCase();
  if (c.includes('honorario')) return { codigo: '236515', nombre: 'Retención en la fuente · Honorarios' };
  if (c.includes('arriendo') || c.includes('alquiler')) return { codigo: '236530', nombre: 'Retención en la fuente · Arrendamientos' };
  if (c.includes('compra')) return { codigo: '236540', nombre: 'Retención en la fuente · Compras' };
  return { codigo: '236525', nombre: 'Retención en la fuente · Servicios' };
}
