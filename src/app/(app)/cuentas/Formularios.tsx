'use client';

import { useActionState, useState } from 'react';
import {
  cambiarEstadoCuenta,
  conciliarCuenta,
  crearCuenta,
  eliminarTrasladoCuenta,
  renombrarCuenta,
  trasladarEntreCuentas,
} from '@/app/acciones';
import { Aviso } from '@/components/Aviso';

type Op = { id: number; nombre: string };

function formatearMiles(v: string, permitirNegativo = false) {
  const negativo = permitirNegativo && v.trim().startsWith('-');
  const n = Number(v.replace(/\D/g, ''));
  if (!n) return negativo ? '-' : '';
  return (negativo ? '-' : '') + n.toLocaleString('es-CO');
}

export function FormNuevaCuenta() {
  const [r, accion, enviando] = useActionState(crearCuenta, null);
  return (
    <form action={accion} className="formulario" key={r?.ok ? Math.random() : 'f'}>
      <div className="fila">
        <div className="campo" style={{ flex: 2 }}>
          <label htmlFor="c-nombre">Nombre</label>
          <input id="c-nombre" name="nombre" placeholder="Ej. Bancolombia ahorros" required />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="c-tipo">Tipo</label>
          <select id="c-tipo" name="tipo" defaultValue="banco">
            <option value="banco">Banco</option>
            <option value="efectivo">Efectivo (caja)</option>
            <option value="digital">Billetera digital (Nequi, Daviplata)</option>
          </select>
        </div>
      </div>
      <div className="campo">
        <label htmlFor="c-detalle">Detalle (opcional)</label>
        <input id="c-detalle" name="detalle" placeholder="Ej. terminada en 1234" />
      </div>
      <button className="boton" disabled={enviando}>Crear cuenta</button>
      <Aviso r={r} />
    </form>
  );
}

export function BotonEstadoCuenta({ id, activo }: { id: number; activo: boolean }) {
  const [r, accion, enviando] = useActionState(cambiarEstadoCuenta, null);
  return (
    <form action={accion}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="activo" value={activo ? 'no' : 'si'} />
      <button className="boton secundario" disabled={enviando}>{activo ? 'Inactivar' : 'Activar'}</button>
      {r && !r.ok && <Aviso r={r} />}
    </form>
  );
}

export function FormTrasladoCuenta({ cuentas, hoy }: { cuentas: Op[]; hoy: string }) {
  const [r, accion, enviando] = useActionState(trasladarEntreCuentas, null);
  const [monto, setMonto] = useState('');
  return (
    <form action={accion} className="formulario" key={r?.ok ? Math.random() : 'f'}>
      <div className="fila">
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="t-origen">Sale de</label>
          <select id="t-origen" name="origen" required defaultValue={cuentas[0]?.id}>
            {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="t-destino">Entra a</label>
          <select id="t-destino" name="destino" required defaultValue={cuentas[1]?.id}>
            {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
      </div>
      <div className="fila">
        <div className="campo" style={{ flex: 2 }}>
          <label htmlFor="t-monto">Monto en pesos</label>
          <input id="t-monto" name="monto" inputMode="numeric" required value={monto}
            onChange={(e) => setMonto(formatearMiles(e.target.value))} />
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="t-fecha">Fecha</label>
          <input id="t-fecha" name="fecha" type="date" required defaultValue={hoy} />
        </div>
      </div>
      <div className="campo">
        <label htmlFor="t-desc">Descripción</label>
        <input id="t-desc" name="descripcion" placeholder="Ej. Consignación de ofrendas del domingo" required />
      </div>
      <button className="boton" disabled={enviando}>Registrar traslado</button>
      <span className="sub">No cambia el saldo de ningún departamento: solo mueve el dinero de un lugar a otro.</span>
      <Aviso r={r} />
    </form>
  );
}

export function FormConciliacion({ cuentas, hoy }: { cuentas: Op[]; hoy: string }) {
  const [r, accion, enviando] = useActionState(conciliarCuenta, null);
  const [saldo, setSaldo] = useState('');
  return (
    <form action={accion} className="formulario" key={r?.ok ? Math.random() : 'f'}>
      <div className="fila">
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="k-cuenta">Cuenta</label>
          <select id="k-cuenta" name="cuenta" required>
            {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
        <div className="campo" style={{ flex: 1 }}>
          <label htmlFor="k-fecha">Fecha de corte del extracto</label>
          <input id="k-fecha" name="fecha" type="date" required defaultValue={hoy} />
        </div>
      </div>
      <div className="campo">
        <label htmlFor="k-saldo">Saldo que dice el extracto (o lo que contó en la caja)</label>
        <input id="k-saldo" name="saldo" inputMode="numeric" required value={saldo}
          onChange={(e) => setSaldo(formatearMiles(e.target.value, true))} />
      </div>
      <div className="campo">
        <label htmlFor="k-nota">Nota (opcional)</label>
        <input id="k-nota" name="nota" placeholder="Ej. falta registrar el cobro de cuota de manejo" />
      </div>
      <button className="boton" disabled={enviando}>Comparar y guardar</button>
      <Aviso r={r} />
    </form>
  );
}

export function BotonEliminarTraslado({ id }: { id: number }) {
  const [abierto, setAbierto] = useState(false);
  const [r, accion, enviando] = useActionState(eliminarTrasladoCuenta, null);
  if (r?.ok) return <Aviso r={r} />;
  if (!abierto) {
    return (
      <button type="button" className="boton peligro" onClick={() => setAbierto(true)}>
        Eliminar
      </button>
    );
  }
  return (
    <form action={accion} className="fila" style={{ minWidth: 260 }}>
      <input type="hidden" name="id" value={id} />
      <input name="motivo" placeholder="Motivo para eliminar" aria-label="Motivo para eliminar" required style={{ flex: 1 }} />
      <button className="boton peligro" disabled={enviando}>Sí, eliminar</button>
      <Aviso r={r} />
    </form>
  );
}

export function FormRenombrarCuenta({ id, nombre, detalle }: { id: number; nombre: string; detalle: string | null }) {
  const [abierto, setAbierto] = useState(false);
  const [r, accion, enviando] = useActionState(renombrarCuenta, null);
  if (!abierto || r?.ok) {
    return (
      <button type="button" className="boton secundario" onClick={() => setAbierto(true)}>
        Cambiar nombre
      </button>
    );
  }
  return (
    <form action={accion} className="formulario" style={{ position: 'relative', zIndex: 1, gap: 8 }}>
      <input type="hidden" name="id" value={id} />
      <input name="nombre" defaultValue={nombre} aria-label="Nombre de la cuenta" required />
      <input name="detalle" defaultValue={detalle ?? ''} placeholder="Detalle (opcional)" aria-label="Detalle" />
      <div className="fila">
        <button className="boton" disabled={enviando}>Guardar</button>
        <button type="button" className="boton secundario" onClick={() => setAbierto(false)}>Cancelar</button>
      </div>
      <Aviso r={r} />
    </form>
  );
}
