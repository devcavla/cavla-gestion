import { defineConfig } from "vitest/config";
import path from "node:path";

// Tests de integración: necesitan Postgres (pnpm infra:up) y DATABASE_URL/SESSION_SECRET en el entorno.
export default defineConfig({
  test: { include: ["tests/integration/**/*.int.test.ts"], environment: "node", fileParallelism: false },
  resolve: { alias: { "@": path.resolve(__dirname, "src"), "server-only": path.resolve(__dirname, "tests/stubs/server-only.ts") } },
});
