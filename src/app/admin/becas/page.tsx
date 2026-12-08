import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveScholarship, deleteScholarship, decideApplication } from "@/server/scholarships";
import { APPLICATION_STATUS, scholarshipState } from "@/lib/scholarships";
import { arDay } from "@/lib/booking/rules";
import { displayDay, fmtDay, age } from "@/lib/dates";

type Beca = Awaited<ReturnType<typeof load>>["becas"][number];

function Fields({ b, activities }: { b?: Beca; activities: { id: string; name: string }[] }) {
  return (
    <ActionForm action={saveScholarship.bind(null, b?.id ?? null)} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
      <Field label="Título" className="sm:col-span-2"><input className="input" name="title" defaultValue={b?.title} required placeholder="Becas deportivas 2027" maxLength={200} /></Field>
      <Field label="Área (opcional)">
        <select className="input" name="activityId" defaultValue={b?.activityId ?? ""}>
          <option value="">Todas</option>
          {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
      </Field>
      <Field label="Temporada"><input className="input" name="season" defaultValue={b?.season ?? ""} placeholder="2027" maxLength={200} /></Field>
      <Field label="Bajada corta" className="sm:col-span-2 lg:col-span-4"><input className="input" name="summary" defaultValue={b?.summary ?? ""} placeholder="Lo que ve el socio antes de abrir la política" maxLength={1500} /></Field>
      <Field label="Política de becas (la lee el socio)" className="sm:col-span-2 lg:col-span-4">
        <textarea className="input" name="policy" rows={8} defaultValue={b?.policy} required placeholder="Qué cubre, a quién está dirigida, cómo se evalúa, qué compromisos asume quien la recibe…" maxLength={5000} />
      </Field>
      <Field label="Requisitos (uno por renglón)" className="sm:col-span-2 lg:col-span-4">
        <textarea className="input" name="requirements" rows={4} defaultValue={b?.requirements.join("\n") ?? ""} placeholder={"Ser socio con la cuota al día\nPresentar la solicitud en el período"} maxLength={1500} />
      </Field>
      <Field label="Abre el"><input className="input" type="date" name="openFrom" defaultValue={b?.openFrom ? fmtDay(b.openFrom) : ""} /></Field>
      <Field label="Cierra el"><input className="input" type="date" name="openTo" defaultValue={b?.openTo ? fmtDay(b.openTo) : ""} /></Field>
      <Field label="Cupo de becas"><input className="input" type="number" name="slots" defaultValue={b?.slots ?? ""} /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="published" defaultChecked={b?.published ?? false} /> Publicada en el portal</label>
    </ActionForm>
  );
}

async function load() {
  const [becas, activities, solicitudes] = await Promise.all([
    db.scholarship.findMany({
      include: { _count: { select: { applications: true } }, applications: { where: { status: "OTORGADA" }, select: { id: true } } },
      orderBy: [{ published: "desc" }, { createdAt: "desc" }],
    }),
    db.activity.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    db.scholarshipApplication.findMany({
      include: {
        member: { select: { id: true, number: true, firstName: true, lastName: true, birthDate: true, category: true } },
        group: { select: { name: true, activity: { select: { name: true } } } },
        scholarship: { select: { title: true } },
      },
      orderBy: { createdAt: "asc" },
    }),
  ]);
  return { becas, activities, solicitudes };
}

export default async function Becas() {
  await requirePermission("scholarships.manage");
  const { becas, activities, solicitudes } = await load();
  const today = arDay(new Date());
  const abiertas = solicitudes.filter((a) => a.status === "PENDIENTE" || a.status === "EN_EVALUACION");
  const cerradas = solicitudes.filter((a) => a.status !== "PENDIENTE" && a.status !== "EN_EVALUACION");
  const otorgadas = solicitudes.filter((a) => a.status === "OTORGADA");

  return (
    <div className="space-y-5">
      <div>
        <h1 className="h1">Becas</h1>
        <p className="text-sm text-muted mt-1">
          La comisión publica la política y el período; el socio se postula desde su portal y acá se resuelve.
          Los datos de cada solicitud son sensibles: los ve sólo quien tiene este permiso.
        </p>
      </div>

      {abiertas.length > 0 && (
        <section className="card border-accent space-y-3">
          <h2 className="h2">Solicitudes para resolver ({abiertas.length})</h2>
          <ul className="divide-y divide-border">
            {abiertas.map((a) => (
              <li key={a.id} className="py-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className={`badge ${APPLICATION_STATUS[a.status].cls}`}>{APPLICATION_STATUS[a.status].label}</span>
                  <Link href={`/admin/socios/${a.member.id}`} className="link font-medium">{a.member.lastName}, {a.member.firstName}</Link>
                  <span className="text-xs text-muted">nº {a.member.number}{a.member.birthDate ? ` · ${age(a.member.birthDate)} años` : ""} · {a.member.category}</span>
                  <span className="text-xs text-muted flex-1">{a.scholarship.title}{a.group ? ` · ${a.group.activity.name} · ${a.group.name}` : ""}</span>
                  <span className="text-xs text-muted">{displayDay(a.createdAt)}</span>
                </div>
                <p className="text-sm whitespace-pre-line">{a.reason}</p>
                {a.situation && <p className="text-sm text-muted whitespace-pre-line">{a.situation}</p>}
                <div className="flex flex-wrap items-end gap-3 pt-1">
                  <ActionForm action={decideApplication.bind(null, a.id, "OTORGADA")} submit="Otorgar" className="flex items-end gap-2">
                    <Field label="% que se otorga"><input className="input w-24" type="number" name="percent" min={1} max={100} defaultValue={a.percent ?? 50} /></Field>
                    <Field label="Resolución (opcional)"><input className="input w-56" name="notes" defaultValue={a.notes ?? ""} maxLength={1500} /></Field>
                  </ActionForm>
                  {a.status === "PENDIENTE" && <ActionForm action={decideApplication.bind(null, a.id, "EN_EVALUACION")} submit="Pasar a evaluación" submitClass="btn btn-ghost btn-sm" />}
                  <ActionForm action={decideApplication.bind(null, a.id, "RECHAZADA")} submit="No otorgar" submitClass="btn btn-danger btn-sm" confirm={`¿Rechazar la solicitud de ${a.member.firstName}?`} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="h2">Convocatorias</h2>
        {becas.length === 0 && <p className="card text-sm text-muted">Todavía no hay ninguna convocatoria. Creá una para que los socios puedan postularse.</p>}
        {becas.map((b) => {
          const w = scholarshipState(b, today);
          return (
            <details key={b.id} className="card py-3">
              <summary className="cursor-pointer flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium flex-1 min-w-44">{b.title}</span>
                {b.season && <span className="text-xs text-muted">{b.season}</span>}
                <span className={`badge ${w.open ? "badge-ok" : "badge"}`}>{w.open ? "Abierta" : w.state === "PROXIMA" ? "Próxima" : b.published ? "Cerrada" : "Borrador"}</span>
                <span className="text-xs text-muted">{b._count.applications} {b._count.applications === 1 ? "solicitud" : "solicitudes"}</span>
              </summary>
              <p className="text-xs text-muted mt-2">
                {w.label}
                {b.slots ? ` · ${b.applications.length} otorgadas de ${b.slots}` : ` · ${b.applications.length} otorgadas`}
              </p>
              <Fields b={b} activities={activities} />
              <ActionForm action={deleteScholarship.bind(null, b.id)} submit="Eliminar convocatoria" submitClass="btn btn-danger btn-sm" confirm={`¿Eliminar "${b.title}"?`} className="mt-3" />
            </details>
          );
        })}
        <details className="card">
          <summary className="cursor-pointer font-medium text-brand">+ Nueva convocatoria</summary>
          <Fields activities={activities} />
        </details>
      </section>

      {cerradas.length > 0 && (
        <details className="card">
          <summary className="cursor-pointer font-medium text-brand">
            Resueltas ({cerradas.length}){otorgadas.length > 0 ? ` · ${otorgadas.length} otorgadas` : ""}
          </summary>
          <ul className="divide-y divide-border mt-3 text-sm">
            {cerradas.map((a) => (
              <li key={a.id} className="py-2 flex flex-wrap items-center gap-2">
                <span className={`badge ${APPLICATION_STATUS[a.status].cls}`}>{APPLICATION_STATUS[a.status].label}{a.percent ? ` ${a.percent}%` : ""}</span>
                <span className="flex-1 min-w-40">{a.member.lastName}, {a.member.firstName}</span>
                <span className="text-xs text-muted">{a.scholarship.title}</span>
                {a.notes && <span className="text-xs text-muted">{a.notes}</span>}
                <span className="text-xs text-muted">{a.decidedAt ? displayDay(a.decidedAt) : ""}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
