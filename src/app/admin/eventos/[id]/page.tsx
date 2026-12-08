import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveEvent, deleteEvent, setSignupStatus } from "@/server/community";
import { EVENT_KIND, eventDate } from "@/lib/community";

const dtLocal = (d: Date | null) => {
  if (!d) return "";
  const t = new Date(d.getTime() - 3 * 3600000); // hora local Argentina
  return t.toISOString().slice(0, 16);
};

export default async function EventDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requirePermission("events.manage");
  const e = await db.clubEvent.findUnique({
    where: { id: (await params).id },
    include: { signups: { include: { member: { select: { number: true } } }, orderBy: { createdAt: "asc" } }, activity: true },
  });
  const scope = scopedActivityIds(u);
  if (!e || (scope && e.activityId && !scope.includes(e.activityId))) notFound();
  const [activities, facilities] = await Promise.all([
    db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.facility.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const activos = e.signups.filter((s) => s.status !== "CANCELADO");

  return (
    <div className="space-y-5">
      <Link href="/admin/eventos" className="link text-sm">← Eventos</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1">{e.title}</h1>
        <span className="badge">{EVENT_KIND[e.kind].icon} {EVENT_KIND[e.kind].label}</span>
        {e.published ? <span className="badge badge-ok">Publicado</span> : <span className="badge">Borrador</span>}
      </div>
      <p className="text-sm text-muted capitalize">{eventDate(e.startAt, e.endAt)}{e.location ? ` · ${e.location}` : ""}</p>

      <div className="card p-0 overflow-x-auto">
        <h2 className="h2 p-4 pb-0">Anotados ({activos.length}{e.volunteersNeeded ? ` de ${e.volunteersNeeded}` : ""})</h2>
        <table className="table">
          <thead><tr><th>Quién</th><th>Tarea</th><th>Teléfono</th><th>Comentario</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            {e.signups.map((s) => (
              <tr key={s.id} className={s.status === "CANCELADO" ? "opacity-50" : ""}>
                <td>{s.name}{s.member && <span className="badge ml-1">socio #{s.member.number}</span>}</td>
                <td className="text-xs">{s.role ?? "—"}</td>
                <td className="text-xs">{s.phone ? <a className="link" href={`https://wa.me/${s.phone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">{s.phone}</a> : "—"}</td>
                <td className="text-xs">{s.note ?? "—"}</td>
                <td><span className={`badge ${s.status === "CONFIRMADO" ? "badge-ok" : s.status === "CANCELADO" ? "badge-danger" : "badge-accent"}`}>{s.status}</span></td>
                <td className="whitespace-nowrap">
                  {s.status !== "CONFIRMADO" && <ActionForm action={setSignupStatus.bind(null, s.id, "CONFIRMADO")} submit="Confirmar" submitClass="btn btn-sm" className="inline-block" />}
                  {s.status !== "CANCELADO" && <ActionForm action={setSignupStatus.bind(null, s.id, "CANCELADO")} submit="Dar de baja" submitClass="btn btn-danger btn-sm" className="inline-block ml-1" />}
                </td>
              </tr>
            ))}
            {e.signups.length === 0 && <tr><td colSpan={6} className="text-muted">Todavía no se anotó nadie.</td></tr>}
          </tbody>
        </table>
      </div>

      <details className="card">
        <summary className="cursor-pointer font-medium text-brand">Editar evento</summary>
        <ActionForm action={saveEvent.bind(null, e.id)} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
          <Field label="Título" className="sm:col-span-2"><input className="input" name="title" defaultValue={e.title} required maxLength={200} /></Field>
          <Field label="Tipo"><select className="input" name="kind" defaultValue={e.kind}>{Object.entries(EVENT_KIND).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
          <Field label="Área"><select className="input" name="activityId" defaultValue={e.activityId ?? ""}><option value="">General del club</option>{activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
          <Field label="Comienza"><input className="input" type="datetime-local" name="startAt" defaultValue={dtLocal(e.startAt)} required maxLength={200} /></Field>
          <Field label="Termina"><input className="input" type="datetime-local" name="endAt" defaultValue={dtLocal(e.endAt)} maxLength={200} /></Field>
          <Field label="Lugar" className="sm:col-span-2"><input className="input" name="location" defaultValue={e.location ?? ""} maxLength={200} /></Field>
          <Field label="Bajada corta" className="sm:col-span-2 lg:col-span-4"><input className="input" name="summary" defaultValue={e.summary ?? ""} maxLength={1500} /></Field>
          <Field label="Descripción" className="sm:col-span-2 lg:col-span-4"><textarea className="input" name="description" rows={3} defaultValue={e.description ?? ""} maxLength={1500} /></Field>
          <Field label="Instalación vinculada"><select className="input" name="facilityId" defaultValue={e.facilityId ?? ""}><option value="">—</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Field>
          <Field label="Link externo"><input className="input" name="linkUrl" defaultValue={e.linkUrl ?? ""} maxLength={500} /></Field>
          <Field label={e.imageFileId ? "Reemplazar imagen" : "Imagen"}><input className="text-sm" type="file" name="file" accept="image/jpeg,image/png,image/webp" /></Field>
          <Field label="Voluntarios necesarios"><input className="input" type="number" name="volunteersNeeded" defaultValue={e.volunteersNeeded ?? ""} /></Field>
          <Field label="Convocatoria" className="sm:col-span-2 lg:col-span-4"><input className="input" name="volunteerCall" defaultValue={e.volunteerCall ?? ""} maxLength={1500} /></Field>
          <Field label="Tareas para elegir (una por línea)" className="sm:col-span-2"><textarea className="input font-mono" name="volunteerRoles" rows={3} defaultValue={e.volunteerRoles.join("\n")} maxLength={1500} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="needsVolunteers" defaultChecked={e.needsVolunteers} /> Buscamos voluntarios</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={e.published} /> Publicado</label>
        </ActionForm>
        <ActionForm action={deleteEvent.bind(null, e.id)} submit="Eliminar evento" submitClass="btn btn-danger btn-sm" confirm="¿Eliminar el evento?" className="mt-3" />
      </details>
    </div>
  );
}
