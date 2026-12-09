import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { cop } from './formato';

export const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

export type FilaResumen = { nombre: string; inicial: number; entradas: number; salidas: number; final: number };
export type FilaMovimiento = { fecha: string; departamento: string; descripcion: string; tipo: string; entrada: number; salida: number; registro: string };

const PETROLEO = '#14384d';
const NARANJA = '#e0892c';
const s = StyleSheet.create({
  pagina: { padding: 36, paddingBottom: 60, fontSize: 9.5, fontFamily: 'Helvetica', color: '#0f172a' },
  cabecera: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: NARANJA, paddingBottom: 12, marginBottom: 16 },
  logo: { width: 62, marginRight: 14 },
  iglesia: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: PETROLEO },
  subtitulo: { fontSize: 10, color: '#64748b', marginTop: 2 },
  titulo: { fontSize: 18, fontFamily: 'Helvetica-Bold', color: PETROLEO, marginBottom: 2 },
  periodo: { fontSize: 11, color: NARANJA, fontFamily: 'Helvetica-Bold', marginBottom: 14 },
  cifras: { flexDirection: 'row', marginBottom: 18 },
  cifra: { flex: 1, borderRadius: 6, padding: 10, marginRight: 8, backgroundColor: '#f1f5f7' },
  cifraUltima: { flex: 1, borderRadius: 6, padding: 10, backgroundColor: PETROLEO, color: '#ffffff' },
  cifraTitulo: { fontSize: 8, color: '#64748b', marginBottom: 4 },
  cifraValor: { fontSize: 13, fontFamily: 'Helvetica-Bold' },
  seccion: { fontSize: 11, fontFamily: 'Helvetica-Bold', color: PETROLEO, marginBottom: 6, marginTop: 4 },
  fila: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: '#e2e8f0', paddingVertical: 5 },
  filaCab: { flexDirection: 'row', backgroundColor: PETROLEO, color: '#ffffff', paddingVertical: 5, fontFamily: 'Helvetica-Bold', fontSize: 8.5 },
  total: { flexDirection: 'row', paddingVertical: 6, fontFamily: 'Helvetica-Bold', borderTopWidth: 1, borderTopColor: PETROLEO },
  num: { textAlign: 'right' },
  verde: { color: '#047857' },
  firmas: { flexDirection: 'row', marginTop: 48 },
  firma: { flex: 1, marginHorizontal: 20, borderTopWidth: 0.8, borderTopColor: '#334155', paddingTop: 4, textAlign: 'center', color: '#475569' },
  pie: { position: 'absolute', bottom: 24, left: 36, right: 36, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: '#94a3b8' },
  vacio: { color: '#64748b', paddingVertical: 8 },
});

const c = (n: number) => cop(n).replace('-', '- ');

export function ReporteMensual({
  logo,
  departamento,
  anio,
  mes,
  resumen,
  movimientos,
  generadoPor,
  generadoEn,
}: {
  logo: Buffer | null;
  departamento: string;
  anio: number;
  mes: number;
  resumen: FilaResumen[];
  movimientos: FilaMovimiento[];
  generadoPor: string;
  generadoEn: string;
}) {
  const t = resumen.reduce(
    (a, r) => ({ inicial: a.inicial + r.inicial, entradas: a.entradas + r.entradas, salidas: a.salidas + r.salidas, final: a.final + r.final }),
    { inicial: 0, entradas: 0, salidas: 0, final: 0 },
  );
  const varios = resumen.length > 1;
  return (
    <Document title={`Informe ${MESES[mes - 1]} ${anio} - ${departamento}`} author="La Ceiba, Iglesia Centro Cristiano">
      <Page size="LETTER" style={s.pagina}>
        <View style={s.cabecera} fixed>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          {logo && <Image style={s.logo} src={{ data: logo, format: 'png' }} />}
          <View>
            <Text style={s.iglesia}>La Ceiba</Text>
            <Text style={s.subtitulo}>Iglesia Centro Cristiano · Tesorería</Text>
          </View>
        </View>

        <Text style={s.titulo}>Informe mensual de tesorería</Text>
        <Text style={s.periodo}>{departamento} · {MESES[mes - 1]} de {anio}</Text>

        <View style={s.cifras}>
          <View style={s.cifra}><Text style={s.cifraTitulo}>Saldo al iniciar el mes</Text><Text style={s.cifraValor}>{c(t.inicial)}</Text></View>
          <View style={s.cifra}><Text style={s.cifraTitulo}>Entradas del mes</Text><Text style={[s.cifraValor, s.verde]}>{c(t.entradas)}</Text></View>
          <View style={s.cifra}><Text style={s.cifraTitulo}>Salidas del mes</Text><Text style={s.cifraValor}>{c(t.salidas)}</Text></View>
          <View style={s.cifraUltima}><Text style={[s.cifraTitulo, { color: '#b9d3e0' }]}>Saldo al cerrar el mes</Text><Text style={s.cifraValor}>{c(t.final)}</Text></View>
        </View>

        {varios && (
          <View wrap={false} style={{ marginBottom: 16 }}>
            <Text style={s.seccion}>Resumen por departamento</Text>
            <View style={s.filaCab}>
              <Text style={{ flex: 3, paddingLeft: 6 }}>Departamento</Text>
              <Text style={[{ flex: 2 }, s.num]}>Saldo inicial</Text>
              <Text style={[{ flex: 2 }, s.num]}>Entradas</Text>
              <Text style={[{ flex: 2 }, s.num]}>Salidas</Text>
              <Text style={[{ flex: 2, paddingRight: 6 }, s.num]}>Saldo final</Text>
            </View>
            {resumen.map((r) => (
              <View key={r.nombre} style={s.fila}>
                <Text style={{ flex: 3, paddingLeft: 6 }}>{r.nombre}</Text>
                <Text style={[{ flex: 2 }, s.num]}>{c(r.inicial)}</Text>
                <Text style={[{ flex: 2 }, s.num, s.verde]}>{c(r.entradas)}</Text>
                <Text style={[{ flex: 2 }, s.num]}>{c(r.salidas)}</Text>
                <Text style={[{ flex: 2, paddingRight: 6, fontFamily: 'Helvetica-Bold' }, s.num]}>{c(r.final)}</Text>
              </View>
            ))}
          </View>
        )}

        <Text style={s.seccion}>Movimientos del mes</Text>
        <View style={s.filaCab} fixed>
          <Text style={{ flex: 1.3, paddingLeft: 6 }}>Fecha</Text>
          {varios && <Text style={{ flex: 2 }}>Departamento</Text>}
          <Text style={{ flex: 4 }}>Concepto</Text>
          <Text style={[{ flex: 1.8 }, s.num]}>Entrada</Text>
          <Text style={[{ flex: 1.8 }, s.num]}>Salida</Text>
          <Text style={{ flex: 2, paddingLeft: 8 }}>Registró</Text>
        </View>
        {movimientos.length === 0 && <Text style={s.vacio}>No hubo movimientos en este mes.</Text>}
        {movimientos.map((m, i) => (
          <View key={i} style={s.fila} wrap={false}>
            <Text style={{ flex: 1.3, paddingLeft: 6 }}>{m.fecha}</Text>
            {varios && <Text style={{ flex: 2 }}>{m.departamento}</Text>}
            <View style={{ flex: 4 }}>
              <Text>{m.descripcion}</Text>
              <Text style={{ color: '#64748b', fontSize: 8 }}>{m.tipo}</Text>
            </View>
            <Text style={[{ flex: 1.8 }, s.num, s.verde]}>{m.entrada ? c(m.entrada) : ''}</Text>
            <Text style={[{ flex: 1.8 }, s.num]}>{m.salida ? c(m.salida) : ''}</Text>
            <Text style={{ flex: 2, paddingLeft: 8, color: '#475569' }}>{m.registro}</Text>
          </View>
        ))}
        {movimientos.length > 0 && (
          <View style={s.total} wrap={false}>
            <Text style={{ flex: varios ? 8.3 : 6.3, paddingLeft: 6 }}>Totales del mes</Text>
            <Text style={[{ flex: 1.8 }, s.num, s.verde]}>{c(t.entradas)}</Text>
            <Text style={[{ flex: 1.8 }, s.num]}>{c(t.salidas)}</Text>
            <Text style={{ flex: 2 }} />
          </View>
        )}

        <View style={s.firmas} wrap={false}>
          <Text style={s.firma}>Tesorería</Text>
          <Text style={s.firma}>Pastor</Text>
        </View>

        <View style={s.pie} fixed>
          <Text>Generado el {generadoEn} por {generadoPor} · Tesorería Digital La Ceiba</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
