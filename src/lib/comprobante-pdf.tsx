import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { cop } from './formato';
import { pesosEnLetras } from './numero-letras';

const PETROLEO = '#14384d';
const NARANJA = '#e0892c';
const s = StyleSheet.create({
  pagina: { padding: 36, fontSize: 10, fontFamily: 'Helvetica', color: '#0f172a' },
  marco: { borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 22 },
  cabecera: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: NARANJA, paddingBottom: 12, marginBottom: 16 },
  logo: { width: 58, marginRight: 14 },
  iglesia: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: PETROLEO },
  subtitulo: { fontSize: 9.5, color: '#64748b', marginTop: 2 },
  numeroCaja: { marginLeft: 'auto', alignItems: 'flex-end' },
  tipoDoc: { fontSize: 13, fontFamily: 'Helvetica-Bold', color: PETROLEO },
  numero: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: NARANJA, marginTop: 2 },
  montoCaja: { backgroundColor: PETROLEO, color: '#ffffff', borderRadius: 6, padding: 12, marginBottom: 14 },
  montoTitulo: { fontSize: 8.5, color: '#cbd5e1', marginBottom: 3 },
  monto: { fontSize: 20, fontFamily: 'Helvetica-Bold' },
  letras: { fontSize: 9, marginTop: 4, color: '#e2e8f0' },
  fila: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: '#e2e8f0', paddingVertical: 7 },
  etiqueta: { width: 150, color: '#64748b' },
  valor: { flex: 1, fontFamily: 'Helvetica-Bold' },
  anulado: { marginTop: 12, padding: 8, borderRadius: 4, backgroundColor: '#fde8e8', color: '#b42318', fontFamily: 'Helvetica-Bold', textAlign: 'center' },
  firmas: { flexDirection: 'row', marginTop: 56 },
  firma: { flex: 1, marginHorizontal: 16, borderTopWidth: 0.8, borderTopColor: '#334155', paddingTop: 4, textAlign: 'center', color: '#475569', fontSize: 9 },
  marcaAgua: { position: 'absolute', width: 260, top: 210, left: 150, opacity: 0.05 },
  firmaCaja: { flex: 1, marginHorizontal: 14, alignItems: 'center' },
  firmaLinea: { alignSelf: 'stretch', borderTopWidth: 0.8, borderTopColor: '#334155', marginBottom: 4 },
  firmaRol: { fontSize: 9, color: '#334155', fontFamily: 'Helvetica-Bold' },
  firmaNombre: { fontSize: 8, color: '#64748b', marginTop: 1, textAlign: 'center' },
  verifica: { flexDirection: 'row', alignItems: 'center', marginTop: 26, padding: 10, borderRadius: 6, backgroundColor: '#f1f6f8', borderLeftWidth: 3, borderLeftColor: NARANJA },
  qr: { width: 64, height: 64, marginRight: 12 },
  verTitulo: { fontSize: 8.5, color: '#64748b' },
  verCodigo: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: PETROLEO, letterSpacing: 1.5, marginTop: 2 },
  verUrl: { fontSize: 8, color: '#475569', marginTop: 3 },
  pie: { marginTop: 18, fontSize: 7.5, color: '#94a3b8', textAlign: 'center' },
});

export type DatosComprobante = {
  numero: string;
  entrada: boolean;
  fecha: string;
  monto: number;
  departamento: string;
  concepto: string;
  tipo: string;
  categoria: string | null;
  cuenta: string | null;
  registro: string;
  registradoEn: string;
  eliminado: string | null;
  beneficiario?: string | null;
  contaron?: string[] | null;
  diezmoDe?: string | null;
};

export type Verificacion = { codigo: string; url: string; qr: Buffer | null };

function Firma({ rol, nombre }: { rol: string; nombre?: string | null }) {
  return (
    <View style={s.firmaCaja}>
      <View style={s.firmaLinea} />
      <Text style={s.firmaRol}>{rol}</Text>
      {nombre ? <Text style={s.firmaNombre}>{nombre}</Text> : null}
    </View>
  );
}

export function Comprobante({ logo, d, generadoEn, verificacion }: { logo: Buffer | null; d: DatosComprobante; generadoEn: string; verificacion?: Verificacion | null }) {
  const titulo = d.entrada ? 'Recibo de caja' : 'Comprobante de egreso';
  const filas: [string, string | null][] = [
    ['Fecha', d.fecha],
    [d.entrada ? 'Recibido para' : 'Pagado por', d.departamento],
    ['Pagado a', d.entrada ? null : d.beneficiario ?? null],
    ['Diezmo de', d.diezmoDe ?? null],
    ['Contaron', d.contaron?.length ? d.contaron.join(' y ') : null],
    ['Concepto', d.concepto],
    ['Tipo', d.tipo],
    ['Categoría', d.categoria],
    [d.entrada ? 'Entró a' : 'Salió de', d.cuenta],
    ['Registrado por', `${d.registro} · ${d.registradoEn}`],
  ];
  return (
    <Document title={`${titulo} ${d.numero}`} author="La Ceiba, Iglesia Centro Cristiano">
      <Page size="LETTER" style={s.pagina}>
        <View style={s.marco}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          {logo && <Image style={s.marcaAgua} src={{ data: logo, format: 'png' }} fixed />}
          <View style={s.cabecera}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {logo && <Image style={s.logo} src={{ data: logo, format: 'png' }} />}
            <View>
              <Text style={s.iglesia}>La Ceiba</Text>
              <Text style={s.subtitulo}>Iglesia Centro Cristiano · Tesorería</Text>
            </View>
            <View style={s.numeroCaja}>
              <Text style={s.tipoDoc}>{titulo}</Text>
              <Text style={s.numero}>N.º {d.numero}</Text>
            </View>
          </View>

          <View style={s.montoCaja}>
            <Text style={s.montoTitulo}>{d.entrada ? 'Valor recibido' : 'Valor pagado'}</Text>
            <Text style={s.monto}>{cop(d.monto)}</Text>
            <Text style={s.letras}>{pesosEnLetras(d.monto)}</Text>
          </View>

          {filas
            .filter(([, v]) => v)
            .map(([e, v]) => (
              <View key={e} style={s.fila}>
                <Text style={s.etiqueta}>{e}</Text>
                <Text style={s.valor}>{v}</Text>
              </View>
            ))}

          {d.eliminado && <Text style={s.anulado}>ELIMINADO · {d.eliminado}</Text>}

          <View style={s.firmas}>
            {d.contaron?.length ? (
              <>
                {d.contaron.map((n) => <Firma key={n} rol="Contó" nombre={n} />)}
                <Firma rol="Tesorería" nombre={d.registro} />
              </>
            ) : (
              <>
                {d.entrada
                  ? <Firma rol="Entregó" nombre={d.diezmoDe} />
                  : <Firma rol="Recibí conforme" nombre={d.beneficiario} />}
                <Firma rol="Tesorería" nombre={d.registro} />
                <Firma rol="Aprobó" />
              </>
            )}
          </View>

          {verificacion && (
            <View style={s.verifica}>
              {/* eslint-disable-next-line jsx-a11y/alt-text */}
              {verificacion.qr && <Image style={s.qr} src={{ data: verificacion.qr, format: 'png' }} />}
              <View>
                <Text style={s.verTitulo}>Código de verificación</Text>
                <Text style={s.verCodigo}>{verificacion.codigo}</Text>
                <Text style={s.verUrl}>Escanee el código o entre a {verificacion.url.replace(/^https?:\/\//, '').split('?')[0]} para comprobar que este documento es auténtico.</Text>
              </View>
            </View>
          )}
          <Text style={s.pie}>Generado el {generadoEn} · Tesorería digital de La Ceiba</Text>
        </View>
      </Page>
    </Document>
  );
}
