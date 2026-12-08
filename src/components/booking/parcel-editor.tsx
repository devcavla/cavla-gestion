"use client";
import { useState, useTransition } from "react";
import { ParcelMap, type MapUnit } from "./parcel-map";
import { POINT_META, type MapPointView } from "./map-points";
import { placeUnit, addMapPoint } from "@/server/bookings";

export function ParcelEditor({ facilityId, units, mapUrl, points }: { facilityId: string; units: MapUnit[]; mapUrl: string; points: MapPointView[] }) {
  const [draft, setDraft] = useState<{ kind: string; label: string } | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2 rounded-lg bg-brand-50 p-3">
        <span className="text-sm font-medium w-full">Agregar punto de interés</span>
        <select className="input w-48" value={draft?.kind ?? "BANO"} onChange={(e) => setDraft({ kind: e.target.value, label: draft?.label ?? POINT_META[e.target.value].label })}>
          {Object.entries(POINT_META).map(([k, v]) => <option key={k} value={k}>{v.icon} {v.label}</option>)}
        </select>
        <input className="input w-56" placeholder="Descripción (ej. Baños públicos)" value={draft?.label ?? ""} onChange={(e) => setDraft({ kind: draft?.kind ?? "BANO", label: e.target.value })} maxLength={200} />
        <span className="text-xs text-muted">{draft?.label ? "→ ahora hacé click en el mapa" : "Elegí tipo y descripción"}{pending && " · guardando…"}</span>
      </div>
      <ParcelMap
        units={units} mapUrl={mapUrl} mode="edit" points={points}
        onPlace={async (id, x, y) => { await placeUnit(id, x, y); }}
        onMapClick={(x, y) => {
          if (!draft?.label) return;
          const d = draft;
          setDraft(null);
          start(() => addMapPoint(facilityId, d.kind as never, d.label, x, y));
        }}
      />
    </div>
  );
}
