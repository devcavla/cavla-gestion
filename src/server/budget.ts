"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { optStr } from "@/lib/form";
import { assertActivityInScope } from "@/lib/scope";

const yearSchema = z.coerce.number().int().min(2020).max(2100);

async function editable(id: string, u: Awaited<ReturnType<typeof requirePermission>>) {
  const b = await db.budget.findUniqueOrThrow({ where: { id } });
  const scope = scopedActivityIds(u);
  if (scope && (!b.activityId || !scope.includes(b.activityId))) throw new Error("No autorizado");
  if (b.status !== "BORRADOR") throw new UserError("El presupuesto ya está aprobado: para cambiarlo, volvelo a borrador");
  return b;
}

export async function createBudget(_: ActionState, fd: FormData) {
  let dest: string | null = null;
  const r = await run(async () => {
    const u = await requirePermission("finance.manage", { action: true });
    const year = yearSchema.parse(fd.get("year"));
    const activityId = optStr.parse(fd.get("activityId")) ?? null;
    const scope = scopedActivityIds(u);
    if (scope && !activityId) throw new UserError("Elegí el área");
    if (activityId) assertActivityInScope(u, activityId);
    if (await db.budget.findFirst({ where: { year, activityId } })) throw new UserError(`Ya existe un presupuesto ${year} para esa área`);

    // Arranca con las categorías del año anterior, si había
    const prev = await db.budget.findFirst({ where: { year: year - 1, activityId }, include: { lines: true } });
    const b = await db.budget.create({
      data: {
        year, activityId, createdById: u.id,
        lines: prev ? { create: prev.lines.map((l) => ({ categoryId: l.categoryId, amount: l.amount })) } : undefined,
      },
    });
    await audit(u.id, "budget.create", "Budget", b.id, { year, copiedFrom: prev ? year - 1 : null });
    dest = `/admin/caja/presupuesto/${b.id}`;
  });
  if (dest) redirect(dest);
  return r;
}

export async function saveLine(budgetId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("finance.manage", { action: true });
    await editable(budgetId, u);
    const categoryId = z.string().min(1).parse(fd.get("categoryId"));
    const amount = z.coerce.number().min(0).max(1_000_000_000).parse(fd.get("amount"));
    const notes = optStr.parse(fd.get("notes")) ?? null;
    if (amount === 0) {
      await db.budgetLine.deleteMany({ where: { budgetId, categoryId } });
    } else {
      await db.budgetLine.upsert({
        where: { budgetId_categoryId: { budgetId, categoryId } },
        create: { budgetId, categoryId, amount, notes },
        update: { amount, notes },
      });
    }
    revalidatePath(`/admin/caja/presupuesto/${budgetId}`);
    return amount === 0 ? "Partida quitada" : "Partida guardada";
  });
}

export async function approveBudget(id: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("budget.approve", { action: true });
    const b = await db.budget.findUniqueOrThrow({ where: { id }, include: { lines: true } });
    if (b.status !== "BORRADOR") throw new UserError("Sólo se aprueba un borrador");
    if (b.lines.length === 0) throw new UserError("Cargá al menos una partida antes de aprobar");
    const approvedBy = optStr.parse(fd.get("approvedBy"));
    if (!approvedBy) throw new UserError("Indicá el acta o la reunión que lo aprobó");
    await db.budget.update({ where: { id }, data: { status: "APROBADO", approvedAt: new Date(), approvedBy, approvedById: u.id } });
    await audit(u.id, "budget.approve", "Budget", id, { year: b.year, approvedBy, partidas: b.lines.length });
    revalidatePath(`/admin/caja/presupuesto/${id}`);
    revalidatePath("/admin/caja/presupuesto");
    return "Presupuesto aprobado";
  });
}

export async function setBudgetStatus(id: string, to: "BORRADOR" | "CERRADO", _: ActionState) {
  return run(async () => {
    const u = await requirePermission("budget.approve", { action: true });
    const b = await db.budget.findUniqueOrThrow({ where: { id } });
    if (to === "CERRADO" && b.status !== "APROBADO") throw new UserError("Sólo se cierra un presupuesto aprobado");
    if (to === "BORRADOR" && b.status === "CERRADO") throw new UserError("El ejercicio está cerrado");
    await db.budget.update({ where: { id }, data: { status: to, ...(to === "BORRADOR" ? { approvedAt: null, approvedBy: null, approvedById: null } : {}) } });
    await audit(u.id, `budget.${to.toLowerCase()}`, "Budget", id, { year: b.year, from: b.status });
    revalidatePath(`/admin/caja/presupuesto/${id}`);
    return to === "BORRADOR" ? "Volvió a borrador: se puede editar" : "Ejercicio cerrado";
  });
}

export async function saveApprovalLimit(id: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("budget.approve", { action: true });
    await db.budget.findUniqueOrThrow({ where: { id } });
    const raw = String(fd.get("autoApproveLimit") ?? "").trim();
    const limit = raw === "" ? null : z.coerce.number().min(0).max(1_000_000_000).parse(raw);
    await db.budget.update({ where: { id }, data: { autoApproveLimit: limit } });
    await audit(u.id, "budget.approval_limit", "Budget", id, { limit });
    revalidatePath(`/admin/caja/presupuesto/${id}`);
    return limit === null ? "Sin control: todos los gastos pasan directo" : "Monto preaprobado actualizado";
  });
}

export async function saveBudgetNotes(id: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("finance.manage", { action: true });
    await db.budget.findUniqueOrThrow({ where: { id } });
    await db.budget.update({ where: { id }, data: { notes: optStr.parse(fd.get("notes")) ?? null } });
    await audit(u.id, "budget.notes", "Budget", id);
    revalidatePath(`/admin/caja/presupuesto/${id}`);
  });
}
