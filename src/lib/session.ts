import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "./db";
import { can, type Permission } from "./permissions";

const COOKIE = "cavla_session";
const TTL_SECONDS = 60 * 60 * 8; // 8 h

function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET ausente o demasiado corto (min 32)");
  return new TextEncoder().encode(s);
}

export async function createSession(userId: string, sessionVersion: number) {
  const token = await new SignJWT({ sv: sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${TTL_SECONDS}s`)
    .sign(key());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: TTL_SECONDS,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function verifyToken(token: string | undefined) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return { userId: payload.sub as string, sv: payload.sv as number };
  } catch {
    return null;
  }
}

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** Usuario actual validado contra la DB (activo + versión de sesión). Cacheado por request. */
export const getCurrentUser = cache(async () => {
  const t = await verifyToken((await cookies()).get(COOKIE)?.value);
  if (!t) return null;
  const user = await db.user.findUnique({
    where: { id: t.userId },
    include: { role: true, activityScopes: { select: { id: true, slug: true, name: true } }, member: true },
  });
  if (!user || !user.active || user.sessionVersion !== t.sv) return null;
  const { passwordHash: _omit, ...safe } = user;
  void _omit;
  return { ...safe, permissions: user.role.permissions };
});

export async function requireUser() {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  return u;
}

/**
 * Para páginas y acciones del backoffice. Un socio va a su portal; el resto del staff,
 * a una pantalla que explica que le falta permiso (antes se caía con un error 500).
 * Las server actions pasan `action: true` para que el error lo muestre el formulario.
 */
export async function requirePermission(p: Permission, opts: { action?: boolean } = {}) {
  const u = await requireUser();
  if (!can(u.permissions, p)) {
    if (opts.action) throw new Error("No autorizado");
    redirect(u.role.key === "SOCIO" ? "/socios" : "/admin/sin-permiso");
  }
  return u;
}

export async function requireStaffArea() {
  const u = await requireUser();
  if (u.role.key === "SOCIO" || u.permissions.length === 0) redirect("/socios");
  return u;
}

/** Filtro de alcance por área: undefined = todas */
export function scopedActivityIds(u: CurrentUser): string[] | undefined {
  if (u.permissions.includes("*") || u.activityScopes.length === 0) return undefined;
  return u.activityScopes.map((a) => a.id);
}

export function hasPerm(u: CurrentUser, p: Permission) {
  return can(u.permissions, p);
}
