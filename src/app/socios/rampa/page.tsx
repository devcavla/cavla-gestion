import Link from "next/link";
import { db } from "@/lib/db";
import { requireMember } from "@/lib/member-session";
import { rampPageData } from "@/lib/booking/ramp";
import { RampForm } from "@/components/booking/ramp-form";
import { RampMap } from "@/components/booking/ramp-map";
import { requestRamp } from "@/server/bookings";

export default async function MemberRamp() {
  const { u, m } = await requireMember();
  const d = await rampPageData();
  if (!d || !d.facility.active) return <p className="card">La rampa no está disponible.</p>;
  const unit = await db.unit.findFirst({ where: { facilityId: d.facility.id } });
  return (
    <div className="space-y-5">
      <Link href="/socios/reservas" className="link text-sm">← Mis reservas</Link>
      <h1 className="h1">{d.facility.name}</h1>
      {m.status !== "ACTIVO" && <p className="card text-sm text-accent">Tu ficha figura como {m.status}: se aplicará tarifa de no socio. Regularizá en secretaría.</p>}
      <RampMap mapUrl={d.mapUrl} generalUrl={d.generalUrl} x={unit?.mapX ?? null} y={unit?.mapY ?? null} />
      <RampForm action={requestRamp} slots={d.slots} busy={d.busy} closed={d.closed} minDate={d.minDate} maxDate={d.maxDate} rulesText={d.facility.rulesText ?? ""} rates={d.rates} slotMinutes={d.settings.slotMinutes}
        contact={{ name: `${m.firstName} ${m.lastName}`, phone: m.phone ?? "", email: m.email ?? u.email, dni: m.dni }} />
    </div>
  );
}
