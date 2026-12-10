import { Document, Font, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';

// Sin cortar palabras con guion.
Font.registerHyphenationCallback((palabra) => [palabra]);
import { cop } from './formato';
import { pesosEnLetras } from './numero-letras';

const PETROLEO = '#14384d';
const NARANJA = '#e0892c';
const s = StyleSheet.create({
  pagina: { padding: 26, fontSize: 10, flexDirection: 'column', fontFamily: 'Helvetica', color: '#0f172a' },
  marcaAgua: { position: 'absolute', width: 280, top: 280, left: 166, opacity: 0.045 },
  marco: { flexGrow: 1, borderWidth: 1.5, borderColor: PETROLEO, borderRadius: 10, padding: 10 },
  filete: { borderWidth: 0.6, borderColor: NARANJA, borderRadius: 7, paddingVertical: 18, paddingHorizontal: 32, flexGrow: 1, justifyContent: 'space-between' },
  logo: { width: 78, alignSelf: 'center', marginBottom: 8 },
  titulo: { fontSize: 20, fontFamily: 'Helvetica-Bold', color: PETROLEO, textAlign: 'center', letterSpacing: 1 },
  subtitulo: { fontSize: 9, color: NARANJA, textAlign: 'center', marginTop: 3, fontFamily: 'Helvetica-Bold', letterSpacing: 2 },
  nit: { fontSize: 8.5, color: '#64748b', textAlign: 'center', marginTop: 2 },
  parrafo: { fontSize: 10.2, lineHeight: 1.48, textAlign: 'justify', marginTop: 8 },
  item: { flexDirection: 'row', marginTop: 8 },
  num: { width: 18, fontFamily: 'Helvetica-Bold', fontSize: 10.2, lineHeight: 1.48 },
  itemTexto: { flex: 1, fontSize: 10.2, lineHeight: 1.48, textAlign: 'justify' },
  b: { fontFamily: 'Helvetica-Bold' },
  pendiente: { fontFamily: 'Helvetica-Bold', color: '#c2410c' },
  totalCaja: { marginTop: 12, backgroundColor: PETROLEO, color: '#fff', borderRadius: 6, padding: 10, alignItems: 'center' },
  total: { fontSize: 18, fontFamily: 'Helvetica-Bold' },
  letras: { fontSize: 8.5, color: '#e2e8f0', marginTop: 2 },
  firma: { marginTop: 0, width: 240, alignSelf: 'center', alignItems: 'center' },
  linea: { alignSelf: 'stretch', borderTopWidth: 0.8, borderTopColor: '#334155', marginBottom: 4 },
  firmaNombre: { fontSize: 10, fontFamily: 'Helvetica-Bold' },
  firmaDato: { fontSize: 8.5, color: '#475569', marginTop: 1 },
  pie: { marginTop: 10, fontSize: 7, color: '#94a3b8', textAlign: 'center' },
});

export type DatosIglesia = Partial<Record<'nombre_legal' | 'nit' | 'ciudad' | 'resolucion' | 'finalidad' | 'contador_nombre' | 'contador_cedula' | 'contador_tp', string>>;

/** Muestra el dato o, si falta, la palabra PENDIENTE en naranja para que se note. */
function D({ v, falta }: { v?: string | null; falta: string }) {
  return v && v.trim() ? <Text style={s.b}>{v.trim()}</Text> : <Text style={s.pendiente}>[{falta} pendiente]</Text>;
}

export function Certificado({ logo, nombre, documento, anio, total, fechaExpedicion, generadoEn, iglesia }: {
  logo: Buffer | null;
  nombre: string;
  documento: string;
  anio: number;
  total: number;
  fechaExpedicion: string;
  generadoEn: string;
  iglesia: DatosIglesia;
}) {
  const nombreIglesia = iglesia.nombre_legal?.trim() || 'La Ceiba, Iglesia Centro Cristiano';
  const letras = pesosEnLetras(total).toLowerCase().replace(/\s*m\/cte\.?$/, '');
  return (
    <Document title={`Certificado de donaciones ${anio} - ${nombre}`} author={nombreIglesia}>
      <Page size="LETTER" style={s.pagina}>
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        {logo && <Image style={s.marcaAgua} src={{ data: logo, format: 'png' }} fixed />}
        <View style={s.marco}>
          <View style={s.filete}>
            <View>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {logo && <Image style={s.logo} src={{ data: logo, format: 'png' }} />}
            <Text style={s.titulo}>CERTIFICADO DE DONACIONES</Text>
            <Text style={s.subtitulo}>AÑO GRAVABLE {anio}</Text>
            <Text style={s.nit}>{nombreIglesia}{iglesia.nit ? ` · NIT ${iglesia.nit}` : ''}</Text>
            </View>
            <View>

            <Text style={[s.parrafo, { marginTop: 8 }]}>
              En mi calidad de contador público de <Text style={s.b}>{nombreIglesia}</Text>, identificada con NIT{' '}
              <D v={iglesia.nit} falta="NIT" />, certifico que:
            </Text>

            <View style={s.item}>
              <Text style={s.num}>1.</Text>
              <Text style={s.itemTexto}>
                {nombreIglesia} es una entidad religiosa domiciliada en <D v={iglesia.ciudad} falta="ciudad" />, con personería jurídica
                especial reconocida por el Ministerio del Interior mediante <D v={iglesia.resolucion} falta="resolución" />, e inscrita en
                el Registro Público de Entidades Religiosas. Es una entidad no contribuyente del impuesto sobre la renta, conforme al
                artículo 23 del Estatuto Tributario.
              </Text>
            </View>
            <View style={s.item}>
              <Text style={s.num}>2.</Text>
              <Text style={s.itemTexto}>
                La iglesia tiene como finalidad{' '}
                {iglesia.finalidad?.trim() ? <Text>“{iglesia.finalidad.trim().replace(/^["“]|["”]\.?$/g, '')}”.</Text> : <Text style={s.pendiente}>[finalidad pendiente].</Text>}
              </Text>
            </View>
            <View style={s.item}>
              <Text style={s.num}>3.</Text>
              <Text style={s.itemTexto}>
                De acuerdo con los registros contables del año {anio} y la documentación soporte que me fue suministrada por la
                administración, la Iglesia recibió de <Text style={s.b}>{nombre}</Text>, identificado(a) con cédula de ciudadanía
                N.º <Text style={s.b}>{documento}</Text>, donaciones por valor total de <Text style={s.b}>{letras}</Text>{' '}
                (<Text style={s.b}>{cop(total)}</Text>) durante el año {anio}.
              </Text>
            </View>

            <View style={s.totalCaja}>
              <Text style={s.total}>{cop(total)}</Text>
              <Text style={s.letras}>{pesosEnLetras(total)}</Text>
            </View>

            <Text style={s.parrafo}>
              La fuente de información verificada para la emisión de esta certificación corresponde a los soportes emitidos por las
              entidades financieras y a los registros contables de la Iglesia con corte al 31 de diciembre de {anio}.
            </Text>
            <Text style={s.parrafo}>
              En cumplimiento del artículo 2 de la Ley 43 de 1990, mi firma como contador público en las certificaciones se fundamenta
              en los libros de contabilidad.
            </Text>
            <Text style={s.parrafo}>
              La presente certificación se expide por solicitud de la administración de la Iglesia con destino a{' '}
              <Text style={s.b}>{nombre}</Text> y no debe ser utilizada para ningún otro propósito ni distribuida a otros terceros.
              Se expide en <D v={iglesia.ciudad} falta="ciudad" />, el {fechaExpedicion}.
            </Text>

            </View>
            <View>
            <View style={s.firma}>
              <View style={s.linea} />
              {iglesia.contador_nombre?.trim()
                ? <Text style={s.firmaNombre}>{iglesia.contador_nombre.trim()}</Text>
                : <Text style={[s.firmaNombre, { color: '#c2410c' }]}>[Nombre del contador pendiente]</Text>}
              <Text style={s.firmaDato}>Contador público</Text>
              <Text style={s.firmaDato}>
                {iglesia.contador_cedula?.trim() ? `C.C. ${iglesia.contador_cedula.trim()}` : 'C.C. ________'}
                {'   ·   '}
                {iglesia.contador_tp?.trim() ? `T.P. ${iglesia.contador_tp.trim()}` : 'T.P. ________'}
              </Text>
            </View>
            <Text style={s.pie}>Generado el {generadoEn} · Tesorería digital de La Ceiba</Text>
            </View>
          </View>
        </View>
      </Page>
    </Document>
  );
}
