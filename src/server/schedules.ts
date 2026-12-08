"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { obj, optInt, optStr, optNum, optDate, reqStr, checkbox, time } from "@/lib/form";
import { assertActivityInScope } from "@/lib/scope";

const groupSchema = z.object({
  activityId: reqStr(),
  name: reqStr(),
  level: optStr,
  ageMin: optInt,
  ageMax: optInt,
  capacity: optInt,
  season: optStr,
  description: optStr,
  startDate: optDate,
  endDate: optDate,
  enrollmentUrl: optStr,
  enrollFrom: optDate,
  enrollTo: optDate,
  enrollNote: optStr,
  membersOnly: checkbox,
  selfEnroll: checkbox,
  active: checkbox,
});

async function groupInScope(groupId: string, u: Awaited<ReturnType<typeof requirePermission>>) {
  const g = await db.activityGroup.findUniqueOrThrow({ where: { id: groupId } });
  assertActivityInScope(u, g.activityId);
  return g;
}

export async function saveGroup(id: string | null, _: ActionState, fd: FormData) {
  let newId: string | null = null;
  const r = await run(async () => {
    const u = await requirePermission("schedules.manage", { action: true });
    const d = groupSchema.parse(obj(fd));
    assertActivityInScope(u, d.activityId);
    const data = {
      ...d, level: d.level ?? null, ageMin: d.ageMin ?? null, ageMax: d.ageMax ?? null, capacity: d.capacity ?? null, season: d.season ?? null,
      description: d.description ?? null, startDate: d.startDate ?? null, endDate: d.endDate ?? null, enrollmentUrl: d.enrollmentUrl ?? null,
    };
    if (id) {
      await groupInScope(id, u);
      await db.activityGroup.update({ where: { id }, data });
      await audit(u.id, "group.update", "ActivityGroup", id);
      revalidatePath(`/admin/horarios/${id}`);
    } else {
      const g = await db.activityGroup.create({ data });
      await audit(u.id, "group.create", "ActivityGroup", g.id);
      newId = g.id;
    }
  });
  if (newId) redirect(`/admin/horarios/${newId}`);
  return r;
}

const slotSchema = z.object({ dayOfWeek: z.coerce.number().int().min(0).max(6), startTime: time, endTime: time, location: optStr, staffId: optStr });

export async function addSlot(groupId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("schedules.manage", { action: true });
    const g = await groupInScope(groupId, u);
    const d = slotSchema.parse(obj(fd));
    if (d.endTime <= d.startTime) throw new UserError("La hora de fin debe ser posterior al inicio");
    if (d.staffId) {
      // El profesor debe pertenecer al área del grupo (BOLA: staffId viene del cliente)
      const sa = await db.staffActivity.findUnique({ where: { staffId_activityId: { staffId: d.staffId, activityId: g.activityId } }, include: { staff: true } });
      if (!sa || !sa.staff.active) throw new UserError("El profesor no pertenece a esta área");
      // Evitar superposición del mismo profesor
      const clash = await db.scheduleSlot.findFirst({
        where: { staffId: d.staffId, dayOfWeek: d.dayOfWeek, startTime: { lt: d.endTime }, endTime: { gt: d.startTime }, group: { active: true } },
        include: { group: true },
      });
      if (clash) {
        const visible = !scopedActivityIds(u) || scopedActivityIds(u)!.includes(clash.group.activityId);
        throw new UserError(`El profesor ya tiene ${visible ? clash.group.name : "otra clase"} ${clash.startTime}–${clash.endTime} ese día`);
      }
    }
    await db.scheduleSlot.create({ data: { groupId, ...d, location: d.location ?? null, staffId: d.staffId ?? null } });
    await audit(u.id, "slot.create", "ActivityGroup", groupId, d);
    revalidatePath(`/admin/horarios/${groupId}`);
    return "Horario agregado";
  });
}

export async function removeSlot(slotId: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("schedules.manage", { action: true });
    const s = await db.scheduleSlot.findUniqueOrThrow({ where: { id: slotId } });
    await groupInScope(s.groupId, u);
    await db.scheduleSlot.delete({ where: { id: slotId } });
    await audit(u.id, "slot.delete", "ActivityGroup", s.groupId);
    revalidatePath(`/admin/horarios/${s.groupId}`);
    return "Eliminado";
  });
}

/** Suma un alumno a la lista del grupo. Se lo busca por nº de socio o por DNI. */
export async function enroll(groupId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("schedules.manage", { action: true });
    const g = await groupInScope(groupId, u);
    const q = String(fd.get("q") ?? fd.get("number") ?? "").replace(/\D/g, "");
    if (!q) throw new UserError("Escribí el nº de socio o el DNI");
    // Hasta 5 cifras lo tomamos como nº de socio; de 6 en adelante, como DNI
    const m = q.length >= 6 ? await db.member.findUnique({ where: { dni: q } }) : await db.member.findUnique({ where: { number: Number(q) } });
    if (!m) throw new UserError(q.length >= 6 ? `No hay ninguna ficha con DNI ${q}. Si es nuevo, cargalo en Socios → Nuevo socio o Alta masiva.` : `No existe el socio nº ${q}`);
    if (m.status !== "ACTIVO") throw new UserError(`El socio está ${m.status}`);
    if (g.capacity) {
      const n = await db.enrollment.count({ where: { groupId } });
      if (n >= g.capacity) throw new UserError("Grupo completo");
    }
    if (await db.enrollment.findUnique({ where: { groupId_memberId: { groupId, memberId: m.id } } })) throw new UserError(`${m.firstName} ${m.lastName} ya está en la lista`);
    await db.enrollment.create({ data: { groupId, memberId: m.id } });
    await audit(u.id, "enrollment.create", "ActivityGroup", groupId, { memberId: m.id });
    revalidatePath(`/admin/horarios/${groupId}`);
    revalidatePath(`/admin/horarios/${groupId}/asistencia`);
    return `${m.firstName} ${m.lastName} inscripto`;
  });
}

export async function unenroll(enrollmentId: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("schedules.manage", { action: true });
    const e = await db.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } });
    await groupInScope(e.groupId, u);
    await db.enrollment.delete({ where: { id: enrollmentId } });
    await audit(u.id, "enrollment.delete", "ActivityGroup", e.groupId, { memberId: e.memberId });
    revalidatePath(`/admin/horarios/${e.groupId}`);
    return "Baja realizada";
  });
}

/** Cuota/arancel de un grupo (ej. "Enero 2027"). Monto 0 la da de baja. */
export async function saveFee(groupId: string, feeId: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("schedules.manage", { action: true });
    await groupInScope(groupId, u);
    const d = z.object({
      label: reqStr(60),
      amount: z.coerce.number().min(0).max(1_000_000_000),
      amountNonMember: optNum,
      period: optStr,
      notes: optStr,
    }).parse(obj(fd));
    if (d.period && !/^\d{4}-\d{2}$/.test(d.period)) throw new UserError("Período con formato AAAA-MM (ej. 2027-01)");
    const data = { label: d.label, amount: d.amount, amountNonMember: d.amountNonMember ?? null, period: d.period ?? null, notes: d.notes ?? null };
    if (feeId) await db.groupFee.update({ where: { id: feeId }, data });
    else await db.groupFee.create({ data: { groupId, ...data } });
    await audit(u.id, "group.fee_save", "ActivityGroup", groupId, { label: d.label, amount: d.amount });
    revalidatePath(`/admin/horarios/${groupId}`);
    return "Cuota guardada";
  });
}

export async function deleteFee(feeId: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("schedules.manage", { action: true });
    const fee = await db.groupFee.findUniqueOrThrow({ where: { id: feeId } });
    await groupInScope(fee.groupId, u);
    await db.groupFee.delete({ where: { id: feeId } });
    await audit(u.id, "group.fee_delete", "ActivityGroup", fee.groupId, { label: fee.label });
    revalidatePath(`/admin/horarios/${fee.groupId}`);
    return "Cuota eliminada";
  });
}
