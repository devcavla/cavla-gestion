"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { obj, optDate, optStr, reqStr } from "@/lib/form";

const schema = z.object({
  number: z.coerce.number().int().positive(),
  firstName: reqStr(),
  lastName: reqStr(),
  dni: z.string().trim().regex(/^\d{6,9}$/, "DNI sólo números"),
  email: optStr,
  phone: optStr,
  birthDate: optDate,
  category: reqStr(),
  status: z.enum(["ACTIVO", "MOROSO", "SUSPENDIDO", "BAJA"]),
  holderNumber: optStr,
  notes: optStr,
});

export async function saveMember(id: string | null, _: ActionState, fd: FormData) {
  let newId: string | null = null;
  const r = await run(async () => {
    const u = await requirePermission("members.manage", { action: true });
    const { holderNumber, ...d } = schema.parse(obj(fd));
    let holderId: string | null = null;
    if (holderNumber) {
      const h = await db.member.findUnique({ where: { number: Number(holderNumber) } });
      if (!h) throw new UserError(`No existe el socio titular nº ${holderNumber}`);
      if (h.id === id) throw new UserError("Un socio no puede ser su propio titular");
      if (h.holderId) throw new UserError("El titular indicado es adherente de otro grupo familiar");
      holderId = h.id;
    }
    const data = { ...d, email: d.email ?? null, phone: d.phone ?? null, birthDate: d.birthDate ?? null, notes: d.notes ?? null, holderId };
    if (id) {
      await db.member.update({ where: { id }, data });
      await audit(u.id, "member.update", "Member", id, { status: d.status });
      revalidatePath(`/admin/socios/${id}`);
    } else {
      const m = await db.member.create({ data });
      await audit(u.id, "member.create", "Member", m.id);
      newId = m.id;
    }
  });
  if (newId) redirect(`/admin/socios/${newId}`);
  return r;
}
