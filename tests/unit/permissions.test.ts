import { describe, it, expect } from "vitest";
import { can, DEFAULT_ROLES, PERMISSIONS } from "@/lib/permissions";

describe("permisos", () => {
  it("ADMIN (*) puede todo", () => {
    for (const p of Object.keys(PERMISSIONS)) expect(can(["*"], p as keyof typeof PERMISSIONS)).toBe(true);
  });
  it("sin el permiso, no puede", () => {
    expect(can(["staff.read"], "staff.manage")).toBe(false);
    expect(can([], "members.read")).toBe(false);
  });
  it("con el permiso, puede", () => {
    expect(can(["staff.read", "staff.manage"], "staff.manage")).toBe(true);
  });
  it("los roles por defecto sólo usan permisos válidos", () => {
    for (const r of DEFAULT_ROLES) for (const p of r.permissions) expect(p === "*" || p in PERMISSIONS).toBe(true);
  });
  it("el rol SOCIO no tiene permisos de backoffice", () => {
    expect(DEFAULT_ROLES.find((r) => r.key === "SOCIO")!.permissions).toEqual([]);
  });
  it("PORTERIA no puede gestionar usuarios ni ver auditoría", () => {
    const p = DEFAULT_ROLES.find((r) => r.key === "PORTERIA")!.permissions;
    expect(can(p, "users.manage")).toBe(false);
    expect(can(p, "audit.read")).toBe(false);
  });
});

import { canGrant, canGrantScopes } from "@/lib/permissions";
describe("anti-escalada", () => {
  it("sólo * otorga *", () => {
    expect(canGrant(["*"], ["*"])).toBe(true);
    expect(canGrant(["users.manage"], ["*"])).toBe(false);
  });
  it("subconjunto sí, superconjunto no", () => {
    expect(canGrant(["a", "b"], ["a"])).toBe(true);
    expect(canGrant(["a"], ["a", "b"])).toBe(false);
  });
  it("alcance: sin alcance otorga cualquiera; con alcance sólo subconjunto no vacío", () => {
    expect(canGrantScopes(undefined, [])).toBe(true);
    expect(canGrantScopes(["ski"], ["ski"])).toBe(true);
    expect(canGrantScopes(["ski"], [])).toBe(false);
    expect(canGrantScopes(["ski"], ["nautica"])).toBe(false);
  });
});
