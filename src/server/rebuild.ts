"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser, requirePermission } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { obj, optStr, optInt, optNum, optDate, reqStr, checkbox, LIMITS } from "@/lib/form";

const KIND = z.enum(["GESTION", "MATERIAL", "TRABAJO", "EQUIPAMIENTO", "DINERO", "OTRO"]);
const STATUS = z.enum(["PENDIENTE", "EN_CURSO", "COMPROMETIDO", "RESUELTO", "CANCELADO"]);

const rebuildSchema = z.object({
  title: reqStr(160),
  summary: optStr,
  story: z.string().trim().min(20, "Contá qué pasó y en qué están").max(LIMITS.doc, `Máximo ${LIMITS.doc} caracteres`),
  activityId: optStr,
  targetDate: optDate,
  goalAmount: optNum,
  contact: optStr,
  published: checkbox,
});

/** Datos generales de la obra: el relato que lee el socio, la meta y el contacto. */
export async function saveRebuild(id: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const d = rebuildSchema.parse(obj(fd));
    const data = {
      title: d.title, summary: d.summary ?? null, story: d.story,
      activityId: d.activityId ?? null, targetDate: d.targetDate ?? null,
      goalAmount: d.goalAmount ?? null, contact: d.contact ?? null, published: d.published,
    };
    const r = id
      ? await db.rebuild.update({ where: { id }, data })
      : await db.rebuild.create({ data: { ...data, slug: reqStr(60).parse(fd.get("slug")).toLowerCase().replace(/[^a-z0-9-]+/g, "-") } });
    await audit(u.id, id ? "rebuild.update" : "rebuild.create", "Rebuild", r.id, { title: d.title, published: d.published });
    revalidatePath("/admin/reconstruccion");
    revalidatePath(`/socios/reconstruccion`);
    return "Guardado";
  });
}

const itemSchema = z.object({
  stage: reqStr(80),
  kind: KIND,
  title: reqStr(200),
  detail: optStr,
  qty: optStr,
  estimatedCost: optNum,
  owner: optStr,
  dueDate: optDate,
  status: STATUS,
  order: optInt,
  public: checkbox,
});

/** Cada línea del plan: qué hay que hacer o conseguir. */
export async function saveItem(rebuildId: string, id: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const d = itemSchema.parse(obj(fd));
    const data = {
      rebuildId, stage: d.stage, kind: d.kind, title: d.title, detail: d.detail ?? null,
      qty: d.qty ?? null, estimatedCost: d.estimatedCost ?? null, owner: d.owner ?? null,
      dueDate: d.dueDate ?? null, status: d.status, order: d.order ?? 0, public: d.public,
    };
    const it = id ? await db.rebuildItem.update({ where: { id }, data }) : await db.rebuildItem.create({ data });
    await audit(u.id, id ? "rebuild.item_update" : "rebuild.item_create", "Rebuild", rebuildId, { itemId: it.id, title: d.title, status: d.status });
    revalidatePath("/admin/reconstruccion");
    revalidatePath("/socios/reconstruccion");
    return "Guardado";
  });
}

export async function deleteItem(id: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const it = await db.rebuildItem.findUniqueOrThrow({ where: { id }, include: { _count: { select: { offers: true } } } });
    if (it._count.offers > 0) throw new UserError("Tiene ofrecimientos de socios: marcalo como Cancelado para no perder esa información");
    await db.rebuildItem.delete({ where: { id } });
    await audit(u.id, "rebuild.item_delete", "Rebuild", it.rebuildId, { title: it.title });
    revalidatePath("/admin/reconstruccion");
    revalidatePath("/socios/reconstruccion");
    return "Eliminado";
  });
}

/** El socio se ofrece a cubrir algo de la lista. */
export async function offerHelp(itemId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requireUser();
    const it = await db.rebuildItem.findUnique({ where: { id: itemId }, include: { rebuild: { select: { published: true, title: true } } } });
    if (!it || !it.public || !it.rebuild.published) throw new UserError("Ese pedido no está disponible");
    if (it.status === "RESUELTO" || it.status === "CANCELADO") throw new UserError("Esto ya está resuelto. ¡Gracias igual!");

    const member = u.memberId ? await db.member.findUnique({ where: { id: u.memberId }, select: { firstName: true, lastName: true, phone: true } }) : null;
    const name = optStr.parse(fd.get("name")) ?? (member ? `${member.firstName} ${member.lastName}` : u.name);
    const yaOfrecio = u.memberId
      ? await db.rebuildOffer.findFirst({ where: { itemId, memberId: u.memberId, status: { not: "CANCELADO" } } })
      : null;
    if (yaOfrecio) throw new UserError("Ya te habías ofrecido para esto. El club se va a contactar.");

    await db.rebuildOffer.create({
      data: {
        itemId, memberId: u.memberId ?? null, name,
        phone: optStr.parse(fd.get("phone")) ?? member?.phone ?? null,
        note: optStr.parse(fd.get("note")) ?? null,
        amount: optNum.parse(fd.get("amount")) ?? null,
      },
    });
    // Mientras nadie lo resuelva, queda marcado como comprometido
    if (it.status === "PENDIENTE") await db.rebuildItem.update({ where: { id: itemId }, data: { status: "COMPROMETIDO" } });

    await audit(u.id, "rebuild.offer", "Rebuild", it.rebuildId, { itemId, name });
    revalidatePath("/socios/reconstruccion");
    revalidatePath("/admin/reconstruccion");
    return "¡Gracias! Lo anotamos y el club se va a contactar con vos.";
  });
}

export async function cancelMyOffer(id: string, _: ActionState) {
  return run(async () => {
    const u = await requireUser();
    const o = await db.rebuildOffer.findUniqueOrThrow({ where: { id } });
    if (!o.memberId || o.memberId !== u.memberId) throw new Error("No autorizado");
    if (o.status === "RECIBIDO") throw new UserError("Eso ya está recibido: hablá con el club");
    await db.rebuildOffer.update({ where: { id }, data: { status: "CANCELADO" } });
    await audit(u.id, "rebuild.offer_cancel", "RebuildItem", o.itemId);
    revalidatePath("/socios/reconstruccion");
    revalidatePath("/admin/reconstruccion");
    return "Dado de baja";
  });
}

/** El club confirma, marca como recibido o descarta un ofrecimiento. */
export async function setOfferStatus(id: string, status: "CONFIRMADO" | "RECIBIDO" | "CANCELADO", _: ActionState) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const o = await db.rebuildOffer.update({ where: { id }, data: { status }, include: { item: { select: { id: true, rebuildId: true, status: true } } } });
    if (status === "RECIBIDO" && o.item.status !== "RESUELTO") {
      await db.rebuildItem.update({ where: { id: o.item.id }, data: { status: "RESUELTO" } });
    }
    await audit(u.id, "rebuild.offer_status", "Rebuild", o.item.rebuildId, { offerId: id, status });
    revalidatePath("/admin/reconstruccion");
    revalidatePath("/socios/reconstruccion");
    return "Actualizado";
  });
}

/** Cambiar el estado desde el tablero, sin abrir la línea. */
export async function setItemStatus(id: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const status = STATUS.parse(fd.get("status"));
    const it = await db.rebuildItem.update({ where: { id }, data: { status } });
    await audit(u.id, "rebuild.item_status", "Rebuild", it.rebuildId, { itemId: id, status });
    revalidatePath("/admin/reconstruccion");
    revalidatePath("/socios/reconstruccion");
    return "Guardado";
  });
}

/** Renombra una etapa completa (todas sus líneas). */
export async function renameStage(rebuildId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const from = reqStr(80).parse(fd.get("from"));
    const to = reqStr(80).parse(fd.get("to"));
    if (from === to) return "Sin cambios";
    const { count } = await db.rebuildItem.updateMany({ where: { rebuildId, stage: from }, data: { stage: to } });
    await audit(u.id, "rebuild.stage_rename", "Rebuild", rebuildId, { from, to, count });
    revalidatePath("/admin/reconstruccion");
    revalidatePath("/socios/reconstruccion");
    return `Etapa renombrada (${count} ${count === 1 ? "línea" : "líneas"})`;
  });
}

const contactSchema = z.object({ name: reqStr(120), email: optStr, phone: optStr, role: optStr, order: optInt, public: checkbox });

/** Responsables de la obra: quién se ocupa de qué. */
export async function saveContact(rebuildId: string, id: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const d = contactSchema.parse(obj(fd));
    if (d.email && !/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(d.email)) throw new UserError("Revisá el email");
    const data = { rebuildId, name: d.name, email: d.email ?? null, phone: d.phone ?? null, role: d.role ?? null, order: d.order ?? 0, public: d.public };
    const c = id ? await db.rebuildContact.update({ where: { id }, data }) : await db.rebuildContact.create({ data });
    await audit(u.id, id ? "rebuild.contact_update" : "rebuild.contact_create", "Rebuild", rebuildId, { contactId: c.id, name: d.name });
    revalidatePath("/admin/reconstruccion");
    revalidatePath("/socios/reconstruccion");
    return "Guardado";
  });
}

export async function deleteContact(id: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const c = await db.rebuildContact.delete({ where: { id } });
    await audit(u.id, "rebuild.contact_delete", "Rebuild", c.rebuildId, { name: c.name });
    revalidatePath("/admin/reconstruccion");
    revalidatePath("/socios/reconstruccion");
    return "Eliminado";
  });
}

/** Asignar responsable desde el tablero, sin abrir la línea. */
export async function setItemOwner(id: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const owner = optStr.parse(fd.get("owner")) ?? null;
    const it = await db.rebuildItem.update({ where: { id }, data: { owner } });
    await audit(u.id, "rebuild.item_owner", "Rebuild", it.rebuildId, { itemId: id, owner });
    revalidatePath("/admin/reconstruccion");
    revalidatePath("/socios/reconstruccion");
    return "Guardado";
  });
}
