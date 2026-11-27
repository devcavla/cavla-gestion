import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));
const { plural, navBadges } = await import("@/lib/pending");

describe("pendientes", () => {
  it("plural correcto (no más '1 reservas')", () => {
    expect(plural(1, "reserva para revisar", "reservas para revisar")).toBe("1 reserva para revisar");
    expect(plural(3, "reserva para revisar", "reservas para revisar")).toBe("3 reservas para revisar");
  });
  it("contadores del menú: suma por módulo y marca urgente si hay tareas de acción", () => {
    const t = (module: "reservas" | "inventario", priority: "URGENTE" | "HOY" | "AVISO", count: number) => ({ key: Math.random().toString(), module, priority, count, text: "", area: null, href: "", cta: "" });
    const b = navBadges([t("reservas", "URGENTE", 2), t("reservas", "HOY", 1), t("inventario", "AVISO", 4)]);
    expect(b.reservas).toEqual({ n: 3, urgent: true });
    expect(b.inventario).toEqual({ n: 4, urgent: false });
    expect(b.profesores).toBeUndefined();
  });
});
