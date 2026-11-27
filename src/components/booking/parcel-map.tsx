"use client";
import { useState, useTransition } from "react";
import { POINT_META, type MapPointView } from "./map-points";

export type MapUnit = {
  id: string; number: number; label: string | null; hasGrill: boolean; x: number | null; y: number | null;
  kind?: "PARCEL" | "COURT" | "MOORING"; w?: number | null; h?: number | null;
  busy: { who: string; time: string | null; code: string; href?: string }[];
};

/** Mapa de parcelas sobre la imagen aérea. mode: view | pick (elegir libre) | edit (ubicar con click). */
export function ParcelMap({ units, mapUrl, mode = "view", selected, onSelect, onPlace, points = [], onMapClick }: {
  units: MapUnit[]; mapUrl: string | null; mode?: "view" | "pick" | "edit";
  selected?: string | null; onSelect?: (id: string) => void; onPlace?: (id: string, x: number, y: number) => Promise<void>;
  points?: MapPointView[]; onMapClick?: (x: number, y: number) => void;
}) {
  const [placing, setPlacing] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [local, setLocal] = useState<Record<string, { x: number; y: number }>>({});
  const pos = (u: MapUnit) => local[u.id] ?? (u.x != null && u.y != null ? { x: u.x, y: u.y } : null);

  const Pin = ({ u }: { u: MapUnit }) => {
    const court = u.kind === "COURT";
    const busy = !court && u.busy.length > 0;
    const isSel = selected === u.id || placing === u.id;
    return (
      <button
        type="button"
        title={`Parcela ${u.number}${u.hasGrill ? " · parrilla" : ""}${busy ? ` · ${u.busy.map((b) => `${b.who}${b.time ? ` ${b.time}` : ""}`).join(", ")}` : " · libre"}`}
        onClick={(e) => { e.stopPropagation(); if (mode === "pick" && !busy) onSelect?.(u.id); if (mode === "edit") setPlacing(u.id); }}
        className={`grid place-items-center font-bold text-sm shadow-md border-2 transition
          ${court ? "rounded-lg px-2 h-9 whitespace-nowrap" : "rounded-full w-9 h-9"}
          ${isSel ? "bg-brand text-white border-white scale-110" : busy ? "bg-danger text-white border-white" : court && u.busy.length ? "bg-accent text-white border-white" : "bg-ok text-white border-white"}
          ${mode === "pick" && busy ? "cursor-not-allowed opacity-80" : "cursor-pointer hover:scale-105"}`}
      >{court ? `🏐 ${u.label ?? "Cancha"}${u.busy.length ? ` · ${u.busy.length} turno${u.busy.length > 1 ? "s" : ""}` : ""}` : u.number}</button>
    );
  };

  const legend = (
    <div className="flex gap-4 text-xs text-muted mt-2">
      <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-ok inline-block" /> Libre</span>
      <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-danger inline-block" /> Asignada</span>
      {units.some((u) => u.kind === "COURT") && <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-accent inline-block" /> Cancha con turnos (por horario)</span>}
      {(mode === "pick" || mode === "edit") && <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-brand inline-block" /> Seleccionada</span>}
    </div>
  );

  if (!mapUrl) {
    return (
      <div>
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-3 p-4 rounded-xl bg-brand-50">
          {units.map((u) => <div key={u.id} className="flex flex-col items-center gap-1"><Pin u={u} /><span className="text-[10px] text-muted">{u.busy[0]?.who.split(" ")[0] ?? (u.hasGrill ? "parrilla" : "")}</span></div>)}
        </div>
        {legend}
      </div>
    );
  }

  return (
    <div>
      {mode === "edit" && (
        <p className="text-sm mb-2">{placing ? <>Hacé click en la imagen donde está la <b>parcela {units.find((u) => u.id === placing)?.number}</b>.</> : "Elegí una parcela (abajo o sobre el mapa) y después hacé click en su ubicación."}{pending && " Guardando…"}</p>
      )}
      <div
        className={`relative w-full rounded-xl overflow-hidden border border-border ${mode === "edit" && placing ? "cursor-crosshair" : ""}`}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const x = Math.round(((e.clientX - r.left) / r.width) * 1000) / 10;
          const y = Math.round(((e.clientY - r.top) / r.height) * 1000) / 10;
          if (mode === "edit" && !placing && onMapClick) return onMapClick(x, y);
          if (mode !== "edit" || !placing || !onPlace) return;
          const id = placing;
          setLocal((l) => ({ ...l, [id]: { x, y } }));
          setPlacing(null);
          start(() => onPlace(id, x, y));
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- imagen privada servida por URL firmada */}
        <img src={mapUrl} alt="Vista aérea de Barlovento" className="w-full h-auto block select-none" draggable={false} />
        {points.map((p) => (
          <div key={p.id} className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-auto" style={{ left: `${p.x}%`, top: `${p.y}%` }} title={p.label}>
            <span className="grid place-items-center w-8 h-8 rounded-full bg-white/90 shadow text-base">{POINT_META[p.kind]?.icon ?? "📍"}</span>
          </div>
        ))}
        {units.filter((u) => u.kind === "COURT" && u.w && u.h).map((u) => { const p = pos(u); return p && (
          <div key={`area-${u.id}`} className={`absolute border-2 rounded-md pointer-events-none ${selected === u.id ? "border-brand bg-brand/20" : u.busy.length ? "border-accent bg-accent/15" : "border-ok bg-ok/10"}`}
            style={{ left: `${p.x - u.w! / 2}%`, top: `${p.y - u.h! / 2}%`, width: `${u.w}%`, height: `${u.h}%` }} />
        ); })}
        {units.map((u) => { const p = pos(u); return p && (
          <div key={u.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${p.x}%`, top: `${p.y}%` }}><Pin u={u} /></div>
        ); })}
      </div>
      {legend}
      {points.length > 0 && (
        <div className="flex flex-wrap gap-3 text-xs text-muted mt-1">
          {[...new Set(points.map((p) => p.kind))].map((k) => <span key={k}>{POINT_META[k]?.icon} {POINT_META[k]?.label}</span>)}
        </div>
      )}
      {mode === "edit" && (
        <div className="flex flex-wrap gap-2 mt-3">
          {units.map((u) => (
            <button type="button" key={u.id} onClick={() => setPlacing(u.id)} className={`badge cursor-pointer ${placing === u.id ? "badge-accent" : pos(u) ? "badge-ok" : ""}`}>
              {u.number}{pos(u) ? " ✓" : " · sin ubicar"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
