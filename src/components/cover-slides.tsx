"use client";
import { useEffect, useState } from "react";

/* eslint-disable @next/next/no-img-element -- imágenes servidas por nuestra API */
/** Portada que va pasando las fotos marcadas para portada, con un fundido suave. */
export function CoverSlides({ ids, alt }: { ids: string[]; alt: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (ids.length < 2) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((n) => (n + 1) % ids.length), 6000);
    return () => clearInterval(t);
  }, [ids.length]);

  return (
    <>
      {ids.map((id, n) => (
        <img
          key={id}
          src={`/api/files/${id}`}
          alt={n === 0 ? alt : ""}
          aria-hidden={n !== 0}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ${n === i ? "opacity-100" : "opacity-0"}`}
        />
      ))}
    </>
  );
}
