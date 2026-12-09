import { NextResponse } from 'next/server';
import ExcelJS from 'exceljs';
import { crearCliente } from '@/lib/supabase/server';
import { COLUMNAS, NOMBRES_TIPO_IMPORTAR } from '@/lib/importar';

export const runtime = 'nodejs';

// Plantilla de Excel para subir movimientos: listas desplegables con los departamentos,
// tipos, cuentas y categorías que el usuario puede usar, y una fila por departamento lista para el saldo inicial.
export async function GET() {
  const supabase = await crearCliente();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse('No autorizado', { status: 401 });

  const [{ data: deps }, { data: cuentas }, { data: cats }] = await Promise.all([
    supabase.from('v_saldos').select('nombre').eq('activo', true).eq('eliminado', false).order('nombre'),
    supabase.from('cuentas').select('nombre').eq('activo', true).order('id'),
    supabase.from('categorias').select('nombre').eq('activo', true).order('nombre'),
  ]);
  const departamentos = (deps ?? []).map((d) => d.nombre as string);
  const nombresCuentas = (cuentas ?? []).map((c) => c.nombre as string);
  const categorias = (cats ?? []).map((c) => c.nombre as string);

  const libro = new ExcelJS.Workbook();
  libro.creator = 'Tesorería La Ceiba';
  const hoja = libro.addWorksheet('Movimientos', { views: [{ state: 'frozen', ySplit: 1 }] });
  const listas = libro.addWorksheet('Listas', { state: 'veryHidden' });
  const ayuda = libro.addWorksheet('Cómo llenarla');

  hoja.columns = [
    { width: 28 }, { width: 18 }, { width: 14 }, { width: 16 }, { width: 40 }, { width: 22 }, { width: 28 }, { width: 28 }, { width: 28 },
  ];
  const cab = hoja.addRow(COLUMNAS);
  cab.height = 30;
  cab.eachCell((c, n) => {
    c.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: n <= 6 ? 'FF14384D' : 'FF5B7A8C' } };
    c.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  });

  const enero = new Date(Date.UTC(2027, 0, 1));
  for (const d of departamentos) {
    hoja.addRow([d, 'Saldo inicial', enero, null, 'Saldo inicial 2027', nombresCuentas[0] ?? '', '', '', '']);
  }

  const col = (vals: string[], letra: string) => {
    vals.forEach((v, i) => (listas.getCell(`${letra}${i + 1}`).value = v));
    return `Listas!$${letra}$1:$${letra}$${Math.max(vals.length, 1)}`;
  };
  const rDep = col(departamentos, 'A');
  const rTipo = col(NOMBRES_TIPO_IMPORTAR, 'B');
  const rCuenta = col(nombresCuentas, 'C');
  const rCat = col(categorias, 'D');

  for (let r = 2; r <= 501; r++) {
    const lista = (c: string, rango: string, aviso: string) => {
      hoja.getCell(`${c}${r}`).dataValidation = {
        type: 'list', allowBlank: true, formulae: [rango], showErrorMessage: true, errorTitle: 'Valor no válido', error: aviso,
      };
    };
    lista('A', rDep, 'Elija un departamento de la lista.');
    lista('B', rTipo, 'Elija el tipo de la lista.');
    lista('F', rCuenta, 'Elija la caja o el banco de la lista.');
    if (categorias.length) lista('G', rCat, 'Elija una categoría de la lista o déjela vacía.');
    hoja.getCell(`C${r}`).numFmt = 'dd/mm/yyyy';
    hoja.getCell(`D${r}`).numFmt = '#,##0';
  }

  ayuda.columns = [{ width: 110 }];
  [
    'CÓMO LLENAR LA PLANTILLA',
    '',
    '1. Use la hoja "Movimientos". Cada fila es un movimiento.',
    '2. Departamento, Tipo y Caja o banco se eligen de la lista que aparece al hacer clic en la celda.',
    '3. Tipo: Saldo inicial, Ingreso, Gasto, Ajuste a favor o Ajuste en contra.',
    '4. Fecha: día/mes/año, por ejemplo 01/01/2027.',
    '5. Monto: solo el número, sin el signo $. Ejemplo: 1500000.',
    '6. Las filas sin monto no se suben. Puede borrar las filas que no necesite.',
    '7. Si un gasto deja el departamento en negativo, escriba quién lo autorizó. En los gastos puede escribir a quién se le pagó.',
    '8. Guarde el archivo y súbalo en la app: Registrar movimiento > Subir desde Excel.',
    '',
    'La app le muestra todo antes de guardar. Si una fila tiene un error, no se guarda nada hasta que lo corrija.',
  ].forEach((t, i) => {
    const c = ayuda.getCell(`A${i + 1}`);
    c.value = t;
    if (i === 0) c.font = { bold: true, size: 14, color: { argb: 'FF14384D' } };
  });

  const buf = await libro.xlsx.writeBuffer();
  return new NextResponse(new Uint8Array(buf as ArrayBuffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="plantilla-movimientos-la-ceiba.xlsx"',
    },
  });
}
