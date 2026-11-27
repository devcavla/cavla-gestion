import "server-only";
import { db } from "./db";

export const EVENT_KIND: Record<string, { label: string; icon: string }> = {
  ASAMBLEA: { label: "Asamblea", icon: "📋" },
  EVENTO: { label: "Evento", icon: "🎉" },
  COMPETENCIA: { label: "Competencia", icon: "🏆" },
  JORNADA_TRABAJO: { label: "Jornada de trabajo", icon: "🛠️" },
  CAPACITACION: { label: "Capacitación", icon: "📚" },
  OTRO: { label: "Otro", icon: "📌" },
};

export const BENEFIT_CATEGORIES = ["Gastronomía", "Deportes y equipamiento", "Salud y bienestar", "Indumentaria", "Turismo y alojamiento", "Servicios", "Otros"];

/** Beneficios vigentes hoy (no vencidos y ya empezados) */
export async function activeBenefits(search?: string) {
  const now = new Date();
  const rows = await db.benefit.findMany({
    where: {
      active: true,
      AND: [
        { OR: [{ validFrom: null }, { validFrom: { lte: now } }] },
        { OR: [{ validUntil: null }, { validUntil: { gte: now } }] },
      ],
      ...(search
        ? { OR: [{ business: { contains: search, mode: "insensitive" } }, { title: { contains: search, mode: "insensitive" } }, { category: { contains: search, mode: "insensitive" } }, { description: { contains: search, mode: "insensitive" } }] }
        : {}),
    },
    orderBy: [{ featured: "desc" }, { order: "asc" }, { business: "asc" }],
  });
  return { featured: rows.filter((b) => b.featured), all: rows };
}

/** Próximos eventos publicados, con cuántos voluntarios se anotaron */
export async function upcomingEvents(limit = 20) {
  return db.clubEvent.findMany({
    where: { published: true, OR: [{ endAt: { gte: new Date() } }, { endAt: null, startAt: { gte: new Date(Date.now() - 12 * 3600000) } }] },
    include: {
      activity: { select: { name: true, color: true } },
      facility: { select: { slug: true, name: true, kind: true } },
      signups: { where: { status: { not: "CANCELADO" } }, select: { memberId: true } },
    },
    orderBy: { startAt: "asc" },
    take: limit,
  });
}

export function eventDate(startAt: Date, endAt: Date | null) {
  const f = (d: Date) => d.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "long", day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" });
  return endAt && endAt.toDateString() !== startAt.toDateString() ? `${f(startAt)} → ${f(endAt)}` : f(startAt) + (endAt ? ` a ${endAt.toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit" })}` : "");
}

/** Link de reserva asociado al evento, si apunta a una instalación */
export function facilityLink(f: { slug: string; kind: string } | null) {
  if (!f) return null;
  if (f.kind === "RAMP") return "/socios/rampa";
  if (f.kind === "DAY_USE") return "/socios/barlovento";
  if (f.kind === "LODGING") return `/socios/reservas/nueva?r=${f.slug}`;
  return null;
}
