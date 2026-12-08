import { db } from "@/lib/db";
import { requirePermission, hasPerm } from "@/lib/session";
import { facilityScopeWhere } from "@/lib/scope";
import { ActionForm } from "@/components/action-form";
import { Field } from "@/components/field";
import { saveFacilityConfig, saveRate, addBlackout, removeBlackout, setAccessCode, saveRampConfig } from "@/server/bookings";
import { readSettings, readRampSettings } from "@/lib/booking/rules";
import { displayDay, money, addDays } from "@/lib/dates";
import { ReservasTabs } from "../tabs";

const CONCEPT: Record<string, string> = { NIGHT_PER_PERSON: "Noche por persona", ENTRY_PER_PERSON: "Ingreso por persona", UNIT_PER_DAY: "Parcela por día", GRILL_PER_DAY: "Parrilla por día", MANEUVER: "Maniobra de rampa (turno)", COURT_PER_HOUR: "Cancha por hora" };

export default async function Config() {
  const u = await requirePermission("bookings.manage");
  const canConfig = hasPerm(u, "facilities.manage");
  const facilities = await db.facility.findMany({
    where: facilityScopeWhere(u), orderBy: { name: "asc" },
    include: { rates: { orderBy: [{ concept: "asc" }, { category: "asc" }, { validFrom: "desc" }] }, blackouts: { where: { to: { gte: new Date() } }, orderBy: { from: "asc" } } },
  });
  return (
    <div className="space-y-6">
      <h1 className="h1">Configuración de reservas</h1>
      <ReservasTabs u={u} active="/admin/reservas/configuracion" />
      {facilities.map((f) => {
        const s = readSettings(f.settings);
        return (
          <section key={f.id} className="space-y-4">
            <h2 className="h1 text-xl">{f.name}</h2>
            {f.kind === "LODGING" && (
              <ActionForm action={setAccessCode.bind(null, f.id)} submit="Actualizar código" className="card flex flex-wrap items-end gap-3">
                <Field label={`Código vigente del candado ${f.accessCode ? "(cargado — por seguridad no se muestra)" : "(sin cargar)"}`}><input className="input w-48 font-mono" name="accessCode" required autoComplete="off" maxLength={200} /></Field>
                <p className="text-xs text-muted w-full">Cambialo cuando se cambie el candado. Las reservas a las que ya se les entregó conservan el código entregado.</p>
              </ActionForm>
            )}
            {canConfig && (
              <>
                {f.kind === "RAMP" ? (() => { const r = readRampSettings(f.settings); return (
                <ActionForm action={saveRampConfig.bind(null, f.id)} className="card grid sm:grid-cols-3 lg:grid-cols-5 gap-3">
                  <Field label="Abre"><input className="input" type="time" name="openTime" defaultValue={r.openTime} /></Field>
                  <Field label="Cierra"><input className="input" type="time" name="closeTime" defaultValue={r.closeTime} /></Field>
                  <Field label="Duración del turno (min)"><input className="input" type="number" name="slotMinutes" defaultValue={r.slotMinutes} /></Field>
                  <Field label="Anticipación mínima (h)"><input className="input" type="number" name="minLeadHours" defaultValue={r.minLeadHours} /></Field>
                  <Field label="Plazo para confirmar (h)"><input className="input" type="number" name="confirmHours" defaultValue={r.confirmHours} /></Field>
                  <Field label="Información" className="sm:col-span-3 lg:col-span-5"><textarea className="input" name="infoText" rows={3} defaultValue={f.infoText ?? ""} maxLength={1500} /></Field>
                  <Field label={`Condiciones / Reglamento v${f.rulesVersion} (una por línea)`} className="sm:col-span-3 lg:col-span-5"><textarea className="input" name="rulesText" rows={10} defaultValue={f.rulesText ?? ""} maxLength={1500} /></Field>
                  <Field label="Datos de pago" className="sm:col-span-3 lg:col-span-5"><textarea className="input" name="paymentInfo" rows={2} defaultValue={f.paymentInfo ?? ""} maxLength={1500} /></Field>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="publicBooking" defaultChecked={f.publicBooking} /> Solicitudes públicas (no socios)</label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={f.active} /> Activa</label>
                </ActionForm>); })() : (
                <ActionForm action={saveFacilityConfig.bind(null, f.id)} className="card grid sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  <Field label="Capacidad"><input className="input" type="number" name="capacity" defaultValue={f.capacity} /></Field>
                  <Field label="Máx. noches"><input className="input" type="number" name="maxNights" defaultValue={f.maxNights ?? ""} /></Field>
                  <Field label="Hora de corte"><input className="input" type="number" name="cutoffHour" defaultValue={s.cutoffHour} /></Field>
                  <Field label="Día que abre el mes sig."><input className="input" type="number" name="openNextMonthDay" defaultValue={s.openNextMonthDay} /></Field>
                  <Field label="Retención sin pago (h)"><input className="input" type="number" name="holdHours" defaultValue={s.holdHours} /></Field>
                  <Field label="Menores de (años)"><input className="input" type="number" name="minorAge" defaultValue={s.minorAge} /></Field>
                  <Field label="Feriados (AAAA-MM-DD, separados por coma)" className="sm:col-span-3 lg:col-span-6"><input className="input" name="holidays" defaultValue={s.holidays.join(", ")} maxLength={200} /></Field>
                  <Field label="Información / qué llevar (una por línea)" className="sm:col-span-3"><textarea className="input" name="infoText" rows={6} defaultValue={f.infoText ?? ""} maxLength={1500} /></Field>
                  <Field label={`Reglamento v${f.rulesVersion} (cambiarlo crea una versión nueva)`} className="sm:col-span-3"><textarea className="input" name="rulesText" rows={6} defaultValue={f.rulesText ?? ""} maxLength={1500} /></Field>
                  <Field label="Datos de pago (alias/CBU)" className="sm:col-span-3 lg:col-span-6"><textarea className="input" name="paymentInfo" rows={2} defaultValue={f.paymentInfo ?? ""} maxLength={1500} /></Field>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="publicBooking" defaultChecked={f.publicBooking} /> Reservas públicas (no socios)</label>
                  <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={f.active} /> Activa</label>
                </ActionForm>
                )}

                <div className="grid lg:grid-cols-2 gap-4">
                  <div className="card space-y-3">
                    <h3 className="h2">Tarifas</h3>
                    <table className="table text-sm">
                      <thead><tr><th>Concepto</th><th>Categoría</th><th>Monto</th><th>Vigencia</th></tr></thead>
                      <tbody>{f.rates.map((r) => (
                        <tr key={r.id} className={r.validTo ? "opacity-50" : ""}><td>{CONCEPT[r.concept]}</td><td>{r.category}</td><td>{money(r.amount)}</td><td className="text-xs">{displayDay(r.validFrom)} → {r.validTo ? displayDay(addDays(r.validTo, -1)) : "vigente"}</td></tr>
                      ))}</tbody>
                    </table>
                    <ActionForm action={saveRate.bind(null, f.id)} submit="Nueva tarifa" className="grid grid-cols-2 gap-2 border-t border-border pt-3">
                      <select className="input" name="concept">{Object.entries(CONCEPT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                      <select className="input" name="category"><option>SOCIO</option><option>NO_SOCIO</option><option>MENOR_SOCIO</option><option>MENOR_NO_SOCIO</option></select>
                      <input className="input" type="number" name="amount" placeholder="Monto" min={0} required />
                      <input className="input" type="date" name="validFrom" required />
                      <input className="input col-span-2" name="label" placeholder="Descripción (ej. Temporada 2027)" maxLength={200} />
                    </ActionForm>
                  </div>
                  <div className="card space-y-3">
                    <h3 className="h2">Cierres (mantenimiento / temporada)</h3>
                    <ul className="text-sm divide-y divide-border">
                      {f.blackouts.map((b) => (
                        <li key={b.id} className="py-2 flex items-center gap-2"><span className="flex-1">{displayDay(b.from)} → {displayDay(addDays(b.to, -1))} {b.reason && <span className="text-muted">· {b.reason}</span>}</span>
                          <ActionForm action={removeBlackout.bind(null, b.id)} submit="×" submitClass="btn btn-danger btn-sm" /></li>
                      ))}
                      {f.blackouts.length === 0 && <li className="text-muted py-2">Sin cierres programados.</li>}
                    </ul>
                    <ActionForm action={addBlackout.bind(null, f.id)} submit="Agregar cierre" className="grid grid-cols-2 gap-2 border-t border-border pt-3">
                      <input className="input" type="date" name="from" required /><input className="input" type="date" name="to" required />
                      <input className="input col-span-2" name="reason" placeholder="Motivo" maxLength={1500} />
                    </ActionForm>
                  </div>
                </div>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
