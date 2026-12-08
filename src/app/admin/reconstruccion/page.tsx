import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { QuickSelect } from "@/components/quick-select";
import { saveRebuild, saveItem, deleteItem, setOfferStatus, setItemStatus, setItemOwner, renameStage, saveContact, deleteContact } from "@/server/rebuild";
import { REBUILD_KIND, REBUILD_STATUS, OFFER_STATUS, progress, byStage, rebuildBySlug } from "@/lib/rebuild";
import { money, displayDay, fmtDay } from "@/lib/dates";
import { arDay } from "@/lib/booking/rules";

const SLUG = "nautico";
const STATUS_OPTS = Object.entries(REBUILD_STATUS).map(([value, v]) => ({ value, label: v.label }));
// Colores del select de estado (clases literales para que Tailwind las genere)
const PILL: Record<string, string> = {
  PENDIENTE: "border-danger/40 bg-danger/10 text-danger",
  EN_CURSO: "border-accent/40 bg-accent-50 text-accent",
  COMPROMETIDO: "border-accent/40 bg-accent-50 text-accent",
  RESUELTO: "border-ok/40 bg-ok/10 text-ok",
  CANCELADO: "border-border bg-bg text-muted",
};

type Obra = NonNullable<Awaited<ReturnType<typeof rebuildBySlug>>>;
type Item = Obra["items"][number];
type Contacto = Obra["contacts"][number];

function ItemFields({ rebuildId, it, stages, owners, defaultStage }: {
  rebuildId: string; it?: Item; stages: string[]; owners: string[]; defaultStage?: string;
}) {
  return (
    <ActionForm action={saveItem.bind(null, rebuildId, it?.id ?? null)} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
      <Field label="Qué hace falta" className="sm:col-span-2 lg:col-span-4"><input className="input" name="title" defaultValue={it?.title} required maxLength={200} /></Field>
      <Field label="Etapa">
        <input className="input" name="stage" defaultValue={it?.stage ?? defaultStage ?? ""} required list="etapas" placeholder="1. Urgente" maxLength={80} />
        <datalist id="etapas">{stages.map((s) => <option key={s} value={s} />)}</datalist>
      </Field>
      <Field label="Tipo">
        <select className="input" name="kind" defaultValue={it?.kind ?? "MATERIAL"}>
          {Object.entries(REBUILD_KIND).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}
        </select>
      </Field>
      <Field label="Cantidad"><input className="input" name="qty" defaultValue={it?.qty ?? ""} placeholder="12 chapas · 3 jornadas" maxLength={200} /></Field>
      <Field label="Costo estimado"><input className="input" type="number" step="0.01" name="estimatedCost" defaultValue={it?.estimatedCost ? String(it.estimatedCost) : ""} /></Field>
      <Field label="Responsable">
        <input className="input" name="owner" defaultValue={it?.owner ?? ""} list="responsables" placeholder="Quién lo sigue" maxLength={200} />
        <datalist id="responsables">{owners.map((o) => <option key={o} value={o} />)}</datalist>
      </Field>
      <Field label="Para cuándo"><input className="input" type="date" name="dueDate" defaultValue={it?.dueDate ? fmtDay(it.dueDate) : ""} /></Field>
      <Field label="Estado">
        <select className="input" name="status" defaultValue={it?.status ?? "PENDIENTE"}>
          {STATUS_OPTS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </Field>
      <Field label="Orden"><input className="input" type="number" name="order" defaultValue={it?.order ?? 0} /></Field>
      <Field label="Detalle" className="sm:col-span-2 lg:col-span-4"><textarea className="input" name="detail" rows={2} defaultValue={it?.detail ?? ""} maxLength={1500} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="public" defaultChecked={it?.public ?? true} /> Se muestra en el portal</label>
    </ActionForm>
  );
}

/** Opciones del combo de responsable: los cargados, más el que ya tenga la línea escrito a mano. */
function ownerOpts(owners: string[], actual: string | null) {
  const lista = actual && !owners.includes(actual) ? [actual, ...owners] : owners;
  return [{ value: "", label: "Sin responsable" }, ...lista.map((o) => ({ value: o, label: o }))];
}

/** Una línea del plan: título, datos en gris y los dos controles a la derecha. */
function Linea({ it, obra, stages, owners, vencida }: { it: Item; obra: Obra; stages: string[]; owners: string[]; vencida: boolean }) {
  const meta = [
    it.qty,
    it.estimatedCost ? money(it.estimatedCost) : null,
    it.dueDate ? displayDay(it.dueDate) : null,
  ].filter(Boolean);
  return (
    <li className="py-2">
      <div className="flex items-start gap-2">
        <span className="pt-0.5" title={REBUILD_KIND[it.kind].label}>{REBUILD_KIND[it.kind].icon}</span>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{it.title}</span>
            {it.offers.length > 0 && <span className="badge badge-accent">{it.offers.length} ofrecimiento{it.offers.length === 1 ? "" : "s"}</span>}
            {!it.public && <span className="badge">Interno</span>}
            {vencida && <span className="badge badge-danger">Vencida</span>}
          </div>
          {meta.length > 0 && <p className="text-xs text-muted mt-0.5">{meta.join(" · ")}</p>}
          {it.detail && <p className="text-sm text-muted mt-0.5 whitespace-pre-line">{it.detail}</p>}
          <details className="mt-1">
            <summary className="cursor-pointer text-xs link">Editar</summary>
            <ItemFields rebuildId={obra.id} it={it} stages={stages} owners={owners} />
            <ActionForm action={deleteItem.bind(null, it.id)} submit="Eliminar" submitClass="btn btn-danger btn-sm" confirm={`¿Eliminar "${it.title}"?`} className="mt-2" />
          </details>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <QuickSelect
            action={setItemOwner.bind(null, it.id)} name="owner" title="Responsable"
            value={it.owner ?? ""} options={ownerOpts(owners, it.owner)}
            className={it.owner ? "border-brand/30 bg-brand-50 text-brand" : "border-border bg-bg text-muted"}
          />
          <QuickSelect
            action={setItemStatus.bind(null, it.id)} name="status" title="Estado"
            value={it.status} options={STATUS_OPTS} className={PILL[it.status]}
          />
        </div>
      </div>
    </li>
  );
}

export default async function Reconstruccion({ searchParams }: { searchParams: Promise<{ vista?: string }> }) {
  await requirePermission("club.manage");
  const vista = (await searchParams).vista === "tiempo" ? "tiempo" : "plan";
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

  const hoy = arDay(new Date());
  const p = progress(obra.items);
  const etapas = byStage(obra.items);
  const stages = [...new Set(obra.items.map((i) => i.stage))];
  const owners = obra.contacts.map((c) => c.name);
  const abierta = (i: Item) => i.status !== "RESUELTO" && i.status !== "CANCELADO";
  const vencida = (i: Item) => !!i.dueDate && i.dueDate < hoy && abierta(i);

  const ofrecimientos = await db.rebuildOffer.findMany({
    where: { item: { rebuildId: obra.id }, status: { not: "CANCELADO" } },
    include: { item: { select: { title: true } }, member: { select: { number: true } } },
    orderBy: { createdAt: "desc" },
  });
  const sinResponder = ofrecimientos.filter((o) => o.status === "OFRECIDO").length;
  const costo = obra.items.filter((i) => i.status !== "CANCELADO").reduce((t, i) => t + Number(i.estimatedCost ?? 0), 0);
  const faltante = obra.items.filter(abierta).reduce((t, i) => t + Number(i.estimatedCost ?? 0), 0);
  const atrasadas = obra.items.filter(vencida).length;

  // Línea de tiempo: por fecha, agrupada por mes; lo que no tiene fecha va al final
  const conFecha = obra.items.filter((i) => i.dueDate).sort((a, b) => a.dueDate!.getTime() - b.dueDate!.getTime());
  const sinFecha = obra.items.filter((i) => !i.dueDate);
  const meses = new Map<string, Item[]>();
  for (const i of conFecha) {
    const k = i.dueDate!.toLocaleDateString("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
    meses.set(k, [...(meses.get(k) ?? []), i]);
  }

  const tab = (v: string, label: string) => (
    <Link href={`?vista=${v}`} className={`rounded-lg px-3 py-1.5 text-sm transition ${vista === v ? "bg-brand text-white font-medium" : "text-muted hover:bg-brand-50"}`}>{label}</Link>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1 flex-1">{obra.title}</h1>
        {obra.published
          ? <Link href="/socios/reconstruccion" className="btn btn-ghost btn-sm">Ver como socio</Link>
          : <span className="badge badge-danger">Sin publicar</span>}
      </div>

      <section className="card space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div><div className="text-3xl font-semibold text-brand">{p.pct}%</div><div className="text-xs text-muted">{p.listos} de {p.total} resueltos</div></div>
          <div><div className="text-2xl font-semibold">{costo ? money(costo) : "—"}</div><div className="text-xs text-muted">costo estimado</div></div>
          <div><div className="text-2xl font-semibold text-accent">{faltante ? money(faltante) : "—"}</div><div className="text-xs text-muted">sin resolver</div></div>
          <div><div className={`text-2xl font-semibold ${atrasadas ? "text-danger" : ""}`}>{atrasadas}</div><div className="text-xs text-muted">{atrasadas === 1 ? "línea vencida" : "líneas vencidas"}</div></div>
        </div>
        <div className="h-2 rounded-full bg-brand-50 overflow-hidden"><div className="h-full bg-ok transition-all" style={{ width: `${p.pct}%` }} /></div>
      </section>

      {ofrecimientos.length > 0 && (
        <section className="card space-y-2">
          <h2 className="h2">Ofrecimientos {sinResponder > 0 && <span className="badge badge-accent">{sinResponder} sin responder</span>}</h2>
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
                {o.status === "OFRECIDO" && <ActionForm action={setOfferStatus.bind(null, o.id, "CONFIRMADO")} submit="Confirmar" submitClass="btn btn-sm" />}
                {o.status !== "RECIBIDO" && <ActionForm action={setOfferStatus.bind(null, o.id, "RECIBIDO")} submit="Recibido" submitClass="btn btn-ghost btn-sm" />}
                <ActionForm action={setOfferStatus.bind(null, o.id, "CANCELADO")} submit="×" submitClass="btn btn-danger btn-sm" confirm={`¿Descartar el ofrecimiento de ${o.name}?`} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="h2 flex-1">Plan de acción</h2>
          <div className="flex gap-1 rounded-xl bg-surface border border-border p-1">
            {tab("plan", "Por etapa")}
            {tab("tiempo", "Línea de tiempo")}
          </div>
        </div>

        {vista === "plan" ? (
          <>
            {etapas.map(([stage, items]) => {
              const e = progress(items);
              return (
                <div key={stage} className="card space-y-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <h3 className="font-semibold text-brand-dark">{stage}</h3>
                    <div className="h-1.5 w-24 rounded-full bg-brand-50 overflow-hidden"><div className="h-full bg-ok" style={{ width: `${e.pct}%` }} /></div>
                    <span className="text-xs text-muted flex-1">{e.listos}/{e.total}</span>
                    <details>
                      <summary className="cursor-pointer text-xs link">Renombrar</summary>
                      <ActionForm action={renameStage.bind(null, obra.id)} submit="Renombrar" submitClass="btn btn-ghost btn-sm" className="flex items-end gap-2 mt-2">
                        <input type="hidden" name="from" value={stage} />
                        <input className="input w-56" name="to" defaultValue={stage} required maxLength={80} />
                      </ActionForm>
                    </details>
                  </div>
                  <ul className="divide-y divide-border">
                    {items.map((it) => <Linea key={it.id} it={it} obra={obra} stages={stages} owners={owners} vencida={vencida(it)} />)}
                  </ul>
                  <details className="border-t border-border pt-2">
                    <summary className="cursor-pointer text-sm text-brand">+ Agregar a {stage}</summary>
                    <ItemFields rebuildId={obra.id} stages={stages} owners={owners} defaultStage={stage} />
                  </details>
                </div>
              );
            })}
            <details className="card">
              <summary className="cursor-pointer font-medium text-brand">+ Agregar una etapa nueva</summary>
              <ItemFields rebuildId={obra.id} stages={stages} owners={owners} />
            </details>
          </>
        ) : (
          <>
            {[...meses.entries()].map(([mes, items]) => (
              <div key={mes} className="card space-y-2">
                <h3 className="font-semibold text-brand-dark capitalize">{mes}</h3>
                <ol className="relative ml-2 space-y-3 border-l-2 border-border pl-5">
                  {items.map((it) => (
                    <li key={it.id} className="relative">
                      <span className={`absolute -left-[26px] top-2 h-3 w-3 rounded-full ring-2 ring-surface ${it.status === "RESUELTO" ? "bg-ok" : vencida(it) ? "bg-danger" : "bg-accent"}`} />
                      <div className="flex items-start gap-2">
                        <span className="text-xs text-muted tabular-nums w-20 shrink-0 pt-1">{displayDay(it.dueDate!)}</span>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-medium">{REBUILD_KIND[it.kind].icon} {it.title}</span>
                            {vencida(it) && <span className="badge badge-danger">Vencida</span>}
                          </div>
                          <p className="text-xs text-muted">{it.stage}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <QuickSelect
                            action={setItemOwner.bind(null, it.id)} name="owner" title="Responsable"
                            value={it.owner ?? ""} options={ownerOpts(owners, it.owner)}
                            className={it.owner ? "border-brand/30 bg-brand-50 text-brand" : "border-border bg-bg text-muted"}
                          />
                          <QuickSelect
                            action={setItemStatus.bind(null, it.id)} name="status" title="Estado"
                            value={it.status} options={STATUS_OPTS} className={PILL[it.status]}
                          />
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
            {sinFecha.length > 0 && (
              <div className="card space-y-2">
                <h3 className="font-semibold text-muted">Sin fecha ({sinFecha.length})</h3>
                <p className="text-xs text-muted">Poneles fecha desde &ldquo;Editar&rdquo; y entran en la línea de tiempo.</p>
                <ul className="divide-y divide-border">
                  {sinFecha.map((it) => <Linea key={it.id} it={it} obra={obra} stages={stages} owners={owners} vencida={false} />)}
                </ul>
              </div>
            )}
          </>
        )}
      </section>

      <section className="card space-y-2">
        <h2 className="h2">Responsables</h2>
        <p className="text-sm text-muted">Quién se ocupa de qué. Los que marques como públicos aparecen en el portal del socio para que sepa a quién escribirle.</p>
        {obra.contacts.length > 0 && (
          <ul className="divide-y divide-border">
            {obra.contacts.map((c: Contacto) => (
              <li key={c.id} className="py-2">
                <details>
                  <summary className="cursor-pointer flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{c.name}</span>
                    {c.role && <span className="badge">{c.role}</span>}
                    <span className="text-xs text-muted flex-1 min-w-40">{[c.email, c.phone].filter(Boolean).join(" · ")}</span>
                    <span className={`badge ${c.public ? "badge-ok" : ""}`}>{c.public ? "Público" : "Interno"}</span>
                  </summary>
                  <ContactFields rebuildId={obra.id} c={c} />
                  <ActionForm action={deleteContact.bind(null, c.id)} submit="Eliminar" submitClass="btn btn-danger btn-sm" confirm={`¿Eliminar a ${c.name}?`} className="mt-2" />
                </details>
              </li>
            ))}
          </ul>
        )}
        <details className="border-t border-border pt-2">
          <summary className="cursor-pointer text-sm font-medium text-brand">+ Agregar un responsable</summary>
          <ContactFields rebuildId={obra.id} />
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

function ContactFields({ rebuildId, c }: { rebuildId: string; c?: Contacto }) {
  return (
    <ActionForm action={saveContact.bind(null, rebuildId, c?.id ?? null)} className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 mt-3">
      <Field label="Nombre"><input className="input" name="name" defaultValue={c?.name} required maxLength={120} /></Field>
      <Field label="De qué se ocupa"><input className="input" name="role" defaultValue={c?.role ?? ""} placeholder="Seguro · Obra · Fondos" maxLength={200} /></Field>
      <Field label="Email"><input className="input" type="email" name="email" defaultValue={c?.email ?? ""} maxLength={200} /></Field>
      <Field label="Teléfono"><input className="input" name="phone" defaultValue={c?.phone ?? ""} maxLength={200} /></Field>
      <Field label="Orden"><input className="input" type="number" name="order" defaultValue={c?.order ?? 0} /></Field>
      <label className="flex items-center gap-2 text-sm lg:col-span-5"><input type="checkbox" name="public" defaultChecked={c?.public ?? false} /> Mostrar en el portal del socio</label>
    </ActionForm>
  );
}
