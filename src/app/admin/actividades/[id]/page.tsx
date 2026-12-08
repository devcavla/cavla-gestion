import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireStaffArea, scopedActivityIds, hasPerm } from "@/lib/session";
import { arDay } from "@/lib/booking/rules";
import { addDays, DAYS, money } from "@/lib/dates";
import { getPendingTasks } from "@/lib/pending";
import { PendingList } from "@/components/pending-list";
import { areaObjectives, areaTimeline, OBJECTIVE_STATUS } from "@/lib/objectives";
import { UPDATE_STATUS } from "@/lib/updates";
import { displayDay } from "@/lib/dates";
import { Files } from "@/components/files";

// Documentos propios del área: acuerdos modelo, reglamentos, protocolos, planillas
const DOC_CATEGORIES = ["Acuerdo / contrato", "Reglamento", "Protocolo", "Planilla", "Otro"];

const FACILITY_LINK: Record<string, (slug: string) => { href: string; label: string }[]> = {
  LODGING: (slug) => [{ href: `/admin/reservas?inst=${slug}`, label: "Ver reservas" }, { href: `/admin/reservas/nueva?r=${slug}`, label: "Nueva reserva" }],
  DAY_USE: () => [{ href: "/admin/reservas/barlovento", label: "Parcelas del día" }, { href: "/admin/reservas/mapa", label: "Mapa" }],
  RAMP: () => [{ href: "/admin/reservas/rampa", label: "Agenda de la rampa" }],
};

function Tile({ href, title, big, sub, show = true, warn }: { href: string; title: string; big: string | number; sub?: string; show?: boolean; warn?: string | null }) {
  return show ? (
      <Link href={href} className="card hover:border-brand transition block">
        <div className="text-sm text-muted">{title}</div>
        <div className="text-3xl font-semibold text-brand">{big}</div>
        {sub && <div className="text-xs text-muted mt-1">{sub}</div>}
        {warn && <div className="text-xs text-danger mt-1">⚠ {warn}</div>}
      </Link>
    ) : null;
}

/** Tablero del área: todo lo del área en un lugar, con accesos a cada sección */
export default async function AreaHub({ params }: { params: Promise<{ id: string }> }) {
  const u = await requireStaffArea();
  const a = await db.activity.findUnique({ where: { id: (await params).id } });
  const scope = scopedActivityIds(u);
  if (!a || (scope && !scope.includes(a.id))) notFound();
  const today = arDay(new Date());
  const dow = today.getUTCDay();

  const [staff, groups, items, facilities, sessions] = await Promise.all([
    db.staffActivity.findMany({ where: { activityId: a.id, staff: { active: true } }, select: { level: true, certificationExpiry: true, insuranceExpiry: true } }),
    db.activityGroup.findMany({ where: { activityId: a.id, active: true }, include: { slots: { include: { staff: true } }, _count: { select: { enrollments: { where: { status: "CONFIRMADA" } } } } } }),
    db.inventoryItem.findMany({ where: { activityId: a.id, active: true }, select: { quantity: true, minQuantity: true, unitValue: true } }),
    db.facility.findMany({ where: { activityId: a.id, active: true }, orderBy: { name: "asc" } }),
    db.classSession.findMany({ where: { group: { activityId: a.id }, date: { gte: addDays(today, -30) } }, include: { attendance: { select: { status: true } } } }),
  ]);
  const facStats = await Promise.all(facilities.map(async (f) => ({
    f,
    today: await db.booking.count({ where: { facilityId: f.id, checkIn: today, status: { in: ["CONFIRMED", "CHECKED_IN", "PENDING_PAYMENT", "REQUESTED"] } } }),
    upcoming: await db.booking.count({ where: { facilityId: f.id, checkIn: { gt: today }, status: { in: ["CONFIRMED", "PENDING_PAYMENT", "REQUESTED"] } } }),
    pending: await db.booking.count({ where: { facilityId: f.id, status: { in: ["REQUESTED"] } } }) + await db.payment.count({ where: { status: "PENDING", receiptFileId: { not: null }, booking: { facilityId: f.id } } }),
  })));

  const [objetivos, timeline] = await Promise.all([areaObjectives(a.id), areaTimeline(a.id, { limit: 30 })]);
  const areaTasks = (await getPendingTasks(u)).filter((t) => t.area?.id === a.id);
  const limit = addDays(today, 45);
  const expiring = staff.filter((s) => (s.certificationExpiry && s.certificationExpiry <= limit) || (s.insuranceExpiry && s.insuranceExpiry <= limit)).length;
  const byLevel = Object.entries(staff.reduce<Record<string, number>>((m, s) => { const k = s.level ?? "Sin nivel"; m[k] = (m[k] ?? 0) + 1; return m; }, {}));
  const todaySlots = groups.flatMap((g) => g.slots.filter((s) => s.dayOfWeek === dow).map((s) => ({ ...s, g }))).sort((x, y) => x.startTime.localeCompare(y.startTime));
  const marks = sessions.flatMap((s) => s.attendance);
  const attPct = marks.length ? Math.round((marks.filter((m) => m.status === "PRESENTE" || m.status === "TARDE").length / marks.length) * 100) : null;
  const low = items.filter((i) => i.minQuantity != null && i.quantity <= i.minQuantity).length;
  const value = items.reduce((t, i) => t + Number(i.unitValue ?? 0) * i.quantity, 0);
  const enrolled = groups.reduce((t, g) => t + g._count.enrollments, 0);



  return (
    <div className="space-y-6">
      <Link href="/admin/actividades" className="link text-sm">← Áreas</Link>
      <div className="card flex flex-wrap items-center gap-4" style={{ borderTop: `4px solid ${a.color}` }}>
        <div className="flex-1 min-w-60">
          <h1 className="h1">{a.name}</h1>
          {a.description && <p className="text-sm text-muted mt-1">{a.description}</p>}
        </div>
        {hasPerm(u, "activities.manage") && <Link href={`/admin/actividades/${a.id}/configurar`} className="btn btn-ghost">Configurar área</Link>}
      </div>

      {objetivos.length > 0 && (
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="h2 flex-1">Objetivos del área</h2>
          <Link href="/admin/objetivos" className="btn btn-ghost btn-sm">Plan del club</Link>
        </div>
        {(
          <ul className="space-y-2 text-sm">
            {objetivos.map((o) => (
              <li key={o.id} className="flex flex-wrap items-center gap-2">
                <span className="badge font-bold">{o.code}</span>
                <span className="flex-1 min-w-44 font-medium">{o.title}</span>
                {o.parent && <span className="text-xs text-muted">sirve a {o.parent.code} · {o.parent.title}</span>}
                <span className={`badge ${OBJECTIVE_STATUS[o.status].cls}`}>{OBJECTIVE_STATUS[o.status].label}</span>
                <span className="text-xs text-muted">{o._count.updates + o._count.events} {o._count.updates + o._count.events === 1 ? "acción" : "acciones"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      )}

      <PendingList tasks={areaTasks} showArea={false} title={`Pendientes de ${a.name}`} />

      {facStats.length > 0 && hasPerm(u, "bookings.read") && (
        <section className="space-y-3">
          <h2 className="h2">Reservas e instalaciones</h2>
          <div className="grid md:grid-cols-2 gap-4">
            {facStats.map(({ f, today: t, upcoming, pending }) => (
              <div key={f.id} className="card space-y-3">
                <div className="flex items-center gap-2"><span className="font-semibold flex-1">{f.name}</span>{pending > 0 && <span className="badge badge-accent">{pending} para atender</span>}</div>
                <div className="flex gap-6 text-sm">
                  <div><div className="text-2xl font-semibold text-brand">{t}</div><div className="text-xs text-muted">hoy</div></div>
                  <div><div className="text-2xl font-semibold text-brand">{upcoming}</div><div className="text-xs text-muted">próximas</div></div>
                  <div><div className="text-2xl font-semibold text-brand">{f.capacity}</div><div className="text-xs text-muted">{f.kind === "LODGING" ? "lugares" : f.kind === "RAMP" ? "rampa" : "capacidad"}</div></div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(FACILITY_LINK[f.kind]?.(f.slug) ?? []).map((l) => <Link key={l.href} href={l.href} className="btn btn-sm">{l.label}</Link>)}
                  {f.publicBooking && f.kind !== "DAY_USE" && <a href={f.kind === "RAMP" ? "/reservas/rampa" : `/reservas/${f.slug}`} target="_blank" className="btn btn-ghost btn-sm">Página pública ↗</a>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Tile show={hasPerm(u, "staff.read")} href={`/admin/profesores?area=${a.slug}`} title="Profesores / staff" big={staff.length} sub={byLevel.map(([k, n]) => `${n} ${k}`).join(" · ") || undefined} warn={expiring ? `${expiring} con vencimientos próximos` : null} />
        <Tile show={hasPerm(u, "schedules.read")} href={`/admin/horarios?area=${a.slug}`} title="Grupos" big={groups.length} sub={`${enrolled} inscriptos`} />
        <Tile show={hasPerm(u, "schedules.read") && a.tracksAttendance} href={`/admin/horarios?area=${a.slug}`} title="Asistencia (30 días)" big={attPct === null ? "—" : `${attPct}%`} sub={`${sessions.length} clases registradas`} />
        <Tile show={hasPerm(u, "inventory.read")} href={`/admin/inventario?area=${a.slug}`} title="Inventario" big={items.length} sub={value ? `valor ${money(value)}` : "ítems"} warn={low ? `${low} con stock bajo` : null} />
      </section>

      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="h2 flex-1">Línea de tiempo de {a.name}</h2>
          {hasPerm(u, "events.manage") && <Link href="/admin/novedades" className="btn btn-ghost btn-sm">Cargar un avance</Link>}
        </div>
        {timeline.length === 0 ? (
          <p className="text-sm text-muted">Todavía no hay avances cargados para esta área. Lo que se cargue en &ldquo;Lo que hacemos&rdquo; arma esta historia.</p>
        ) : (
          <ol className="relative ml-2 space-y-4 border-l-2 border-border pl-5">
            {timeline.map((t) => (
              <li key={t.id} className="relative">
                <span className={`absolute -left-[26px] top-1.5 h-3 w-3 rounded-full ring-2 ring-surface ${t.milestone ? "bg-accent" : "bg-brand/40"}`} />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-muted tabular-nums">{displayDay(t.happenedAt)}</span>
                  <span className="font-medium text-sm">{t.title}</span>
                  <span className={`badge ${UPDATE_STATUS[t.status].cls}`}>{UPDATE_STATUS[t.status].label}</span>
                  {t.milestone && <span className="badge badge-accent">Hito</span>}
                  {t.objective && <span className="badge" title={t.objective.title}>{t.objective.code}</span>}
                  {t.photos.length > 0 && <span className="text-xs text-muted">{t.photos.length} {t.photos.length === 1 ? "foto" : "fotos"}</span>}
                  {!t.published && <span className="badge badge-danger">Borrador</span>}
                </div>
                {t.summary && <p className="text-sm text-muted mt-0.5">{t.summary}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>

      {hasPerm(u, "schedules.read") && groups.length > 0 && (
        <section className="card p-0 overflow-x-auto">
          <h2 className="h2 p-4 pb-0">Grupos y listas de alumnos</h2>
          <table className="table">
            <thead><tr><th>Grupo</th><th>Nivel / temporada</th><th>Alumnos</th><th /></tr></thead>
            <tbody>
              {groups.map((g) => (
                <tr key={g.id}>
                  <td><Link href={`/admin/horarios/${g.id}`} className="link">{g.name}</Link></td>
                  <td className="text-muted">{[g.level, g.season].filter(Boolean).join(" · ") || "—"}</td>
                  <td className={g._count.enrollments === 0 ? "text-muted" : ""}>{g._count.enrollments}{g.capacity ? ` / ${g.capacity}` : ""}</td>
                  <td className="whitespace-nowrap flex gap-2">
                    <Link href={`/admin/horarios/${g.id}`} className="btn btn-ghost btn-sm">Ver lista</Link>
                    {a.tracksAttendance && hasPerm(u, "attendance.take") && g._count.enrollments > 0 && (
                      <Link href={`/admin/horarios/${g.id}/asistencia`} className="btn btn-sm">Asistencia</Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {hasPerm(u, "members.manage") && (
            <p className="text-xs text-muted px-4 pb-4">
              Las listas se cargan desde cada grupo, o todas juntas en <Link href="/admin/socios/masivo" className="link">Socios → Alta masiva</Link>.
            </p>
          )}
        </section>
      )}

      {hasPerm(u, "schedules.read") && (
        <Files entity="Activity" entityId={a.id} canWrite={hasPerm(u, "activities.files") && hasPerm(u, "files.upload")} categories={DOC_CATEGORIES} />
      )}

      {hasPerm(u, "schedules.read") && groups.length > 0 && (
        <section className="card space-y-2">
          <h2 className="h2">Hoy · {DAYS[dow]}</h2>
          {todaySlots.length === 0 ? <p className="text-sm text-muted">No hay clases programadas hoy.</p> : (
            <ul className="divide-y divide-border text-sm">
              {todaySlots.map((s) => (
                <li key={s.id} className="py-2 flex flex-wrap items-center gap-3">
                  <span className="font-semibold w-28">{s.startTime}–{s.endTime}</span>
                  <Link href={`/admin/horarios/${s.g.id}`} className="link flex-1">{s.g.name}</Link>
                  <span className="text-muted">{s.location}{s.staff ? ` · ${s.staff.firstName} ${s.staff.lastName}` : ""}</span>
                  {a.tracksAttendance && hasPerm(u, "attendance.take") && <Link href={`/admin/horarios/${s.g.id}/asistencia`} className="btn btn-accent btn-sm">Tomar asistencia</Link>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
