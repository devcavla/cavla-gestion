import { requireUser } from "@/lib/session";
import { activeMerch, myMerchOrders, MERCH_STATUS } from "@/lib/merch";
import { money, displayDay } from "@/lib/dates";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { orderMerch, cancelMyOrder } from "@/server/merch";
import { PhotoCarousel } from "@/components/photo-viewer";

export default async function MerchPage() {
  const u = await requireUser();
  const [items, orders] = await Promise.all([
    activeMerch(),
    u.memberId ? myMerchOrders(u.memberId) : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-5">
      <div className="card bg-accent-50 border-accent">
        <h1 className="h1">Ropa y merchandising CAVLA</h1>
        <p className="text-sm text-muted mt-1">
          Hacé tu pedido desde acá y lo retirás por la sede. No se cobra online: abonás al retirarlo.
        </p>
      </div>

      {items.length === 0 ? (
        <p className="card text-sm text-muted">Por ahora no hay artículos cargados. Volvé a mirar más adelante.</p>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {items.map((it) => (
            <article key={it.id} className="card space-y-2">
              <PhotoCarousel photos={it.photos} title={it.name} imgClassName="w-full h-60 object-cover rounded-lg border border-border transition hover:brightness-95" />
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="h2">{it.name}</h2>
                {it.featured && <span className="badge badge-accent">Destacado</span>}
                {it.category && <span className="badge">{it.category}</span>}
              </div>
              <p className="text-lg font-semibold text-brand">{it.price != null ? money(it.price) : "Precio a consultar"}</p>
              {it.description && <p className="text-sm text-muted whitespace-pre-line">{it.description}</p>}
              {it.stockNote && <p className="text-xs text-accent font-medium">{it.stockNote}</p>}

              <details className="pt-1">
                <summary className="cursor-pointer text-sm font-medium text-brand">Pedir este artículo</summary>
                <ActionForm action={orderMerch.bind(null, it.id)} className="grid sm:grid-cols-2 gap-3 mt-3" submit="Hacer el pedido" resetOnOk>
                  {it.sizes.length > 0 && (
                    <Field label="Talle">
                      <select className="input" name="size" required>
                        <option value="">Elegí…</option>
                        {it.sizes.map((s) => <option key={s}>{s}</option>)}
                      </select>
                    </Field>
                  )}
                  {it.colors.length > 0 && (
                    <Field label="Color">
                      <select className="input" name="color" defaultValue="">
                        <option value="">Indistinto</option>
                        {it.colors.map((c) => <option key={c}>{c}</option>)}
                      </select>
                    </Field>
                  )}
                  <Field label="Cantidad"><input className="input" type="number" name="qty" min={1} max={10} defaultValue={1} /></Field>
                  <Field label="Teléfono de contacto"><input className="input" name="phone" placeholder="Para avisarte cuando esté" maxLength={200} /></Field>
                  <Field label="Comentario" className="sm:col-span-2"><input className="input" name="note" placeholder="Algo que debamos saber" maxLength={1500} /></Field>
                </ActionForm>
              </details>
            </article>
          ))}
        </div>
      )}

      {orders.length > 0 && (
        <section className="card">
          <h2 className="h2 mb-3">Mis pedidos</h2>
          <ul className="space-y-3">
            {orders.map((o) => {
              const st = MERCH_STATUS[o.status];
              return (
                <li key={o.id} className="text-sm border-b border-border last:border-0 pb-3 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`badge ${st.cls}`}>{st.label}</span>
                    <span className="font-medium">{o.item.name}</span>
                    <span className="text-muted">
                      {[o.size && `talle ${o.size}`, o.color, o.qty > 1 && `${o.qty} unidades`].filter(Boolean).join(" · ")}
                    </span>
                    <span className="text-xs text-muted ml-auto">{displayDay(o.createdAt)}</span>
                  </div>
                  <p className="text-xs text-muted mt-1">{st.help}</p>
                  {o.status !== "ENTREGADO" && o.status !== "CANCELADO" && (
                    <ActionForm action={cancelMyOrder.bind(null, o.id)} submit="Cancelar pedido" submitClass="btn btn-danger btn-sm" confirm="¿Cancelar este pedido?" />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
