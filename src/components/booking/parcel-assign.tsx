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
  rates: { socio: number; noSocio: number; grill: number; grillSocio: number };
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [unitId, setUnitId] = useState<string | null>(null);
  const router = useRouter();
  const unit = units.find((u) => u.id === unitId);
  const free = units.filter((u) => u.busy.length === 0).length;
  const fmt = (n: number) => n.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

  return (
    <div className="grid lg:grid-cols-[3fr_2fr] gap-4">
      <div className="card">
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <input type="date" className="input w-auto" value={date} onChange={(e) => { setUnitId(null); router.push(`${basePath}?fecha=${e.target.value}`); }} />
          <span className="text-sm text-muted">{free} de {units.length} parcelas libres</span>
        </div>
        <ParcelMap units={units} mapUrl={mapUrl} mode="pick" selected={unitId} onSelect={setUnitId} points={points} />
      </div>
      <form action={formAction} className="card space-y-3 self-start">
        <h2 className="h2">{unit ? `Parcela ${unit.number}${unit.hasGrill ? " · con parrilla" : ""}` : "Elegí una parcela libre en el mapa"}</h2>
        <input type="hidden" name="unitId" value={unitId ?? ""} />
        <input type="hidden" name="date" value={date} />
        <div className="grid grid-cols-2 gap-2">
          <label><span className="label">Desde</span><input className="input" type="time" name="startTime" /></label>
          <label><span className="label">Hasta</span><input className="input" type="time" name="endTime" /></label>
        </div>
        {staff && (
          <>
            <label className="block"><span className="label">Nº de socio responsable</span><input className="input" type="number" name="memberNumber" placeholder="Si es socio" /></label>
            <p className="text-xs text-muted">Si no es socio, completá:</p>
            <label className="block"><span className="label">Nombre y apellido</span><input className="input" name="contactName" /></label>
            <div className="grid grid-cols-2 gap-2">
              <label><span className="label">DNI</span><input className="input" name="contactDni" inputMode="numeric" /></label>
              <label><span className="label">Teléfono</span><input className="input" name="contactPhone" /></label>
            </div>
          </>
        )}
        {!staff && <label className="block"><span className="label">Teléfono de contacto</span><input className="input" name="contactPhone" /></label>}
        <label className="block"><span className="label">Cantidad de personas</span><input className="input" type="number" name="people" min={1} defaultValue={4} required /></label>
        {unit?.hasGrill && <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="useGrill" /> Agregar parrilla (adicional {fmt(staff ? rates.grill : rates.grillSocio)}{staff ? ` / socio ${fmt(rates.grillSocio)}` : ""})</label>}
        <label className="block"><span className="label">Notas</span><input className="input" name="notes" /></label>
        <p className="text-xs text-muted">Parcela por día: socio {fmt(rates.socio)}{staff ? ` · no socio ${fmt(rates.noSocio)}` : ""}</p>
        <button className="btn btn-accent w-full justify-center" disabled={!unitId || pending}>{pending ? "Asignando…" : "Asignar parcela"}</button>
        {state?.error && <p className="text-sm text-danger">{state.error}</p>}
      </form>
    </div>
  );
}
