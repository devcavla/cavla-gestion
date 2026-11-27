import Image from "next/image";
import Link from "next/link";
import { requireStaffArea, hasPerm } from "@/lib/session";
import { logoutAction } from "@/server/auth-actions";
import { Nav, type NavItem } from "@/components/nav";
import { getPendingTasks, navBadges } from "@/lib/pending";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireStaffArea();
  const badges = navBadges(await getPendingTasks(u));
  const items: NavItem[] = [{ href: "/admin", label: "Inicio" }];
  items.push({ href: "/admin/actividades", label: "Áreas" });
  if (hasPerm(u, "staff.read")) items.push({ href: "/admin/profesores", label: "Profesores", badge: badges.profesores });
  if (hasPerm(u, "members.read")) items.push({ href: "/admin/socios", label: "Socios" });
  if (hasPerm(u, "schedules.read")) items.push({ href: "/admin/asistencia", label: "Asistencia", badge: badges.asistencia });
  if (hasPerm(u, "schedules.read")) items.push({ href: "/admin/horarios", label: "Grupos y horarios" });
  if (hasPerm(u, "bookings.read")) items.push({ href: "/admin/reservas", label: "Reservas", badge: badges.reservas });
  if (hasPerm(u, "inventory.read")) items.push({ href: "/admin/inventario", label: "Inventario", badge: badges.inventario });
  if (hasPerm(u, "finance.read")) items.push({ href: "/admin/caja", label: "Caja" });
  if (hasPerm(u, "events.manage")) items.push({ href: "/admin/eventos", label: "Eventos" });
  if (hasPerm(u, "events.manage")) items.push({ href: "/admin/novedades", label: "Lo que hacemos" });
  if (hasPerm(u, "club.manage")) items.push({ href: "/admin/beneficios", label: "Beneficios" });
  if (hasPerm(u, "club.manage")) items.push({ href: "/admin/club", label: "El club" });
  if (hasPerm(u, "users.manage")) items.push({ href: "/admin/usuarios", label: "Usuarios y roles" });
  if (hasPerm(u, "audit.read")) items.push({ href: "/admin/auditoria", label: "Auditoría" });

  return (
    <div className="min-h-screen md:flex">
      <aside className="md:w-60 md:shrink-0 md:min-h-screen bg-brand-dark text-white p-4 flex md:flex-col gap-4">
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
      {/* min-w-0: sin esto, una tabla ancha estira el flex item y desborda la página en vez de scrollear dentro de la card */}
      <main className="flex-1 min-w-0 p-4 md:p-8 max-w-6xl">{children}</main>
    </div>
  );
}
