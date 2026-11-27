import Link from "next/link";
import { ClubCover } from "@/components/club-cover";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { DAYS } from "@/lib/dates";
import { PasswordForm } from "@/components/password-form";

export default async function MemberHome() {
  const u = await requireUser();
  if (!u.memberId) return <p className="card">Tu usuario no está vinculado a una ficha de socio. Consultá en secretaría.</p>;
  const m = await db.member.findUniqueOrThrow({
    where: { id: u.memberId },
    include: { enrollments: { include: { group: { include: { activity: true, slots: true } } } }, attendance: { select: { status: true, session: { select: { groupId: true } } } } },
  });
  return (
    <div className="space-y-6">
      <div className="card">
        <h1 className="h1">¡Hola, {m.firstName}!</h1>
        <p className="text-sm text-muted mt-1">Socio nº {m.number} · {m.category} · <span className={`badge ${m.status === "ACTIVO" ? "badge-ok" : "badge-danger"}`}>{m.status}</span></p>
      </div>
      <ClubCover />

      <div className="card">
        <h2 className="h2 mb-3">Mis actividades</h2>
        {m.enrollments.length === 0 ? <p className="text-sm text-muted">No estás inscripto en ningún grupo.</p> : (
          <ul className="space-y-3">
            {m.enrollments.map((e) => (
              <li key={e.id} className="text-sm">
                <div className="font-medium" style={{ color: e.group.activity.color }}>{e.group.activity.name} · {e.group.name}</div>
                {(() => { const a = m.attendance.filter((x) => x.session.groupId === e.groupId); const p = a.filter((x) => x.status === "PRESENTE" || x.status === "TARDE").length; return a.length ? <div className="text-xs">Asistencia: <b>{Math.round((p / a.length) * 100)}%</b> ({p}/{a.length} clases)</div> : null; })()}
                <div className="text-muted">{e.group.slots.map((s) => `${DAYS[s.dayOfWeek]} ${s.startTime}–${s.endTime}${s.location ? ` (${s.location})` : ""}`).join(" · ")}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link href="/socios/reservas/nueva" className="card hover:border-brand"><h2 className="h2">Refugios</h2><p className="text-sm text-muted">Dormilón y Yeti: reservá con tarifa de socio para vos y tu grupo familiar.</p></Link>
        <Link href="/socios/barlovento" className="card hover:border-brand"><h2 className="h2">Barlovento</h2><p className="text-sm text-muted">Elegí tu parcela con parrilla en el mapa.</p></Link>
        <Link href="/socios/rampa" className="card hover:border-brand"><h2 className="h2">Rampa náutica</h2><p className="text-sm text-muted">Pedí turno de botado o varado.</p></Link>
        <Link href="/socios/novedades" className="card hover:border-brand"><h2 className="h2">Lo que venimos haciendo</h2><p className="text-sm text-muted">Obras, avances y el resumen del mes.</p></Link>
        <Link href="/socios/beneficios" className="card hover:border-brand"><h2 className="h2">Beneficios socio CAVLA</h2><p className="text-sm text-muted">Descuentos en comercios adheridos.</p></Link>
        <Link href="/socios/eventos" className="card hover:border-brand"><h2 className="h2">Próximos eventos</h2><p className="text-sm text-muted">Necesitamos tu ayuda. ¡Sumate!</p></Link>
        <Link href="/socios/pagos" className="card hover:border-brand"><h2 className="h2">Cuotas y pagos</h2><p className="text-sm text-muted">Tu estado de cuenta, en el sistema Brio.</p></Link>
        <Link href="/socios/club" className="card hover:border-brand"><h2 className="h2">El club</h2><p className="text-sm text-muted">Estatuto, contacto, horarios e historia.</p></Link>
        <Link href="/socios/reservas" className="card hover:border-brand"><h2 className="h2">Mis reservas</h2><p className="text-sm text-muted">Estado, pagos y código del refugio.</p></Link>
      </div>
      <PasswordForm />
    </div>
  );
}
