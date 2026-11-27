"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { optStr, reqStr } from "@/lib/form";
import { parseDay } from "@/lib/dates";
import { assertActivityInScope } from "@/lib/scope";
import { sniff } from "@/lib/sniff";
import { putObject, MAX_FILE_BYTES } from "@/lib/s3";
import { needsApproval, remainingFor } from "@/lib/budget";

const movementSchema = z.object({
  date: z.string(),
  direction: z.enum(["INGRESO", "EGRESO"]),
  amount: z.coerce.number().positive("El monto debe ser mayor a 0").max(1_000_000_000),
  concept: reqStr(200),
  accountId: reqStr(),
  categoryId: reqStr(),
  activityId: optStr,
  memberNumber: optStr,
  notes: optStr,
});

export async function saveMovement(_: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("finance.manage", { action: true });
    const d = movementSchema.parse(Object.fromEntries(fd.entries()));
    const scope = scopedActivityIds(u);
    // Un usuario con alcance debe imputar el movimiento a un área suya
    if (scope && !d.activityId) throw new UserError("Elegí el área del movimiento");
    if (d.activityId) assertActivityInScope(u, d.activityId);

    const category = await db.cashCategory.findUniqueOrThrow({ where: { id: d.categoryId } });
    if (category.direction !== d.direction) throw new UserError(`"${category.name}" es una categoría de ${category.direction.toLowerCase()}`);

    let memberId: string | null = null;
    if (d.memberNumber) {
      const m = await db.member.findUnique({ where: { number: Number(d.memberNumber) } });
      if (!m) throw new UserError(`No existe el socio nº ${d.memberNumber}`);
      memberId = m.id;
    }

    // Comprobante opcional
    let receiptFileId: string | null = null;
    const file = fd.get("file");
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_FILE_BYTES) throw new UserError("El comprobante no puede superar los 10 MB");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const type = sniff(bytes);
      if (!type) throw new UserError("Comprobante: sólo PDF, JPG, PNG o WEBP");
      const key = await putObject("cash", u.id, file.name, type, bytes);
      const fo = await db.fileObject.create({
        data: { key, filename: file.name.slice(0, 200), contentType: type, size: file.size, entity: "CashMovement", entityId: "pendiente", category: "Comprobante", uploadedById: u.id },
      });
      receiptFileId = fo.id;
    }

    // Los egresos por encima del monto que el presupuesto autoriza quedan a la espera de la comisión
    const date = parseDay(d.date);
    const approval = d.direction === "EGRESO" && (await needsApproval(date.getUTCFullYear(), d.activityId ?? null, d.amount)).needs ? "PENDIENTE" : "AUTOMATICA";

    const mv = await db.cashMovement.create({
      data: {
        date,
        approval,
        direction: d.direction,
        amount: d.amount,
        concept: d.concept,
        accountId: d.accountId,
        categoryId: d.categoryId,
        activityId: d.activityId ?? null,
        memberId,
        notes: d.notes ?? null,
        receiptFileId,
        createdById: u.id,
      },
    });
    if (receiptFileId) await db.fileObject.update({ where: { id: receiptFileId }, data: { entityId: mv.id } });
    await audit(u.id, `cash.${d.direction.toLowerCase()}`, "CashMovement", mv.id, { amount: d.amount, concept: d.concept, approval });
    revalidatePath("/admin/caja");
    if (approval === "PENDIENTE") {
      const r = await remainingFor(date.getUTCFullYear(), d.activityId ?? null, d.categoryId);
      const disponible = r ? ` Disponible en la partida: ${r.available.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 })}.` : "";
      return `Gasto cargado: supera el monto preaprobado y queda esperando a la comisión directiva.${disponible}`;
    }
    return "Movimiento registrado";
  });
}

/** No se borran: se anulan, y el movimiento queda visible tachado con su motivo. */
export async function voidMovement(id: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("finance.manage", { action: true });
    const mv = await db.cashMovement.findUniqueOrThrow({ where: { id } });
    if (mv.voidedAt) throw new UserError("Ya está anulado");
    const scope = scopedActivityIds(u);
    if (scope && (!mv.activityId || !scope.includes(mv.activityId))) throw new Error("No autorizado");
    const reason = optStr.parse(fd.get("reason"));
    if (!reason) throw new UserError("Indicá el motivo de la anulación");
    await db.cashMovement.update({ where: { id }, data: { voidedAt: new Date(), voidReason: reason, voidedById: u.id } });
    await audit(u.id, "cash.void", "CashMovement", id, { reason, amount: Number(mv.amount) });
    revalidatePath("/admin/caja");
    return "Movimiento anulado";
  });
}

export async function saveAccount(id: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("finance.manage", { action: true });
    if (scopedActivityIds(u)) throw new Error("No autorizado"); // las cuentas son del club, no de un área
    const d = z.object({
      name: reqStr(80),
      kind: z.enum(["EFECTIVO", "BANCO", "MERCADOPAGO", "OTRO"]),
      initial: z.coerce.number().max(1_000_000_000),
      active: z.preprocess((v) => v === "on", z.boolean()),
    }).parse(Object.fromEntries(fd.entries()));
    if (id) await db.cashAccount.update({ where: { id }, data: d });
    else await db.cashAccount.create({ data: d });
    await audit(u.id, id ? "cash.account_update" : "cash.account_create", "CashAccount", id ?? undefined, { name: d.name });
    revalidatePath("/admin/caja/cuentas");
    return "Cuenta guardada";
  });
}

export async function saveCategory(id: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("finance.manage", { action: true });
    if (scopedActivityIds(u)) throw new Error("No autorizado");
    const name = reqStr(80).parse(fd.get("name"));
    const active = fd.get("active") === "on";
    if (id) {
      await db.cashCategory.update({ where: { id }, data: { name, active } });
    } else {
      const direction = z.enum(["INGRESO", "EGRESO"]).parse(fd.get("direction"));
      const key = name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").slice(0, 30);
      if (await db.cashCategory.findUnique({ where: { key } })) throw new UserError("Ya existe una categoría con ese nombre");
      await db.cashCategory.create({ data: { key, name, direction, active, order: 99 } });
    }
    await audit(u.id, "cash.category_save", "CashCategory", id ?? undefined, { name });
    revalidatePath("/admin/caja/cuentas");
    return "Categoría guardada";
  });
}

/** La comisión directiva autoriza (o rechaza) un gasto que superó el monto preaprobado */
export async function decideApproval(id: string, approve: boolean, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("budget.approve", { action: true });
    const mv = await db.cashMovement.findUniqueOrThrow({ where: { id } });
    if (mv.approval !== "PENDIENTE") throw new UserError("Ese gasto ya fue resuelto");
    const note = optStr.parse(fd.get("note")) ?? null;
    if (!approve && !note) throw new UserError("Indicá el motivo del rechazo");
    await db.cashMovement.update({
      where: { id },
      data: { approval: approve ? "APROBADA" : "RECHAZADA", approvalNote: note, approvedAt: new Date(), approvedById: u.id },
    });
    await audit(u.id, approve ? "cash.approve" : "cash.reject", "CashMovement", id, { amount: Number(mv.amount), note });
    revalidatePath("/admin/caja");
    return approve ? "Gasto aprobado" : "Gasto rechazado";
  });
}
