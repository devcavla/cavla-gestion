import { describe, it, expect, vi } from "vitest";
import { SignJWT } from "jose";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/lib/db", () => ({ db: {} }));
const { verifyToken, scopedActivityIds } = await import("@/lib/session");

const secret = new TextEncoder().encode(process.env.SESSION_SECRET);
const sign = (alg: string, key: Uint8Array, exp = "1h") =>
  new SignJWT({ sv: 0 }).setProtectedHeader({ alg }).setSubject("u1").setIssuedAt().setExpirationTime(exp).sign(key);

describe("tokens de sesión", () => {
  it("acepta un token válido", async () => {
    expect(await verifyToken(await sign("HS256", secret))).toEqual({ userId: "u1", sv: 0 });
  });
  it("rechaza token firmado con otra clave", async () => {
    expect(await verifyToken(await sign("HS256", new TextEncoder().encode("otra-clave-otra-clave-otra-clave-xx")))).toBeNull();
  });
  it("rechaza token vencido", async () => {
    const t = await new SignJWT({ sv: 0 }).setProtectedHeader({ alg: "HS256" }).setSubject("u1").setIssuedAt(1000).setExpirationTime(2000).sign(secret);
    expect(await verifyToken(t)).toBeNull();
  });
  it("rechaza alg:none", async () => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    expect(await verifyToken(`${b64({ alg: "none" })}.${b64({ sub: "admin", sv: 0 })}.`)).toBeNull();
  });
  it("rechaza token manipulado", async () => {
    const [h, , s] = (await sign("HS256", secret)).split(".");
    const p = Buffer.from(JSON.stringify({ sub: "otro", sv: 0, exp: 9999999999 })).toString("base64url");
    expect(await verifyToken(`${h}.${p}.${s}`)).toBeNull();
  });
  it("sin cookie → null", async () => expect(await verifyToken(undefined)).toBeNull());
});

describe("alcance por área", () => {
  const base = { permissions: ["staff.read"], activityScopes: [] as { id: string }[] };
  it("sin áreas asignadas ve todo", () => expect(scopedActivityIds(base as never)).toBeUndefined());
  it("con áreas asignadas, sólo esas", () => expect(scopedActivityIds({ ...base, activityScopes: [{ id: "ski" }] } as never)).toEqual(["ski"]));
  it("ADMIN ignora el alcance", () => expect(scopedActivityIds({ permissions: ["*"], activityScopes: [{ id: "ski" }] } as never)).toBeUndefined());
});
