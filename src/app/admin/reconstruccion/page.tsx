import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveRebuild, saveItem, deleteItem, setOfferStatus } from "@/server/rebuild";
import { REBUILD_KIND, REBUILD_STATUS, OFFER_STATUS, progress, byStage, rebuildBySlug } from "@/lib/rebuild";
import { money, displayDay, fmtDay } from "@/lib/dates";

const SLUG = "nautico";

type Obra = NonNullable<Awaited<ReturnType<typeof rebuildBySlug>>>;
type Item = Obra["items"][number];

function ItemFields({ rebuildId, it, stages }: { rebuildId: string; it?: Item; stages: string[] }) {
  return (
    <ActionForm action={saveItem.bind(null, rebuildId, it?.id ?? null)} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
      <Field label="Etapa">
        <input className="input" name="stage" defaultValue={it?.stage} required list="etapas" placeholder="1. Urgente" maxLength={80} />
        <datalist id="etapas">{stages.map((s) => <option key={s} value={s} />)}</datalist>
      </Field>
      <Field label="Tipo">
        <select className="input" name="kind" defaultValue={it?.kind ?? "MATERIAL"}>
          {Object.entries(REBUILD_KIND).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}
        </select>
      </Field>
      <Field label="Qué hace falta" className="sm:col-span-2"><input className="input" name="title" defaultValue={it?.title} required maxLength={200} /></Field>
      <Field label="Cantidad"><input className="input" name="qty" defaultValue={it?.qty ?? ""} placeholder="12 chapas · 3 jornadas" maxLength={200} /></Field>
      <Field label="Costo estimado"><input className="input" type="number" step="0.01" name="estimatedCost" defaultValue={it?.estimatedCost ? String(it.estimatedCost) : ""} /></Field>
      <Field label="Responsable"><input className="input" name="owner" defaultValue={it?.owner ?? ""} placeholder="Quién lo sigue" maxLength={200} /></Field>
      <Field label="Para cuándo"><input className="input" type="date" name="dueDate" defaultValue={it?.dueDate ? fmtDay(it.dueDate) : ""} /></Field>
      <Field label="Estado">
        <select className="input" name="status" defaultValue={it?.status ?? "PENDIENTE"}>
          {Object.entries(REBUILD_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </Field>
      <Field label="Orden"><input className="input" type="number" name="order" defaultValue={it?.order ?? 0} /></Field>
      <Field label="Detalle" className="sm:col-span-2 lg:col-span-4"><textarea className="input" name="detail" rows={2} defaultValue={it?.detail ?? ""} maxLength={1500} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="public" defaultChecked={it?.public ?? true} /> Se muestra en el portal del socio</label>
    </ActionForm>
  );
}

export default async function Reconstruccion() {
  await requirePermission("club.manage");
  const obra = await rebuildBySlug(SLUG);
  const activities = await db.activity.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });

  if (!obra) {
    return (
      <div className="space-y-4">
        <h1 className="h1">Reconstrucción</h1>
        <p className="card text-sm text-muted">Todavía no está creada la obra. Corré <code>pnpm db:seed:nautico</code> para cargar el plan inicial.</p>
      </div>
    );
  }

  const p = progress(obra.items);
  const etapas = byStage(obra.items);
  const stages = [...new Set(obra.items.map((i) => i.stage))];
  const ofrecimientos = await db.rebuildOffer.findMany({
    where: { item: { rebuildId: obra.id }, status: { not: "CANCELADO" } },
    include: { item: { select: { title: true, stage: true } }, member: { select: { number: true } } },
    orderBy: { createdAt: "desc" },
  });
  const costo = obra.items.filter((i) => i.status !== "CANCELADO").reduce((t, i) => t + Number(i.estimatedCost ?? 0), 0);
  const faltante = obra.items.filter((i) => i.status !== "CANCELADO" && i.status !== "RESUELTO").reduce((t, i) => t + Number(i.estimatedCost ?? 0), 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1 flex-1">{obra.title}</h1>
        {!obra.published && <span className="badge badge-danger">Sin publicar</span>}
      </div>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-4">
          <div><div className="text-3xl font-semibold text-brand">{p.pct}%</div><div className="text-xs text-muted">{p.listos} de {p.total} resueltos</div></div>
          <div><div className="text-2xl font-semibold">{money(costo)}</div><div className="text-xs text-muted">costo estimado del plan</div></div>
          <div><div className="text-2xl font-semibold text-accent">{money(faltante)}</div><div className="text-xs text-muted">todavía sin resolver</div></div>
          {obra.targetDate && <div><div className="text-2xl font-semibold">{displayDay(obra.targetDate)}</div><div className="text-xs text-muted">fecha objetivo</div></div>}
        </div>
        <div className="h-2 rounded-full bg-brand-50 overflow-hidden"><div className="h-full bg-ok" style={{ width: `${p.pct}%` }} /></div>
      </section>

      {ofrecimientos.length > 0 && (
        <section className="card border-accent space-y-3">
          <h2 className="h2">Ofrecimientos ({ofrecimientos.filter((o) => o.status === "OFRECIDO").length} sin responder)</h2>
          <ul className="divide-y divide-border text-sm">
            {ofrecimientos.map((o) => (
              <li key={o.id} className="py-2 flex flex-wrap items-center gap-2">
                <span className={`badge ${OFFER_STATUS[o.status].cls}`}>{OFFER_STATUS[o.status].label}</span>
                <span className="font-medium">{o.name}</span>
                {o.member && <span className="text-xs text-muted">socio nº {o.member.number}</span>}
                {o.phone && <span className="text-xs text-muted">{o.phone}</span>}
                <span className="flex-1 min-w-40 text-muted">{o.item.title}</span>
                {o.amount && <span className="text-xs">{money(o.amount)}</span>}
                {o.note && <span className="text-xs text-muted italic">&ldquo;{o.note}&rdquo;</span>}
                <span className="text-xs text-muted">{displayDay(o.createdAt)}</span>
                {o.status === "OFRECIDO" && <ActionForm action={setOfferStatus.bind(null, o.id, "CONFIRMADO")} submit="Confirmar" submitClass="btn btn-sm" />}
                {o.status !== "RECIBIDO" && <ActionForm action={setOfferStatus.bind(null, o.id, "RECIBIDO")} submit="Recibido" submitClass="btn btn-ghost btn-sm" />}
                <ActionForm action={setOfferStatus.bind(null, o.id, "CANCELADO")} submit="×" submitClass="btn btn-danger btn-sm" confirm={`¿Descartar el ofrecimiento de ${o.name}?`} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="h2">Plan de acción</h2>
        {etapas.map(([stage, items]) => {
          const e = progress(items);
          return (
            <div key={stage} className="card space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-brand-dark flex-1">{stage}</h3>
                <span className="text-xs text-muted">{e.listos}/{e.total} resueltos</span>
              </div>
              <ul className="divide-y divide-border">
                {items.map((it) => (
                  <li key={it.id}>
                    <details className="py-2">
                      <summary className="cursor-pointer flex flex-wrap items-center gap-2 text-sm">
                        <span title={REBUILD_KIND[it.kind].label}>{REBUILD_KIND[it.kind].icon}</span>
                        <span className="font-medium flex-1 min-w-44">{it.title}</span>
                        {it.qty && <span className="text-xs text-muted">{it.qty}</span>}
                        {it.estimatedCost && <span className="text-xs text-muted">{money(it.estimatedCost)}</span>}
                        {it.owner && <span className="text-xs text-muted">{it.owner}</span>}
                        {it.dueDate && <span className="text-xs text-muted">{displayDay(it.dueDate)}</span>}
                        {it.offers.length > 0 && <span className="badge badge-accent">{it.offers.length} ofrecimiento{it.offers.length === 1 ? "" : "s"}</span>}
                        {!it.public && <span className="badge">Interno</span>}
                        <span className={`badge ${REBUILD_STATUS[it.status].cls}`}>{REBUILD_STATUS[it.status].label}</span>
                      </summary>
                      {it.detail && <p className="text-sm text-muted mt-2 whitespace-pre-line">{it.detail}</p>}
                      <ItemFields rebuildId={obra.id} it={it} stages={stages} />
                      <ActionForm action={deleteItem.bind(null, it.id)} submit="Eliminar" submitClass="btn btn-danger btn-sm" confirm={`¿Eliminar "${it.title}"?`} className="mt-2" />
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        <details className="card">
          <summary className="cursor-pointer font-medium text-brand">+ Agregar algo al plan</summary>
          <ItemFields rebuildId={obra.id} stages={stages} />
        </details>
      </section>

      <details className="card">
        <summary className="cursor-pointer font-medium text-brand">Texto que ve el socio, meta y contacto</summary>
        <ActionForm action={saveRebuild.bind(null, obra.id)} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
          <Field label="Título" className="sm:col-span-2"><input className="input" name="title" defaultValue={obra.title} required maxLength={200} /></Field>
          <Field label="Área">
            <select className="input" name="activityId" defaultValue={obra.activityId ?? ""}>
              <option value="">Sin área</option>
              {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
          <Field label="Fecha objetivo"><input className="input" type="date" name="targetDate" defaultValue={obra.targetDate ? fmtDay(obra.targetDate) : ""} /></Field>
          <Field label="Bajada" className="sm:col-span-2 lg:col-span-4"><input className="input" name="summary" defaultValue={obra.summary ?? ""} maxLength={500} /></Field>
          <Field label="Qué pasó y en qué estamos" className="sm:col-span-2 lg:col-span-4">
            <textarea className="input" name="story" rows={10} defaultValue={obra.story} required maxLength={5000} />
          </Field>
          <Field label="Meta de recaudación"><input className="input" type="number" step="0.01" name="goalAmount" defaultValue={obra.goalAmount ? String(obra.goalAmount) : ""} /></Field>
          <Field label="Contacto" className="sm:col-span-2"><input className="input" name="contact" defaultValue={obra.contact ?? ""} placeholder="A quién escribirle para ayudar" maxLength={500} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={obra.published} /> Publicada en el portal</label>
        </ActionForm>
      </details>
    </div>
  );
}
