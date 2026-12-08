import Link from "next/link";
import { requireUser } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { offerHelp, cancelMyOffer } from "@/server/rebuild";
import { REBUILD_KIND, REBUILD_STATUS, progress, byStage, rebuildBySlug } from "@/lib/rebuild";
import { money, displayDay } from "@/lib/dates";

const SLUG = "nautico";

export default async function Reconstruccion() {
  const u = await requireUser();
  const obra = await rebuildBySlug(SLUG, { publicOnly: true });
  if (!obra || !obra.published) {
    return <p className="card text-sm text-muted">Todavía no hay información publicada. Consultá en secretaría.</p>;
  }

  const abiertos = obra.items.filter((i) => i.status !== "RESUELTO" && i.status !== "CANCELADO");
  const p = progress(obra.items);
  const etapas = byStage(abiertos);
  const mios = obra.items.flatMap((i) => i.offers.filter((o) => u.memberId && o.memberId === u.memberId).map((o) => ({ ...o, item: i })));

  return (
    <div className="space-y-5">
      <div className="card bg-accent-50 border-accent">
        <h1 className="h1">{obra.title}</h1>
        {obra.summary && <p className="text-sm font-medium mt-1">{obra.summary}</p>}
        <div className="mt-3 h-2 rounded-full bg-white overflow-hidden"><div className="h-full bg-ok" style={{ width: `${p.pct}%` }} /></div>
        <p className="text-xs text-muted mt-1">
          {p.listos} de {p.total} cosas resueltas
          {obra.targetDate ? ` · fecha objetivo: ${displayDay(obra.targetDate)}` : ""}
        </p>
      </div>

      <section className="card text-sm leading-relaxed whitespace-pre-line">{obra.story}</section>

      {mios.length > 0 && (
        <section className="card space-y-2">
          <h2 className="h2">Lo que ofreciste</h2>
          <ul className="divide-y divide-border text-sm">
            {mios.map((o) => (
              <li key={o.id} className="py-2 flex flex-wrap items-center gap-2">
                <span className="flex-1 min-w-40">{o.item.title}</span>
                {o.amount && <span className="text-xs text-muted">{money(o.amount)}</span>}
                <span className="badge">{o.status === "OFRECIDO" ? "Esperando al club" : o.status === "CONFIRMADO" ? "Confirmado" : "Recibido"}</span>
                {o.status !== "RECIBIDO" && <ActionForm action={cancelMyOffer.bind(null, o.id)} submit="Dar de baja" submitClass="btn btn-danger btn-sm" confirm="¿Dar de baja tu ofrecimiento?" />}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <div>
          <h2 className="h2">Qué nos falta</h2>
          <p className="text-sm text-muted">Si podés cubrir alguna de estas cosas —material, una mano, equipamiento o plata— tocá &ldquo;Me ofrezco&rdquo; y el club se contacta con vos.</p>
        </div>

        {etapas.length === 0 && <p className="card text-sm text-ok">Por ahora no queda nada abierto. ¡Gracias!</p>}

        {etapas.map(([stage, items]) => (
          <div key={stage} className="card space-y-2">
            <h3 className="font-semibold text-brand-dark">{stage}</h3>
            <ul className="divide-y divide-border">
              {items.map((it) => {
                const yaMe = u.memberId && it.offers.some((o) => o.memberId === u.memberId);
                return (
                  <li key={it.id} className="py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span title={REBUILD_KIND[it.kind].label}>{REBUILD_KIND[it.kind].icon}</span>
                      <span className="font-medium flex-1 min-w-44">{it.title}</span>
                      {it.qty && <span className="text-xs text-muted">{it.qty}</span>}
                      {it.estimatedCost && <span className="text-xs text-muted">≈ {money(it.estimatedCost)}</span>}
                      <span className={`badge ${REBUILD_STATUS[it.status].cls}`}>{REBUILD_STATUS[it.status].label}</span>
                    </div>
                    {it.detail && <p className="text-sm text-muted mt-0.5 whitespace-pre-line">{it.detail}</p>}
                    {it.offers.length > 0 && <p className="text-xs text-ok mt-0.5">{it.offers.length} {it.offers.length === 1 ? "socio se ofreció" : "socios se ofrecieron"}</p>}

                    {yaMe ? (
                      <p className="text-xs text-muted mt-1">Ya te ofreciste para esto. ¡Gracias!</p>
                    ) : (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-sm font-medium text-brand">Me ofrezco</summary>
                        <ActionForm action={offerHelp.bind(null, it.id)} submit="Anotarme" resetOnOk className="grid sm:grid-cols-3 gap-3 mt-2">
                          <Field label="Teléfono"><input className="input" name="phone" placeholder="Para coordinar" maxLength={200} /></Field>
                          {(it.kind === "DINERO" || it.estimatedCost) && (
                            <Field label="Monto (opcional)"><input className="input" type="number" step="0.01" name="amount" /></Field>
                          )}
                          <Field label="¿Qué podés aportar?" className="sm:col-span-3">
                            <input className="input" name="note" placeholder="Ej. tengo la camioneta, puedo ir el sábado, consigo las chapas" maxLength={1500} />
                          </Field>
                        </ActionForm>
                      </details>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>

      <section className="card text-sm space-y-2">
        <p className="font-medium">¿Querés ayudar de otra forma?</p>
        <p className="text-muted">
          {obra.contact ?? "Escribinos y lo charlamos."} También podés sumarte a las <Link href="/socios/eventos" className="link">jornadas de trabajo</Link> y
          seguir los avances en <Link href="/socios/novedades" className="link">lo que venimos haciendo</Link>.
        </p>
        {obra.contacts.filter((c) => c.public).length > 0 && (
          <ul className="border-t border-border pt-2 space-y-1">
            {obra.contacts.filter((c) => c.public).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{c.name}</span>
                {c.role && <span className="badge">{c.role}</span>}
                {c.email && <a className="link" href={`mailto:${c.email}`}>{c.email}</a>}
                {c.phone && <span className="text-muted">{c.phone}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
