"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string; badge?: { n: number; urgent: boolean } };

export function Nav({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <nav className="flex md:flex-col gap-1 overflow-x-auto">
      {items.map((i) => {
        const active = i.href === "/admin" ? path === "/admin" : path.startsWith(i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm ${active ? "bg-white/15 text-white font-medium" : "text-white/80 hover:bg-white/10"}`}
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
      })}
    </nav>
  );
}
