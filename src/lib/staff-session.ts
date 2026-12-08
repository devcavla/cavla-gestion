import "server-only";
import { redirect } from "next/navigation";
import { db } from "./db";
import { requireUser } from "./session";

/**
 * El usuario del profesor, con su ficha. El backoffice lo vincula desde Usuarios y roles;
 * sin ese vínculo no hay sección de profesor.
 */
export async function requireStaffUser() {
  const u = await requireUser();
  if (!u.staffId) redirect("/admin");
  const staff = await db.staff.findUnique({ where: { id: u.staffId }, include: { activities: { include: { activity: true } } } });
  if (!staff || !staff.active) redirect("/admin");
  return { u, staff };
}
