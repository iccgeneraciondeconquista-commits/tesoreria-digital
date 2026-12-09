// Utilidades para subir movimientos desde Excel (solo en el servidor).
import ExcelJS from 'exceljs';

export const COLUMNAS = ['Departamento', 'Tipo', 'Fecha', 'Monto', 'Descripción', 'Caja o banco', 'Categoría (opcional)', 'Autorizó sobregiro (opcional)', 'Pagado a (opcional)'];

export const TIPOS_IMPORTAR: Record<string, string> = {
  'saldo inicial': 'saldo_inicial',
  ingreso: 'ingreso',
  gasto: 'gasto',
  'ajuste a favor': 'ajuste_entrada',
  'ajuste en contra': 'ajuste_salida',
};
export const NOMBRES_TIPO_IMPORTAR = ['Saldo inicial', 'Ingreso', 'Gasto', 'Ajuste a favor', 'Ajuste en contra'];

export function normalizar(v: string) {
  return v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

type Celda = ExcelJS.CellValue;

// Texto visible de una celda, sea número, fecha, fórmula o texto enriquecido.
export function textoCelda(v: Celda): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if ('result' in v) return textoCelda(v.result as Celda);
    if ('richText' in v) return v.richText.map((t) => t.text).join('');
    if ('text' in v) return String(v.text);
    return '';
  }
  return String(v).trim();
}

export function leerFecha(v: Celda): string | null {
  if (v && typeof v === 'object' && !(v instanceof Date) && 'result' in v) return leerFecha(v.result as Celda);
  if (v instanceof Date) {
    return `${v.getUTCFullYear()}-${String(v.getUTCMonth() + 1).padStart(2, '0')}-${String(v.getUTCDate()).padStart(2, '0')}`;
  }
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    // Número de serie de Excel (días desde 1899-12-30).
    const d = new Date(Date.UTC(1899, 11, 30) + v * 86400000);
    return leerFecha(d);
  }
  const t = textoCelda(v);
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return valida(+m[1], +m[2], +m[3]);
  m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) return valida(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  return null;
}

function valida(a: number, m: number, d: number) {
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null;
  return `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function leerMonto(v: Celda): number | null {
  if (v && typeof v === 'object' && !(v instanceof Date) && 'result' in v) return leerMonto(v.result as Celda);
  if (typeof v === 'number') return Math.round(v * 100) / 100;
  let t = textoCelda(v).replace(/[$\s]|COP/gi, '');
  if (!t) return null;
  // Formato colombiano: 1.500.000,50 → 1500000.50
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (!/^\d+\.\d{1,2}$/.test(t)) t = t.replace(/[.,]/g, ''); // 1500.50 se deja con punto decimal
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

// Lee la primera hoja (o la llamada "Movimientos") de un .xlsx, o un .csv separado por ; o ,
export async function leerArchivo(archivo: File): Promise<Celda[][]> {
  const nombre = archivo.name.toLowerCase();
  const buffer = Buffer.from(await archivo.arrayBuffer());
  if (nombre.endsWith('.csv') || nombre.endsWith('.txt')) {
    const texto = buffer.toString('utf8').replace(/^﻿/, '');
    const lineas = texto.split(/\r?\n/).filter((l) => l.trim() !== '');
    const sep = (lineas[0]?.split(';').length ?? 0) >= (lineas[0]?.split(',').length ?? 0) ? ';' : ',';
    return lineas.map((l) => partirCsv(l, sep));
  }
  if (!nombre.endsWith('.xlsx')) throw new Error('El archivo debe ser de Excel (.xlsx) o .csv.');
  const libro = new ExcelJS.Workbook();
  // ExcelJS acepta el Buffer de Node; el tipo de la librería espera otro Buffer.
  await libro.xlsx.load(buffer as unknown as ArrayBuffer);
  const hoja = libro.getWorksheet('Movimientos') ?? libro.worksheets[0];
  if (!hoja) throw new Error('El archivo no tiene hojas.');
  const filas: Celda[][] = [];
  hoja.eachRow({ includeEmpty: true }, (fila, n) => {
    const valores: Celda[] = [];
    for (let c = 1; c <= COLUMNAS.length; c++) valores.push(fila.getCell(c).value);
    filas[n - 1] = valores;
  });
  return Array.from(filas, (f) => f ?? []);
}

function partirCsv(linea: string, sep: string): string[] {
  const out: string[] = [];
  let actual = '';
  let comillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (comillas) {
      if (c === '"' && linea[i + 1] === '"') { actual += '"'; i++; }
      else if (c === '"') comillas = false;
      else actual += c;
    } else if (c === '"') comillas = true;
    else if (c === sep) { out.push(actual); actual = ''; }
    else actual += c;
  }
  out.push(actual);
  return out.map((s) => s.trim());
}
