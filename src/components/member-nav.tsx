"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export type MemberLink = { href: string; label: string };
/** Una entrada del menú: un enlace suelto, o un grupo que se despliega. */
export type MemberEntry = { label: string; href?: string; exact?: boolean; items?: MemberLink[] };

/**
 * Menú del portal del socio: pocas entradas a la vista y el resto agrupado en
 * desplegables, para que entre entero sin barras que se corran de lado.
 * En el celular es un panel que se abre con el botón de menú.
 */
export function MemberNav({ entries }: { entries: MemberEntry[] }) {
  const path = usePathname();
  // Se guarda junto con la página en la que se abrió: al navegar, queda cerrado solo
  const [openAt, setOpenAt] = useState<{ label: string; path: string } | null>(null);
  const [panelAt, setPanelAt] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const open = openAt?.path === path ? openAt.label : null;
  const panel = panelAt === path;
  const closeAll = () => { setOpenAt(null); setPanelAt(null); };

  const isHere = (href: string, exact = false) => path === href || (!exact && path.startsWith(`${href}/`));
  const active = (e: MemberEntry) => (e.href ? isHere(e.href, e.exact) : !!e.items?.some((i) => isHere(i.href)));

  useEffect(() => {
    if (!open && !panel) return;
    const onDown = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) closeAll(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeAll(); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, panel]);

  const top = (e: MemberEntry) =>
    `rounded-lg px-3 py-2 text-sm whitespace-nowrap transition cursor-pointer ${
      active(e) ? "bg-white/15 text-white font-medium" : "text-white/85 hover:bg-white/10 hover:text-white"
    }`;

  return (
    <div ref={root} className="flex min-w-0 flex-1 items-center">
      {/* Escritorio: una sola fila, sin scroll */}
      <nav aria-label="Secciones del portal" className="hidden md:flex items-center gap-1">
        {entries.map((e) =>
          e.items ? (
            <div key={e.label} className="relative">
              <button
                type="button"
                className={`${top(e)} flex items-center gap-1`}
                aria-haspopup="true"
                aria-expanded={open === e.label}
                onClick={() => setOpenAt(open === e.label ? null : { label: e.label, path })}
              >
                {e.label}
                <span aria-hidden className={`text-[10px] transition ${open === e.label ? "rotate-180" : ""}`}>▾</span>
              </button>
              {open === e.label && (
                <div className="absolute left-0 top-full z-50 mt-1 min-w-56 rounded-xl border border-border bg-surface p-1 text-text shadow-lg">
                  {e.items.map((i) => (
                    <Link
                      key={i.href}
                      href={i.href}
                      aria-current={isHere(i.href) ? "page" : undefined}
                      className={`block rounded-lg px-3 py-2 text-sm transition ${isHere(i.href) ? "bg-brand-50 font-medium text-brand" : "hover:bg-brand-50"}`}
                    >
                      {i.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <Link key={e.href} href={e.href!} aria-current={active(e) ? "page" : undefined} className={top(e)}>
              {e.label}
            </Link>
          ),
        )}
      </nav>

      {/* Celular: botón de menú y panel desplegado */}
      <button
        type="button"
        className="ml-auto md:hidden rounded-lg p-2 text-white/85 hover:bg-white/10 cursor-pointer"
        aria-label="Menú"
        aria-expanded={panel}
        onClick={() => setPanelAt(panel ? null : path)}
      >
        <span aria-hidden className="block w-5 space-y-1">
          <span className="block h-0.5 w-full rounded bg-current" />
          <span className="block h-0.5 w-full rounded bg-current" />
          <span className="block h-0.5 w-full rounded bg-current" />
        </span>
      </button>

      {panel && (
        <nav aria-label="Secciones del portal" className="md:hidden absolute left-0 right-0 top-full border-t border-white/10 bg-brand-dark shadow-lg">
          <div className="max-w-4xl mx-auto px-2 py-2 grid grid-cols-2 gap-x-2">
            {entries.map((e) => (
              <div key={e.label} className={e.items ? "" : "col-span-2"}>
                {e.items ? (
                  <>
                    <span className="block px-3 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-white/45">{e.label}</span>
                    {e.items.map((i) => (
                      <Link key={i.href} href={i.href} aria-current={isHere(i.href) ? "page" : undefined}
                        className={`block rounded-lg px-3 py-2 text-sm transition ${isHere(i.href) ? "bg-white text-brand-dark font-semibold" : "text-white/85 hover:bg-white/10"}`}>
                        {i.label}
                      </Link>
                    ))}
                  </>
                ) : (
                  <Link href={e.href!} aria-current={active(e) ? "page" : undefined}
                    className={`mt-1 block rounded-lg px-3 py-2 text-sm transition ${active(e) ? "bg-white text-brand-dark font-semibold" : "text-white/85 hover:bg-white/10"}`}>
                    {e.label}
                  </Link>
                )}
              </div>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
