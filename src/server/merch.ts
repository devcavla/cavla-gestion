"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission, requireUser } from "@/lib/session";
import { audit } from "@/lib/audit";
import { run, UserError, type ActionState } from "@/lib/action";
import { obj, optStr, optInt, optNum, reqStr, checkbox, lines } from "@/lib/form";
import { sniff } from "@/lib/sniff";
import { putObject, deleteObject, MAX_FILE_BYTES } from "@/lib/s3";

const MAX_QTY = 10;

function revalidate(itemId?: string) {
  revalidatePath("/socios/merch");
  revalidatePath("/admin/merch");
  if (itemId) revalidatePath(`/admin/merch/${itemId}`);
}

// ───────────────────────── Artículos (backoffice) ─────────────────────────

const itemSchema = z.object({
  name: reqStr(140),
  description: optStr,
  category: optStr,
  price: optNum,
  stockNote: optStr,
  featured: checkbox,
  active: checkbox,
  order: optInt,
});

export async function saveItem(id: string | null, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const d = itemSchema.parse(obj(fd));
    const data = {
      name: d.name,
      description: d.description ?? null,
      category: d.category ?? null,
      price: d.price ?? null,
      stockNote: d.stockNote ?? null,
      sizes: lines(fd.get("sizes")),
      colors: lines(fd.get("colors")),
      featured: d.featured,
      active: d.active,
      order: d.order ?? 0,
    };
    const item = id ? await db.merchItem.update({ where: { id }, data }) : await db.merchItem.create({ data });

    // Foto opcional en el mismo formulario
    const file = fd.get("file");
    if (file instanceof File && file.size > 0) {
      if (file.size > MAX_FILE_BYTES) throw new UserError("La imagen no puede superar los 10 MB");
      const bytes = new Uint8Array(await file.arrayBuffer());
      const type = sniff(bytes);
      if (!type?.startsWith("image/")) throw new UserError("Subí una imagen JPG, PNG o WEBP");
      const key = await putObject("merchitem", item.id, file.name, type, bytes);
      const fo = await db.fileObject.create({
        data: { key, filename: file.name.slice(0, 200), contentType: type, size: file.size, entity: "MerchItem", entityId: item.id, category: "Imagen", uploadedById: u.id },
      });
      const last = await db.merchPhoto.findFirst({ where: { itemId: item.id }, orderBy: { order: "desc" } });
      await db.merchPhoto.create({ data: { itemId: item.id, fileId: fo.id, order: (last?.order ?? 0) + 1 } });
    }

    await audit(u.id, id ? "merch.item_update" : "merch.item_create", "MerchItem", item.id, { name: d.name });
    revalidate(item.id);
    return "Artículo guardado";
  });
}

export async function deleteItem(id: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const item = await db.merchItem.findUniqueOrThrow({
      where: { id },
      include: { photos: true, _count: { select: { orders: { where: { status: { not: "CANCELADO" } } } } } },
    });
    if (item._count.orders > 0) throw new UserError("El artículo tiene pedidos: desactivalo en vez de borrarlo");
    for (const p of item.photos) {
      const fo = await db.fileObject.findUnique({ where: { id: p.fileId } });
      if (fo) {
        await deleteObject(fo.key).catch(() => {});
        await db.fileObject.delete({ where: { id: fo.id } }).catch(() => {});
      }
    }
    await db.merchItem.delete({ where: { id } });
    await audit(u.id, "merch.item_delete", "MerchItem", id, { name: item.name });
    revalidate();
    return "Artículo eliminado";
  });
}

export async function deleteItemPhoto(photoId: string, _: ActionState) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const p = await db.merchPhoto.findUniqueOrThrow({ where: { id: photoId } });
    const fo = await db.fileObject.findUnique({ where: { id: p.fileId } });
    if (fo) {
      await deleteObject(fo.key).catch(() => {});
      await db.fileObject.delete({ where: { id: fo.id } }).catch(() => {});
    }
    await db.merchPhoto.delete({ where: { id: photoId } });
    await audit(u.id, "merch.photo_delete", "MerchItem", p.itemId);
    revalidate(p.itemId);
    return "Foto eliminada";
  });
}

// ───────────────────────── Pedidos ─────────────────────────

/** El socio pide un artículo desde su portal. El club no cobra online: se retira y se abona en la sede. */
export async function orderMerch(itemId: string, _: ActionState, fd: FormData) {
  return run(async () => {
    const u = await requireUser();
    const item = await db.merchItem.findUniqueOrThrow({ where: { id: itemId } });
    if (!item.active) throw new UserError("El artículo ya no está disponible");

    const size = optStr.parse(fd.get("size")) ?? null;
    const color = optStr.parse(fd.get("color")) ?? null;
    if (item.sizes.length > 0 && !size) throw new UserError("Elegí un talle");
    if (size && item.sizes.length > 0 && !item.sizes.includes(size)) throw new UserError("Ese talle no está disponible");
    if (color && item.colors.length > 0 && !item.colors.includes(color)) throw new UserError("Ese color no está disponible");

    const qty = optInt.parse(fd.get("qty")) ?? 1;
    if (qty < 1 || qty > MAX_QTY) throw new UserError(`La cantidad tiene que estar entre 1 y ${MAX_QTY}`);

    const member = u.memberId ? await db.member.findUnique({ where: { id: u.memberId } }) : null;
    const name = member ? `${member.firstName} ${member.lastName}` : u.name;
    const order = await db.merchOrder.create({
      data: {
        itemId, memberId: u.memberId ?? null, name,
        phone: optStr.parse(fd.get("phone")) ?? member?.phone ?? null,
        size, color, qty,
        note: optStr.parse(fd.get("note")) ?? null,
        createdById: u.id,
      },
    });
    await audit(u.id, "merch.order", "MerchOrder", order.id, { name, item: item.name, qty });
    revalidate(itemId);
    return "¡Listo! Tomamos tu pedido. Secretaría te avisa cuando puedas pasar a retirarlo.";
  });
}

/** El socio da de baja un pedido suyo, mientras no esté entregado. */
export async function cancelMyOrder(orderId: string, _: ActionState) {
  return run(async () => {
    const u = await requireUser();
    const o = await db.merchOrder.findUniqueOrThrow({ where: { id: orderId } });
    if (!u.memberId || o.memberId !== u.memberId) throw new Error("No autorizado");
    if (o.status === "ENTREGADO") throw new UserError("El pedido ya fue entregado");
    if (o.status === "CANCELADO") throw new UserError("El pedido ya estaba cancelado");
    await db.merchOrder.update({ where: { id: orderId }, data: { status: "CANCELADO" } });
    await audit(u.id, "merch.order_cancel", "MerchOrder", orderId);
    revalidate(o.itemId);
    return "Pedido cancelado";
  });
}

/** Secretaría mueve el pedido: reservado, entregado o cancelado. Al entregar puede anotar lo cobrado. */
export async function setOrderStatus(orderId: string, status: "PEDIDO" | "RESERVADO" | "ENTREGADO" | "CANCELADO", _: ActionState, fd?: FormData) {
  return run(async () => {
    const u = await requirePermission("club.manage", { action: true });
    const o = await db.merchOrder.findUniqueOrThrow({ where: { id: orderId } });
    const amount = status === "ENTREGADO" ? optNum.parse(fd?.get("amount")) ?? null : null;
    await db.merchOrder.update({ where: { id: orderId }, data: { status, ...(amount != null ? { amount } : {}) } });
    await audit(u.id, "merch.order_status", "MerchOrder", orderId, { status, ...(amount != null ? { amount } : {}) });
    revalidate(o.itemId);
    return "Pedido actualizado";
  });
}
