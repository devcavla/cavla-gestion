import Link from "next/link";
import { db } from "@/lib/db";
import { requirePermission, hasPerm } from "@/lib/session";
import { assertActivityInScope } from "@/lib/scope";
import { barloventoData } from "@/lib/booking/barlovento";
import { ParcelAssign } from "@/components/booking/parcel-assign";
import { StatusBadge } from "@/components/booking/status-badge";
import { assignParcel } from "@/server/bookings";
import { LocationCard } from "@/components/booking/location-card";
import { money } from "@/lib/dates";
import { ReservasTabs } from "../tabs";

export default async function BarloventoBoard({ searchParams }: { searchParams: Promise<{ fecha?: string }> }) {
  const u = await requirePermission("bookings.read");
  const data = await barloventoData((await searchParams).fecha, { showNames: true, linkBase: "/admin/reservas" });
  if (!data) return <p className="card">Falta la instalación Barlovento (correr el seed).</p>;
  assertActivityInScope(u, data.facility.activityId);
  const date = data.day.toISOString().slice(0, 10);
  const bookings = await db.booking.findMany({
    where: { facilityId: data.facility.id, checkIn: data.day, status: { notIn: ["EXPIRED"] } },
    include: { unit: true }, orderBy: [{ unit: { number: "asc" } }, { startTime: "asc" }],
  });
  return (
    <div className="space-y-5">
      <h1 className="h1">Barlovento · parcelas y cancha de vóley</h1>
      <ReservasTabs u={u} active="/admin/reservas/barlovento" />
      {data.facility.description && <p className="card text-sm">{data.facility.description}</p>}
      <LocationCard name={data.facility.name} lat={data.facility.lat} lng={data.facility.lng} address={data.facility.address} />
      {hasPerm(u, "bookings.manage") ? (
        <ParcelAssign units={data.units} mapUrl={data.mapUrl} date={date} staff action={assignParcel} basePath="/admin/reservas/barlovento" rates={data.rates} points={data.points} />
      ) : null}
      <div className="card p-0 overflow-x-auto">
        <h2 className="h2 p-4 pb-0">Planilla del día</h2>
        <table className="table">
          <thead><tr><th>Parcela</th><th>Horario</th><th>Responsable</th><th>DNI</th><th>Pers.</th><th>Parrilla</th><th>Cobro</th><th>Estado</th></tr></thead>
          <tbody>
            {bookings.map((b) => (
              <tr key={b.id}>
                <td className="font-semibold">{b.unit?.kind === "COURT" ? `🏐 ${b.unit.label}` : b.unit?.number}</td>
                <td>{b.startTime ? `${b.startTime}–${b.endTime ?? ""}` : "Día completo"}</td>
                <td><Link className="link" href={`/admin/reservas/${b.id}`}>{b.contactName}</Link>{b.memberId && <span className="badge ml-1">socio</span>}</td>
                <td>{b.contactDni ?? "—"}</td>
                <td>{b.adultsMember + b.adultsNonMember}</td>
                <td>{b.useGrill ? "Sí" : "No"}</td>
                <td className={Number(b.paid) >= Number(b.total) ? "text-ok" : "text-danger"}>{money(b.paid)} / {money(b.total)}</td>
                <td><StatusBadge status={b.status} /></td>
              </tr>
            ))}
            {bookings.length === 0 && <tr><td colSpan={8} className="text-muted">Sin parcelas asignadas este día.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
