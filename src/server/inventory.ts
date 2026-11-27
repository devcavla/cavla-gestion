"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, type CurrentUser } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { obj, optStr, optNum, optInt, reqStr, checkbox, optDate } from "@/lib/form";
import { assertActivityInScope } from "@/lib/scope";

const itemSchema = z.object({
  activityId: reqStr(),
  name: reqStr(120),
  category: reqStr(60),
  code: optStr,
  serialNumber: optStr,
  minQuantity: optInt,
  unit: reqStr(20),
  location: optStr,
  condition: z.enum(["NUEVO", "BUENO", "REGULAR", "A_REPARAR", "BAJA"]),
  unitValue: optNum,
  loanable: checkbox,
  notes: optStr,
});

async function itemInScope(u: CurrentUser, itemId: string) {
  const it = await db.inventoryItem.findUniqueOrThrow({ where: { id: itemId } });
  assertActivityInScope(u, it.activityId);
  return it;
}
const touch = (id: string) => { revalidatePath(`/admin/inventario/${id}`); revalidatePath("/admin/inventario"); };

export async function saveItem(id: string | null, _: ActionState, fd: FormData) {
  let newId: string | null = null;
  const r = await run(async () => {
    const u = await requirePermission("inventory.manage", { action: true });
    const d = itemSchema.parse(obj(fd));
    assertActivityInScope(u, d.activityId);
    const data = { ...d, code: d.code ?? null, serialNumber: d.serialNumber ?? null, minQuantity: d.minQuantity ?? null, location: d.location ?? null, unitValue: d.unitValue ?? null, notes: d.notes ?? null };
    if (id) {
      const prev = await itemInScope(u, id);
      if (prev.activityId !== d.activityId) assertActivityInScope(u, d.activityId); // mover de área también requiere alcance en destino
      await db.inventoryItem.update({ where: { id }, data });
      await audit(u.id, "inventory.update", "InventoryItem", id);
      touch(id);
    } else {
      const initial = z.coerce.number().int().min(0).max(100000).parse(fd.get("initialQuantity") ?? 0);
      const it = await db.inventoryItem.create({
        data: { ...data, quantity: initial, movements: initial ? { create: { type: "ALTA", delta: initial, reason: "Alta inicial", userId: u.id } } : undefined },
      });
      await audit(u.id, "inventory.create", "InventoryItem", it.id, { initial });
      newId = it.id;
    }
  });
  if (newId) redirect(`/admin/inventario/${newId}`);
  return r;
}

/** Alta / baja / ajuste por conteo. El stock nunca queda negativo (update condicional atómico). */
export async function moveStock(itemId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("inventory.manage", { action: true });
    const it = await itemInScope(u, itemId);
    const type = z.enum(["ALTA", "BAJA", "AJUSTE"]).parse(fd.get("type"));
    const qty = z.coerce.number().int().min(0).max(100000).parse(fd.get("quantity"));
    const reason = optStr.parse(fd.get("reason"));
    if (type !== "AJUSTE" && qty === 0) throw new UserError("Cantidad mayor a 0");
    if (type === "BAJA" && !reason) throw new UserError("Indicá el motivo de la baja");
    await db.$transaction(async (tx) => {
      const cur = await tx.inventoryItem.findUniqueOrThrow({ where: { id: it.id } });
      const delta = type === "ALTA" ? qty : type === "BAJA" ? -qty : qty - cur.quantity;
      if (delta === 0) throw new UserError("El conteo coincide con el stock actual");
      const upd = await tx.inventoryItem.updateMany({ where: { id: it.id, quantity: { gte: -delta } }, data: { quantity: { increment: delta } } });
      if (upd.count === 0) throw new UserError(`Stock insuficiente (hay ${cur.quantity})`);
      await tx.inventoryMovement.create({ data: { itemId: it.id, type, delta, reason: reason ?? (type === "AJUSTE" ? "Conteo físico" : null), userId: u.id } });
    });
    await audit(u.id, `inventory.${type.toLowerCase()}`, "InventoryItem", it.id, { qty, reason: reason ?? null });
    touch(it.id);
    return "Movimiento registrado";
  });
}

export async function lendItem(itemId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("inventory.manage", { action: true });
    const it = await itemInScope(u, itemId);
    if (!it.loanable) throw new UserError("Este ítem no se presta");
    const qty = z.coerce.number().int().min(1).max(1000).parse(fd.get("quantity"));
    const memberNumber = optInt.parse(fd.get("memberNumber"));
    let memberId: string | null = null;
    let borrower = optStr.parse(fd.get("borrowerName"));
    if (memberNumber) {
      const m = await db.member.findUnique({ where: { number: memberNumber } });
      if (!m) throw new UserError(`No existe el socio nº ${memberNumber}`);
      memberId = m.id;
      borrower = `${m.firstName} ${m.lastName} (#${m.number})`;
    }
    if (!borrower) throw new UserError("Indicá el socio o el nombre de quien lo lleva");
    const dueDate = optDate.parse(fd.get("dueDate")) ?? null;
    await db.$transaction(async (tx) => {
      const upd = await tx.inventoryItem.updateMany({ where: { id: it.id, quantity: { gte: qty } }, data: { quantity: { decrement: qty } } });
      if (upd.count === 0) throw new UserError("No hay stock disponible para prestar");
      const loan = await tx.inventoryLoan.create({ data: { itemId: it.id, quantity: qty, memberId, borrowerName: borrower!, dueDate, notes: optStr.parse(fd.get("notes")) ?? null } });
      await tx.inventoryMovement.create({ data: { itemId: it.id, type: "PRESTAMO", delta: -qty, reason: `Préstamo a ${borrower}`, loanId: loan.id, userId: u.id } });
    });
    await audit(u.id, "inventory.lend", "InventoryItem", it.id, { qty, borrower });
    touch(it.id);
    return "Préstamo registrado";
  });
}

export async function returnLoan(loanId: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("inventory.manage", { action: true });
    const loan = await db.inventoryLoan.findUniqueOrThrow({ where: { id: loanId } });
    const it = await itemInScope(u, loan.itemId);
    await db.$transaction(async (tx) => {
      const upd = await tx.inventoryLoan.updateMany({ where: { id: loan.id, returnedAt: null }, data: { returnedAt: new Date() } });
      if (upd.count === 0) throw new UserError("Ya fue devuelto");
      await tx.inventoryItem.update({ where: { id: it.id }, data: { quantity: { increment: loan.quantity } } });
      await tx.inventoryMovement.create({ data: { itemId: it.id, type: "DEVOLUCION", delta: loan.quantity, reason: `Devolución de ${loan.borrowerName}`, loanId: loan.id, userId: u.id } });
    });
    await audit(u.id, "inventory.return", "InventoryItem", it.id, { loanId });
    touch(it.id);
    return "Devolución registrada";
  });
}
