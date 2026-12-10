'use client';

import { useRef, useState } from 'react';
import { Icono } from './Icono';

/** Campo del soporte: tomar la foto con la cámara del celular o subir un archivo. */
export function SoporteFoto() {
  const ref = useRef<HTMLInputElement>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [nombre, setNombre] = useState('');
  function abrir(camara: boolean) {
    const i = ref.current;
    if (!i) return;
    if (camara) i.setAttribute('capture', 'environment');
    else i.removeAttribute('capture');
    i.click();
  }
  function elegido(f: File | undefined) {
    if (vista) URL.revokeObjectURL(vista);
    setNombre(f?.name ?? '');
    setVista(f && f.type.startsWith('image/') ? URL.createObjectURL(f) : null);
  }
  function quitar() {
    if (ref.current) ref.current.value = '';
    elegido(undefined);
  }
  return (
    <div className="campo">
      <label htmlFor="soporte">Soporte (factura o recibo)</label>
      <input ref={ref} id="soporte" name="soporte" type="file" accept="image/*,application/pdf" hidden onChange={(e) => elegido(e.target.files?.[0])} />
      {nombre ? (
        <div className="soporte-elegido">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {vista ? <img src={vista} alt="Foto del soporte" /> : <span className="ico"><Icono nombre="recibo" tam={26} /></span>}
          <span className="sub" style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{nombre}</span>
          <button type="button" className="boton secundario" onClick={quitar}>Quitar</button>
        </div>
      ) : (
        <div className="fila">
          <button type="button" className="boton secundario boton-camara" onClick={() => abrir(true)}><Icono nombre="camara" tam={20} />Tomar foto</button>
          <button type="button" className="boton secundario" onClick={() => abrir(false)}><Icono nombre="subir" tam={18} />Subir archivo</button>
        </div>
      )}
    </div>
  );
}
