import "server-only";
import { db } from "./db";

export const MERCH_CATEGORIES = ["Indumentaria", "Abrigo", "Accesorios", "Equipamiento", "Otros"];

export const MERCH_STATUS: Record<string, { label: string; cls: string; help: string }> = {
  PEDIDO: { label: "Pedido", cls: "badge-accent", help: "Lo recibimos. Secretaría te va a avisar cuando esté listo." },
  RESERVADO: { label: "Reservado", cls: "badge", help: "Hay una unidad separada a tu nombre para retirar por la sede." },
  ENTREGADO: { label: "Entregado", cls: "badge-ok", help: "Retirado. ¡Gracias!" },
  CANCELADO: { label: "Cancelado", cls: "badge-danger", help: "El pedido quedó sin efecto." },
};

/** Artículos a la venta, con sus fotos. Los destacados primero. */
export function activeMerch() {
  return db.merchItem.findMany({
    where: { active: true },
    include: { photos: { orderBy: { order: "asc" } } },
    orderBy: [{ featured: "desc" }, { order: "asc" }, { name: "asc" }],
  });
}

/** Pedidos del socio, para que vea en qué estado está lo suyo. */
export function myMerchOrders(memberId: string) {
  return db.merchOrder.findMany({
    where: { memberId },
    include: { item: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
}
