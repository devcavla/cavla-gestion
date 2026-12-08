"use client";
import { useActionState, useState } from "react";

type State = { error?: string; ok?: string } | undefined;

export function RampForm({ action, slots, busy, closed, minDate, maxDate, rulesText, contact, rates, slotMinutes, staff = false }: {
  action: (s: State, fd: FormData) => Promise<State>;
  slots: { start: string; end: string }[];
  busy: Record<string, string[]>;
  closed: string[];
  minDate: string; maxDate: string;
  rulesText: string;
  contact?: { name: string; phone?: string; email?: string; dni?: string };
  rates: { socio: number; noSocio: number };
  slotMinutes: number;
  staff?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState("");
  const taken = new Set(busy[date] ?? []);
  const isClosed = closed.includes(date);
  const fmt = (n: number) => n.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

  return (
    <form action={formAction} className="space-y-5">
      <input type="text" name="website" className="hidden" tabIndex={-1} autoComplete="off" aria-hidden maxLength={500} />
      <section className="card space-y-3">
        <h2 className="h2">1. Fecha y turno</h2>
        <div className="flex flex-wrap items-end gap-3">
          <label><span className="label">Fecha</span><input className="input w-auto" type="date" name="date" required min={staff ? undefined : minDate} max={maxDate} value={date} onChange={(e) => { setDate(e.target.value); setSlot(""); }} /></label>
          <label className="flex-1 min-w-56"><span className="label">Operación</span>
            <select className="input" name="operation" required><option value="BOTADO">Botado (bajar)</option><option value="VARADO">Varado (sacar)</option></select></label>
        </div>
        {date && (isClosed ? <p className="text-sm text-danger">La rampa no opera ese día.</p> : (
          <>
            <p className="text-xs text-muted">Turno preferido (opcional): el club lo confirma o te propone otro. Cada maniobra dura hasta {slotMinutes} min.</p>
            <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-2">
              {slots.map((s) => {
                const busyS = taken.has(s.start);
                return (
                  <button type="button" key={s.start} disabled={busyS} onClick={() => setSlot(slot === s.start ? "" : s.start)}
                    className={`rounded-lg border px-2 py-1.5 text-xs ${slot === s.start ? "bg-brand text-white border-brand" : busyS ? "bg-bg text-muted line-through border-border" : "bg-white border-border hover:border-brand"}`}>
                    {s.start}
                  </button>
                );
              })}
            </div>
          </>
        ))}
        <input type="hidden" name="startTime" value={slot} />
      </section>

      <section className="card grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <h2 className="h2 sm:col-span-2 lg:col-span-3">2. Embarcación y maniobra</h2>
        <label><span className="label">Nombre de la embarcación</span><input className="input" name="boatName" required maxLength={200} /></label>
        <label><span className="label">Matrícula / REY</span><input className="input" name="registration" required maxLength={200} /></label>
        <label><span className="label">Eslora (m)</span><input className="input" name="length" required inputMode="decimal" maxLength={200} /></label>
        <label><span className="label">Manga (m)</span><input className="input" name="beam" required inputMode="decimal" maxLength={200} /></label>
        <label><span className="label">Vehículo para la maniobra</span>
          <select className="input" name="vehicle" required><option value="AUTO">Auto</option><option value="CAMIONETA">Camioneta</option><option value="TRACCION_SIMPLE">Tracción simple</option><option value="DOBLE_TRACCION">Doble tracción</option></select></label>
        <label><span className="label">Personas en la maniobra</span><input className="input" type="number" name="people" min={1} defaultValue={2} required /></label>
      </section>

      <section className="card grid sm:grid-cols-2 gap-3">
        <h2 className="h2 sm:col-span-2">3. Solicitante</h2>
        <label><span className="label">Nombre y apellido</span><input className="input" name="contactName" defaultValue={contact?.name} required maxLength={200} /></label>
        <label><span className="label">DNI</span><input className="input" name="contactDni" inputMode="numeric" defaultValue={contact?.dni} required maxLength={200} /></label>
        <label><span className="label">Celular</span><input className="input" name="contactPhone" defaultValue={contact?.phone} required maxLength={200} /></label>
        <label><span className="label">Email</span><input className="input" type="email" name="contactEmail" defaultValue={contact?.email} required={!staff} maxLength={200} /></label>
        <p className="text-xs text-muted sm:col-span-2">Si sos socio del CAVLA con cuota al día se aplica la tarifa de socio automáticamente (por DNI).</p>
        <label className="sm:col-span-2"><span className="label">Comentarios</span><input className="input" name="notes" maxLength={1500} /></label>
      </section>

      <section className="card space-y-3">
        <h2 className="h2">4. Condiciones / Reglamento</h2>
        <ol className="text-sm list-decimal pl-5 space-y-1 max-h-60 overflow-auto">{rulesText.split("\n").filter(Boolean).map((r, i) => <li key={i}>{r}</li>)}</ol>
        <label className="flex items-start gap-2 text-sm font-medium"><input type="checkbox" name="acceptRules" required className="mt-1" /> Acepto las condiciones arriba descriptas.</label>
      </section>

      <div className="card flex flex-wrap items-center gap-4 sticky bottom-2 border-brand/40">
        <div><div className="text-xs text-muted">Valor de la maniobra</div><div className="text-lg font-semibold text-brand">Socio {fmt(rates.socio)} · No socio {fmt(rates.noSocio)}</div></div>
        <button className="btn btn-accent ml-auto" disabled={pending || !date || isClosed}>{pending ? "Enviando…" : "Solicitar turno de rampa"}</button>
        {state?.error && <p className="w-full text-sm text-danger">{state.error}</p>}
      </div>
    </form>
  );
}
