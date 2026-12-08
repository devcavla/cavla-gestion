"use client";
import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { ParcelMap, type MapUnit } from "./parcel-map";
import type { MapPointView } from "./map-points";

type State = { error?: string; ok?: string } | undefined;

export function ParcelAssign({ units, mapUrl, date, action, staff, basePath, rates, points = [] }: {
  points?: MapPointView[];
  units: MapUnit[]; mapUrl: string | null; date: string; staff: boolean; basePath: string;
  action: (s: State, fd: FormData) => Promise<State>;
  rates: { socio: number; noSocio: number; grill: number; grillSocio: number; court: number; courtSocio: number };
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [unitId, setUnitId] = useState<string | null>(null);
  const router = useRouter();
  const unit = units.find((u) => u.id === unitId);
  const parcels = units.filter((u) => u.kind !== "COURT");
  const free = parcels.filter((u) => u.busy.length === 0).length;
  const court = unit?.kind === "COURT";
  const fmt = (n: number) => n.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

  return (
    <div className="grid lg:grid-cols-[3fr_2fr] gap-4">
      <div className="card">
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <input type="date" className="input w-auto" value={date} onChange={(e) => { setUnitId(null); router.push(`${basePath}?fecha=${e.target.value}`); }} />
          <span className="text-sm text-muted">{free} de {parcels.length} parcelas libres</span>
        </div>
        <ParcelMap units={units} mapUrl={mapUrl} mode="pick" selected={unitId} onSelect={setUnitId} points={points} />
      </div>
      <form action={formAction} className="card space-y-3 self-start">
        <h2 className="h2">{unit ? (court ? `🏐 ${unit.label ?? "Cancha"}` : `Parcela ${unit.number}${unit.hasGrill ? " · con parrilla" : ""}`) : "Elegí una parcela libre o la cancha en el mapa"}</h2>
        {court && (
          <div className="text-xs rounded-lg bg-accent-50 p-2">
            Se reserva por horario. {unit!.busy.length ? <>Ocupada: {unit!.busy.map((b) => b.time).filter(Boolean).join(", ")}</> : "Sin turnos tomados este día."}
          </div>
        )}
        <input type="hidden" name="unitId" value={unitId ?? ""} />
        <input type="hidden" name="date" value={date} />
        {court ? (
          <div className="grid grid-cols-2 gap-2">
            <label><span className="label">Desde</span><input key={`s-${unitId}`} className="input" type="time" name="startTime" step={1800} required /></label>
            <label><span className="label">Hasta</span><input key={`e-${unitId}`} className="input" type="time" name="endTime" step={1800} required /></label>
          </div>
        ) : unit ? (
          <p className="text-xs rounded-lg bg-brand-50 p-2">La parcela se reserva por <b>día completo</b>.</p>
        ) : null}
        {staff && (
          <>
            <label className="block"><span className="label">Nº de socio responsable</span><input className="input" type="number" name="memberNumber" placeholder="Si es socio" /></label>
            <p className="text-xs text-muted">Si no es socio, completá:</p>
            <label className="block"><span className="label">Nombre y apellido</span><input className="input" name="contactName" maxLength={200} /></label>
            <div className="grid grid-cols-2 gap-2">
              <label><span className="label">DNI</span><input className="input" name="contactDni" inputMode="numeric" maxLength={200} /></label>
              <label><span className="label">Teléfono</span><input className="input" name="contactPhone" maxLength={200} /></label>
            </div>
          </>
        )}
        {!staff && <label className="block"><span className="label">Teléfono de contacto</span><input className="input" name="contactPhone" maxLength={200} /></label>}
        <label className="block"><span className="label">Cantidad de personas</span><input className="input" type="number" name="people" min={1} defaultValue={court ? 8 : 4} key={`p-${unitId}`} required /></label>
        {unit?.hasGrill && !court && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="useGrill" /> Agregar parrilla (adicional {fmt(staff ? rates.grill : rates.grillSocio)}{staff ? ` / socio ${fmt(rates.grillSocio)}` : ""})</label>}
        <label className="block"><span className="label">Notas</span><input className="input" name="notes" maxLength={1500} /></label>
        <p className="text-xs text-muted">{court ? `Cancha por hora: socio ${fmt(rates.courtSocio)}${staff ? ` · no socio ${fmt(rates.court)}` : ""}` : `Parcela por día: socio ${fmt(rates.socio)}${staff ? ` · no socio ${fmt(rates.noSocio)}` : ""}`}</p>
        <button className="btn btn-accent w-full justify-center" disabled={!unitId || pending}>{pending ? "Guardando…" : court ? "Reservar cancha" : "Asignar parcela"}</button>
        {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      </form>
    </div>
  );
}
