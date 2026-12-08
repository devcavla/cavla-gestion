import Link from "next/link";
import { db } from "@/lib/db";
import { requireStaffUser } from "@/lib/staff-session";
import { arDay } from "@/lib/booking/rules";
import { DAYS, displayDay } from "@/lib/dates";

/** Lo que el profesor necesita: sus clases de hoy y sus grupos, para tomar el presente. */
export default async function ProfesorHome() {
  const { staff } = await requireStaffUser();
  const today = arDay(new Date());
  const dow = today.getUTCDay();

  const grupos = await db.activityGroup.findMany({
    where: { active: true, slots: { some: { staffId: staff.id } } },
    include: {
      activity: true,
      slots: { where: { staffId: staff.id }, orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] },
      _count: { select: { enrollments: { where: { status: "CONFIRMADA" } } } },
    },
    orderBy: [{ activity: { name: "asc" } }, { name: "asc" }],
  });

  const tomadas = new Set(
    (await db.classSession.findMany({ where: { date: today, groupId: { in: grupos.map((g) => g.id) } }, select: { groupId: true } })).map((s) => s.groupId),
  );
  const hoy = grupos.flatMap((g) => g.slots.filter((s) => s.dayOfWeek === dow).map((s) => ({ g, s }))).sort((a, b) => a.s.startTime.localeCompare(b.s.startTime));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="h1">Hola, {staff.firstName}</h1>
        <p className="text-sm text-muted mt-1 capitalize">{DAYS[dow]} {displayDay(today)}</p>
      </div>

      <section className="space-y-2">
        <h2 className="h2">Clases de hoy</h2>
        {hoy.length === 0 ? (
          <p className="card text-sm text-muted">No tenés clases programadas para hoy. Igual podés tomar asistencia de cualquiera de tus grupos más abajo.</p>
        ) : (
          hoy.map(({ g, s }) => (
            <Link key={s.id} href={`/profesor/clase/${g.id}`} className="card flex flex-wrap items-center gap-3 hover:border-brand transition" style={{ borderLeft: `4px solid ${g.activity.color}` }}>
              <span className="font-semibold w-28">{s.startTime}–{s.endTime}</span>
              <span className="flex-1 min-w-40">
                <span className="font-medium block">{g.name}</span>
                <span className="text-xs text-muted">{g.activity.name}{s.location ? ` · ${s.location}` : ""} · {g._count.enrollments} {g._count.enrollments === 1 ? "alumno" : "alumnos"}</span>
              </span>
              {tomadas.has(g.id)
                ? <span className="badge badge-ok">Asistencia tomada</span>
                : <span className="btn btn-accent btn-sm">Tomar asistencia</span>}
            </Link>
          ))
        )}
      </section>

      <section className="space-y-2">
        <h2 className="h2">Mis grupos</h2>
        {grupos.length === 0 && <p className="card text-sm text-muted">Todavía no tenés grupos asignados. El club te asigna a los horarios desde el backoffice.</p>}
        {grupos.map((g) => (
          <div key={g.id} className="card flex flex-wrap items-center gap-3">
            <span className="flex-1 min-w-44">
              <span className="font-medium block">{g.name}</span>
              <span className="text-xs text-muted">
                {g.activity.name}
                {g.season ? ` · ${g.season}` : ""}
                {" · "}{g.slots.map((s) => `${DAYS[s.dayOfWeek].slice(0, 3)} ${s.startTime}`).join(" · ")}
              </span>
            </span>
            <span className="text-sm text-muted">{g._count.enrollments} {g._count.enrollments === 1 ? "alumno" : "alumnos"}</span>
            <Link href={`/profesor/clase/${g.id}`} className="btn btn-ghost btn-sm">Ver lista y asistencia</Link>
          </div>
        ))}
      </section>
    </div>
  );
}
