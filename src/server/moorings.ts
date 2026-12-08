"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { obj, optStr, optNum, optDate, reqStr } from "@/lib/form";
import { assertActivityInScope } from "@/lib/scope";
import { parseDay } from "@/lib/dates";
import { arDay } from "@/lib/booking/rules";

async function mooringFacility(u: Awaited<ReturnType<typeof requirePermission>>) {
  const f = await db.facility.findFirstOrThrow({ where: { kind: "MOORINGS" } });
  assertActivityInScope(u, f.activityId);
  return f;
}

/** Agrega una boya en el punto del mapa donde se hizo click */
export async function createMooring(x: number, y: number) {
  const u = await requirePermission("facilities.manage", { action: true });
  const f = await mooringFacility(u);
  const p = z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).parse({ x, y });
  const last = await db.unit.findFirst({ where: { facilityId: f.id }, orderBy: { number: "desc" }, select: { number: true } });
  const number = (last?.number ?? 0) + 1;
  await db.unit.create({ data: { facilityId: f.id, number, kind: "MOORING", label: `Boya ${number}`, mapX: p.x, mapY: p.y } });
  await audit(u.id, "mooring.unit_create", "Facility", f.id, { number, ...p });
  revalidatePath("/admin/reservas/boyas");
}

export async function removeMooringUnit(unitId: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("facilities.manage", { action: true });
    const unit = await db.unit.findUniqueOrThrow({ where: { id: unitId }, include: { _count: { select: { bookings: true } } } });
    await mooringFacility(u);
    const assigned = await db.mooringAssignment.count({ where: { unitId } });
    if (assigned > 0) throw new UserError("La boya tiene asignaciones: desactivala en vez de borrarla");
    await db.unit.delete({ where: { id: unitId } });
    await audit(u.id, "mooring.unit_delete", "Facility", unit.facilityId, { number: unit.number });
    revalidatePath("/admin/reservas/boyas");
    return "Boya eliminada";
  });
}

const assignSchema = z.object({
  unitId: reqStr(),
  season: reqStr(20),
  memberNumber: optStr,
  holderName: optStr,
  holderDni: optStr,
  holderPhone: optStr,
  boatName: reqStr(80),
  registration: optStr,
  length: optStr,
  beam: optStr,
  startDate: optStr,
  endDate: optDate,
  amount: optNum,
  notes: optStr,
});

export async function assignMooring(_: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("bookings.manage", { action: true });
    const f = await mooringFacility(u);
    const d = assignSchema.parse(obj(fd));
    const unit = await db.unit.findUniqueOrThrow({ where: { id: d.unitId } });
    if (unit.facilityId !== f.id || unit.kind !== "MOORING") throw new UserError("Boya inválida");
    if (!unit.active) throw new UserError(`La boya ${unit.number} está fuera de servicio`);

    let memberId: string | null = null;
    let holderName = d.holderName ?? "";
    let holderDni = d.holderDni ?? null;
    if (d.memberNumber) {
      const m = await db.member.findUnique({ where: { number: Number(d.memberNumber) } });
      if (!m) throw new UserError(`No existe el socio nº ${d.memberNumber}`);
      if (m.status !== "ACTIVO") throw new UserError(`El socio nº ${m.number} está ${m.status}`);
      memberId = m.id;
      holderName = `${m.firstName} ${m.lastName}`;
      holderDni = m.dni;
    }
    if (!holderName) throw new UserError("Indicá el socio o el nombre del titular");

    // Una boya, un titular por temporada
    const taken = await db.mooringAssignment.findFirst({ where: { unitId: unit.id, season: d.season, status: "ACTIVA" } });
    if (taken) throw new UserError(`La boya ${unit.number} ya está asignada a ${taken.holderName} en ${d.season}`);
    if (memberId) {
      const other = await db.mooringAssignment.findFirst({ where: { memberId, season: d.season, status: "ACTIVA" }, include: { unit: true } });
      if (other) throw new UserError(`Ese socio ya tiene la boya ${other.unit.number} en ${d.season}`);
    }

    await db.mooringAssignment.create({
      data: {
        unitId: unit.id, season: d.season, memberId, holderName, holderDni, holderPhone: d.holderPhone ?? null,
        boatName: d.boatName, registration: d.registration ?? null, length: d.length ?? null, beam: d.beam ?? null,
        startDate: d.startDate ? parseDay(d.startDate) : arDay(new Date()),
        endDate: d.endDate ?? null, amount: d.amount ?? null, notes: d.notes ?? null, createdById: u.id,
      },
    });
    await audit(u.id, "mooring.assign", "Unit", unit.id, { boya: unit.number, season: d.season, holder: holderName });
    revalidatePath("/admin/reservas/boyas");
    return `Boya ${unit.number} asignada a ${holderName}`;
  });
}

export async function releaseMooring(id: string, status: "LIBERADA" | "BAJA", _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("bookings.manage", { action: true });
    const a = await db.mooringAssignment.findUniqueOrThrow({ where: { id }, include: { unit: true } });
    await mooringFacility(u);
    if (a.status !== "ACTIVA") throw new UserError("La asignación ya no está activa");
    await db.mooringAssignment.update({ where: { id }, data: { status, endDate: arDay(new Date()), notes: optStr.parse(fd.get("notes")) ?? a.notes } });
    await audit(u.id, `mooring.${status.toLowerCase()}`, "Unit", a.unitId, { boya: a.unit.number, holder: a.holderName });
    revalidatePath("/admin/reservas/boyas");
    return status === "LIBERADA" ? "Boya liberada" : "Asignación dada de baja";
  });
}

export async function setMooringInsurance(id: string, ok: boolean, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("bookings.manage", { action: true });
    const a = await db.mooringAssignment.findUniqueOrThrow({ where: { id } });
    await mooringFacility(u);
    await db.mooringAssignment.update({ where: { id }, data: { insuranceOk: ok } });
    await audit(u.id, ok ? "mooring.insurance_ok" : "mooring.insurance_undo", "Unit", a.unitId);
    revalidatePath("/admin/reservas/boyas");
    return ok ? "Seguro validado" : "Seguro marcado como pendiente";
  });
}

/** Cobra el arancel de la temporada y lo registra en la caja del área */
export async function chargeMooring(id: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("payments.manage", { action: true });
    const a = await db.mooringAssignment.findUniqueOrThrow({ where: { id }, include: { unit: { include: { facility: true } } } });
    assertActivityInScope(u, a.unit.facility.activityId);
    if (a.cashMovementId) throw new UserError("El arancel ya fue cobrado");
    const amount = z.coerce.number().positive("Monto inválido").max(1_000_000_000).parse(fd.get("amount"));
    const method = z.enum(["EFECTIVO", "TRANSFERENCIA", "TARJETA", "OTRO"]).parse(fd.get("method"));
    const kind = method === "EFECTIVO" ? "EFECTIVO" : method === "TRANSFERENCIA" || method === "TARJETA" ? "BANCO" : "OTRO";
    const [account, category] = await Promise.all([
      db.cashAccount.findFirst({ where: { kind, active: true }, orderBy: { order: "asc" } }),
      db.cashCategory.findUnique({ where: { key: "reservas" } }),
    ]);
    if (!account || !category) throw new UserError("Faltan cuentas o categorías de caja: configuralas primero");

    const mv = await db.cashMovement.create({
      data: {
        date: arDay(new Date()), direction: "INGRESO", amount,
        concept: `Boya ${a.unit.number} · ${a.season} · ${a.holderName} (${a.boatName})`,
        accountId: account.id, categoryId: category.id, activityId: a.unit.facility.activityId,
        memberId: a.memberId, createdById: u.id,
      },
    });
    await db.mooringAssignment.update({ where: { id }, data: { cashMovementId: mv.id, amount } });
    await audit(u.id, "mooring.charge", "Unit", a.unitId, { boya: a.unit.number, amount, method });
    revalidatePath("/admin/reservas/boyas");
    revalidatePath("/admin/caja");
    return "Arancel cobrado y registrado en caja";
  });
}

/** Mueve una boya a otro punto del mapa (arrastrándola). */
export async function moveMooring(unitId: string, x: number, y: number) {
  const u = await requirePermission("facilities.manage", { action: true });
  const f = await mooringFacility(u);
  const p = z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).parse({ x, y });
  const unit = await db.unit.findUniqueOrThrow({ where: { id: unitId } });
  if (unit.facilityId !== f.id) throw new Error("No autorizado");
  await db.unit.update({ where: { id: unitId }, data: { mapX: p.x, mapY: p.y } });
  revalidatePath("/admin/reservas/boyas");
}

/**
 * Alta de muchas boyas de una vez: las numera y las acomoda en filas sobre el espejo de agua.
 * Después se arrastra cada una a su lugar real; las posiciones se guardan en % de la imagen.
 */
export async function createMoorings(_: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("facilities.manage", { action: true });
    const f = await mooringFacility(u);
    const d = z.object({
      from: z.coerce.number().int().min(1).max(999),
      to: z.coerce.number().int().min(1).max(999),
      rows: z.coerce.number().int().min(1).max(20).default(8),
    }).parse({ from: fd.get("from"), to: fd.get("to"), rows: fd.get("rows") || 8 });
    if (d.to < d.from) throw new UserError("El número final tiene que ser mayor que el inicial");
    const total = d.to - d.from + 1;
    if (total > 300) throw new UserError("Máximo 300 boyas por vez");

    const existing = new Set((await db.unit.findMany({ where: { facilityId: f.id }, select: { number: true } })).map((x) => x.number));
    const nuevos = Array.from({ length: total }, (_, i) => d.from + i).filter((n) => !existing.has(n));
    if (nuevos.length === 0) throw new UserError("Ya existen todas las boyas de ese rango");

    // Grilla sobre el agua (en % de la imagen): se acomodan prolijas y después se arrastran
    const [X1, X2, Y1, Y2] = [10, 62, 20, 86];
    const perRow = Math.ceil(nuevos.length / d.rows);
    const data = nuevos.map((number, i) => {
      const row = Math.floor(i / perRow);
      const col = i % perRow;
      return {
        facilityId: f.id, number, kind: "MOORING" as const, label: `Boya ${number}`,
        mapX: Math.round((X1 + (col * (X2 - X1)) / Math.max(1, perRow - 1)) * 10) / 10,
        mapY: Math.round((Y1 + (row * (Y2 - Y1)) / Math.max(1, d.rows - 1)) * 10) / 10,
      };
    });
    await db.unit.createMany({ data });
    await audit(u.id, "mooring.units_bulk", "Facility", f.id, { desde: d.from, hasta: d.to, creadas: nuevos.length });
    revalidatePath("/admin/reservas/boyas");
    return `${nuevos.length} boyas creadas${nuevos.length < total ? ` (${total - nuevos.length} ya existían)` : ""}. Arrastralas a su lugar en el mapa.`;
  });
}
