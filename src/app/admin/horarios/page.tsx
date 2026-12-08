import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds, hasPerm } from "@/lib/session";
import { DAYS } from "@/lib/dates";

/** "4 a 5 años", "desde los 10", "hasta los 16" */
function edades(min: number | null, max: number | null) {
  if (min != null && max != null) return `${min} a ${max} años`;
  if (min != null) return `desde los ${min}`;
  if (max != null) return `hasta los ${max}`;
  return "—";
}

/** Resumen compacto de los horarios semanales del grupo */
function horarios(slots: { dayOfWeek: number; startTime: string; endTime: string }[]) {
  if (slots.length === 0) return "—";
  const orden = [...slots].sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
  const franjas = new Set(orden.map((s) => `${s.startTime}–${s.endTime}`));
  const dias = [...new Set(orden.map((s) => DAYS[s.dayOfWeek].slice(0, 3)))].join(", ");
  if (franjas.size === 1) return `${dias} · ${[...franjas][0]}`;
  return orden.map((s) => `${DAYS[s.dayOfWeek].slice(0, 3)} ${s.startTime}`).join(" · ");
}

export default async function Schedules({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
  const u = await requirePermission("schedules.read");
  const { area } = await searchParams;
  const scope = scopedActivityIds(u);
  const activities = await db.activity.findMany({ where: { active: true, ...(scope ? { id: { in: scope } } : {}) }, orderBy: { name: "asc" } });
  const current = activities.find((a) => a.slug === area);
  const ids = current ? [current.id] : activities.map((a) => a.id);
  const groups = await db.activityGroup.findMany({
    where: { activityId: { in: ids }, active: true },
    include: {
      activity: true,
      slots: { include: { staff: true } },
      enrollments: { where: { status: "PENDIENTE" }, select: { id: true } },
      _count: { select: { enrollments: { where: { status: "CONFIRMADA" } } } },
    },
    orderBy: { name: "asc" },
  });
  const slots = groups.flatMap((g) => g.slots.map((s) => ({ ...s, g })));
  const week = [1, 2, 3, 4, 5, 6, 0];

  // Una sección por área, en el orden del listado de áreas
  const porArea = activities
    .map((a) => ({ a, gs: groups.filter((g) => g.activityId === a.id) }))
    .filter((x) => x.gs.length > 0);

  return (
    <div className="space-y-4">
      {/* Título a la izquierda y las acciones juntas a la derecha, en orden de uso */}
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="h1 flex-1">Grupos y horarios</h1>
        <Link href="/admin/asistencia" className="btn">Tomar asistencia</Link>
        {hasPerm(u, "schedules.manage") && <Link href="/admin/horarios/nuevo" className="btn btn-ghost">Nuevo grupo</Link>}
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

      {porArea.length === 0 && <p className="card text-sm text-muted">No hay grupos cargados en esta área.</p>}

      {porArea.map(({ a, gs }) => {
        const inscriptos = gs.reduce((t, g) => t + g._count.enrollments, 0);
        const pendientes = gs.reduce((t, g) => t + g.enrollments.length, 0);
        return (
          <section key={a.id} className="card p-0 overflow-hidden" style={{ borderTop: `3px solid ${a.color}` }}>
            <header className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-border">
              <h2 className="h2" style={{ color: a.color }}>{a.name}</h2>
              <span className="text-xs text-muted flex-1">
                {gs.length} {gs.length === 1 ? "grupo" : "grupos"} · {inscriptos} {inscriptos === 1 ? "inscripto" : "inscriptos"}
                {pendientes > 0 ? ` · ${pendientes} por confirmar` : ""}
              </span>
              <Link href={`/admin/actividades/${a.id}`} className="btn btn-ghost btn-sm">Tablero del área</Link>
            </header>
            <div className="overflow-x-auto">
              <table className="table">
                <thead>
                  <tr><th>Grupo</th><th>Nivel</th><th>Edades</th><th>Horarios</th><th>Inscriptos</th><th /></tr>
                </thead>
                <tbody>
                  {gs.map((g) => (
                    <tr key={g.id}>
                      <td>
                        <Link className="link font-medium" href={`/admin/horarios/${g.id}`}>{g.name}</Link>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          {g.season && <span className="text-xs text-muted">{g.season}</span>}
                          {g.membersOnly && <span className="badge">Sólo socios</span>}
                          {g.selfEnroll && <span className="badge badge-ok">Portal abierto</span>}
                          {g.enrollments.length > 0 && <span className="badge badge-accent">{g.enrollments.length} por confirmar</span>}
                        </div>
                      </td>
                      <td className="text-muted">{g.level ?? "—"}</td>
                      <td className="whitespace-nowrap text-muted">{edades(g.ageMin, g.ageMax)}</td>
                      <td className="text-xs text-muted">{horarios(g.slots)}</td>
                      <td className="whitespace-nowrap">
                        <span className={g._count.enrollments === 0 ? "text-muted" : "font-medium"}>{g._count.enrollments}</span>
                        {g.capacity ? <span className="text-muted"> / {g.capacity}</span> : ""}
                      </td>
                      <td className="whitespace-nowrap">
                        {g.activity.tracksAttendance && <Link href={`/admin/horarios/${g.id}/asistencia`} className="btn btn-ghost btn-sm">Asistencia</Link>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
