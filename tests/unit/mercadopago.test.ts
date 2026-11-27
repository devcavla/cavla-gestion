import { describe, it, expect } from "vitest";
import { createHmac } from "crypto";
import { verifyWebhookSignature } from "@/lib/payments/mercadopago";

const secret = "mp-secret";
const sign = (id: string, req: string, ts: string) => `ts=${ts},v1=${createHmac("sha256", secret).update(`id:${id};request-id:${req};ts:${ts};`).digest("hex")}`;

describe("webhook Mercado Pago: firma", () => {
  it("acepta firma válida", () => expect(verifyWebhookSignature({ xSignature: sign("123", "r1", "1700"), xRequestId: "r1", dataId: "123", secret })).toBe(true));
  it("rechaza si cambian el id del pago", () => expect(verifyWebhookSignature({ xSignature: sign("123", "r1", "1700"), xRequestId: "r1", dataId: "999", secret })).toBe(false));
  it("rechaza sin firma o sin secreto configurado", () => {
    expect(verifyWebhookSignature({ xSignature: null, xRequestId: "r1", dataId: "123", secret })).toBe(false);
    expect(verifyWebhookSignature({ xSignature: sign("123", "r1", "1700"), xRequestId: "r1", dataId: "123", secret: undefined })).toBe(false);
  });
  it("rechaza firma con otra clave", () => {
    const bad = `ts=1700,v1=${createHmac("sha256", "otra").update("id:123;request-id:r1;ts:1700;").digest("hex")}`;
    expect(verifyWebhookSignature({ xSignature: bad, xRequestId: "r1", dataId: "123", secret })).toBe(false);
  });
});
