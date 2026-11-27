# CAVLA · Sistema de gestión

Backoffice / ERP del **Club Andino Villa La Angostura**. Centraliza:

- áreas y actividades;
- profesores, con su ficha por área;
- socios;
- grupos y horarios;
- documentación (en S3);
- usuarios con roles y permisos.

Las reservas del **Refugio Dormilón** y de **Barlovento**, con pagos, llegan en la Fase 2.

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

| Rol (seed) | Para quién | Permisos |
|---|---|---|
| **Administrador** | Comisión directiva / sistemas | Todo (`*`). No se puede editar |
| **Coordinador de área** | Coordinador de ski, de náutica, etc. | Profesores, grupos y horarios; lectura de socios; subir archivos |
| **Administración / Secretaría** | Secretaría | Socios (incluida su **documentación sensible**: DNI, apto médico), reservas, pagos; lectura de profesores y horarios |
| **Portería** | Portería de Barlovento y refugio | Reservas, check-in, cobros; lectura de socios |
| **Socio** | Socios del club | Sólo el portal del socio (`/socios`) |

**Alcance por área:** a cualquier usuario se le pueden marcar una o más áreas. Si tiene áreas marcadas, **sólo ve y edita esas**. Por ejemplo, un coordinador con alcance "Esquí" ve los profesores, grupos y horarios de ski, y nada de náutica. Si no tiene áreas marcadas, ve todas.

**Usuario socio:** se crea con el rol *Socio* y se vincula a un nº de socio existente. Con eso entra a `/socios`, donde ve sus actividades y horarios.

**Nadie puede otorgar más de lo que tiene.** Un usuario que gestiona usuarios pero no es Administrador:
- no puede asignar el rol Administrador;
- no puede asignar un rol con permisos que él no tiene;
- no puede editar ni resetear la contraseña de un usuario con más privilegios;
- no puede crear roles por encima de los suyos.

Si además tiene alcance por área, sólo puede asignar sus propias áreas.

**Profesores sin área:** un profesor que no está asignado a ningún área sólo lo ve un usuario sin alcance (por ejemplo, el Admin). Por eso, cuando un coordinador da de alta un profesor, tiene que elegir en el mismo paso un área de su alcance.

Cuando se desactiva un usuario, se le cambia el rol o la contraseña, o se editan los permisos de su rol, **se cierran sus sesiones abiertas** en el momento.

## Módulos

| Módulo | Ruta | Contenido |
|---|---|---|
| Inicio | `/admin` | Indicadores y **vencimientos próximos** de certificaciones y seguros de profesores (45 días) |
| Áreas | `/admin/actividades` | Esquí, Náutica, Andinismo, Escalada, Funcional, Parkour, Colonia, Refugio y Barlovento. Cada área define sus **niveles de profesor** (p. ej. AADIDES 1/2/3) y sus **niveles de alumno** |
| Profesores | `/admin/profesores` | Ficha única por persona, más **una ficha por área**: rol, nivel, certificación, vencimientos, valor hora y antigüedad. Horarios asignados y documentación (certificados, seguro, apto médico). Filtros por área y nivel |
| Socios | `/admin/socios` | Nº de socio, DNI, categoría, estado (activo / moroso / suspendido / baja), grupo familiar (titular y adherentes), actividades y documentación |
| Grupos y horarios | `/admin/horarios` | **Grilla semanal** por área, grupos con nivel, edades, cupo y "sólo socios", horarios con lugar y profesor (avisa si un profesor queda superpuesto) e inscripción de socios |
| Auditoría | `/admin/auditoria` | Registro de quién hizo qué y cuándo, con la IP |
| Portal del socio | `/socios` | Datos del socio, sus actividades y horarios, y cambio de contraseña |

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

Los tests **no necesitan Docker ni DB**: la base y S3 se mockean, y se ejecutan las server actions reales. Hoy hay 90 tests:

| Archivo | Qué cubre |
|---|---|
| `authz.test.ts` | Autorización de punta a punta: sin sesión → login; un socio no entra al backoffice; usuario desactivado o sesión revocada; rol sin permiso; **un coordinador de ski no puede tocar náutica**; niveles inválidos; archivos de otra área; HTML disfrazado de PDF; parámetros manipulados; no auto-desactivarse; revocación al cambiar el rol; cupo lleno; socio moroso; superposición de horarios; login (bloqueo tras 5 intentos, mensaje genérico, open redirect) |
| `authz.test.ts` (regresiones de la auditoría) | Escalada de privilegios (asignarse Admin, resetear la clave de un admin, roles por encima de los propios), profesores huérfanos, documentación de socios, profesor de otra área en un horario, fuga del nombre de un grupo ajeno, áreas fuera del alcance |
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
- [ ] **Fase 2:** reservas del **Refugio Dormilón** (cupo de camas por noche, nómina de huéspedes) y de **Barlovento** (parcelas numeradas, parrillas, ingreso por persona, venta en portería), tarifas para socios y no socios, retención de cupo, pagos manuales y reservas desde el portal del socio.
- [ ] **Fase 3:** Mercado Pago (Checkout Pro con webhook) y emails de confirmación.
- [ ] **Fase 4:** cuotas sociales, reportes e importación de socios desde el sistema actual.
- [ ] **Escalado:** Redis (rate limit por IP + caché), worker de tareas programadas, RDS Proxy, CI/CD.
