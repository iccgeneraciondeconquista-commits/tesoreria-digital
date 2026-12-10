import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { cop } from './formato';
import { pesosEnLetras } from './numero-letras';
import { contrapartida, cuentaDinero, cuentaRetencion } from './puc';

const PETROLEO = '#14384d';
const NARANJA = '#e0892c';
const GRIS = '#64748b';
const LINEA = '#94a3b8';
const s = StyleSheet.create({
  pagina: { padding: 30, fontSize: 9, fontFamily: 'Helvetica', color: '#0f172a' },
  marcaAgua: { position: 'absolute', width: 260, top: 250, left: 176, opacity: 0.045 },
  // Encabezado
  cabecera: { flexDirection: 'row', borderWidth: 1, borderColor: PETROLEO, borderRadius: 4 },
  marca: { flex: 1, flexDirection: 'row', alignItems: 'center', padding: 10 },
  logo: { width: 62, marginRight: 12 },
  iglesia: { fontSize: 14, fontFamily: 'Helvetica-Bold', color: PETROLEO },
  sub: { fontSize: 8.5, color: GRIS, marginTop: 2 },
  docCaja: { width: 190, borderLeftWidth: 1, borderLeftColor: PETROLEO },
  docTipo: { backgroundColor: PETROLEO, color: '#fff', fontFamily: 'Helvetica-Bold', fontSize: 11, textAlign: 'center', paddingVertical: 7 },
  docNumero: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: NARANJA, textAlign: 'center', paddingVertical: 6 },
  fechaFila: { flexDirection: 'row', borderTopWidth: 1, borderTopColor: PETROLEO },
  fechaCelda: { flex: 1, alignItems: 'center', paddingVertical: 3, borderRightWidth: 0.6, borderRightColor: LINEA },
  fechaEt: { fontSize: 6.5, color: GRIS },
  fechaVal: { fontSize: 10, fontFamily: 'Helvetica-Bold', marginTop: 1 },
  // Cuadro de datos
  bloque: { marginTop: 10, borderWidth: 1, borderColor: PETROLEO, borderRadius: 4 },
  fila: { flexDirection: 'row', borderBottomWidth: 0.6, borderBottomColor: LINEA },
  filaUlt: { flexDirection: 'row' },
  celda: { flex: 1, paddingVertical: 5, paddingHorizontal: 8 },
  celdaBorde: { borderLeftWidth: 0.6, borderLeftColor: LINEA },
  et: { fontSize: 6.8, color: GRIS, textTransform: 'uppercase', letterSpacing: 0.4 },
  val: { fontSize: 9.5, fontFamily: 'Helvetica-Bold', marginTop: 2 },
  valorGrande: { fontSize: 15, fontFamily: 'Helvetica-Bold', color: PETROLEO, marginTop: 1 },
  marcaX: { flexDirection: 'row', alignItems: 'center', marginRight: 12, marginTop: 3 },
  cuadrito: { width: 9, height: 9, borderWidth: 0.8, borderColor: '#334155', marginRight: 4, alignItems: 'center', justifyContent: 'center' },
  x: { fontSize: 7, fontFamily: 'Helvetica-Bold', lineHeight: 1 },
  // Asiento contable
  tituloSec: { marginTop: 12, marginBottom: 4, fontSize: 8.5, fontFamily: 'Helvetica-Bold', color: PETROLEO, letterSpacing: 0.5 },
  tabla: { borderWidth: 1, borderColor: PETROLEO, borderRadius: 4 },
  th: { flexDirection: 'row', backgroundColor: PETROLEO, color: '#fff', fontFamily: 'Helvetica-Bold', fontSize: 7.5 },
  tr: { flexDirection: 'row', borderBottomWidth: 0.6, borderBottomColor: LINEA },
  tot: { flexDirection: 'row', backgroundColor: '#f1f6f8', fontFamily: 'Helvetica-Bold' },
  cCod: { width: 62, padding: 5 },
  cCta: { flex: 1.4, padding: 5 },
  cDet: { flex: 1.2, padding: 5 },
  cDeb: { width: 82, padding: 5, textAlign: 'right' },
  cCre: { width: 82, padding: 5, textAlign: 'right' },
  // Firmas
  firmas: { flexDirection: 'row', marginTop: 12, borderWidth: 1, borderColor: PETROLEO, borderRadius: 4 },
  firma: { flex: 1, height: 74, padding: 6, justifyContent: 'space-between' },
  firmaBorde: { borderLeftWidth: 0.6, borderLeftColor: LINEA },
  firmaNombre: { fontSize: 7.5, color: '#334155', borderTopWidth: 0.6, borderTopColor: '#334155', paddingTop: 2 },
  anulado: { marginTop: 10, padding: 7, borderRadius: 4, backgroundColor: '#fde8e8', color: '#b42318', fontFamily: 'Helvetica-Bold', textAlign: 'center' },
  // Verificación
  verifica: { flexDirection: 'row', alignItems: 'center', marginTop: 12, padding: 8, borderRadius: 4, backgroundColor: '#f1f6f8', borderLeftWidth: 3, borderLeftColor: NARANJA },
  qr: { width: 56, height: 56, marginRight: 10 },
  verCodigo: { fontSize: 13, fontFamily: 'Helvetica-Bold', color: PETROLEO, letterSpacing: 1.5, marginTop: 1 },
  pie: { marginTop: 8, fontSize: 7, color: '#94a3b8', textAlign: 'center' },
});

export type DatosComprobante = {
  numero: string;
  entrada: boolean;
  fecha: string; // dd/mm/aaaa
  monto: number;
  departamento: string;
  concepto: string;
  tipo: string; // nombre legible
  tipoMov?: string; // código interno (ingreso, gasto, ...)
  categoria: string | null;
  cuenta: string | null;
  tipoCuenta?: string | null;
  registro: string;
  registradoEn: string;
  eliminado: string | null;
  beneficiario?: string | null;
  contaron?: string[] | null;
  diezmoDe?: string | null;
  tercero?: string | null;
  terceroDoc?: string | null;
  culto?: string | null;
  retencion?: { valor: number; tarifa: number; concepto: string } | null;
};

export type Verificacion = { codigo: string; url: string; qr: Buffer | null };

function Dato({ et, children, flex = 1, borde = false }: { et: string; children: React.ReactNode; flex?: number; borde?: boolean }) {
  return (
    <View style={[s.celda, { flex }, borde ? s.celdaBorde : {}]}>
      <Text style={s.et}>{et}</Text>
      {typeof children === 'string' ? <Text style={s.val}>{children}</Text> : children}
    </View>
  );
}

function Marca({ si, texto }: { si: boolean; texto: string }) {
  return (
    <View style={s.marcaX}>
      <View style={s.cuadrito}>{si ? <Text style={s.x}>X</Text> : null}</View>
      <Text>{texto}</Text>
    </View>
  );
}

export function Comprobante({ logo, d, generadoEn, verificacion }: { logo: Buffer | null; d: DatosComprobante; generadoEn: string; verificacion?: Verificacion | null }) {
  const titulo = d.entrada ? 'COMPROBANTE DE INGRESO' : 'COMPROBANTE DE EGRESO';
  const [dia, mes, anio] = d.fecha.split('/');
  const dinero = cuentaDinero(d.tipoCuenta, d.cuenta);
  const otra = contrapartida(d.tipoMov ?? (d.entrada ? 'ingreso' : 'gasto'), d.categoria, d.entrada);
  const terceroNombre = d.tercero ?? (d.entrada ? (d.contaron?.length ? `Ofrendas del culto${d.culto ? ` · ${d.culto}` : ''}` : null) : d.beneficiario ?? null);
  const detalle = terceroNombre ? `${terceroNombre}${d.terceroDoc ? ` · ${/^[A-Z]{2,3} /.test(d.terceroDoc) ? '' : 'C.C. '}${d.terceroDoc}` : ''}` : d.departamento;
  const ret = !d.entrada && d.retencion?.valor ? d.retencion : null;
  // Ingreso: débito a caja/bancos y crédito al ingreso. Egreso: al revés.
  const asiento = d.entrada
    ? [
        { cta: dinero, det: d.departamento, deb: d.monto, cre: 0 },
        { cta: otra, det: detalle, deb: 0, cre: d.monto },
      ]
    : [
        { cta: otra, det: detalle, deb: d.monto, cre: 0 },
        ...(ret ? [{ cta: cuentaRetencion(d.retencion!.concepto), det: `${terceroNombre ?? ''} · ${String(ret.tarifa).replace('.', ',')} %`, deb: 0, cre: ret.valor }] : []),
        { cta: dinero, det: d.departamento, deb: 0, cre: d.monto - (ret?.valor ?? 0) },
      ];
  const efectivo = !d.tipoCuenta || d.tipoCuenta === 'efectivo';

  return (
    <Document title={`${titulo} ${d.numero}`} author="La Ceiba, Iglesia Centro Cristiano">
      <Page size="LETTER" style={s.pagina}>
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        {logo && <Image style={s.marcaAgua} src={{ data: logo, format: 'png' }} fixed />}

        <View style={s.cabecera}>
          <View style={s.marca}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {logo && <Image style={s.logo} src={{ data: logo, format: 'png' }} />}
            <View>
              <Text style={s.iglesia}>La Ceiba, Iglesia Centro Cristiano</Text>
              <Text style={s.sub}>Tesorería · Entidad sin ánimo de lucro</Text>
              <Text style={s.sub}>Centro de costo: {d.departamento}</Text>
            </View>
          </View>
          <View style={s.docCaja}>
            <Text style={s.docTipo}>{titulo}</Text>
            <Text style={s.docNumero}>N.º {d.numero}</Text>
            <View style={s.fechaFila}>
              {[['DÍA', dia], ['MES', mes], ['AÑO', anio]].map(([e, v], i) => (
                <View key={e} style={[s.fechaCelda, i === 2 ? { borderRightWidth: 0 } : {}]}>
                  <Text style={s.fechaEt}>{e}</Text>
                  <Text style={s.fechaVal}>{v}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        <View style={s.bloque}>
          <View style={s.fila}>
            <Dato et={d.entrada ? 'Recibido de' : 'Pagado a'} flex={2.2}>{terceroNombre ?? '—'}</Dato>
            <Dato et="C.C. / NIT" borde>{d.terceroDoc ?? '—'}</Dato>
          </View>
          <View style={s.fila}>
            <Dato et="La suma de (en letras)" flex={2.2}>{pesosEnLetras(d.monto)}</Dato>
            <Dato et="Valor" borde><Text style={s.valorGrande}>{cop(d.monto)}</Text></Dato>
          </View>
          {ret && (
            <View style={s.fila}>
              <Dato et={`Retención en la fuente · ${ret.concepto} (${String(ret.tarifa).replace('.', ',')} %)`} flex={2.2}>{`Menos ${cop(ret.valor)}`}</Dato>
              <Dato et="Neto pagado" borde><Text style={s.valorGrande}>{cop(d.monto - ret.valor)}</Text></Dato>
            </View>
          )}
          <View style={s.fila}>
            <Dato et="Por concepto de" flex={2.2}>{d.concepto}</Dato>
            <Dato et="Clase" borde>{d.categoria ? `${d.tipo} · ${d.categoria}` : d.tipo}</Dato>
          </View>
          <View style={s.filaUlt}>
            <Dato et="Forma de pago" flex={2.2}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                <Marca si={efectivo} texto="Efectivo" />
                <Marca si={!efectivo} texto="Transferencia / consignación" />
                <Marca si={false} texto="Cheque" />
              </View>
            </Dato>
            <Dato et={d.entrada ? 'Ingresó a' : 'Salió de'} borde>{d.cuenta ?? '—'}</Dato>
          </View>
        </View>

        <Text style={s.tituloSec}>IMPUTACIÓN CONTABLE</Text>
        <View style={s.tabla}>
          <View style={s.th}>
            <Text style={s.cCod}>CÓDIGO</Text>
            <Text style={s.cCta}>CUENTA</Text>
            <Text style={s.cDet}>TERCERO / DETALLE</Text>
            <Text style={s.cDeb}>DÉBITO</Text>
            <Text style={s.cCre}>CRÉDITO</Text>
          </View>
          {asiento.map((a, i) => (
            <View key={i} style={s.tr}>
              <Text style={s.cCod}>{a.cta.codigo}</Text>
              <Text style={s.cCta}>{a.cta.nombre}</Text>
              <Text style={s.cDet}>{a.det}</Text>
              <Text style={s.cDeb}>{a.deb ? cop(a.deb) : ''}</Text>
              <Text style={s.cCre}>{a.cre ? cop(a.cre) : ''}</Text>
            </View>
          ))}
          <View style={s.tot}>
            <Text style={s.cCod} />
            <Text style={s.cCta}>SUMAS IGUALES</Text>
            <Text style={s.cDet} />
            <Text style={s.cDeb}>{cop(d.monto)}</Text>
            <Text style={s.cCre}>{cop(d.monto)}</Text>
          </View>
        </View>

        {d.eliminado && <Text style={s.anulado}>ANULADO · {d.eliminado}</Text>}

        <View style={s.firmas}>
          {[
            ['Elaboró', d.registro],
            ['Revisó', ''],
            ['Aprobó', ''],
            d.contaron?.length
              ? ['Contaron', d.contaron.join(' y ')]
              : [d.entrada ? 'Entregó (firma y C.C.)' : 'Recibí conforme (firma y C.C.)', terceroNombre ?? ''],
          ].map(([rol, nombre], i) => (
            <View key={rol} style={[s.firma, i ? s.firmaBorde : {}]}>
              <Text style={s.et}>{rol}</Text>
              <Text style={s.firmaNombre}>{nombre || ' '}</Text>
            </View>
          ))}
        </View>

        {verificacion && (
          <View style={s.verifica}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {verificacion.qr && <Image style={s.qr} src={{ data: verificacion.qr, format: 'png' }} />}
            <View style={{ flex: 1 }}>
              <Text style={s.et}>Código de verificación</Text>
              <Text style={s.verCodigo}>{verificacion.codigo}</Text>
              <Text style={{ fontSize: 7.5, color: '#475569', marginTop: 2 }}>
                Escanee el código o entre a {verificacion.url.replace(/^https?:\/\//, '').split('?')[0]} para comprobar que este documento es auténtico.
              </Text>
            </View>
          </View>
        )}
        <Text style={s.pie}>Registrado por {d.registro} el {d.registradoEn} · Generado el {generadoEn} · Tesorería digital de La Ceiba</Text>
      </Page>
    </Document>
  );
}
