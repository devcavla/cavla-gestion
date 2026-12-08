import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaffArea, hasPerm, scopedActivityIds } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveObjective, deleteObjective } from "@/server/objectives";
import { clubObjectives, OBJECTIVE_STATUS } from "@/lib/objectives";
import { displayDay } from "@/lib/dates";

type Club = Awaited<ReturnType<typeof clubObjectives>>[number];
type Area = Club["children"][number];
type Linked = { id: string; title: string; happenedAt: Date; milestone: boolean; objectiveId: string | null; activity: { name: string } | null };

function Fields({ o, activities, parents, fixedActivityId }: {
  o?: Club | Area;
  activities: { id: string; name: string }[];
  parents: { id: string; code: string; title: string }[];
  fixedActivityId?: string;
}) {
  const activityId = o && "activityId" in o ? o.activityId : fixedActivityId;
  return (
    <ActionForm action={saveObjective.bind(null, o?.id ?? null)} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
      <Field label="Código"><input className="input" name="code" defaultValue={o?.code} required placeholder="C1 · ESQ-2" maxLength={200} /></Field>
      <Field label="Objetivo" className="sm:col-span-2 lg:col-span-3"><input className="input" name="title" defaultValue={o?.title} required placeholder="Terminar la ampliación de la Sede Centro" maxLength={200} /></Field>
      <Field label="Área">
        <select className="input" name="activityId" defaultValue={activityId ?? ""}>
          <option value="">General del club</option>
          {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </Field>
      <Field label="Se alinea a (objetivo del club)">
        <select className="input" name="parentId" defaultValue={o?.parentId ?? ""}>
          <option value="">— ninguno (es del club) —</option>
          {parents.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.title}</option>)}
        </select>
      </Field>
      <Field label="Estado">
        <select className="input" name="status" defaultValue={o?.status ?? "PROPUESTO"}>
          {Object.entries(OBJECTIVE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </Field>
      <Field label="Horizonte"><input className="input" name="horizon" defaultValue={o?.horizon ?? ""} placeholder="2027 · 2026-2029" maxLength={200} /></Field>
      <Field label="Cómo se mide" className="sm:col-span-2 lg:col-span-3"><input className="input" name="metric" defaultValue={o?.metric ?? ""} placeholder="Obra habilitada y en uso" maxLength={1500} /></Field>
      <Field label="Orden"><input className="input" type="number" name="order" defaultValue={o?.order ?? 0} /></Field>
      <Field label="Detalle" className="sm:col-span-2 lg:col-span-4"><textarea className="input" name="description" rows={2} defaultValue={o?.description ?? ""} maxLength={1500} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={o?.active ?? true} /> Vigente</label>
    </ActionForm>
  );
}

function Traza({ items }: { items: Linked[] }) {
  if (items.length === 0) return <p className="text-xs text-muted">Todavía no hay avances ni eventos apuntados a este objetivo.</p>;
  return (
    <ul className="text-xs text-muted space-y-1">
      {items.slice(0, 6).map((x) => (
        <li key={x.id} className="flex flex-wrap items-center gap-2">
          <span className="tabular-nums">{displayDay(x.happenedAt)}</span>
          <span className="text-text">{x.title}</span>
          {x.milestone && <span className="badge badge-accent">hito</span>}
        </li>
      ))}
      {items.length > 6 && <li>y {items.length - 6} más…</li>}
    </ul>
  );
}

/** Plan del club: la línea general de objetivos y los de cada área alineados a ella. */
export default async function ObjetivosPage() {
  const u = await requireStaffArea();
  const canEdit = hasPerm(u, "club.manage");
  const scope = scopedActivityIds(u);

  const [club, activities, linked] = await Promise.all([
    clubObjectives(),
    db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.clubUpdate.findMany({
      where: { objectiveId: { not: null } },
      orderBy: { happenedAt: "desc" },
      take: 300,
      select: { id: true, title: true, happenedAt: true, milestone: true, objectiveId: true, activity: { select: { name: true } } },
    }),
  ]);
  const byObjective = new Map<string, Linked[]>();
  for (const x of linked) {
    const k = x.objectiveId!;
    byObjective.set(k, [...(byObjective.get(k) ?? []), x]);
  }
  const parents = club.map((c) => ({ id: c.id, code: c.code, title: c.title }));
  const huerfanos = await db.objective.findMany({
    where: { active: true, activityId: { not: null }, parentId: null },
    include: { activity: { select: { name: true } } },
    orderBy: { code: "asc" },
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="h1">Plan del club</h1>
        <p className="text-sm text-muted mt-1">
          La línea general del club y los objetivos de cada área alineados a ella. Todo avance u obra se apunta a un
          objetivo, y así se puede trazar: de un objetivo general se llega a lo que efectivamente se hizo para cumplirlo.
        </p>
      </div>

      {club.length === 0 && <p className="card text-sm text-muted">Todavía no hay objetivos cargados.</p>}

      {huerfanos.length > 0 && (
        <div className="card border-danger">
          <h2 className="h2 text-danger">Objetivos de área sin alinear</h2>
          <ul className="text-sm mt-2 space-y-1">
            {huerfanos.map((o) => <li key={o.id}><b>{o.code}</b> · {o.activity?.name} · {o.title}</li>)}
          </ul>
          <p className="text-xs text-muted mt-2">Asignales un objetivo del club para que queden dentro del plan.</p>
        </div>
      )}

      <div className="space-y-4">
        {club.map((c) => {
          const st = OBJECTIVE_STATUS[c.status];
          const propios = byObjective.get(c.id) ?? [];
          const total = c._count.updates + c._count.events + c.children.reduce((t, h) => t + h._count.updates + h._count.events, 0);
          return (
            <section key={c.id} className="card space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge badge-accent font-bold">{c.code}</span>
                <h2 className="h2 flex-1 min-w-52">{c.title}</h2>
                <span className={`badge ${st.cls}`}>{st.label}</span>
                {c.horizon && <span className="text-xs text-muted">{c.horizon}</span>}
                <span className="text-xs text-muted">{total} {total === 1 ? "acción asociada" : "acciones asociadas"}</span>
              </div>
              {c.description && <p className="text-sm text-muted">{c.description}</p>}
              {c.metric && <p className="text-xs text-muted"><b>Se mide así:</b> {c.metric}</p>}

              {c.children.length > 0 && (
                <div className="space-y-2 border-l-2 border-border pl-3">
                  {c.children.map((h) => {
                    const hst = OBJECTIVE_STATUS[h.status];
                    return (
                      <details key={h.id} className="text-sm">
                        <summary className="cursor-pointer flex flex-wrap items-center gap-2">
                          <span className="badge font-bold">{h.code}</span>
                          {h.activity && (
                            <Link href={`/admin/actividades/${h.activity.id}`} className="badge" style={{ background: `${h.activity.color}1a`, color: h.activity.color }}>{h.activity.name}</Link>
                          )}
                          <span className="flex-1 min-w-44">{h.title}</span>
                          <span className={`badge ${hst.cls}`}>{hst.label}</span>
                          <span className="text-xs text-muted">{h._count.updates + h._count.events}</span>
                        </summary>
                        <div className="pl-2 py-2 space-y-2">
                          {h.description && <p className="text-sm text-muted">{h.description}</p>}
                          {h.metric && <p className="text-xs text-muted"><b>Se mide así:</b> {h.metric}</p>}
                          <Traza items={byObjective.get(h.id) ?? []} />
                          {canEdit && (
                            <>
                              <Fields o={h} activities={activities} parents={parents} />
                              <ActionForm action={deleteObjective.bind(null, h.id)} submit="Eliminar" submitClass="btn btn-danger btn-sm" confirm={`¿Eliminar ${h.code}?`} />
                            </>
                          )}
                        </div>
                      </details>
                    );
                  })}
                </div>
              )}

              <Traza items={propios} />

              {canEdit && (
                <details>
                  <summary className="cursor-pointer text-sm font-medium text-brand">Editar {c.code}</summary>
                  <Fields o={c} activities={activities} parents={parents.filter((p) => p.id !== c.id)} />
                  <ActionForm action={deleteObjective.bind(null, c.id)} submit="Eliminar" submitClass="btn btn-danger btn-sm" confirm={`¿Eliminar ${c.code}?`} />
                </details>
              )}
            </section>
          );
        })}
      </div>

      {canEdit && (
        <details className="card">
          <summary className="cursor-pointer font-medium text-brand">+ Nuevo objetivo</summary>
          <p className="text-xs text-muted mt-2">
            Dejá el área en &ldquo;General del club&rdquo; para un objetivo de la línea general. Si elegís un área,
            tenés que indicar a qué objetivo del club se alinea.
          </p>
          <Fields activities={activities} parents={parents} />
        </details>
      )}
    </div>
  );
}
