import { exigirRol } from '@/lib/sesion';
import { Importar } from './Importar';

export default async function ImportarMovimientos() {
  await exigirRol('admin', 'pastor', 'tesorero', 'lider', 'auditor');
  return (
    <>
      <div>
        <span className="sub">Movimientos</span>
        <h1>Subir desde Excel</h1>
      </div>
      <Importar />
    </>
  );
}
