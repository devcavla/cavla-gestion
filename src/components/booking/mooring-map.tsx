"use client";
import { useRef, useState, useTransition } from "react";

export type MooringUnit = {
  id: string; number: number; label: string | null; x: number | null; y: number | null; active: boolean;
  holder: { name: string; boat: string; paid: boolean } | null;
};

/* eslint-disable @next/next/no-img-element -- imagen privada servida por URL firmada */
export function MooringMap({ units, mapUrl, selected, onSelect, onCreate, onMove, editable }: {
  units: MooringUnit[]; mapUrl: string | null;
  selected?: string | null; onSelect?: (id: string) => void;
  onCreate?: (x: number, y: number) => Promise<void>;
  onMove?: (id: string, x: number, y: number) => Promise<void>;
  editable?: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  // Posición mientras se arrastra, para que la boya siga al dedo sin esperar al servidor
  const [dragging, setDragging] = useState<{ id: string; x: number; y: number; moved: boolean } | null>(null);

  // Con muchas boyas los pines se achican para que no tapen el agua
  const small = units.length > 40;
  const size = small ? "w-6 h-6 text-[10px]" : "w-8 h-8 text-xs";

  const pct = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return {
      x: Math.min(100, Math.max(0, Math.round(((e.clientX - r.left) / r.width) * 1000) / 10)),
      y: Math.min(100, Math.max(0, Math.round(((e.clientY - r.top) / r.height) * 1000) / 10)),
    };
  };

  const Pin = ({ u }: { u: MooringUnit }) => {
    const sel = selected === u.id;
    const color = !u.active ? "bg-muted" : u.holder ? (u.holder.paid ? "bg-danger" : "bg-accent") : "bg-ok";
    const movable = editable && !!onMove && !adding;
    return (
      <button
        type="button"
        title={`Boya ${u.number}${u.active ? "" : " · fuera de servicio"}${u.holder ? ` · ${u.holder.name} (${u.holder.boat})${u.holder.paid ? "" : " · sin cobrar"}` : " · libre"}${movable ? " · arrastrala para moverla" : ""}`}
        onPointerDown={(e) => {
          if (!movable) return;
          e.stopPropagation();
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          setDragging({ id: u.id, x: u.x ?? 50, y: u.y ?? 50, moved: false });
        }}
        onPointerMove={(e) => {
          if (dragging?.id !== u.id) return;
          const p = pct(e);
          setDragging({ id: u.id, ...p, moved: true });
        }}
        onPointerUp={() => {
          const d = dragging;
          setDragging(null);
          if (d?.id === u.id && d.moved && onMove) start(() => { void onMove(u.id, d.x, d.y); });
        }}
        onClick={(e) => { e.stopPropagation(); if (!dragging?.moved) onSelect?.(u.id); }}
        className={`grid place-items-center ${size} rounded-full border-2 border-white font-bold text-white shadow-md transition hover:scale-110 ${movable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"} ${sel ? "scale-125 bg-brand" : color}`}
      >{u.number}</button>
    );
  };

  const legend = (
    <div className="flex flex-wrap gap-4 text-xs text-muted mt-2">
      <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-ok inline-block" /> Libre</span>
      <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-danger inline-block" /> Asignada</span>
      <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-accent inline-block" /> Asignada sin cobrar</span>
      <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-muted inline-block" /> Fuera de servicio</span>
      {editable && onMove && <span className="ml-auto">Arrastrá una boya para moverla</span>}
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
        ref={box}
        className={`relative w-full rounded-xl overflow-hidden border border-border ${adding ? "cursor-crosshair" : ""}`}
        onClick={(e) => {
          if (!adding || !onCreate) return;
          const p = pct(e);
          setAdding(false);
          start(() => { void onCreate(p.x, p.y); });
        }}
      >
        <img src={mapUrl} alt="Sede Náutica" className="w-full h-auto block select-none" draggable={false} />
        {units.filter((u) => u.x != null && u.y != null).map((u) => {
          const d = dragging?.id === u.id ? dragging : null;
          return (
            <div key={u.id} className="absolute -translate-x-1/2 -translate-y-1/2 touch-none" style={{ left: `${d ? d.x : u.x}%`, top: `${d ? d.y : u.y}%` }}>
              <Pin u={u} />
            </div>
          );
        })}
      </div>
      {legend}
      {units.some((u) => u.x == null) && (
        <p className="text-xs text-accent mt-2">Hay boyas sin ubicar en el mapa: {units.filter((u) => u.x == null).map((u) => u.number).join(", ")}</p>
      )}
    </div>
  );
}
