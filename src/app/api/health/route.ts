// Liveness: el proceso responde. No toca dependencias (para que el orquestador no reinicie por una caída de DB).
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ status: "ok", uptime: Math.round(process.uptime()) }, { headers: { "Cache-Control": "no-store" } });
}
