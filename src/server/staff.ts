"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { obj, optDate, optNum, optStr, reqStr, checkbox } from "@/lib/form";
import { canAccessStaff, assertActivityInScope } from "@/lib/scope";

const staffSchema = z.object({
  firstName: reqStr(),
  lastName: reqStr(),
  dni: optStr,
  email: optStr,
  phone: optStr,
  birthDate: optDate,
  address: optStr,
  emergencyContact: optStr,
  notes: optStr,
  active: checkbox,
});

export async function saveStaff(id: string | null, _: ActionState, fd: FormData) {
  let newId: string | null = null;
  const r = await run(async () => {
    const u = await requirePermission("staff.manage", { action: true });
    const d = staffSchema.parse(obj(fd));
    const data = { ...d, dni: d.dni ?? null, email: d.email ?? null, phone: d.phone ?? null, birthDate: d.birthDate ?? null, address: d.address ?? null, emergencyContact: d.emergencyContact ?? null, notes: d.notes ?? null };
    if (id) {
      if (!(await canAccessStaff(u, id))) throw new Error("No autorizado");
      await db.staff.update({ where: { id }, data });
      await audit(u.id, "staff.update", "Staff", id);
      revalidatePath(`/admin/profesores/${id}`);
    } else {
      // Un coordinador debe asignar un área de su alcance en el mismo alta (si no, el profesor quedaría huérfano)
      const activityId = optStr.parse(fd.get("activityId"));
      if (scopedActivityIds(u) && !activityId) throw new UserError("Elegí el área del profesor");
      if (activityId) assertActivityInScope(u, activityId);
      const s = await db.staff.create({ data: { ...data, ...(activityId ? { activities: { create: { activityId } } } : {}) } });
      await audit(u.id, "staff.create", "Staff", s.id);
      newId = s.id;
    }
  });
  if (newId) redirect(`/admin/profesores/${newId}`);
  return r;
}

const saSchema = z.object({
  activityId: reqStr(),
  role: reqStr(),
  level: optStr,
  certification: optStr,
  certificationExpiry: optDate,
  insuranceExpiry: optDate,
  hourlyRate: optNum,
  since: optDate,
  notes: optStr,
});

/** Alta/edición de la ficha del profesor dentro de un área */
export async function saveStaffActivity(staffId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("staff.manage", { action: true });
    if (!(await canAccessStaff(u, staffId))) throw new Error("No autorizado");
    const d = saSchema.parse(obj(fd));
    assertActivityInScope(u, d.activityId);
    const activity = await db.activity.findUniqueOrThrow({ where: { id: d.activityId } });
    if (d.level && activity.staffLevels.length && !activity.staffLevels.includes(d.level)) throw new UserError("Nivel inválido para el área");
    const data = {
      role: d.role,
      level: d.level ?? null,
      certification: d.certification ?? null,
      certificationExpiry: d.certificationExpiry ?? null,
      insuranceExpiry: d.insuranceExpiry ?? null,
      hourlyRate: d.hourlyRate ?? null,
      since: d.since ?? null,
      notes: d.notes ?? null,
    };
    await db.staffActivity.upsert({
      where: { staffId_activityId: { staffId, activityId: d.activityId } },
      create: { staffId, activityId: d.activityId, ...data },
      update: data,
    });
    await audit(u.id, "staff.activity_save", "Staff", staffId, { activityId: d.activityId, level: data.level });
    revalidatePath(`/admin/profesores/${staffId}`);
  });
}

export async function removeStaffActivity(id: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("staff.manage", { action: true });
    const sa = await db.staffActivity.findUniqueOrThrow({ where: { id } });
    assertActivityInScope(u, sa.activityId);
    await db.staffActivity.delete({ where: { id } });
    await audit(u.id, "staff.activity_remove", "Staff", sa.staffId, { activityId: sa.activityId });
    revalidatePath(`/admin/profesores/${sa.staffId}`);
    return "Quitado del área";
  });
}
