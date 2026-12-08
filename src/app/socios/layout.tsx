import Image from "next/image";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { logoutAction } from "@/server/auth-actions";
import { MemberNav, type MemberEntry } from "@/components/member-nav";

const MENU: MemberEntry[] = [
  { label: "Inicio", href: "/socios", exact: true },
  { label: "Actividades", href: "/socios/actividades" },
  { label: "Reservas", items: [
    { href: "/socios/reservas", label: "Mis reservas" },
    { href: "/socios/barlovento", label: "Barlovento" },
    { href: "/socios/rampa", label: "Rampa náutica" },
    { href: "/socios/reservas/ayuda", label: "¿Cómo reservo?" },
  ] },
  { label: "El club", items: [
    { href: "/socios/reconstruccion", label: "Reconstrucción del Náutico" },
    { href: "/socios/novedades", label: "Lo que venimos haciendo" },
    { href: "/socios/eventos", label: "Próximos eventos" },
    { href: "/socios/beneficios", label: "Beneficios" },
    { href: "/socios/becas", label: "Becas" },
    { href: "/socios/club", label: "El club" },
  ] },
  { label: "Ropa y merch", href: "/socios/merch" },
  { label: "Mi cuenta", items: [
    { href: "/socios/perfil", label: "Mi perfil" },
    { href: "/socios/pagos", label: "Cuotas y pagos" },
    { href: "/socios/credencial", label: "Mi credencial" },
  ] },
];

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  return (
    <div className="min-h-screen">
      <header className="bg-brand-dark text-white sticky top-0 z-30 shadow-sm relative">
        <div className="max-w-4xl mx-auto px-4 flex items-center gap-2 py-2.5">
          <Link href="/socios" className="flex items-center gap-2.5 shrink-0 md:mr-3">
            <span className="bg-white rounded-lg p-1 block"><Image src="/logo-cavla.png" alt="CAVLA" width={34} height={27} /></span>
            <span className="font-semibold whitespace-nowrap">Portal del socio</span>
          </Link>
          <MemberNav entries={MENU} />
          {u.role.key !== "SOCIO" && (
            <Link href="/admin" className="hidden sm:block text-sm text-white/70 hover:text-white whitespace-nowrap">Backoffice</Link>
          )}
          <form action={logoutAction}>
            <button className="text-sm text-white/70 hover:text-white cursor-pointer whitespace-nowrap">Salir</button>
          </form>
        </div>
      </header>
      <main className="max-w-4xl mx-auto p-4 md:p-8">{children}</main>
    </div>
  );
}
