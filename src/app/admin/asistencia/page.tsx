import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds, hasPerm } from "@/lib/session";
import { classesOfDay } from "@/lib/attendance";
import { arDay } from "@/lib/booking/rules";
import { parseDay, addDays, DAYS, displayDay } from "@/lib/dates";

export default async function Asistencia({ searchParams }: { searchParams: Promise<{ fecha?: string }> }) {
  const u = await requirePermission("schedules.read");
  const today = arDay(new Date());
  let day = today;
  try { const f = (await searchParams).fecha; if (f) day = parseDay(f); } catch { /* hoy */ }
  const dayStr = day.toISOString().slice(0, 10);
  const classes = await classesOfDay(u, day);
  const canTake = hasPerm(u, "attendance.take");
  const isToday = day.getTime() === today.getTime();

  const scope = scopedActivityIds(u);
  const groups = await db.activityGroup.findMany({
    where: { active: true, activity: { active: true, tracksAttendance: true, ...(scope ? { id: { in: scope } } : {}) } },
    include: { activity: { select: { name: true, color: true } }, _count: { select: { enrollments: true, sessions: true } } },
    orderBy: [{ activity: { name: "asc" } }, { name: "asc" }],
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1 flex-1">Asistencia</h1>
        <Link href={`?fecha=${addDays(day, -1).toISOString().slice(0, 10)}`} className="btn btn-ghost btn-sm">← Día anterior</Link>
        <form className="flex gap-2"><input className="input w-auto" type="date" name="fecha" defaultValue={dayStr} max={today.toISOString().slice(0, 10)} /><button className="btn btn-ghost btn-sm">Ver</button></form>
        {!isToday && <Link href="/admin/asistencia" className="btn btn-ghost btn-sm">Hoy</Link>}
      </div>

      <h2 className="h2 capitalize">{isToday ? "Clases de hoy" : `Clases del ${DAYS[day.getUTCDay()]} ${displayDay(day)}`}</h2>

      {classes.length === 0 ? (
        <p className="card text-sm text-muted">No hay clases programadas para este día.</p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {classes.map((c) => (
            <div key={`${c.groupId}-${c.startTime}`} className="card space-y-2" style={{ borderLeft: `4px solid ${c.activity.color}` }}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-lg font-semibold">{c.startTime}–{c.endTime}</div>
                  <div className="font-medium">{c.group}</div>
                  <div className="text-xs text-muted">{c.activity.name}{c.location ? ` · ${c.location}` : ""}{c.staff ? ` · ${c.staff}` : ""}</div>
                </div>
                {c.taken
                  ? <span className="badge badge-ok whitespace-nowrap">✓ {c.present}/{c.enrolled}</span>
                  : <span className="badge badge-accent whitespace-nowrap">Pendiente</span>}
              </div>
              <div className="text-xs text-muted">{c.enrolled} {c.enrolled === 1 ? "inscripto" : "inscriptos"}</div>
              {canTake ? (
                <Link href={`/admin/horarios/${c.groupId}/asistencia?fecha=${dayStr}`} className={`btn w-full justify-center ${c.taken ? "btn-ghost" : "btn-accent"}`}>
                  {c.taken ? "Ver o corregir" : "Tomar asistencia"}
                </Link>
              ) : (
                <Link href={`/admin/horarios/${c.groupId}/asistencia?fecha=${dayStr}`} className="btn btn-ghost w-full justify-center">Ver</Link>
              )}
            </div>
          ))}
        </div>
      )}

      <section className="card p-0 overflow-x-auto">
        <h2 className="h2 p-4 pb-0">Todos los grupos</h2>
        <p className="text-xs text-muted px-4">Para tomar asistencia un día sin clase programada, o ver el historial.</p>
        <table className="table mt-2">
          <thead><tr><th>Grupo</th><th>Área</th><th>Inscriptos</th><th>Clases tomadas</th><th></th></tr></thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.id}>
                <td><Link className="link" href={`/admin/horarios/${g.id}`}>{g.name}</Link></td>
                <td><span className="badge" style={{ background: `${g.activity.color}1a`, color: g.activity.color }}>{g.activity.name}</span></td>
                <td>{g._count.enrollments}</td>
                <td>{g._count.sessions}</td>
                <td><Link href={`/admin/horarios/${g.id}/asistencia`} className="btn btn-ghost btn-sm">Asistencia →</Link></td>
              </tr>
            ))}
            {groups.length === 0 && <tr><td colSpan={5} className="text-muted">No hay grupos con asistencia.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
