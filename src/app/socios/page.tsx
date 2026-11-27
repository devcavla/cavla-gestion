import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { DAYS } from "@/lib/dates";
import { PasswordForm } from "@/components/password-form";

export default async function MemberHome() {
  const u = await requireUser();
  if (!u.memberId) return <p className="card">Tu usuario no está vinculado a una ficha de socio. Consultá en secretaría.</p>;
  const m = await db.member.findUniqueOrThrow({
    where: { id: u.memberId },
    include: { enrollments: { include: { group: { include: { activity: true, slots: true } } } } },
  });
  return (
    <div className="space-y-6">
      <div className="card">
        <h1 className="h1">¡Hola, {m.firstName}!</h1>
        <p className="text-sm text-muted mt-1">Socio nº {m.number} · {m.category} · <span className={`badge ${m.status === "ACTIVO" ? "badge-ok" : "badge-danger"}`}>{m.status}</span></p>
      </div>
      <div className="card">
        <h2 className="h2 mb-3">Mis actividades</h2>
        {m.enrollments.length === 0 ? <p className="text-sm text-muted">No estás inscripto en ningún grupo.</p> : (
          <ul className="space-y-3">
            {m.enrollments.map((e) => (
              <li key={e.id} className="text-sm">
                <div className="font-medium" style={{ color: e.group.activity.color }}>{e.group.activity.name} · {e.group.name}</div>
                <div className="text-muted">{e.group.slots.map((s) => `${DAYS[s.dayOfWeek]} ${s.startTime}–${s.endTime}${s.location ? ` (${s.location})` : ""}`).join(" · ")}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="card opacity-70"><h2 className="h2">Refugio Dormilón</h2><p className="text-sm text-muted">Reservas online: próximamente.</p></div>
        <div className="card opacity-70"><h2 className="h2">Barlovento</h2><p className="text-sm text-muted">Reserva de parcelas: próximamente.</p></div>
      </div>
      <PasswordForm />
    </div>
  );
}
