import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { requestEnrollment, cancelMyRequest } from "@/server/enrollments";
import { familyIds } from "@/lib/family";
import { ActionForm } from "@/components/action-form";
import { EnrollForm, type FamilyMember } from "@/components/enroll-form";
import { DAYS, money, displayDay } from "@/lib/dates";
import { enrollState } from "@/lib/enrollment";
import { arDay } from "@/lib/booking/rules";

const ESTADO: Record<string, { label: string; cls: string; help: string }> = {
  PENDIENTE: { label: "Esperando confirmación", cls: "badge-accent", help: "El club lo está revisando. Te avisamos cuando quede confirmado." },
  CONFIRMADA: { label: "Inscripto", cls: "badge-ok", help: "Listo: ya está en la lista del grupo." },
  RECHAZADA: { label: "No pudo ser", cls: "badge-danger", help: "El club no pudo tomar esta inscripción. Consultá en secretaría." },
};

export default async function Actividades() {
  const u = await requireUser();
  if (!u.memberId) return <p className="card">Tu usuario no está vinculado a una ficha de socio. Consultá en secretaría.</p>;
  const myId = u.memberId;
  const ids = [...(await familyIds(myId))];

  const [groups, mine, family] = await Promise.all([
    db.activityGroup.findMany({
      where: { active: true, selfEnroll: true },
      include: {
        activity: { select: { id: true, name: true, color: true } },
        slots: { orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }] },
        fees: { where: { active: true }, orderBy: [{ period: "asc" }], take: 1 },
        _count: { select: { enrollments: { where: { status: { in: ["CONFIRMADA", "PENDIENTE"] } } } } },
      },
      orderBy: [{ activity: { name: "asc" } }, { name: "asc" }],
    }),
    db.enrollment.findMany({
      where: { memberId: { in: ids } },
      include: { member: { select: { firstName: true, lastName: true } }, group: { select: { id: true, name: true, activity: { select: { id: true, name: true } } } } },
      orderBy: { createdAt: "desc" },
    }),
    db.member.findMany({
      where: { id: { in: ids } },
      select: { id: true, firstName: true, lastName: true, number: true, birthDate: true, emergencyContact: true, healthNotes: true },
      orderBy: { birthDate: "asc" },
    }),
  ]);

  const today = arDay(new Date());
  const conEstado = groups.map((g) => ({ g, w: enrollState(g, today) }));
  const abiertos = conEstado.filter((x) => x.w.open);
  const proximos = conEstado.filter((x) => x.w.state === "PROXIMA");
  // Una sección por área, para no mezclar ski con colonia
  const areas = [...new Map(abiertos.map(({ g }) => [g.activity.id, g.activity])).values()];

  return (
    <div className="space-y-5">
      <div className="card bg-brand-50">
        <h1 className="h1">Actividades del club</h1>
        <p className="text-sm text-muted mt-1">
          Tocá la actividad que te interesa para ver horarios, aranceles y anotarte. Podés anotarte vos o a alguien
          de tu grupo familiar: el pedido queda esperando la confirmación del club.
        </p>
      </div>

      {mine.length > 0 && (
        <section className="card space-y-3">
          <h2 className="h2">Mis inscripciones</h2>
          <ul className="divide-y divide-border">
            {mine.map((e) => {
              const st = ESTADO[e.status];
              return (
                <li key={e.id} className="py-2 text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`badge ${st.cls}`}>{st.label}</span>
                    <span className="font-medium">{e.member.firstName} {e.member.lastName}</span>
                    <span className="text-muted flex-1 min-w-40">{e.group.activity.name} · {e.group.name}</span>
                    {e.status === "PENDIENTE" && (
                      <ActionForm action={cancelMyRequest.bind(null, e.id)} submit="Cancelar pedido" submitClass="btn btn-danger btn-sm" confirm="¿Cancelar este pedido de inscripción?" />
                    )}
                  </div>
                  <p className="text-xs text-muted mt-0.5">{st.help}</p>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {abiertos.length === 0 && proximos.length === 0 && (
        <p className="card text-sm text-muted">
          Por ahora no hay inscripciones abiertas. Consultá en secretaría o mirá <Link href="/socios/novedades" className="link">lo que venimos haciendo</Link>.
        </p>
      )}

      {areas.map((area) => (
        <section key={area.id} className="space-y-2">
          <h2 className="h2" style={{ color: area.color }}>{area.name}</h2>
          <div className="space-y-2">
            {abiertos.filter(({ g }) => g.activity.id === area.id).map(({ g, w }) => {
              const libres = g.capacity ? g.capacity - g._count.enrollments : null;
              const yaEsta = mine.filter((e) => e.groupId === g.id && e.status !== "RECHAZADA");
              const fee = g.fees[0];
              const edades = g.ageMin || g.ageMax ? `${g.ageMin ?? ""}${g.ageMin && g.ageMax ? " a " : ""}${g.ageMax ?? ""} años` : null;
              const completo = libres !== null && libres <= 0;

              return (
                <details key={g.id} className="card py-3">
                  <summary className="cursor-pointer flex flex-wrap items-center gap-2">
                    <span className="font-medium flex-1 min-w-44">{g.name}</span>
                    {edades && <span className="text-xs text-muted">{edades}</span>}
                    {fee && <span className="text-xs text-muted">{money(fee.amount)}</span>}
                    {yaEsta.length > 0 && <span className={`badge ${ESTADO[yaEsta[0].status].cls}`}>{yaEsta.map((e) => e.member.firstName).join(", ")}</span>}
                    {completo
                      ? <span className="badge badge-danger">Completo</span>
                      : <span className="badge badge-ok">{libres !== null ? `${libres} ${libres === 1 ? "lugar" : "lugares"}` : "Abierta"}</span>}
                  </summary>

                  <div className="mt-3 space-y-2 border-t border-border pt-3">
                    {(g.season || g.level) && <p className="text-sm text-muted">{[g.season, g.level].filter(Boolean).join(" · ")}</p>}
                    {g.slots.length > 0 && (
                      <p className="text-sm">{g.slots.map((s) => `${DAYS[s.dayOfWeek]} ${s.startTime}–${s.endTime}${s.location ? ` (${s.location})` : ""}`).join(" · ")}</p>
                    )}
                    {g.description && <p className="text-sm text-muted whitespace-pre-line">{g.description}</p>}
                    {fee && <p className="text-sm"><b>{fee.label}:</b> {money(fee.amount)}{fee.amountNonMember ? ` · no socios ${money(fee.amountNonMember)}` : ""}</p>}
                    {g.enrollNote && <p className="text-sm rounded-lg bg-brand-50 p-2">{g.enrollNote}</p>}
                    {g.enrollTo && <p className="text-xs text-accent font-medium">{w.label}</p>}

                    {completo ? (
                      <p className="text-sm text-muted">Sin lugares por ahora. Escribinos y te avisamos si se libera uno.</p>
                    ) : (
                      (() => {
                        // Qué sabe el sistema de cada uno: si ya está en este grupo o en otro de la misma actividad
                        const fam: FamilyMember[] = family.map((f) => {
                          const aca = mine.find((e) => e.memberId === f.id && e.groupId === g.id && e.status !== "RECHAZADA");
                          const otro = mine.find((e) => e.memberId === f.id && e.group.activity.id === g.activity.id && e.status !== "RECHAZADA");
                          const t = aca ?? otro;
                          return {
                            id: f.id, firstName: f.firstName, lastName: f.lastName, number: f.number,
                            birthDate: f.birthDate ? f.birthDate.toISOString().slice(0, 10) : null,
                            emergencyContact: f.emergencyContact, healthNotes: f.healthNotes,
                            taken: t ? { group: t.group.name, status: t.status as "PENDIENTE" | "CONFIRMADA", sameGroup: !!aca } : null,
                          };
                        });
                        const libre = fam.find((f) => !f.taken);
                        return (
                          <EnrollForm
                            action={requestEnrollment.bind(null, g.id)}
                            family={fam}
                            defaultId={libre?.id ?? myId}
                            ageMin={g.ageMin}
                            ageMax={g.ageMax}
                            rango={edades}
                          />
                        );
                      })()
                    )}
                  </div>
                </details>
              );
            })}
          </div>
        </section>
      ))}

      {proximos.length > 0 && (
        <section className="card space-y-2">
          <h2 className="h2">Próximas inscripciones</h2>
          <p className="text-sm text-muted">Todavía no están abiertas. Anotate el día que abren.</p>
          <ul className="divide-y divide-border text-sm">
            {proximos.map(({ g }) => (
              <li key={g.id} className="py-2 flex flex-wrap items-center gap-2">
                <span className="badge" style={{ background: `${g.activity.color}1a`, color: g.activity.color }}>{g.activity.name}</span>
                <span className="flex-1 min-w-40 font-medium">{g.name}</span>
                {g.season && <span className="text-xs text-muted">{g.season}</span>}
                <span className="badge badge-accent">Abre el {displayDay(g.enrollFrom!)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
