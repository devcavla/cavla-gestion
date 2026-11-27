# syntax=docker/dockerfile:1
# Imagen de producción de CAVLA Gestión.
#   docker build -t cavla-gestion .                    → imagen de la app (target runner)
#   docker build -t cavla-migrate --target migrator .  → migraciones + seed (correr antes de cada deploy)

FROM node:22-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/* && corepack enable
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm prisma generate && pnpm build

# Aplica migraciones pendientes y el seed (idempotente). Necesita DATABASE_URL y SEED_ADMIN_*.
FROM build AS migrator
CMD ["sh", "-c", "pnpm db:deploy && pnpm db:seed"]

# Runtime mínimo: sólo el output standalone de Next, usuario sin privilegios.
FROM base AS runner
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
