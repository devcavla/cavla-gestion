import { describe, it, expect } from "vitest";
import { describeAction, describeData, cleanIp, entityLink, CATEGORY_PREFIXES } from "@/lib/audit-labels";

describe("auditoría legible", () => {
  it("traduce acciones conocidas y marca las sensibles", () => {
    expect(describeAction("payment.approve")).toMatchObject({ label: "Aprobó un pago", cat: "pagos", warn: true });
    expect(describeAction("auth.login").label).toBe("Inició sesión");
    expect(describeAction("role.update").warn).toBe(true);
  });
  it("una acción desconocida cae en su categoría por prefijo, sin romper", () => {
    expect(describeAction("booking.algo_nuevo")).toEqual({ label: "booking.algo_nuevo", cat: "reservas" });
    expect(describeAction("rarisimo").cat).toBe("config");
  });
  it("limpia la IP mapeada a IPv6", () => {
    expect(cleanIp("::ffff:127.0.0.1")).toBe("127.0.0.1");
    expect(cleanIp("190.1.2.3")).toBe("190.1.2.3");
    expect(cleanIp(null)).toBe("—");
  });
  it("convierte el JSON en texto legible y con moneda", () => {
    // toLocaleString separa $ del número con un espacio duro (U+00A0): lo normalizamos
    expect(describeData({ amount: 45000, method: "EFECTIVO" }).replace(/ /g, " ")).toBe("Monto: $ 45.000 · Medio: EFECTIVO");
    expect(describeData({ active: false, scopes: [] })).toBe("Activo: no");
    expect(describeData(null)).toBe("");
  });
  it("enlaza a la ficha de la entidad", () => {
    expect(entityLink("Booking", "abc")).toEqual({ href: "/admin/reservas/abc", label: "Reserva" });
    expect(entityLink("Facility", "abc")).toBeNull();
    expect(entityLink("Booking", null)).toBeNull();
  });
  it("cada categoría tiene al menos un prefijo", () => {
    for (const [, ps] of Object.entries(CATEGORY_PREFIXES)) expect(ps.length).toBeGreaterThan(0);
  });
});
