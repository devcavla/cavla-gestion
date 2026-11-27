import "server-only";
import { db } from "./db";
import { scopedActivityIds, type CurrentUser } from "./session";
import { EFFECTIVE } from "./cash";

export type LineExecution = {
  categoryId: string;
  category: string;
  direction: "INGRESO" | "EGRESO";
  budgeted: number;
  executed: number;
  /** Diferencia: en egresos, positivo = queda disponible; negativo = excedido */
  available: number;
  pct: number;
  over: boolean;
};

/**
 * Presupuestado vs ejecutado de un presupuesto, por categoría.
 * Lo ejecutado sale de los movimientos de caja no anulados del año y del área.
 */
export async function budgetExecution(budgetId: string) {
  const b = await db.budget.findUniqueOrThrow({
    where: { id: budgetId },
    include: { lines: { include: { category: true } }, activity: { select: { id: true, name: true, color: true } } },
  });
  const from = new Date(Date.UTC(b.year, 0, 1));
  const to = new Date(Date.UTC(b.year + 1, 0, 1));
  const moves = await db.cashMovement.groupBy({
    by: ["categoryId"],
    where: { ...EFFECTIVE, date: { gte: from, lt: to }, activityId: b.activityId },
    _sum: { amount: true },
  });
  const executedOf = (categoryId: string) => Number(moves.find((m) => m.categoryId === categoryId)?._sum.amount ?? 0);

  const lines: LineExecution[] = b.lines.map((l) => {
    const budgeted = Number(l.amount);
    const executed = executedOf(l.categoryId);
    const available = budgeted - executed;
    return {
      categoryId: l.categoryId,
      category: l.category.name,
      direction: l.category.direction,
      budgeted,
      executed,
      available,
      pct: budgeted ? Math.round((executed / budgeted) * 100) : 0,
      // Un egreso excedido es un problema; un ingreso por encima de lo previsto es una buena noticia
      over: l.category.direction === "EGRESO" && executed > budgeted,
    };
  });

  // Gastos reales en categorías que el presupuesto no previó
  const unplanned = moves
    .filter((m) => !b.lines.some((l) => l.categoryId === m.categoryId))
    .map((m) => ({ categoryId: m.categoryId, executed: Number(m._sum.amount ?? 0) }));

  const sum = (dir: "INGRESO" | "EGRESO", k: "budgeted" | "executed") =>
    lines.filter((l) => l.direction === dir).reduce((t, l) => t + l[k], 0);

  return {
    budget: b,
    lines: lines.sort((x, y) => (x.direction === y.direction ? y.budgeted - x.budgeted : x.direction === "INGRESO" ? -1 : 1)),
    unplanned,
    totals: {
      ingresosBudget: sum("INGRESO", "budgeted"),
      ingresosReal: sum("INGRESO", "executed"),
      egresosBudget: sum("EGRESO", "budgeted"),
      egresosReal: sum("EGRESO", "executed"),
    },
  };
}

/**
 * ¿Este gasto necesita que lo apruebe la comisión?
 * Se compara contra el monto que el presupuesto aprobado del área autoriza de antemano.
 */
export async function needsApproval(year: number, activityId: string | null, amount: number) {
  const budget = await db.budget.findFirst({ where: { year, activityId, status: { in: ["APROBADO", "CERRADO"] } }, select: { autoApproveLimit: true } });
  const limit = budget?.autoApproveLimit == null ? null : Number(budget.autoApproveLimit);
  if (limit === null) return { needs: false, limit: null };
  return { needs: amount > limit, limit };
}

/** Cuánto queda disponible este año en una categoría de egreso de un área (según el presupuesto aprobado) */
export async function remainingFor(year: number, activityId: string | null, categoryId: string) {
  const budget = await db.budget.findFirst({
    where: { year, activityId, status: { in: ["APROBADO", "CERRADO"] } },
    include: { lines: { where: { categoryId } } },
  });
  if (!budget || budget.lines.length === 0) return null;
  const budgeted = Number(budget.lines[0].amount);
  const agg = await db.cashMovement.aggregate({
    where: { ...EFFECTIVE, activityId, categoryId, date: { gte: new Date(Date.UTC(year, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) } },
    _sum: { amount: true },
  });
  const executed = Number(agg._sum.amount ?? 0);
  return { budgeted, executed, available: budgeted - executed };
}

/** Áreas cuyo presupuesto del año puede ver/editar el usuario */
export function budgetScope(u: CurrentUser) {
  const scope = scopedActivityIds(u);
  return scope ? { activityId: { in: scope } } : {};
}
