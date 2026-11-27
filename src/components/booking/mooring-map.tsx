"use client";
import { useState, useTransition } from "react";

export type MooringUnit = {
  id: string; number: number; label: string | null; x: number | null; y: number | null; active: boolean;
  holder: { name: string; boat: string; paid: boolean } | null;
};

/* eslint-disable @next/next/no-img-element -- imagen privada servida por URL firmada */
export function MooringMap({ units, mapUrl, selected, onSelect, onCreate, editable }: {
  units: MooringUnit[]; mapUrl: string | null;
  selected?: string | null; onSelect?: (id: string) => void;
  onCreate?: (x: number, y: number) => Promise<void>; editable?: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [pending, start] = useTransition();

  const Pin = ({ u }: { u: MooringUnit }) => {
    const sel = selected === u.id;
    const color = !u.active ? "bg-muted" : u.holder ? (u.holder.paid ? "bg-danger" : "bg-accent") : "bg-ok";
    return (
      <button
        type="button"
        title={`Boya ${u.number}${u.active ? "" : " · fuera de servicio"}${u.holder ? ` · ${u.holder.name} (${u.holder.boat})${u.holder.paid ? "" : " · sin cobrar"}` : " · libre"}`}
        onClick={(e) => { e.stopPropagation(); onSelect?.(u.id); }}
        className={`grid place-items-center w-8 h-8 rounded-full border-2 border-white text-white text-xs font-bold shadow-md transition cursor-pointer hover:scale-110 ${sel ? "bg-brand scale-125" : color}`}
      >{u.number}</button>
    );
  };

  const legend = (
    <div className="flex flex-wrap gap-4 text-xs text-muted mt-2">
      <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-ok inline-block" /> Libre</span>
      <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-danger inline-block" /> Asignada</span>
      <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-accent inline-block" /> Asignada sin cobrar</span>
      <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-muted inline-block" /> Fuera de servicio</span>
    </div>
  );

  if (!mapUrl) return <div><div className="grid grid-cols-6 sm:grid-cols-10 gap-3 p-4 rounded-xl bg-brand-50">{units.map((u) => <Pin key={u.id} u={u} />)}</div>{legend}</div>;

  return (
    <div>
      {editable && (
        <div className="flex items-center gap-3 mb-2">
          <button type="button" className={`btn btn-sm ${adding ? "btn-accent" : "btn-ghost"}`} onClick={() => setAdding(!adding)}>
            {adding ? "Hacé click en el mapa para poner la boya (cancelar)" : "+ Agregar boya"}
          </button>
          {pending && <span className="text-xs text-muted">Guardando…</span>}
        </div>
      )}
      <div
        className={`relative w-full rounded-xl overflow-hidden border border-border ${adding ? "cursor-crosshair" : ""}`}
        onClick={(e) => {
          if (!adding || !onCreate) return;
          const r = e.currentTarget.getBoundingClientRect();
          const x = Math.round(((e.clientX - r.left) / r.width) * 1000) / 10;
          const y = Math.round(((e.clientY - r.top) / r.height) * 1000) / 10;
          setAdding(false);
          start(() => onCreate(x, y));
        }}
      >
        <img src={mapUrl} alt="Sede Náutica" className="w-full h-auto block select-none" draggable={false} />
        {units.filter((u) => u.x != null && u.y != null).map((u) => (
          <div key={u.id} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${u.x}%`, top: `${u.y}%` }}><Pin u={u} /></div>
        ))}
      </div>
      {legend}
      {units.some((u) => u.x == null) && (
        <p className="text-xs text-accent mt-2">Hay boyas sin ubicar en el mapa: {units.filter((u) => u.x == null).map((u) => u.number).join(", ")}</p>
      )}
    </div>
  );
}
