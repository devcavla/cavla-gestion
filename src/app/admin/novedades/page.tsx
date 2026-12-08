import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveUpdate, deleteUpdate, deletePhoto, setPhotoCaption } from "@/server/updates";
import { UPDATE_STATUS } from "@/lib/updates";
import { selectableObjectives } from "@/lib/objectives";
import { fmtDay, displayDay } from "@/lib/dates";
import { arDay } from "@/lib/booking/rules";

type UpdateRow = Awaited<ReturnType<typeof load>>["updates"][number];

type Objetivo = Awaited<ReturnType<typeof selectableObjectives>>[number];

function Fields({ up, activities, objectives, today }: { up?: UpdateRow; activities: { id: string; name: string }[]; objectives: Objetivo[]; today: string }) {
  return (
    <ActionForm action={saveUpdate.bind(null, up?.id ?? null)} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
      <Field label="Título" className="sm:col-span-2"><input className="input" name="title" defaultValue={up?.title} required placeholder="Ampliación de la Sede Centro" maxLength={200} /></Field>
      <Field label="Área"><select className="input" name="activityId" defaultValue={up?.activityId ?? ""}><option value="">General del club</option>{activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
      <Field label="Estado"><select className="input" name="status" defaultValue={up?.status ?? "EN_CURSO"}>{Object.entries(UPDATE_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
      <Field label="Fecha del avance"><input className="input" type="date" name="happenedAt" defaultValue={up ? fmtDay(up.happenedAt) : today} required /></Field>
      <Field label="Orden"><input className="input" type="number" name="order" defaultValue={up?.order ?? 0} /></Field>
      {objectives.length > 0 && (
        <Field label="Objetivo que empuja" className="sm:col-span-2">
          <select className="input" name="objectiveId" defaultValue={up?.objectiveId ?? ""}>
            <option value="">— sin asociar —</option>
            {objectives.map((o) => <option key={o.id} value={o.id}>{o.code} · {o.activity?.name ?? "Club"} · {o.title}</option>)}
          </select>
        </Field>
      )}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="milestone" defaultChecked={up?.milestone ?? false} /> Es un hito</label>
      <Field label="Bajada corta" className="sm:col-span-2 lg:col-span-4"><input className="input" name="summary" defaultValue={up?.summary ?? ""} placeholder="Se ve resaltado en la tarjeta" maxLength={1500} /></Field>
      <Field label="Detalle" className="sm:col-span-2 lg:col-span-4"><textarea className="input" name="body" rows={3} defaultValue={up?.body ?? ""} maxLength={1500} /></Field>
      <Field label="Agregar fotos (podés elegir varias)" className="sm:col-span-2"><input className="text-sm" type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={up?.published ?? true} /> Publicado</label>
    </ActionForm>
  );
}

/* eslint-disable @next/next/no-img-element -- imágenes servidas por URL firmada */
async function load(u: Awaited<ReturnType<typeof requirePermission>>) {
  const scope = scopedActivityIds(u);
  const [updates, activities, objectives] = await Promise.all([
    db.clubUpdate.findMany({
      where: scope ? { OR: [{ activityId: { in: scope } }, { activityId: null }] } : {},
      include: { activity: { select: { name: true, color: true } }, objective: { select: { code: true } }, photos: { orderBy: { order: "asc" } } },
      orderBy: [{ happenedAt: "desc" }],
      take: 60,
    }),
    db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    selectableObjectives(scope ?? undefined),
  ]);
  return { updates, activities, objectives };
}

export default async function AdminNovedades() {
  const u = await requirePermission("events.manage");
  const { updates, activities, objectives } = await load(u);
  const today = fmtDay(arDay(new Date()));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="h1">Lo que venimos haciendo</h1>
        <p className="text-sm text-muted mt-1">Obras y avances que se le cuentan al socio en su portal, con fotos. El resumen del mes se arma solo con los datos del sistema.</p>
      </div>

      <details className="card">
        <summary className="cursor-pointer font-medium text-brand">+ Nuevo avance</summary>
        <Fields activities={activities} objectives={objectives} today={today} />
      </details>

      <div className="space-y-2">
        {updates.map((up) => (
          <details key={up.id} className="card py-3">
            <summary className="cursor-pointer flex flex-wrap items-center gap-3 text-sm">
              {up.photos[0] && <img src={`/api/files/${up.photos[0].fileId}`} alt="" className="w-14 h-14 rounded object-cover" />}
              <span className="font-medium">{up.title}</span>
              <span className={`badge ${UPDATE_STATUS[up.status].cls}`}>{UPDATE_STATUS[up.status].label}</span>
              {up.activity && <span className="badge" style={{ background: `${up.activity.color}1a`, color: up.activity.color }}>{up.activity.name}</span>}
              {up.objective && <span className="badge" title="Objetivo que empuja">{up.objective.code}</span>}
              <span className="text-xs text-muted">{displayDay(up.happenedAt)}</span>
              <span className="text-xs text-muted">{up.photos.length} {up.photos.length === 1 ? "foto" : "fotos"}</span>
              {up.milestone && <span className="badge badge-accent">Hito</span>}
              {!up.published && <span className="badge badge-danger">Borrador</span>}
            </summary>
            <Fields up={up} activities={activities} objectives={objectives} today={today} />
            {up.photos.length > 0 && (
              <div className="grid sm:grid-cols-3 gap-3 mt-4">
                {up.photos.map((p) => (
                  <div key={p.id} className="space-y-2">
                    <img src={`/api/files/${p.fileId}`} alt="" className="w-full h-32 object-cover rounded-lg border border-border" />
                    <ActionForm action={setPhotoCaption.bind(null, p.id)} submit="✓" submitClass="btn btn-ghost btn-sm" className="flex items-end gap-2">
                      <input className="input flex-1" name="caption" defaultValue={p.caption ?? ""} placeholder="Epígrafe" maxLength={1500} />
                      <input className="input w-16" type="number" name="order" defaultValue={p.order} />
                    </ActionForm>
                    <ActionForm action={deletePhoto.bind(null, p.id)} submit="Borrar foto" submitClass="btn btn-danger btn-sm" confirm="¿Borrar la foto?" />
                  </div>
                ))}
              </div>
            )}
            <ActionForm action={deleteUpdate.bind(null, up.id)} submit="Eliminar avance" submitClass="btn btn-danger btn-sm" confirm={`¿Eliminar "${up.title}" y sus fotos?`} className="mt-3" />
          </details>
        ))}
        {updates.length === 0 && <p className="card text-sm text-muted">Todavía no hay avances cargados.</p>}
      </div>
    </div>
  );
}
