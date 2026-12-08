import "server-only";
import { db } from "./db";

export const REBUILD_KIND: Record<string, { label: string; icon: string; help: string }> = {
  GESTION: { label: "Gestión", icon: "📋", help: "Trámites, seguro, permisos, presupuestos." },
  MATERIAL: { label: "Materiales", icon: "🧱", help: "Lo que hay que comprar o conseguir donado." },
  TRABAJO: { label: "Manos", icon: "🛠️", help: "Jornadas de trabajo y oficios." },
  EQUIPAMIENTO: { label: "Equipamiento", icon: "🚣", help: "Lo que había adentro y hay que reponer." },
  DINERO: { label: "Fondos", icon: "💧", help: "Campañas, subsidios, rifas." },
  OTRO: { label: "Otro", icon: "📌", help: "" },
};

export const REBUILD_STATUS: Record<string, { label: string; cls: string }> = {
  PENDIENTE: { label: "Pendiente", cls: "badge-danger" },
  EN_CURSO: { label: "En curso", cls: "badge-accent" },
  COMPROMETIDO: { label: "Comprometido", cls: "badge-accent" },
  RESUELTO: { label: "Resuelto", cls: "badge-ok" },
  CANCELADO: { label: "Cancelado", cls: "badge" },
};

export const OFFER_STATUS: Record<string, { label: string; cls: string }> = {
  OFRECIDO: { label: "Se ofreció", cls: "badge-accent" },
  CONFIRMADO: { label: "Confirmado", cls: "badge" },
  RECIBIDO: { label: "Recibido", cls: "badge-ok" },
  CANCELADO: { label: "Cancelado", cls: "badge-danger" },
};

/** Cuánto se avanzó: resueltos sobre el total que cuenta (sin los cancelados). */
export function progress(items: { status: string }[]) {
  const total = items.filter((i) => i.status !== "CANCELADO").length;
  const listos = items.filter((i) => i.status === "RESUELTO").length;
  return { total, listos, pct: total ? Math.round((listos / total) * 100) : 0 };
}

/** Agrupa el plan por etapa, respetando el orden de carga. */
export function byStage<T extends { stage: string; order: number }>(items: T[]) {
  const m = new Map<string, T[]>();
  for (const i of [...items].sort((a, b) => a.stage.localeCompare(b.stage) || a.order - b.order)) {
    m.set(i.stage, [...(m.get(i.stage) ?? []), i]);
  }
  return [...m.entries()];
}

export function rebuildBySlug(slug: string, { publicOnly = false } = {}) {
  return db.rebuild.findUnique({
    where: { slug },
    include: {
      activity: { select: { name: true, color: true } },
      contacts: { orderBy: [{ order: "asc" }, { name: "asc" }] },
      items: {
        where: publicOnly ? { public: true } : {},
        orderBy: [{ stage: "asc" }, { order: "asc" }],
        include: { offers: { where: { status: { not: "CANCELADO" } }, select: { id: true, memberId: true, name: true, amount: true, status: true } } },
      },
    },
  });
}
