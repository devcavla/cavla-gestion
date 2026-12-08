import { vi } from "vitest";
import { SignJWT } from "jose";

/** Estado compartido de los mocks de next/headers */
export const ctx = { token: undefined as string | undefined, setCookie: vi.fn(), deleteCookie: vi.fn() };

export async function tokenFor(userId: string, sv = 0) {
  return new SignJWT({ sv }).setProtectedHeader({ alg: "HS256" }).setSubject(userId).setIssuedAt().setExpirationTime("1h")
    .sign(new TextEncoder().encode(process.env.SESSION_SECRET));
}

export function makeUser(over: Partial<{ id: string; roleKey: string; permissions: string[]; scopes: string[]; active: boolean; sessionVersion: number; memberId: string | null; staffId: string | null }> = {}) {
  const o = { id: "u1", roleKey: "ADMIN", permissions: ["*"], scopes: [] as string[], active: true, sessionVersion: 0, memberId: null, staffId: null, ...over };
  return {
    id: o.id, email: `${o.id}@cavla.test`, name: "Test User", passwordHash: "x", active: o.active, roleId: `r-${o.roleKey}`,
    memberId: o.memberId, member: null, staffId: o.staffId, staff: null, failedLogins: 0, lockedUntil: null, lastLoginAt: null, sessionVersion: o.sessionVersion,
    createdAt: new Date(), updatedAt: new Date(),
    role: { id: `r-${o.roleKey}`, key: o.roleKey, name: o.roleKey, description: null, permissions: o.permissions, system: true },
    activityScopes: o.scopes.map((id) => ({ id, slug: id, name: id })),
  };
}

export function fd(o: Record<string, string | Blob>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.append(k, v);
  return f;
}
