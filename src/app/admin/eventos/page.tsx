import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveEvent } from "@/server/community";
import { EVENT_KIND, eventDate } from "@/lib/community";

export default async function AdminEventos() {
  const u = await requirePermission("events.manage");
  const scope = scopedActivityIds(u);
  const [events, activities, facilities] = await Promise.all([
    db.clubEvent.findMany({
      where: scope ? { OR: [{ activityId: { in: scope } }, { activityId: null }] } : {},
      include: { activity: { select: { name: true, color: true } }, _count: { select: { signups: { where: { status: { not: "CANCELADO" } } } } } },
      orderBy: { startAt: "desc" },
      take: 60,
    }),
    db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.facility.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const now = new Date();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="h1">Eventos del club</h1>
        <p className="text-sm text-muted mt-1">Asambleas, fiestas, competencias y jornadas de trabajo. Los publicados aparecen en el portal del socio con la convocatoria de voluntarios.</p>
      </div>

      <details className="card">
        <summary className="cursor-pointer font-medium text-brand">+ Nuevo evento</summary>
        <ActionForm action={saveEvent.bind(null, null)} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
          <Field label="Título" className="sm:col-span-2"><input className="input" name="title" required placeholder="Fiesta de los Jardines · puesto de rabas" maxLength={200} /></Field>
          <Field label="Tipo"><select className="input" name="kind">{Object.entries(EVENT_KIND).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></Field>
          <Field label="Área"><select className="input" name="activityId" defaultValue=""><option value="">General del club</option>{activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
          <Field label="Comienza"><input className="input" type="datetime-local" name="startAt" required maxLength={200} /></Field>
          <Field label="Termina"><input className="input" type="datetime-local" name="endAt" maxLength={200} /></Field>
          <Field label="Lugar" className="sm:col-span-2"><input className="input" name="location" maxLength={200} /></Field>
          <Field label="Bajada corta" className="sm:col-span-2 lg:col-span-4"><input className="input" name="summary" placeholder="Se ve en la tarjeta del portal" maxLength={1500} /></Field>
          <Field label="Descripción" className="sm:col-span-2 lg:col-span-4"><textarea className="input" name="description" rows={3} maxLength={1500} /></Field>
          <Field label="Instalación vinculada (para reservar)"><select className="input" name="facilityId" defaultValue=""><option value="">—</option>{facilities.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></Field>
          <Field label="Link externo"><input className="input" name="linkUrl" placeholder="https://…" maxLength={500} /></Field>
          <Field label="Imagen"><input className="text-sm" type="file" name="file" accept="image/jpeg,image/png,image/webp" /></Field>
          <Field label="Voluntarios necesarios"><input className="input" type="number" name="volunteersNeeded" /></Field>
          <Field label="Convocatoria" className="sm:col-span-2 lg:col-span-4"><input className="input" name="volunteerCall" placeholder="Necesitamos parrilleros, gente para el armado y para atender el puesto" maxLength={1500} /></Field>
          <Field label="Tareas para elegir (una por línea)" className="sm:col-span-2"><textarea className="input font-mono" name="volunteerRoles" rows={3} placeholder={"Parrilla\nArmado y desarme\nAtención al público"} maxLength={1500} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="needsVolunteers" defaultChecked /> Buscamos voluntarios</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" /> Publicado (visible para socios)</label>
        </ActionForm>
      </details>

      <div className="card p-0 overflow-x-auto">
        <table className="table">
          <thead><tr><th>Evento</th><th>Tipo</th><th>Cuándo</th><th>Área</th><th>Voluntarios</th><th>Estado</th></tr></thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id} className={e.startAt < now ? "opacity-60" : ""}>
                <td><Link className="link font-medium" href={`/admin/eventos/${e.id}`}>{e.title}</Link>{e.location && <div className="text-xs text-muted">{e.location}</div>}</td>
                <td className="text-xs">{EVENT_KIND[e.kind].icon} {EVENT_KIND[e.kind].label}</td>
                <td className="text-xs capitalize">{eventDate(e.startAt, e.endAt)}</td>
                <td>{e.activity ? <span className="badge" style={{ background: `${e.activity.color}1a`, color: e.activity.color }}>{e.activity.name}</span> : <span className="text-muted text-xs">General</span>}</td>
                <td>{e.needsVolunteers ? `${e._count.signups}${e.volunteersNeeded ? ` / ${e.volunteersNeeded}` : ""}` : "—"}</td>
                <td>{e.published ? <span className="badge badge-ok">Publicado</span> : <span className="badge">Borrador</span>}</td>
              </tr>
            ))}
            {events.length === 0 && <tr><td colSpan={6} className="text-muted">Todavía no hay eventos.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
