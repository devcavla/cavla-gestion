import { db } from "@/lib/db";
import { verifyWebhookSignature, fetchPayment } from "@/lib/payments/mercadopago";
import { applyApprovedPayment } from "@/lib/booking/engine";

// Webhook de Mercado Pago: 1) valida firma  2) consulta el pago a la API (no confía en el body)
// 3) registra idempotentemente (externalId único)  4) confirma la reserva si quedó paga.
export async function POST(req: Request) {
  const url = new URL(req.url);
  const body = (await req.json().catch(() => ({}))) as { type?: string; data?: { id?: string } };
  const dataId = url.searchParams.get("data.id") ?? body.data?.id ?? null;
  const valid = verifyWebhookSignature({
    xSignature: req.headers.get("x-signature"),
    xRequestId: req.headers.get("x-request-id"),
    dataId,
    secret: process.env.MERCADOPAGO_WEBHOOK_SECRET,
  });
  if (!valid) return new Response("invalid signature", { status: 401 });
  if ((body.type ?? url.searchParams.get("type")) !== "payment" || !dataId) return new Response("ignored", { status: 200 });

  const mp = await fetchPayment(dataId);
  const booking = mp.external_reference ? await db.booking.findUnique({ where: { id: mp.external_reference } }) : null;
  if (!booking) return new Response("unknown booking", { status: 200 });

  const status = mp.status === "approved" ? "APPROVED" : mp.status === "rejected" ? "REJECTED" : mp.status === "refunded" ? "REFUNDED" : mp.status === "cancelled" ? "CANCELLED" : "PENDING";
  const externalId = `mp-pay-${mp.id}`;
  await db.$transaction(async (tx) => {
    const prev = await tx.payment.findUnique({ where: { externalId } });
    const p = prev
      ? await tx.payment.update({ where: { id: prev.id }, data: { status, raw: mp as object } })
      : await tx.payment.create({ data: { bookingId: booking.id, provider: "mercadopago", method: "MERCADOPAGO", status, amount: mp.transaction_amount, externalId, raw: mp as object } });
    if (status === "APPROVED" && prev?.status !== "APPROVED") await applyApprovedPayment(tx, p.id);
  });
  await db.auditLog.create({ data: { action: `payment.mp_${status.toLowerCase()}`, entity: "Booking", entityId: booking.id, data: { mpId: mp.id } } });
  return new Response("ok", { status: 200 });
}
