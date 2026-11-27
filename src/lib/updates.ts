import "server-only";
import { db } from "./db";
import { arDay } from "./booking/rules";

export const UPDATE_STATUS: Record<string, { label: string; cls: string }> = {
  PLANIFICADO: { label: "Planificado", cls: "badge" },
  EN_CURSO: { label: "En curso", cls: "badge-accent" },
  TERMINADO: { label: "Terminado", cls: "badge-ok" },
};

/** Primer día del mes, N meses atrás */
export function monthsAgo(n: number) {
  const t = arDay(new Date());
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - n, 1));
}

export async function publishedUpdates(since?: Date, limit = 30) {
  return db.clubUpdate.findMany({
    where: { published: true, ...(since ? { happenedAt: { gte: since } } : {}) },
    include: { activity: { select: { name: true, color: true } }, photos: { orderBy: { order: "asc" } } },
    orderBy: [{ happenedAt: "desc" }, { order: "asc" }],
    take: limit,
  });
}

/**
 * Resumen del último mes con datos reales del sistema.
 * Sólo se muestran los números que el sistema efectivamente registra.
 */
export async function monthSummary() {
  const from = monthsAgo(0);
  const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, 1));
  const active = { voidedAt: null } as const;
  void active;

  const [bookings, nights, classes, events, volunteers, updates, newMembers, moorings] = await Promise.all([
    db.booking.count({ where: { checkIn: { gte: from, lt: to }, status: { in: ["CONFIRMED", "CHECKED_IN", "COMPLETED"] } } }),
    db.booking.aggregate({ where: { checkIn: { gte: from, lt: to }, status: { in: ["CONFIRMED", "CHECKED_IN", "COMPLETED"] }, facility: { kind: "LODGING" } }, _sum: { adultsMember: true, adultsNonMember: true, minorsMember: true, minorsNonMember: true } }),
    db.classSession.count({ where: { date: { gte: from, lt: to } } }),
    db.clubEvent.count({ where: { startAt: { gte: from, lt: to }, published: true } }),
    db.eventSignup.count({ where: { status: { not: "CANCELADO" }, event: { startAt: { gte: from, lt: to } } } }),
    db.clubUpdate.count({ where: { published: true, happenedAt: { gte: from, lt: to } } }),
    db.member.count({ where: { createdAt: { gte: from, lt: to } } }),
    db.mooringAssignment.count({ where: { createdAt: { gte: from, lt: to }, status: "ACTIVA" } }),
  ]);
  const s = nights._sum;
  const people = (s.adultsMember ?? 0) + (s.adultsNonMember ?? 0) + (s.minorsMember ?? 0) + (s.minorsNonMember ?? 0);

  const month = from.toLocaleDateString("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
  const items = [
    { n: bookings, label: bookings === 1 ? "reserva confirmada" : "reservas confirmadas" },
    { n: people, label: people === 1 ? "persona en los refugios" : "personas en los refugios" },
    { n: classes, label: classes === 1 ? "clase dictada" : "clases dictadas" },
    { n: events, label: events === 1 ? "evento del club" : "eventos del club" },
    { n: volunteers, label: volunteers === 1 ? "socio se ofreció a ayudar" : "socios se ofrecieron a ayudar" },
    { n: moorings, label: moorings === 1 ? "boya asignada" : "boyas asignadas" },
    { n: newMembers, label: newMembers === 1 ? "socio nuevo" : "socios nuevos" },
    { n: updates, label: updates === 1 ? "avance publicado" : "avances publicados" },
  ].filter((x) => x.n > 0);

  return { month, from, items };
}
