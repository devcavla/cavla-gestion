import "server-only";
import { db } from "./db";
import { scopedActivityIds, type CurrentUser } from "./session";
import { arDay } from "./booking/rules";

export type ClassOfDay = {
  groupId: string;
  group: string;
  activity: { name: string; color: string; slug: string };
  startTime: string;
  endTime: string;
  location: string | null;
  staff: string | null;
  enrolled: number;
  taken: boolean;
  present: number | null;
};

/**
 * Clases programadas para un día, en las áreas que lleva asistencia y que el usuario puede ver.
 * Incluye si ya se tomó y cuántos presentes hubo.
 */
export async function classesOfDay(u: CurrentUser, day: Date): Promise<ClassOfDay[]> {
  const scope = scopedActivityIds(u);
  const dow = day.getUTCDay();
  const slots = await db.scheduleSlot.findMany({
    where: {
      dayOfWeek: dow,
      group: { active: true, activity: { active: true, tracksAttendance: true, ...(scope ? { id: { in: scope } } : {}) } },
    },
    include: {
      staff: { select: { firstName: true, lastName: true } },
      group: { include: { activity: { select: { name: true, color: true, slug: true } }, _count: { select: { enrollments: true } } } },
    },
    orderBy: [{ startTime: "asc" }],
  });
  if (slots.length === 0) return [];

  const sessions = await db.classSession.findMany({
    where: { date: day, groupId: { in: [...new Set(slots.map((s) => s.groupId))] } },
    include: { attendance: { select: { status: true } } },
  });

  return slots.map((s) => {
    const sess = sessions.find((x) => x.groupId === s.groupId);
    return {
      groupId: s.groupId,
      group: s.group.name,
      activity: s.group.activity,
      startTime: s.startTime,
      endTime: s.endTime,
      location: s.location,
      staff: s.staff ? `${s.staff.firstName} ${s.staff.lastName}` : null,
      enrolled: s.group._count.enrollments,
      taken: !!sess,
      present: sess ? sess.attendance.filter((a) => a.status === "PRESENTE" || a.status === "TARDE").length : null,
    };
  });
}

/** Clases de hoy que todavía no tienen la asistencia tomada */
export async function pendingToday(u: CurrentUser) {
  const today = arDay(new Date());
  const classes = await classesOfDay(u, today);
  return classes.filter((c) => !c.taken && c.enrolled > 0);
}
