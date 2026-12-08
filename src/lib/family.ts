import "server-only";
import { db } from "./db";

/** El socio, su grupo familiar y sus hermanos: a quiénes puede anotar desde el portal. */
export async function familyIds(memberId: string) {
  const me = await db.member.findUniqueOrThrow({ where: { id: memberId }, select: { id: true, holderId: true } });
  const family = await db.member.findMany({
    where: { OR: [{ id: me.id }, { holderId: me.holderId ?? me.id }, ...(me.holderId ? [{ id: me.holderId }] : [])] },
    select: { id: true },
  });
  return new Set([me.id, ...family.map((f) => f.id)]);
}
