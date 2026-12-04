import { redirect } from 'next/navigation';
import { obtenerSesion } from '@/lib/sesion';

export default async function Inicio() {
  const { supabase, perfil } = await obtenerSesion();
  if (perfil.rol !== 'lider') redirect('/panel');
  const { data } = await supabase.from('usuario_departamento').select('departamento_id').eq('usuario_id', perfil.id);
  if (!data || data.length === 0) {
    return (
      <div className="tarjeta">
        <h1>Bienvenido</h1>
        <p>Todavía no tienes un departamento asignado. Pídele al administrador que te lo asigne.</p>
      </div>
    );
  }
  if (data.length === 1) redirect(`/departamentos/${data[0].departamento_id}`);
  redirect('/panel');
}
