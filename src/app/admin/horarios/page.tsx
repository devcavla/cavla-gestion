import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds, hasPerm } from "@/lib/session";
import { DAYS } from "@/lib/dates";

export default async function Schedules({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
  const u = await requirePermission("schedules.read");
  const { area } = await searchParams;
  const scope = scopedActivityIds(u);
  const activities = await db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" } });
  const current = activities.find((a) => a.slug === area);
  const ids = current ? [current.id] : activities.map((a) => a.id);
  const groups = await db.activityGroup.findMany({
    where: { activityId: { in: ids }, active: true },
    include: { activity: true, slots: { include: { staff: true } }, _count: { select: { enrollments: true } } },
    orderBy: { name: "asc" },
  });
  const slots = groups.flatMap((g) => g.slots.map((s) => ({ ...s, g })));
  const week = [1, 2, 3, 4, 5, 6, 0];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="h1">Grupos y horarios</h1>
        <Link href="/admin/asistencia" className="btn btn-accent">Tomar asistencia</Link>
        {hasPerm(u, "schedules.manage") && <Link href="/admin/horarios/nuevo" className="btn">Nuevo grupo</Link>}
      </div>
      <div className="flex gap-2 flex-wrap">
        <Link href="/admin/horarios" className={`badge ${!current ? "badge-accent" : ""}`}>Todas</Link>
        {activities.map((a) => <Link key={a.id} href={`?area=${a.slug}`} className={`badge ${current?.id === a.id ? "badge-accent" : ""}`}>{a.name}</Link>)}
      </div>

      <div className="card overflow-x-auto p-3">
        <div className="grid grid-cols-7 gap-2 min-w-[900px]">
          {week.map((d) => (
            <div key={d}>
              <div className="text-xs font-semibold text-muted uppercase mb-2 text-center">{DAYS[d]}</div>
              <div className="space-y-2">
                {slots.filter((s) => s.dayOfWeek === d).sort((a, b) => a.startTime.localeCompare(b.startTime)).map((s) => (
                  <Link key={s.id} href={s.g.activity.tracksAttendance ? `/admin/horarios/${s.g.id}/asistencia` : `/admin/horarios/${s.g.id}`} className="block rounded-lg p-2 text-xs hover:brightness-95" style={{ background: `${s.g.activity.color}1a`, borderLeft: `3px solid ${s.g.activity.color}` }}>
                    <div className="font-semibold">{s.startTime}–{s.endTime}</div>
                    <div>{s.g.name}</div>
                    <div className="text-muted">{s.location}{s.staff ? ` · ${s.staff.firstName} ${s.staff.lastName[0]}.` : ""}</div>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card p-0 overflow-x-auto">
        <table className="table">
          <thead><tr><th>Grupo</th><th>Área</th><th>Nivel</th><th>Edades</th><th>Inscriptos</th><th>Temporada</th><th></th></tr></thead>
          <tbody>
            {groups.map((g) => (
              <tr key={g.id}>
                <td><Link className="link" href={`/admin/horarios/${g.id}`}>{g.name}</Link> {g.membersOnly && <span className="badge">Sólo socios</span>}</td>
                <td>{g.activity.name}</td>
                <td>{g.level ?? "—"}</td>
                <td>{g.ageMin || g.ageMax ? `${g.ageMin ?? "?"}–${g.ageMax ?? "?"}` : "—"}</td>
                <td>{g._count.enrollments}{g.capacity ? ` / ${g.capacity}` : ""}</td>
                <td>{g.season ?? "—"}</td>
                <td className="whitespace-nowrap">
                  {g.activity.tracksAttendance && <Link href={`/admin/horarios/${g.id}/asistencia`} className="btn btn-ghost btn-sm">Asistencia</Link>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
