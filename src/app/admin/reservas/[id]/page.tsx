import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, hasPerm, scopedActivityIds } from "@/lib/session";
import { ActionForm } from "@/components/action-form";
import { Files } from "@/components/files";
import { StatusBadge } from "@/components/booking/status-badge";
import { approvePayment, rejectPayment, registerPayment, setTrekking, verifyGuest, releaseCode, changeStatus, saveBookingNotes, confirmRampSlot, addRampExtra, setInsurance } from "@/server/bookings";
import { OPERATIONS, VEHICLES } from "@/lib/booking/ramp";
import { readRampSettings, rampSlots } from "@/lib/booking/rules";
import type { RampDetails } from "@/lib/booking/engine";
import { displayDay, money } from "@/lib/dates";

const CHANNEL: Record<string, string> = { BACKOFFICE: "Backoffice", PORTAL_SOCIO: "Portal del socio", WEB_PUBLICA: "Web pública", PORTERIA: "Portería" };

export default async function BookingDetail({ params }: { params: Promise<{ id: string }> }) {
  const u = await requirePermission("bookings.read");
  const b = await db.booking.findUnique({
    where: { id: (await params).id },
    include: { facility: true, unit: true, member: true, lines: true, guests: { orderBy: { fullName: "asc" } }, payments: { orderBy: { createdAt: "desc" } } },
  });
  const scope = scopedActivityIds(u);
  if (!b || (scope && (!b.facility.activityId || !scope.includes(b.facility.activityId)))) notFound();
  const manage = hasPerm(u, "bookings.manage");
  const pay = hasPerm(u, "payments.manage");
  const lodging = b.facility.kind === "LODGING";
  const pending = Number(b.total) - Number(b.paid);
  const active = ["REQUESTED", "PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN"].includes(b.status);
  const st = (to: string, label: string, cls = "btn btn-ghost btn-sm", confirm?: string) =>
    manage && <ActionForm key={to} action={changeStatus.bind(null, b.id, to as never)} submit={label} submitClass={cls} confirm={confirm} className="inline-block" />;

  return (
    <div className="space-y-5">
      <Link href="/admin/reservas" className="link text-sm">← Reservas</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="h1 font-mono">{b.code}</h1>
        <StatusBadge status={b.status} />
        {b.needsReview && <span className="badge badge-accent">Requiere revisión</span>}
      </div>
      <p className="text-sm text-muted">
        {b.facility.name}{b.unit ? ` · Parcela ${b.unit.number}` : ""} · {displayDay(b.checkIn)}{b.startTime ? ` ${b.startTime}–${b.endTime ?? ""}` : ""} · Canal: {CHANNEL[b.channel]} · Creada {b.createdAt.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}
      </p>

      {manage && active && (
        <div className="card flex flex-wrap gap-2 items-center">
          <span className="text-sm text-muted mr-2">Acciones:</span>
          {b.status === "CONFIRMED" && st("CHECKED_IN", "Check-in", "btn btn-sm")}
          {b.status === "CHECKED_IN" && st("COMPLETED", "Finalizar", "btn btn-sm")}
          {b.status === "CONFIRMED" && st("NO_SHOW", "No se presentó")}
          {b.status === "PENDING_PAYMENT" && pay && pending > 0 && st("CONFIRMED", "Confirmar sin pago completo", "btn btn-ghost btn-sm", "¿Confirmar aunque no esté paga en su totalidad?")}
          {manage && (
            <ActionForm action={changeStatus.bind(null, b.id, "CANCELLED")} submit="Cancelar" submitClass="btn btn-danger btn-sm" confirm="¿Cancelar la reserva y liberar el lugar?" className="inline-flex gap-2 items-end">
              <input className="input w-56" name="reason" placeholder="Motivo (opcional)" maxLength={1500} />
            </ActionForm>
          )}
        </div>
      )}
      {manage && b.status === "EXPIRED" && <div className="card">{st("PENDING_PAYMENT", "Reactivar (retener 24 h más)", "btn btn-sm")}</div>}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="card space-y-1 text-sm">
          <h2 className="h2 mb-2">Responsable</h2>
          <p className="font-medium">{b.contactName}</p>
          {b.member && <p><Link className="link" href={`/admin/socios/${b.member.id}`}>Socio #{b.member.number}</Link></p>}
          {b.contactDni && <p>DNI {b.contactDni}</p>}
          {b.contactPhone && <p>Tel/WhatsApp: <a className="link" href={`https://wa.me/${b.contactPhone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer">{b.contactPhone}</a></p>}
          {b.contactEmail && <p>{b.contactEmail}</p>}
          {b.rulesAcceptedAt && <p className="text-xs text-muted pt-2">Aceptó reglamento v{b.rulesVersion} el {b.rulesAcceptedAt.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}{b.rulesAcceptIp ? ` · IP ${b.rulesAcceptIp}` : ""}</p>}
          {b.cancelReason && <p className="text-danger text-xs">Cancelación: {b.cancelReason}</p>}
        </div>

        <div className="card">
          <h2 className="h2 mb-2">Importe</h2>
          <table className="table text-sm"><tbody>
            {b.lines.map((l) => <tr key={l.id}><td>{l.description}</td><td className="text-right">{money(l.subtotal)}</td></tr>)}
            <tr><td className="font-semibold">Total</td><td className="text-right font-semibold">{money(b.total)}</td></tr>
            <tr><td>Pagado</td><td className="text-right">{money(b.paid)}</td></tr>
            <tr><td>Saldo</td><td className={`text-right font-semibold ${pending > 0 ? "text-danger" : "text-ok"}`}>{money(Math.max(0, pending))}</td></tr>
          </tbody></table>
          {pay && active && pending > 0 && (
            <ActionForm action={registerPayment.bind(null, b.id)} submit="Registrar pago" className="grid grid-cols-2 gap-2 mt-3">
              <input className="input" type="number" name="amount" defaultValue={pending} min={1} step="0.01" required />
              <select className="input" name="method"><option>EFECTIVO</option><option>TRANSFERENCIA</option><option>TARJETA</option><option>OTRO</option></select>
            </ActionForm>
          )}
        </div>

        {b.facility.kind === "RAMP" && (() => {
          const x = b.details as RampDetails | null;
          const slots = rampSlots(readRampSettings(b.facility.settings));
          return (
            <div className="card space-y-3 text-sm">
              <h2 className="h2">Maniobra de rampa</h2>
              {x && (
                <dl className="grid grid-cols-2 gap-1">
                  <dt className="text-muted">Operación</dt><dd>{OPERATIONS[x.operation]}</dd>
                  <dt className="text-muted">Embarcación</dt><dd>{x.boatName}</dd>
                  <dt className="text-muted">Matrícula/REY</dt><dd>{x.registration}</dd>
                  <dt className="text-muted">Eslora × manga</dt><dd>{x.length} × {x.beam} m</dd>
                  <dt className="text-muted">Vehículo</dt><dd>{VEHICLES[x.vehicle]}</dd>
                  <dt className="text-muted">Personas</dt><dd>{x.people}</dd>
                  <dt className="text-muted">Turno</dt><dd className="font-semibold">{b.startTime ? `${b.startTime}–${b.endTime}` : "a asignar"}</dd>
                </dl>
              )}
              {manage && ["REQUESTED", "PENDING_PAYMENT", "CONFIRMED"].includes(b.status) && (
                <ActionForm action={confirmRampSlot.bind(null, b.id)} submit={b.status === "REQUESTED" ? "Confirmar turno" : "Reasignar turno"} submitClass="btn btn-sm" className="flex flex-wrap gap-2 items-end border-t border-border pt-3">
                  <input className="input w-auto" type="date" name="date" defaultValue={b.checkIn.toISOString().slice(0, 10)} />
                  <select className="input w-28" name="startTime" defaultValue={b.startTime ?? ""} required>
                    <option value="" disabled>Hora</option>
                    {slots.map((s) => <option key={s.start} value={s.start}>{s.start}</option>)}
                  </select>
                </ActionForm>
              )}
              <div className="flex items-center justify-between border-t border-border pt-3">
                <span>Seguro RC (cláusula de no repetición)</span>
                {b.insuranceOk ? <span className="badge badge-ok">Validado</span> : <span className="badge badge-accent">Pendiente</span>}
              </div>
              {manage && active && <ActionForm action={setInsurance.bind(null, b.id, !b.insuranceOk)} submit={b.insuranceOk ? "Marcar pendiente" : "Validar seguro"} submitClass="btn btn-ghost btn-sm" />}
              {pay && ["CONFIRMED", "CHECKED_IN", "COMPLETED"].includes(b.status) && (
                <ActionForm action={addRampExtra.bind(null, b.id)} submit="Cargar excedente" submitClass="btn btn-ghost btn-sm" className="flex gap-2 items-end border-t border-border pt-3">
                  <label className="text-xs text-muted">Turnos extra de {readRampSettings(b.facility.settings).slotMinutes} min<input className="input w-24" type="number" name="blocks" min={1} max={10} defaultValue={1} /></label>
                </ActionForm>
              )}
            </div>
          );
        })()}
        {lodging && (
          <div className="card space-y-3 text-sm">
            <h2 className="h2">Ingreso al refugio</h2>
            <div className="flex items-center justify-between">
              <span>Registro de trekking PNNH</span>
              {b.trekkingOk ? <span className="badge badge-ok">Validado</span> : <span className="badge badge-accent">Pendiente</span>}
            </div>
            {manage && active && <ActionForm action={setTrekking.bind(null, b.id, !b.trekkingOk)} submit={b.trekkingOk ? "Marcar pendiente" : "Validar registro de trekking"} submitClass="btn btn-ghost btn-sm" />}
            <div className="flex items-center justify-between border-t border-border pt-3">
              <span>Código del candado</span>
              {b.codeReleasedAt ? <span className="badge badge-ok">Entregado {displayDay(b.codeReleasedAt)}</span> : <span className="badge">No entregado</span>}
            </div>
            {b.codeReleasedAt && b.accessCode && <p className="font-mono text-lg">{b.accessCode}</p>}
            {manage && b.status === "CONFIRMED" && !b.codeReleasedAt && (
              <ActionForm action={releaseCode.bind(null, b.id)} submit="Liberar código al titular" submitClass="btn btn-sm" />
            )}
            <p className="text-xs text-muted">Se libera con pago completo y trekking validado. El titular lo ve en su reserva (link o portal).</p>
          </div>
        )}
      </div>

      {b.payments.length > 0 && (
        <div className="card p-0 overflow-x-auto">
          <h2 className="h2 p-4 pb-0">Pagos</h2>
          <table className="table">
            <thead><tr><th>Fecha</th><th>Medio</th><th>Monto</th><th>Estado</th><th>Comprobante</th><th></th></tr></thead>
            <tbody>
              {b.payments.map((p) => (
                <tr key={p.id}>
                  <td>{p.createdAt.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" })}</td>
                  <td>{p.method} <span className="text-muted text-xs">({p.provider})</span></td>
                  <td>{money(p.amount)}</td>
                  <td><span className={`badge ${p.status === "APPROVED" ? "badge-ok" : p.status === "PENDING" ? "badge-accent" : "badge-danger"}`}>{p.status}</span></td>
                  <td>{p.receiptFileId ? <a className="link" href={`/api/files/${p.receiptFileId}`}>Ver</a> : "—"}</td>
                  <td className="whitespace-nowrap">
                    {pay && p.status === "PENDING" && (
                      <div className="flex gap-2">
                        <ActionForm action={approvePayment.bind(null, p.id)} submit="Aprobar" submitClass="btn btn-sm" />
                        <ActionForm action={rejectPayment.bind(null, p.id)} submit="Rechazar" submitClass="btn btn-danger btn-sm" confirm="¿Rechazar el comprobante?" />
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {b.guests.length > 0 && (
        <div className="card p-0 overflow-x-auto">
          <div className="flex items-center justify-between p-4 pb-0">
            <h2 className="h2">Nómina ({b.guests.length})</h2>
            <a href={`/admin/reservas/${b.id}/nomina`} className="btn btn-ghost btn-sm" target="_blank">Imprimir nómina</a>
          </div>
          <table className="table">
            <thead><tr><th>Nombre</th><th>DNI</th><th>Edad</th><th>Condición</th><th></th></tr></thead>
            <tbody>
              {b.guests.map((g) => (
                <tr key={g.id}>
                  <td>{g.fullName}</td><td>{g.dni}</td><td>{g.isMinor ? "Menor" : "Mayor"}</td>
                  <td>{g.affiliation === "NINGUNA" ? "No socio" : <span className={`badge ${g.verified ? "badge-ok" : "badge-accent"}`}>{g.affiliation}{g.verified ? " ✓" : " · a verificar"}</span>}</td>
                  <td>{manage && g.affiliation === "CAB" && !g.verified && <ActionForm action={verifyGuest.bind(null, g.id)} submit="Verificar cuota CAB" submitClass="btn btn-ghost btn-sm" />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4">
        <ActionForm action={saveBookingNotes.bind(null, b.id)} submit={manage ? "Guardar notas" : null} className="card">
          <h2 className="h2 mb-2">Notas internas</h2>
          <textarea className="input" name="notes" rows={4} defaultValue={b.notes ?? ""} disabled={!manage} maxLength={1500} />
        </ActionForm>
        <Files entity="Booking" entityId={b.id} canWrite={manage && hasPerm(u, "files.upload")} categories={["Comprobante de pago", "Registro de trekking PNNH", "Otro"]} />
      </div>
    </div>
  );
}
