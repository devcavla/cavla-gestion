import "server-only";
import { db } from "./db";
import { scopedActivityIds, type CurrentUser } from "./session";

/** Un coordinador sólo accede a profesores que tengan al menos una ficha en sus áreas. */
export async function canAccessStaff(u: CurrentUser, staffId: string) {
  const scope = scopedActivityIds(u);
  if (!scope) return true;
  // Sin fichas en sus áreas → sin acceso (incluye profesores "huérfanos", que sólo ve un usuario sin alcance)
  return (await db.staffActivity.count({ where: { staffId, activityId: { in: scope } } })) > 0;
}

export function assertActivityInScope(u: CurrentUser, activityId: string | null) {
  const scope = scopedActivityIds(u);
  if (scope && (!activityId || !scope.includes(activityId))) throw new Error("No autorizado");
}

/** Instalaciones visibles para el usuario (según alcance) */
export function facilityScopeWhere(u: CurrentUser) {
  const scope = scopedActivityIds(u);
  return scope ? { activityId: { in: scope } } : {};
}
