import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requirePermission, scopedActivityIds } from "@/lib/session";
import { displayDay } from "@/lib/dates";

// Hoja imprimible con la nómina (para el registro del club / emergencias)
export default async function Nomina({ params }: { params: Promise<{ id: string }> }) {
  const u = await requirePermission("bookings.read");
  const b = await db.booking.findUnique({ where: { id: (await params).id }, include: { facility: true, guests: { orderBy: { fullName: "asc" } } } });
  const scope = scopedActivityIds(u);
  if (!b || (scope && (!b.facility.activityId || !scope.includes(b.facility.activityId)))) notFound();
  return (
    <div className="bg-white p-6 text-sm print:p-0">
      <h1 className="text-xl font-semibold">{b.facility.name} · Nómina de ingreso</h1>
      <p>Reserva {b.code} · {displayDay(b.checkIn)} · Responsable: {b.contactName} (DNI {b.contactDni}) · Tel: {b.contactPhone}</p>
      <table className="table mt-4 border border-border">
        <thead><tr><th>#</th><th>Nombre y apellido</th><th>DNI</th><th>Edad</th><th>Condición</th></tr></thead>
        <tbody>{b.guests.map((g, i) => <tr key={g.id}><td>{i + 1}</td><td>{g.fullName}</td><td>{g.dni}</td><td>{g.isMinor ? "Menor" : "Mayor"}</td><td>{g.affiliation === "NINGUNA" ? "No socio" : g.affiliation}</td></tr>)}</tbody>
      </table>
      <p className="mt-4 text-xs">Registro de trekking PNNH: {b.trekkingOk ? "validado" : "PENDIENTE"} · Reglamento aceptado: {b.rulesAcceptedAt ? b.rulesAcceptedAt.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" }) : "—"}</p>
    </div>
  );
}
