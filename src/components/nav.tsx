"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

export type NavItem = {
  href: string;
  label: string;
  badge?: { n: number; urgent: boolean };
  /** No se lista en el menú, pero se encuentra con el buscador */
  hidden?: boolean;
  /** Palabras con las que también se debería encontrar */
  keywords?: string;
};
/** Bloque de la barra lateral. El título sólo se ve en escritorio: en el celular la barra es una fila. */
export type NavGroup = { title: string; items: NavItem[] };

/** Saca tildes y mayúsculas para que "asistencia" encuentre "Asistencia" y "becas" encuentre "Becas" */
const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function Nav({ groups }: { groups: NavGroup[] }) {
  const path = usePathname();
  const router = useRouter();
  const [q, setQ] = useState("");
  const box = useRef<HTMLInputElement>(null);
  const isActive = (href: string) => (href === "/admin" ? path === "/admin" : path.startsWith(href));

  // ⌘K / Ctrl+K para buscar sin sacar las manos del teclado
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        box.current?.focus();
        box.current?.select();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const resultados = useMemo(() => {
    const t = norm(q.trim());
    if (!t) return null;
    return groups
      .flatMap((g) => g.items.map((i) => ({ ...i, group: g.title })))
      .filter((i) => norm(`${i.label} ${i.group} ${i.keywords ?? ""}`).includes(t));
  }, [q, groups]);

  const link = (i: NavItem, active: boolean) => (
    <Link
      key={i.href}
      href={i.href}
      aria-current={active ? "page" : undefined}
      className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm transition ${active ? "bg-white/15 text-white font-medium" : "text-white/80 hover:bg-white/10"}`}
    >
      <span className="flex items-center justify-between gap-2">
        {i.label}
        {i.badge && i.badge.n > 0 && (
          <span className={`min-w-5 h-5 px-1.5 rounded-full text-[11px] font-bold grid place-items-center ${i.badge.urgent ? "bg-accent text-white" : "bg-white/20 text-white"}`} title={i.badge.urgent ? "Requiere acción" : "Avisos"}>
            {i.badge.n > 99 ? "99+" : i.badge.n}
          </span>
        )}
      </span>
    </Link>
  );

  return (
    <div className="flex-1 md:flex md:flex-col md:gap-3 min-w-0">
      <form
        className="hidden md:block"
        onSubmit={(e) => {
          e.preventDefault();
          const first = resultados?.[0];
          if (first) { setQ(""); router.push(first.href); }
        }}
      >
        <input
          ref={box}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={60}
          onKeyDown={(e) => { if (e.key === "Escape") { setQ(""); box.current?.blur(); } }}
          placeholder="Buscar sección (⌘K)"
          aria-label="Buscar una sección del backoffice"
          className="w-full rounded-lg bg-white/10 px-3 py-2 text-sm text-white placeholder:text-white/50 outline-none focus:bg-white/15 focus:ring-2 focus:ring-white/30"
        />
      </form>

      {resultados ? (
        <nav className="flex flex-col gap-0.5">
          {resultados.length === 0 && <span className="px-3 py-2 text-sm text-white/60">Nada con &ldquo;{q}&rdquo;</span>}
          {resultados.map((i) => (
            <span key={i.href} className="flex flex-col">
              {link(i, isActive(i.href))}
              {i.group && <span className="px-3 -mt-1 pb-1 text-[11px] text-white/40">{i.group}</span>}
            </span>
          ))}
        </nav>
      ) : (
        <nav className="flex md:flex-col gap-1 md:gap-5 overflow-x-auto md:overflow-visible">
          {groups.map((g) => {
            const visibles = g.items.filter((i) => !i.hidden);
            if (visibles.length === 0) return null;
            return (
              <div key={g.title} className="flex md:flex-col gap-1 md:gap-0.5">
                {g.title && (
                  <span className="hidden md:block px-3 pb-1.5 text-xs font-bold uppercase tracking-[0.14em] text-white/60">{g.title}</span>
                )}
                {visibles.map((i) => link(i, isActive(i.href)))}
              </div>
            );
          })}
        </nav>
      )}
    </div>
  );
}
