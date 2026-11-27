import Link from "next/link";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/member-session";
import { StatusBadge } from "@/components/booking/status-badge";
import { displayDay, money } from "@/lib/dates";

export default async function MyBookings() {
  const { m } = await requireMember();
  const rows = await db.booking.findMany({ where: { memberId: m.id }, include: { facility: true, unit: true }, orderBy: { checkIn: "desc" }, take: 50 });
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3 items-center">
        <h1 className="h1 flex-1">Mis reservas</h1>
        <Link href="/socios/reservas/nueva?r=dormilon" className="btn">Reservar Dormilón</Link>
        <Link href="/socios/reservas/nueva?r=yeti" className="btn">Reservar Yeti</Link>
        <Link href="/socios/barlovento" className="btn btn-accent">Parcela en Barlovento</Link>
        <Link href="/socios/rampa" className="btn btn-ghost">Turno de rampa</Link>
      </div>
      <div className="card p-0 overflow-x-auto">
        <table className="table">
          <thead><tr><th>Fecha</th><th>Lugar</th><th>Código</th><th>Total</th><th>Estado</th></tr></thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}>
                <td>{displayDay(b.checkIn)}</td>
                <td>{b.facility.name}{b.unit ? ` · Parcela ${b.unit.number}` : ""}</td>
                <td><Link className="link font-mono" href={`/socios/reservas/${b.code}`}>{b.code}</Link></td>
                <td>{money(b.total)}</td>
                <td><StatusBadge status={b.status} /></td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={5} className="text-muted">Todavía no tenés reservas.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
