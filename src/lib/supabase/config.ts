// Datos públicos del proyecto de Supabase. La clave "publishable" está hecha para
// estar en el navegador: la seguridad la dan las reglas por filas de la base de datos.
// Se pueden reemplazar con variables de entorno en Vercel.
export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://erznebeqtltzocxwtzfv.supabase.co';
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_nWBVe0o7gbWOiDfcdI97tQ_D111tWhT';
