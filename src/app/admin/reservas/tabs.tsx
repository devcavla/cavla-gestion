import Link from "next/link";
import { hasPerm, type CurrentUser } from "@/lib/session";

export function ReservasTabs({ u, active }: { u: CurrentUser; active: string }) {
  const tabs = [
    { href: "/admin/reservas", label: "Bandeja", show: true },
    { href: "/admin/reservas/nueva", label: "Nueva reserva refugio", show: hasPerm(u, "bookings.manage") },
    { href: "/admin/reservas/barlovento", label: "Barlovento", show: true },
    { href: "/admin/reservas/rampa", label: "Rampa náutica", show: true },
    { href: "/admin/reservas/boyas", label: "Boyas", show: true },
    { href: "/admin/reservas/mapa", label: "Mapa de parcelas", show: hasPerm(u, "facilities.manage") },
    { href: "/admin/reservas/configuracion", label: "Configuración", show: hasPerm(u, "bookings.manage") },
    { href: "/admin/reservas/ayuda", label: "¿Cómo funciona?", show: true },
  ];
  return (
    <div className="flex flex-wrap gap-2 border-b border-border pb-3">
      {tabs.filter((t) => t.show).map((t) => (
        <Link key={t.href} href={t.href} className={`rounded-lg px-3 py-1.5 text-sm ${active === t.href ? "bg-brand text-white" : "text-brand hover:bg-brand-50"}`}>{t.label}</Link>
      ))}
    </div>
  );
}
