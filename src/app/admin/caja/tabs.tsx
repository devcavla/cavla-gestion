import Link from "next/link";
import { hasPerm, scopedActivityIds, type CurrentUser } from "@/lib/session";

export function CajaTabs({ u, active }: { u: CurrentUser; active: string }) {
  const tabs = [
    { href: "/admin/caja", label: "Movimientos", show: true },
    { href: "/admin/caja/reportes", label: "Reportes", show: true },
    { href: "/admin/caja/presupuesto", label: "Presupuesto anual", show: true },
    { href: "/admin/caja/cuentas", label: "Cuentas y categorías", show: hasPerm(u, "finance.manage") && !scopedActivityIds(u) },
  ];
  return (
    <div className="flex flex-wrap gap-2 border-b border-border pb-3">
      {tabs.filter((t) => t.show).map((t) => (
        <Link key={t.href} href={t.href} className={`rounded-lg px-3 py-1.5 text-sm ${active === t.href ? "bg-brand text-white" : "text-brand hover:bg-brand-50"}`}>{t.label}</Link>
      ))}
    </div>
  );
}

export function Money({ v, sign }: { v: number; sign?: "+" | "-" }) {
  const s = v.toLocaleString("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
  return <span className={sign === "+" ? "text-ok" : sign === "-" ? "text-danger" : ""}>{sign === "+" ? "+" : sign === "-" ? "−" : ""}{s}</span>;
}
