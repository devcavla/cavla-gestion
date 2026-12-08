"use client";
import { useActionState, useState } from "react";
import { MooringMap, type MooringUnit } from "./mooring-map";
import { createMooring, moveMooring } from "@/server/moorings";

type State = { error?: string; ok?: string } | undefined;

export function MooringBoard({ units, mapUrl, season, action, editable }: {
  units: MooringUnit[]; mapUrl: string | null; season: string; editable: boolean;
  action: (s: State, fd: FormData) => Promise<State>;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [unitId, setUnitId] = useState<string | null>(null);
  const unit = units.find((u) => u.id === unitId);
  const free = units.filter((u) => u.active && !u.holder).length;

  return (
    <div className="grid lg:grid-cols-[3fr_2fr] gap-4">
      <div className="card">
        <p className="text-sm text-muted mb-2">{free} de {units.filter((u) => u.active).length} boyas libres en {season}</p>
        <MooringMap units={units} mapUrl={mapUrl} selected={unitId} onSelect={setUnitId} editable={editable} onCreate={async (x, y) => { await createMooring(x, y); }} onMove={async (id, x, y) => { await moveMooring(id, x, y); }} />
      </div>
      <form action={formAction} className="card space-y-3 self-start">
        <h2 className="h2">{unit ? `Boya ${unit.number}` : "Elegí una boya en el mapa"}</h2>
        {unit?.holder && <p className="text-sm rounded-lg bg-accent-50 p-2">Ya asignada a <b>{unit.holder.name}</b> ({unit.holder.boat}). Liberala desde la tabla antes de reasignarla.</p>}
        <input type="hidden" name="unitId" value={unitId ?? ""} />
        <input type="hidden" name="season" value={season} />
        <label className="block"><span className="label">Nº de socio</span><input className="input" type="number" name="memberNumber" placeholder="Completa nombre y DNI solo" /></label>
        <p className="text-xs text-muted">Si no es socio, completá:</p>
        <label className="block"><span className="label">Titular</span><input className="input" name="holderName" maxLength={200} /></label>
        <div className="grid grid-cols-2 gap-2">
          <label><span className="label">DNI</span><input className="input" name="holderDni" inputMode="numeric" maxLength={200} /></label>
          <label><span className="label">Teléfono</span><input className="input" name="holderPhone" maxLength={200} /></label>
        </div>
        <label className="block"><span className="label">Embarcación</span><input className="input" name="boatName" required maxLength={200} /></label>
        <div className="grid grid-cols-3 gap-2">
          <label><span className="label">Matrícula</span><input className="input" name="registration" maxLength={200} /></label>
          <label><span className="label">Eslora</span><input className="input" name="length" maxLength={200} /></label>
          <label><span className="label">Manga</span><input className="input" name="beam" maxLength={200} /></label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label><span className="label">Desde</span><input className="input" type="date" name="startDate" /></label>
          <label><span className="label">Arancel</span><input className="input" type="number" step="0.01" name="amount" /></label>
        </div>
        <label className="block"><span className="label">Notas</span><input className="input" name="notes" maxLength={1500} /></label>
        <button className="btn btn-accent w-full justify-center" disabled={!unitId || !!unit?.holder || pending}>{pending ? "Asignando…" : "Asignar boya"}</button>
        {state?.error && <p className="text-sm text-danger">{state.error}</p>}
        {state?.ok && <p className="text-sm text-ok">{state.ok}</p>}
      </form>
    </div>
  );
}
