import Image from "next/image";
import Link from "next/link";
import { requireStaffArea, hasPerm } from "@/lib/session";
import { logoutAction } from "@/server/auth-actions";
import { Nav, type NavGroup, type NavItem } from "@/components/nav";
import { getPendingTasks, navBadges } from "@/lib/pending";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const u = await requireStaffArea();
  // Los contadores son un adorno: si fallan, el menú tiene que seguir funcionando igual
  const badges: ReturnType<typeof navBadges> = await getPendingTasks(u).then(navBadges).catch(() => ({}));

  /** Arma un bloque con los ítems que el usuario tiene permitidos; si queda vacío, no se muestra. */
  const group = (title: string, items: (NavItem | false)[]): NavGroup[] => {
    const visible = items.filter((i): i is NavItem => i !== false);
    return visible.length > 0 ? [{ title, items: visible }] : [];
  };

  const groups: NavGroup[] = [
    // "Plan del club" (/admin/objetivos) está hecho pero fuera del menú hasta que la comisión
    // apruebe los objetivos. Para volver a mostrarlo, agregar: { href: "/admin/objetivos", label: "Plan del club" }
    { title: "", items: [
      { href: "/admin", label: "Inicio" },
      ...(u.staffId ? [{ href: "/profesor", label: "Mis clases" }] : []),
    ] },
    ...group("Personas", [
      hasPerm(u, "members.read") && { href: "/admin/socios", label: "Socios", keywords: "padrón fichas familia" },
      hasPerm(u, "members.manage") && { href: "/admin/socios/masivo", label: "Alta masiva de socios", hidden: true, keywords: "importar planilla excel lista" },
      hasPerm(u, "members.manage") && { href: "/admin/socios/nuevo", label: "Nuevo socio", hidden: true, keywords: "alta ficha" },
      hasPerm(u, "staff.read") && { href: "/admin/profesores", label: "Profesores", badge: badges.profesores, keywords: "staff instructores guías certificaciones" },
    ]),
    ...group("Actividades", [
      { href: "/admin/actividades", label: "Áreas" },
      hasPerm(u, "schedules.read") && { href: "/admin/horarios", label: "Grupos y horarios", badge: badges.horarios, keywords: "clases grupos inscriptos alumnos colonia escuela" },
      hasPerm(u, "schedules.read") && { href: "/admin/asistencia", label: "Asistencia", badge: badges.asistencia, keywords: "presente presentismo planilla" },
      hasPerm(u, "schedules.manage") && { href: "/admin/horarios/nuevo", label: "Nuevo grupo", hidden: true, keywords: "crear grupo" },
    ]),
    ...group("Operación", [
      hasPerm(u, "bookings.read") && { href: "/admin/reservas", label: "Reservas", badge: badges.reservas, keywords: "refugio dormilón yeti bandeja" },
      hasPerm(u, "bookings.read") && { href: "/admin/reservas/boyas", label: "Boyas", hidden: true, keywords: "náutica amarras fondeadero embarcaciones" },
      hasPerm(u, "bookings.read") && { href: "/admin/reservas/rampa", label: "Rampa náutica", hidden: true, keywords: "botado varado turnos" },
      hasPerm(u, "bookings.read") && { href: "/admin/reservas/barlovento", label: "Barlovento", hidden: true, keywords: "parcelas parrillas día" },
      hasPerm(u, "facilities.manage") && { href: "/admin/reservas/mapa", label: "Mapa de parcelas", hidden: true, keywords: "barlovento aérea" },
      hasPerm(u, "facilities.manage") && { href: "/admin/reservas/configuracion", label: "Configuración de reservas", hidden: true, keywords: "tarifas cupos feriados códigos" },
      hasPerm(u, "bookings.read") && { href: "/admin/reservas/ayuda", label: "¿Cómo funciona una reserva?", hidden: true, keywords: "ayuda circuito instructivo" },
      hasPerm(u, "inventory.read") && { href: "/admin/inventario", label: "Inventario", badge: badges.inventario },
      hasPerm(u, "finance.read") && { href: "/admin/caja", label: "Caja", keywords: "ingresos egresos movimientos dinero" },
      hasPerm(u, "finance.read") && { href: "/admin/caja/presupuesto", label: "Presupuesto", hidden: true, keywords: "anual partidas aprobación" },
      hasPerm(u, "finance.read") && { href: "/admin/caja/reportes", label: "Reportes económicos", hidden: true, keywords: "balance informes" },
      hasPerm(u, "finance.manage") && { href: "/admin/caja/cuentas", label: "Cuentas y categorías", hidden: true, keywords: "bancos rubros" },
    ]),
    ...group("Comunidad", [
      hasPerm(u, "events.manage") && { href: "/admin/eventos", label: "Eventos" },
      hasPerm(u, "events.manage") && { href: "/admin/novedades", label: "Lo que hacemos", keywords: "novedades avances obras hitos fotos" },
      hasPerm(u, "club.manage") && { href: "/admin/objetivos", label: "Plan del club", hidden: true, keywords: "objetivos metas línea" },
      hasPerm(u, "scholarships.manage") && { href: "/admin/becas", label: "Becas", badge: badges.becas },
      hasPerm(u, "club.manage") && { href: "/admin/reconstruccion", label: "Reconstrucción", keywords: "náutico incendio obra plan necesidades donaciones" },
      hasPerm(u, "club.manage") && { href: "/admin/beneficios", label: "Beneficios" },
      hasPerm(u, "club.manage") && { href: "/admin/merch", label: "Merch" },
      hasPerm(u, "club.manage") && { href: "/admin/club", label: "El club" },
    ]),
    ...group("Sistema", [
      hasPerm(u, "users.manage") && { href: "/admin/usuarios", label: "Usuarios y roles", keywords: "permisos accesos contraseñas" },
      hasPerm(u, "audit.read") && { href: "/admin/auditoria", label: "Auditoría", keywords: "registro historial quién hizo qué" },
      { href: "/admin/cuenta", label: "Mi cuenta", hidden: true, keywords: "contraseña perfil" },
    ]),
  ];

  return (
    <div className="min-h-screen md:flex">
      {/* La barra queda fija y scrollea sola si el menú no entra en la pantalla */}
      <aside className="md:w-60 md:shrink-0 md:sticky md:top-0 md:h-screen md:overflow-y-auto bg-brand-dark text-white p-4 flex md:flex-col gap-4">
        <Link href="/admin" className="flex items-center gap-2">
          <span className="bg-white rounded-lg p-1"><Image src="/logo-cavla.png" alt="CAVLA" width={40} height={32} /></span>
          <span className="font-semibold hidden md:inline">CAVLA Gestión</span>
        </Link>
        <Nav groups={groups} />
        <div className="md:mt-auto md:pt-4 text-xs text-white/70 space-y-2 hidden md:block">
          <div className="border-t border-white/10 pt-3">{u.name}<br /><span className="text-accent">{u.role.name}</span></div>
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
