import "server-only";
import { createHmac, timingSafeEqual } from "crypto";
import type { PaymentProvider } from "./index";

// Integración Mercado Pago (Checkout Pro). Se activa con PAYMENT_PROVIDER=mercadopago + MERCADOPAGO_ACCESS_TOKEN.
// Docs: https://www.mercadopago.com.ar/developers/es/docs/checkout-pro
const API = "https://api.mercadopago.com";
const token = () => process.env.MERCADOPAGO_ACCESS_TOKEN ?? "";

export const mercadoPago: PaymentProvider = {
  id: "mercadopago",
  online: true,
  async createCheckout(b) {
    const appUrl = process.env.APP_URL ?? "http://localhost:3000";
    const res = await fetch(`${API}/checkout/preferences`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json", "X-Idempotency-Key": `pref-${b.id}-${b.amount}` },
      body: JSON.stringify({
        items: [{ id: b.code, title: b.description, quantity: 1, unit_price: b.amount, currency_id: "ARS" }],
        external_reference: b.id,
        notification_url: `${appUrl}/api/payments/mercadopago`,
        back_urls: { success: b.returnUrl, pending: b.returnUrl, failure: b.returnUrl },
        auto_return: "approved",
        ...(b.expiresAt ? { expires: true, expiration_date_to: b.expiresAt.toISOString() } : {}),
      }),
    });
    if (!res.ok) throw new Error(`Mercado Pago: ${res.status}`);
    const j = (await res.json()) as { id: string; init_point: string };
    return { externalId: j.id, url: j.init_point };
  },
};

/** Valida la firma x-signature del webhook (HMAC-SHA256 con la clave secreta del panel de MP). */
export function verifyWebhookSignature(opts: { xSignature: string | null; xRequestId: string | null; dataId: string | null; secret: string | undefined }) {
  const { xSignature, xRequestId, dataId, secret } = opts;
  if (!xSignature || !dataId || !secret) return false;
  const parts = Object.fromEntries(xSignature.split(",").map((p) => p.trim().split("=", 2) as [string, string]));
  if (!parts.ts || !parts.v1) return false;
  const manifest = `id:${dataId.toLowerCase()};${xRequestId ? `request-id:${xRequestId};` : ""}ts:${parts.ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(parts.v1);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function fetchPayment(id: string) {
  const res = await fetch(`${API}/v1/payments/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${token()}` } });
  if (!res.ok) throw new Error(`Mercado Pago payment ${res.status}`);
  return (await res.json()) as { id: number; status: string; transaction_amount: number; external_reference: string | null };
}
