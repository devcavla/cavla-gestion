"use client";
import { useActionState, useMemo, useState } from "react";

type State = { error?: string; ok?: string } | undefined;
type Day = { day: string; free: number; bookable: boolean; reason: string | null };
type Guest = { fullName: string; dni: string; isMinor: boolean; affiliation: "CAVLA" | "CAB" | "NINGUNA" };

const fmt = (n: number) => n.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
const dayLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("es-AR", { weekday: "short", day: "2-digit", month: "short", timeZone: "UTC" });

export function LodgingForm({
  action, days, rates, minorAge, rulesText, initialGuests = [], contact, staff = false, familyOptions = [],
}: {
  action: (s: State, fd: FormData) => Promise<State>;
  days: Day[];
  rates: { socio: number; noSocio: number; menor: number };
  minorAge: number;
  rulesText: string;
  initialGuests?: Guest[];
  contact?: { name: string; email?: string; phone?: string };
  staff?: boolean;
  familyOptions?: Guest[];
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [date, setDate] = useState<string>("");
  const [guests, setGuests] = useState<Guest[]>(initialGuests.length ? initialGuests : [{ fullName: "", dni: "", isMinor: false, affiliation: "NINGUNA" }]);
  const selected = days.find((d) => d.day === date);
  const set = (i: number, g: Partial<Guest>) => setGuests((gs) => gs.map((x, j) => (j === i ? { ...x, ...g } : x)));

  // Estimación en el navegador: el precio final lo calcula el servidor (verifica socios por DNI)
  const estimate = useMemo(() => guests.reduce((a, g) => a + (g.isMinor ? rates.menor : g.affiliation === "NINGUNA" ? rates.noSocio : rates.socio), 0), [guests, rates]);
  const overCapacity = selected && guests.length > selected.free;

  return (
    <form action={formAction} className="space-y-6">
      <input type="text" name="website" className="hidden" tabIndex={-1} autoComplete="off" aria-hidden maxLength={500} />
      <section className="card space-y-3">
        <h2 className="h2">1. Elegí la fecha</h2>
        <p className="text-xs text-muted">Un pernocte por grupo. Lugares libres por noche (colchones):</p>
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-7 gap-2">
          {days.map((d) => (
            <button
              type="button" key={d.day} disabled={!d.bookable && !staff} title={d.reason ?? ""}
              onClick={() => setDate(d.day)}
              className={`rounded-lg border p-2 text-left text-xs transition ${date === d.day ? "border-brand bg-brand text-white" : d.bookable ? "border-border hover:border-brand bg-white" : "border-border bg-bg text-muted opacity-60"}`}
            >
              <div className="font-medium capitalize">{dayLabel(d.day)}</div>
              <div className={date === d.day ? "" : d.free === 0 ? "text-danger" : d.free < 5 ? "text-accent" : "text-ok"}>{d.free === 0 ? "Completo" : `${d.free} libres`}</div>
            </button>
          ))}
        </div>
        {days.length === 0 && <p className="text-sm text-muted">No hay fechas habilitadas por ahora.</p>}
        <input type="hidden" name="date" value={date} required />
      </section>

      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="h2">2. Nómina del grupo</h2>
          <span className="text-xs text-muted">{guests.length} persona(s)</span>
        </div>
        <p className="text-xs text-muted">Obligatoria por seguridad de montaña. Los socios CAVLA se verifican automáticamente por DNI; socios CAB quedan sujetos a verificación.</p>
        {familyOptions.length > 0 && (
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="text-muted">Agregar de tu grupo familiar:</span>
            {familyOptions.filter((f) => !guests.some((g) => g.dni === f.dni)).map((f) => (
              <button type="button" key={f.dni} className="badge cursor-pointer" onClick={() => setGuests((gs) => [...gs.filter((g) => g.fullName || g.dni), f])}>+ {f.fullName}</button>
            ))}
          </div>
        )}
        <div className="space-y-2">
          {guests.map((g, i) => (
            <div key={i} className="grid grid-cols-2 sm:grid-cols-[2fr_1fr_1fr_1fr_auto] gap-2 items-end border-b border-border pb-2">
              <label className="col-span-2 sm:col-span-1"><span className="label">Nombre y apellido</span>
                <input className="input" name="guest_name" value={g.fullName} onChange={(e) => set(i, { fullName: e.target.value })} required maxLength={200} /></label>
              <label><span className="label">DNI</span>
                <input className="input" name="guest_dni" inputMode="numeric" value={g.dni} onChange={(e) => set(i, { dni: e.target.value.replace(/\D/g, "") })} required maxLength={20} /></label>
              <label><span className="label">Socio</span>
                <select className="input" name="guest_aff" value={g.affiliation} onChange={(e) => set(i, { affiliation: e.target.value as Guest["affiliation"] })}>
                  <option value="NINGUNA">No socio</option><option value="CAVLA">Socio CAVLA</option><option value="CAB">Socio CAB</option>
                </select></label>
              <label><span className="label">Edad</span>
                <select className="input" name="guest_minor" value={g.isMinor ? "si" : "no"} onChange={(e) => set(i, { isMinor: e.target.value === "si" })}>
                  <option value="no">{minorAge}+ años</option><option value="si">Menor de {minorAge}</option>
                </select></label>
              <button type="button" className="btn btn-danger btn-sm h-9" disabled={guests.length === 1} onClick={() => setGuests((gs) => gs.filter((_, j) => j !== i))} aria-label="Quitar">×</button>
            </div>
          ))}
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setGuests((gs) => [...gs, { fullName: "", dni: "", isMinor: false, affiliation: "NINGUNA" }])}>+ Agregar persona</button>
        {overCapacity && <p className="text-sm text-danger">Ese día quedan {selected!.free} lugares.</p>}
      </section>

      <section className="card grid sm:grid-cols-3 gap-3">
        <h2 className="h2 sm:col-span-3">3. Responsable de la reserva</h2>
        <label><span className="label">Nombre y apellido</span><input className="input" name="contactName" defaultValue={contact?.name} required maxLength={200} /></label>
        <label><span className="label">Teléfono (WhatsApp)</span><input className="input" name="contactPhone" defaultValue={contact?.phone} required maxLength={200} /></label>
        <label><span className="label">Email</span><input className="input" type="email" name="contactEmail" defaultValue={contact?.email} maxLength={200} /></label>
        <label className="sm:col-span-3"><span className="label">Comentarios</span><input className="input" name="notes" maxLength={1500} /></label>
      </section>

      <section className="card space-y-3">
        <h2 className="h2">4. Reglamento</h2>
        <ul className="text-sm list-disc pl-5 space-y-1 max-h-48 overflow-auto">{rulesText.split("\n").filter(Boolean).map((r, i) => <li key={i}>{r}</li>)}</ul>
        <label className="flex items-start gap-2 text-sm font-medium">
          <input type="checkbox" name="acceptRules" required className="mt-1" /> Leí y acepto el reglamento. Como titular, soy responsable del grupo ante cualquier inconveniente.
        </label>
      </section>

      <div className="card flex flex-wrap items-center gap-4 sticky bottom-2 border-brand/40">
        <div>
          <div className="text-xs text-muted">Total estimado</div>
          <div className="text-2xl font-semibold text-brand">{fmt(estimate)}</div>
        </div>
        <button className="btn btn-accent ml-auto" disabled={pending || !date || !!overCapacity}>{pending ? "Reservando…" : "Reservar y retener lugar"}</button>
        {state?.error && <p className="w-full text-sm text-danger">{state.error}</p>}
      </div>
    </form>
  );
}
