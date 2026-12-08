# CAVLA Gestión

Sistema de gestión del **Club Andino Villa La Angostura**: socios, actividades, reservas,
caja y el portal del socio.

Cubre las áreas del club (escuela de ski, náutica, andinismo, colonias, Sede Centro,
refugios y Barlovento) con un backoffice para la comisión y la secretaría, una sección
para los profesores y un portal para el socio.

## Qué hace

**Backoffice**

- **Socios**: padrón, grupo familiar, documentación y alta masiva desde planilla.
- **Áreas y grupos**: horarios, inscriptos, asistencia, cuotas y documentos del área.
- **Reservas**: refugios Dormilón y Yeti, parcelas de Barlovento sobre la foto aérea,
  rampa náutica y boyas del fondeadero, con pagos y check-in.
- **Caja**: ingresos, egresos, cuentas, categorías, presupuesto anual y aprobaciones.
- **Comunidad**: eventos con voluntarios, novedades con fotos, beneficios, merch y becas.
- **Reconstrucción**: plan de obra por etapas con responsables y ofrecimientos.
- **Sistema**: usuarios, roles y permisos, y auditoría de todo lo que se modifica.

**Portal del socio**: credencial con QR, inscripción a actividades, reservas, cuotas,
becas, merch, novedades y perfil.

**Sección del profesor**: sus clases del día y la asistencia de sus grupos.

## Arranque rápido

Hace falta **Node 22**, **pnpm 9** y **Docker**.

```bash
pnpm install
cp .env.example .env          # y completá SESSION_SECRET (openssl rand -base64 48)
pnpm infra:up                 # PostgreSQL + SeaweedFS (S3) en Docker
pnpm db:deploy                # aplica las migraciones
pnpm db:seed                  # roles, áreas y usuario admin
pnpm dev                      # http://localhost:3000
```

Semillas opcionales con datos de ejemplo: `pnpm db:seed:demo`, `db:seed:programas`,
`db:seed:fotos`, `db:seed:objetivos`, `db:seed:nautico`.

Todo en Docker, app incluida: `pnpm docker:up`.

## Scripts

| Comando | Qué hace |
| --- | --- |
| `pnpm dev` | Servidor de desarrollo |
| `pnpm build` / `pnpm start` | Build de producción y arranque |
| `pnpm typecheck` / `pnpm lint` | TypeScript y ESLint |
| `pnpm test` / `pnpm test:int` | Tests unitarios / de integración contra Postgres |
| `pnpm db:migrate` | Nueva migración en desarrollo |
| `pnpm db:deploy` | Aplica migraciones (lo que corre en producción) |

## Stack

- **Next.js 16** (App Router, Server Components y Server Actions), **React 19**,
  **TypeScript** estricto, **Tailwind 4**, **Turbopack**.
- **PostgreSQL 16** con **Prisma 6**; migraciones versionadas.
- **Zod** para validar todo lo que entra por formulario.
- Archivos en **S3** (SeaweedFS en local, AWS S3 en producción): bucket privado, descarga
  por URL firmada de 60 segundos y detección de tipo por *magic bytes*.
- Sesión con **JWT firmado** en cookie `httpOnly` y contraseñas con **bcrypt**;
  **reCAPTCHA v3** opcional en el login.
- **Vitest** para los tests, **GitHub Actions** para CI.

## Cómo está organizado

```
prisma/        esquema, migraciones y semillas
src/app/       rutas: /admin (backoffice), /socios, /profesor, /reservas (público), /api
src/components/ componentes compartidos (formularios, visor de fotos, navegación)
src/lib/       reglas y consultas sin efectos: permisos, sesión, reservas, archivos
src/server/    server actions, una por módulo
tests/         unitarios e integración
```

### Convenciones

- Cada acción del servidor valida permiso, alcance por área y pertenencia del objeto
  **antes** de escribir. La auditoría registra quién hizo qué.
- Los formularios usan `ActionForm` y devuelven mensajes en castellano; los topes de
  longitud salen de `LIMITS` en `src/lib/form.ts`.
- Las reglas de reserva viven en `src/lib/booking/rules.ts`, sin tocar la base, y tienen
  sus propios tests.

## Pendientes

Lo que falta y en qué orden está en [TODO.md](TODO.md).
# cavla-gestion
