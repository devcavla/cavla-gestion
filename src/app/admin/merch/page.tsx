import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveItem, deleteItem, deleteItemPhoto, setOrderStatus } from "@/server/merch";
import { MERCH_CATEGORIES, MERCH_STATUS } from "@/lib/merch";
import { money, displayDay } from "@/lib/dates";
import type { MerchItem, MerchPhoto } from "@prisma/client";

/* eslint-disable @next/next/no-img-element -- imágenes servidas por URL firmada */
function Fields({ it }: { it?: MerchItem }) {
  return (
    <ActionForm action={saveItem.bind(null, it?.id ?? null)} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
      <Field label="Artículo"><input className="input" name="name" defaultValue={it?.name} required placeholder="Buzo CAVLA" maxLength={200} /></Field>
      <Field label="Categoría">
        <select className="input" name="category" defaultValue={it?.category ?? ""}>
          <option value="">—</option>
          {MERCH_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </Field>
      <Field label="Precio socio"><input className="input" type="number" step="0.01" min="0" name="price" defaultValue={it?.price ? String(it.price) : ""} placeholder="Vacío = a consultar" /></Field>
      <Field label="Orden"><input className="input" type="number" name="order" defaultValue={it?.order ?? 0} /></Field>
      <Field label="Descripción" className="sm:col-span-2"><input className="input" name="description" defaultValue={it?.description ?? ""} maxLength={1500} /></Field>
      <Field label="Nota de stock"><input className="input" name="stockNote" defaultValue={it?.stockNote ?? ""} placeholder="Pocas unidades / A pedido" maxLength={1500} /></Field>
      <Field label={it ? "Sumar foto" : "Foto"}><input className="text-sm" type="file" name="file" accept="image/jpeg,image/png,image/webp" /></Field>
      <Field label="Talles (uno por renglón)"><textarea className="input" name="sizes" rows={4} defaultValue={it?.sizes.join("\n") ?? ""} placeholder={"S\nM\nL\nXL"} maxLength={1500} /></Field>
      <Field label="Colores (uno por renglón)"><textarea className="input" name="colors" rows={4} defaultValue={it?.colors.join("\n") ?? ""} placeholder={"Negro\nAzul"} maxLength={1500} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="featured" defaultChecked={it?.featured ?? false} /> Destacado</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={it?.active ?? true} /> A la venta</label>
    </ActionForm>
  );
}

export default async function AdminMerch() {
  await requirePermission("club.manage");
  const [items, orders] = await Promise.all([
    db.merchItem.findMany({
      include: { photos: { orderBy: { order: "asc" } }, _count: { select: { orders: { where: { status: { in: ["PEDIDO", "RESERVADO"] } } } } } },
      orderBy: [{ active: "desc" }, { featured: "desc" }, { order: "asc" }, { name: "asc" }],
    }),
    db.merchOrder.findMany({
      include: { item: { select: { name: true } }, member: { select: { number: true } } },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 100,
    }),
  ]);
  const pendientes = orders.filter((o) => o.status === "PEDIDO" || o.status === "RESERVADO");
  const cerrados = orders.filter((o) => o.status === "ENTREGADO" || o.status === "CANCELADO");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="h1">Merchandising</h1>
        <p className="text-sm text-muted mt-1">Ropa y artículos del club. Los socios hacen el pedido desde su portal y lo retiran por la sede.</p>
      </div>

      <details className="card">
        <summary className="cursor-pointer font-medium text-brand">+ Nuevo artículo</summary>
        <Fields />
      </details>

      <section className="space-y-2">
        <h2 className="h2">Artículos</h2>
        {items.map((it) => (
          <details key={it.id} className="card py-3">
            <summary className="cursor-pointer flex flex-wrap items-center gap-3 text-sm">
              {it.photos[0] && <img src={`/api/files/${it.photos[0].fileId}`} alt="" className="w-12 h-12 rounded object-cover" />}
              <span className="font-medium">{it.name}</span>
              <span className="text-muted">{it.price != null ? money(it.price) : "a consultar"}</span>
              {it.category && <span className="badge">{it.category}</span>}
              {it.featured && <span className="badge badge-accent">Destacado</span>}
              {!it.active && <span className="badge badge-danger">Fuera de venta</span>}
              {it._count.orders > 0 && <span className="badge badge-accent">{it._count.orders} pedido{it._count.orders === 1 ? "" : "s"} por preparar</span>}
            </summary>
            <Fields it={it} />
            {it.photos.length > 0 && (
              <div className="flex flex-wrap gap-3 mt-4">
                {it.photos.map((p: MerchPhoto) => (
                  <div key={p.id} className="space-y-1">
                    <img src={`/api/files/${p.fileId}`} alt="" className="w-24 h-24 rounded object-cover border border-border" />
                    <ActionForm action={deleteItemPhoto.bind(null, p.id)} submit="Quitar" submitClass="btn btn-danger btn-sm" confirm="¿Quitar esta foto?" />
                  </div>
                ))}
              </div>
            )}
            <ActionForm action={deleteItem.bind(null, it.id)} submit="Eliminar artículo" submitClass="btn btn-danger btn-sm" confirm={`¿Eliminar ${it.name}?`} className="mt-3" />
          </details>
        ))}
        {items.length === 0 && <p className="card text-sm text-muted">Todavía no hay artículos cargados.</p>}
      </section>

      <section className="space-y-2">
        <h2 className="h2">Pedidos por preparar</h2>
        {pendientes.length === 0 ? (
          <p className="card text-sm text-muted">No hay pedidos pendientes.</p>
        ) : (
          pendientes.map((o) => (
            <div key={o.id} className="card py-3 space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className={`badge ${MERCH_STATUS[o.status].cls}`}>{MERCH_STATUS[o.status].label}</span>
                <span className="font-medium">{o.item.name}</span>
                <span className="text-muted">
                  {[o.size && `talle ${o.size}`, o.color, o.qty > 1 && `${o.qty} unidades`].filter(Boolean).join(" · ")}
                </span>
                <span className="text-xs text-muted ml-auto">{displayDay(o.createdAt)}</span>
              </div>
              <div className="text-sm">
                {o.name}{o.member && <span className="text-muted"> · socio nº {o.member.number}</span>}
                {o.phone && <span className="text-muted"> · {o.phone}</span>}
              </div>
              {o.note && <p className="text-xs text-muted">“{o.note}”</p>}
              <div className="flex flex-wrap items-end gap-3">
                {o.status === "PEDIDO" && <ActionForm action={setOrderStatus.bind(null, o.id, "RESERVADO")} submit="Reservar" submitClass="btn btn-sm" />}
                <ActionForm action={setOrderStatus.bind(null, o.id, "ENTREGADO")} submit="Entregado" submitClass="btn btn-sm" className="flex items-end gap-2">
                  <Field label="Cobrado"><input className="input" type="number" step="0.01" min="0" name="amount" placeholder="Opcional" /></Field>
                </ActionForm>
                <ActionForm action={setOrderStatus.bind(null, o.id, "CANCELADO")} submit="Cancelar" submitClass="btn btn-danger btn-sm" confirm="¿Cancelar el pedido?" />
              </div>
            </div>
          ))
        )}
      </section>

      {cerrados.length > 0 && (
        <details className="card">
          <summary className="cursor-pointer font-medium text-brand">Pedidos cerrados ({cerrados.length})</summary>
          <ul className="mt-3 space-y-2 text-sm">
            {cerrados.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-2 border-b border-border last:border-0 pb-2 last:pb-0">
                <span className={`badge ${MERCH_STATUS[o.status].cls}`}>{MERCH_STATUS[o.status].label}</span>
                <span className="font-medium">{o.item.name}</span>
                <span className="text-muted">{o.name}</span>
                {o.amount != null && <span className="text-muted">{money(o.amount)}</span>}
                <span className="text-xs text-muted ml-auto">{displayDay(o.createdAt)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
