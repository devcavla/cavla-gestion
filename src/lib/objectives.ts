import "server-only";
import { db } from "./db";

export const OBJECTIVE_STATUS: Record<string, { label: string; cls: string; help: string }> = {
  PROPUESTO: { label: "Propuesto", cls: "badge", help: "Redactado, todavía sin aprobar por la comisión." },
  EN_CURSO: { label: "En curso", cls: "badge-accent", help: "Aprobado y en marcha." },
  LOGRADO: { label: "Logrado", cls: "badge-ok", help: "Cumplido." },
  PAUSADO: { label: "Pausado", cls: "badge", help: "Frenado por ahora, sin descartar." },
  CANCELADO: { label: "Cancelado", cls: "badge-danger", help: "Se decidió no seguirlo." },
};

/** Los objetivos generales del club, con los de área que se le alinean. */
export function clubObjectives() {
  return db.objective.findMany({
    where: { activityId: null, active: true },
    orderBy: [{ order: "asc" }, { code: "asc" }],
    include: {
      _count: { select: { updates: true, events: true } },
      children: {
        where: { active: true },
        orderBy: [{ order: "asc" }, { code: "asc" }],
        include: { activity: { select: { id: true, name: true, color: true } }, _count: { select: { updates: true, events: true } } },
      },
    },
  });
}

/** Objetivos de un área, con el objetivo del club al que se alinean. */
export function areaObjectives(activityId: string) {
  return db.objective.findMany({
    where: { activityId, active: true },
    orderBy: [{ order: "asc" }, { code: "asc" }],
    include: { parent: { select: { code: true, title: true } }, _count: { select: { updates: true, events: true } } },
  });
}

/**
 * Línea de tiempo de un área: lo que pasó, de lo más reciente a lo más viejo.
 * `onlyMilestones` deja sólo los hitos, para la historia larga.
 */
export function areaTimeline(activityId: string | null, { onlyMilestones = false, limit = 50, publishedOnly = false } = {}) {
  return db.clubUpdate.findMany({
    where: {
      ...(activityId ? { activityId } : {}),
      ...(onlyMilestones ? { milestone: true } : {}),
      ...(publishedOnly ? { published: true } : {}),
    },
    orderBy: [{ happenedAt: "desc" }, { order: "asc" }],
    take: limit,
    include: {
      activity: { select: { name: true, color: true } },
      objective: { select: { code: true, title: true } },
      photos: { orderBy: { order: "asc" } },
    },
  });
}

/** Objetivos que se pueden elegir al cargar un avance o un evento. */
export function selectableObjectives(activityIds?: string[]) {
  return db.objective.findMany({
    where: { active: true, ...(activityIds ? { OR: [{ activityId: null }, { activityId: { in: activityIds } }] } : {}) },
    orderBy: [{ activityId: "asc" }, { order: "asc" }, { code: "asc" }],
    select: { id: true, code: true, title: true, activity: { select: { name: true } } },
  });
}
