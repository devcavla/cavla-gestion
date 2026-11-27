import "server-only";
import { mercadoPago } from "./mercadopago";

// Interfaz común: hoy "manual" (transferencia/efectivo validado por staff); mañana Mercado Pago (ecosistema Mercado Libre).
export interface PaymentProvider {
  id: "manual" | "mercadopago";
  /** ¿Ofrece checkout online? */
  online: boolean;
  createCheckout?(b: { id: string; code: string; description: string; amount: number; expiresAt: Date | null; returnUrl: string }): Promise<{ externalId: string; url: string }>;
}

const manual: PaymentProvider = { id: "manual", online: false };

export function paymentProvider(): PaymentProvider {
  if (process.env.PAYMENT_PROVIDER === "mercadopago" && process.env.MERCADOPAGO_ACCESS_TOKEN) return mercadoPago;
  return manual;
}
