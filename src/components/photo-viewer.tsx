"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/* eslint-disable @next/next/no-img-element -- imágenes servidas por nuestra API */
export type ViewerPhoto = { id: string; fileId: string; caption?: string | null };

/** Estado compartido de la foto ampliada: Escape, flechas y bloqueo del scroll de fondo. */
function useLightbox(count: number) {
  const [open, setOpen] = useState<number | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const move = useCallback((d: number) => setOpen((i) => (i == null ? i : (i + d + count) % count)), [count]);

  useEffect(() => {
    if (open == null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") move(1);
      if (e.key === "ArrowLeft") move(-1);
    };
    document.addEventListener("keydown", onKey);
    // Mientras la foto está abierta, la página de atrás no se mueve
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, close, move]);

  return { open, setOpen, close, move };
}

/** La foto a pantalla completa sobre fondo oscuro. */
function Lightbox({ photos, title, index, close, move }: {
  photos: ViewerPhoto[];
  title: string;
  index: number;
  close: () => void;
  move: (d: number) => void;
}) {
  const current = photos[index];
  if (!current) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={current.caption ?? title}
      className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
      onClick={close}
    >
      <button type="button" onClick={close} aria-label="Cerrar" className="absolute top-4 right-4 text-white/80 hover:text-white text-3xl leading-none cursor-pointer">×</button>

      {photos.length > 1 && (
        <>
          <button type="button" aria-label="Anterior" onClick={(e) => { e.stopPropagation(); move(-1); }}
            className="absolute left-2 sm:left-6 text-white/70 hover:text-white text-4xl leading-none px-3 py-2 cursor-pointer">‹</button>
          <button type="button" aria-label="Siguiente" onClick={(e) => { e.stopPropagation(); move(1); }}
            className="absolute right-2 sm:right-6 text-white/70 hover:text-white text-4xl leading-none px-3 py-2 cursor-pointer">›</button>
        </>
      )}

      <figure className="max-w-5xl w-full text-center" onClick={(e) => e.stopPropagation()}>
        <img src={`/api/files/${current.fileId}`} alt={current.caption ?? title} className="max-h-[80vh] max-w-full mx-auto object-contain rounded-lg" />
        <figcaption className="text-sm text-white/80 mt-3">
          {current.caption ?? title}
          {photos.length > 1 && <span className="text-white/50"> · {index + 1} de {photos.length}</span>}
        </figcaption>
      </figure>
    </div>
  );
}

/**
 * Grilla de fotos que se amplían al hacer click.
 * Se cierra con la ✕, con Escape o tocando el fondo; con flechas se pasa a la siguiente.
 */
export function PhotoViewer({ photos, title, className, imgClassName }: {
  photos: ViewerPhoto[];
  title: string;
  className?: string;
  imgClassName?: string;
}) {
  const { open, setOpen, close, move } = useLightbox(photos.length);

  return (
    <>
      <div className={className ?? `grid gap-2 ${photos.length === 1 ? "" : "sm:grid-cols-2"}`}>
        {photos.map((p, i) => (
          <figure key={p.id}>
            <button type="button" onClick={() => setOpen(i)} className="block w-full cursor-zoom-in" aria-label={`Ampliar foto${p.caption ? `: ${p.caption}` : ""}`}>
              <img
                src={`/api/files/${p.fileId}`}
                alt={p.caption ?? title}
                className={imgClassName ?? "w-full h-52 object-cover rounded-lg border border-border transition hover:brightness-95"}
                loading="lazy"
              />
            </button>
            {p.caption && <figcaption className="text-xs text-muted mt-1">{p.caption}</figcaption>}
          </figure>
        ))}
      </div>

      {open != null && <Lightbox photos={photos} title={title} index={open} close={close} move={move} />}
    </>
  );
}

/**
 * Pasarela: una foto a la vez, con flechas, puntitos y deslizar con el dedo.
 * Al tocar la foto se abre ampliada, igual que en la galería.
 */
export function PhotoCarousel({ photos, title, imgClassName }: {
  photos: ViewerPhoto[];
  title: string;
  imgClassName?: string;
}) {
  const n = photos.length;
  const [i, setI] = useState(0);
  const { open, setOpen, close, move } = useLightbox(n);
  const swipe = useRef<{ x: number; moved: boolean } | null>(null);
  const go = (d: number) => setI((x) => (x + d + n) % n);

  if (n === 0) return null;
  const p = photos[Math.min(i, n - 1)];

  return (
    <div className="space-y-1">
      <div className="relative">
        <button
          type="button"
          aria-label={`Ampliar foto${p.caption ? `: ${p.caption}` : ""}`}
          className="block w-full cursor-zoom-in"
          onTouchStart={(e) => { swipe.current = { x: e.touches[0].clientX, moved: false }; }}
          onTouchMove={(e) => { const s = swipe.current; if (s && Math.abs(e.touches[0].clientX - s.x) > 10) s.moved = true; }}
          onTouchEnd={(e) => {
            const s = swipe.current;
            swipe.current = null;
            if (!s?.moved) return;
            const d = e.changedTouches[0].clientX - s.x;
            if (Math.abs(d) > 40) go(d < 0 ? 1 : -1);
          }}
          onClick={() => { if (!swipe.current?.moved) setOpen(i); }}
        >
          <img
            src={`/api/files/${p.fileId}`}
            alt={p.caption ?? title}
            className={imgClassName ?? "w-full h-56 object-cover rounded-lg border border-border transition hover:brightness-95"}
            loading="lazy"
          />
        </button>

        {n > 1 && (
          <>
            <button type="button" aria-label="Foto anterior" onClick={() => go(-1)}
              className="absolute left-1.5 top-1/2 -translate-y-1/2 w-8 h-8 grid place-items-center rounded-full bg-black/35 text-white text-xl leading-none hover:bg-black/60 transition cursor-pointer">‹</button>
            <button type="button" aria-label="Foto siguiente" onClick={() => go(1)}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 grid place-items-center rounded-full bg-black/35 text-white text-xl leading-none hover:bg-black/60 transition cursor-pointer">›</button>
            <span className="absolute top-2 right-2 rounded-full bg-black/45 text-white text-[11px] px-2 py-0.5">{i + 1}/{n}</span>
            <div className="absolute bottom-2 left-0 right-0 flex justify-center gap-1.5">
              {photos.map((ph, k) => (
                <button key={ph.id} type="button" aria-label={`Ver foto ${k + 1}`} aria-current={k === i ? "true" : undefined} onClick={() => setI(k)}
                  className={`h-1.5 rounded-full transition cursor-pointer ${k === i ? "w-4 bg-white" : "w-1.5 bg-white/60 hover:bg-white"}`} />
              ))}
            </div>
          </>
        )}
      </div>

      {p.caption && <p className="text-xs text-muted">{p.caption}</p>}
      {open != null && <Lightbox photos={photos} title={title} index={open} close={close} move={move} />}
    </div>
  );
}
