import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds, hasPerm } from "@/lib/session";
import { GroupForm } from "../group-form";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { addSlot, removeSlot, enroll, unenroll, saveFee, deleteFee } from "@/server/schedules";
import { decideEnrollment } from "@/server/enrollments";
import { DAYS, money, displayDay, age } from "@/lib/dates";

export default async function GroupDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requirePermission("schedules.read");
  const scope = scopedActivityIds(u);
  const g = await db.activityGroup.findUnique({
    where: { id: (await params).id },
    include: {
      activity: true,
      slots: { include: { staff: true }, orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] },
      fees: { orderBy: [{ period: "asc" }, { label: "asc" }] },
      enrollments: { include: { member: true }, orderBy: { member: { lastName: "asc" } } },
    },
  });
  if (!g || (scope && !scope.includes(g.activityId))) notFound();
  const canEdit = hasPerm(u, "schedules.manage");
  const pedidos = g.enrollments.filter((e) => e.status === "PENDIENTE");
  const inscriptos = g.enrollments.filter((e) => e.status === "CONFIRMADA");
  const activities = await db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" } });
  const staff = await db.staff.findMany({ where: { active: true, activities: { some: { activityId: g.activityId } } }, orderBy: { lastName: "asc" } });

  return (
    <div className="space-y-6">
      <Link href="/admin/horarios" className="link text-sm">← Grupos y horarios</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1 flex-1">{g.activity.name} · {g.name}</h1>
        {g.activity.tracksAttendance && <Link href={`/admin/horarios/${g.id}/asistencia`} className="btn btn-accent">Tomar asistencia</Link>}
      </div>
      {(g.description || g.startDate || g.enrollmentUrl) && (
        <div className="card text-sm space-y-1">
          {g.description && <p>{g.description}</p>}
          {(g.startDate || g.endDate) && <p className="text-muted">Período: {g.startDate ? displayDay(g.startDate) : "—"} a {g.endDate ? displayDay(g.endDate) : "—"}</p>}
          {g.enrollmentUrl && <a className="link" href={g.enrollmentUrl} target="_blank" rel="noopener noreferrer">Formulario de inscripción ↗</a>}
          {!g.active && <p className="badge badge-danger">Inactivo / cupo completo</p>}
        </div>
      )}

      {pedidos.length > 0 && (
        <div className="card border-accent space-y-3">
          <h2 className="h2">Pedidos de inscripción desde el portal ({pedidos.length})</h2>
          <ul className="divide-y divide-border text-sm">
            {pedidos.map((e) => (
              <li key={e.id} className="py-2 flex flex-wrap items-center gap-2">
                <Link href={`/admin/socios/${e.memberId}`} className="link flex-1 min-w-40">{e.member.lastName}, {e.member.firstName}</Link>
                {e.member.birthDate && <span className="text-xs text-muted">{age(e.member.birthDate)} años</span>}
                <span className="text-xs text-muted">nº {e.member.number}</span>
                {e.note && <span className="text-xs text-muted italic">&ldquo;{e.note}&rdquo;</span>}
                <span className="text-xs text-muted">pedido el {displayDay(e.createdAt)}</span>
                {canEdit && (
                  <>
                    <ActionForm action={decideEnrollment.bind(null, e.id, true)} submit="Confirmar" submitClass="btn btn-sm" />
                    <ActionForm action={decideEnrollment.bind(null, e.id, false)} submit="Rechazar" submitClass="btn btn-danger btn-sm" confirm={`¿Rechazar la inscripción de ${e.member.firstName}?`} />
                  </>
                )}
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted">Al confirmar entra en la lista y en la asistencia. Si la ficha vino del portal, revisá los datos del socio.</p>
        </div>
      )}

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
              <Field label="Lugar"><input className="input" name="location" placeholder="SUM, Cerro Bayo…" maxLength={200} /></Field>
              <Field label="Profesor" className="col-span-2">
                <select className="input" name="staffId"><option value="">—</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.lastName}, {s.firstName}</option>)}</select>
              </Field>
            </ActionForm>
          )}
        </div>

        <div className="card space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="h2 flex-1">Lista de alumnos ({inscriptos.length}{g.capacity ? ` / ${g.capacity}` : ""})</h2>
          </div>
          <ul className="divide-y divide-border text-sm">
            {inscriptos.map((e) => (
              <li key={e.id} className="py-2 flex flex-wrap items-center gap-2">
                <Link href={`/admin/socios/${e.memberId}`} className="link flex-1 min-w-40">{e.member.lastName}, {e.member.firstName}</Link>
                {e.member.birthDate && <span className="text-xs text-muted whitespace-nowrap">{age(e.member.birthDate)} años</span>}
                <span className="text-xs text-muted">nº {e.member.number}</span>
                {e.member.category === "No socio" && <span className="badge">No socio</span>}
                {e.member.status !== "ACTIVO" && <span className="badge badge-danger">{e.member.status}</span>}
                {canEdit && <ActionForm action={unenroll.bind(null, e.id)} submit="×" submitClass="btn btn-danger btn-sm" confirm={`¿Sacar a ${e.member.firstName} ${e.member.lastName} de la lista?`} />}
              </li>
            ))}
            {inscriptos.length === 0 && <li className="py-2 text-muted">Todavía no hay alumnos en la lista.</li>}
          </ul>
          {canEdit && (
            <>
              <ActionForm action={enroll.bind(null, g.id)} submit="Inscribir" resetOnOk className="flex gap-2 items-end border-t border-border pt-3">
                <Field label="Nº de socio o DNI"><input className="input w-44" name="q" required inputMode="numeric" maxLength={200} /></Field>
              </ActionForm>
              <p className="text-xs text-muted">
                ¿La tenés en una planilla? <Link href="/admin/socios/masivo" className="link">Cargá la lista completa de una vez</Link>: crea las fichas que falten y los inscribe acá.
              </p>
            </>
          )}
        </div>
      </div>
      <div className="card space-y-3">
        <h2 className="h2">Cuotas / aranceles</h2>
        {g.fees.length === 0 && <p className="text-sm text-muted">Sin cuotas cargadas.</p>}
        <div className="grid md:grid-cols-2 gap-3">
          {g.fees.map((f) => (
            <div key={f.id} className="flex items-end gap-2">
              <ActionForm action={saveFee.bind(null, g.id, f.id)} submit={canEdit ? "✓" : null} submitClass="btn btn-ghost btn-sm" className="flex-1 grid grid-cols-2 gap-2">
                <input className="input" name="label" defaultValue={f.label} required disabled={!canEdit} maxLength={200} />
                <input className="input" type="number" step="0.01" name="amount" defaultValue={String(f.amount)} required disabled={!canEdit} />
                <input className="input" name="period" defaultValue={f.period ?? ""} placeholder="AAAA-MM" disabled={!canEdit} maxLength={200} />
                <input className="input" name="notes" defaultValue={f.notes ?? ""} placeholder="Notas" disabled={!canEdit} maxLength={1500} />
              </ActionForm>
              {canEdit && <ActionForm action={deleteFee.bind(null, f.id)} submit="×" submitClass="btn btn-danger btn-sm" confirm={`¿Eliminar "${f.label}"?`} />}
            </div>
          ))}
        </div>
        {canEdit && (
          <ActionForm action={saveFee.bind(null, g.id, null)} submit="Agregar cuota" resetOnOk className="grid sm:grid-cols-4 gap-2 border-t border-border pt-3">
            <Field label="Nombre"><input className="input" name="label" required placeholder="Enero 2027" maxLength={200} /></Field>
            <Field label="Monto socio"><input className="input" type="number" step="0.01" name="amount" required /></Field>
            <Field label="Monto no socio"><input className="input" type="number" step="0.01" name="amountNonMember" /></Field>
            <Field label="Período"><input className="input" name="period" placeholder="2027-01" maxLength={200} /></Field>
          </ActionForm>
        )}
        {g.fees.length > 0 && <p className="text-xs text-muted">Total del período: {money(g.fees.reduce((t, f) => t + Number(f.amount), 0))}</p>}
      </div>

      <details className="card">
        <summary className="cursor-pointer font-medium text-brand">Configuración del grupo (nivel, edades, cupo, período)</summary>
        <div className="mt-4"><GroupForm g={g} activities={activities} readOnly={!canEdit} /></div>
      </details>
    </div>
  );
}
