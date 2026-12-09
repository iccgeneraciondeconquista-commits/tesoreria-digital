'use client';

import { useState } from 'react';

export function BotonResumen() {
  const [estado, setEstado] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  return (
    <div className="fila" style={{ alignItems: 'center' }}>
      <button
        type="button"
        className="boton secundario"
        disabled={enviando}
        onClick={async () => {
          setEnviando(true);
          try {
            const r = await fetch('/api/cron/semanal', { cache: 'no-store' });
            setEstado(await r.json());
          } catch {
            setEstado({ ok: false, mensaje: 'No se pudo enviar.' });
          }
          setEnviando(false);
        }}
      >
        {enviando ? 'Enviando…' : 'Enviar el resumen ahora'}
      </button>
      {estado && <div className={`aviso ${estado.ok ? 'ok' : 'error'}`}>{estado.mensaje}</div>}
    </div>
  );
}
