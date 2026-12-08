import { db } from "@/lib/db";
import { hasPerm, type CurrentUser } from "@/lib/session";
import { ActionForm } from "./action-form";
import { saveAttendance } from "@/server/attendance";
import { arDay } from "@/lib/booking/rules";
import { DAYS, age } from "@/lib/dates";

// Clases literales completas: Tailwind sólo genera las que encuentra escritas en el código
const OPTS = [["PRESENTE", "P", "peer-checked:bg-ok"], ["TARDE", "T", "peer-checked:bg-accent"], ["AUSENTE", "A", "peer-checked:bg-danger"], ["JUSTIFICADO", "J", "peer-checked:bg-muted"]] as const;

/** Planilla de asistencia de un grupo: la usan el backoffice y la sección del profesor. */
export async function AttendanceSheet({ groupId, date, u }: { groupId: string; date: Date; u: CurrentUser }) {
  const g = await db.activityGroup.findUniqueOrThrow({
    where: { id: groupId },
    include: {
      activity: true,
      slots: true,
      enrollments: { where: { status: "CONFIRMADA" }, include: { member: true }, orderBy: { member: { lastName: "asc" } } },
    },
  });
  const dateStr = date.toISOString().slice(0, 10);
  const sessions = await db.classSession.findMany({ where: { groupId: g.id }, include: { attendance: true }, orderBy: { date: "desc" }, take: 12 });
  const current = sessions.find((s) => s.date.getTime() === date.getTime());
  const statusOf = (memberId: string) => current?.attendance.find((a) => a.memberId === memberId)?.status ?? "PRESENTE";
  const canTake = hasPerm(u, "attendance.take") && g.activity.tracksAttendance;
  const hasClass = g.slots.some((s) => s.dayOfWeek === date.getUTCDay());
  const hist = [...sessions].reverse();

  return (
    <div className="space-y-5">
      {!g.activity.tracksAttendance && <p className="card text-sm">Esta área no lleva asistencia (se activa en Áreas).</p>}

      {/* El selector de fecha va fuera del formulario de asistencia: un <form> no puede contener otro */}
      <form className="card flex flex-wrap items-center gap-3">
        <label className="text-xs text-muted">Fecha de la clase
          <input className="input w-auto" type="date" name="fecha" defaultValue={dateStr} max={arDay(new Date()).toISOString().slice(0, 10)} />
        </label>
        <button className="btn btn-ghost btn-sm">Cambiar fecha</button>
        <span className="text-sm text-muted">{DAYS[date.getUTCDay()]}{hasClass ? "" : " · no hay clase programada este día"}{current ? " · ya tomada, podés corregirla" : ""}</span>
      </form>

      {canTake && (
        <ActionForm action={saveAttendance.bind(null, g.id)} submit="Guardar asistencia" className="card space-y-3">
          <input type="hidden" name="date" value={dateStr} />
          <ul className="divide-y divide-border">
            {g.enrollments.map((e) => (
              <li key={e.id} className="py-2 flex items-center gap-3">
                <span className="flex-1 text-sm">
                  {e.member.lastName}, {e.member.firstName}
                  {e.member.birthDate && <span className="text-xs text-muted"> · {age(e.member.birthDate)} años</span>}
                </span>
                <div className="flex gap-1">
                  {OPTS.map(([v, l, c]) => (
                    <label key={v} className="cursor-pointer" title={v}>
                      <input type="radio" name={`st_${e.memberId}`} value={v} defaultChecked={statusOf(e.memberId) === v} className="peer sr-only" />
                      <span className={`grid place-items-center w-10 h-10 rounded-lg border border-border text-sm font-bold text-muted peer-checked:text-white peer-checked:border-transparent ${c}`}>{l}</span>
                    </label>
                  ))}
                </div>
              </li>
            ))}
            {g.enrollments.length === 0 && <li className="text-sm text-muted py-2">No hay alumnos inscriptos en este grupo.</li>}
          </ul>
          <input className="input" name="notes" placeholder="Notas de la clase (opcional)" defaultValue={current?.notes ?? ""} maxLength={1500} />
          <p className="text-xs text-muted">P = presente · T = tarde · A = ausente · J = justificado</p>
        </ActionForm>
      )}

      {hist.length > 0 && (
        <div className="card p-0 overflow-x-auto">
          <h2 className="h2 p-4 pb-0">Historial (últimas {hist.length} clases)</h2>
          <table className="table text-xs">
            <thead><tr><th>Alumno</th>{hist.map((s) => <th key={s.id} className="text-center"><a className="link" href={`?fecha=${s.date.toISOString().slice(0, 10)}`}>{s.date.toISOString().slice(8, 10)}/{s.date.toISOString().slice(5, 7)}</a></th>)}<th>%</th></tr></thead>
            <tbody>
              {g.enrollments.map((e) => {
                const marks = hist.map((s) => s.attendance.find((a) => a.memberId === e.memberId)?.status);
                const taken = marks.filter(Boolean).length;
                const ok = marks.filter((x) => x === "PRESENTE" || x === "TARDE").length;
                const pct = taken ? Math.round((ok / taken) * 100) : null;
                return (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap">{e.member.lastName}, {e.member.firstName}</td>
                    {marks.map((x, i) => <td key={i} className={`text-center font-bold ${x === "PRESENTE" ? "text-ok" : x === "AUSENTE" ? "text-danger" : x ? "text-accent" : "text-muted"}`}>{x ? x[0] : "·"}</td>)}
                    <td className={pct !== null && pct < 60 ? "text-danger font-semibold" : ""}>{pct ?? "—"}{pct !== null ? "%" : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
