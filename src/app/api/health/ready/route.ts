import { readiness } from "@/lib/health";

// Readiness: DB + S3. 503 si algo falla (el balanceador deja de mandar tráfico). Sin detalles de error hacia afuera.
export const dynamic = "force-dynamic";

export async function GET() {
  const r = await readiness();
  return Response.json({ status: r.ok ? "ok" : "degraded", ...r.checks }, { status: r.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
