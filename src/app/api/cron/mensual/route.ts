import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';
import { SUPABASE_URL } from '@/lib/supabase/config';
import { generarInformeMensual } from '@/lib/informe-mensual';
import { MESES } from '@/lib/formato';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Informe del mes anterior en PDF, por correo al pastor, al tesorero y al administrador.
// Lo llama Vercel Cron el día 1 de cada mes. Solo se envía una vez por mes.
// Necesita en Vercel: SUPABASE_SECRET_KEY, GMAIL_USUARIO y GMAIL_CLAVE_APP.
export async function GET(req: NextRequest) {
  const secreta = process.env.SUPABASE_SECRET_KEY;
  const usuario = process.env.GMAIL_USUARIO;
  const clave = process.env.GMAIL_CLAVE_APP;
  if (!secreta || !usuario || !clave) {
    return NextResponse.json({ ok: false, mensaje: 'Los correos aún no están activados (faltan datos en Vercel).' }, { status: 503 });
  }
  const db = createClient(SUPABASE_URL, secreta, { auth: { persistSession: false, autoRefreshToken: false } });

  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
  let anio = Number(hoy.slice(0, 4));
  let mes = Number(hoy.slice(5, 7)) - 1;
  if (mes === 0) { mes = 12; anio -= 1; }
  const clavePeriodo = anio * 100 + mes;

  const { data: ultimo } = await db.from('ajustes').select('valor').eq('clave', 'ultimo_informe_mensual').maybeSingle();
  if (ultimo && Number(ultimo.valor) >= clavePeriodo) {
    return NextResponse.json({ ok: true, mensaje: 'El informe de ese mes ya se envió.' });
  }
  try {
    const { data: gente } = await db.from('perfiles').select('email').eq('activo', true).in('rol', ['admin', 'pastor', 'tesorero']);
    const para = [...new Set((gente ?? []).map((p) => p.email as string).filter(Boolean))];
    if (!para.length) return NextResponse.json({ ok: false, mensaje: 'No hay destinatarios.' }, { status: 400 });
    const r = await generarInformeMensual(db, { anio, mes, depId: null, generadoPor: 'Envío automático', origen: req.nextUrl.origin });
    if (!r) return NextResponse.json({ ok: false, mensaje: 'No se pudo armar el informe.' }, { status: 500 });
    const nombreMes = `${MESES[mes - 1]} de ${anio}`;
    const transporte = nodemailer.createTransport({ service: 'gmail', auth: { user: usuario, pass: clave } });
    await transporte.sendMail({
      from: `"Tesorería La Ceiba" <${usuario}>`,
      to: para,
      subject: `Tesorería La Ceiba · Informe de ${nombreMes}`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:20px;color:#0f172a">
        <div style="background:#14384d;color:#fff;border-radius:14px;padding:20px 22px">
          <div style="color:#ffc98a;font-size:12px;font-weight:bold;letter-spacing:1px">LA CEIBA · TESORERÍA</div>
          <div style="font-size:22px;font-weight:800;margin-top:6px">Informe de ${nombreMes}</div>
        </div>
        <p>Bendiciones. Adjunto va el informe del mes con el saldo de cada departamento y todos los movimientos.</p>
        <p style="color:#64748b;font-size:13px">También puede verlo en <a href="https://tesoreria-digital.vercel.app/reportes" style="color:#c56a12">tesoreria-digital.vercel.app</a></p>
      </div>`,
      attachments: [{ filename: r.archivo, content: r.pdf, contentType: 'application/pdf' }],
    });
    await db.from('ajustes').upsert({ clave: 'ultimo_informe_mensual', valor: clavePeriodo });
    return NextResponse.json({ ok: true, mensaje: `Informe enviado a ${para.length} personas.` });
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: e instanceof Error ? e.message : 'Error' }, { status: 500 });
  }
}
