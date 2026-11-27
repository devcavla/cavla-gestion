import "server-only";
import { redirect } from "next/navigation";
import { db } from "./db";
import { requireUser } from "./session";

/** Socio logueado con ficha ACTIVA vinculada */
export async function requireMember() {
  const u = await requireUser();
  if (!u.memberId) redirect("/socios");
  const m = await db.member.findUniqueOrThrow({ where: { id: u.memberId }, include: { family: true, holder: { include: { family: true } } } });
  return { u, m };
}
