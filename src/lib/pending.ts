import "server-only";
import { cache } from "react";
import { db } from "./db";
import { hasPerm, scopedActivityIds, type CurrentUser } from "./session";
import { arDay } from "./booking/rules";
import { addDays } from "./dates";
import { pendingToday } from "./attendance";

export type Priority = "URGENTE" | "HOY" | "AVISO";
export type Module = "reservas" | "inventario" | "profesores" | "asistencia" | "horarios" | "becas";
export type PendingTask = {
  key: string;
  priority: Priority;
  module: Module;
  count: number;
  text: string; // ya pluralizado
  detail?: string;
  area: { id: string; name: string; color: string } | null;
  href: string;
  cta: string;
};

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const ORDER: Record<Priority, number> = { URGENTE: 0, HOY: 1, AVISO: 2 };

type AreaRef = { id: string; name: string; color: string } | null;
/** Agrupa por área: una fila por (tipo de tarea, área) */
function byArea<T>(rows: T[], areaOf: (r: T) => AreaRef) {
  const m = new Map<string, { area: AreaRef; rows: T[] }>();
  for (const r of rows) {
    const a = areaOf(r);
    const k = a?.id ?? "-";
    if (!m.has(k)) m.set(k, { area: a, rows: [] });
    m.get(k)!.rows.push(r);
  }
  return [...m.values()];
}

/**
 * Tareas pendientes del usuario según permisos y alcance por área.
 * Cacheado por request: lo usan el menú lateral, el Inicio y el tablero de área.
 */
export const getPendingTasks = cache(async (u: CurrentUser): Promise<PendingTask[]> => {
  const scope = scopedActivityIds(u);
  const inScope = scope ? { activityId: { in: scope } } : {};
  const today = arDay(new Date());
  const soon = addDays(today, 3);
  const tasks: PendingTask[] = [];
  const facSel = { select: { name: true, slug: true, kind: true, activity: { select: { id: true, name: true, color: true } } } } as const;

  if (hasPerm(u, "bookings.read")) {
    const fac = { facility: inScope };
    const [receipts, rampReq, trekking, codes, review, unpaidToday] = await Promise.all([
      db.payment.findMany({ where: { status: "PENDING", receiptFileId: { not: null }, booking: fac }, select: { booking: { select: { facility: facSel } } } }),
      db.booking.findMany({ where: { ...fac, status: "REQUESTED" }, select: { createdAt: true, facility: facSel } }),
      db.booking.findMany({ where: { ...fac, status: "CONFIRMED", trekkingOk: false, checkIn: { gte: today, lte: soon }, facility: { ...inScope, kind: "LODGING" } }, select: { facility: facSel } }),
      db.booking.findMany({ where: { ...fac, status: "CONFIRMED", trekkingOk: true, codeReleasedAt: null, checkIn: { gte: today, lte: soon }, facility: { ...inScope, kind: "LODGING" } }, select: { facility: facSel } }),
      db.booking.findMany({ where: { ...fac, needsReview: true, status: { in: ["PENDING_PAYMENT", "CONFIRMED", "CANCELLED"] } }, select: { status: true, facility: facSel } }),
      db.booking.findMany({ where: { ...fac, checkIn: today, status: "PENDING_PAYMENT", facility: { ...inScope, kind: "DAY_USE" } }, select: { facility: facSel } }),
    ]);
    for (const g of byArea(receipts, (r) => r.booking.facility.activity)) {
      tasks.push({ key: `receipts-${g.area?.id}`, priority: "URGENTE", module: "reservas", count: g.rows.length, text: plural(g.rows.length, "comprobante de pago para validar", "comprobantes de pago para validar"), area: g.area, href: "/admin/reservas", cta: "Validar" });
    }
    const overdueBefore = new Date(new Date().getTime() - 72 * 3600000);
    for (const g of byArea(rampReq, (r) => r.facility.activity)) {
      const late = g.rows.filter((r) => r.createdAt < overdueBefore).length;
      tasks.push({ key: `ramp-${g.area?.id}`, priority: "URGENTE", module: "reservas", count: g.rows.length, text: plural(g.rows.length, "solicitud de rampa para confirmar", "solicitudes de rampa para confirmar"), detail: late ? `${late} fuera del plazo de 72 h` : "plazo: 72 h", area: g.area, href: "/admin/reservas/rampa", cta: "Confirmar" });
    }
    for (const g of byArea(trekking, (r) => r.facility.activity)) {
      tasks.push({ key: `trek-${g.area?.id}`, priority: "URGENTE", module: "reservas", count: g.rows.length, text: plural(g.rows.length, "reserva sin registro de trekking", "reservas sin registro de trekking"), detail: "próximos 3 días", area: g.area, href: "/admin/reservas", cta: "Revisar" });
    }
    for (const g of byArea(codes, (r) => r.facility.activity)) {
      tasks.push({ key: `codes-${g.area?.id}`, priority: "HOY", module: "reservas", count: g.rows.length, text: plural(g.rows.length, "código de candado para liberar", "códigos de candado para liberar"), area: g.area, href: "/admin/reservas", cta: "Liberar" });
    }
    for (const g of byArea(unpaidToday, (r) => r.facility.activity)) {
      tasks.push({ key: `unpaid-${g.area?.id}`, priority: "HOY", module: "reservas", count: g.rows.length, text: plural(g.rows.length, "reserva de hoy sin cobrar", "reservas de hoy sin cobrar"), area: g.area, href: "/admin/reservas/barlovento", cta: "Cobrar" });
    }
    for (const g of byArea(review, (r) => r.facility.activity)) {
      const refunds = g.rows.filter((r) => r.status === "CANCELLED").length;
      tasks.push({ key: `review-${g.area?.id}`, priority: "HOY", module: "reservas", count: g.rows.length, text: plural(g.rows.length, "reserva para revisar", "reservas para revisar"), detail: refunds ? `${plural(refunds, "reintegro", "reintegros")}` : "socios CAB a verificar", area: g.area, href: "/admin/reservas", cta: "Revisar" });
    }
  }

  if (hasPerm(u, "attendance.take")) {
    const classes = await pendingToday(u);
    const byActivity = new Map<string, { name: string; color: string; n: number }>();
    for (const c of classes) {
      const cur = byActivity.get(c.activity.slug) ?? { name: c.activity.name, color: c.activity.color, n: 0 };
      cur.n++;
      byActivity.set(c.activity.slug, cur);
    }
    for (const [slug, v] of byActivity) {
      tasks.push({
        key: `att-${slug}`, priority: "HOY", module: "asistencia", count: v.n,
        text: plural(v.n, "clase de hoy sin tomar asistencia", "clases de hoy sin tomar asistencia"),
        area: { id: slug, name: v.name, color: v.color }, href: "/admin/asistencia", cta: "Tomar",
      });
    }
  }

  if (hasPerm(u, "inventory.read")) {
    const [items, loans] = await Promise.all([
      db.inventoryItem.findMany({ where: { active: true, minQuantity: { not: null }, ...inScope }, select: { quantity: true, minQuantity: true, activity: { select: { id: true, name: true, color: true, slug: true } } } }),
      db.inventoryLoan.findMany({ where: { returnedAt: null, dueDate: { lt: today }, item: inScope }, select: { borrowerName: true, item: { select: { name: true, activity: { select: { id: true, name: true, color: true, slug: true } } } } } }),
    ]);
    const low = items.filter((i) => i.quantity <= (i.minQuantity ?? -1));
    for (const g of byArea(low, (r) => r.activity)) {
      tasks.push({ key: `low-${g.area?.id}`, priority: "AVISO", module: "inventario", count: g.rows.length, text: plural(g.rows.length, "ítem con stock bajo", "ítems con stock bajo"), area: g.area, href: `/admin/inventario?bajo=1&area=${g.rows[0].activity.slug}`, cta: "Ver" });
    }
    for (const g of byArea(loans, (r) => r.item.activity)) {
      tasks.push({ key: `loans-${g.area?.id}`, priority: "AVISO", module: "inventario", count: g.rows.length, text: plural(g.rows.length, "préstamo vencido", "préstamos vencidos"), detail: g.rows.slice(0, 2).map((l) => `${l.item.name} · ${l.borrowerName}`).join(", "), area: g.area, href: `/admin/inventario?area=${g.rows[0].item.activity.slug}`, cta: "Ver" });
    }
  }

  if (hasPerm(u, "staff.read")) {
    const limit = addDays(today, 45);
    const sas = await db.staffActivity.findMany({
      where: { ...inScope, staff: { active: true }, OR: [{ certificationExpiry: { lte: limit } }, { insuranceExpiry: { lte: limit } }] },
      select: { certificationExpiry: true, insuranceExpiry: true, activity: { select: { id: true, name: true, color: true, slug: true } } },
    });
    for (const g of byArea(sas, (r) => r.activity)) {
      const expired = g.rows.filter((r) => (r.certificationExpiry && r.certificationExpiry < today) || (r.insuranceExpiry && r.insuranceExpiry < today)).length;
      tasks.push({ key: `exp-${g.area?.id}`, priority: expired ? "HOY" : "AVISO", module: "profesores", count: g.rows.length, text: plural(g.rows.length, "profesor con certificación o seguro por vencer", "profesores con certificación o seguro por vencer"), detail: expired ? `${plural(expired, "ya vencido", "ya vencidos")}` : "próximos 45 días", area: g.area, href: `/admin/profesores?area=${g.rows[0].activity.slug}`, cta: "Ver" });
    }
  }

  if (hasPerm(u, "schedules.manage")) {
    const reqs = await db.enrollment.findMany({
      where: { status: "PENDIENTE", group: inScope },
      select: { group: { select: { name: true, activity: { select: { id: true, name: true, color: true, slug: true } } } } },
    });
    for (const g of byArea(reqs, (r) => r.group.activity)) {
      tasks.push({
        key: `enroll-${g.area?.id}`, priority: "HOY", module: "horarios", count: g.rows.length,
        text: plural(g.rows.length, "inscripción pedida por el portal", "inscripciones pedidas por el portal"),
        detail: [...new Set(g.rows.map((r) => r.group.name))].slice(0, 3).join(", "),
        area: g.area, href: `/admin/horarios?area=${g.rows[0].group.activity?.slug ?? ""}`, cta: "Confirmar",
      });
    }
  }

  if (hasPerm(u, "scholarships.manage")) {
    const becas = await db.scholarshipApplication.count({ where: { status: { in: ["PENDIENTE", "EN_EVALUACION"] } } });
    if (becas > 0) {
      tasks.push({
        key: "becas", priority: "AVISO", module: "becas", count: becas,
        text: plural(becas, "solicitud de beca sin resolver", "solicitudes de beca sin resolver"),
        area: null, href: "/admin/becas", cta: "Resolver",
      });
    }
  }

  return tasks.sort((a, b) => ORDER[a.priority] - ORDER[b.priority] || b.count - a.count);
});

/** Contadores para el menú: cuenta las filas que requieren acción (URGENTE/HOY) o avisos */
export function navBadges(tasks: PendingTask[]) {
  const out: Partial<Record<Module, { n: number; urgent: boolean }>> = {};
  for (const t of tasks) {
    const cur = out[t.module] ?? { n: 0, urgent: false };
    cur.n += t.count;
    cur.urgent ||= t.priority !== "AVISO";
    out[t.module] = cur;
  }
  return out;
}
