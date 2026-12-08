import Image from "next/image";
import Link from "next/link";
import { requireStaffUser } from "@/lib/staff-session";
import { hasPerm } from "@/lib/session";
import { logoutAction } from "@/server/auth-actions";

export default async function ProfesorLayout({ children }: { children: React.ReactNode }) {
  const { u, staff } = await requireStaffUser();
  return (
    <div className="min-h-screen">
      <header className="bg-brand-dark text-white sticky top-0 z-30 shadow-sm">
        <div className="max-w-3xl mx-auto px-4 flex items-center gap-3 py-2.5">
          <Link href="/profesor" className="flex items-center gap-2.5 shrink-0">
            <span className="bg-white rounded-lg p-1 block"><Image src="/logo-cavla.png" alt="CAVLA" width={34} height={27} /></span>
            <span className="font-semibold whitespace-nowrap">Mis clases</span>
          </Link>
          <span className="flex-1 text-sm text-white/70 truncate">{staff.firstName} {staff.lastName}</span>
          {hasPerm(u, "schedules.manage") && <Link href="/admin" className="text-sm text-white/70 hover:text-white">Backoffice</Link>}
          <form action={logoutAction}><button className="text-sm text-white/70 hover:text-white cursor-pointer">Salir</button></form>
        </div>
      </header>
      <main className="max-w-3xl mx-auto p-4 md:p-8">{children}</main>
    </div>
  );
}
