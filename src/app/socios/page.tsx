import Link from "next/link";
import { ClubCover } from "@/components/club-cover";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { DAYS } from "@/lib/dates";
import { upcomingEvents, eventDate, EVENT_KIND } from "@/lib/community";

/** Atajo del portal: título y una línea de ayuda. */
function Tile({ href, title, children }: { href: string; title: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="card hover:border-brand transition">
      <span className="h2 block">{title}</span>
      <span className="text-sm text-muted block mt-1">{children}</span>
    </Link>
  );
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-3">
    <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h2>
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">{children}</div>
  </section>
);

export default async function MemberHome() {
  const u = await requireUser();
  if (!u.memberId) return <p className="card">Tu usuario no está vinculado a una ficha de socio. Consultá en secretaría.</p>;
  const eventos = (await upcomingEvents(3));
  const m = await db.member.findUniqueOrThrow({
    where: { id: u.memberId },
    include: { enrollments: { where: { status: { not: "RECHAZADA" } }, include: { group: { include: { activity: true, slots: true } } } }, attendance: { select: { status: true, session: { select: { groupId: true } } } } },
  });
  return (
    <div className="space-y-6">
      <div className="card flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-52">
          <h1 className="h1">¡Hola, {m.firstName}!</h1>
          <p className="text-sm text-muted mt-1">Socio nº {m.number} · {m.category} · <span className={`badge ${m.status === "ACTIVO" ? "badge-ok" : "badge-danger"}`}>{m.status}</span></p>
        </div>
        <Link href="/socios/credencial" className="btn btn-ghost btn-sm">Mi credencial</Link>
      </div>
      <ClubCover />

      <div className="grid sm:grid-cols-2 gap-4">
        <Link href="/socios/pagos" className="card flex flex-wrap items-center gap-3 hover:border-brand transition">
          <span className="flex-1 min-w-44">
            <span className="h2 block">Cuotas y pagos</span>
            <span className="text-sm text-muted block">Tu estado de cuenta, en el sistema Brio.</span>
          </span>
          <span className="btn btn-ghost btn-sm">Ver mi cuenta</span>
        </Link>
        <Link href="/socios/club" className="card flex flex-wrap items-center gap-3 hover:border-brand transition">
          <span className="flex-1 min-w-44">
            <span className="h2 block">El club</span>
            <span className="text-sm text-muted block">Estatuto, contacto, horarios e historia.</span>
          </span>
          <span className="btn btn-ghost btn-sm">Ver</span>
        </Link>
      </div>

      <div className="card">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <h2 className="h2 flex-1">Mis actividades</h2>
          <Link href="/socios/actividades" className="btn btn-ghost btn-sm">Anotarme en una actividad</Link>
        </div>
        {m.enrollments.length === 0 ? <p className="text-sm text-muted">No estás inscripto en ningún grupo.</p> : (
          <ul className="space-y-3">
            {m.enrollments.map((e) => (
              <li key={e.id} className="text-sm">
                <div className="font-medium flex flex-wrap items-center gap-2" style={{ color: e.group.activity.color }}>
                  {e.group.activity.name} · {e.group.name}
                  {e.status === "PENDIENTE" && <span className="badge badge-accent">Esperando confirmación</span>}
                </div>
                {(() => { const a = m.attendance.filter((x) => x.session.groupId === e.groupId); const p = a.filter((x) => x.status === "PRESENTE" || x.status === "TARDE").length; return a.length ? <div className="text-xs">Asistencia: <b>{Math.round((p / a.length) * 100)}%</b> ({p}/{a.length} clases)</div> : null; })()}
                <div className="text-muted">{e.group.slots.map((s) => `${DAYS[s.dayOfWeek]} ${s.startTime}–${s.endTime}${s.location ? ` (${s.location})` : ""}`).join(" · ")}</div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Section title="Reservas y turnos">
        <Tile href="/socios/reservas/nueva" title="Refugios">Dormilón y Yeti: reservá con tarifa de socio para vos y tu grupo familiar.</Tile>
        <Tile href="/socios/barlovento" title="Barlovento">Elegí tu parcela con parrilla en el mapa.</Tile>
        <Tile href="/socios/rampa" title="Rampa náutica">Pedí turno de botado o varado.</Tile>
        <Tile href="/socios/reservas" title="Mis reservas">Estado, pagos y código del refugio.</Tile>
      </Section>

      <Section title="Tu club">
        <Tile href="/socios/novedades" title="Lo que venimos haciendo">Obras, avances y el resumen del mes.</Tile>
        <Tile href="/socios/actividades" title="Actividades del club">Anotate vos o a tu familia en las escuelas y colonias.</Tile>
        <Tile href="/socios/beneficios" title="Beneficios socio CAVLA">Descuentos en comercios adheridos.</Tile>
        <Tile href="/socios/merch" title="Ropa y merch">Buzos, camperas y accesorios del club.</Tile>
      </Section>

      {eventos.length > 0 && (
        <section className="card space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="h2 flex-1">Próximos eventos</h2>
            <Link href="/socios/eventos" className="link text-sm">Ver todos</Link>
          </div>
          <ul className="divide-y divide-border">
            {eventos.map((e) => {
              const k = EVENT_KIND[e.kind];
              const anotado = u.memberId && e.signups.some((x) => x.memberId === u.memberId);
              return (
                <li key={e.id} className="py-3 flex items-center gap-3">
                  {/* Título arriba y la fecha debajo: así no importa cuán larga sea la fecha */}
                  <div className="flex-1 min-w-0">
                    <div className="font-medium">{k.icon} {e.title}</div>
                    <div className="text-xs text-muted first-letter:uppercase">
                      {eventDate(e.startAt, e.endAt)}{e.location ? ` · ${e.location}` : ""}
                    </div>
                  </div>
                  {anotado
                    ? <span className="badge badge-ok shrink-0">Estás anotado</span>
                    : e.needsVolunteers && <Link href="/socios/eventos" className="btn btn-accent btn-sm shrink-0">Sumarme</Link>}
                </li>
              );
            })}
          </ul>
        </section>
      )}


    </div>
  );
}
