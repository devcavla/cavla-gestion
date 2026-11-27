import Image from "next/image";
import Link from "next/link";
import { requireUser } from "@/lib/session";
import { logoutAction } from "@/server/auth-actions";

export default async function MemberLayout({ children }: { children: React.ReactNode }) {
  const u = await requireUser();
  return (
    <div className="min-h-screen">
      <header className="bg-brand-dark text-white">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center gap-3">
          <span className="bg-white rounded-lg p-1"><Image src="/logo-cavla.png" alt="CAVLA" width={40} height={32} /></span>
          <Link href="/socios" className="font-semibold">Portal del socio</Link>
          <nav className="flex-1 flex gap-3 text-sm text-white/80"><Link href="/socios/reservas" className="hover:text-white">Mis reservas</Link><Link href="/socios/barlovento" className="hover:text-white">Barlovento</Link><Link href="/socios/rampa" className="hover:text-white">Rampa</Link><Link href="/socios/novedades" className="hover:text-white">Novedades</Link><Link href="/socios/eventos" className="hover:text-white">Eventos</Link><Link href="/socios/beneficios" className="hover:text-white">Beneficios</Link><Link href="/socios/pagos" className="hover:text-white">Cuotas</Link><Link href="/socios/club" className="hover:text-white">El club</Link></nav>
          {u.role.key !== "SOCIO" && <Link href="/admin" className="text-sm text-white/80 hover:text-white">Backoffice</Link>}
          <form action={logoutAction}><button className="text-sm text-white/80 hover:text-white cursor-pointer">Salir</button></form>
        </div>
      </header>
      <main className="max-w-4xl mx-auto p-4 md:p-8">{children}</main>
    </div>
  );
}
