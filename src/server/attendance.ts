"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { assertActivityInScope } from "@/lib/scope";
import { parseDay } from "@/lib/dates";
import { arDay } from "@/lib/booking/rules";

const STATUS = z.enum(["PRESENTE", "AUSENTE", "TARDE", "JUSTIFICADO"]);

export async function saveAttendance(groupId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("attendance.take", { action: true });
    const g = await db.activityGroup.findUniqueOrThrow({ where: { id: groupId }, include: { activity: true, enrollments: { select: { memberId: true } } } });
    assertActivityInScope(u, g.activityId);
    if (!g.activity.tracksAttendance) throw new UserError("Esta actividad no lleva asistencia");
    const date = parseDay(String(fd.get("date")));
    if (date > arDay(new Date())) throw new UserError("No se puede tomar asistencia a futuro");
    // Sólo socios inscriptos en el grupo (memberIds del form se ignoran si no pertenecen)
    const enrolled = new Set(g.enrollments.map((e) => e.memberId));
    const marks = [...enrolled].map((memberId) => ({ memberId, status: STATUS.parse(fd.get(`st_${memberId}`) ?? "AUSENTE") }));
    const notes = String(fd.get("notes") ?? "").slice(0, 500) || null;
    await db.$transaction(async (tx) => {
      const s = await tx.classSession.upsert({
        where: { groupId_date: { groupId, date } },
        create: { groupId, date, notes, takenById: u.id },
        update: { notes, takenById: u.id },
      });
      for (const m of marks) {
        await tx.attendance.upsert({ where: { sessionId_memberId: { sessionId: s.id, memberId: m.memberId } }, create: { sessionId: s.id, ...m }, update: { status: m.status } });
      }
    });
    await audit(u.id, "attendance.save", "ActivityGroup", groupId, { date: fd.get("date") as string, presentes: marks.filter((m) => m.status === "PRESENTE").length, total: marks.length });
    revalidatePath(`/admin/horarios/${groupId}/asistencia`);
    return `Asistencia guardada (${marks.filter((m) => m.status === "PRESENTE" || m.status === "TARDE").length}/${marks.length} presentes)`;
  });
}
