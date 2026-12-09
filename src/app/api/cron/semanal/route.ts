import { NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import nodemailer from 'nodemailer';
import { SUPABASE_URL } from '@/lib/supabase/config';
import { crearCliente } from '@/lib/supabase/server';
import { cop } from '@/lib/formato';
import { generarRespaldo, nombreRespaldo } from '@/lib/respaldo';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Resumen semanal por correo (lunes 8 a. m., lo llama Vercel Cron) con la copia de seguridad adjunta.
// Necesita en Vercel: SUPABASE_SECRET_KEY, GMAIL_USUARIO y GMAIL_CLAVE_APP.
// Si alguien llama esta dirección por fuera, no pasa nada: solo envía si no se envió en los últimos 6 días,
// y siempre a las mismas personas de la iglesia. El administrador puede forzar el envío desde la app.
export async function GET() {
  const secreta = process.env.SUPABASE_SECRET_KEY;
  const usuario = process.env.GMAIL_USUARIO;
  const clave = process.env.GMAIL_CLAVE_APP;
  if (!secreta || !usuario || !clave) {
    return NextResponse.json({ ok: false, mensaje: 'Los correos aún no están activados (faltan datos en Vercel).' }, { status: 503 });
  }
  const db = createClient(SUPABASE_URL, secreta, { auth: { persistSession: false, autoRefreshToken: false } });

  // ¿Lo pide el administrador desde la app? Entonces se envía ya.
  let forzado = false;
  try {
    const sesion = await crearCliente();
    const { data: { user } } = await sesion.auth.getUser();
    if (user) {
      const { data: yo } = await db.from('perfiles').select('rol').eq('id', user.id).maybeSingle();
      forzado = yo?.rol === 'admin';
    }
  } catch {
    forzado = false;
  }

  const ahora = Math.floor(Date.now() / 1000);
  const { data: ultimo } = await db.from('ajustes').select('valor').eq('clave', 'ultimo_resumen').maybeSingle();
  if (!forzado && ultimo && ahora - Number(ultimo.valor) < 6 * 86400) {
    return NextResponse.json({ ok: true, mensaje: 'Ya se envió esta semana.' });
  }

  try {
    const { asunto, html, para } = await armarResumen(db);
    if (!para.length) return NextResponse.json({ ok: false, mensaje: 'No hay destinatarios.' }, { status: 400 });
    const respaldo = await generarRespaldo(db);
    const transporte = nodemailer.createTransport({ service: 'gmail', auth: { user: usuario, pass: clave } });
    await transporte.sendMail({
      from: `"Tesorería La Ceiba" <${usuario}>`,
      to: para,
      subject: asunto,
      html,
      attachments: [{ filename: nombreRespaldo(), content: respaldo, contentType: 'application/json' }],
    });
    await db.from('ajustes').upsert({ clave: 'ultimo_resumen', valor: ahora });
    return NextResponse.json({ ok: true, mensaje: `Resumen enviado a ${para.length} personas.` });
  } catch (e) {
    return NextResponse.json({ ok: false, mensaje: e instanceof Error ? e.message : 'Error' }, { status: 500 });
  }
}

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

async function armarResumen(db: SupabaseClient) {
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date());
  const hace7 = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(new Date(Date.now() - 7 * 86400000));
  const [{ data: saldos }, { data: semana }, { data: recs }, { data: ajustes }, { data: gente }] = await Promise.all([
    db.from('v_saldos').select('nombre, disponible').eq('activo', true).eq('eliminado', false).order('nombre'),
    db
      .from('movimientos')
      .select('naturaleza, tipo, monto, descripcion, beneficiario, fecha, departamentos!inner(nombre, eliminado)')
      .gt('fecha', hace7)
      .lte('fecha', hoy)
      .is('anulado_por', null)
      .neq('tipo', 'reverso')
      .eq('departamentos.eliminado', false)
      .order('monto', { ascending: false })
      .limit(1000),
    db.from('v_recaudos').select('efectivo, transferencias').gt('fecha', hace7).lte('fecha', hoy),
    db.from('ajustes').select('clave, valor'),
    db.from('perfiles').select('email, rol, activo').eq('activo', true).in('rol', ['admin', 'pastor', 'tesorero']),
  ]);
  const ajuste = (k: string) => Number((ajustes ?? []).find((a) => a.clave === k)?.valor ?? 0);
  const lista = saldos ?? [];
  const total = lista.reduce((s, d) => s + Number(d.disponible), 0);
  const movs = semana ?? [];
  const entradas = movs.filter((m) => m.naturaleza === 'entrada' && m.tipo !== 'saldo_inicial').reduce((s, m) => s + Number(m.monto), 0);
  const salidas = movs.filter((m) => m.naturaleza === 'salida').reduce((s, m) => s + Number(m.monto), 0);
  const ofrendas = (recs ?? []).reduce((s, r) => s + Number(r.efectivo) + Number(r.transferencias), 0);
  const bajos = lista.filter((d) => Number(d.disponible) < ajuste('alerta_saldo_bajo'));
  const altos = movs.filter((m) => m.naturaleza === 'salida' && Number(m.monto) >= ajuste('alerta_gasto_alto') && ajuste('alerta_gasto_alto') > 0);

  const celda = 'padding:8px 10px;border-bottom:1px solid #e5e8f2;';
  const filasSaldos = lista
    .map((d) => `<tr><td style="${celda}">${esc(d.nombre)}</td><td style="${celda}text-align:right;${Number(d.disponible) < 0 ? 'color:#e11d48;' : ''}"><b>${cop(d.disponible)}</b></td></tr>`)
    .join('');
  const alertas = [
    ...bajos.map((d) => `<li><b>${esc(d.nombre)}</b> ${Number(d.disponible) < 0 ? 'está en negativo' : 'tiene poco saldo'}: ${cop(d.disponible)}</li>`),
    ...altos.slice(0, 10).map((m) => {
      const dep = (m.departamentos as unknown as { nombre: string }).nombre;
      return `<li>Gasto alto en <b>${esc(dep)}</b>: ${cop(m.monto)} · ${esc(m.descripcion)}${m.beneficiario ? ` · pagado a ${esc(m.beneficiario)}` : ''}</li>`;
    }),
  ];
  const caja = (t: string, v: string, color: string) =>
    `<td style="padding:6px;"><div style="background:${color};color:#fff;border-radius:12px;padding:14px;"><div style="font-size:12px;opacity:.85">${t}</div><div style="font-size:20px;font-weight:800;margin-top:4px">${v}</div></div></td>`;

  const html = `<!doctype html><html><body style="margin:0;background:#f4f6f7;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
<div style="max-width:640px;margin:0 auto;padding:20px;">
  <div style="background:#14384d;color:#fff;border-radius:16px;padding:22px 24px;">
    <div style="color:#ffc98a;font-size:12px;font-weight:bold;letter-spacing:1px;">LA CEIBA · TESORERÍA</div>
    <div style="font-size:24px;font-weight:800;margin-top:6px;">Resumen de la semana</div>
    <div style="color:#cbd5e1;font-size:13px;margin-top:4px;">Del ${hace7.split('-').reverse().join('/')} al ${hoy.split('-').reverse().join('/')}</div>
  </div>
  <table style="width:100%;border-collapse:collapse;margin-top:12px;"><tr>
    ${caja('Disponible total', cop(total), '#14384d')}
    ${caja('Entró esta semana', cop(entradas), '#047857')}
    ${caja('Salió esta semana', cop(salidas), '#d9700f')}
  </tr></table>
  ${ofrendas ? `<p style="margin:12px 6px;">Ofrendas y diezmos registrados en la semana: <b>${cop(ofrendas)}</b></p>` : ''}
  ${alertas.length ? `<div style="background:#fff;border-left:6px solid #e0892c;border-radius:12px;padding:14px 18px;margin:12px 6px;"><b>Para tener en cuenta</b><ul style="margin:8px 0 0;padding-left:18px;line-height:1.6">${alertas.join('')}</ul></div>` : ''}
  <div style="background:#fff;border-radius:12px;padding:14px 18px;margin:12px 6px;">
    <b>Saldo de cada departamento</b>
    <table style="width:100%;border-collapse:collapse;margin-top:8px;font-size:14px;">${filasSaldos}</table>
  </div>
  <p style="margin:12px 6px;font-size:13px;color:#64748b;">Adjunto va la copia de seguridad de toda la información. Guárdela en Google Drive.
  Ver todo en <a href="https://tesoreria-digital.vercel.app" style="color:#c56a12;">tesoreria-digital.vercel.app</a></p>
</div></body></html>`;

  const para = [...new Set((gente ?? []).map((p) => p.email as string).filter(Boolean))];
  return { asunto: `Tesorería La Ceiba · Resumen semanal ${hoy.split('-').reverse().join('/')}`, html, para };
}
