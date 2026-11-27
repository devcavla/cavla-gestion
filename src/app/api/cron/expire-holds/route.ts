import { timingSafeEqual } from "crypto";
import { expireHolds } from "@/lib/booking/engine";

// Libera cupos retenidos sin pagar. Llamar cada 5–15 min desde un scheduler (EventBridge, cron, GitHub Actions…)
//   curl -H "Authorization: Bearer $CRON_SECRET" https://.../api/cron/expire-holds
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  if (!secret || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) return new Response("unauthorized", { status: 401 });
  return Response.json({ expired: await expireHolds() });
}
