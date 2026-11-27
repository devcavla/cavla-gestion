import Image from "next/image";
import Link from "next/link";
import { requireStaffArea, hasPerm } from "@/lib/session";
import { logoutAction } from "@/server/auth-actions";
import { Nav, type NavItem } from "@/components/nav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireStaffArea();
  const items: NavItem[] = [{ href: "/admin", label: "Inicio" }];
  if (hasPerm(u, "activities.manage")) items.push({ href: "/admin/actividades", label: "Áreas" });
  if (hasPerm(u, "staff.read")) items.push({ href: "/admin/profesores", label: "Profesores" });
  if (hasPerm(u, "members.read")) items.push({ href: "/admin/socios", label: "Socios" });
  if (hasPerm(u, "schedules.read")) items.push({ href: "/admin/horarios", label: "Grupos y asistencia" });
  if (hasPerm(u, "bookings.read")) items.push({ href: "/admin/reservas", label: "Reservas" });
  if (hasPerm(u, "inventory.read")) items.push({ href: "/admin/inventario", label: "Inventario" });
  if (hasPerm(u, "users.manage")) items.push({ href: "/admin/usuarios", label: "Usuarios y roles" });
  if (hasPerm(u, "audit.read")) items.push({ href: "/admin/auditoria", label: "Auditoría" });

  return (
    <div className="min-h-screen md:flex">
      <aside className="md:w-60 md:min-h-screen bg-brand-dark text-white p-4 flex md:flex-col gap-4">
        <Link href="/admin" className="flex items-center gap-2">
          <span className="bg-white rounded-lg p-1"><Image src="/logo-cavla.png" alt="CAVLA" width={40} height={32} /></span>
          <span className="font-semibold hidden md:inline">CAVLA Gestión</span>
        </Link>
        <Nav items={items} />
        <div className="md:mt-auto text-xs text-white/70 space-y-2 hidden md:block">
          <div>{u.name}<br /><span className="text-accent">{u.role.name}</span></div>
          {u.activityScopes.length > 0 && <div>Áreas: {u.activityScopes.map((a) => a.name).join(", ")}</div>}
          <Link href="/admin/cuenta" className="block hover:text-white">Mi cuenta</Link>
          <form action={logoutAction}><button className="hover:text-white cursor-pointer">Cerrar sesión</button></form>
        </div>
      </aside>
      <main className="flex-1 p-4 md:p-8 max-w-6xl">{children}</main>
    </div>
  );
}
