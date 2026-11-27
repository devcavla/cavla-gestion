import "server-only";
import type { Prisma, PaymentMethod } from "@prisma/client";
import { db } from "./db";
import { scopedActivityIds, type CurrentUser } from "./session";

/** Categorías que usa el sistema para los movimientos automáticos */
export const CATEGORY_KEYS = {
  reservas: "Reservas e instalaciones",
  cuotas: "Cuotas sociales",
  inscripciones: "Inscripciones a actividades",
  otros_ingresos: "Otros ingresos",
  honorarios: "Honorarios y sueldos",
  compras: "Compras y equipamiento",
  mantenimiento: "Mantenimiento y obras",
  servicios: "Servicios e impuestos",
  seguros: "Seguros",
  otros_egresos: "Otros egresos",
} as const;

/** Medio de pago → tipo de cuenta donde cae la plata */
const METHOD_ACCOUNT: Record<PaymentMethod, "EFECTIVO" | "BANCO" | "MERCADOPAGO" | "OTRO"> = {
  EFECTIVO: "EFECTIVO",
  TRANSFERENCIA: "BANCO",
  MERCADOPAGO: "MERCADOPAGO",
  TARJETA: "BANCO",
  OTRO: "OTRO",
};

const day = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/**
 * Registra en caja un pago aprobado de una reserva. Idempotente: `paymentId` es único,
 * así que si el webhook de Mercado Pago llega dos veces, el movimiento se crea una sola vez.
 * Nunca interrumpe el cobro: si falta configurar cuentas, avisa y sigue.
 */
export async function recordPaymentInCash(tx: Prisma.TransactionClient, paymentId: string, userId?: string | null) {
  const p = await tx.payment.findUnique({
    where: { id: paymentId },
    include: { booking: { include: { facility: { select: { name: true, activityId: true } }, unit: { select: { number: true, label: true, kind: true } } } } },
  });
  if (!p || p.status !== "APPROVED") return;
  if (await tx.cashMovement.findUnique({ where: { paymentId: p.id }, select: { id: true } })) return;

  const kind = METHOD_ACCOUNT[p.method];
  const [account, category] = await Promise.all([
    tx.cashAccount.findFirst({ where: { kind, active: true }, orderBy: { order: "asc" } }),
    tx.cashCategory.findUnique({ where: { key: "reservas" } }),
  ]);
  if (!account || !category) {
    console.warn("[caja] falta la cuenta o la categoría para registrar el pago", p.id);
    return;
  }
  const b = p.booking;
  const dest = b.unit ? ` · ${b.unit.kind === "COURT" ? b.unit.label : `Parcela ${b.unit.number}`}` : "";
  await tx.cashMovement.create({
    data: {
      date: day(new Date()),
      direction: "INGRESO",
      amount: p.amount,
      concept: `${b.facility.name}${dest} · ${b.code} · ${b.contactName}`,
      accountId: account.id,
      categoryId: category.id,
      activityId: b.facility.activityId,
      paymentId: p.id,
      memberId: b.memberId,
      receiptFileId: p.receiptFileId,
      createdById: userId ?? null,
    },
  });
}

/** Filtro por alcance de área: un usuario limitado sólo ve la caja de sus áreas */
export function cashScopeWhere(u: CurrentUser): Prisma.CashMovementWhereInput {
  const scope = scopedActivityIds(u);
  return scope ? { activityId: { in: scope } } : {};
}

export type Totals = { ingresos: number; egresos: number; saldo: number };

/** Un gasto esperando autorización (o rechazado) todavía no movió plata: no suma a saldos ni totales */
export const EFFECTIVE: Prisma.CashMovementWhereInput = { voidedAt: null, approval: { in: ["AUTOMATICA", "APROBADA"] } };

export async function totalsFor(where: Prisma.CashMovementWhereInput): Promise<Totals> {
  const rows = await db.cashMovement.groupBy({
    by: ["direction"],
    where: { ...where, ...EFFECTIVE },
    _sum: { amount: true },
  });
  const get = (d: string) => Number(rows.find((r) => r.direction === d)?._sum.amount ?? 0);
  const ingresos = get("INGRESO");
  const egresos = get("EGRESO");
  return { ingresos, egresos, saldo: ingresos - egresos };
}

/** Saldo por cuenta = saldo inicial + ingresos − egresos (sólo para quien ve toda la caja) */
export async function accountBalances() {
  const [accounts, rows] = await Promise.all([
    db.cashAccount.findMany({ where: { active: true }, orderBy: { order: "asc" } }),
    db.cashMovement.groupBy({ by: ["accountId", "direction"], where: EFFECTIVE, _sum: { amount: true } }),
  ]);
  return accounts.map((a) => {
    const sum = (d: string) => Number(rows.find((r) => r.accountId === a.id && r.direction === d)?._sum.amount ?? 0);
    return { ...a, balance: Number(a.initial) + sum("INGRESO") - sum("EGRESO") };
  });
}
