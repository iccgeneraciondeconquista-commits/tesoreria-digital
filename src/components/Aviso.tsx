import type { Resultado } from '@/app/acciones';

export function Aviso({ r }: { r: Resultado }) {
  if (!r) return null;
  return <div className={`aviso ${r.ok ? 'ok' : 'error'}`} role="status">{r.mensaje}</div>;
}
