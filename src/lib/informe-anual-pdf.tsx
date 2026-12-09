import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer';
import { cop } from './formato';

const PETROLEO = '#14384d';
const NARANJA = '#e0892c';
const VERDE = '#1b75a3';
const SALIDA = '#c96a12';
const MESES_CORTOS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const s = StyleSheet.create({
  pagina: { padding: 36, paddingBottom: 56, fontSize: 9.5, fontFamily: 'Helvetica', color: '#0f172a' },
  portada: { backgroundColor: PETROLEO, color: '#ffffff', borderRadius: 10, padding: 22, marginBottom: 16, flexDirection: 'row', alignItems: 'center' },
  logoCaja: { backgroundColor: '#ffffff', borderRadius: 8, padding: 6, marginRight: 16 },
  logo: { width: 70 },
  eyebrow: { fontSize: 9, color: '#ffc98a', fontFamily: 'Helvetica-Bold', letterSpacing: 1 },
  titulo: { fontSize: 22, fontFamily: 'Helvetica-Bold', marginTop: 4 },
  sub: { fontSize: 10, color: '#cbd5e1', marginTop: 3 },
  cifras: { flexDirection: 'row', marginBottom: 16 },
  cifra: { flex: 1, borderRadius: 6, padding: 10, marginRight: 8, backgroundColor: '#f1f5f7' },
  cifraUlt: { flex: 1, borderRadius: 6, padding: 10, backgroundColor: NARANJA, color: '#ffffff' },
  cifraT: { fontSize: 8, color: '#64748b', marginBottom: 4 },
  cifraTB: { fontSize: 8, color: '#fff4e5', marginBottom: 4 },
  cifraV: { fontSize: 13, fontFamily: 'Helvetica-Bold' },
  seccion: { fontSize: 12, fontFamily: 'Helvetica-Bold', color: PETROLEO, marginTop: 10, marginBottom: 6, borderLeftWidth: 3, borderLeftColor: NARANJA, paddingLeft: 6 },
  grafica: { flexDirection: 'row', alignItems: 'flex-end', height: 120, borderBottomWidth: 0.8, borderBottomColor: '#94a3b8', marginBottom: 3 },
  mes: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center' },
  barra: { width: 9, marginHorizontal: 1, borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  etqMeses: { flexDirection: 'row', marginBottom: 4 },
  etqMes: { flex: 1, textAlign: 'center', fontSize: 7.5, color: '#64748b' },
  leyenda: { flexDirection: 'row', marginBottom: 6, fontSize: 8, color: '#475569' },
  cuadro: { width: 8, height: 8, marginRight: 4, marginLeft: 10 },
  fila: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: '#e2e8f0', paddingVertical: 4 },
  cab: { flexDirection: 'row', backgroundColor: PETROLEO, color: '#ffffff', paddingVertical: 4, fontFamily: 'Helvetica-Bold', fontSize: 8.5 },
  total: { flexDirection: 'row', paddingVertical: 5, fontFamily: 'Helvetica-Bold', borderTopWidth: 1, borderTopColor: PETROLEO },
  num: { textAlign: 'right' },
  dos: { flexDirection: 'row' },
  col: { flex: 1, marginRight: 12 },
  firmas: { flexDirection: 'row', marginTop: 40 },
  firma: { flex: 1, marginHorizontal: 24, borderTopWidth: 0.8, borderTopColor: '#334155', paddingTop: 4, textAlign: 'center', color: '#475569' },
  pie: { position: 'absolute', bottom: 22, left: 36, right: 36, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: '#94a3b8' },
  vacio: { color: '#64748b', paddingVertical: 6 },
});

export type FilaDep = { nombre: string; inicial: number; entradas: number; salidas: number; final: number };
export type Par = { nombre: string; valor: number; extra?: string };

export function InformeAnual(p: {
  logo: Buffer | null;
  anio: number;
  alcance: string;
  departamentos: FilaDep[];
  meses: { entradas: number; salidas: number }[];
  ofrendas: Par[];
  cultos: Par[];
  categorias: Par[];
  proveedores: Par[];
  generadoPor: string;
  generadoEn: string;
}) {
  const t = p.departamentos.reduce(
    (a, r) => ({ inicial: a.inicial + r.inicial, entradas: a.entradas + r.entradas, salidas: a.salidas + r.salidas, final: a.final + r.final }),
    { inicial: 0, entradas: 0, salidas: 0, final: 0 },
  );
  const max = Math.max(1, ...p.meses.flatMap((m) => [m.entradas, m.salidas]));
  const tabla = (filas: Par[], titulo: string, vacio: string) => (
    <View>
      <View style={s.cab}><Text style={{ flex: 3, paddingLeft: 4 }}>{titulo}</Text><Text style={[{ flex: 2, paddingRight: 4 }, s.num]}>Valor</Text></View>
      {filas.length === 0 && <Text style={s.vacio}>{vacio}</Text>}
      {filas.map((f) => (
        <View key={f.nombre} style={s.fila} wrap={false}>
          <Text style={{ flex: 3, paddingLeft: 4 }}>{f.nombre}{f.extra ? `  (${f.extra})` : ''}</Text>
          <Text style={[{ flex: 2, paddingRight: 4 }, s.num]}>{cop(f.valor)}</Text>
        </View>
      ))}
    </View>
  );

  return (
    <Document title={`Informe anual ${p.anio} - ${p.alcance}`} author="La Ceiba, Iglesia Centro Cristiano">
      <Page size="LETTER" style={s.pagina}>
        <View style={s.portada}>
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          {p.logo && <View style={s.logoCaja}><Image style={s.logo} src={{ data: p.logo, format: 'png' }} /></View>}
          <View>
            <Text style={s.eyebrow}>LA CEIBA · IGLESIA CENTRO CRISTIANO</Text>
            <Text style={s.titulo}>Informe anual de tesorería {p.anio}</Text>
            <Text style={s.sub}>{p.alcance}</Text>
          </View>
        </View>

        <View style={s.cifras}>
          <View style={s.cifra}><Text style={s.cifraT}>Saldo al iniciar el año</Text><Text style={s.cifraV}>{cop(t.inicial)}</Text></View>
          <View style={s.cifra}><Text style={s.cifraT}>Entradas del año</Text><Text style={[s.cifraV, { color: VERDE }]}>{cop(t.entradas)}</Text></View>
          <View style={s.cifra}><Text style={s.cifraT}>Salidas del año</Text><Text style={[s.cifraV, { color: SALIDA }]}>{cop(t.salidas)}</Text></View>
          <View style={s.cifraUlt}><Text style={s.cifraTB}>Saldo al cerrar el año</Text><Text style={s.cifraV}>{cop(t.final)}</Text></View>
        </View>

        <Text style={s.seccion}>Entradas y salidas por mes</Text>
        <View style={s.leyenda}>
          <View style={[s.cuadro, { backgroundColor: VERDE, marginLeft: 0 }]} /><Text>Entradas</Text>
          <View style={[s.cuadro, { backgroundColor: SALIDA }]} /><Text>Salidas</Text>
        </View>
        <View style={s.grafica}>
          {p.meses.map((m, i) => (
            <View key={i} style={s.mes}>
              <View style={[s.barra, { height: (m.entradas / max) * 115, backgroundColor: VERDE }]} />
              <View style={[s.barra, { height: (m.salidas / max) * 115, backgroundColor: SALIDA }]} />
            </View>
          ))}
        </View>
        <View style={s.etqMeses}>{MESES_CORTOS.map((m) => <Text key={m} style={s.etqMes}>{m}</Text>)}</View>

        <Text style={s.seccion}>Resumen por departamento</Text>
        <View style={s.cab}>
          <Text style={{ flex: 3, paddingLeft: 4 }}>Departamento</Text>
          <Text style={[{ flex: 2 }, s.num]}>Saldo inicial</Text>
          <Text style={[{ flex: 2 }, s.num]}>Entradas</Text>
          <Text style={[{ flex: 2 }, s.num]}>Salidas</Text>
          <Text style={[{ flex: 2, paddingRight: 4 }, s.num]}>Saldo final</Text>
        </View>
        {p.departamentos.map((d) => (
          <View key={d.nombre} style={s.fila} wrap={false}>
            <Text style={{ flex: 3, paddingLeft: 4 }}>{d.nombre}</Text>
            <Text style={[{ flex: 2 }, s.num]}>{cop(d.inicial)}</Text>
            <Text style={[{ flex: 2, color: VERDE }, s.num]}>{cop(d.entradas)}</Text>
            <Text style={[{ flex: 2 }, s.num]}>{cop(d.salidas)}</Text>
            <Text style={[{ flex: 2, paddingRight: 4, fontFamily: 'Helvetica-Bold' }, s.num]}>{cop(d.final)}</Text>
          </View>
        ))}
        <View style={s.total}>
          <Text style={{ flex: 3, paddingLeft: 4 }}>Total</Text>
          <Text style={[{ flex: 2 }, s.num]}>{cop(t.inicial)}</Text>
          <Text style={[{ flex: 2 }, s.num]}>{cop(t.entradas)}</Text>
          <Text style={[{ flex: 2 }, s.num]}>{cop(t.salidas)}</Text>
          <Text style={[{ flex: 2, paddingRight: 4 }, s.num]}>{cop(t.final)}</Text>
        </View>

        <View style={s.dos} wrap={false}>
          <View style={s.col}>
            <Text style={s.seccion}>Ofrendas y diezmos</Text>
            {tabla(p.ofrendas, 'Concepto', 'Sin ofrendas registradas por culto.')}
          </View>
          <View style={[s.col, { marginRight: 0 }]}>
            <Text style={s.seccion}>Por culto</Text>
            {tabla(p.cultos, 'Culto', 'Sin registros por culto.')}
          </View>
        </View>

        <View style={s.dos} wrap={false}>
          <View style={s.col}>
            <Text style={s.seccion}>En qué se gastó</Text>
            {tabla(p.categorias, 'Categoría', 'Sin gastos.')}
          </View>
          <View style={[s.col, { marginRight: 0 }]}>
            <Text style={s.seccion}>Principales proveedores</Text>
            {tabla(p.proveedores, 'Proveedor', 'Sin proveedores registrados.')}
          </View>
        </View>

        <View style={s.firmas} wrap={false}>
          <Text style={s.firma}>Tesorería</Text>
          <Text style={s.firma}>Pastor</Text>
          <Text style={s.firma}>Revisor</Text>
        </View>

        <View style={s.pie} fixed>
          <Text>Generado por {p.generadoPor} el {p.generadoEn}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}
