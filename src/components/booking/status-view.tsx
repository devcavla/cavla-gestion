import { db } from "@/lib/db";
import { ActionForm } from "@/components/action-form";
import { StatusBadge } from "./status-badge";
import { customerUpload, customerCancel, startOnlinePayment } from "@/server/bookings";
import { visibleAccessCode } from "@/lib/booking/rules";
import { paymentProvider } from "@/lib/payments";
import { OPERATIONS, VEHICLES } from "@/lib/booking/ramp";
import type { RampDetails } from "@/lib/booking/engine";
import { displayDay, money } from "@/lib/dates";

export async function BookingStatusView({ code, token }: { code: string; token: string | null }) {
  const b = await db.booking.findUniqueOrThrow({
    where: { code },
    include: { facility: true, unit: true, lines: true, guests: true, payments: { orderBy: { createdAt: "desc" } } },
  });
  const files = await db.fileObject.findMany({ where: { entity: "Booking", entityId: b.id }, orderBy: { createdAt: "desc" }, select: { id: true, filename: true, category: true, createdAt: true } });
  const pendingAmount = Number(b.total) - Number(b.paid);
  const lodging = b.facility.kind === "LODGING";
  const paymentInReview = b.payments.some((p) => p.status === "PENDING" && p.receiptFileId);
  const trekkingSent = files.some((f) => f.category?.startsWith("Registro de trekking"));
  const code_ = visibleAccessCode(b);
  const active = ["REQUESTED", "PENDING_PAYMENT", "CONFIRMED", "CHECKED_IN"].includes(b.status);
  const ramp = b.facility.kind === "RAMP";
  const rd = ramp ? (b.details as RampDetails | null) : null;
  const insuranceSent = files.some((f) => f.category === "Póliza de seguro RC");
  const online = paymentProvider().online;

  const steps = ramp ? [
    { label: "Solicitud enviada", done: true },
    { label: b.status === "REQUESTED" ? "El club confirma fecha y hora (hasta 72 h)" : `Turno confirmado: ${b.startTime}–${b.endTime}`, done: b.status !== "REQUESTED" },
    { label: paymentInReview && b.status === "PENDING_PAYMENT" ? "Pago: comprobante en revisión" : "Pago (el turno queda firme al abonar)", done: ["CONFIRMED", "CHECKED_IN", "COMPLETED"].includes(b.status) && pendingAmount <= 0 },
    { label: insuranceSent && !b.insuranceOk ? "Seguro RC: en revisión" : "Seguro de responsabilidad civil vigente", done: b.insuranceOk },
  ] : [
    { label: "Reserva creada y lugar retenido", done: true },
    { label: paymentInReview && b.status === "PENDING_PAYMENT" ? "Pago: comprobante en revisión" : "Pago", done: b.status !== "PENDING_PAYMENT" && pendingAmount <= 0 },
    ...(lodging
      ? [
          { label: trekkingSent && !b.trekkingOk ? "Registro de trekking PNNH: en revisión" : "Registro de trekking PNNH (hasta 48 h antes)", done: b.trekkingOk },
          { label: "Código del candado", done: !!code_ },
        ]
      : []),
  ];

  return (
    <div className="space-y-5">
      <div className="card">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="h1">{b.facility.name}</h1>
          <StatusBadge status={b.status} />
        </div>
        <p className="text-sm mt-1">Código de reserva: <b className="font-mono text-lg">{b.code}</b></p>
        <p className="text-sm text-muted">
          {displayDay(b.checkIn)}{lodging ? " (1 noche)" : ""}{b.unit ? ` · Parcela ${b.unit.number}` : ""}{b.startTime ? ` · ${b.startTime}–${b.endTime ?? ""}` : ""} · Responsable: {b.contactName}
        </p>
        {rd && (
          <p className="text-sm mt-2">{OPERATIONS[rd.operation]} · <b>{rd.boatName}</b> ({rd.registration}) · {rd.length} × {rd.beam} m · {VEHICLES[rd.vehicle]} · {rd.people} persona(s){b.startTime ? <> · Turno <b>{b.startTime}–{b.endTime}</b></> : " · horario a confirmar por el club"}</p>
        )}
        {b.status === "PENDING_PAYMENT" && b.holdExpiresAt && (
          <p className="text-sm mt-2 text-accent">Tu lugar queda retenido hasta el {b.holdExpiresAt.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", dateStyle: "short", timeStyle: "short" })}. Si no se registra el pago, se libera.</p>
        )}
        {token && <p className="text-xs text-muted mt-2">Guardá el link de esta página: es tu acceso a la reserva.</p>}
      </div>

      {active && (
        <ol className="card space-y-2">
          {steps.map((s, i) => (
            <li key={i} className="flex items-center gap-3 text-sm">
              <span className={`grid place-items-center w-6 h-6 rounded-full text-xs font-bold ${s.done ? "bg-ok text-white" : "bg-bg border border-border text-muted"}`}>{s.done ? "✓" : i + 1}</span>
              <span className={s.done ? "" : "font-medium"}>{s.label}</span>
            </li>
          ))}
        </ol>
      )}

      {code_ && (
        <div className="card border-ok bg-ok/5 text-center">
          <div className="text-sm text-muted">Código del candado</div>
          <div className="text-4xl font-mono font-bold tracking-widest text-ok">{code_}</div>
          <p className="text-xs text-muted mt-2">No lo compartas fuera del grupo. Al irte: dejá agua en los bidones, el cajón de leña completo y bajá todos los residuos.</p>
        </div>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card">
          <h2 className="h2 mb-2">Detalle</h2>
          <table className="table">
            <tbody>
              {b.lines.map((l) => <tr key={l.id}><td>{l.description}</td><td className="text-right">{l.quantity} × {money(l.unitPrice)}</td><td className="text-right">{money(l.subtotal)}</td></tr>)}
              <tr><td colSpan={2} className="font-semibold">Total</td><td className="text-right font-semibold">{money(b.total)}</td></tr>
              <tr><td colSpan={2}>Pagado</td><td className="text-right">{money(b.paid)}</td></tr>
            </tbody>
          </table>
          {b.guests.length > 0 && (
            <>
              <h3 className="font-medium mt-4 mb-1 text-sm">Nómina</h3>
              <ul className="text-sm space-y-0.5">
                {b.guests.map((g) => (
                  <li key={g.id}>{g.fullName} · DNI {g.dni} {g.isMinor && <span className="badge">menor</span>} {g.isMember && <span className={`badge ${g.verified ? "badge-ok" : "badge-accent"}`}>{g.affiliation}{g.verified ? "" : " · a verificar"}</span>}</li>
                ))}
              </ul>
            </>
          )}
        </div>

        {active && (
          <div className="space-y-4">
            {ramp && !b.insuranceOk && (
              <div className="card space-y-2">
                <h2 className="h2">Seguro de responsabilidad civil</h2>
                <p className="text-sm">Obligatorio: póliza vigente por daños a terceros con cláusula de no repetición a favor del CAVLA. Subí la póliza o el certificado de cobertura.</p>
                <ActionForm action={customerUpload.bind(null, b.code, token, "seguro")} submit="Enviar póliza" className="space-y-2">
                  <input type="file" name="file" accept="application/pdf,image/*" required className="text-sm" />
                </ActionForm>
              </div>
            )}
            {pendingAmount > 0 && b.status !== "REQUESTED" && (
              <div className="card space-y-3">
                <h2 className="h2">Pagar {money(pendingAmount)}</h2>
                {online && (
                  <form action={startOnlinePayment.bind(null, b.code, token)}><button className="btn btn-accent w-full justify-center">Pagar con Mercado Pago</button></form>
                )}
                {b.facility.paymentInfo && <p className="text-sm whitespace-pre-line bg-brand-50 rounded-lg p-3">{b.facility.paymentInfo}</p>}
                {paymentInReview ? <p className="text-sm text-accent">Recibimos tu comprobante: está en revisión.</p> : (
                  <ActionForm action={customerUpload.bind(null, b.code, token, "pago")} submit="Enviar comprobante" className="space-y-2">
                    <input type="file" name="file" accept="application/pdf,image/*" required className="text-sm" />
                  </ActionForm>
                )}
              </div>
            )}
            {lodging && !b.trekkingOk && (
              <div className="card space-y-2">
                <h2 className="h2">Registro de trekking (PNNH)</h2>
                <p className="text-sm">Obligatorio por seguridad. Se hace hasta 48 h antes en <a className="link" href="https://www.nahuelhuapi.gov.ar/intro_registro.html" target="_blank" rel="noopener noreferrer">nahuelhuapi.gov.ar</a>. Subí el comprobante: con el pago y el registro validados liberamos el código del candado.</p>
                <ActionForm action={customerUpload.bind(null, b.code, token, "trekking")} submit="Enviar registro" className="space-y-2">
                  <input type="file" name="file" accept="application/pdf,image/*" required className="text-sm" />
                </ActionForm>
              </div>
            )}
            {["REQUESTED", "PENDING_PAYMENT", "CONFIRMED"].includes(b.status) && (
              <ActionForm action={customerCancel.bind(null, b.code, token)} submit="Cancelar reserva" submitClass="btn btn-danger btn-sm" confirm="¿Cancelar la reserva? Se libera el lugar." />
            )}
          </div>
        )}
      </div>
      {files.length > 0 && <p className="text-xs text-muted">Archivos enviados: {files.map((f) => `${f.category} (${displayDay(f.createdAt)})`).join(" · ")}</p>}
    </div>
  );
}
