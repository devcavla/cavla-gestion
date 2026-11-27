import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds, hasPerm } from "@/lib/session";
import { GroupForm } from "../group-form";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { addSlot, removeSlot, enroll, unenroll } from "@/server/schedules";
import { DAYS } from "@/lib/dates";

export default async function GroupDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requirePermission("schedules.read");
  const scope = scopedActivityIds(u);
  const g = await db.activityGroup.findUnique({
    where: { id: (await params).id },
    include: {
      activity: true,
      slots: { include: { staff: true }, orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] },
      enrollments: { include: { member: true }, orderBy: { member: { lastName: "asc" } } },
    },
  });
  if (!g || (scope && !scope.includes(g.activityId))) notFound();
  const canEdit = hasPerm(u, "schedules.manage");
  const activities = await db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" } });
  const staff = await db.staff.findMany({ where: { active: true, activities: { some: { activityId: g.activityId } } }, orderBy: { lastName: "asc" } });

  return (
    <div className="space-y-6">
      <Link href="/admin/horarios" className="link text-sm">← Grupos y horarios</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1 flex-1">{g.activity.name} · {g.name}</h1>
        {g.activity.tracksAttendance && <Link href={`/admin/horarios/${g.id}/asistencia`} className="btn btn-accent">Tomar asistencia</Link>}
      </div>
      <GroupForm g={g} activities={activities} readOnly={!canEdit} />

      <div className="grid lg:grid-cols-2 gap-4">
        <div className="card space-y-3">
          <h2 className="h2">Horarios semanales</h2>
          <ul className="divide-y divide-border text-sm">
            {g.slots.map((s) => (
              <li key={s.id} className="py-2 flex items-center gap-3">
                <span className="w-24 font-medium">{DAYS[s.dayOfWeek]}</span>
                <span>{s.startTime}–{s.endTime}</span>
                <span className="text-muted flex-1">{s.location} {s.staff && `· ${s.staff.firstName} ${s.staff.lastName}`}</span>
                {canEdit && <ActionForm action={removeSlot.bind(null, s.id)} submit="×" submitClass="btn btn-danger btn-sm" />}
              </li>
            ))}
          </ul>
          {canEdit && (
            <ActionForm action={addSlot.bind(null, g.id)} submit="Agregar horario" className="grid grid-cols-2 sm:grid-cols-3 gap-2 border-t border-border pt-3">
              <Field label="Día"><select className="input" name="dayOfWeek">{[1, 2, 3, 4, 5, 6, 0].map((d) => <option key={d} value={d}>{DAYS[d]}</option>)}</select></Field>
              <Field label="Desde"><input className="input" type="time" name="startTime" required /></Field>
              <Field label="Hasta"><input className="input" type="time" name="endTime" required /></Field>
              <Field label="Lugar"><input className="input" name="location" placeholder="SUM, Cerro Bayo…" /></Field>
              <Field label="Profesor" className="col-span-2">
                <select className="input" name="staffId"><option value="">—</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.lastName}, {s.firstName}</option>)}</select>
              </Field>
            </ActionForm>
          )}
        </div>

        <div className="card space-y-3">
          <h2 className="h2">Inscriptos ({g.enrollments.length}{g.capacity ? ` / ${g.capacity}` : ""})</h2>
          <ul className="divide-y divide-border text-sm">
            {g.enrollments.map((e) => (
              <li key={e.id} className="py-2 flex items-center gap-3">
                <span className="flex-1">#{e.member.number} {e.member.lastName}, {e.member.firstName}</span>
                {canEdit && <ActionForm action={unenroll.bind(null, e.id)} submit="×" submitClass="btn btn-danger btn-sm" />}
              </li>
            ))}
          </ul>
          {canEdit && (
            <ActionForm action={enroll.bind(null, g.id)} submit="Inscribir" resetOnOk className="flex gap-2 items-end border-t border-border pt-3">
              <Field label="Nº de socio"><input className="input w-32" type="number" name="number" required /></Field>
            </ActionForm>
          )}
        </div>
      </div>
    </div>
  );
}
