import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { cop } from './formato';
import { pesosEnLetras } from './numero-letras';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const PETROLEO = '#14384d';
const NARANJA = '#e0892c';
const s = StyleSheet.create({
  pagina: { padding: 34, fontSize: 10.5, fontFamily: 'Helvetica', color: '#0f172a' },
  marco: { borderWidth: 1.5, borderColor: PETROLEO, borderRadius: 10, padding: 22 },
  filete: { borderWidth: 0.6, borderColor: NARANJA, borderRadius: 7, padding: 26, paddingBottom: 18 },
  marcaAgua: { position: 'absolute', width: 280, top: 280, left: 166, opacity: 0.05 },
  logo: { width: 84, alignSelf: 'center', marginBottom: 14 },
  titulo: { fontSize: 20, fontFamily: 'Helvetica-Bold', color: PETROLEO, textAlign: 'center', letterSpacing: 1 },
  subtitulo: { fontSize: 10, color: NARANJA, textAlign: 'center', marginTop: 4, fontFamily: 'Helvetica-Bold', letterSpacing: 2 },
  texto: { fontSize: 11.5, lineHeight: 1.6, textAlign: 'justify', marginTop: 18 },
  negrita: { fontFamily: 'Helvetica-Bold' },
  totalCaja: { marginTop: 18, backgroundColor: PETROLEO, color: '#fff', borderRadius: 6, padding: 12, alignItems: 'center' },
  total: { fontSize: 20, fontFamily: 'Helvetica-Bold' },
  letras: { fontSize: 9, color: '#e2e8f0', marginTop: 3 },
  tabla: { marginTop: 18 },
  th: { flexDirection: 'row', backgroundColor: '#f1f6f8', paddingVertical: 5, paddingHorizontal: 8, fontFamily: 'Helvetica-Bold', fontSize: 9, color: '#475569' },
  tr: { flexDirection: 'row', paddingVertical: 4, paddingHorizontal: 8, borderBottomWidth: 0.5, borderBottomColor: '#e2e8f0', fontSize: 9 },
  columnas: { flexDirection: 'row', gap: 14 },
  columna: { flex: 1 },
  cMes: { flex: 1 },
  cVeces: { width: 50, textAlign: 'center' },
  cValor: { width: 80, textAlign: 'right' },
  firmas: { flexDirection: 'row', marginTop: 36 },
  firma: { flex: 1, marginHorizontal: 22, alignItems: 'center' },
  linea: { alignSelf: 'stretch', borderTopWidth: 0.8, borderTopColor: '#334155', marginBottom: 4 },
  rol: { fontSize: 9.5, fontFamily: 'Helvetica-Bold', color: '#334155' },
  pie: { marginTop: 14, fontSize: 7.5, color: '#94a3b8', textAlign: 'center' },
});

export type Aporte = { fecha: string; culto: string; valor: number };

export function Certificado({ logo, nombre, documento, anio, aportes, ciudadFecha, generadoEn }: {
  logo: Buffer | null;
  nombre: string;
  documento: string;
  anio: number;
  aportes: Aporte[];
  ciudadFecha: string;
  generadoEn: string;
}) {
  const total = aportes.reduce((t, a) => t + a.valor, 0);
  const porMes = MESES.map((m, i) => {
    const del = aportes.filter((a) => Number(a.fecha.split('/')[1]) === i + 1);
    return { mes: m, veces: del.length, valor: del.reduce((t, a) => t + a.valor, 0) };
  });
  const tablaMes = (filas: typeof porMes) => (
    <View style={s.columna}>
      <View style={s.th}><Text style={s.cMes}>Mes</Text><Text style={s.cVeces}>Aportes</Text><Text style={s.cValor}>Valor</Text></View>
      {filas.map((f) => (
        <View key={f.mes} style={s.tr}><Text style={s.cMes}>{f.mes}</Text><Text style={s.cVeces}>{f.veces || '—'}</Text><Text style={s.cValor}>{f.veces ? cop(f.valor) : '—'}</Text></View>
      ))}
    </View>
  );
  return (
    <Document title={`Certificado de donaciones ${anio} - ${nombre}`} author="La Ceiba, Iglesia Centro Cristiano">
      <Page size="LETTER" style={s.pagina}>
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        {logo && <Image style={s.marcaAgua} src={{ data: logo, format: 'png' }} fixed />}
        <View style={s.marco}>
          <View style={s.filete}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {logo && <Image style={s.logo} src={{ data: logo, format: 'png' }} />}
            <Text style={s.titulo}>CERTIFICADO DE DONACIONES</Text>
            <Text style={s.subtitulo}>AÑO {anio}</Text>
            <Text style={s.texto}>
              La Tesorería de <Text style={s.negrita}>La Ceiba, Iglesia Centro Cristiano</Text>, certifica que{' '}
              <Text style={s.negrita}>{nombre}</Text>, identificado(a) con cédula de ciudadanía N.º{' '}
              <Text style={s.negrita}>{documento}</Text>, realizó durante el año {anio} aportes voluntarios a la iglesia por concepto de
              diezmos, por un valor total de:
            </Text>
            <View style={s.totalCaja}>
              <Text style={s.total}>{cop(total)}</Text>
              <Text style={s.letras}>{pesosEnLetras(total)}</Text>
            </View>
            <View style={[s.tabla, s.columnas]}>
              {tablaMes(porMes.slice(0, 6))}
              {tablaMes(porMes.slice(6))}
            </View>
            <Text style={[s.texto, { fontSize: 10, marginTop: 10 }]}>Total de aportes registrados en el año: {aportes.length}.</Text>
            <Text style={[s.texto, { fontSize: 10.5 }]}>Se expide a solicitud del interesado el {ciudadFecha}.</Text>
            <View style={s.firmas}>
              <View style={s.firma}><View style={s.linea} /><Text style={s.rol}>Tesorería</Text></View>
              <View style={s.firma}><View style={s.linea} /><Text style={s.rol}>Pastor</Text></View>
            </View>
            <Text style={s.pie}>Generado el {generadoEn} · Tesorería digital de La Ceiba</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}
