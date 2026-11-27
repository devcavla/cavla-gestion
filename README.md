# CAVLA · Sistema de gestión

Backoffice / ERP del **Club Andino Villa La Angostura**. Centraliza:

- áreas;
- profesores, con su ficha por área;
- socios;
- grupos y horarios, con **asistencia**;
- **inventario por área**;
- **reservas del Refugio Dormilón**;
- **parcelas de Barlovento**, sobre un mapa;
- pagos (manuales y, más adelante, Mercado Pago);
- documentación (en S3);
- usuarios con roles y permisos.

Áreas: **Sede Centro** (Funcional, Stretching, Acrobungee, Escalada deportiva y Parkour) · Andinismo · Barlovento · Colonia Verano · Colonia Invierno · Náutica · Dormilón · Escuela de Ski/Snowboard · Refugio Yeti.

---

## Índice

1. [Stack](#stack)
2. [Requisitos](#requisitos)
3. [Levantar el entorno local](#levantar-el-entorno-local)
4. [Variables de entorno](#variables-de-entorno)
5. [Comandos](#comandos)
6. [Usuarios, roles y permisos](#usuarios-roles-y-permisos)
7. [Módulos](#módulos)
8. [Arquitectura y estructura del código](#arquitectura-y-estructura-del-código)
9. [Healthchecks](#healthchecks)
10. [Tests](#tests)
11. [Seguridad](#seguridad)
12. [Deploy a producción](#deploy-a-producción)
13. [Problemas frecuentes](#problemas-frecuentes)
14. [Roadmap](#roadmap)

---

## Stack

| Capa | Tecnología |
|---|---|
| App (UI y servidor) | Next.js 16 (App Router, Server Actions) + React 19 + TypeScript |
| Estilos | Tailwind CSS 4, con los colores del logo CAVLA (azul `#2f4fa8` y naranja `#e07b2a`) |
| Base de datos | PostgreSQL 16 + Prisma ORM 6 |
| Archivos | AWS S3; en local se usa MinIO, que es compatible con S3 |
| Auth | JWT propio (`jose`) en una cookie httpOnly y contraseñas con bcrypt |
| Tests | Vitest |

## Requisitos

- **Node.js 22** (la versión está fijada en `.nvmrc`: con nvm basta `nvm use`).
- **pnpm 9**: `npm i -g pnpm`.
- **Docker Desktop** para las opciones A y B. La opción C funciona sin Docker.

> **¿Hace falta un "venv"?** No. En Node, `node_modules` ya es local al proyecto, igual que un venv de Python: nada se instala globalmente. La versión del intérprete se fija con `.nvmrc` y `engines` en `package.json`.

## Levantar el entorno local

Hay tres formas. Para desarrollar conviene la **A**. La **B** sirve para probar la app tal cual corre en producción. La **C** es para no usar Docker.

### Pasos comunes

```bash
nvm use                    # Node 22 (opcional si ya lo tenés)
pnpm install
cp .env.example .env
#    Editá .env y completá como mínimo:
#    - SESSION_SECRET      → openssl rand -base64 48
#    - SEED_ADMIN_PASSWORD → contraseña del admin inicial (mín. 10 caracteres)
```

### A) App en tu máquina + Postgres/MinIO en Docker (recomendada)

```bash
pnpm infra:up              # Postgres :5432 + MinIO :9000/:9001 + bucket privado
docker compose ps          # esperar a que db y minio figuren como "healthy"
pnpm db:migrate            # crea las tablas (aplica prisma/migrations)
pnpm db:seed               # roles, áreas, instalaciones y usuario admin
pnpm dev                   # http://localhost:3000 (con recarga en caliente)
```

### B) Todo en Docker (igual que en producción)

```bash
pnpm docker:up             # = docker compose --profile app up -d --build
```

Buildea la imagen, levanta Postgres y MinIO, corre las migraciones y el seed en un contenedor aparte (`migrate`) y después arranca la app en http://localhost:3000. Para ver los logs: `docker compose logs -f app`.

### C) Sin Docker (Homebrew en macOS)

```bash
brew install postgresql@16 minio/stable/minio minio/stable/mc
brew services start postgresql@16
createuser -s cavla && psql -d postgres -c "ALTER USER cavla PASSWORD 'cavla'" && createdb -O cavla cavla
minio server ~/minio-data --console-address :9001 &          # S3 local
mc alias set local http://localhost:9000 minioadmin minioadmin && mc mb local/cavla-files
pnpm db:migrate && pnpm db:seed && pnpm dev
```

También se puede apuntar `.env` a un Postgres y un S3 que ya existan (por ejemplo, en AWS).

### Entrar

Abrí http://localhost:3000 y entrá con `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`. Caés en el **dashboard** (`/admin`). Está vacío hasta que cargues profesores, socios y grupos. Las áreas ya vienen creadas por el seed.

| Servicio | URL | Credenciales |
|---|---|---|
| App | http://localhost:3000 | admin del seed |
| Consola de MinIO (ver archivos subidos) | http://localhost:9001 | `minioadmin` / `minioadmin` |
| Prisma Studio (ver la DB) | `pnpm prisma studio` → http://localhost:5555 | — |
| Healthchecks | http://localhost:3000/api/health/ready | — |

Para apagar o resetear:

```bash
docker compose --profile app down     # apaga los contenedores y conserva los datos
docker compose --profile app down -v  # apaga y BORRA los datos (DB y archivos)
```

## Variables de entorno

| Variable | Descripción | Ejemplo local |
|---|---|---|
| `DATABASE_URL` | Conexión a Postgres | `postgresql://cavla:cavla@localhost:5432/cavla?schema=public` |
| `SESSION_SECRET` | Clave para firmar las sesiones (**mín. 32 caracteres, secreta**) | `openssl rand -base64 48` |
| `S3_REGION` | Región del bucket | `us-east-1` |
| `S3_BUCKET` | Nombre del bucket (privado) | `cavla-files` |
| `S3_ENDPOINT` | Sólo para MinIO u otro S3 compatible. **Vacío en AWS** | `http://localhost:9000` |
| `S3_FORCE_PATH_STYLE` | `true` para MinIO, `false` en AWS | `true` |
| `S3_PUBLIC_ENDPOINT` | Host de S3 que ve el navegador, para los links de descarga. Sólo hace falta si difiere de `S3_ENDPOINT` (opción B: `http://localhost:9000`) | vacío |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | Credenciales. En AWS conviene dejarlas vacías y usar un rol IAM | `minioadmin` |
| `APP_URL` | URL pública de la app (se usa para los links de pago en la Fase 2) | `http://localhost:3000` |
| `PAYMENT_PROVIDER` | `manual` o `mercadopago` (Fase 2) | `manual` |
| `MERCADOPAGO_ACCESS_TOKEN` / `MERCADOPAGO_WEBHOOK_SECRET` | Integración con Mercado Pago (Fase 2) | — |
| `BOOKING_HOLD_MINUTES` | Minutos que se retiene un cupo sin pagar (Fase 2) | `60` |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | Admin que crea `pnpm db:seed` | — |

> `.env` está en `.gitignore`: **nunca lo subas al repo**. El único que se versiona es `.env.example`.

## Comandos

| Comando | Qué hace |
|---|---|
| `pnpm dev` | Servidor de desarrollo con recarga en caliente |
| `pnpm build` / `pnpm start` | Build de producción y arranque |
| `pnpm test` | Corre todos los tests una vez |
| `pnpm test:watch` | Tests en modo watch |
| `pnpm typecheck` | Chequeo de tipos de TypeScript |
| `pnpm lint` | ESLint |
| `pnpm infra:up` | Levanta Postgres y MinIO con Docker |
| `pnpm docker:up` | Levanta todo en Docker: infra, migraciones y app |
| `pnpm db:migrate` | Crea o aplica migraciones (desarrollo) |
| `pnpm db:deploy` | Aplica migraciones pendientes (producción) |
| `pnpm db:seed` | Carga los datos iniciales. Se puede correr más de una vez: no duplica |
| `pnpm prisma studio` | Explorador visual de la base |

## Usuarios, roles y permisos

Los usuarios se gestionan en **Backoffice → Usuarios y roles**. Ahí mismo se pueden crear roles nuevos y editar sus permisos.

| Rol | Para quién | Qué ve / qué hace |
|---|---|---|
| **Administrador** | Comisión directiva / sistemas | Todo |
| **Coordinador de área** | Coordinador de ski, náutica, etc. | Profesores, grupos, horarios, asistencia e inventario **de sus áreas** |
| **Profesor / Instructor** | Profesores | Sus grupos y horarios, **tomar asistencia** desde el celular, consultar el inventario de su área |
| **Administración / Secretaría** | Secretaría | Socios (incluida su documentación sensible), reservas, pagos; lectura de profesores, horarios e inventario |
| **Gestión de reservas** | Encargado/a de reservas | Bandeja de reservas: validar comprobantes y trekking, liberar el código del candado, check-in, parcelas de Barlovento |
| **Portería** | Portería de Barlovento | Asignar y cobrar parcelas, check-in, consultar el inventario |
| **Socio** | Socios | Portal: sus actividades y asistencia, reservar el Dormilón y una parcela de Barlovento, ver sus reservas |

### Usuarios de ejemplo (`pnpm db:seed:demo`)

Contraseña de todos: `DemoCavla2026!`, o la que definas en `SEED_DEMO_PASSWORD`.

| Email | Rol | Alcance |
|---|---|---|
| `reservas@cavla.com.ar` | Gestión de reservas | Dormilón + Barlovento |
| `coord.ski@cavla.com.ar` | Coordinador | Escuela de Ski/Snowboard |
| `profesor@cavla.com.ar` | Profesor | Escuela de Ski/Snowboard |
| `secretaria@cavla.com.ar` | Secretaría | Todas |
| `porteria@cavla.com.ar` | Portería | Barlovento |
| `socio@cavla.com.ar` | Socio (#1001, con grupo familiar) | Portal del socio |

**Alcance por área:** a cualquier usuario se le pueden marcar una o más áreas. Si tiene áreas marcadas, **sólo ve y edita esas**.

**Nadie puede otorgar más de lo que tiene:** no se puede asignar el rol Admin ni un rol con permisos que uno no tiene, ni editar a usuarios con más privilegios.

Cuando se desactiva un usuario, se le cambia el rol o la contraseña, o se editan los permisos de su rol, **se cierran sus sesiones abiertas**.

## Módulos

| Módulo | Ruta | Contenido |
|---|---|---|
| Inicio | `/admin` | Indicadores y alertas según el rol: comprobantes a validar, stock bajo, préstamos vencidos, certificaciones por vencer |
| Áreas | `/admin/actividades` | Niveles de profesor y alumno por área, y el switch "lleva asistencia" |
| Profesores | `/admin/profesores` | Ficha única por persona, **una ficha por área** (nivel, certificación, vencimientos) y documentos |
| Socios | `/admin/socios` | Padrón, estado, grupo familiar, actividades y documentación |
| **Asistencia** | `/admin/asistencia` | Las **clases de hoy** con un botón para tomar asistencia, el estado de cada una (tomada o pendiente), navegación por fecha y el listado de todos los grupos |
| Grupos y horarios | `/admin/horarios` | Grilla semanal y grupos. **Tomar asistencia** (P/T/A/J, pensado para el celular) con historial y % por socio |
| **Reservas** | `/admin/reservas` | Bandeja "Para hacer", ocupación, lista y ficha de cada reserva. Barlovento, mapa, configuración y manual (*¿Cómo funciona?*) |
| **Inventario** | `/admin/inventario` | Ítems por área: stock en depósito, alertas de stock bajo, movimientos (alta / baja / ajuste), **préstamos** con vencimiento, facturas y fotos |
| Auditoría | `/admin/auditoria` | Quién hizo qué y cuándo |
| Portal del socio | `/socios` | Actividades, asistencia, **reservar el Dormilón** (con su grupo familiar), **elegir una parcela en Barlovento**, mis reservas |
| Reserva pública | `/reservas/dormilon` | Para no socios, sin cuenta. Seguimiento por link privado `/reservas/estado/<código>?t=…` |

### Refugio Dormilón: el proceso

Digitaliza el circuito actual (Google Form + WhatsApp + registro de trekking + código del candado):

1. **Reserva.** El titular elige la fecha (sólo las habilitadas), carga la **nómina con DNI** y acepta el reglamento. Queda registrada la versión del reglamento, la fecha y la IP.
2. **Precio.** Lo calcula el servidor. Los **socios CAVLA se detectan por DNI** contra el padrón de socios activos, y no alcanza con tildar "soy socio". Los socios **CAB** pagan tarifa de socio, pero la reserva queda *a verificar*. Los menores de 10 años no pagan.
3. **Retención.** Se retiene el lugar sin pago durante 24 h, y nunca después del horario de corte. Si vence, se libera solo.
4. **Pago.** Por transferencia: el titular sube el comprobante y el staff lo **aprueba**. También se puede **Registrar pago** a mano. Con el total pago, la reserva pasa a **Confirmada**.
5. **Registro de trekking (PNNH).** El titular sube el comprobante y el staff lo **valida**.
6. **Código del candado.** Con el pago y el trekking validados, el staff **libera el código** y el titular lo ve en su reserva.
7. **Check-in → Finalizada**, o No se presentó.

Reglas cargadas, todas editables en *Reservas → Configuración*:
- 15 lugares y 1 pernocte por grupo.
- Tarifas: socio $15.000, no socio $45.000, menores de 10 sin cargo.
- Se reserva hasta las **13 h del día hábil anterior** (con feriados configurables).
- **El día 15 se habilita el mes siguiente.**
- Hay un lock transaccional, así que **no puede haber sobreventa** aunque haya varias instancias. Lo prueba un test de integración: 10 reservas simultáneas para 15 lugares.

### Barlovento

- **13 parcelas numeradas** (de norte a sur), cada una con **parrilla opcional y paga**, ubicadas sobre la **imagen aérea**.
- **Puntos de interés:** baños, cartelería, acceso, estacionamiento y agua.
- **Ubicación GPS** con botón "Cómo llegar".
- En *Reservas → Barlovento* se elige el día, se toca una parcela libre (verde) y se carga el **responsable** (nº de socio, o nombre, DNI y teléfono), la cantidad de personas y la parrilla. **Las parcelas se asignan por día completo**; sólo la cancha de vóley se reserva por horario.
- **Planilla del día:** parcela, horario, responsable, DNI, personas, parrilla, cobro y estado.
- No se puede asignar la misma parcela en horarios superpuestos.
- Los socios eligen parcela desde su portal y ven sólo libre/ocupada, sin los nombres de otros socios.
- La imagen se sube en *Reservas → Mapa de parcelas*, junto con los puntos de interés.
- **Cancha de vóley:** es un sector más de Barlovento, dibujado como un rectángulo en el mapa. Se reserva **por horario** (desde / hasta), así que entran varios turnos por día sin superponerse. Se cobra **por hora**, con tarifa de socio y de no socio (valores de ejemplo, editables en Configuración), y no lleva parrilla.

### Rampa de la Sede Náutica

Reemplaza el formulario "Solicitud de servicio de rampa":

1. **Solicitud** en `/reservas/rampa`, desde el portal del socio o cargada por el club. Pide fecha, botado o varado, la embarcación (nombre, matrícula/REY, eslora, manga), el vehículo, las personas y la aceptación de las condiciones. Se puede proponer un **turno de 15 minutos**, que queda retenido.
2. **El club confirma o reasigna el turno** (plazo: 72 h) en *Reservas → Rampa náutica*, desde la agenda del día. La reserva pasa a pendiente de pago.
3. **Pago** (4 cuotas sociales; el valor es editable): con el pago aprobado, el turno queda **confirmado**. El titular sube la **póliza de seguro RC** y el staff la valida.
4. **Maniobra:** check-in. Si se pasa de los 15 minutos, **excedente** (4 cuotas por cada 15 minutos extra).

Turnos, horario (08–19), anticipación y condiciones se editan en Configuración. Las imágenes del Náutico y de Barlovento están en `prisma/assets/`, y el seed las sube al storage.

### Caja (ingresos y egresos)

En *Caja* se centraliza la plata del club:

- **Los cobros de reservas entran solos.** Cuando se aprueba un pago se crea el movimiento, atado a ese pago: si el webhook de Mercado Pago llega dos veces, el ingreso se registra una sola.
- **Movimientos manuales** para todo lo demás: cuotas sociales, honorarios, compras, mantenimiento, seguros, con comprobante adjunto.
- **Cuentas** (efectivo, banco, Mercado Pago): el medio de pago define en qué cuenta entra la plata, y cada una muestra su saldo.
- **Nada se borra.** Un movimiento mal cargado se **anula** con motivo y queda visible tachado.
- **Reportes:** ingresos contra egresos por categoría, por área ("¿cuánto deja y cuánto cuesta Barlovento?") y mes a mes, para ver la estacionalidad.
- **Alcance por área:** un encargado limitado a un área sólo ve y carga movimientos de esa área. Las cuentas y categorías son del club y sólo las toca quien ve todo.

Rol **Tesorería** (`finance.read` / `finance.manage`). Secretaría ve la caja pero no la edita.

Es **caja de gestión, no contabilidad**: no lleva asientos ni partida doble. Da los números para que la comisión sepa cuánto entra y sale, y por dónde.

### Presupuesto anual por área

Cada área arma su presupuesto del año (`/admin/caja/presupuesto`) y la comisión lo aprueba:

- **Partidas** por categoría de ingreso y de egreso. Al crear el presupuesto de un año se copian las partidas del anterior para ajustarlas.
- **Estados:** borrador → aprobado (con el acta de la comisión) → cerrado. Un presupuesto aprobado no se edita; para cambiarlo hay que volverlo a borrador, y queda en la auditoría.
- **Ejecutado contra presupuestado**, con el avance de cada partida, cuánto queda disponible y qué partidas se excedieron. También muestra los gastos en categorías **que el presupuesto no previó**.
- **Gastos preaprobados:** cada presupuesto define un monto hasta el cual los gastos del área quedan autorizados de antemano. Un gasto por encima queda **esperando a la comisión directiva** y, hasta que lo aprueben, **no afecta el saldo de caja ni consume presupuesto**. Un gasto rechazado tampoco.

### El club (para los socios)

En `/socios/club` los socios encuentran el **estatuto** en PDF, los datos de contacto y horarios de secretaría, cómo llegar, y una **galería de fotos institucionales e históricas**. Todo se carga desde `/admin/club`. Al subir un estatuto nuevo, el anterior queda archivado.

### Programas reales cargados

`pnpm db:seed:programas` carga los programas del club tal como figuran en sus formularios de inscripción (idempotente: no pisa lo que se haya editado desde el backoffice):

- **Escuela de Ski/Snowboard 2026:** las 12 escuelas (competición federados U12/U14/U16, temporada completa U8/U10 y U14/U18, combo Pre-Federados, Freeride U12/U18, Pre Curso Instructor, media y baja de esquí y snowboard, esquí inclusivo y Andinitos), con sus años de nacimiento y las que tienen el cupo completo marcadas como inactivas.
- **Colonia Verano 2027:** Pequeños Exploradores (2–3), Escuela de Vida en la Naturaleza mañana y tarde (4–10) y Escuela de Montaña (10–17), con horarios, período (4/1 al 19/2) y las cuotas de enero y febrero.
- **Muro Libre** (Sede Centro): turno mañana (martes y jueves 9 a 10:30) y turno noche (lunes, miércoles y viernes 20:30 a 22:30).

Cada grupo tiene **cuotas/aranceles** por período, descripción de qué incluye, fechas y el link al formulario de inscripción.

### Boyas de la Sede Náutica

Las boyas se asignan **por temporada** (no por día) a un socio y su embarcación, sobre la misma vista aérea del Náutico:

- Las boyas se crean **haciendo click en el mapa**, que las numera y ubica.
- Verde libre, naranja asignada sin cobrar, rojo asignada y cobrada, gris fuera de servicio.
- Una boya, un titular por temporada; y un socio, una sola boya por temporada.
- Se registra la embarcación (nombre, matrícula, eslora, manga), el seguro y el arancel. **Al cobrar, el ingreso entra solo en la caja** del área Náutica.

### Portal del socio: beneficios, eventos y cuotas

- **Beneficios socio CAVLA** (`/socios/beneficios`): descuentos de comercios adheridos, con destacados, buscador por comercio o rubro, vigencia, cómo usar el beneficio y contacto. Se cargan en `/admin/beneficios`.
- **Próximos eventos** (`/socios/eventos`): asambleas, fiestas, competencias y jornadas de trabajo, con la convocatoria **"necesitamos tu ayuda, ¡sumate!"**. El socio elige en qué puede ayudar y queda anotado; el club ve y confirma la lista en `/admin/eventos`. Si el evento está vinculado a una instalación, aparece el botón para reservarla.
- **Cuotas y pagos** (`/socios/pagos`): explica que el estado de cuenta y las cuotas se gestionan en **Brio**, el sistema del club, con el enlace para entrar. **Este sistema no gestiona dinero de socios:** no cobra cuotas, no las genera ni guarda datos de tarjetas. Lo único que se paga acá son las reservas, y eso queda aclarado en la misma pantalla.

### "Lo que venimos haciendo"

En `/socios/novedades` el socio ve en qué está trabajando el club:

- **Resumen del mes armado solo** con datos del sistema: reservas confirmadas, personas en los refugios, clases dictadas, eventos, socios que se ofrecieron a ayudar, boyas asignadas y socios nuevos. Sólo muestra los números que existen.
- **Avances y obras** cargados desde `/admin/novedades`, con estado (planificado, en curso, terminado), área, fecha y **varias fotos por avance**, cada una con su epígrafe. Lo del último mes va arriba y lo anterior queda abajo.
- Un coordinador sólo publica avances de sus áreas.

El portal del socio abre con una **foto de portada** del club, que se sube en `/admin/club`. Si no hay ninguna cargada, usa la primera foto histórica y, si tampoco hay, el logo sobre el degradé institucional.

### Pendientes

Hay un único cálculo de tareas pendientes (`src/lib/pending.ts`), filtrado por el rol y el área de cada usuario. Se muestra en tres lugares:
- **Menú lateral:** contadores en Reservas, Inventario y Profesores. Naranja si requiere acción, gris si es un aviso.
- **Inicio:** lista de *Pendientes*, con la prioridad (Urgente / Hoy / Aviso), el área y un botón que lleva directo a resolverlo.
- **Tablero de cada área:** los pendientes de esa área.

Tareas que detecta:

| Prioridad | Tarea |
|---|---|
| Urgente | Comprobantes de pago para validar |
| Urgente | Solicitudes de rampa (plazo de 72 h) |
| Urgente | Reservas de refugio sin registro de trekking en los próximos 3 días |
| Hoy | Códigos de candado para liberar |
| Hoy | Reservas de hoy sin cobrar (Barlovento) |
| Hoy | Socios CAB a verificar y reintegros |
| Aviso | Stock bajo |
| Aviso | Préstamos vencidos |
| Aviso | Certificaciones o seguros de profesores por vencer (pasa a "Hoy" si ya venció) |

### Tablero por área

Cada tarjeta en *Áreas* abre el **tablero del área**: reservas e instalaciones del área, con accesos directos; profesores por nivel y vencimientos; grupos; asistencia de los últimos 30 días; inventario y stock bajo; y las clases de hoy con el botón "Tomar asistencia". La configuración del área está en el botón **Configurar área**.

### Pagos: Mercado Pago

La integración está **preparada**: Checkout Pro, un webhook que valida la firma `x-signature`, consulta el pago a la API (no confía en el contenido del aviso) y es idempotente. Para activarla:

```bash
PAYMENT_PROVIDER="mercadopago"
MERCADOPAGO_ACCESS_TOKEN="APP_USR-..."          # credenciales de producción del club
MERCADOPAGO_WEBHOOK_SECRET="..."                # "clave secreta" de Webhooks en el panel de MP
APP_URL="https://gestion.cavla.com.ar"          # pública, HTTPS: MP notifica a $APP_URL/api/payments/mercadopago
```

Mientras no esté activa, funciona el pago **manual** (transferencia con comprobante, o efectivo).

### Tareas programadas

`GET /api/cron/expire-holds` con `Authorization: Bearer $CRON_SECRET` libera las retenciones vencidas. Conviene llamarlo cada 10 minutos (EventBridge, cron o GitHub Actions). Igual, las reservas vencidas también se liberan solas cuando alguien consulta disponibilidad.

## Arquitectura y estructura del código

```
Socios (portal)    Staff (backoffice)    Público (reservas web, Fase 2)
        \                 |                  /
         └──────  Next.js (una sola app) ───┘
                  · UI + Server Actions
                  · Auth, RBAC, alcance por área, auditoría
                      |            |             |
                 PostgreSQL     AWS S3      Mercado Pago (Fase 2)
```

```
prisma/
  schema.prisma        Modelo de datos completo (ya incluye reservas y pagos de la Fase 2)
  seed.ts              Datos iniciales
src/
  proxy.ts             Redirige a /login si no hay cookie (chequeo rápido; la autorización real está en el server)
  lib/
    session.ts         Login/sesión, requirePermission(), alcance por área
    permissions.ts     Catálogo de permisos y roles por defecto
    scope.ts           Reglas de alcance por área
    s3.ts              Subida y descarga S3 (URLs firmadas)
    file-access.ts     Quién puede leer o escribir archivos de cada entidad
    sniff.ts           Detección del tipo real de archivo (magic bytes)
    audit.ts           Registro de auditoría
    action.ts          Wrapper de server actions (errores legibles, sin filtrar detalles internos)
    health.ts          Chequeos de DB y S3
  server/              Server Actions por módulo (staff, members, schedules, users, files, auth)
  app/
    login/             Pantalla de ingreso
    admin/             Backoffice
    socios/            Portal del socio
    api/files/[id]     Descarga de archivos con control de permisos
    api/health         Healthchecks
  components/          Formularios y componentes compartidos
tests/
  unit/                Tests (permisos, autorización, login, archivos, health…)
```

> ⚠️ **Regla importante para quien desarrolle:** todo lo que se exporta desde un archivo con `"use server"` (`src/server/*`) queda **expuesto como endpoint público**, aunque ninguna pantalla lo use. Por eso cada acción valida la sesión, el permiso y el alcance **adentro de la acción**, y nunca confía en IDs o parámetros que vienen del cliente. Las funciones auxiliares van en `src/lib/` (marcadas con `server-only`).

## Healthchecks

| Endpoint | Para qué | Respuesta |
|---|---|---|
| `GET /api/health` | Indica que la app está prendida y responde. No consulta la DB, así una caída de la base no hace reiniciar la app sin motivo | `200 {"status":"ok","uptime":123}` |
| `GET /api/health/ready` | Indica que la app puede atender: chequea la **DB** (`SELECT 1`) y el **bucket S3**, con un timeout de 3 s cada uno | `200` si todo está OK, `503` si algo falla. No expone los mensajes de error |

```bash
curl -s localhost:3000/api/health
curl -s localhost:3000/api/health/ready
# {"status":"ok","database":{"ok":true,"ms":3},"storage":{"ok":true,"ms":12}}
```

En AWS (App Runner, ECS o ALB), configurá el health check del contenedor contra `/api/health` y el del balanceador contra `/api/health/ready`. En `docker-compose.yml`, Postgres (`pg_isready`) y MinIO (`mc ready`) también tienen healthcheck: el bucket recién se crea cuando MinIO está listo.

## Tests

```bash
pnpm test
```

- **Unitarios** (`pnpm test`, 146 tests). **No necesitan Docker ni DB**: la base y S3 se mockean, y se ejecutan las server actions reales.
- **Integración** (`pnpm test:int`, 11 tests, requiere `pnpm infra:up`). Corren contra Postgres real: presupuesto y autorización de gastos, concurrencia y sobreventa, DNI duplicado, precio de socio, superposición de parcelas, turnos de rampa y de la cancha de vóley.

Archivos de tests:

| Archivo | Qué cubre |
|---|---|
| `authz.test.ts` | Autorización de punta a punta: sin sesión → login; un socio no entra al backoffice; usuario desactivado o sesión revocada; rol sin permiso; **un coordinador de ski no puede tocar náutica**; niveles inválidos; archivos de otra área; HTML disfrazado de PDF; parámetros manipulados; no auto-desactivarse; revocación al cambiar el rol; cupo lleno; socio moroso; superposición de horarios; login (bloqueo tras 5 intentos, mensaje genérico, open redirect) |
| `authz.test.ts` (regresiones de la auditoría) | Escalada de privilegios (asignarse Admin, resetear la clave de un admin, roles por encima de los propios), profesores huérfanos, documentación de socios, profesor de otra área en un horario, fuga del nombre de un grupo ajeno, áreas fuera del alcance |
| `authz.test.ts` (reservas, inventario, asistencia) | Token de reserva incorrecto, un socio sobre la reserva de otro, Reservas fuera de su área, Profesor sin acceso a reservas, código del candado sin trekking o sin pago, transiciones inválidas, parcela a nombre de otro socio, inventario fuera del área, asistencia a futuro y con socios no inscriptos |
| `booking-rules.test.ts` | Corte de las 13 h del día hábil anterior (con feriados), apertura el día 15, retención, socio por DNI (anti-fraude), CAB a verificar, cotización, visibilidad del código, superposición de horarios |
| `mercadopago.test.ts` | Firma del webhook: válida, id alterado, sin secreto, otra clave |
| `session.test.ts` | Tokens: válido, firmado con otra clave, vencido, `alg:none`, manipulado; alcance por área |
| `sniff.test.ts` | Tipos de archivo permitidos y rechazados (HTML, SVG, ejecutables…) |
| `health.test.ts` | `/api/health` y `/api/health/ready` (200/503, sin filtrar errores) |
| `permissions.test.ts`, `action.test.ts`, `form.test.ts`, `dates.test.ts` | Permisos, manejo de errores, validación de formularios y fechas |

Antes de subir cambios conviene correr: `pnpm typecheck && pnpm lint && pnpm test && pnpm build`.

## Seguridad

### Auditoría de autorización (IDOR / BOLA / BFLA): noviembre 2026

Se revisaron todas las server actions, la ruta de descarga y las páginas de detalle. Los hallazgos ya están corregidos y cada uno tiene su test de regresión:

| Sev. | Tipo | Hallazgo | Corrección |
|---|---|---|---|
| Crítica | BFLA / escalada | Con `users.manage` sin ser Admin se podía asignar el rol Admin, resetear la clave de un admin o crear roles con más permisos | Regla "no otorgar más de lo que tenés" (`canGrant`) para roles y usuarios, más el alcance |
| Alta | BOLA | Cualquier coordinador accedía a profesores sin área (y a sus documentos) | Esos profesores sólo los ve un usuario sin alcance; el alta de un coordinador exige un área propia |
| Alta | Datos sensibles | Los coordinadores podían leer el DNI y el apto médico de los socios | Permiso nuevo `members.files` |
| Media | BOLA | En un horario se podía asignar un profesor de otra área, y el mensaje de superposición mostraba el nombre de un grupo ajeno | Se valida que el profesor pertenezca al área y se oculta el nombre del grupo |
| Baja | BFLA | Un usuario con alcance y `activities.manage` podía editar o crear áreas ajenas | Chequeo de alcance |
| Pendiente | DoS | El bloqueo por cuenta permite que alguien bloquee la cuenta del admin a propósito | Rate limit por IP con Redis, en la etapa de escalado |

### Controles

- **Contraseñas:** bcrypt (cost 12), mínimo 10 caracteres.
- **Login:** el mensaje de error es el mismo exista o no el email, y el tiempo de respuesta también se iguala. Tras 5 intentos fallidos la cuenta se bloquea 15 minutos. El parámetro `?next=` sólo acepta rutas internas.
- **Sesión:** JWT HS256 en una cookie `httpOnly`, `SameSite=Lax` y `Secure` en producción, con 8 h de duración. En cada request se valida contra la DB que el usuario siga activo y que su versión de sesión no haya cambiado (eso es lo que permite revocar sesiones).
- **Autorización:** permisos por rol más alcance por área, validados en cada server action.
- **Archivos:**
  - El bucket es privado.
  - El tipo de archivo se valida por su contenido, no por la extensión. Se aceptan PDF, JPG, PNG y WEBP, hasta 10 MB.
  - El nombre del archivo se limpia antes de usarlo.
  - Las descargas se hacen con URLs firmadas que vencen a los 60 s, y sólo después de validar el permiso.
  - En AWS se cifran en reposo (SSE).
- **Headers:** `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy` y `Permissions-Policy`; además se oculta el header `X-Powered-By`.
- **Auditoría:** logins (incluidos los fallidos), cambios de usuarios y roles, altas y ediciones, y archivos subidos o borrados.

## Deploy a producción

### Imagen Docker

El `Dockerfile` es multi-stage, usa el output *standalone* de Next, corre con un usuario sin privilegios y trae healthcheck. Tiene dos targets:

```bash
docker build -t cavla-gestion .                      # la app (≈ node server.js en :3000)
docker build -t cavla-migrate --target migrator .    # migraciones + seed; correrlo ANTES de cada deploy
```

Esa misma imagen corre en cualquier lado: AWS App Runner, ECS Fargate, un VPS con Docker, Fly.io, etc. La configuración va **sólo por variables de entorno**, y los secretos nunca van dentro de la imagen.

### Esquema sugerido en AWS

| Componente | Servicio |
|---|---|
| App | App Runner o ECS Fargate, con 2 réplicas para alta disponibilidad. Health check del contenedor contra `/api/health` y del balanceador contra `/api/health/ready` |
| Migraciones | Tarea one-off con la imagen `migrator`, que se corre en el pipeline antes de actualizar la app |
| Base | RDS PostgreSQL 16 con backups automáticos y Multi-AZ si el presupuesto lo permite |
| Archivos | Bucket S3 privado, con *Block Public Access* y cifrado SSE |
| Credenciales S3 | Rol IAM de la tarea con `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` y `s3:ListBucket` sobre el bucket. No hace falta guardar access keys |
| Secretos | Secrets Manager o SSM Parameter Store, para `DATABASE_URL` y `SESSION_SECRET` |

En producción: `S3_ENDPOINT` va vacío, `S3_FORCE_PATH_STYLE=false` y la app se sirve **siempre por HTTPS** (la cookie de sesión es `Secure`).

Una alternativa más económica es un VPS (Lightsail, DigitalOcean o similar) con `docker compose --profile app`, Postgres administrado o en el mismo VPS con backups, y S3 para los archivos.

### Escalabilidad

Es un **monolito modular**: un módulo por área, sobre una sola app y una sola base. Para el volumen de un club (cientos o miles de socios, con picos en la apertura de temporada) alcanza de sobra, y es mucho más simple de operar que microservicios.

| Pieza | Cómo escala |
|---|---|
| App | **Stateless**: la sesión va en JWT y los archivos en S3. Para escalar se agregan réplicas detrás del balanceador, sin cambios de código |
| Base de datos | Índices sobre las búsquedas y las reservas. Con muchas réplicas hay que limitar las conexiones (`?connection_limit=5` en `DATABASE_URL`) o poner **RDS Proxy / PgBouncer**. Más adelante, réplicas de lectura para reportes |
| Reservas concurrentes | Locks transaccionales de Postgres por instalación, que son correctos aunque haya N réplicas. No hay sobreventa de camas ni de parcelas |
| Archivos | S3: capacidad ilimitada, y se sirven directo desde S3 con URLs firmadas, sin pasar por la app |
| Tareas en segundo plano (Fase 2-3) | El vencimiento de los cupos retenidos, los emails y los recordatorios van a un **worker / tarea programada** aparte (EventBridge + tarea ECS, o cron). Los webhooks de Mercado Pago, idempotentes |
| Rate limiting / caché | Con más de una réplica van a **Redis** (ElastiCache), porque en memoria no se comparten entre instancias |
| Observabilidad | Logs a CloudWatch y alarmas sobre `/api/health/ready`, errores 5xx y latencia. Más adelante, OpenTelemetry |
| Nuevas áreas | Son datos, no código: una actividad nueva se crea desde el backoffice, con sus niveles. Una funcionalidad nueva va como módulo nuevo (`src/server/<módulo>` + `src/app/admin/<módulo>`) |

## Problemas frecuentes

| Síntoma | Causa / solución |
|---|---|
| `SESSION_SECRET ausente o demasiado corto` | Falta definirlo en `.env` o tiene menos de 32 caracteres |
| `Can't reach database server at localhost:5432` | Docker no está corriendo, o falta `pnpm infra:up` |
| Al subir un archivo aparece "Error inesperado" | El bucket no existe o S3 no responde. Revisá `/api/health/ready` y la consola de MinIO |
| "Cuenta bloqueada temporalmente" | 5 intentos fallidos. Esperá 15 min, o que un admin cambie la contraseña desde Usuarios |
| Un coordinador "no ve" un profesor | El profesor no tiene ficha en ninguna de las áreas del coordinador. Un admin tiene que asignarle el área |
| Cambios en `schema.prisma` no se reflejan | Correr `pnpm db:migrate` (también regenera el cliente) |

## Roadmap

- [x] **Fase 1:** login, roles y permisos con alcance por área, áreas, profesores (fichas por área, vencimientos, documentos en S3), socios (CRM), grupos y horarios, auditoría, portal del socio básico, healthchecks y tests.
- [x] **Fase 2:** reservas del Dormilón (web pública + portal del socio + backoffice), Barlovento (13 parcelas con mapa, parrillas, responsable y cobro), pagos manuales, asistencia, inventario por área, reorganización de áreas (Sede Centro).
- [ ] **Fase 3:** activar Mercado Pago (la integración ya está), emails y WhatsApp de confirmación, venta de **ingresos** en la portería de Barlovento, reservas del **Refugio Yeti** (mismo motor), usuario Profesor vinculado a su ficha (que vea sólo sus grupos).
- [ ] **Fase 4:** cuotas sociales, reportes e importación de socios desde el sistema actual.
- [ ] **Escalado:** Redis (rate limit por IP + caché), worker de tareas programadas, RDS Proxy, CI/CD.
