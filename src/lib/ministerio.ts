// Ícono y color para cada ministerio según su nombre.
const REGLAS: [RegExp, string][] = [
  [/joven|juvenil|adolesc/i, 'estrella'],
  [/alabanza|m[uú]sica|adoraci|coro/i, 'musica'],
  [/ni[ñn]o|infant|escuela dominical/i, 'corazon'],
  [/misi[oó]n|evangel/i, 'globo'],
  [/mujer|dama|femen/i, 'corazon'],
  [/hombre|caballero|var[oó]n/i, 'escudo'],
  [/ense[ñn]anza|discipul|estudio|biblia|escuela/i, 'libro'],
  [/social|ayuda|benevol|compasi/i, 'corazon'],
  [/general|iglesia|tesorer|administr/i, 'banco'],
];

export const COLORES_MINISTERIO = ['#1f7a8c', '#e0892c', '#10a37f', '#c2410c', '#2563a8', '#b4234a', '#14384d', '#d97706', '#0f8f8a', '#7c4dbd'];

export function iconoMinisterio(nombre: string): string {
  return REGLAS.find(([r]) => r.test(nombre))?.[1] ?? 'depto';
}
