import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds, hasPerm } from "@/lib/session";
import { canAccessStaff } from "@/lib/scope";
import { StaffForm } from "../staff-form";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { Files } from "@/components/files";
import { saveStaffActivity, removeStaffActivity } from "@/server/staff";
import { DAYS, displayDay, fmtDay, money } from "@/lib/dates";

export default async function StaffDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requirePermission("staff.read");
  const { id } = await params;
  if (!(await canAccessStaff(u, id))) notFound();
  const scope = scopedActivityIds(u);
  const s = await db.staff.findUnique({
    where: { id },
    include: {
      activities: { include: { activity: true }, orderBy: { activity: { name: "asc" } } },
      slots: { include: { group: { include: { activity: true } } }, orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] },
    },
  });
  if (!s) notFound();
  const canEdit = hasPerm(u, "staff.manage");
  const assigned = new Set(s.activities.map((a) => a.activityId));
  const available = await db.activity.findMany({
    where: { active: true, id: { notIn: [...assigned] }, ...(scope ? { id: { in: scope, notIn: [...assigned] } } : {}) },
    orderBy: { name: "asc" },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link href="/admin/profesores" className="link text-sm">← Profesores</Link>
      </div>
      <h1 className="h1">{s.firstName} {s.lastName}</h1>
      <StaffForm s={s} readOnly={!canEdit} />

      <section className="space-y-3">
        <h2 className="h2">Fichas por área</h2>
        {s.activities.length === 0 && <p className="text-sm text-muted">Todavía no está asignado a ningún área.</p>}
        <div className="grid lg:grid-cols-2 gap-4">
          {s.activities.map((sa) => {
            const editable = canEdit && (!scope || scope.includes(sa.activityId));
            return (
              <div key={sa.id} className="card" style={{ borderLeft: `4px solid ${sa.activity.color}` }}>
                <div className="flex items-center justify-between mb-3">
                  <span className="font-semibold">{sa.activity.name}</span>
                  {editable && <ActionForm action={removeStaffActivity.bind(null, sa.id)} submit="Quitar" submitClass="btn btn-danger btn-sm" confirm={`¿Quitar de ${sa.activity.name}?`} />}
                </div>
                {editable ? (
                  <StaffActivityFields staffId={s.id} activityId={sa.activityId} levels={sa.activity.staffLevels} sa={sa} />
                ) : (
                  <dl className="text-sm grid grid-cols-2 gap-1">
                    <dt className="text-muted">Rol</dt><dd>{sa.role}</dd>
                    <dt className="text-muted">Nivel</dt><dd>{sa.level ?? "—"}</dd>
                    <dt className="text-muted">Certificación</dt><dd>{sa.certification ?? "—"}</dd>
                    <dt className="text-muted">Vence cert.</dt><dd>{sa.certificationExpiry ? displayDay(sa.certificationExpiry) : "—"}</dd>
                    <dt className="text-muted">Vence seguro</dt><dd>{sa.insuranceExpiry ? displayDay(sa.insuranceExpiry) : "—"}</dd>
                    <dt className="text-muted">Valor hora</dt><dd>{sa.hourlyRate ? money(sa.hourlyRate) : "—"}</dd>
                  </dl>
                )}
              </div>
            );
          })}
        </div>
        {canEdit && available.length > 0 && (
          <details className="card">
            <summary className="cursor-pointer font-medium text-brand">+ Asignar a otra área</summary>
            <div className="mt-4">
              <StaffActivityFields staffId={s.id} activities={available.map((a) => ({ id: a.id, name: a.name, levels: a.staffLevels }))} />
            </div>
          </details>
        )}
      </section>

      <section className="card">
        <h2 className="h2 mb-3">Horarios asignados</h2>
        {s.slots.length === 0 ? <p className="text-sm text-muted">Sin horarios.</p> : (
          <table className="table">
            <thead><tr><th>Día</th><th>Horario</th><th>Grupo</th><th>Lugar</th></tr></thead>
            <tbody>
              {s.slots.map((sl) => (
                <tr key={sl.id}><td>{DAYS[sl.dayOfWeek]}</td><td>{sl.startTime}–{sl.endTime}</td><td>{sl.group.activity.name} · {sl.group.name}</td><td>{sl.location ?? "—"}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <Files entity="Staff" entityId={s.id} canWrite={canEdit && hasPerm(u, "files.upload")} categories={["Certificación", "Seguro / ART", "Apto médico", "DNI", "CV", "Contrato", "Otro"]} />
    </div>
  );
}

type SA = { role: string; level: string | null; certification: string | null; certificationExpiry: Date | null; insuranceExpiry: Date | null; hourlyRate: unknown; since: Date | null; notes: string | null };

function StaffActivityFields({ staffId, activityId, levels, sa, activities }: { staffId: string; activityId?: string; levels?: string[]; sa?: SA; activities?: { id: string; name: string; levels: string[] }[] }) {
  const allLevels = levels ?? [...new Set(activities?.flatMap((a) => a.levels) ?? [])];
  return (
    <ActionForm action={saveStaffActivity.bind(null, staffId)} className="grid sm:grid-cols-2 gap-3">
      {activities ? (
        <Field label="Área">
          <select className="input" name="activityId" required>
            {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
      ) : (
        <input type="hidden" name="activityId" value={activityId} />
      )}
      <Field label="Rol">
        <select className="input" name="role" defaultValue={sa?.role ?? "Profesor"}>
          {["Profesor", "Coordinador", "Ayudante", "Guía", "Instructor", "Guardavidas", "Encargado"].map((r) => <option key={r}>{r}</option>)}
        </select>
      </Field>
      <Field label="Nivel">
        {allLevels.length ? (
          <select className="input" name="level" defaultValue={sa?.level ?? ""}>
            <option value="">—</option>
            {allLevels.map((l) => <option key={l}>{l}</option>)}
          </select>
        ) : <input className="input" name="level" defaultValue={sa?.level ?? ""} maxLength={200} />}
      </Field>
      <Field label="Certificación (nº / entidad)"><input className="input" name="certification" defaultValue={sa?.certification ?? ""} maxLength={200} /></Field>
      <Field label="Vencimiento certificación"><input className="input" type="date" name="certificationExpiry" defaultValue={sa?.certificationExpiry ? fmtDay(sa.certificationExpiry) : ""} /></Field>
      <Field label="Vencimiento seguro"><input className="input" type="date" name="insuranceExpiry" defaultValue={sa?.insuranceExpiry ? fmtDay(sa.insuranceExpiry) : ""} /></Field>
      <Field label="Valor hora ($)"><input className="input" type="number" step="0.01" min="0" name="hourlyRate" defaultValue={sa?.hourlyRate ? String(sa.hourlyRate) : ""} /></Field>
      <Field label="En el club desde"><input className="input" type="date" name="since" defaultValue={sa?.since ? fmtDay(sa.since) : ""} /></Field>
      <Field label="Notas" className="sm:col-span-2"><input className="input" name="notes" defaultValue={sa?.notes ?? ""} maxLength={1500} /></Field>
    </ActionForm>
  );
}
