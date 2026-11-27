"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavItem = { href: string; label: string };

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
            {i.label}
          </Link>
        );
      })}
    </nav>
  );
}
