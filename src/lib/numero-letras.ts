// Convierte un valor en pesos a letras, como se escribe en un recibo: "CIENTO VEINTE MIL PESOS M/CTE".
const UNIDADES = ['', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce',
  'trece', 'catorce', 'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós',
  'veintitrés', 'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const CENTENAS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos',
  'ochocientos', 'novecientos'];

function hasta999(n: number): string {
  if (n === 0) return '';
  if (n === 100) return 'cien';
  const c = Math.floor(n / 100);
  const r = n % 100;
  let t = '';
  if (r < 30) t = UNIDADES[r];
  else t = DECENAS[Math.floor(r / 10)] + (r % 10 ? ' y ' + UNIDADES[r % 10] : '');
  return [CENTENAS[c], t].filter(Boolean).join(' ');
}

// "uno" se apocopa delante de "mil", "millones" y "pesos": veintiún mil, un millón, treinta y un pesos.
function apocope(t: string) {
  return t.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');
}

function enteros(n: number): string {
  if (n === 0) return 'cero';
  const millones = Math.floor(n / 1_000_000);
  const miles = Math.floor((n % 1_000_000) / 1000);
  const resto = n % 1000;
  const partes: string[] = [];
  if (millones) partes.push(millones === 1 ? 'un millón' : `${apocope(enteros(millones))} millones`);
  if (miles) partes.push(miles === 1 ? 'mil' : `${apocope(hasta999(miles))} mil`);
  if (resto) partes.push(hasta999(resto));
  return partes.join(' ');
}

export function pesosEnLetras(valor: number): string {
  const n = Math.round(Math.abs(valor));
  let t = apocope(enteros(n));
  const millonesExactos = n >= 1_000_000 && n % 1_000_000 === 0;
  t += millonesExactos ? ' de pesos' : n === 1 ? ' peso' : ' pesos';
  return `${t} M/CTE`.toUpperCase();
}
