import Link from "next/link";
import { requireUser } from "@/lib/session";
import { db } from "@/lib/db";
import { upcomingEvents, eventDate, facilityLink, EVENT_KIND } from "@/lib/community";
import { ActionForm } from "@/components/action-form";
import { joinEvent, leaveEvent } from "@/server/community";

/* eslint-disable @next/next/no-img-element -- imágenes servidas por URL firmada */
export default async function Eventos() {
  const u = await requireUser();
  const events = await upcomingEvents();
  const mine = u.memberId
    ? await db.eventSignup.findMany({ where: { memberId: u.memberId, status: { not: "CANCELADO" } }, select: { eventId: true, role: true, status: true } })
    : [];
  const volunteering = events.filter((e) => e.needsVolunteers);

  return (
    <div className="space-y-5">
      <div className="card bg-accent-50 border-accent">
        <h1 className="h1">Próximos eventos</h1>
        <p className="text-sm mt-1 font-medium">Necesitamos tu ayuda. ¡Sumate!</p>
        <p className="text-sm text-muted mt-1">
          El club lo hacemos entre todos: asambleas, fiestas, competencias y jornadas de trabajo.
          {volunteering.length > 0 && ` Hay ${volunteering.length} ${volunteering.length === 1 ? "convocatoria abierta" : "convocatorias abiertas"}.`}
        </p>
      </div>

      {events.length === 0 && <p className="card text-sm text-muted">No hay eventos publicados por ahora.</p>}

      <div className="space-y-4">
        {events.map((e) => {
          const kind = EVENT_KIND[e.kind];
          const signed = mine.find((m) => m.eventId === e.id);
          const count = e.signups.length;
          const full = !!e.volunteersNeeded && count >= e.volunteersNeeded;
          const reserve = facilityLink(e.facility);
          return (
            <article key={e.id} className="card p-0 overflow-hidden md:flex">
              {e.imageFileId && <img src={`/api/files/${e.imageFileId}`} alt={e.title} className="md:w-64 w-full h-44 md:h-auto object-cover" loading="lazy" />}
              <div className="p-5 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="badge">{kind.icon} {kind.label}</span>
                  {e.activity && <span className="badge" style={{ background: `${e.activity.color}1a`, color: e.activity.color }}>{e.activity.name}</span>}
                  {e.needsVolunteers && !full && <span className="badge badge-accent">Buscamos voluntarios</span>}
                </div>
                <h2 className="h2">{e.title}</h2>
                <p className="text-sm first-letter:uppercase text-muted">🗓️ {eventDate(e.startAt, e.endAt)}</p>
                {e.location && <p className="text-sm text-muted">📍 {e.location}</p>}
                {e.summary && <p className="text-sm font-medium">{e.summary}</p>}
                {e.description && <p className="text-sm whitespace-pre-line">{e.description}</p>}

                <div className="flex flex-wrap gap-3 pt-1">
                  {reserve && <Link href={reserve} className="btn btn-ghost btn-sm">Reservar en {e.facility!.name} →</Link>}
                  {e.linkUrl && <a className="btn btn-ghost btn-sm" href={e.linkUrl} target="_blank" rel="noopener noreferrer">Más información ↗</a>}
                </div>

                {e.needsVolunteers && (
                  <div className="rounded-lg bg-brand-50 p-3 space-y-2 mt-2">
                    <div className="text-sm font-medium">
                      ¿Nos das una mano?
                      {e.volunteersNeeded ? <span className="text-muted font-normal"> · {count} de {e.volunteersNeeded} anotados</span> : <span className="text-muted font-normal"> · {count} anotados</span>}
                    </div>
                    {e.volunteerCall && <p className="text-sm">{e.volunteerCall}</p>}
                    {signed ? (
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="badge badge-ok">Estás anotado{signed.role ? ` · ${signed.role}` : ""}{signed.status === "CONFIRMADO" ? " y confirmado" : ""}</span>
                        <ActionForm action={leaveEvent.bind(null, e.id)} submit="No voy a poder" submitClass="btn btn-ghost btn-sm" confirm="¿Darte de baja de este evento?" />
                      </div>
                    ) : full ? (
                      <p className="text-sm text-ok">Ya se completaron los voluntarios. ¡Gracias!</p>
                    ) : (
                      <ActionForm action={joinEvent.bind(null, e.id)} submit="Sumarme" submitClass="btn btn-accent" className="flex flex-wrap gap-2 items-end">
                        {e.volunteerRoles.length > 0 && (
                          <label><span className="label">¿En qué podés ayudar?</span>
                            <select className="input w-56" name="role">{e.volunteerRoles.map((r) => <option key={r}>{r}</option>)}</select>
                          </label>
                        )}
                        <label><span className="label">Teléfono</span><input className="input w-40" name="phone" maxLength={200} /></label>
                        <label className="flex-1 min-w-40"><span className="label">Comentario</span><input className="input" name="note" maxLength={1500} /></label>
                      </ActionForm>
                    )}
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
