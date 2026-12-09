import { obtenerSesion } from '@/lib/sesion';
import { NOMBRE_ROL } from '@/lib/tipos';
import { FormClave } from './FormClave';

export default async function Cuenta() {
  const { perfil } = await obtenerSesion({ permitirClaveTemporal: true });
  return (
    <>
      <div>
        <span className="sub">Mi cuenta</span>
        <h1>{perfil.nombre}</h1>
        <span className="sub" style={{ textTransform: 'none', letterSpacing: 0, color: 'var(--tinta-suave)', fontWeight: 400 }}>
          {perfil.email} · {NOMBRE_ROL[perfil.rol]}
        </span>
      </div>
      {perfil.debe_cambiar_clave && (
        <div className="aviso error">
          Por seguridad, cambie la contraseña temporal que le entregaron antes de continuar.
        </div>
      )}
      <section className="tarjeta">
        <h2 style={{ marginBottom: 14 }}>Cambiar contraseña</h2>
        <FormClave />
      </section>
    </>
  );
}
