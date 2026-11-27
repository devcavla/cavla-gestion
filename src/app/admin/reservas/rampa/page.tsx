import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission, hasPerm } from "@/lib/session";
import { assertActivityInScope } from "@/lib/scope";
import { rampPageData, OPERATIONS, VEHICLES } from "@/lib/booking/ramp";
import { RampForm } from "@/components/booking/ramp-form";
import { RampMap } from "@/components/booking/ramp-map";
import { ActionForm } from "@/components/action-form";
import { StatusBadge } from "@/components/booking/status-badge";
import { requestRamp, confirmRampSlot } from "@/server/bookings";
import { arDay } from "@/lib/booking/rules";
import { displayDay, money, parseDay } from "@/lib/dates";
import type { RampDetails } from "@/lib/booking/engine";
import { ReservasTabs } from "../tabs";

export default async function RampAgenda({ searchParams }: { searchParams: Promise<{ fecha?: string }> }) {
  const u = await requirePermission("bookings.read");
  const d = await rampPageData(60);
  if (!d) return <p className="card">Falta configurar la rampa (correr el seed).</p>;
  assertActivityInScope(u, d.facility.activityId);
  const manage = hasPerm(u, "bookings.manage");
  let day = arDay(new Date());
  try { const f = (await searchParams).fecha; if (f) day = parseDay(f); } catch { /* hoy */ }
  const dayStr = day.toISOString().slice(0, 10);
  const [dayBookings, requests] = await Promise.all([
    db.booking.findMany({ where: { facilityId: d.facility.id, checkIn: day, status: { notIn: ["EXPIRED", "CANCELLED"] } }, orderBy: { startTime: "asc" } }),
    db.booking.findMany({ where: { facilityId: d.facility.id, status: "REQUESTED" }, orderBy: [{ checkIn: "asc" }, { createdAt: "asc" }] }),
  ]);
  const unit = await db.unit.findFirst({ where: { facilityId: d.facility.id } });
  const det = (x: unknown) => x as RampDetails | null;
  // Solicitudes sin confirmar después del plazo (se calcula en el servidor, por request)
  const overdueBefore = new Date(new Date().getTime() - d.settings.confirmHours * 3600000);
  const freeFor = (date: string, own?: string | null) => d.slots.filter((s) => s.start === own || !(d.busy[date] ?? []).includes(s.start));

  return (
    <div className="space-y-5">
      <h1 className="h1">Rampa · Sede Náutica</h1>
      <ReservasTabs u={u} active="/admin/reservas/rampa" />

      <div className="card space-y-3">
        <h2 className="h2">Solicitudes a confirmar <span className="badge ml-1">{requests.length}</span></h2>
        <p className="text-xs text-muted">El reglamento dice que el club confirma fecha y hora dentro de las {d.settings.confirmHours} h. Confirmá el turno propuesto o asigná otro: pasa a <i>pendiente de pago</i> y el turno queda firme al pagar.</p>
        {requests.length === 0 && <p className="text-sm text-muted">No hay solicitudes pendientes.</p>}
        <div className="divide-y divide-border">
          {requests.map((b) => {
            const x = det(b.details);
            const date = b.checkIn.toISOString().slice(0, 10);
            const late = b.createdAt < overdueBefore;
            return (
              <div key={b.id} className="py-3 grid md:grid-cols-[2fr_3fr] gap-3 items-center">
                <div className="text-sm">
                  <Link className="link font-mono" href={`/admin/reservas/${b.id}`}>{b.code}</Link> · <b>{displayDay(b.checkIn)}</b>{b.startTime ? ` · propone ${b.startTime}` : " · sin horario"} {late && <span className="badge badge-danger">+{d.settings.confirmHours} h</span>}
                  <div className="text-muted">{b.contactName}{b.memberId ? " (socio)" : ""} · {x ? `${OPERATIONS[x.operation]} · ${x.boatName} (${x.length} m) · ${VEHICLES[x.vehicle]}` : ""}</div>
                </div>
                {manage && (
                  <ActionForm action={confirmRampSlot.bind(null, b.id)} submit="Confirmar turno" className="flex flex-wrap items-end gap-2">
                    <input className="input w-auto" type="date" name="date" defaultValue={date} />
                    <select className="input w-28" name="startTime" defaultValue={b.startTime ?? ""} required>
                      <option value="" disabled>Hora</option>
                      {freeFor(date, b.startTime).map((s) => <option key={s.start} value={s.start}>{s.start}</option>)}
                    </select>
                  </ActionForm>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <RampMap mapUrl={d.mapUrl} generalUrl={d.generalUrl} x={unit?.mapX ?? null} y={unit?.mapY ?? null} />

      <div className="card space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="h2 flex-1">Agenda del día</h2>
          <form className="flex gap-2"><input className="input w-auto" type="date" name="fecha" defaultValue={dayStr} /><button className="btn btn-ghost btn-sm">Ver</button></form>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {d.slots.map((s) => {
            const b = dayBookings.find((x) => x.startTime === s.start);
            const x = det(b?.details);
            return (
              <div key={s.start} className={`rounded-lg border p-2 text-sm ${b ? "border-brand bg-brand-50" : "border-border"}`}>
                <div className="font-semibold">{s.start}–{s.end}</div>
                {b ? (
                  <Link href={`/admin/reservas/${b.id}`} className="block">
                    <span className="link">{b.contactName}</span> <StatusBadge status={b.status} />
                    <div className="text-xs text-muted">{x ? `${OPERATIONS[x.operation]} · ${x.boatName} · ${x.length}×${x.beam} m` : ""} · {money(b.paid)}/{money(b.total)}</div>
                  </Link>
                ) : <span className="text-xs text-muted">Libre</span>}
              </div>
            );
          })}
        </div>
        {dayBookings.filter((b) => !b.startTime).length > 0 && <p className="text-xs text-accent">+ {dayBookings.filter((b) => !b.startTime).length} solicitud(es) sin horario para este día (ver arriba).</p>}
      </div>



      {manage && (
        <details className="card">
          <summary className="cursor-pointer font-medium text-brand">+ Cargar solicitud desde el club (teléfono / WhatsApp)</summary>
          <div className="mt-4"><RampForm action={requestRamp} slots={d.slots} busy={d.busy} closed={d.closed} minDate={d.minDate} maxDate={d.maxDate} rulesText={d.facility.rulesText ?? ""} rates={d.rates} slotMinutes={d.settings.slotMinutes} staff /></div>
        </details>
      )}
    </div>
  );
}
