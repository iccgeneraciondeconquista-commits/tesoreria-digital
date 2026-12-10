# Tesorería Digital

Aplicación web para administrar los ingresos, gastos y saldos de cada departamento o ministerio de la iglesia. Cada líder consulta en tiempo real el saldo de su departamento, y Tesorería registra los movimientos con trazabilidad completa.

**Versión 1:** sin flujo de aprobación de gastos. Tesorería registra cada gasto y se descuenta del saldo en ese momento. La base de datos ya tiene los estados necesarios para activar las aprobaciones más adelante.

## Qué hace

| Módulo | Quién lo usa |
| --- | --- |
| Panel general con el saldo de todos los departamentos | Pastor, tesorero, administrador, auditor |
| Vista de un departamento: saldo disponible, recibido, gastado, presupuesto y movimientos | Todos (el líder solo ve el suyo) |
| Registrar ingresos, gastos, traslados, saldos iniciales y ajustes, con soporte adjunto | Todos (el líder solo en su departamento) |
| Historial con filtros y exportación a Excel | Todos, según sus permisos |
| Eliminar (anular) un movimiento con reverso y motivo | Administrador |
| Cierre mensual (congela saldos) y reapertura con motivo | Tesorero o administrador cierra, pastor reabre |
| Auditoría de cada operación con valores antes y después | Pastor, tesorero, administrador, auditor |
| Departamentos, presupuestos anuales y usuarios | Administrador (usuarios) y tesorero |

Disponible = saldo inicial + entradas − salidas. El sistema lo calcula siempre desde los movimientos; nadie lo digita.

## Reglas que la base de datos hace cumplir

- Los movimientos no se pueden editar ni borrar, ni siquiera desde la consola. Un error se corrige anulándolo, lo que crea un reverso enlazado al original.
- Todos los usuarios activos registran ingresos, gastos y traslados (el líder, solo en su departamento). Solo el administrador elimina (anula) movimientos y usuarios. Cada operación queda en la auditoría con el nombre de quien la hizo.
- Un gasto que deja el saldo en negativo se rechaza, salvo que se indique quién autorizó el sobregiro. Esa autorización queda guardada.
- Un mes cerrado no acepta movimientos. Solo el pastor puede reabrirlo, con motivo.
- Cada líder solo ve los departamentos que tiene asignados (seguridad por filas en PostgreSQL).
- Cada operación queda en la bitácora de auditoría con el usuario, la fecha y los valores. La bitácora no se puede modificar.

## Instalación (una sola vez)

### 1. Base de datos en Supabase

1. Cree una cuenta gratuita en [supabase.com](https://supabase.com) y un proyecto nuevo. Región sugerida: São Paulo (`sa-east-1`), la más cercana a Colombia. Guarde la contraseña de la base de datos en un lugar seguro.
2. En el proyecto, abra **SQL Editor**, pegue todo el contenido de `supabase/instalar.sql` y pulse **Run**. Ese archivo une las migraciones de `supabase/migrations`.
3. En **Authentication > Sign In / Providers**, desactive **Allow new users to sign up**. Así solo el administrador crea cuentas.
4. En **Authentication > Users > Add user**, cree su propio usuario con correo y contraseña. **El primer usuario creado queda como administrador.**
5. En **Project Settings > API**, copie `Project URL`, la clave `anon public` y la clave `service_role`. La clave `service_role` es secreta: no la comparta.

### 2. Publicar la aplicación en Vercel

1. Cree una cuenta gratuita en [vercel.com](https://vercel.com) entrando con GitHub.
2. Elija **Add New > Project** e importe el repositorio `tesoreria-digital`.
3. En **Environment Variables** agregue:
   - `NEXT_PUBLIC_SUPABASE_URL`: el Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`: la clave anon public
4. Pulse **Deploy**. En unos minutos tendrá la dirección de la aplicación, por ejemplo `tesoreria-digital.vercel.app`.
5. En Supabase, en **Authentication > URL Configuration**, ponga esa dirección como **Site URL**.

### 3. Primeros pasos dentro de la aplicación

1. Entre con el usuario administrador.
2. En **Administración**, cree los departamentos y los usuarios (pastor, tesorero, líderes y auditor). Asigne a cada líder su departamento. Entregue las contraseñas temporales en persona. Un usuario sin operaciones registradas se puede **Eliminar**; si ya tiene historial, márquelo como **Inactivo**.
3. El tesorero registra el **saldo inicial** de cada departamento con fecha 1 de enero de 2027 y, si aplica, el presupuesto anual.

## Copias de seguridad

- **Plan gratuito de Supabase:** no incluye respaldos automáticos descargables. Una vez al mes, después del cierre, exporte los saldos y el historial a Excel desde la aplicación y guárdelos en el Drive de Tesorería. Supabase también pausa los proyectos gratuitos que pasan 7 días sin uso; con uso semanal no ocurre.
- **Plan Pro de Supabase (unos 25 USD al mes):** respaldos diarios automáticos con restauración. Recomendado cuando la iglesia use el sistema a diario.

## Desarrollo

```bash
cp .env.example .env.local   # y llene los valores
npm install
npm run dev                   # http://localhost:3000
npm run lint                  # revisión de tipos
npm run build
```

### Pruebas de la base de datos

`supabase/tests/pruebas.sql` comprueba las reglas financieras: saldos, sobregiro, prohibición de editar o borrar, anulación con reverso, traslados, cierre y reapertura, visibilidad por departamento y auditoría. Para correrlas en un PostgreSQL 15 o superior vacío:

```bash
createdb tesoreria_pruebas
cat supabase/tests/stub_supabase.sql supabase/migrations/0001_esquema.sql supabase/migrations/0003_usuarios.sql supabase/migrations/0004_permisos_registro.sql supabase/migrations/0005_contrasenas.sql supabase/migrations/0006_saldos_sin_eliminados.sql supabase/migrations/0007_departamentos.sql supabase/migrations/0008_cuentas.sql supabase/migrations/0009_reabrir_admin.sql supabase/migrations/0010_eliminar_cierre.sql supabase/migrations/0011_importar.sql supabase/migrations/0012_siguiente_nivel.sql supabase/migrations/0013_diezmo_persona.sql supabase/migrations/0014_verificar_comprobante.sql supabase/migrations/0015_diezmantes.sql supabase/migrations/0016_datos_iglesia.sql supabase/migrations/0017_impuestos.sql supabase/migrations/0018_arqueo_campanas.sql supabase/migrations/0019_retencion_declarante.sql supabase/tests/pruebas.sql \
  | psql -d tesoreria_pruebas -v ON_ERROR_STOP=1
```

Debe terminar con `TODAS LAS PRUEBAS PASARON`.

## Tecnología

Next.js 15 (App Router) y TypeScript para la aplicación web; Supabase (PostgreSQL, autenticación y almacenamiento) para los datos; Vercel para publicarla.
